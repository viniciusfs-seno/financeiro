import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus,X } from 'lucide-react';
import type { AccountSnapshot } from '../../auth/contracts';
import type { Rpc } from '../ledger/contracts';
import { useRecurrenceOperations } from './OperationHost';
import { SeriesForm } from './forms';
import {useCentralOperations} from '../central/operations';
import {PayableForm} from '../central/forms';
export function QuickActions({rpc,snapshot}:{rpc:Rpc;snapshot:AccountSnapshot}){
 const [expanded,setExpanded]=useState(false),operations=useRecurrenceOperations(),central=useCentralOperations(rpc,snapshot.space_id);
 return <div className="rec-quick" onKeyDown={e=>{if(e.key==='Escape'){setExpanded(false);document.getElementById('rec-quick-toggle')?.focus();}}}>
  <button id="rec-quick-toggle" className="button primary rec-quick-toggle" aria-expanded={expanded} aria-controls={expanded?'rec-quick-menu':undefined} onClick={()=>setExpanded(v=>!v)}>{expanded?<X aria-hidden="true"/>:<Plus aria-hidden="true"/>}<span>{expanded?'Fechar ações rápidas':'Ações rápidas'}</span></button>
  {expanded&&<nav id="rec-quick-menu" aria-label="Ações rápidas no celular" className="panel rec-quick-menu"><button className="button secondary" onClick={()=>{setExpanded(false);operations.open({returnFocus:document.getElementById('rec-quick-toggle')??undefined,title:'Nova recorrência',form:submit=><SeriesForm command="C01" rpc={rpc} snapshot={snapshot} submit={submit}/>});}}>Criar recorrência</button><button className="button secondary" onClick={()=>{setExpanded(false);central.open({returnFocus:document.getElementById('rec-quick-toggle')??undefined,title:'Nova conta avulsa',form:submit=><PayableForm action="create" rpc={rpc} snapshot={snapshot} submit={submit}/>});}}>Criar conta avulsa</button><Link className="button secondary" to="/app/vencimentos" onClick={()=>setExpanded(false)}>Consultar vencimentos</Link><Link className="button secondary" to="/app/recorrencias/calendario" onClick={()=>setExpanded(false)}>Abrir calendário</Link><Link className="button secondary" to="/app/novo-lancamento" onClick={()=>setExpanded(false)}>Registrar movimentação</Link></nav>}
 </div>;
}
