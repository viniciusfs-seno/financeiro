import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';
import {goalBody} from './helpers/planning.mjs';
test('M3 HTTP: original JSON, A/B/anonymous, all reads, COMMIT and lost-response replay',async()=>{
 const local=await readLocalAuth();
 async function user(){const u=await createLocalTestUser(local),response=await fetch(local.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:local.publicKey,'Content-Type':'application/json'},body:JSON.stringify({email:u.email,password:u.password}),signal:AbortSignal.timeout(15000)});assert.equal(response.status,200);const token=(await response.json()).access_token;
  const call=async(method,body)=>{const r=await fetch(local.url+'/rest/v1/rpc/'+method,{method:'POST',headers:{apikey:local.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});return{status:r.status,data:await r.json()};};
  const ok=async(m,p)=>{const r=await call(m,p);assert.equal(r.status,200,`${m}: ${r.data?.code??r.status}; body omitted`);return r.data;};
  const f=await ok('complete_personal_onboarding',{p_request_id:randomUUID(),p_space_name:'Planejamento HTTP fictício',p_timezone:'UTC',p_account_name:'Conta fictícia',p_opening_amount_minor:'100000',p_opening_on:'2020-01-01'});return{call,ok,f};
 }
 const a=await user(),b=await user(),body=goalBody(),expected={space_revision:'0',resource_revision:'0'},reason='Decisão HTTP M3 explícita';
 const previewArgs={p_action:'save_goal',p_resource_id:null,p_kind:'goal',p_body:body,p_expected:expected,p_reason:reason};
 for(const invalid of [{target_minor:100},{weight:'1'},{deadline:'2026-02-30'},{deadline:'2026-11-04T00:00:00Z'},{project_id:123},{extra:true},{target_minor:'01'}]){
  const r=await a.call('preview_personal_planning_command',{...previewArgs,p_body:{...body,...invalid}});assert.equal(r.status,400);assert.equal(r.data.code,'22023');
 }
 const review=await a.ok('preview_personal_planning_command',previewArgs),request=randomUUID(),command={...previewArgs,p_request_id:request,p_review:review};
 // Deliberately discard the successful response object; recover by the original request.
 assert.equal((await a.call('mutate_personal_planning',command)).status,200);
 const replay=await a.ok('mutate_personal_planning',command);assert.equal(replay.replayed,true);
 assert.equal((await a.call('mutate_personal_planning',{...command,p_body:{...body,name:'Pedido divergente'}})).status,409);
 const detail=await a.ok('get_personal_planning_resource',{p_resource_id:replay.resource_id});assert.equal(detail.derived.reserved_minor,'0');
 assert.equal((await b.call('get_personal_planning_resource',{p_resource_id:replay.resource_id})).status,403);
 assert.equal((await b.call('get_personal_planning_history',{p_resource_id:replay.resource_id})).status,403);
 assert.equal((await b.call('get_personal_planning_receipt',{p_request_id:request})).status,403);
 assert.equal((await b.ok('get_personal_planning_resources',{p_kind:'goal'})).items.length,0);
 for(const [method,args] of [['get_personal_planning_context',{}],['get_personal_financial_projection',{}],['get_personal_planning_resources',{p_kind:'goal'}],['get_personal_planning_resource',{p_resource_id:replay.resource_id}],['get_personal_planning_history',{p_resource_id:replay.resource_id}],['get_personal_planning_receipt',{p_request_id:request}],['get_personal_planning_children',{p_parent_id:replay.resource_id,p_kind:'reserve'}]])assert.equal((await a.call(method,args)).status,200,method);
 const policy={accounts:[a.f.first_asset_account_id],margin_minor:'10000',horizon_days:90},ctx=await a.ok('get_personal_planning_context',{}),pExpected={space_revision:ctx.space_revision,resource_revision:'0'};
 const pp={p_action:'save_policy',p_resource_id:null,p_kind:'policy',p_body:policy,p_expected:pExpected,p_reason:reason};const pr=await a.ok('preview_personal_planning_command',pp);await a.ok('mutate_personal_planning',{...pp,p_request_id:randomUUID(),p_review:pr});
 const suggestion=await a.ok('suggest_personal_goal_distribution',{p_scenario:'conservative'}),after=await a.ok('get_personal_planning_context',{}),batch={p_account_id:a.f.first_asset_account_id,p_suggestion:suggestion,p_expected:{space_revision:after.space_revision},p_reason:reason};
 const batchReview=await a.ok('preview_personal_goal_distribution',batch);const accepted=await a.ok('accept_personal_goal_distribution',{...batch,p_request_id:randomUUID(),p_review:batchReview});assert.equal(accepted.changes.length,1);
 const anonMethods=['get_personal_planning_context','preview_personal_planning_command','mutate_personal_planning','get_personal_financial_projection','get_personal_planning_resources','suggest_personal_goal_distribution','get_personal_planning_receipt','get_personal_planning_history','preview_personal_goal_distribution','accept_personal_goal_distribution','get_personal_planning_resource','simulate_personal_planned_purchase','get_personal_planning_children'];
 // ACL is tested through valid signatures; malformed parameter lists are not an auth proof.
 const validArgs={get_personal_planning_context:{},preview_personal_planning_command:previewArgs,mutate_personal_planning:command,get_personal_financial_projection:{},get_personal_planning_resources:{p_kind:'goal'},suggest_personal_goal_distribution:{},get_personal_planning_receipt:{p_request_id:request},get_personal_planning_history:{p_resource_id:replay.resource_id},preview_personal_goal_distribution:batch,accept_personal_goal_distribution:{...batch,p_request_id:randomUUID(),p_review:batchReview},get_personal_planning_resource:{p_resource_id:replay.resource_id},simulate_personal_planned_purchase:{p_purchase_id:replay.resource_id},get_personal_planning_children:{p_parent_id:replay.resource_id,p_kind:'reserve'}};
 for(const method of anonMethods){const r=await fetch(local.url+'/rest/v1/rpc/'+method,{method:'POST',headers:{apikey:local.publicKey,'Content-Type':'application/json'},body:JSON.stringify(validArgs[method]),signal:AbortSignal.timeout(15000)});assert.ok([401,403].includes(r.status),`${method}: ${r.status}`);}
 const invalidJwt=await fetch(local.url+'/rest/v1/rpc/get_personal_planning_context',{method:'POST',headers:{apikey:local.publicKey,Authorization:'Bearer invalid','Content-Type':'application/json'},body:'{}'});assert.equal(invalidJwt.status,401);
 assert.equal((await a.ok('get_personal_account_snapshot',{})).total_balance_minor,'100000');
});
