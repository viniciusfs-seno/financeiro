import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus,X } from 'lucide-react';
import type { AccountSnapshot } from '../../auth/contracts';
import type { Rpc } from '../ledger/contracts';
import { useRecurrenceOperations } from './OperationHost';
import { SeriesForm } from './forms';
import {useCentralOperations} from '../central/operations';
import {PayableForm} from '../central/forms';
import {usePreferences} from '../../components/preferences';
import {shortcutNames} from '../experience/contracts';
export function QuickActions({rpc,snapshot}:{rpc:Rpc;snapshot:AccountSnapshot}){
 const [expanded,setExpanded]=useState(false),operations=useRecurrenceOperations(),central=useCentralOperations(rpc,snapshot.space_id);
 const {experience}=usePreferences();
 const links={central:'/app/vencimentos',movement:'/app/novo-lancamento',panorama:'/app',planning:'/app/planejamento',calendar:'/app/recorrencias/calendario'};
 return <div className="rec-quick" onKeyDown={e=>{if(e.key==='Escape'){setExpanded(false);document.getElementById('rec-quick-toggle')?.focus();}}}>
  <button id="rec-quick-toggle" className="button primary rec-quick-toggle" aria-expanded={expanded} aria-controls={expanded?'rec-quick-menu':undefined} onClick={()=>setExpanded(v=>!v)}>{expanded?<X aria-hidden="true"/>:<Plus aria-hidden="true"/>}<span>{expanded?'Fechar ações rápidas':'Ações rápidas'}</span></button>
  {expanded&&<nav id="rec-quick-menu" aria-label="Ações rápidas no celular" className="panel rec-quick-menu">{experience.shortcuts.map(key=>key==='recurrence'?<button key={key} className="button secondary" onClick={()=>{setExpanded(false);operations.open({returnFocus:document.getElementById('rec-quick-toggle')??undefined,title:'Nova recorrência',form:submit=><SeriesForm command="C01" rpc={rpc} snapshot={snapshot} submit={submit}/>});}}>{shortcutNames.recurrence}</button>:key==='payable'?<button key={key} className="button secondary" onClick={()=>{setExpanded(false);central.open({returnFocus:document.getElementById('rec-quick-toggle')??undefined,title:'Nova conta avulsa',form:submit=><PayableForm action="create" rpc={rpc} snapshot={snapshot} submit={submit}/>});}}>{shortcutNames.payable}</button>:<Link key={key} className="button secondary" to={links[key]} onClick={()=>setExpanded(false)}>{shortcutNames[key]}</Link>)}</nav>}
 </div>;
}
