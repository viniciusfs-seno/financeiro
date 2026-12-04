import {useEffect,useRef,useState} from 'react';
import type {Rpc} from '../ledger/contracts';
import {buildExportPackage,canonicalJson,verifyExportPackage} from '../../../../../packages/domain/src/privacy-export';
import {useOperationProtection,useProtectedOperations} from '../../pwa/protection';

export async function browserDigest(s:string){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
export interface PrivacyAccess {user:string;reauthenticate:(password:string)=>Promise<void>}
export function Privacy({rpc,access,space,hidden=false,live=false}:{rpc:Rpc;access:PrivacyAccess;space:string|null;hidden?:boolean;live?:boolean}){
 const [password,setPassword]=useState(''),[scope,setScope]=useState(space?'space':'personal'),[busy,setBusy]=useState(false);
 const [uncertain,setUncertain]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('');
 const [download,setDownload]=useState<string|null>(null),[simulation,setSimulation]=useState<unknown>(null);
 const [protocol,setProtocol]=useState<{id:string;status:string}|null>(null);
 const request=useRef<{id:string;kind:'export'|'erasure_simulation';scope:string|null}|null>(null);
 const pending=useRef(false),alive=useRef(true);useOperationProtection(busy||uncertain);
 const protectedOperation=useProtectedOperations();
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>()=>{if(download)URL.revokeObjectURL(download);},[download]);
 async function submit(kind:'export'|'erasure_simulation'){
  if(pending.current||(!request.current&&protectedOperation))return;
  pending.current=true;setBusy(true);setError('');setStatus('');setDownload(null);setSimulation(null);let committed=false;
  try{
   await access.reauthenticate(password);setPassword('');
   if(!alive.current)return;
   const original=request.current??{id:crypto.randomUUID(),kind,scope:scope==='space'?space:null};request.current=original;
   const r=await rpc('request_personal_privacy_package',{p_request_id:original.id,p_kind:original.kind,p_space_id:original.scope},AbortSignal.timeout(15000)) as Record<string,unknown>;
   if(r.request_id!==original.id||r.version!==1||r.destructive_execution_enabled!==false
    ||r.status!==(original.kind==='export'?'ready':'simulated')||typeof r.replayed!=='boolean')throw Error('INCOMPATIBLE_PRIVACY_RECEIPT');
   committed=true;if(!alive.current)return;setProtocol({id:original.id,status:r.status as string});
   const result=await rpc('get_personal_privacy_package',{p_request_id:original.id},AbortSignal.timeout(15000)) as Record<string,unknown>;
   if(result.request_id!==original.id||result.version!==1)throw Error('INCOMPATIBLE_PRIVACY_PACKAGE');
   if(original.kind==='export'){
    const p=await buildExportPackage(result.package,access.user,browserDigest);await verifyExportPackage(p,browserDigest);
    if(!alive.current)return;
    const blob=new Blob([canonicalJson(p)],{type:'application/json'});setDownload(URL.createObjectURL(blob));
    setStatus('Pacote completo conferido. Baixe em dispositivo privado; nenhuma movimentação foi criada.');
   }else{
    const s=result.package as Record<string,unknown>;
    if(s.actor_id!==access.user||s.simulation_only!==true||s.destructive_execution_enabled!==false)throw Error('INCOMPATIBLE_PRIVACY_SIMULATION');
    setSimulation(s.dataset_counts);setStatus('Simulação concluída. Nenhum dado ou identidade foi eliminado.');
   }
   request.current=null;setUncertain(false);
  }catch(e){
   if(!alive.current)return;
   const code=(e as {code?:string}).code;
   if(!request.current){setError('Não foi possível reautenticar. Nenhuma solicitação foi enviada.');}
   else if(committed&&code==='55000'&&(e as {message?:string}).message==='PRIVACY_PACKAGE_LEGACY_FORMAT'){
    request.current=null;setUncertain(false);
    setError('Protocolo legado preservado, mas seu formato não permite download completo verificável. Uma exportação no formato atual exige nova solicitação explícita, com outra data-base.');
   }
   else if(committed&&code==='42501'&&(e as {message?:string}).message==='PRIVACY_PACKAGE_UNAVAILABLE'){
    // The receipt proves the request committed. Expiry/revocation is a
    // definitive download denial, not an unknown financial outcome.
    request.current=null;setUncertain(false);
    setError('Protocolo confirmado, mas o arquivo expirou, foi revogado ou não está mais disponível. Nenhum dado foi baixado. Uma nova solicitação exige sua escolha explícita.');
   }
   else if(!uncertain&&!committed&&['22023','42501','54000','55000','PT409'].includes(code??'')){
    request.current=null;setError('Solicitação recusada ou cobertura não demonstrável. Revise a sessão e o escopo antes de tentar novamente.');
   }else{setUncertain(true);setError(committed?'Solicitação confirmada; download indisponível. Recupere o mesmo protocolo, sem criar outro.':'Resultado desconhecido. Preserve esta sessão e recupere o pedido original.');}
  }finally{setPassword('');pending.current=false;if(alive.current)setBusy(false);}
 }
 return <section hidden={hidden} className="panel personal-panel" aria-label={live ? 'Privacidade e dados pessoais' : 'Privacidade e dados locais'}><h2>Seus dados e solicitações</h2>
  <p>{!live && 'Ambiente de teste com dados fictícios. '}Exportação não é backup; simular exclusão não apaga registros. Nenhuma eliminação irreversível está habilitada.</p>
  <label>Escopo<select value={scope} disabled={busy||uncertain} onChange={e=>{setScope(e.target.value);setDownload(null);setSimulation(null);}}>{space&&<option value="space">Este espaço pessoal</option>}<option value="personal">Pacote pessoal integral autorizado</option></select></label>
  <label>{live ? 'Senha para reautenticar' : 'Senha local para reautenticar'}<input type="password" autoComplete="current-password" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
  <p>A autorização recente é verificada no servidor. A senha não integra o pacote, protocolo ou armazenamento da aplicação.</p>
  <div className="ledger-actions"><button className="button primary" disabled={busy||!password||(!uncertain&&protectedOperation)} onClick={()=>void submit('export')}>{uncertain?'Recuperar protocolo original':'Preparar exportação privada'}</button>
   <button className="button secondary" disabled={busy||uncertain||!password||protectedOperation} onClick={()=>void submit('erasure_simulation')}>Simular consequências da exclusão</button></div>
  {busy&&<p role="status">Verificando identidade e preparando solicitação…</p>}{status&&<p role="status">{status}</p>}{error&&<p role="alert">{error}</p>}
  {protocol&&<p>Protocolo: <code>{protocol.id}</code> · {protocol.status==='ready'?'pacote preparado':'simulação registrada'}.</p>}
  {download&&<a className="button secondary" href={download} download="financeiro-dados-pessoais.json">Baixar pacote verificado</a>}
  {simulation!==null&&<details><summary>Registros abrangidos pela simulação</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(simulation,null,2)}</pre></details>}
  <p>Pedido e recuperação ficam apenas em memória. Fechar ou recarregar pode perder essa recuperação; a confirmação no servidor não é cancelada por isso. Arquivos preparados expiram em 24h por padrão provisório.</p>
 </section>;
}
