import {useEffect,useState} from 'react';
import {record,type Params,type Rpc} from '../ledger/contracts';
import {civilLabel} from '../../lib/money';
import {readCentralReminder,type CentralReminder} from './client';
import {canonical} from '../recurrences/contracts';
import {useCentralOperations} from './operations';
import {PreferenceForm,ReminderForm} from './forms';

export function ReminderPreferences({rpc,space}:{rpc:Rpc;space:string}){
 const operations=useCentralOperations(rpc,space);
 return <section className="panel personal-panel"><h2>Lembretes no seu ritmo</h2><p>Preferências e decisões ficam no seu espaço, no servidor. Os avisos são reavaliados ao abrir a aplicação, sem e-mail, push ou agendamento externo. Silenciar não esconde compromissos.</p><button className="button secondary" onClick={e=>operations.open({returnFocus:e.currentTarget,title:'Preferências de lembretes internos',form:submit=><PreferenceForm rpc={rpc} space={space} submit={submit}/>})}>Configurar lembretes internos</button></section>;
}
export function ReminderCard({rpc,space,target}:{rpc:Rpc;space:string;target:Params}){
 const operations=useCentralOperations(rpc,space),[attempt,setAttempt]=useState(0),[loaded,setLoaded]=useState<{key:string;data?:CentralReminder;error?:boolean}>({key:''});
 const encoded=JSON.stringify(target),key=`${space}:${encoded}:${operations.revision}:${attempt}`;
 useEffect(()=>{const c=new AbortController();let active=true;void rpc('get_personal_central_reminder',{p_target:JSON.parse(encoded)},c.signal).then(v=>{const data=readCentralReminder(v,space);if(canonical(data.source.target)!==canonical(JSON.parse(encoded)))throw Error('Lembrete incompatível');if(active)setLoaded({key,data});}).catch(()=>{if(active)setLoaded({key,error:true});});return()=>{active=false;c.abort();};},[rpc,space,encoded,key]);
 if(loaded.key!==key)return <p role="status">Consultando lembrete interno…</p>;
 if(loaded.error||!loaded.data)return <p role="alert">Lembrete indisponível; o compromisso continua válido. <button className="text-button" onClick={()=>setAttempt(a=>a+1)}>Atualizar lembrete</button></p>;
 const r=loaded.data,e=r.evaluation;
 return <aside className="callout central-reminder" aria-label="Lembrete interno"><h3>Lembrete interno</h3><ul className="rec-reminders" aria-label="Lembretes internos"><li>{!r.preference.enabled?'Alertas deste tipo silenciados.':e.stale_decision?'A situação mudou; o reconhecimento anterior não vale para esta revisão.':e.seen?'Esta situação já foi vista.':e.snoozed?`Adiado até ${civilLabel(r.decision!.snoozed_until!)}.`:e.visible?e.reason==='review'?'Há condições ou evidências a revisar.':e.reason==='overdue'?'Este compromisso passou do vencimento.':'O vencimento está próximo.':record(r.source.material).intent==='paused'?'Ocorrência pausada; sem alerta de cobrança nesta situação.':r.source.terminal?'Sem alerta de cobrança para esta situação.':'Fora da antecedência configurada.'}</li><li>Antecedência {r.preference.lead_days} dia(s) · atraso {r.preference.overdue?'ativo':'silenciado'}. Reconhecer não comprova pagamento.</li></ul>{e.eligible&&<button className="button secondary" onClick={event=>operations.open({returnFocus:event.currentTarget,title:'Reconhecer ou adiar lembrete',form:submit=><ReminderForm reminder={r} submit={submit}/>})}>Ver ou adiar lembrete</button>}</aside>;
}
