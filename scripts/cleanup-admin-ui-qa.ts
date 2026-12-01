import{readFile,writeFile}from'node:fs/promises'
import assert from'node:assert/strict'
import{eq,inArray}from'drizzle-orm'
import{assertTestDatabase}from'./backend/cli'
import{createDatabase}from'../server/db'
import{users,leads,notificationOutbox,privacyRequests,auditLogs,notificationSettings,rateLimits}from'../server/db/schema'
assertTestDatabase(process.env.TEST_DATABASE_URL!)
const file='.data/admin-ui-qa/ledger.json',ledger=JSON.parse(await readFile(file,'utf8'))as{database:string;admin:string;leadIds:string[];taskIds:string[];rateLimitKeys?:string[];cleaned:boolean;previousSettings?:{key:string;enabled:boolean;updatedAt:string}|null}
assert.equal(ledger.database,'portfolio_test');assert.match(ledger.admin,/^[a-f0-9-]{36}$/)
for(const id of [...ledger.leadIds,...ledger.taskIds])assert.match(id,/^[a-f0-9-]{36}$/)
const conn=createDatabase(process.env.TEST_DATABASE_URL!)
try{
 const user=(await conn.db.select({login:users.login}).from(users).where(eq(users.id,ledger.admin)))[0]
 if(user)assert.match(user.login,/^ui-[a-f0-9-]{36}$/)
 if(ledger.leadIds.length)await conn.db.delete(leads).where(inArray(leads.id,ledger.leadIds))
 if(ledger.taskIds.length)await conn.db.delete(notificationOutbox).where(inArray(notificationOutbox.id,ledger.taskIds))
 if(ledger.rateLimitKeys?.length){for(const key of ledger.rateLimitKeys)assert.match(key,/^[a-f0-9]{64}$/);await conn.db.delete(rateLimits).where(inArray(rateLimits.key,ledger.rateLimitKeys))}
 await conn.db.delete(privacyRequests).where(eq(privacyRequests.actorId,ledger.admin));await conn.db.delete(auditLogs).where(eq(auditLogs.actorId,ledger.admin));await conn.db.delete(users).where(eq(users.id,ledger.admin))
 if('previousSettings'in ledger){if(ledger.previousSettings){await conn.db.update(notificationSettings).set({enabled:ledger.previousSettings.enabled,updatedAt:new Date(ledger.previousSettings.updatedAt)}).where(eq(notificationSettings.key,ledger.previousSettings.key))}else await conn.db.delete(notificationSettings).where(eq(notificationSettings.key,'telegram'))}
 ledger.cleaned=true;await writeFile(file,JSON.stringify(ledger,null,2));console.log('Only recorded QA IDs cleaned in portfolio_test.')
}finally{await conn.pool.end()}
