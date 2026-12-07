import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';
import {handleMuse,amountMinor} from '../functions/_shared/muse-api.ts';

test('Muse amount parsing keeps exact cents and refuses non-positive values',()=>{
  assert.equal(amountMinor(45),'4500');assert.equal(amountMinor(45.1),'4510');assert.equal(amountMinor('0.29'),'29');
  assert.equal(amountMinor(999999999999.99),'99999999999999');
  for(const value of [0,-5,'abc','1e3',1.005,'45,00',null,true,1e21,'01'])assert.equal(amountMinor(value),null,String(value));
});

test('Muse bridge: key per person, same writer and idempotency, opt-in reading, pilot rules and revocation',async()=>{
  const auth=await readLocalAuth(),db=await connect();
  const call=async(path,token,body)=>{const response=await fetch(auth.url+path,{method:'POST',signal:AbortSignal.timeout(15000),
    headers:{apikey:auth.publicKey,Authorization:'Bearer '+(token??auth.publicKey),'Content-Type':'application/json'},body:JSON.stringify(body??{})});
    return {status:response.status,data:await response.json()};};
  const rpc=(name,token,body)=>call('/rest/v1/rpc/'+name,token,body);
  const people=[];
  for(const name of ['A','B']){
    const user=await createLocalTestUser(auth);
    const login=await call('/auth/v1/token?grant_type=password',null,{email:user.email,password:user.password});
    const token=login.data.access_token;
    const done=await rpc('complete_personal_onboarding',token,{p_request_id:randomUUID(),p_space_name:'Muse '+name+' fictício',
      p_timezone:'America/Sao_Paulo',p_account_name:'Conta corrente',p_opening_amount_minor:'0',p_opening_on:'2026-01-02'});
    assert.equal(done.status,200);people.push({id:user.id,token,...done.data});
  }
  const [a,b]=people;
  for(const [kind,name] of [['expense','Alimentação'],['expense','Transporte'],['income','Salário']])
    assert.equal((await rpc('create_personal_category',a.token,{p_request_id:randomUUID(),p_kind:kind,p_name:name})).status,200);
  assert.equal((await rpc('create_personal_category',b.token,{p_request_id:randomUUID(),p_kind:'expense',p_name:'Categoria só de B'})).status,200);
  assert.equal((await rpc('create_personal_asset_account',a.token,{p_request_id:randomUUID(),p_name:'Carteira Física',p_opening_amount_minor:'0',p_opening_on:'2026-01-02'})).status,200);

  // Only the person, in their own space, creates keys; the raw key comes back once.
  const request={p_request_id:randomUUID(),p_label:'Muse no WhatsApp',p_default_account_id:a.first_asset_account_id};
  assert.equal((await rpc('create_integration_client',b.token,request)).status,400,'conta de outra pessoa');
  const created=await rpc('create_integration_client',a.token,request);
  assert.equal(created.status,200);assert.match(created.data.token,/^fin_muse_[0-9a-f]{64}$/);
  const replay=await rpc('create_integration_client',a.token,request);
  assert.equal(replay.data.client_id,created.data.client_id);assert.equal(replay.data.token,null);
  const key=created.data.token,client=created.data.client_id;
  const {rows:[stored]}=await db.query('select encode(token_hash,\'hex\') h from private.integration_secrets where client_id=$1',[client]);
  assert.notEqual(stored.h,key);assert(!stored.h.includes(key.slice(9)));

  const env={url:auth.url,serviceKey:auth.adminKey};
  const muse=async(method,path,{body,headers={},token=key}={})=>{
    const response=await handleMuse(new globalThis.Request('https://financeiro.invalid/functions/v1/muse-api'+path,{method,
      headers:{...(token&&{Authorization:'Bearer '+token}),...(body!==undefined&&{'Content-Type':'application/json'}),...headers},
      body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body)}),env);
    return {status:response.status,data:await response.json(),cache:response.headers.get('cache-control')};
  };
  const entry={amount:45.1,description:'Mercado',category:'alimentacao',date:'2026-12-01',type:'expense'};
  const count=async()=>Number((await db.query('select count(*) n from public.journal_entries where space_id=$1',[a.space_id])).rows[0].n);

  assert.deepEqual((await muse('GET','/health',{token:null})).data,{status:'ok'});
  assert.equal((await muse('POST','/transactions',{body:entry,token:null})).status,401);
  assert.equal((await muse('POST','/transactions',{body:entry,token:'fin_muse_'+'0'.repeat(64)})).status,401);
  assert.equal((await muse('DELETE','/transactions')).status,405);

  const catalog=await muse('GET','/categories');
  assert.equal(catalog.status,200);assert.equal(catalog.cache,'no-store');
  assert.deepEqual(catalog.data.categories.map(c=>c.name),['Alimentação','Transporte','Salário']);
  assert.deepEqual(catalog.data.accounts,[{name:'Carteira Física',default:false},{name:'Conta corrente',default:true}]);
  assert.equal(catalog.data.read_movements,false);
  assert(!JSON.stringify(catalog.data).includes('Categoria só de B'));

  // Created through the same writer: it shows up in the person's movements, with exact cents.
  const before=await count();
  const first=await muse('POST','/transactions',{body:entry,headers:{'Idempotency-Key':'teste-0001'}});
  assert.equal(first.status,201,JSON.stringify(first.data));
  assert.equal(first.data.amount,45.1);assert.equal(first.data.category,'Alimentação');assert.equal(first.data.account,'Conta corrente');
  assert.equal(first.data.date,'2026-12-01');assert.equal(first.data.type,'expense');
  const listed=await rpc('list_personal_movements',a.token,{p_from:'2026-12-01',p_to:'2026-12-01'});
  const movement=listed.data.items.find(m=>m.id===first.data.id);
  assert.equal(movement.amount_minor,'4510');assert.equal(movement.category_name,'Alimentação');assert.equal(movement.description,'Mercado');
  const again=await muse('POST','/transactions',{body:entry,headers:{'Idempotency-Key':'teste-0001'}});
  assert.equal(again.status,200);assert.equal(again.data.id,first.data.id);assert.equal(await count(),before+1);
  assert.equal((await muse('POST','/transactions',{body:{...entry,amount:46},headers:{'Idempotency-Key':'teste-0001'}})).status,409);

  const other=await muse('POST','/transactions',{body:{amount:'2000',description:'Salário de dezembro',category:'SALÁRIO',type:'income',account:'carteira fisica'}});
  assert.equal(other.status,201);assert.equal(other.data.account,'Carteira Física');assert.match(other.data.date,/^\d{4}-\d{2}-\d{2}$/);

  const refusals=[
    [{...entry,category:'Lazer'},400,'category_invalid'],[{...entry,type:'income'},400,'category_invalid'],
    [{...entry,amount:-5},422,'amount_invalid'],[{...entry,amount:0},422,'amount_invalid'],[{...entry,amount:'abc'},422,'amount_invalid'],
    [{...entry,description:undefined},400,'missing_field'],[{...entry,type:'gasto'},400,'type_invalid'],
    [{...entry,description:'x'.repeat(201)},400,'description_invalid'],[{...entry,payment_method:'pix'},400,'field_unknown'],
    [{...entry,date:'2026-02-30'},400,'date_invalid'],[{...entry,date:'2999-01-01'},422,'date_future'],
    [{...entry,account:'Poupança'},400,'account_invalid'],['[1]',400,'body_invalid'],
  ];
  for(const [body,status,error] of refusals){
    const result=await muse('POST','/transactions',{body});
    assert.equal(result.status,status,JSON.stringify(body));assert.equal(result.data.error,error);
  }
  const invalid=await muse('POST','/transactions',{body:{...entry,category:'Lazer'}});
  assert.deepEqual(invalid.data.valid,['Alimentação','Transporte']);
  assert.equal(await count(),before+2,'recusas não gravam');

  // Reading is off until the person accepts the explanation version.
  assert.equal((await muse('GET','/transactions?from=2026-12-01&to=2026-12-31')).status,403);
  assert.equal((await rpc('set_integration_client_reading',a.token,{p_client_id:client,p_enabled:true,p_terms_version:null})).status,400);
  assert.equal((await rpc('set_integration_client_reading',b.token,{p_client_id:client,p_enabled:true,p_terms_version:'leitura-v1'})).status,400);
  assert.equal((await rpc('set_integration_client_reading',a.token,{p_client_id:client,p_enabled:true,p_terms_version:'leitura-v1'})).status,200);
  const read=await muse('GET','/transactions?from=2026-12-01&to=2026-12-01');
  assert.equal(read.status,200);assert.deepEqual(read.data.items.map(i=>[i.description,i.amount,i.category]),[['Mercado',45.1,'Alimentação']]);
  assert.equal((await muse('GET','/transactions?from=2026-01-01&to=2026-12-31')).status,400);
  assert.equal((await rpc('set_integration_client_reading',a.token,{p_client_id:client,p_enabled:false,p_terms_version:null})).status,200);
  assert.equal((await muse('GET','/transactions?from=2026-12-01&to=2026-12-01')).status,403);

  // Clients see their own keys only, never the hash; the bridge RPCs are closed to people.
  const mine=await rpc('list_integration_clients',a.token,{});
  assert.equal(mine.data.items.length,1);assert.equal(mine.data.items[0].default_account_name,'Conta corrente');
  assert(!JSON.stringify(mine.data).includes(stored.h));assert(mine.data.items[0].last_used_at);
  assert.equal((await rpc('list_integration_clients',b.token,{})).data.items.length,0);
  assert.equal((await rpc('revoke_integration_client',b.token,{p_client_id:client})).status,400);
  for(const name of ['integration_post_movement','integration_catalog'])
    assert([403,404].includes((await rpc(name,a.token,{p_token_hash:stored.h})).status),name); // no EXECUTE for people
  const direct=await fetch(auth.url+'/rest/v1/rpc/get_personal_account_snapshot',{method:'POST',
    headers:{apikey:auth.adminKey,Authorization:'Bearer '+auth.adminKey,'Content-Type':'application/json'},body:'{}'});
  assert.equal((await direct.json()).message,'SERVICE_PILOT_RPC_DENIED');
  for(const role of ['anon','authenticated','service_role']){
    const {rows:[acl]}=await db.query(`select has_table_privilege($1,'private.integration_secrets','SELECT') s,
      has_table_privilege($1,'private.integration_clients','SELECT') c,
      has_function_privilege($1,'public.integration_post_movement(text,text,text,text,date,text,text,text,boolean)','EXECUTE') p`,[role]);
    assert.deepEqual(acl,{s:false,c:false,p:role==='service_role'});
  }

  // Pilot rules apply to the key like to a session: an unadmitted person is refused.
  const {rows:[control]}=await db.query('select enabled,suspended,hosted from private.m5_pilot_control where singleton');
  try{
    await db.query('update private.m5_pilot_control set enabled=true,suspended=false where singleton');
    assert.equal((await muse('POST','/transactions',{body:entry})).status,403);
    assert.equal((await muse('GET','/categories')).status,403);
  }finally{await db.query('update private.m5_pilot_control set enabled=$1,suspended=$2,hosted=$3 where singleton',[control.enabled,control.suspended,control.hosted]);}
  assert.equal((await muse('GET','/categories')).status,200);

  // Rate limit: 30 per minute and 500 per day per key; a refused request writes nothing.
  const spec=await muse('GET','/openapi.json',{token:null});
  assert.equal(spec.status,200);assert.equal(spec.data.servers[0].url,auth.url+'/functions/v1/muse-api');
  assert.deepEqual(spec.data.paths['/transactions'].post.requestBody.content['application/json'].schema.required,['amount','description','category','type']);
  const usage=async sql=>db.query(sql,[client]);
  try{
    await usage(`insert into private.integration_usage values($1,date_trunc('minute',clock_timestamp()),30)
      on conflict (client_id,window_start) do update set requests=30`);
    const limited=await muse('POST','/transactions',{body:entry,headers:{'Idempotency-Key':'teste-limite'}});
    assert.equal(limited.status,429);assert.equal(limited.data.error,'rate_limited');
    assert.equal(await count(),before+2);
    await usage('delete from private.integration_usage where client_id=$1');
    assert.equal((await muse('GET','/categories')).status,200);
    await usage(`insert into private.integration_usage values($1,date_trunc('minute',clock_timestamp())-interval '2 hours',500)`);
    assert.equal((await muse('GET','/categories')).status,429);
    await usage(`update private.integration_usage set window_start=window_start-interval '1 day' where client_id=$1`);
    assert.equal((await muse('GET','/categories')).status,200,'janela de um dia');
  }finally{await usage('delete from private.integration_usage where client_id=$1');}

  assert.equal((await rpc('revoke_integration_client',a.token,{p_client_id:client})).status,200);
  assert.equal((await muse('POST','/transactions',{body:entry,headers:{'Idempotency-Key':'teste-0002'}})).status,401);
  assert.equal(await count(),before+2);
  await db.end();
});

test('Muse extras: permissions off by default, categories, duplicate confirmation and correcting only its own entries',async()=>{
  const auth=await readLocalAuth(),db=await connect();
  const call=async(path,token,body)=>{const response=await fetch(auth.url+path,{method:'POST',signal:AbortSignal.timeout(15000),
    headers:{apikey:auth.publicKey,Authorization:'Bearer '+(token??auth.publicKey),'Content-Type':'application/json'},body:JSON.stringify(body??{})});
    return {status:response.status,data:await response.json()};};
  const rpc=(name,token,body)=>call('/rest/v1/rpc/'+name,token,body);
  const people=[];
  for(const name of ['A','B']){
    const user=await createLocalTestUser(auth);
    const token=(await call('/auth/v1/token?grant_type=password',null,{email:user.email,password:user.password})).data.access_token;
    const done=await rpc('complete_personal_onboarding',token,{p_request_id:randomUUID(),p_space_name:'Muse extras '+name+' fictício',
      p_timezone:'America/Sao_Paulo',p_account_name:'Conta corrente',p_opening_amount_minor:'0',p_opening_on:'2026-01-02'});
    assert.equal(done.status,200);people.push({token,...done.data});
  }
  const [a,b]=people;
  // Suggestions are added once, skip existing names and never touch another space.
  const suggested=await rpc('add_suggested_categories',a.token,{});
  assert.equal(suggested.status,200);assert(suggested.data.created.includes('Alimentação'));
  assert.deepEqual((await rpc('add_suggested_categories',a.token,{})).data.created,[]);
  // Rename and restore only through their functions, logged; another person cannot touch them.
  const id=async name=>(await db.query('select id from public.categories where space_id=$1 and name=$2',[a.space_id,name])).rows[0].id;
  const lazer=await id('Lazer');
  assert.equal((await rpc('rename_personal_category',b.token,{p_category_id:lazer,p_name:'Invasão'})).status,400);
  assert.equal((await rpc('rename_personal_category',a.token,{p_category_id:lazer,p_name:'mercado'})).status,409);
  assert.equal((await rpc('rename_personal_category',a.token,{p_category_id:lazer,p_name:' Diversão '})).data.name,'Diversão');
  assert.equal((await rpc('archive_personal_category',a.token,{p_request_id:randomUUID(),p_category_id:lazer})).status,200);
  assert.equal((await rpc('rename_personal_category',a.token,{p_category_id:lazer,p_name:'Outro'})).status,400,'arquivada não muda de nome');
  assert.equal((await rpc('restore_personal_category',a.token,{p_category_id:lazer})).data.changed,true);
  assert.deepEqual((await db.query('select action,previous_name,new_name from private.category_events where category_id=$1 order by created_at',[lazer])).rows,
    [{action:'rename',previous_name:'Lazer',new_name:'Diversão'},{action:'restore',previous_name:'Diversão',new_name:'Diversão'}]);
  await assert.rejects(db.query('update public.categories set archived_at=now() where id=$1',[lazer]).then(()=>db.query('update public.categories set archived_at=null where id=$1',[lazer])),{code:'23514'});
  const created=await rpc('create_integration_client',a.token,{p_request_id:randomUUID(),p_label:'Muse',p_default_account_id:a.first_asset_account_id});
  const key=created.data.token,client=created.data.client_id;
  const env={url:auth.url,serviceKey:auth.adminKey};
  const muse=async(method,path,{body,headers={}}={})=>{
    const response=await handleMuse(new globalThis.Request('https://financeiro.invalid/functions/v1/muse-api'+path,{method,
      headers:{Authorization:'Bearer '+key,...(body!==undefined&&{'Content-Type':'application/json'}),...headers},
      body:body===undefined?undefined:JSON.stringify(body)}),env);
    return {status:response.status,data:await response.json()};
  };
  const count=async()=>Number((await db.query('select count(*) n from public.journal_entries where space_id=$1',[a.space_id])).rows[0].n);

  const catalog=await muse('GET','/categories');
  assert.deepEqual(catalog.data.permissions,{read_movements:false,create_categories:false,correct_entries:false});
  assert.equal((await muse('POST','/categories',{body:{name:'Pets',type:'expense'}})).status,403);
  const refused=await muse('POST','/transactions',{body:{amount:10,description:'Ração',category:'Pets',type:'expense'}});
  assert.equal(refused.data.error,'category_invalid');assert.equal(refused.data.can_create_category,false);
  assert.equal((await rpc('set_integration_client_permissions',b.token,{p_client_id:client,p_create_categories:true,p_correct_entries:true})).status,400);
  assert.equal((await rpc('set_integration_client_permissions',a.token,{p_client_id:client,p_create_categories:true,p_correct_entries:true})).status,200);

  const pets=await muse('POST','/categories',{body:{name:'Pets',type:'expense'}});
  assert.equal(pets.status,201,JSON.stringify(pets.data));
  assert.equal((await muse('POST','/categories',{body:{name:'pets',type:'expense'}})).data.status,'existing');
  assert.equal((await muse('POST','/categories',{body:{name:' ',type:'expense'}})).status,400);

  // Same type, amount and account within a day: asks first, records only after confirmation.
  const entry={amount:30,description:'Ração',category:'Pets',type:'expense',date:'2026-12-01'};
  const first=await muse('POST','/transactions',{body:entry,headers:{'Idempotency-Key':'extras-1'}});
  assert.equal(first.status,201);const before=await count();
  const dup=await muse('POST','/transactions',{body:{...entry,date:'2026-12-02'},headers:{'Idempotency-Key':'extras-2'}});
  assert.equal(dup.status,409);assert.equal(dup.data.error,'possible_duplicate');
  assert.deepEqual(dup.data.similar.map(i=>[i.id,i.amount]),[[first.data.id,30]]);assert.equal(await count(),before);
  assert.equal((await muse('POST','/transactions',{body:{...entry,date:'2026-12-03'},headers:{'Idempotency-Key':'extras-3'}})).status,201,'dois dias depois não é parecido');
  const confirmed=await muse('POST','/transactions',{body:{...entry,confirm_duplicate:true},headers:{'Idempotency-Key':'extras-4'}});
  assert.equal(confirmed.status,201);
  const similar=await rpc('find_similar_personal_movements',a.token,{p_kind:'expense',p_account_id:a.first_asset_account_id,p_amount_minor:'3000',p_effective_on:'2026-12-01'});
  assert.deepEqual(similar.data.items.map(i=>i.id).sort(),[first.data.id,confirmed.data.id].sort());
  assert.equal((await rpc('find_similar_personal_movements',b.token,{p_kind:'expense',p_account_id:a.first_asset_account_id,p_amount_minor:'3000',p_effective_on:'2026-12-01'})).data.items.length,0);

  // Corrections go through the correction writer, only on entries this key created.
  const own=await rpc('post_personal_movement',a.token,{p_request_id:randomUUID(),p_kind:'expense',p_account_id:a.first_asset_account_id,
    p_destination_account_id:null,p_amount_minor:'500',p_effective_on:'2026-11-01',p_description:'Feito no app',p_category_id:null});
  assert.equal(own.status,200,JSON.stringify(own.data));
  assert.equal((await muse('PATCH','/transactions/'+own.data.entry_id,{body:{amount:6}})).status,404);
  assert.equal((await muse('PATCH','/transactions/'+first.data.id,{body:{amount:30}})).status,400,'nada muda');
  const fixed=await muse('PATCH','/transactions/'+first.data.id,{body:{amount:32.5,reason:'Valor errado'},headers:{'Idempotency-Key':'fix-1'}});
  assert.equal(fixed.status,201,JSON.stringify(fixed.data));assert(fixed.data.replacement_id);
  assert.equal((await muse('PATCH','/transactions/'+first.data.id,{body:{amount:32.5,reason:'Valor errado'},headers:{'Idempotency-Key':'fix-1'}})).status,200);
  assert.equal((await muse('PATCH','/transactions/'+first.data.id,{body:{amount:40}})).status,409);
  const facts=await rpc('list_personal_movements',a.token,{p_from:'2026-12-01',p_to:'2026-12-01'});
  assert(facts.data.items.some(m=>m.id===fixed.data.replacement_id&&m.amount_minor==='3250'));
  const undone=await muse('DELETE','/transactions/'+fixed.data.replacement_id);
  assert.equal(undone.status,201,JSON.stringify(undone.data));assert.equal(undone.data.undone,true);assert.equal(undone.data.replacement_id,null);
  assert.equal((await muse('DELETE','/transactions/'+fixed.data.replacement_id)).status,409);

  assert.equal((await rpc('set_integration_client_permissions',a.token,{p_client_id:client,p_create_categories:false,p_correct_entries:false})).status,200);
  assert.equal((await muse('DELETE','/transactions/'+confirmed.data.id)).status,403);
  await db.end();
});
