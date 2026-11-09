import test from 'node:test';
import assert from 'node:assert/strict';
import {safeOperationalEvent,retentionDecision,preliminaryRetention} from '../src/beta-operations.ts';
const event={version:1,event:'ACCESS_REVOKED',correlation_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',at:'2030-01-01T00:00:00.000Z',duration_ms:null};
test('M5 operational log contract rejects bodies, financial values, tokens and arbitrary messages',()=>{
 assert.deepEqual(safeOperationalEvent(event),event);
 for(const field of ['payload','amount_minor','email','token','message','rpc_body'])assert.throws(()=>safeOperationalEvent({...event,[field]:'forbidden'}));
 assert.throws(()=>safeOperationalEvent({...event,event:'arbitrary message'}));
 assert.throws(()=>safeOperationalEvent({...event,at:'2030-02-30T00:00:00.000Z'}));
});
test('M5 formal incident and preservation hold are never swept by the 14-day operational window',()=>{
 const record={kind:'formal_incident' as const,created_at:'2020-01-01',hold:false};
 assert.equal(retentionDecision(record,{...preliminaryRetention,legalReviewApproved:true},'2030-01-01').eligible,false);
 assert.equal(retentionDecision({...record,kind:'operational_log',hold:true},{...preliminaryRetention,legalReviewApproved:true},'2030-01-01').eligible,false);
});
test('M5 technical expiry is not legal approval or an erasure executor',()=>{
 const record={kind:'export_file' as const,created_at:'2030-01-01T00:00:00Z',hold:false};
 assert.equal(retentionDecision(record,preliminaryRetention,'2030-01-03').eligible,false);
 assert.equal(retentionDecision(record,{...preliminaryRetention,legalReviewApproved:true},'2030-01-03').eligible,true);
 assert.throws(()=>retentionDecision(record,{...preliminaryRetention,formalIncidentYears:1},'2030-01-03'));
});
