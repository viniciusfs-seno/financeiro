import { parseBRL, parseCivilDate } from '@financeiro/domain';
import { usePreferences } from '../../components/preferences';
import { formatMinor, maskCents } from '../../lib/money';
export const brl=(minor:string|null)=>minor===null?'':formatMinor(minor).replace('R$ ','');
export function amount(input:string,zero=false){const n=parseBRL(input);if(n<0n||(!zero&&n===0n))throw Error(zero?'Informe zero ou um valor positivo.':'Informe um valor positivo.');return n.toString();}
export function reason(input:string){const s=input.replace(/^ +| +$/g,'');if([...s].length<1||[...s].length>300)throw Error('Informe um motivo de 1 a 300 caracteres.');return s;}
export function date(input:string){parseCivilDate(input);return input;}
export function AmountInput({label,value,onChange}:{label:string;value:string;onChange:(v:string)=>void}){const {hidden,setHidden}=usePreferences();return <label>{label}<input type={hidden?'password':'text'} inputMode="decimal" autoComplete="off" value={value} onChange={e=>onChange(maskCents(e.target.value))} placeholder="0,00"/>{hidden&&<button type="button" className="text-button" onClick={()=>setHidden(false)}>Mostrar valores para preencher</button>}</label>;}
