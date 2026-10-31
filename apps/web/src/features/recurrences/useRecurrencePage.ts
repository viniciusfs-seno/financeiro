import { useEffect, useState } from 'react';
import type { Params, Rpc } from '../ledger/contracts';

/** Same memory-only keyset pattern as ledger/usePage, retaining M1 coverage. */
export function useRecurrencePage<T,P extends {items:T[];next_cursor:Params|null}>(rpc:Rpc,method:string,params:Params,space:string,revision:number,parse:(v:unknown,space:string)=>P,identity:(v:T)=>string){
 const encoded=JSON.stringify(params),key=`${space}:${method}:${encoded}:${revision}`;
 const [selection,setSelection]=useState<{key:string;cursor:Params|null;attempt:number}>({key,cursor:null,attempt:0});
 if(selection.key!==key)setSelection({key,cursor:null,attempt:0});
 const cursor=selection.key===key?selection.cursor:null,token=key+':'+JSON.stringify(cursor)+':'+selection.attempt;
 const [loaded,setLoaded]=useState<{token:string;key:string;data:P|null;error:boolean}>({token:'',key:'',data:null,error:false});
 useEffect(()=>{const c=new AbortController();let active=true;void rpc(method,{...JSON.parse(encoded),p_cursor:cursor},c.signal).then(v=>{const data=parse(v,space);if(active)setLoaded(old=>{
   const previous=cursor&&old.key===key&&old.data?old.data.items:[];const ids=new Set(previous.map(identity));
   // A repeated identity in consecutive pages is a conflict, never silently dropped.
   if(data.items.some(i=>ids.has(identity(i))))return{token,key,data:null,error:true};
   return{token,key,data:{...data,items:[...previous,...data.items]},error:false};
  });}).catch(()=>{if(active)setLoaded({token,key,data:null,error:true});});return()=>{active=false;c.abort();};},[rpc,method,encoded,space,cursor,key,token,parse,identity]);
 const loading=loaded.token!==token,data=loaded.key===key&&(!loading||cursor)?loaded.data:null;
 return{data,loading,error:!loading&&loaded.error,reload:()=>setSelection(s=>({key,cursor:null,attempt:s.attempt+1})),more:()=>{if(!loading&&data?.next_cursor)setSelection(s=>({...s,cursor:data.next_cursor}));}};
}
