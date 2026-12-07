import { useEffect, useRef, useState } from 'react';
import {useOperationProtection} from '../../pwa/protection';
import { Link } from 'react-router-dom';
import type { AccountSnapshot } from '../../auth/contracts';
import { Money } from '../../components/ui';
import { envelope, record, readCategories, type Category, type Params, type Rpc } from '../ledger/contracts';
import { detectStatementFormat, suggestCategory, type ClassificationRule, type CsvMapping, type DetectedStatement, type ImportRow, type Statement } from '../../../../../packages/domain/src/imports.ts';
import { readFutureDateProblem, readImportReceipt } from './contracts';
import { CardImport } from './CardImport';

type Decision = { decision: string; entry_id: string | null; category_id: string | null; reason: string | null; distinct: boolean; rule_id?: string | null; rule_revision?: string | null };
type Preview = { version: number; space_id: string; candidates: Candidate[]; identities: Identity[]; previous: { batch_id: string; undone: boolean }[] };
type Candidate = { entry_id: string; line_id: string; date: string; amount_minor: string; kind: string; description: string; claimed: boolean };
type Identity = { external_id: string | null; date: string; amount_minor: string; description: string; entry_id: string; corrected?: boolean; effective_entry_ids?: string[] };
type Batch = { batch_id: string; account_id: string; parser: string; created_at: string; undone: boolean; rows: { ordinal: number; decision: string; date: string | null; amount_minor: string | null; description: string | null; reason: string | null; entry_id: string | null; reconciled_from_entry_id?: string | null; rule?: {pattern:string;operator:string;revision:string} | null }[] };
const baseMapping: CsvMapping = { delimiter: ';', header: 0, date: 0, description: 1, amount: 2, decimal: ',', dateFormat: 'br', invert: false };
const labels: Record<string,string> = { review:'Revisar',income:'Criar receita',expense:'Criar despesa',link:'Vincular existente',duplicate:'Já observado',ignore:'Ignorar',exclude:'Excluir linha inválida' };
const columnLabels = {date:'da data',description:'da descrição',amount:'do valor',credit:'de crédito',debit:'de débito',id:'do identificador (opcional)'};
const message = (error: unknown) => {
  const detail = recordError(error).details;
  return detail === 'IMPORT_IDENTITY_CONFLICT' ? 'Identificador bancário já observado ou divergente. Revise a identidade; não criaremos outro registro.'
    : detail === 'IMPORT_CANDIDATE_LIMIT' ? 'Há mais de 1000 candidatos. Use um extrato com período menor; nenhuma linha será confirmada parcialmente.'
    : detail === 'IMPORT_FILE_EXISTS' ? 'Este arquivo já foi confirmado. Consulte o histórico.'
    : detail === 'IMPORT_DEPENDENCY_CONFLICT' ? 'Há vínculos ou alterações posteriores incompatíveis. Nenhuma parte foi desfeita.'
    : detail === 'IMPORT_REVIEW_CONFLICT' ? 'Os registros mudaram desde a revisão. Consulte novamente os candidatos antes de confirmar.'
    : detail === 'IDEMPOTENCY_CONFLICT' ? 'Pedido já usado com conteúdo diferente. Confira o histórico.'
    : 'Não foi possível concluir. Confira a conexão, datas, campos e vínculos. Nenhum sucesso foi presumido.';
};
function recordError(error: unknown): Params { return error && typeof error === 'object' ? error as Params : {}; }
export function Imports({ rpc, snapshot, afterWrite, live = false }: { rpc: Rpc; snapshot: AccountSnapshot; afterWrite: () => Promise<unknown>; live?: boolean }) {
  const [account, setAccount] = useState(snapshot.accounts.find(a => !a.archived_at)?.id ?? '');
  const [format,setFormat] = useState<'csv'|'ofx'>('csv'), [encoding,setEncoding] = useState<'utf-8'|'windows-1252'>('utf-8');
  const [mapping,setMapping] = useState<CsvMapping>(baseMapping), [statementIndex,setStatementIndex] = useState(0);
  const [parsed,setParsed] = useState<{ statement: Statement; fileDigest: string; sourceDigest: string | null } | null>(null);
  const [decisions,setDecisions] = useState<Decision[]>([]), [preview,setPreview] = useState<Preview | null>(null);
  const [futureProblems,setFutureProblems] = useState<Record<number,string>>({});
  const [error,setError] = useState(''), [busy,setBusy] = useState(false), [review,setReview] = useState(false);
  const [categories,setCategories] = useState<Category[]>([]), [rules,setRules] = useState<ClassificationRule[]>([]);
  const [batches,setBatches] = useState<Batch[]>([]), [more,setMore] = useState(false), [receipt,setReceipt] = useState<Batch | null>(null);
  const [undoTarget,setUndoTarget] = useState<Batch | null>(null), [reason,setReason] = useState(''), [undoReady,setUndoReady] = useState(false);
  const [undoEffects,setUndoEffects] = useState<{entry_id:string;date:string;cash_delta_minor:string}[]>([]);
  const [reimport,setReimport] = useState<string | null>(null), [page,setPage] = useState(0);
  const [filter,setFilter] = useState('all'), [selected,setSelected] = useState<Set<number>>(new Set()), [bulkReason,setBulkReason] = useState('');
  const worker = useRef<Worker | null>(null), file = useRef<HTMLInputElement>(null), pending = useRef(false);
  const request = useRef<{ id: string; data: Params } | null>(null), undoRequest = useRef<string | null>(null);
  const alive = useRef(true), assist = useRef(false);
  const [detected,setDetected] = useState<DetectedStatement | null>(null), [cardFile,setCardFile] = useState<File | null>(null);
  useOperationProtection(busy || review || (undoReady && !!undoTarget));
  async function call(method: string, params: Params) { return await rpc(method,params,AbortSignal.timeout(15000)); }
  async function history(before?: string) {
    const value = envelope(await call('get_personal_import',{p_batch_id:null,p_before:before??null}),snapshot.space_id);
    if (!Array.isArray(value.items)) throw new Error('Histórico inválido');
    if (alive.current) { setBatches(previous => before ? [...previous,...value.items as Batch[]] : value.items as Batch[]);setMore(value.items.length===20); }
  }
  useEffect(() => {
    alive.current=true; const abort=new AbortController();
    void (async()=>{try {
      const cats: Category[]=[]; let cursor: Params | null=null;
      do { const page=readCategories(await rpc('list_personal_categories',{p_include_archived:false,p_limit:100,p_cursor:cursor},abort.signal),snapshot.space_id);cats.push(...page.items);cursor=page.next_cursor; } while(cursor);
      const ruleResult=envelope(await rpc('personal_import_rules',{},abort.signal),snapshot.space_id);
      const hist=envelope(await rpc('get_personal_import',{},abort.signal),snapshot.space_id);
      if(!Array.isArray(ruleResult.items)||!Array.isArray(hist.items))throw new Error('Resposta inválida');
      if(alive.current){setCategories(cats);setRules(ruleResult.items as ClassificationRule[]);setBatches(hist.items as Batch[]);setMore(hist.items.length===20);}
    }catch{if(alive.current&&!abort.signal.aborted)setError('Não foi possível carregar categorias, regras e histórico. Reabra a importação para tentar novamente.');}})();
    return()=>{alive.current=false;abort.abort();worker.current?.terminate();worker.current=null;};
  },[rpc,snapshot.space_id]);
  async function pick() {
    const selected=file.current?.files?.[0];setDetected(null);setCardFile(null);if(!selected)return;
    const found=detectStatementFormat(new TextDecoder().decode(await selected.slice(0,8192).arrayBuffer()));
    if(!alive.current)return;setDetected(found);if(found.kind==='card')setCardFile(selected);setFormat(found.format);if(found.mapping)setMapping(found.mapping);
  }
  function clear() { worker.current?.terminate();worker.current=null;setParsed(null);setDecisions([]);setFutureProblems({});setPreview(null);setReview(false);setReimport(null);setBusy(false);setPage(0);setDetected(null);setCardFile(null);request.current=null;if(file.current)file.current.value=''; }
  async function parse() {
    const selected=file.current?.files?.[0]; if(!selected||!account){setError('Escolha uma conta ativa e um arquivo fictício.');return;}
    if(selected.size>2097152||!selected.size){setError('Use um arquivo de 1 byte a 2 MiB.');return;}
    if(detected?.kind==='card'){setError('Este arquivo é uma fatura de cartão. Importe faturas pela área Cartões.');return;}
    if(pending.current)return;
    worker.current?.terminate();setBusy(true);setError('');setPreview(null);setFutureProblems({});setReview(false);setReceipt(null);setSelected(new Set());request.current=null;
    const current=new Worker(new URL('./parser.worker.ts',import.meta.url),{type:'module'});worker.current=current;
    current.onmessage=event=>{if(!alive.current||worker.current!==current)return;current.terminate();worker.current=null;setBusy(false);
      if(!event.data.ok){setError(event.data.error);setParsed(null);return;}
      const result=event.data as {statement:Statement;fileDigest:string;sourceDigest:string|null};assist.current=true;setParsed(result);setPage(0);
      setDecisions(result.statement.rows.map(()=>({decision:'review',entry_id:null,category_id:null,reason:null,distinct:false})));
    };
    current.onerror=()=>{if(worker.current===current){current.terminate();worker.current=null;setBusy(false);setError('Não foi possível interpretar o arquivo.');}};
    try {const bytes=await selected.arrayBuffer();if(worker.current===current)current.postMessage({bytes,format,encoding,mapping,statementIndex,account},[bytes]);}
    catch{current.terminate();worker.current=null;setBusy(false);setError('Não foi possível ler o arquivo.');}
  }
  function data(): Params {
    if(!parsed)throw new Error('Sem prévia');
    return {version:1,account_id:account,file_digest:parsed.fileDigest,source_digest:parsed.sourceDigest,parser:parsed.statement.parser,
      mapping:format==='csv'?{...mapping,encoding}:{statementIndex,encoding},reimport_of:reimport,
      rows:parsed.statement.rows.map((r,i)=>decisions[i].decision==='exclude'
        ?{ordinal:r.ordinal,decision:'exclude',reason:decisions[i].reason}
        :{...decisions[i],ordinal:r.ordinal,date:r.date,amount_minor:r.amount?.toString()??null,description:r.description,external_id:r.externalId})};
  }
  function edit(index:number,patch:Partial<Decision>){
    setDecisions(old=>old.map((d,i)=>{
      if(i!==index)return d;
      const reset=patch.decision!==undefined&&patch.decision!==d.decision
        ?{entry_id:null,category_id:null,rule_id:null,rule_revision:null,reason:null,distinct:false}
        :patch.category_id!==undefined&&!('rule_id' in patch)?{rule_id:null,rule_revision:null}:{};
      return {...d,...reset,...patch};
    }));setReview(false);request.current=null;
  }
  function problemFor(row:ImportRow){return row.problem??futureProblems[row.ordinal]??null;}
  function excludedProblems(previous:Record<number,string>,payload:Params):Record<number,string>{
    return Object.fromEntries((payload.rows as {ordinal:number;decision:string}[]).filter(r=>r.decision==='exclude'&&previous[r.ordinal]).map(r=>[r.ordinal,previous[r.ordinal]]));
  }
  function learnFuture(error:unknown,payload:Params){
    const problem=readFutureDateProblem(error,payload,snapshot.space_id);if(!problem||!parsed)return false;
    setFutureProblems(previous=>({...excludedProblems(previous,payload),...Object.fromEntries(problem.ordinals.map(ordinal=>[ordinal,`Data futura no fuso financeiro ${problem.timezone}: dia autorizado pelo servidor ${problem.asOf}. Exclua com motivo ou consulte novamente para revalidar.`]))}));
    setDecisions(previous=>previous.map((decision,i)=>problem.ordinals.includes(parsed.statement.rows[i].ordinal)
      ?{decision:'review',entry_id:null,category_id:null,rule_id:null,rule_revision:null,reason:null,distinct:false}:decision));
    setPreview(null);setReview(false);request.current=null;return true;
  }
  useEffect(()=>{if(parsed&&assist.current&&!preview){assist.current=false;void consult(true);}});
  async function consult(assisted=false) {
    // A failed read must not discard an uncertain confirmation's replay payload.
    if(pending.current||!parsed)return;const payload=data();pending.current=true;setBusy(true);setError('');
    try {const result=record(await call('preview_personal_import',{p_data:payload})) as unknown as Preview;
      if(result.version!==1||result.space_id!==snapshot.space_id||!Array.isArray(result.candidates)||!Array.isArray(result.identities)||!Array.isArray(result.previous))throw new Error('Prévia inválida');
      if(alive.current){if(assisted)setDecisions(old=>old.map((d,i)=>d.decision==='review'?suggested(parsed.statement.rows[i],result,payload):d));setPreview(result);setFutureProblems(previous=>excludedProblems(previous,payload));setReview(false);request.current=null;}}
    catch(e){if(alive.current)setError(learnFuture(e,payload)?'O servidor recusou datas futuras. Exclua as linhas indicadas com motivo e consulte novamente.':message(e));}finally{pending.current=false;if(alive.current)setBusy(false);}
  }
  // Pre-fills only safe decisions; similar records stay for the person to decide (similarity is never proof).
  function suggested(r:ImportRow,result:Preview,payload:Params):Decision{
    const keep:Decision={decision:'review',entry_id:null,category_id:null,reason:null,distinct:false};
    if(problemFor(r)||!r.date||r.amount===null||(payload.rows as {ordinal:number;decision:string}[]).some(p=>p.ordinal===r.ordinal&&p.decision==='exclude'))return keep;
    const strong=r.externalId&&parsed?.sourceDigest?result.identities.find(c=>c.external_id===r.externalId):null;
    if(strong)return strong.corrected?keep:{...keep,decision:'duplicate',entry_id:strong.entry_id};
    if(/^pagamento de fatura/i.test(r.description))return {...keep,decision:'ignore',reason:'Pagamento de fatura do cartão: fica fora para a despesa não contar duas vezes.'};
    const amount=r.amount.toString(),day=Date.parse(`${r.date}T00:00:00Z`);
    if(result.candidates.some(c=>c.amount_minor===amount&&Math.abs(Date.parse(`${c.date}T00:00:00Z`)-day)<=3*86400000))return keep;
    const nature=r.amount>0n?'income':'expense',rule=suggestCategory(r,rules,new Set(categories.map(c=>c.id)));
    return {...keep,decision:nature,category_id:rule?.categoryId??null,rule_id:rule?.id??null,rule_revision:rule?.revision??null};
  }
  // The server scopes this snapshot to the batch's immutable destination account.
  // Compare civil dates at UTC midnight, without applying the browser timezone.
  function candidatesFor(r:ImportRow){
    if(!r.date||r.amount===null)return [];
    const amount=r.amount.toString(),date=Date.parse(`${r.date}T00:00:00Z`);
    return preview?.candidates.filter(c=>c.amount_minor===amount&&Math.abs(Date.parse(`${c.date}T00:00:00Z`)-date)<=3*86400000)??[];
  }
  function prepare(){
    if(!preview||!parsed)return;
    const invalid=parsed.statement.rows.some((r,i)=>decisions[i].decision==='review'||(problemFor(r)&&decisions[i].decision!=='exclude')||(['ignore','exclude'].includes(decisions[i].decision)&&!decisions[i].reason?.trim())||(['link','duplicate'].includes(decisions[i].decision)&&!decisions[i].entry_id));
    if(invalid){setError('Resolva todas as linhas e informe o motivo para ignorar ou excluir.');return;}
    if(parsed.statement.rows.some((row,i)=>{
      if(decisions[i].decision==='exclude')return false;
      const identity=row.externalId&&parsed.sourceDigest?preview.identities.find(value=>value.external_id===row.externalId):null;
      return identity?.corrected&&(decisions[i].decision!=='link'||!candidatesFor(row).some(candidate=>candidate.entry_id===decisions[i].entry_id&&candidate.date===row.date&&identity.effective_entry_ids?.includes(candidate.entry_id)));
    })){setError('A cadeia foi corrigida. Escolha explicitamente um substituto efetivo compatível e consulte novamente se necessário.');return;}
    if(parsed.statement.rows.some((r,i)=>['income','expense'].includes(decisions[i].decision)&&candidatesFor(r).length>0&&!decisions[i].distinct)){
      setError('Há possíveis correspondências. Confirme explicitamente que cada criação com candidatos é uma movimentação distinta.');return;
    }
    request.current={id:crypto.randomUUID(),data:{...data(),snapshot:preview}};setReview(true);setError('');
  }
  async function confirm(){
    if(pending.current||!request.current)return;pending.current=true;setBusy(true);setError('');
    const saved=request.current;let confirmed=false;
    try {const raw=await call('confirm_personal_import',{p_request_id:saved.id,p_data:saved.data});const value=readImportReceipt(raw,saved,snapshot.space_id);
      confirmed=true;if(alive.current){setReceipt(value as unknown as Batch);clear();await afterWrite();await history();}}
    catch(e){if(alive.current)setError(!confirmed&&learnFuture(e,saved.data)?'O dia financeiro mudou ou a revisão continha datas futuras. Exclua as linhas indicadas ou consulte novamente.':confirmed?'Importação confirmada pelo recibo. Não foi possível atualizar saldos ou histórico. Use Atualizar saldos para consultar novamente; não crie outro pedido.':message(e)+' Se a resposta se perdeu, repita este mesmo pedido para recuperar o recibo.');}
    finally{pending.current=false;if(alive.current)setBusy(false);}
  }
  async function undo(previewOnly:boolean){
    if(pending.current||!undoTarget||!reason.trim())return;pending.current=true;setBusy(true);setError('');undoRequest.current??=crypto.randomUUID();
    let confirmed=false;
    try {const result=envelope(await call('undo_personal_import',{p_request_id:undoRequest.current,p_batch_id:undoTarget.batch_id,p_reason:reason,p_preview:previewOnly}),snapshot.space_id);
      if(result.batch_id!==undoTarget.batch_id||!Array.isArray(result.effects))throw new Error('Recibo inválido');confirmed=!previewOnly;if(alive.current){if(previewOnly){setUndoEffects(result.effects as typeof undoEffects);setUndoReady(true);}else{setBatches(old=>old.map(b=>b.batch_id===undoTarget.batch_id?{...b,undone:true}:b));setUndoTarget(null);setUndoReady(false);await afterWrite();await history();}}}
    catch(e){if(alive.current)setError(confirmed?'Lote desfeito pelo recibo. Não foi possível atualizar os saldos. Use Atualizar saldos para consultar novamente.':message(e));}finally{pending.current=false;if(alive.current)setBusy(false);}
  }
  const filtered=parsed?.statement.rows.map((r,index)=>({r,index})).filter(({r,index})=>filter==='all'||(filter==='errors'?!!problemFor(r):filter==='review'?decisions[index].decision==='review':candidatesFor(r).length>0))??[];
  const visible=filtered.slice(page*20,(page+1)*20);
  const totals=parsed?.statement.rows.reduce((s,r)=>({income:s.income+(r.amount&&r.amount>0n?r.amount:0n),expense:s.expense+(r.amount&&r.amount<0n?-r.amount:0n)}),{income:0n,expense:0n});
  const selectedTotals=parsed?.statement.rows.reduce((sum,row,i)=>({income:sum.income+(!problemFor(row)&&decisions[i].decision==='income'&&row.amount!==null&&row.amount>0n?row.amount:0n),expense:sum.expense+(!problemFor(row)&&decisions[i].decision==='expense'&&row.amount!==null&&row.amount<0n?-row.amount:0n)}),{income:0n,expense:0n});
  return <section className="panel personal-panel imports"><h2>Importar extrato</h2><p>{live ? 'Selecione um extrato de conta em reais, no formato OFX ou CSV. Confira a prévia antes de confirmar. A prévia não grava movimentações nem altera o saldo.' : 'Somente arquivos fictícios OFX/CSV de conta bancária BRL. O arquivo é lido neste computador. Nenhum saldo muda antes da confirmação.'}</p>
    <p>Transferências, aberturas e pagamentos de fatura devem ser registrados em seus fluxos próprios e vinculados aqui. Não os classifique como receita ou despesa.</p>
    {error&&<p role="alert" className="form-error">{error}</p>}{busy&&<p role="status">Processando…</p>}
    {!parsed&&<fieldset disabled={busy}><legend>Arquivo e interpretação</legend>{!cardFile&&<label>Conta financeira<select value={account} onChange={e=>setAccount(e.target.value)}>{snapshot.accounts.filter(a=>!a.archived_at).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
      <label>{live ? 'Arquivo do extrato' : 'Arquivo fictício'}<input ref={file} type="file" accept=".csv,.ofx,text/csv,application/x-ofx" onChange={()=>void pick()}/></label>{detected&&<p className="import-detected" role="status">{detected.kind==='unknown'?'Formato não reconhecido. Confira a leitura abaixo.':`Reconhecido: ${detected.label}.`}</p>}
      {cardFile?<CardImport key={cardFile.name+cardFile.lastModified} rpc={rpc} snapshot={snapshot} file={cardFile} encoding={encoding} afterWrite={afterWrite}/>:<><details className="import-settings" open={!detected?.mapping}><summary>Ajustar leitura do arquivo</summary><div className="import-settings-grid"><label>Formato<select value={format} onChange={e=>setFormat(e.target.value as 'csv'|'ofx')}><option value="csv">CSV</option><option value="ofx">OFX bancário</option></select></label>
      <label>Encoding<select value={encoding} onChange={e=>setEncoding(e.target.value as typeof encoding)}><option value="utf-8">UTF-8</option><option value="windows-1252">Windows-1252 (confirmar leitura)</option></select></label>
      {format==='csv'?<><label>Separador<select value={mapping.delimiter} onChange={e=>setMapping({...mapping,delimiter:e.target.value as CsvMapping['delimiter']})}><option value=";">Ponto e vírgula</option><option value=",">Vírgula</option><option value={'\t'}>Tabulação</option></select></label>
        <label>Data<select value={mapping.dateFormat} onChange={e=>setMapping({...mapping,dateFormat:e.target.value as 'br'|'iso'})}><option value="br">dd/mm/aaaa</option><option value="iso">aaaa-mm-dd</option></select></label>
        <label>Separador decimal<select value={mapping.decimal} onChange={e=>setMapping({...mapping,decimal:e.target.value as ','|'.'})}><option value=",">Vírgula (1.234,56)</option><option value=".">Ponto (1,234.56)</option></select></label>
        <label>Linha do cabeçalho<input type="number" min="1" max="10000" value={mapping.header+1} onChange={e=>setMapping({...mapping,header:Number(e.target.value)-1})}/></label>
        <label>Valores em<select value={mapping.amount===undefined?'split':'single'} onChange={e=>setMapping({...mapping,amount:e.target.value==='single'?2:undefined,credit:e.target.value==='split'?2:undefined,debit:e.target.value==='split'?3:undefined})}><option value="single">Uma coluna assinada</option><option value="split">Crédito e débito separados</option></select></label>
        {(['date','description',...(mapping.amount===undefined?['credit','debit']:['amount']),'id'] as (keyof typeof columnLabels)[]).map(key=><label key={key}>Coluna {columnLabels[key]}<input type="number" min="1" max="64" value={mapping[key]===undefined?'':Number(mapping[key])+1} onChange={e=>setMapping({...mapping,[key]:e.target.value?Number(e.target.value)-1:undefined})}/></label>)}
        <label><input type="checkbox" checked={mapping.invert} onChange={e=>setMapping({...mapping,invert:e.target.checked})}/>Inverter sinais explicitamente</label></>:<label>Número do extrato no arquivo<input type="number" min="1" value={statementIndex+1} onChange={e=>setStatementIndex(Number(e.target.value)-1)}/></label>}</div></details><button type="button" className="button primary" onClick={()=>void parse()}>Interpretar arquivo</button></>}</fieldset>}
    <button type="button" className="button secondary" onClick={()=>{if(!pending.current)clear();}}>Cancelar e limpar arquivo</button>
    {parsed&&<><p>{parsed.statement.rows.length} linhas · {parsed.statement.parser} · prévia sem gravação</p>{totals&&<section aria-label="Movimentação bruta interpretada"><p>Bruto das linhas interpretadas: entradas <Money minor={totals.income.toString()}/> · saídas <Money minor={totals.expense.toString()}/></p><p>Inclui ignoradas, excluídas e vínculos; não representa receita, despesa ou alteração de saldo.</p></section>}
      {selectedTotals&&<section aria-label="Novas receitas e despesas selecionadas"><p>Selecionadas para criar, sujeitas à validação do banco: receitas <Money minor={selectedTotals.income.toString()}/> · despesas <Money minor={selectedTotals.expense.toString()}/></p><p>Vínculos e já observadas não criam dinheiro. Transferências, aberturas e pagamentos devem ser vinculados nos fluxos próprios.</p></section>}
      <p>Período: {[...parsed.statement.rows.map(r=>r.date).filter(Boolean)].sort().at(0)??'Não identificado'} a {[...parsed.statement.rows.map(r=>r.date).filter(Boolean)].sort().at(-1)??'Não identificado'}</p>
      {preview&&<p className="import-summary" role="status"><strong>{decisions.filter(d=>['income','expense'].includes(d.decision)).length} novos lançamentos</strong> · {decisions.filter(d=>d.decision==='duplicate').length} já importados · {decisions.filter(d=>['ignore','exclude'].includes(d.decision)).length} fora do lote · {decisions.filter(d=>d.decision==='review').length} para você decidir</p>}<button type="button" disabled={busy} className="button secondary" onClick={()=>void consult()}>Consultar correspondências</button>
      {preview?.previous.map(p=><p key={p.batch_id}>Arquivo já observado: {p.undone?'lote desfeito':'lote ativo'} · {p.batch_id}{p.undone&&<label><input type="checkbox" checked={reimport===p.batch_id} onChange={e=>{setReimport(e.target.checked?p.batch_id:null);setReview(false);request.current=null;}}/>Reimportar após desfazer explicitamente</label>}</p>)}
      <label>Filtrar revisão<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}><option value="all">Todas as linhas</option><option value="review">Sem decisão</option><option value="errors">Com problemas</option><option value="probable">Com possíveis correspondências</option></select></label>
      <fieldset disabled={busy}><legend>Ações sobre linhas selecionadas</legend><p>{selected.size} selecionadas. Apenas linhas válidas e sem identidade forte ocupada receberão a natureza escolhida.</p>
        {(['income','expense'] as const).map(nature=><button key={nature} type="button" onClick={()=>{parsed.statement.rows.forEach((r,i)=>{if(selected.has(i)&&!problemFor(r)&&r.amount!==null&&(nature==='income'?r.amount>0n:r.amount<0n)&&!preview?.identities.some(c=>parsed.sourceDigest&&r.externalId&&c.external_id===r.externalId))edit(i,{decision:nature,entry_id:null});});}}>Marcar selecionadas como {nature==='income'?'receitas':'despesas'}</button>)}
        <label>Motivo para ignorar selecionadas<input maxLength={300} value={bulkReason} onChange={e=>setBulkReason(e.target.value)}/></label><button type="button" disabled={!bulkReason.trim()} onClick={()=>{parsed.statement.rows.forEach((r,i)=>{if(selected.has(i)&&!problemFor(r))edit(i,{decision:'ignore',reason:bulkReason,entry_id:null});});}}>Ignorar selecionadas com motivo</button>
      </fieldset>
      <ol className="import-lines">{visible.map(({r,index})=>{const d=decisions[index];const candidates=candidatesFor(r);
        const strong=r.externalId&&parsed.sourceDigest?preview?.identities.find(c=>c.external_id===r.externalId):null;
        const corrected=strong?.corrected===true;
        const compatible=corrected?candidates.filter(c=>c.date===r.date&&strong.effective_entry_ids?.includes(c.entry_id)):candidates;
        const suggestion=suggestCategory(r,rules,new Set(categories.map(c=>c.id)));
        return <li key={r.ordinal}><label><input type="checkbox" checked={selected.has(index)} onChange={e=>setSelected(old=>{const next=new Set(old);if(e.target.checked)next.add(index);else next.delete(index);return next;})}/>Selecionar linha {r.ordinal}</label><h3>Linha {r.ordinal}: {r.description||'Sem descrição'}</h3><p>{r.date??'Data inválida'} · {r.amount!==null?<Money minor={r.amount.toString()}/>:'Valor inválido'}</p>
          {problemFor(r)&&<p role="alert">{problemFor(r)}</p>}<p>{!preview?'Consulte correspondências antes de confirmar':strong?'Identidade bancária já observada':candidates.length?'Possível correspondência; semelhança não prova duplicidade':'Aparentemente nova; revise a natureza'}</p>
          {corrected&&<p>O registro anteriormente observado foi corrigido. <Link to={`/app/movimentacoes/${strong.entry_id}`}>Ver original e cadeia de correções</Link>. {compatible.length?'Escolha explicitamente o substituto efetivo compatível para vincular. Nenhum lançamento adicional será criado.':'Não há substituto efetivo compatível nesta conta, data e valor. Confira a cadeia pelo fluxo financeiro aprovado e consulte novamente.'}</p>}
          {candidates.some(c=>c.date!==r.date)&&<p>Possíveis correspondências em {[...new Set(candidates.filter(c=>c.date!==r.date).map(c=>c.date))].join(', ')}. Não é possível vincular com datas diferentes. Corrija o registro anterior pelo fluxo financeiro aprovado e consulte novamente, ou confirme que é uma movimentação distinta.</p>}
          <label>Decisão da linha {r.ordinal}<select disabled={busy} value={d.decision} onChange={e=>edit(index,{decision:e.target.value,entry_id:null})}>{(problemFor(r)?['review','exclude']:corrected?['review','link']:['review',...(strong?[]:['income','expense']), 'link','duplicate','ignore']).map(v=><option key={v} value={v}>{labels[v]}</option>)}</select></label>
          {['link','duplicate'].includes(d.decision)&&<label>Registro existente da linha {r.ordinal}<select value={d.entry_id??''} onChange={e=>edit(index,{entry_id:e.target.value||null})}><option value="">Selecione um registro com mesma conta, data, valor e sinal</option>{compatible.map(c=><option key={c.line_id} value={c.entry_id} disabled={c.date!==r.date}>{c.date} · {c.kind==='opening'?'abertura':c.kind} · {c.description}{c.date!==r.date?' · data divergente':''}</option>)}</select></label>}
          {['income','expense'].includes(d.decision)&&<><label>Categoria da linha {r.ordinal}<select value={d.category_id??''} onChange={e=>edit(index,{category_id:e.target.value||null})}><option value="">Não classificado</option>{categories.filter(c=>c.kind===d.decision).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            {suggestion&&<p>Sugestão: regra “{suggestion.pattern}” ({suggestion.operator==='contains'?'contém':'igual'}), prioridade {suggestion.priority}, versão {suggestion.revision}. <button type="button" onClick={()=>edit(index,{category_id:suggestion.categoryId,rule_id:suggestion.id,rule_revision:suggestion.revision})}>Aceitar sugestão da linha {r.ordinal}</button></p>}
            <label><input type="checkbox" checked={d.distinct} onChange={e=>edit(index,{distinct:e.target.checked})}/>Confirmo que esta é uma movimentação distinta dos candidatos</label></>}
          {['ignore','exclude'].includes(d.decision)&&<label>Motivo da linha {r.ordinal}<input maxLength={300} value={d.reason??''} onChange={e=>edit(index,{reason:e.target.value})}/></label>}
        </li>;})}</ol><div className="ledger-actions"><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Página anterior</button><span>Página {page+1} de {Math.max(1,Math.ceil(filtered.length/20))}</span><button disabled={(page+1)*20>=filtered.length} onClick={()=>setPage(p=>p+1)}>Próxima página</button></div>
      <button disabled={busy||!preview} className="button primary" onClick={prepare}>Revisar confirmação</button>
      {review&&<section aria-label="Resumo final"><h3>Confirmar lote inteiro</h3><p>Nenhum lançamento será criado para linhas vinculadas, ignoradas ou excluídas.</p><ul>{Object.entries(labels).filter(([key])=>key!=='review').map(([key,label])=><li key={key}>{label}: {decisions.filter(d=>d.decision===key).length}</li>)}</ul><button className="button primary" disabled={busy} onClick={()=>void confirm()}>Confirmar importação</button></section>}
    </>}
    {receipt&&<section role="status"><h3>Importação confirmada</h3><p>Recibo: {receipt.batch_id} · {receipt.rows.length} decisões registradas.</p>{receipt.rows.filter(r=>r.reconciled_from_entry_id).map(r=><p key={r.ordinal}>Linha {r.ordinal}: vínculo explícito ao substituto registrado; identidade histórica preservada.</p>)}</section>}
    <h2>Histórico de importações</h2><ul>{batches.map(b=><li key={b.batch_id}><details><summary>{b.created_at.slice(0,10)} · {b.rows.length} linhas · {b.undone?'Desfeito':'Confirmado'} · {b.batch_id.slice(-8)}</summary><p>Identificador: {b.batch_id}</p><ul>{b.rows.map(r=><li key={r.ordinal}>Linha {r.ordinal}: {labels[r.decision]} {r.amount_minor&&<Money minor={r.amount_minor}/>} {r.entry_id&&<Link to={`/app/movimentacoes/${r.entry_id}`}>Ver registro financeiro</Link>}</li>)}</ul></details>{!b.undone&&<button disabled={busy} onClick={()=>{setUndoTarget(b);setReason('');setUndoReady(false);undoRequest.current=null;}}>Desfazer lote {b.batch_id.slice(-8)}</button>}</li>)}</ul>
    {batches.some(b=>b.rows.some(r=>r.reconciled_from_entry_id))&&<details><summary>Reconciliações de substitutos</summary><ul>{batches.flatMap(b=>b.rows.filter(r=>r.reconciled_from_entry_id).map(r=><li key={`${b.batch_id}:${r.ordinal}`}>Lote {b.batch_id.slice(-8)}, linha {r.ordinal}: <Link to={`/app/movimentacoes/${r.reconciled_from_entry_id}`}>Ver origem reconciliada</Link> → <Link to={`/app/movimentacoes/${r.entry_id}`}>Ver substituto escolhido</Link>. O histórico permanece após desfazer o vínculo.</li>))}</ul></details>}
    {more&&<button disabled={busy} onClick={()=>void history(batches.at(-1)?.batch_id).catch(()=>setError('Histórico indisponível.'))}>Carregar mais importações</button>}
    {batches.some(b=>b.rows.some(r=>r.rule))&&<details><summary>Origem das categorias importadas</summary><ul>{batches.flatMap(b=>b.rows.filter(r=>r.rule).map(r=><li key={`${b.batch_id}:${r.ordinal}`}>Lote {b.batch_id.slice(-8)}, linha {r.ordinal}: regra “{r.rule!.pattern}”, versão {r.rule!.revision}. Esta referência histórica permanece mesmo após editar ou remover a regra.</li>))}</ul></details>}
    {undoTarget&&undoReady&&<section aria-label="Efeitos do desfazer"><h3>Efeitos validados pelo banco</h3><ul>{undoEffects.map(effect=><li key={effect.entry_id}>{effect.date} · Variação de caixa: <Money minor={effect.cash_delta_minor}/></li>)}</ul>{undoEffects.length===0&&<p>Somente vínculos serão desativados; nenhuma compensação financeira.</p>}</section>}
    {undoTarget&&<section aria-label="Desfazer importação"><h3>Desfazer lote</h3><p>Somente registros criados serão compensados na data original. Os saldos históricos serão recalculados. Vínculos com registros manuais serão desativados; os registros manuais permanecerão intactos. Dependências posteriores podem impedir todo o desfazer.</p><label>Motivo para desfazer<input maxLength={300} value={reason} onChange={e=>{setReason(e.target.value);setUndoReady(false);undoRequest.current=null;}}/></label><button disabled={busy||!reason.trim()} onClick={()=>void undo(true)}>Verificar dependências</button>{undoReady&&<button disabled={busy} onClick={()=>void undo(false)}>Confirmar desfazer</button>}<button disabled={busy} onClick={()=>setUndoTarget(null)}>Cancelar desfazer</button></section>}
  </section>;
}
