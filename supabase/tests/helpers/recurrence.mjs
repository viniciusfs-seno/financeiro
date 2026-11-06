// Local synthetic test client. Every operation has its own real transaction.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
async function auth(db,user){await db.query('set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);}
async function tx(db,user,fn){await db.query('begin');try{await db.query("set local statement_timeout='8s'");await auth(db,user);const r=await fn();await db.query('commit');return r;}catch(e){await db.query('rollback');throw e;}}
async function fixture(db,existingUser=null,timezone='UTC'){const user=existingUser??randomUUID();if(!existingUser)await db.query('insert into auth.users(id) values($1)',[user]);
 const f=await tx(db,user,async()=>(await db.query("select public.complete_personal_onboarding($1,'Motor fictício',$2,'Conta fictícia','0','2020-01-01') r",[randomUUID(),timezone])).rows[0].r);
 return {user,space:f.space_id,account:f.first_asset_account_id};}
const terms=f=>({name:'Aluguel fictício',direction:'expense',nature:'recurring_bill',payment:{medium:'bank',account_id:f.account,card_id:null},category_id:null,forecast:{mode:'fixed',amount_minor:'10000'}});
const schedule={frequency:'monthly',anchor_on:'2030-01-31',starts_on:'2030-02-10',ends_before:null};
async function preview(db,f,c,args,key=null){return tx(db,f.user,async()=>{
 const rev=(await db.query(`select coalesce((select revision::text from public.recurrence_space_heads where space_id=$1),'0') space,
  (select revision::text from public.recurrence_series where space_id=$1 and id=$2) series,
  coalesce((select revision::text from public.recurrence_occurrences where space_id=$1 and series_id=$2 and segment_id=$3 and ordinal=$4),'0') occurrence`,[f.space,key?.series_id??args.p_series_id??null,key?.segment_id??null,key?.ordinal??null])).rows[0];
 const expected={space_revision:rev.space,series_revision:rev.series,occurrence_revision:key?rev.occurrence:null};
 const review=(await db.query('select public.preview_personal_recurrence_command($1,$2,$3) r',[c,args,expected])).rows[0].r;
 return {expected,review};});}
const names=['create_personal_recurrence','revise_personal_recurrence','replace_personal_recurrence_schedule','set_personal_recurrence_lifecycle',
 'reschedule_personal_recurrence_occurrence','set_personal_recurrence_due','waive_personal_recurrence_occurrence','rebate_personal_recurrence_due',
 'reopen_personal_recurrence_occurrence','allocate_personal_recurrence_evidence','release_personal_recurrence_evidence','rebind_personal_recurrence_evidence',
 'close_personal_recurrence_by_refund','revise_personal_recurrence_occurrence_terms'];
function invocation(c,args,p,request=randomUUID()){
 assert.match(c,/^C(0[1-9]|1[0-4])$/);
 const rawJsonScalars=['p_cutoff_on','p_adjusted_on','p_reason','p_due_minor','p_from_ordinal','p_until_ordinal','p_supplier_waiver_confirmed','p_supplier_reduction_confirmed','p_accept_excess','p_obligation_closed_confirmed'];
 const values=[request,p.expected,p.review,...Object.entries(args).map(([key,v])=>(Array.isArray(v)||rawJsonScalars.includes(key))&&v!==null?JSON.stringify(v):v)];
 return {text:`select public.${names[Number(c.slice(1))-1]}($1,$2,$3,${Object.keys(args).map((key,i)=>`${key}=>$${i+4}`).join(',')}) r`,values};
}
async function execute(db,f,c,args,p,request=randomUUID()){return tx(db,f.user,async()=>(await db.query(invocation(c,args,p,request))).rows[0].r);}
async function create(db,f){const args={p_terms:terms(f),p_schedule:schedule};return execute(db,f,'C01',args,await preview(db,f,'C01',args));}
async function command(db,f,c,args){return execute(db,f,c,args,await preview(db,f,c,args,args.p_key));}
async function view(db,f,key,cutoff=null){return tx(db,f.user,async()=>(await db.query('select public.get_personal_recurrence_occurrence($1,$2) r',[key,cutoff===null?null:JSON.stringify(cutoff)])).rows[0].r);}
async function bank(db,f,amount='10000'){return tx(db,f.user,async()=>(await db.query("select public.post_personal_movement($1,'expense',$2,null,$3,'2020-01-02','Fato fictício',null) r",[randomUUID(),f.account,amount])).rows[0].r);}
const addition=(f,entry,amount='4000',revision='0',replaces=null)=>({origin:{kind:'bank',entry_id:entry,account_id:f.account},amount_minor:amount,expected_origin_revision:revision,replaces_allocation_id:replaces});
const allocateArgs=(key,adds,due=null)=>({p_key:key,p_allocations:adds,p_due_confirmation:due,p_override:{},p_accept_excess:false,p_reason:'Associação explícita'});
export {auth,tx,fixture,terms,schedule,preview,execute,invocation,create,command,view,bank,addition,allocateArgs};
