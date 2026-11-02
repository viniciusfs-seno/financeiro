import { id, invalid, record, type Params, type Rpc } from '../ledger/contracts';
import { canonical, methods, readKey, readOccurrence, readReceipt, readReview, readSeriesPage, type Command, type Expected, type Receipt, type Review } from './contracts';

export interface Intent { command:Command;args:Params;title:string }
export interface Prepared { intent:Intent;expected:Expected;review:Review;args:Params }
export interface Request extends Prepared { uuid:string }
export async function prepare(rpc:Rpc,space:string,intent:Intent,signal:AbortSignal):Promise<Prepared>{
 const key=intent.args.p_key?readKey(intent.args.p_key):null;
 const seriesId=key?.series_id??intent.args.p_series_id??null;
 const [seriesValue,occurrenceValue]=await Promise.all([
  rpc('get_personal_recurrence_series',{p_series_id:seriesId,p_cursor:null,p_page_size:1},signal),
  key?rpc('get_personal_recurrence_occurrence',{p_key:key,p_cutoff:null},signal):Promise.resolve(null),
 ]);
 const series=readSeriesPage(seriesValue,space),occurrence=key?readOccurrence(occurrenceValue,key):null;
 if(seriesId&&!series.items.some(s=>s.id===seriesId))throw invalid();
 const expected:Expected={space_revision:series.space_revision,series_revision:seriesId?series.items[0].revision:null,occurrence_revision:occurrence?.revisions.occurrence??null};
 const review=readReview(await rpc('preview_personal_recurrence_command',{p_command:intent.command,p_arguments:intent.args,p_expected:expected},signal),intent.command,intent.args,expected);
 const {p_expected:unused,...args}=review.arguments;void unused;
 return{intent,expected,review,args};
}
export function bindRequest(prepared:Prepared,uuid:string=crypto.randomUUID()):Request {id(uuid);return{...prepared,uuid};}
export async function execute(rpc:Rpc,space:string,request:Request,signal:AbortSignal):Promise<Receipt>{
 const value=await rpc(methods[request.intent.command],{p_request_id:request.uuid,p_expected:request.expected,p_review:request.review,...request.args},signal);
 const receipt=readReceipt(value,space);
 if(receipt.request_id!==request.uuid||receipt.command!==request.intent.command||canonical(receipt.review_context)!==canonical(request.review.context)
  ||canonical(receipt.result.decision)!==canonical(request.review.dependencies.proposal)
  ||BigInt(receipt.revisions.space)!==BigInt(request.expected.space_revision)+1n
  ||BigInt(receipt.revisions.series)!==BigInt(request.expected.series_revision??'0')+1n)throw invalid();
 if(request.args.p_key&&canonical(receipt.changes.occurrence_key)!==canonical(request.args.p_key))throw invalid();
 if(request.args.p_key&&(receipt.revisions.occurrence===null||BigInt(receipt.revisions.occurrence)!==BigInt(request.expected.occurrence_revision??'0')+1n))throw invalid();
 if(request.args.p_series_id&&receipt.changes.series_id!==request.args.p_series_id)throw invalid();
 return receipt;
}
export type FailureKind='review'|'rejected'|'uncertain';
/** M1 raises this command error only AFTER the request lock and receipt lookup.
 * Auth/input/integrity errors can precede replay, or describe only this attempt. */
export function provesNoOriginalReceipt(error:unknown):boolean {
 const e=typeof error==='object'&&error?record(error):{};
 return e.code==='55000'&&e.message==='S4_REVIEW_CONFLICT';
}
export function failure(error:unknown):{kind:FailureKind;message:string}{
 const e=typeof error==='object'&&error?record(error):{};
 if(e.message==='S4_REVIEW_CONFLICT'||e.message==='S4_CURSOR_CONFLICT')return{kind:'review',message:'As informações mudaram. Atualize a prévia e confirme novamente; a confirmação anterior não será reutilizada.'};
 if(e.message==='S4_IDEMPOTENCY_CONFLICT')return{kind:'rejected',message:'Este identificador já pertence a outro pedido. Confira o histórico; não vamos enviar outro pedido automaticamente.'};
 if(['22023','42501','23514','23505','55000','0A000'].includes(String(e.code)))return{kind:'rejected',message:'O Financeiro recusou a operação. Nenhuma confirmação será presumida. Atualize os dados e revise valor, estado, datas e vínculos.'};
 // Transport errors, invalid success envelopes and 40P01/40001/57014 keep the
 // original request. Recovery is an explicit full replay, never receipt lookup.
 return{kind:'uncertain',message:'Resultado ainda não confirmado. Preserve este pedido e use Recuperar pedido original. Não iniciaremos outra operação automaticamente.'};
}
