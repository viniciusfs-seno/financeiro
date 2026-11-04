import {randomUUID} from 'node:crypto';
import {tx,terms} from './recurrence.mjs';
export const json=value=>JSON.stringify(value);
export const createData=(f,extra={})=>{const t=terms(f);return{terms:{name:'Avulsa fictícia',payment:t.payment,category_id:null,forecast:{mode:'estimated',amount_minor:'10000'}},due_on:'2026-11-10',due:{mode:'unknown',amount_minor:null},reason:'Decisão explícita fictícia',...extra};};
export async function centralView(db,f,id){return tx(db,f.user,async()=>(await db.query('select public.get_personal_payable($1) r',[json(id)])).rows[0].r);}
export async function centralPrepare(db,f,action,id,data){return tx(db,f.user,async()=>{
 const context=(await db.query('select public.get_personal_central_context() r')).rows[0].r;let revision='0';
 if(id)revision=(await db.query('select public.get_personal_payable($1) r',[json(id)])).rows[0].r.obligation.revision;
 else if(action==='preferences')revision=context.preferences.find(p=>p.source_kind===data.source_kind)?.revision??'0';
 else if(action==='reminder')revision=(await db.query('select public.get_personal_central_reminder($1) r',[data.target])).rows[0].r.decision?.revision??'0';
 const expected={space_revision:context.space_revision,entity_revision:revision};
 const review=(await db.query('select public.preview_personal_central_command($1,$2,$3,$4) r',[action,json(id),data,expected])).rows[0].r;
 return{expected,review};});}
export function centralInvocation(action,id,data,prepared,request=randomUUID()){
 if(action==='preferences'||action==='reminder')return{text:`select public.${action==='preferences'?'set_personal_reminder_preferences':'set_personal_reminder_state'}($1,$2,$3,$4) r`,values:[json(request),data,prepared.expected,prepared.review]};
 return{text:'select public.mutate_personal_payable($1,$2,$3,$4,$5,$6) r',values:[json(request),action,json(id),data,prepared.expected,prepared.review]};
}
export async function centralExecute(db,f,action,id,data,prepared,request=randomUUID()){return tx(db,f.user,async()=>(await db.query(centralInvocation(action,id,data,prepared,request))).rows[0].r);}
export async function centralCommand(db,f,action,id,data){return centralExecute(db,f,action,id,data,await centralPrepare(db,f,action,id,data));}
export async function centralCreate(db,f,data=createData(f)){return centralCommand(db,f,'create',null,data);}
