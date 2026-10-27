import {envelope,id,record,text,type Params} from '../ledger/contracts';
import {parseCivilDate} from '@financeiro/domain';

export interface FutureDateProblem{asOf:string;timezone:string;ordinals:number[];}
/** Scoped server rejection, not the computer clock or an old account snapshot. */
export function readFutureDateProblem(error:unknown,request:Params,space:string):FutureDateProblem|null{
 try{
  const failure=record(error);if(failure.details!=='INVALID_INPUT'||typeof failure.hint!=='string'||failure.hint.length>32768)return null;
  const hint=record(JSON.parse(failure.hint)),rows=request.rows;
  if(hint.version!==1||hint.code!=='IMPORT_FUTURE_ROWS'||hint.space_id!==space||hint.account_id!==request.account_id
   ||Object.keys(hint).some(key=>!['version','code','space_id','account_id','timezone','as_of','ordinals'].includes(key))
   ||typeof hint.as_of!=='string'||typeof hint.timezone!=='string'||hint.timezone.length>100
   ||!Array.isArray(hint.ordinals)||hint.ordinals.length<1||hint.ordinals.length>500||!Array.isArray(rows))return null;
  parseCivilDate(hint.as_of);new Intl.DateTimeFormat('pt-BR',{timeZone:hint.timezone});
  if(new Set(hint.ordinals).size!==hint.ordinals.length||hint.ordinals.some(ordinal=>!Number.isInteger(ordinal)||!rows.some(raw=>{
   const row=record(raw);return row.ordinal===ordinal&&row.decision!=='exclude'&&typeof row.date==='string'&&row.date>String(hint.as_of);
  })))return null;
  return {asOf:hint.as_of,timezone:hint.timezone,ordinals:hint.ordinals};
 }catch{return null;}
}

/** A receipt is accepted only for the complete requested set, never just its UUID. */
export function readImportReceipt(raw:unknown,request:{id:string;data:Params},space:string):Params{
 const value=envelope(raw,space),rows=value.rows,expected=request.data.rows;
 if(id(value.batch_id)!==request.id||value.request_id!==request.id||value.account_id!==request.data.account_id
  ||value.parser!==request.data.parser||typeof value.replayed!=='boolean'||typeof value.undone!=='boolean'||!Array.isArray(rows)||!Array.isArray(expected)||rows.length!==expected.length)throw new Error('Recibo de importação incompatível.');
 const wanted=new Map(expected.map(r=>{const row=record(r);return [row.ordinal,row];}));
 if(wanted.size!==rows.length)throw new Error('Ocorrências divergentes.');
 for(const rawRow of rows){const row=record(rawRow),source=wanted.get(row.ordinal);if(!source||row.decision!==source.decision)throw new Error('Decisão divergente.');wanted.delete(row.ordinal);
  const excluded=row.decision==='exclude';
  const reason=['ignore','exclude'].includes(String(row.decision))?text(source.reason).replace(/^ +| +$/g,''):null;
  if(row.reason!==reason)throw new Error('Motivo divergente.');
  if(row.reconciled_from_entry_id!==null&&row.reconciled_from_entry_id!==undefined){
   id(row.reconciled_from_entry_id);
   if(row.decision!=='link'||row.reconciled_from_entry_id===row.entry_id)throw new Error('Reconciliação divergente.');
   const identities=record(request.data.snapshot??{}).identities;
   const identity=Array.isArray(identities)?identities.map(record).find(identity=>identity.external_id===source.external_id):undefined;
   if(identity&&identity.entry_id!==row.reconciled_from_entry_id)throw new Error('Origem da reconciliação divergente.');
  }
  if(row.amount_minor!==(excluded?null:source.amount_minor)||row.date!==(excluded?null:source.date)||row.description!==(excluded?null:text(source.description).replace(/^ +| +$/g,'')))throw new Error('Conteúdo divergente.');
  if((row.rule_id??null)!==(excluded?null:source.rule_id??null)||(row.rule_revision??null)!==(excluded?null:source.rule_revision??null))throw new Error('Origem da classificação divergente.');
  if(['income','expense','link','duplicate'].includes(String(row.decision))){id(row.entry_id);id(row.line_id);if(['link','duplicate'].includes(String(row.decision))&&row.entry_id!==source.entry_id)throw new Error('Vínculo divergente.');}
  else if(row.entry_id!==null||row.line_id!==null)throw new Error('Linha sem efeito contém vínculo.');
 }
 return value;
}
