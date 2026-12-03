import {test, expect, type Locator} from '@playwright/test';
import {randomBytes} from 'node:crypto';
import {readLocalAuth, createLocalTestUser} from '../../../scripts/local-auth.mjs';
import {connect} from '../../../scripts/local-db.mjs';

// Keep synthetic secrets out of Playwright's fill call logs.
async function secret(input: Locator, value: string) {
  await input.evaluate((element, text) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(element,text);
    element.dispatchEvent(new Event('input',{bubbles:true}));
  }, value);
}

test('homologação: acesso fechado, convite nominal, admissão e recuperação sem readmissão', async ({page}, info) => {
  const auth = await readLocalAuth();
  const user = await createLocalTestUser(auth);
  const outsider = await createLocalTestUser(auth);
  const db = await connect();
  let changed = false;
  let invitation: string | undefined;
  try {
    const {rows:[control]} = await db.query('select enabled,suspended from private.m5_pilot_control');
    expect(control).toEqual({enabled:false,suspended:false});
    async function enter(email:string, password:string) {
      await page.getByLabel('E-mail de homologação').fill(email);
      await secret(page.getByLabel('Senha', {exact:true}), password);
      await page.getByRole('button', {name:'Entrar',exact:true}).click();
    }
    async function exit() {
      await page.getByRole('button', {name:'Sair desta sessão'}).click();
      await page.getByRole('button', {name:'Entrar',exact:true}).waitFor();
    }
    await page.goto('/entrar');
    const tls = info.project.use.baseURL === 'https://127.0.0.1:4174';
    if (tls) {
      expect(await page.evaluate(() => isSecureContext && location.protocol === 'https:')).toBe(true);
      const api = 'https://127.0.0.1:15424';
      const forbidden = await page.request.post(`${api}/auth/v1/admin/generate_link`, {headers:{origin:'https://127.0.0.1:4174'}});
      expect(forbidden.status()).toBe(404);
      const foreign = await page.request.post(`${api}/auth/v1/token`, {headers:{origin:'https://other.example.invalid'}});
      expect(foreign.status()).toBe(404);
      const sessionResponse = page.waitForResponse(r => r.url().startsWith(`${api}/auth/v1/token?`));
      await enter(user.email, user.password);
      expect((await sessionResponse).ok()).toBe(true);
    } else {
      await enter(user.email, user.password);
    }
    await expect(page.getByRole('heading',{name:'Não conseguimos consultar seu espaço'})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Confirme seu convite'})).toHaveCount(0);
    await exit();

    const token = randomBytes(32).toString('hex');
    const issued = await db.query('select private.m5_issue_invitation($1,$2) id', [user.email,token]);
    const id = issued.rows[0].id;
    if (typeof id !== 'string') throw Error('Convite sintético sem identificador');
    invitation = id;
    await db.query('update private.m5_pilot_control set enabled=true');
    changed = true;
    await enter(outsider.email, outsider.password);
    await expect(page.getByRole('heading',{name:'Confirme seu convite'})).toBeVisible();
    await secret(page.getByLabel('Código do convite'), token);
    await page.getByRole('button',{name:'Aceitar convite'}).click();
    await expect(page.getByRole('alert')).toContainText('Não foi possível confirmar o convite');
    await exit();

    await enter(user.email, user.password);
    await secret(page.getByLabel('Código do convite'), token);
    await page.getByRole('button',{name:'Aceitar convite'}).click();
    await expect(page).toHaveURL(/\/comecar$/);
    await page.getByLabel('Nome da primeira conta').fill('Conta fictícia de homologação');
    await page.getByLabel('Saldo inicial (R$)').fill('0');
    await page.getByRole('button',{name:'Revisar primeiro uso'}).click();
    await page.getByRole('button',{name:'Criar meu espaço'}).click();
    await expect(page.getByRole('heading',{name:'Panorama',exact:true})).toBeVisible();
    await exit();
    await db.query('select private.m5_revoke_participant($1)', [user.id]);

    const generated = await fetch(`${auth.url}/auth/v1/admin/generate_link`, {
      method:'POST', headers:{apikey:auth.publicKey,Authorization:`Bearer ${auth.adminKey}`,'Content-Type':'application/json'},
      body:JSON.stringify({type:'recovery',email:user.email}),
    });
    expect(generated.ok).toBe(true);
    const recovery = (await generated.json()).hashed_token;
    expect(typeof recovery === 'string' && /^[a-f0-9]{56}$/.test(recovery)).toBe(true);
    await page.getByRole('link',{name:'Usar código de recuperação'}).click();
    await secret(page.getByLabel('Código de recuperação'), recovery);
    await page.getByRole('button',{name:'Verificar código'}).click();
    const password = randomBytes(24).toString('base64url');
    await expect(page.getByLabel('Nova senha')).toBeVisible();
    expect(await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('financeiro.homologacao.auth.')).length)).toBe(0);
    await secret(page.getByLabel('Nova senha'), password);
    await page.getByRole('button',{name:'Salvar nova senha'}).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await enter(user.email, user.password);
    await expect(page.getByRole('alert')).toContainText('Não foi possível entrar');
    await enter(user.email, password);
    await expect(page.getByRole('heading',{name:'Não conseguimos consultar seu espaço'})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Confirme seu convite'})).toHaveCount(0);
    await expect(page.getByTestId('personal-total')).toHaveCount(0);
  } finally {
    try {
      if (changed) await db.query('update private.m5_pilot_control set enabled=false,suspended=false');
      if (invitation) {
        await db.query('select private.m5_revoke_participant($1)',[user.id]);
        await db.query("update private.m5_invitations set state='revoked' where id=$1", [invitation]);
      }
    } finally { await db.end(); }
  }
});

test('homologação: troca a senha provisória antes de acessar o Financeiro', async ({page}) => {
  const auth = await readLocalAuth();
  const user = await createLocalTestUser(auth);
  const db = await connect();
  const replacement = 'New-1!' + randomBytes(20).toString('hex');
  try {
    await db.query('update private.m5_pilot_control set hosted=true,enabled=true,suspended=true');
    await db.query('select private.m5_arm_initial_password($1)',[user.id]);
    await page.goto('/entrar');
    async function login(password: string) {
      await page.getByLabel('E-mail de homologação').fill(user.email);
      await secret(page.getByLabel('Senha',{exact:true}),password);
      await page.getByRole('button',{name:'Entrar',exact:true}).click();
    }
    await login(user.password);
    await expect(page.getByRole('heading',{name:'Crie sua senha'})).toBeVisible();
    await expect(page.getByTestId('personal-total')).toHaveCount(0);
    await secret(page.getByLabel('Nova senha',{exact:true}),replacement);
    await secret(page.getByLabel('Confirme a nova senha'),replacement);
    await page.getByRole('button',{name:'Salvar e voltar para entrar'}).click();
    await expect(page.getByRole('button',{name:'Entrar',exact:true})).toBeVisible();
    await login(user.password);
    await expect(page.getByRole('alert')).toContainText('Não foi possível entrar');
    await login(replacement);
    await expect(page.getByRole('heading',{name:'Não conseguimos consultar seu espaço'})).toBeVisible();
    await expect(page.getByRole('heading',{name:'Crie sua senha'})).toHaveCount(0);
    await expect(page.getByTestId('personal-total')).toHaveCount(0);
  } finally {
    try { await db.query('update private.m5_pilot_control set hosted=false,enabled=false,suspended=false'); }
    finally { await db.end(); }
  }
});
