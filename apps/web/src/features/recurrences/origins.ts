import type { SupabaseClient } from '@supabase/supabase-js';
import { id, invalid, record } from '../ledger/contracts';
import { array, natural } from './contracts';
export interface OriginControl { canonical_id:string;revision:string;current_allocation_id:string|null }
export type OriginReader=(kind:'bank'|'card_purchase',ids:string[],signal:AbortSignal)=>Promise<OriginControl[]>;
/** Existing T2 owner_read SELECT only. Not financial effectiveness or authority. */
export function originReader(client:SupabaseClient,space:string):OriginReader {
 return async(kind,ids,signal)=>{
  ids.forEach(id);if(!ids.length)return[];
  const column=kind==='bank'?'bank_line_id':'card_transaction_id';
  // No financial IDs in request URLs. Existing owner RLS scopes the read;
  // exact count proves whether an absent origin really has revision zero.
  const r=await client.from('recurrence_origins').select('space_id,kind,bank_line_id,card_transaction_id,revision::text,current_allocation_id',{count:'exact'})
   .eq('kind',kind).order('id').limit(1000).abortSignal(AbortSignal.any([signal,AbortSignal.timeout(15000)]));
  if(r.error)throw r.error;
  const rows=array(r.data),found=rows.flatMap(v=>{const row=record(v);if(id(row.space_id)!==space)return[];if(row.kind!==kind)throw invalid();const canonical=id(row[column]);if(!ids.includes(canonical))return[];
   return[{canonical_id:canonical,revision:natural(row.revision),current_allocation_id:row.current_allocation_id===null?null:id(row.current_allocation_id)}];});
  if(!ids.every(i=>found.some(f=>f.canonical_id===i))&&(r.count===null||r.count>rows.length))throw Error('Consulta de origens incompleta. Não é seguro presumir revisão zero.');
  return found;
 };
}
