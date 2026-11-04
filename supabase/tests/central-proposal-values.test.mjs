import test from 'node:test';
import assert from 'node:assert/strict';
import {connect} from '../../scripts/local-db.mjs';
import {fixture} from './helpers/recurrence.mjs';
import {centralCreate,centralCommand,centralPrepare,centralExecute,centralView,createData} from './helpers/central.mjs';
const reason='Valor devido explicitamente revisado';
for(const action of ['create','waive','reopen','restore'])test(`Central ${action}: preview due_after matches the exact planned D and the committed obligation`,async()=>{
 const db=await connect();try{
  const f=await fixture(db);let id=null,data,expected;
  if(action==='create'){data=createData(f,{due:{mode:'confirmed',amount_minor:'12345'}});expected='12345';}
  else{
   const made=await centralCreate(db,f,createData(f,{due:{mode:'confirmed',amount_minor:'12345'}}));id=made.obligation_id;
   if(action==='waive'){data={supplier_confirmed:true,reason};expected=null;}
   else if(action==='reopen'){await centralCommand(db,f,'waive',id,{supplier_confirmed:true,reason});data={due:{mode:'confirmed',amount_minor:'6789'},reason};expected='6789';}
   else{await centralCommand(db,f,'cancel',id,{reason});data={due:{mode:'unknown',amount_minor:null},reason};expected=null;}
  }
  const p=await centralPrepare(db,f,action,id,data);assert.equal(p.review.proposal.fields.due_minor,expected);assert.equal(p.review.proposal.due_after_minor,expected,'Preview must not describe a different D from the confirmed write');
  const receipt=await centralExecute(db,f,action,id,data,p);assert.equal(receipt.proposal.due_after_minor,expected);assert.equal((await centralView(db,f,receipt.obligation_id)).obligation.due_minor,expected);
 }finally{await db.end();}
});
