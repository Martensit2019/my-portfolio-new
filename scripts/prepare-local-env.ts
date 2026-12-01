import { prepareLocalEnv } from './backend/local-env'
try { await prepareLocalEnv(); process.stdout.write('Локальный .env дополнен; секреты скрыты, Telegram mock, приём пока выключен до настройки БД.\n') }
catch { process.stderr.write('Подготовка .env не выполнена. Проверьте существующие значения и права файла.\n'); process.exitCode = 1 }
