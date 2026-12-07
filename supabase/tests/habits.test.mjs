import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';

test('Habits, category emoji and hidden menu areas: own space only, counts habits, presentation only',async()=>{
  const auth=await readLocalAuth(),db=await connect();
  const call=async(path,token,body)=>{const response=await fetch(auth.url+path,{method:'POST',signal:AbortSignal.timeout(15000),
    headers:{apikey:auth.publicKey,Authorization:'Bearer '+(token??auth.publicKey),'Content-Type':'application/json'},body:JSON.stringify(body??{})});
    return {status:response.status,data:await response.json()};};
  const rpc=(name,token,body)=>call('/rest/v1/rpc/'+name,token,body);
  const people=[];
  for(const name of ['A','B']){
    const user=await createLocalTestUser(auth);
    const token=(await call('/auth/v1/token?grant_type=password',null,{email:user.email,password:user.password})).data.access_token;
    const done=await rpc('complete_personal_onboarding',token,{p_request_id:randomUUID(),p_space_name:'Hábitos '+name+' fictício',
      p_timezone:'America/Sao_Paulo',p_account_name:'Conta corrente',p_opening_amount_minor:'1000',p_opening_on:'2026-01-02'});
    assert.equal(done.status,200);people.push({token,...done.data});
  }
  const [a,b]=people;
  const habits=async p=>{const r=await rpc('get_personal_habits',p.token,{});assert.equal(r.status,200,JSON.stringify(r.data));return r.data;};

  const fresh=await habits(a);
  assert.equal(fresh.streak_days,0);assert.equal(fresh.registered_today,false);
  assert.deepEqual(fresh.first_steps,{custom_category:false,movement:false,payable:false,muse:false},'saldo inicial não conta como lançamento');
  assert.equal((await rpc('add_suggested_categories',a.token,{})).status,200);
  assert.equal((await habits(a)).first_steps.custom_category,false,'sugeridas não contam como personalizadas');

  const {rows:[{d}]}=await db.query(`select ((date_trunc('month',now() at time zone 'America/Sao_Paulo')-interval '1 month')::date+4)::text d`);
  const category=async name=>(await db.query('select id from public.categories where space_id=$1 and name=$2',[a.space_id,name])).rows[0].id;
  const post=async(kind,amount,cat,day=d)=>{const r=await rpc('post_personal_movement',a.token,{p_request_id:randomUUID(),p_kind:kind,p_account_id:a.first_asset_account_id,
    p_destination_account_id:null,p_amount_minor:amount,p_effective_on:day,p_description:'Fictício',p_category_id:cat});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.entry_id;};
  await post('income','500000',await category('Salário'));
  await post('expense','12000',await category('Mercado'));await post('expense','8000',await category('Mercado'));
  await post('expense','15000',await category('Moradia'));await post('expense','3000',null);await post('expense','1000',await category('Lazer'));
  const wrong=await post('expense','99900',await category('Lazer'));
  assert.equal((await rpc('correct_personal_movement',a.token,{p_request_id:randomUUID(),p_entry_id:wrong,p_reason:'Valor errado fictício',p_replacement:null})).status,200);

  const after=await habits(a);
  assert.equal(after.streak_days,1);assert.equal(after.registered_today,true);
  assert.equal(after.first_steps.movement,true);
  assert.equal(after.last_month.income_minor,'500000');assert.equal(after.last_month.expense_minor,'39000','lançamento desfeito não conta');
  assert.deepEqual(after.last_month.top_expenses,[{category:'Mercado',amount_minor:'20000'},{category:'Moradia',amount_minor:'15000'},{category:'Sem categoria',amount_minor:'3000'}]);
  assert.deepEqual((await habits(b)).last_month.top_expenses,[],'outra pessoa não vê nada');
  assert.equal((await rpc('get_personal_habits',null,{})).status>=400,true);

  const pets=await rpc('create_personal_category',a.token,{p_request_id:randomUUID(),p_kind:'expense',p_name:'Pets'});
  assert.equal((await habits(a)).first_steps.custom_category,true);

  // Emoji: only through the function, only own active categories, never letters.
  const id=pets.data.category_id;
  assert.equal((await rpc('set_personal_category_icon',a.token,{p_category_id:id,p_icon:'🐶'})).data.icon,'🐶');
  assert.equal((await rpc('set_personal_category_icon',a.token,{p_category_id:id,p_icon:'abc'})).status,400);
  assert.equal((await rpc('set_personal_category_icon',b.token,{p_category_id:id,p_icon:'🐱'})).status,400);
  const listed=await rpc('list_personal_categories',a.token,{p_kind:'expense',p_include_archived:false,p_limit:100});
  assert.equal(listed.data.items.find(c=>c.id===id).icon,'🐶');
  await assert.rejects(db.query(`update public.categories set icon='🐱' where id=$1`,[id]),{code:'23514'});
  assert.equal((await rpc('set_personal_category_icon',a.token,{p_category_id:id,p_icon:''})).data.icon,null);

  // Hidden menu areas live with the presentation preferences; older six-key payloads still work.
  const prefs=await rpc('get_personal_experience_preferences',a.token,{});
  assert.deepEqual(prefs.data.preferences.hidden_areas,[]);
  const base={...prefs.data.preferences};
  const save=(preferences,revision)=>rpc('set_personal_experience_preferences',a.token,{p_input:{request_id:randomUUID(),expected_revision:revision,preferences}});
  assert.equal((await save({...base,hidden_areas:['cards','planning']},'0')).status,200);
  assert.deepEqual((await rpc('get_personal_experience_preferences',a.token,{})).data.preferences.hidden_areas,['cards','planning']);
  assert.equal((await save({...base,hidden_areas:['ledger']},'1')).status,400);
  assert.equal((await save({...base,hidden_areas:['cards','cards']},'1')).status,400);
  const older={...base};delete older.hidden_areas;
  assert.equal((await save(older,'1')).status,200,'versão antiga do app sem o campo');
  assert.deepEqual((await rpc('get_personal_experience_preferences',a.token,{})).data.preferences.hidden_areas,[]);
  await db.end();
});
