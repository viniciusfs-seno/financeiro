import {envelope,id,record,text,type Params} from '../ledger/contracts';

/** A receipt is accepted only for the complete requested set, never just its UUID. */
export function readImportReceipt(raw:unknown,request:{id:string;data:Params},space:string):Params{
 const value=envelope(raw,space),rows=value.rows,expected=request.data.rows;
 if(id(value.batch_id)!==request.id||value.request_id!==request.id||value.account_id!==request.data.account_id
  ||typeof value.replayed!=='boolean'||typeof value.undone!=='boolean'||!Array.isArray(rows)||!Array.isArray(expected)||rows.length!==expected.length)throw new Error('Recibo de importação incompatível.');
 const wanted=new Map(expected.map(r=>{const row=record(r);return [row.ordinal,row];}));
 if(wanted.size!==rows.length)throw new Error('Ocorrências divergentes.');
 for(const rawRow of rows){const row=record(rawRow),source=wanted.get(row.ordinal);if(!source||row.decision!==source.decision)throw new Error('Decisão divergente.');wanted.delete(row.ordinal);
  const excluded=row.decision==='exclude';
  if(row.amount_minor!==(excluded?null:source.amount_minor)||row.date!==(excluded?null:source.date)||row.description!==(excluded?null:text(source.description).replace(/^ +| +$/g,'')))throw new Error('Conteúdo divergente.');
  if((row.rule_id??null)!==(excluded?null:source.rule_id??null)||(row.rule_revision??null)!==(excluded?null:source.rule_revision??null))throw new Error('Origem da classificação divergente.');
  if(['income','expense','link','duplicate'].includes(String(row.decision))){id(row.entry_id);id(row.line_id);if(['link','duplicate'].includes(String(row.decision))&&row.entry_id!==source.entry_id)throw new Error('Vínculo divergente.');}
  else if(row.entry_id!==null||row.line_id!==null)throw new Error('Linha sem efeito contém vínculo.');
 }
 return value;
}
