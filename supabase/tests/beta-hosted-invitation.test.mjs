import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {connect} from '../../scripts/local-db.mjs';
import {readLocalAuth,createLocalTestUser} from '../../scripts/local-auth.mjs';

test('hosted pilot reserves two places, binds verified identities and keeps their finances isolated', async () => {
  const auth=await readLocalAuth();
  // The only Auth traffic is to the protected local harness, using fictitious addresses.
  const a=await createLocalTestUser(auth), b=await createLocalTestUser(auth), c=await createLocalTestUser(auth);
  async function signIn(fixture) {
    const response=await fetch(auth.url+'/auth/v1/token?grant_type=password',{
      method:'POST',headers:{apikey:auth.publicKey,'Content-Type':'application/json'},
      body:JSON.stringify({email:fixture.email,password:fixture.password}),
    });
    assert.equal(response.ok,true,'synthetic sign-in');
    return response.json();
  }
  const [sa,sb,sc]=await Promise.all([signIn(a),signIn(b),signIn(c)]);
  const db=await connect(), invited=sa.user.id, other=sb.user.id, uninvited=sc.user.id;
  const targetEmail=`${invited}@pilot.example.test`, otherEmail=`${other}@pilot.example.test`;
  const credentials=()=>{
    const token=randomBytes(32).toString('hex');
    return {token,digest:createHash('sha256').update(token).digest('hex')};
  };
  const issue=(user,{digest})=>db.query('select private.m5_issue_hosted_invitation($1,$2) as id',[user,digest]);
  const rpc=(session,method,body={})=>fetch(auth.url+'/rest/v1/rpc/'+method,{
    method:'POST',headers:{apikey:auth.publicKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify(body),
  });
  const accept=(session,{token})=>rpc(session,'accept_local_beta_invitation',{p_token:token});
  const ids=[];
  try {
    for(const role of ['anon','authenticated','service_role']) {
      const {rows:[row]}=await db.query(`select
        has_function_privilege($1,'private.m5_issue_hosted_invitation(uuid,text)','EXECUTE') as issue,
        has_function_privilege($1,'private.m5_revoke_hosted_invitation(uuid)','EXECUTE') as revoke`,[role]);
      assert.deepEqual(row,{issue:false,revoke:false});
    }
    await assert.rejects(issue(invited,credentials()),{message:'HOSTED_PILOT_UNAVAILABLE'});
    await db.query('update private.m5_pilot_control set hosted=true,enabled=true,suspended=false');
    await assert.rejects(db.query('update private.m5_pilot_control set enabled=false'), {constraint:'m5_hosted_requires_admission'});
    await assert.rejects(issue(invited,credentials()),{message:'VERIFIED_HOSTED_IDENTITY_REQUIRED'});
    await db.query('update auth.users set email=$2 where id=$1',[invited,targetEmail]);
    await db.query('update auth.users set email=$2 where id=$1',[other,otherEmail]);
    await db.query('update auth.users set email=$2 where id=$1',[uninvited,`${uninvited}@pilot.example.test`]);
    assert.equal((await rpc(sb,'get_personal_account_snapshot')).status,403);
    const first=credentials(), current=credentials(), second=credentials();
    ids.push((await issue(invited,first)).rows[0].id);
    ids.push((await issue(other,second)).rows[0].id);
    await assert.rejects(issue(uninvited,credentials()),{message:'HOSTED_PARTICIPANT_LIMIT'});
    ids.push((await issue(invited,current)).rows[0].id);
    assert.equal((await accept(sa,first)).status,403);

    // An identity that later acquires the original email still cannot redeem A's code.
    await db.query('update auth.users set email=$2 where id=$1',[invited,a.email]);
    await db.query('update auth.users set email=$2 where id=$1',[other,targetEmail]);
    assert.equal((await accept(sb,current)).status,403);
    await db.query('update auth.users set email=$2 where id=$1',[other,otherEmail]);
    await db.query('update auth.users set email=$2 where id=$1',[invited,targetEmail]);

    await db.query("update private.m5_invitations set expires_at=statement_timestamp()-interval '1 second' where id=$1",[ids[2]]);
    assert.equal((await accept(sa,current)).status,403);
    const withdrawn=credentials();
    const withdrawnId=(await issue(invited,withdrawn)).rows[0].id;
    ids.push(withdrawnId);
    for(const revoked of [true,false]) {
      const {rows:[result]}=await db.query('select private.m5_revoke_hosted_invitation($1) as revoked',[withdrawnId]);
      assert.equal(result.revoked,revoked);
    }
    assert.equal((await accept(sa,withdrawn)).status,403);
    const live=credentials();
    ids.push((await issue(invited,live)).rows[0].id);
    for(const response of await Promise.all([accept(sa,live),accept(sa,live)])) {
      assert.equal(response.status,200);
    }
    assert.equal((await accept(sb,second)).status,200);
    await assert.rejects(issue(uninvited,credentials()),{message:'HOSTED_PARTICIPANT_LIMIT'});
    assert.equal((await rpc(sc,'get_personal_account_snapshot')).status,403);
    for(const [session,balance] of [[sa,'10000'],[sb,'21000']]) {
      const onboard=await rpc(session,'complete_personal_onboarding',{
        p_request_id:randomUUID(),p_space_name:'Espaço fictício',p_timezone:'UTC',
        p_account_name:'Conta fictícia',p_opening_amount_minor:balance,p_opening_on:'2020-01-01',
      });
      assert.equal(onboard.status,200);
    }
    const balances=await Promise.all([sa,sb].map(async session=>{
      const response=await rpc(session,'get_personal_account_snapshot');
      assert.equal(response.status,200);
      return response.json();
    }));
    assert.notEqual(balances[0].space_id,balances[1].space_id);
    assert.deepEqual(balances.map(snapshot=>snapshot.total_balance_minor),['10000','21000']);
    assert.equal((await rpc(sa,'confirm_beta_financial_access')).status,200);
    await db.query('update private.m5_pilot_control set suspended=true');
    assert.equal((await rpc(sa,'get_personal_account_snapshot')).status,403);
    assert.equal((await rpc(sb,'get_personal_account_snapshot')).status,403);
    await assert.rejects(issue(other,credentials()),{message:'HOSTED_PILOT_UNAVAILABLE'});
    await db.query('select private.m5_revoke_participant($1)',[invited]);
    await db.query('update private.m5_pilot_control set suspended=false');
    assert.equal((await rpc(sa,'get_personal_account_snapshot')).status,403);
    assert.equal((await rpc(sb,'get_personal_account_snapshot')).status,200);
    await assert.rejects(issue(invited,credentials()),{message:'HOSTED_PARTICIPANT_NOT_ELIGIBLE'});
  } finally {
    for(const id of [invited,other,uninvited]) await db.query('select private.m5_revoke_participant($1)',[id]);
    await db.query("update private.m5_invitations set state='revoked' where id=any($1::uuid[])",[ids]);
    await db.query('update auth.users set email=$2 where id=$1',[invited,a.email]);
    await db.query('update auth.users set email=$2 where id=$1',[other,b.email]);
    await db.query('update auth.users set email=$2 where id=$1',[uninvited,c.email]);
    await db.query('update private.m5_pilot_control set hosted=false,enabled=false,suspended=false');
    await db.end();
  }
});
