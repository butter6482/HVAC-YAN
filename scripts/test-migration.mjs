// Ephemeral Postgres/WASM only. Never connects to a Supabase project.
import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const db = new PGlite()
let checks = 0
function check(actual, expected) { assert.deepEqual(actual, expected); checks++ }
async function rejected(sql, params = []) {
  await assert.rejects(db.query(sql, params)); checks++
}
try {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth; CREATE TABLE auth.users(id UUID PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE SQL STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::UUID $$;
    CREATE FUNCTION auth.role() RETURNS TEXT LANGUAGE SQL STABLE AS $$ SELECT current_user::TEXT $$;
    GRANT USAGE ON SCHEMA auth TO authenticated,anon;`)
  // The historical baseline used an invalid inline expression constraint.
  // Mirror the already-deployed job_date equivalent in this isolated harness;
  // never rewrite a historical migration or execute this bootstrap remotely.
  const initial = (await readFile(new URL('../supabase/migrations/20261206021320_initial_schema.sql', import.meta.url),'utf8'))
    .replace('CREATE EXTENSION IF NOT EXISTS "pgcrypto";', '')
    .replace('CONSTRAINT unique_job_day UNIQUE (job_name, (executed_at::DATE))', 'job_date DATE NOT NULL DEFAULT CURRENT_DATE, CONSTRAINT unique_job_day UNIQUE (job_name, job_date)')
  await db.exec(initial)
  await db.exec(await readFile(new URL('../supabase/migrations/20261206021335_rls_policies.sql', import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('../supabase/migrations/20261206040000_maintenance_prices.sql', import.meta.url),'utf8'))
  const owner = '11111111-1111-4111-8111-111111111111'
  const other = '22222222-2222-4222-8222-222222222222'
  await db.query('INSERT INTO auth.users(id) VALUES ($1),($2)', [owner, other])
  await db.exec(`INSERT INTO clients(user_id,full_name,phone,address,equipment_count,maintenance_frequency_months,last_maintenance_date,next_maintenance_date)
    VALUES('${owner}','Existing local client','7875550000','Original address',1,3,'2026-09-07','2026-12-07');`)
  await db.exec(await readFile(new URL('../supabase/migrations/20261206060359_v2_optional_address_and_scheduling.sql', import.meta.url),'utf8'))
  check((await db.query('SELECT address FROM clients')).rows, [{address:'Original address'}])
  await db.exec('GRANT USAGE ON SCHEMA public TO authenticated,anon; GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA public TO authenticated; SET ROLE authenticated;')
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [owner])
  const id = '33333333-3333-4333-8333-333333333333'
  const fields = {full_name:'Local QA only',phone:'7875550001',address:'',equipment_count:2,maintenance_frequency_months:1,last_maintenance_date:'2026-11-07',next_maintenance_date:'2026-12-07'}
  const failedId = '66666666-6666-4666-8666-666666666666'
  await rejected('SELECT create_client_with_maintenance($1::JSONB,-1,$2::UUID)',[fields,failedId])
  check((await db.query('SELECT COUNT(*)::INTEGER AS count FROM clients WHERE id=$1',[failedId])).rows[0].count,0)
  const create = () => db.query('SELECT create_client_with_maintenance($1::JSONB,$2::NUMERIC,$3::UUID) AS result',[fields,125.50,id])
  const result = (await create()).rows[0].result
  check(result.client.address, null)
  check(Number(result.maintenance.price), 125.50)
  check(Number(result.maintenance.duration_hours), 1)
  check((await create()).rows[0].result.maintenance.id,result.maintenance.id)
  check((await db.query('SELECT COUNT(*)::INTEGER AS count FROM maintenance_records WHERE client_id=$1',[id])).rows[0].count,1)
  await rejected('UPDATE maintenance_records SET duration_hours=.25 WHERE id=$1',[result.maintenance.id])
  await db.query("UPDATE maintenance_records SET status='scheduled',scheduled_at='2026-12-07T23:30:00-04:00',duration_hours=2.5 WHERE id=$1",[result.maintenance.id])
  check(Number((await db.query("SELECT EXTRACT(HOUR FROM scheduled_at AT TIME ZONE 'America/Puerto_Rico') AS hour FROM maintenance_records WHERE id=$1",[result.maintenance.id])).rows[0].hour),23)
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[other])
  check((await db.query('SELECT COUNT(*)::INTEGER AS count FROM clients')).rows[0].count,0)
  check((await db.query('SELECT COUNT(*)::INTEGER AS count FROM maintenance_records')).rows[0].count,0)
  await rejected('SELECT complete_maintenance($1)',[result.maintenance.id])
  await rejected('INSERT INTO clients(id,user_id,full_name,phone,equipment_count,maintenance_frequency_months,last_maintenance_date,next_maintenance_date) VALUES(gen_random_uuid(),$1,\'Not mine\',\'7875550000\',1,3,\'2026-12-01\',\'2027-03-01\')',[owner])
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[owner])
  const complete = () => db.query("SELECT (complete_maintenance($1,'2026-12-31T23:30:00-04:00')).status AS status",[result.maintenance.id])
  check((await complete()).rows[0].status,'completed')
  check((await complete()).rows[0].status,'completed')
  const next = (await db.query("SELECT due_date,price,duration_hours FROM maintenance_records WHERE client_id=$1 AND status='pending'",[id])).rows
  check(next.length,1)
  check(new Date(next[0].due_date).toISOString().slice(0,10),'2027-01-31')
  check(Number(next[0].price),125.50)
  check(Number(next[0].duration_hours),2.5)
  check((await db.query("SELECT COUNT(*)::INTEGER AS count FROM pg_policies WHERE tablename='execution_logs'")).rows[0].count,0)
  // Removal options execute atomically and cannot target another owner's client.
  await db.exec('RESET ROLE')
  await db.exec(await readFile(new URL('../supabase/migrations/20261206131059_client_removal_options.sql', import.meta.url),'utf8'))
  await db.exec('SET ROLE authenticated')
  for (const mode of ['keep','future','past','all']) {
    const cid = crypto.randomUUID()
    const created = (await db.query('SELECT create_client_with_maintenance($1::JSONB,100,$2::UUID) AS result',[fields,cid])).rows[0].result
    await db.query("UPDATE maintenance_records SET due_date=(NOW() AT TIME ZONE 'America/Puerto_Rico')::DATE+10 WHERE id=$1",[created.maintenance.id])
    await db.query("INSERT INTO maintenance_records(client_id,due_date,status,completed_at) VALUES($1,(NOW() AT TIME ZONE 'America/Puerto_Rico')::DATE-10,'completed',NOW()-INTERVAL '10 days'),($1,(NOW() AT TIME ZONE 'America/Puerto_Rico')::DATE-1,'pending',NULL)",[cid])
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[other])
    await rejected('SELECT remove_client($1,$2)',[cid,mode])
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[owner])
    await rejected('SELECT remove_client($1,$2)',[cid,'invalid'])
    const removed = (await db.query('SELECT remove_client($1,$2) AS result',[cid,mode])).rows[0].result
    check(removed.length,mode==='keep'?0:mode==='future'?1:mode==='past'?2:3)
    check((await db.query('SELECT COUNT(*)::INTEGER AS count FROM maintenance_records WHERE client_id=$1',[cid])).rows[0].count,3-removed.length)
    const remaining = (await db.query('SELECT is_active FROM clients WHERE id=$1',[cid])).rows
    check(remaining,mode==='all'?[]:[{is_active:false}])
    if (mode==='keep' || mode==='past') {
      const before=(await db.query('SELECT COUNT(*)::INTEGER AS count FROM maintenance_records WHERE client_id=$1',[cid])).rows[0].count
      await db.query('SELECT complete_maintenance($1)',[created.maintenance.id])
      check((await db.query('SELECT COUNT(*)::INTEGER AS count FROM maintenance_records WHERE client_id=$1',[cid])).rows[0].count,before)
    }
  }
  await db.exec('SET ROLE anon')
  await rejected('SELECT remove_client($1,$2)',[id,'all'])
  await rejected('SELECT complete_maintenance($1)',[result.maintenance.id])
  await rejected('SELECT create_client_with_maintenance($1::JSONB,$2::NUMERIC,$3::UUID)',[fields,100,id])
  console.log(`PASS: ${checks} isolated Postgres migration/RLS/RPC checks; zero production requests.`)
} finally { await db.close() }
