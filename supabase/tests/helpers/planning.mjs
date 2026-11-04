import {randomUUID} from 'node:crypto';
import {tx} from './recurrence.mjs';
export const goalBody=(extra={})=>({name:'Meta fictícia',target_minor:'100000',deadline:null,weight:1,minimum_minor:'0',maximum_minor:null,paused:false,project_id:null,purchase_id:null,...extra});
export async function planningPrepare(db,f,action,kind,body,id=null){return tx(db,f.user,async()=>{
 const c=(await db.query('select public.get_personal_planning_context() r')).rows[0].r;
 const actual=action==='save_policy'?f.space:id;
 const row=actual?(await db.query('select revision::text from public.planning_resources where space_id=$1 and id=$2',[f.space,actual])).rows[0]:null;
 const expected={space_revision:c.space_revision,resource_revision:row?.revision??'0'};
 const review=(await db.query('select public.preview_personal_planning_command($1,$2,$3,$4,$5,$6) r',[action,JSON.stringify(actual),kind,body,expected,JSON.stringify('Decisão M3 fictícia')])).rows[0].r;
 return{action,kind,body,id:actual,expected,review};
});}
export function planningInvocation(p,request=randomUUID()){
 return{text:'select public.mutate_personal_planning($1,$2,$3,$4,$5,$6,$7,$8) r',values:[JSON.stringify(request),p.action,JSON.stringify(p.id),p.kind,p.body,p.expected,JSON.stringify('Decisão M3 fictícia'),p.review]};
}
export async function planningExecute(db,f,p,request=randomUUID()){return tx(db,f.user,async()=>(await db.query(planningInvocation(p,request))).rows[0].r);}
export async function planningCommand(db,f,action,kind,body,id=null){return planningExecute(db,f,await planningPrepare(db,f,action,kind,body,id));}
export async function planningPolicy(db,f,extra={}){return planningCommand(db,f,'save_policy','policy',{accounts:[f.account],margin_minor:'10000',horizon_days:90,...extra});}
export async function planningProjection(db,f,query={}){return tx(db,f.user,async()=>(await db.query('select public.get_personal_financial_projection($1) r',[query])).rows[0].r);}
