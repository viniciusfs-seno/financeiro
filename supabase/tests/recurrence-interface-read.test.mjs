import test from 'node:test';
import assert from 'node:assert/strict';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';
import {connect} from '../../scripts/local-db.mjs';
import {fixture,create,command,bank,addition,allocateArgs} from './helpers/recurrence.mjs';

test('M2 HTTP: metadata F08 owner-scoped, exact text revision, A/B/anonymous and no write',async t=>{
 const auth=await readLocalAuth(),db=await connect();
 try{
  async function actor(){const u=await createLocalTestUser(auth);const response=await fetch(auth.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:u.email,password:u.password})});assert.equal(response.status,200);const token=(await response.json()).access_token;const f=await fixture(db,u.id);const s=await create(db,f),key={series_id:s.changes.series_id,segment_id:s.result.segment_id,ordinal:'0'},m=await bank(db,f);await command(db,f,'C10',allocateArgs(key,[addition(f,m.entry_id)]));return{token,f,key};}
  const a=await actor(),b=await actor();
  // Exactly the client query: no space, user or economic IDs in its URL.
  const query='/rest/v1/recurrence_origins?select=space_id,kind,bank_line_id,card_transaction_id,revision::text,current_allocation_id&kind=eq.bank&order=id&limit=1000';
  async function read(token){return fetch(auth.url+query,{headers:{apikey:auth.publicKey,Authorization:'Bearer '+(token??auth.publicKey),Prefer:'count=exact'}});}
  const counts=async()=>(await db.query('select count(*)::text n from public.recurrence_origins')).rows[0].n,before=await counts();
  for(const [name,who,other] of [['A',a,b],['B',b,a]])await t.test(`${name} sees only own origin and gets exact count/text`,async()=>{const response=await read(who.token);assert.equal(response.status,200);assert.equal(response.headers.get('content-range'),'0-0/1');const rows=await response.json();assert.equal(rows.length,1);assert.equal(rows[0].space_id,who.f.space);assert.notEqual(rows[0].space_id,other.f.space);assert.equal(rows[0].revision,'1');assert.match(rows[0].current_allocation_id,/^[0-9a-f-]{36}$/);});
  await t.test('anonymous denied, GET does not mutate',async()=>{assert.equal((await read(null)).status,401);assert.equal(await counts(),before);});
 }finally{await db.end();}
});
