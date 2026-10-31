import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {auth,fixture,create,command,preview,execute,view,terms,schedule} from './helpers/recurrence.mjs';

async function setup(db){
 const f=await fixture(db),made=await create(db,f),series=made.changes.series_id,prefix=made.result.segment_id;
 const second=await command(db,f,'C03',{p_series_id:series,p_segment_id:prefix,p_cutoff_on:'2030-07-01',
  p_schedule:{...schedule,anchor_on:'2030-07-10',starts_on:'2030-07-01'},p_terms:terms(f),p_reason:'Segundo segmento fictício'});
 await command(db,f,'C03',{p_series_id:series,p_segment_id:second.result.segment_id,p_cutoff_on:'2031-01-01',
  p_schedule:{...schedule,anchor_on:'2031-01-10',starts_on:'2031-01-01'},p_terms:terms(f),p_reason:'Terceiro segmento fictício'});
 const key={series_id:series,segment_id:prefix,ordinal:'0'};
 await command(db,f,'C14',{p_key:key,p_override:{name:'Protegida preservada'},p_intent:null,p_reason:'Exceção anterior ao corte'});
 const protectedBefore=(await db.query('select to_jsonb(o) v from public.recurrence_occurrences o where space_id=$1',[f.space])).rows[0].v;
 const args={p_series_id:series,p_segment_id:prefix,p_action:'cancel',p_from_ordinal:'2',p_until_ordinal:null,p_reason:'Cancelar livres de abril em diante'};
 return {f,key,args,protectedBefore,p:await preview(db,f,'C04',args)};
}

async function assertFinal(db,s){
 const {f,key,protectedBefore}=s;
 assert.deepEqual((await db.query('select nominal_end::text,end_ordinal::text from public.recurrence_segments where space_id=$1 order by nominal_start',[f.space])).rows,
  [{nominal_end:'2030-04-30',end_ordinal:'2'},{nominal_end:'2030-07-01',end_ordinal:'0'},{nominal_end:'2031-01-01',end_ordinal:'0'}]);
 assert.deepEqual((await db.query('select to_jsonb(o) v from public.recurrence_occurrences o where space_id=$1',[f.space])).rows[0].v,protectedBefore);
 assert.equal((await db.query('select lifecycle from public.recurrence_series where space_id=$1',[f.space])).rows[0].lifecycle,'cancelled');
 assert.equal((await db.query('select count(*)::int n from public.journal_entries where space_id=$1',[f.space])).rows[0].n,0);
 assert.equal((await view(db,f,key)).conditions.name,'Protegida preservada');
}

test('IA-M1-01 C04 público: cancelar segmento anterior fecha todas as caudas e preserva protegida/replay',async()=>{
 const db=await connect();try{
  const s=await setup(db),id=randomUUID();
  const receipt=await execute(db,s.f,'C04',s.args,s.p,id);
  assert.equal(receipt.command,'C04');await assertFinal(db,s);
  assert.deepEqual(await execute(db,s.f,'C04',s.args,s.p,id),{...receipt,replayed:true});
 }finally{await db.end();}
});

for(const futureFirst of [true,false])test(`IA-M1-01 construtor privado: permutação futura-primeiro=${futureFirst}, COMMIT real`,async()=>{
 const db=await connect();try{
  const s=await setup(db),{proposal,...dependencies}=s.p.review.dependencies;
  // Deterministic fixture of the PRIVATE constructor, not an authorization test.
  // Production discovery sorts UUIDs: both temporal permutations are possible.
  dependencies.segments=[...dependencies.segments].sort((a,b)=>futureFirst?
   b.nominal_start.localeCompare(a.nominal_start):a.nominal_start.localeCompare(b.nominal_start));
  const review={...s.p.review,dependencies:{...dependencies,proposal}};
  await db.query('begin');await db.query("set local statement_timeout='8s'");
  await auth(db,s.f.user);await db.query('reset role');
  await db.query('select 1 from public.financial_spaces where id=$1 for share',[s.f.space]);
  await db.query('select private.s4a_lock_financial($1,$2)',[s.f.space,dependencies]);
  await db.query("select pg_advisory_xact_lock(hashtextextended('financeiro:s4a:space:'||$1,0))",[s.f.space]);
  await db.query("select private.s4a_build($1,$2,'C04',$3,$4,$5,$6,$7,$8)",
   [s.f.space,randomUUID(),s.args,s.p.expected,review,dependencies,proposal,review.context]);
  await db.query('commit');
  const observer=await connect();try{await assertFinal(observer,s);}finally{await observer.end();}
 }finally{await db.query('rollback');await db.end();}
});
