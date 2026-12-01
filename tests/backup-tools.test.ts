import { describe, expect, it } from 'vitest'
import { mkdtemp, writeFile, unlink, rmdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assertEmptyRestoreTarget, assertRestoreIdentity, fileHash, pgEnvironment, pgTool, runPg, verifyArchive } from '../scripts/backend/backup-tools'
import { encryptBackupFile } from '../scripts/backend/encryption'

describe('Защита резервного копирования и восстановления', () => {
  it('отказывает для непустой цели и параллельного подключения',()=>{
    expect(()=>assertEmptyRestoreTarget(1,1)).toThrow()
    expect(()=>assertEmptyRestoreTarget(0,2)).toThrow()
    expect(()=>assertEmptyRestoreTarget(0,1)).not.toThrow()
  })
  it.each(['portfolio_dev','portfolio_test','booking','postgres','test','unknown_nonempty'])('отказывает для существующей/неизвестной цели %s', name => {
    expect(()=>assertRestoreIdentity(`postgresql://restore@127.0.0.1:5432/${name}`,name,'restore')).toThrow()
  })
  it('сверяет именно подготовленные имя, роль и loopback',()=>{
    const target='portfolio_restore_test_synthetic'
    expect(()=>assertRestoreIdentity(`postgresql://restore@127.0.0.1:5432/${target}`,target,'restore')).not.toThrow()
    for(const url of [`postgresql://restore@remote.example/${target}`,`postgresql://other@127.0.0.1/${target}`,`postgresql://restore@127.0.0.1:5433/${target}`]) expect(()=>assertRestoreIdentity(url,target,'restore')).toThrow()
  })
  it('передаёт credentials через окружение и обнаруживает локальный инструмент',()=>{
    expect(pgEnvironment('postgresql://synthetic:secret@127.0.0.1:5432/example').PGPASSWORD).toBe('secret')
    expect(pgTool('pg_dump')).toContain('pg_dump')
    expect(pgTool('pg_restore')).toContain('pg_restore')
  })
  it('отказывает при отсутствии инструмента и при ненулевом exit code, скрывая stderr',async()=>{
    await expect(runPg('portfolio-nonexistent-tool.exe',[])).rejects.toThrow('Не удалось запустить')
    await expect(runPg('portfolio-nonexistent-pg-restore.exe',[])).rejects.toThrow('Не удалось запустить')
    await expect(runPg(process.execPath,['-e',"process.stderr.write('synthetic-secret'); process.exit(1)"])).rejects.toThrow('параметры и вывод скрыты')
  })
  it('возвращает ошибку при недоступном PostgreSQL, не раскрывая credentials',async()=>{
    const directory=await mkdtemp(join(tmpdir(),'portfolio-dump-fail-')),path=join(directory,'failed.dump')
    try {
      await expect(runPg(pgTool('pg_dump'),['--format=custom','--file',path],pgEnvironment('postgresql://synthetic:synthetic-secret@127.0.0.1:1/unavailable'))).rejects.toThrow('параметры и вывод скрыты')
    } finally {await unlink(path).catch(()=>{});await rmdir(directory)}
  })
  it('отвергает пустой, повреждённый архив и неверный SHA-256; сохраняет исходник при отказе age',async()=>{
    const directory=await mkdtemp(join(tmpdir(),'portfolio-backup-qa-')), path=join(directory,'synthetic.dump')
    const previous={age:process.env.AGE_PATH,recipient:process.env.BACKUP_AGE_RECIPIENT}
    try {
      await writeFile(path,''); await expect(verifyArchive(path)).rejects.toThrow('Пустой архив')
      await writeFile(path,'synthetic-invalid-archive'); await writeFile(path+'.sha256','0'.repeat(64))
      await expect(verifyArchive(path)).rejects.toThrow('Контрольная сумма')
      await writeFile(path+'.sha256',await fileHash(path))
      await expect(verifyArchive(path)).rejects.toThrow('Инструмент PostgreSQL')
      process.env.AGE_PATH='portfolio-nonexistent-age.exe';process.env.BACKUP_AGE_RECIPIENT='synthetic'
      await expect(encryptBackupFile(path,false)).rejects.toThrow('Не удалось запустить age')
      expect(await readFile(path,'utf8')).toBe('synthetic-invalid-archive')
    } finally {
      for(const [key,value] of [['AGE_PATH',previous.age],['BACKUP_AGE_RECIPIENT',previous.recipient]]) {if(value===undefined) delete process.env[key!];else process.env[key!]=value}
      await unlink(path).catch(()=>{});await unlink(path+'.sha256').catch(()=>{});await rmdir(directory)
    }
  })
})
