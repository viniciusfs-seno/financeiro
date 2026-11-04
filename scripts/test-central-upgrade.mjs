// Explicit, destructive-to-fixtures installation proof, local disposable target
// only. Never accepts a URL, linked project, container name or port override.
import {connect,run} from './local-db.mjs';
const db=await connect();
try{
 const state=(await db.query("select (select count(*)::int from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid() and backend_type='client backend' and state<>'idle') active,(select count(*)::int from auth.users where email is not null and email not like '%@example.test' and email not like '%@example.invalid' and email not like '%@example.com' and email not like '%@example.org') non_fixture")).rows[0];
 if(state.active||state.non_fixture)throw Error('Refusing fixture reset: active sessions or data not recognized as synthetic');
}finally{await db.end();}
const env={...process.env,SUPABASE_TELEMETRY_DISABLED:'1',DO_NOT_TRACK:'1'};
run(process.execPath,['node_modules/supabase/dist/supabase.js','db','reset','--local','--version','20261102091247','--yes'],{env});
console.log('Protected disposable target reset to the 36 incorporated migrations.');
console.log(run(process.execPath,['--test','supabase/tests/installation/central-upgrade.test.mjs'],{env}));
