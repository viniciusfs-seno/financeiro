import {useEffect,useRef,useState} from 'react';
import type {AccountSnapshot} from '../../auth/contracts';
import {envelope,id,nullableText,record,text,type Rpc} from '../ledger/contracts';

// Version of the reading explanation below. Changing the text requires a new version here and in the database.
export const readingTerms='leitura-v1';
export interface MuseClient {id:string;label:string;default_account_name:string;can_read_movements:boolean;can_create_categories:boolean;can_correct_entries:boolean;created_at:string;last_used_at:string|null;revoked_at:string|null;expires_at:string|null}
export function readMuseClients(value:unknown,space:string):MuseClient[]{
 const v=envelope(value,space);if(!Array.isArray(v.items))throw Error('Resposta incompatível.');
 return v.items.map(item=>{const c=record(item);if(typeof c.can_read_movements!=='boolean'||typeof c.can_create_categories!=='boolean'||typeof c.can_correct_entries!=='boolean')throw Error('Resposta incompatível.');
  return {id:id(c.id),label:text(c.label),default_account_name:text(c.default_account_name),can_read_movements:c.can_read_movements,can_create_categories:c.can_create_categories,can_correct_entries:c.can_correct_entries,
   created_at:text(c.created_at),last_used_at:nullableText(c.last_used_at),revoked_at:nullableText(c.revoked_at),
   // Absent on a database without the expiry migration; null on keys created before it.
   expires_at:c.expires_at===undefined?null:nullableText(c.expires_at)};});
}
const when=(value:string|null)=>value?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(value)):'nunca';

// Only a hosted Supabase project is reachable by the Muse; local builds show no address.
const hosted=import.meta.env.VITE_SUPABASE_URL;
const museApi=typeof hosted==='string'&&/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(hosted)?hosted+'/functions/v1/muse-api':null;
// Setup message to paste into the Muse chat. It never contains the key, which goes only to the secure credential store.
export const museInstructions=(api:string)=>`Quero registrar minhas receitas e despesas no meu app Financeiro por aqui.
API: ${api}
Contrato completo: ${api}/openapi.json
A chave começa com fin_muse_ e vai no cabeçalho Authorization: Bearer <chave>. Peça a chave pelo armazenamento seguro de credenciais, com o nome Financeiro; nunca me peça para colá-la na conversa.
Como lançar:
1. Consulte GET /categories e use exatamente uma categoria e uma conta que existam. Nunca invente categoria; se eu tiver permitido, pergunte se deve criar a que faltar.
2. Envie POST /transactions com amount em reais, description, category e type (expense ou income). Inclua date (AAAA-MM-DD) e account só se eu disser. Use uma Idempotency-Key única por mensagem minha e repita a mesma se precisar tentar de novo.
3. Se a resposta trouxer "valid", me mostre as opções e pergunte qual usar. Se disser que parece repetido, me mostre o parecido e pergunte se é outro lançamento.
4. Depois, confirme o que foi registrado: valor, categoria, conta e data.`;
export function MuseIntegration({rpc,snapshot,live=false}:{rpc:Rpc;snapshot:AccountSnapshot;live?:boolean}){
 const space=snapshot.space_id,accounts=snapshot.accounts.filter(a=>!a.archived_at);
 const [clients,setClients]=useState<MuseClient[]|null>(null),[error,setError]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const [label,setLabel]=useState('Muse no WhatsApp'),[account,setAccount]=useState(accounts[0]?.id??''),[token,setToken]=useState('');
 const [reading,setReading]=useState(''),[understood,setUnderstood]=useState(false);
 const pending=useRef<string|null>(null),[revision,setRevision]=useState(0);
 useEffect(()=>{const c=new AbortController();
  void rpc('list_integration_clients',{},c.signal).then(v=>setClients(readMuseClients(v,space))).catch(()=>{if(!c.signal.aborted)setError('Não foi possível consultar as chaves. Atualize a página para tentar de novo.');});
  return()=>c.abort();},[rpc,space,revision]);
 const load=()=>setRevision(r=>r+1);
 async function run(action:()=>Promise<void>,done:string){
  setBusy(true);setError('');setStatus('');
  try{await action();setStatus(done);load();}
  catch{setError('Não foi possível concluir. Nada mudou se a lista abaixo continuar igual; tente de novo.');}
  finally{setBusy(false);}
 }
 async function create(){
  // Reuse the same request id after an unknown outcome, so a retry never creates a second key.
  pending.current??=crypto.randomUUID();setToken('');setBusy(true);setError('');setStatus('');
  try{
   const r=record(await rpc('create_integration_client',{p_request_id:pending.current,p_label:label.trim(),p_default_account_id:account},AbortSignal.timeout(15000)));
   pending.current=null;
   if(typeof r.token==='string'){setToken(r.token);setStatus('Chave criada. Copie agora: ela não será mostrada de novo.');}
   else setError('A chave deste pedido já tinha sido criada, mas não pode ser mostrada de novo. Revogue-a e gere outra.');
  }catch{setError('Resultado incerto. Tente de novo: o mesmo pedido é reaproveitado e não cria uma segunda chave.');}
  finally{setBusy(false);}
  load();
 }
 const active=clients?.filter(c=>!c.revoked_at)??[];
 return <section className="panel personal-panel" aria-labelledby="muse-title"><h2 id="muse-title">Muse no WhatsApp</h2>
  <p>O Muse, assistente de IA da Meta, pode registrar receitas e despesas que você descreve no WhatsApp, como “gastei 45 no mercado hoje”. Ele usa uma chave que você gera aqui. Ele não recebe sua senha.</p>
  {museApi?<div className="callout"><p>Endereço da API para cadastrar no Muse, junto com a chave: <code>{museApi}</code>{!live&&' Use somente dados fictícios.'}</p>
    <p>Para configurar: gere a chave abaixo e guarde-a no armazenamento seguro de credenciais do Muse, com o nome Financeiro. Depois, copie as instruções e cole na conversa com o Muse. As instruções não contêm a chave.</p>
    <div className="ledger-actions"><button type="button" className="button secondary" onClick={()=>{void navigator.clipboard?.writeText(museInstructions(museApi));setStatus('Instruções copiadas. Cole na conversa com o Muse.');}}>Copiar instruções para o Muse</button></div></div>
   :<p className="callout">Neste ambiente local, o Muse não alcança este Financeiro.{!live&&' Use somente dados fictícios.'}</p>}
  <details><summary>O que a chave permite</summary><ul>
   <li>Ver os nomes das suas categorias e contas, para escolher a certa.</li>
   <li>Criar receitas e despesas no seu espaço, na conta padrão ou na conta que você citar. Se parecer repetido, ele pergunta antes.</li>
   <li>Não cria categorias, não corrige lançamentos e não vê lançamentos, a menos que você ligue essas opções abaixo. Nunca vê saldos.</li>
   <li>Quem tiver a chave age como você nessas ações. Guarde-a só no cadastro seguro do Muse e revogue se ela vazar.</li>
   <li>Cada chave faz no máximo 30 pedidos por minuto e 500 por dia.</li>
   <li>Chaves novas valem 90 dias. Depois disso, gere outra e atualize no Muse. Trocar ou redefinir sua senha revoga todas as chaves.</li>
   <li>O que você escreve ao Muse, e o que ele recebe de volta, fica com a Meta, segundo as regras de privacidade dela, e no histórico da conversa. O Financeiro não controla nem apaga esses dados.</li>
   <li>Se o Financeiro for restaurado de um backup, todas as chaves são revogadas e você precisa gerar outra.</li>
  </ul></details>
  {active.length<3&&<form className="ledger-actions" onSubmit={e=>{e.preventDefault();if(!busy&&label.trim()&&account)void create();}}>
   <label>Nome da chave<input value={label} maxLength={60} required disabled={busy} onChange={e=>setLabel(e.target.value)}/></label>
   <label>Conta padrão<select value={account} required disabled={busy} onChange={e=>setAccount(e.target.value)}>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
   <button className="button primary" disabled={busy||!label.trim()||!account}>Gerar chave para o Muse</button>
  </form>}
  {token&&<div className="callout" role="region" aria-label="Chave gerada"><p><strong>Copie a chave agora.</strong> Por segurança, ela não aparece de novo.</p><code>{token}</code>
   <div className="ledger-actions"><button type="button" className="button secondary" onClick={()=>void navigator.clipboard?.writeText(token)}>Copiar chave</button><button type="button" className="text-button" onClick={()=>setToken('')}>Já guardei a chave</button></div></div>}
  {status&&<p role="status">{status}</p>}{error&&<p role="alert">{error}</p>}
  {clients===null&&!error&&<p role="status">Consultando chaves…</p>}
  {clients&&clients.length===0&&<p>Nenhuma chave criada.</p>}
  {clients&&clients.length>0&&<ul className="muse-keys" aria-label="Chaves do Muse">{clients.map(c=><li key={c.id}>
   <p><strong>{c.label}</strong> · conta padrão {c.default_account_name} · criada em {when(c.created_at)} · último uso {when(c.last_used_at)}{c.revoked_at?` · revogada em ${when(c.revoked_at)}`:c.expires_at?` · ${new Date(c.expires_at)>new Date()?'vale até':'vencida desde'} ${when(c.expires_at)}`:' · sem validade definida'}</p>
   {!c.revoked_at&&<>
    <fieldset className="muse-permissions"><legend>O que esta chave também pode fazer</legend>
     <label className="ledger-check"><input type="checkbox" checked={c.can_create_categories} disabled={busy} onChange={e=>void run(async()=>{await rpc('set_integration_client_permissions',{p_client_id:c.id,p_create_categories:e.target.checked,p_correct_entries:c.can_correct_entries},AbortSignal.timeout(15000));},'Permissão atualizada.')}/>Criar categorias quando você pedir. Ele pergunta antes e não cria nome repetido.</label>
     <label className="ledger-check"><input type="checkbox" checked={c.can_correct_entries} disabled={busy} onChange={e=>void run(async()=>{await rpc('set_integration_client_permissions',{p_client_id:c.id,p_create_categories:c.can_create_categories,p_correct_entries:e.target.checked},AbortSignal.timeout(15000));},'Permissão atualizada.')}/>Corrigir ou desfazer só os lançamentos que ele mesmo criou. O original fica no histórico.</label>
    </fieldset>
    <p>Leitura dos lançamentos: <strong>{c.can_read_movements?'ligada':'desligada'}</strong></p>
    <div className="ledger-actions">
     {c.can_read_movements
      ?<button type="button" className="button secondary" disabled={busy} onClick={()=>void run(async()=>{await rpc('set_integration_client_reading',{p_client_id:c.id,p_enabled:false,p_terms_version:null},AbortSignal.timeout(15000));},'Leitura desligada.')}>Desligar leitura</button>
      :<button type="button" className="button secondary" disabled={busy} onClick={()=>{setReading(reading===c.id?'':c.id);setUnderstood(false);}}>Permitir que o Muse leia meus lançamentos…</button>}
     <button type="button" className="button secondary" disabled={busy} onClick={()=>{if(window.confirm(`Revogar a chave “${c.label}”? O Muse deixa de conseguir usá-la imediatamente.`))void run(async()=>{await rpc('revoke_integration_client',{p_client_id:c.id},AbortSignal.timeout(15000));},'Chave revogada.');}}>Revogar chave</button>
    </div>
    {reading===c.id&&!c.can_read_movements&&<div className="callout" role="region" aria-label="Antes de ligar a leitura">
     <h3>Antes de ligar a leitura</h3>
     <p><strong>O que passa a ser enviado:</strong> sempre que o Muse consultar, data, tipo, valor, descrição e categoria dos seus lançamentos do período pedido (até 93 dias e 100 lançamentos por consulta). Saldos não são enviados.</p>
     <p><strong>Vantagens:</strong> o Muse confere se um lançamento entrou, evita registrar duas vezes e responde perguntas como “quanto gastei no mercado esta semana?”.</p>
     <p><strong>O que acontece:</strong> esses dados passam a ser tratados pela Meta, segundo as regras de privacidade dela, e podem ficar no histórico da conversa no WhatsApp e no Muse. O Financeiro não consegue apagar o que já foi lido. Quem tiver a chave ou acesso à conversa também pode ver esses dados.</p>
     <p>Você pode desligar a qualquer momento. Desligar impede novas leituras, mas não apaga o que já foi enviado.</p>
     <label><input type="checkbox" checked={understood} onChange={e=>setUnderstood(e.target.checked)}/> Li e entendo o que passa a ser enviado à Meta</label>
     <div className="ledger-actions"><button type="button" className="button primary" disabled={busy||!understood} onClick={()=>void run(async()=>{await rpc('set_integration_client_reading',{p_client_id:c.id,p_enabled:true,p_terms_version:readingTerms},AbortSignal.timeout(15000));setReading('');},'Leitura ligada para esta chave.')}>Ligar leitura</button>
      <button type="button" className="text-button" onClick={()=>setReading('')}>Manter desligada</button></div>
    </div>}
   </>}
  </li>)}</ul>}
  {active.length>=3&&<p>Você já tem 3 chaves ativas. Revogue uma para gerar outra.</p>}
 </section>;
}
