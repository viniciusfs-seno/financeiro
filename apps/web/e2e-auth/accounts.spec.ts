import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readLocalAuth, createLocalTestUser, type LocalTestUser } from '../../../scripts/local-auth.mjs';

let auth: Awaited<ReturnType<typeof readLocalAuth>>;
test.beforeAll(async () => { auth = await readLocalAuth(); });
async function request(user: LocalTestUser, path: string, body?: unknown) {
  const login = await fetch(auth.url + '/auth/v1/token?grant_type=password', { method: 'POST',
    headers: { apikey: auth.publicKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email, password: user.password }) });
  if (!login.ok) throw new Error('Login fictício falhou; resposta omitida');
  const session = await login.json();
  const response = await fetch(auth.url + path, { method: body === undefined ? 'GET' : 'POST', headers: {
    apikey: auth.publicKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json',
  }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) throw new Error('Consulta fictícia falhou; resposta omitida');
  return response.json();
}
async function ready(amount = '100000') {
  const user = await createLocalTestUser(auth);
  const bootstrap = await request(user, '/rest/v1/rpc/complete_personal_onboarding', { p_request_id: randomUUID(),
    p_space_name: 'Espaço fictício C2', p_timezone: 'America/Sao_Paulo', p_account_name: 'Conta fictícia inicial',
    p_opening_amount_minor: amount, p_opening_on: '2020-01-02' });
  return { user, bootstrap };
}
async function login(page: Page, user: LocalTestUser) {
  await page.goto('/entrar');await page.getByLabel('E-mail de teste').fill(user.email);await page.getByLabel('Senha local').fill(user.password);
  const [signedIn] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/auth/v1/token?grant_type=password')),
    page.getByRole('button', { name: 'Entrar', exact: true }).click(),
  ]);
  expect(signedIn.status()).toBe(200);
  await page.waitForURL('**/app');
  await expect(page.getByRole('heading', { name: 'Panorama', exact: true })).toBeVisible();
}
async function open(page: Page) {
  const name = (page.viewportSize()?.width ?? 1440) < 768 ? 'Navegação no celular' : 'Navegação principal';
  await page.getByRole('navigation', { name }).getByRole('link', { name: 'Contas', exact: true }).click();
  await page.getByRole('link', { name: 'Adicionar conta manual', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Adicionar conta manual', exact: true })).toBeFocused();
}
async function review(page: Page, name = 'Conta fictícia adicional', amount = '0,00') {
  await page.getByLabel('Nome da conta', { exact: true }).fill(name);
  await page.getByLabel('Saldo inicial (R$)').fill(amount);await page.getByLabel('Data de abertura').fill('2020-01-02');
  await page.getByRole('button', { name: 'Revisar conta', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Vamos conferir sua conta?' })).toBeFocused();
}
async function done(page: Page) {
  await expect(page.getByRole('heading', { name: 'Sua conta está criada.' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('saldos atualizados');
}
async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
async function capture(page: Page, name: string) {
  if (test.info().project.name !== 'chromium') return;
  const path = resolve('docs/evidencias/s1-c2');await mkdir(path, { recursive: true });
  await page.screenshot({ path: resolve(path, name + '.png'), fullPage: await page.getByRole('dialog').count() === 0 });
}

for (const width of [390, 1440]) test(`C2: contas zero/positiva, recibo, saldo e acessibilidade em ${width}px`, async ({ page }) => {
  const { user, bootstrap } = await ready();await page.setViewportSize({ width, height: 900 });await login(page, user);
  let writes = 0;page.on('request', r => { if (r.url().endsWith('/rpc/create_personal_asset_account')) writes++; });
  await open(page);
  const reference = await request(user, '/rest/v1/rpc/get_personal_account_snapshot', {});
  await expect(page.getByLabel('Data de abertura')).toHaveValue(reference.as_of);
  await expect(page.getByLabel('Data de abertura')).toHaveAttribute('max', reference.as_of);
  await accessible(page);await capture(page, `formulario-${width}`);
  // Duplicate names are legal: identity is the server UUID, never the name.
  await review(page, 'Conta fictícia inicial');
  await page.getByRole('button', { name: 'Criar conta manual', exact: true }).dblclick();await done(page);
  expect(writes).toBe(1);expect(await request(user, '/rest/v1/journal_entries?select=id')).toHaveLength(1);
  await page.getByRole('button', { name: 'Ver minhas contas', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Adicionar conta manual', exact: true })).toBeFocused();
  const accounts = await request(user, '/rest/v1/accounts?kind=eq.asset&select=id');expect(accounts).toHaveLength(2);
  await page.getByRole('link', { name: 'Adicionar conta manual', exact: true }).click();
  await review(page, 'Carteira fictícia', '1.234,56');await accessible(page);await capture(page, `revisao-${width}`);
  await page.getByRole('button', { name: 'Criar conta manual', exact: true }).click();await done(page);
  await accessible(page);await capture(page, `confirmacao-${width}`);
  await page.getByRole('button', { name: 'Ver minhas contas', exact: true }).click();
  await expect(page.locator('article').filter({ has: page.getByRole('heading', { name: 'Carteira fictícia' }) })).toContainText('R$ 1.234,56');
  await accessible(page);await capture(page, `contas-${width}`);
  const snapshot = await request(user, '/rest/v1/rpc/get_personal_account_snapshot', {});expect(snapshot.total_balance_minor).toBe('223456');
  const context = await request(user, '/rest/v1/rpc/get_personal_onboarding_context', {});expect(context.first_asset_account_id).toBe(bootstrap.first_asset_account_id);
  expect(await request(user, '/rest/v1/technical_accounts?select=account_id')).toHaveLength(3);
  const receipts = await request(user, '/rest/v1/personal_operation_receipts?operation=eq.account_create');expect(receipts).toHaveLength(2);
  expect(receipts.some((r: { entry_id: string | null }) => r.entry_id === null)).toBe(true);
  const income = await request(user, '/rest/v1/account_balances?kind=eq.income');expect(String(income[0].balance_minor)).toBe('0');
  await page.reload();await expect(page.getByRole('heading', { name: 'Carteira fictícia' })).toBeVisible();expect(writes).toBe(2);
});

test('C2: resposta perdida após COMMIT recupera recibo sem duplicar conta/abertura', async ({ page }) => {
  const { user } = await ready();await login(page, user);await open(page);await review(page, 'Resposta perdida fictícia', '10,01');
  let writes = 0;
  await page.route('**/rpc/create_personal_asset_account', async route => {
    writes++;const response = await route.fetch();expect(response.status()).toBe(200);
    if (writes === 1) await route.abort('failed');else await route.fulfill({ response });
  });
  await page.getByRole('button', { name: 'Criar conta manual', exact: true }).dblclick();await done(page);expect(writes).toBe(2);
  expect(await request(user, '/rest/v1/accounts?kind=eq.asset&select=id')).toHaveLength(2);
  expect(await request(user, '/rest/v1/journal_entries?select=id')).toHaveLength(2);
  await page.getByRole('button', { name: 'Ver minhas contas' }).click();await page.goto('/app');
  await expect(page.getByTestId('personal-total')).toHaveText('R$ 1.010,01');
});

for (const mode of ['antes da consulta inicial', 'após conflito oculto pela rede']) test(`C2: recibo com outro payload positivo ${mode} exige replay autorizado`, async ({ page }) => {
  const { user } = await ready();await login(page, user);await open(page);
  const id = randomUUID();
  await page.evaluate(id => { Object.defineProperty(crypto, 'randomUUID', { value: () => id }); }, id);
  await review(page, 'Pedido local fictício', '10,01');
  const competing = { p_request_id: id, p_name: 'Conta vencedora fictícia', p_opening_amount_minor: '2002', p_opening_on: '2020-01-03' };
  if (mode === 'antes da consulta inicial') await request(user, '/rest/v1/rpc/create_personal_asset_account', competing);
  const sent: unknown[] = [];
  await page.route('**/rpc/create_personal_asset_account', async route => {
    sent.push(route.request().postDataJSON());
    if (mode === 'após conflito oculto pela rede' && sent.length === 1) {
      const winner = await route.fetch({ postData: JSON.stringify(competing) });expect(winner.status()).toBe(200);
      const conflict = await route.fetch();expect(conflict.status()).toBe(409);await route.abort('failed');
    } else {
      const response = await route.fetch();expect(response.status()).toBe(409);await route.fulfill({ response });
    }
  });
  await page.getByRole('button', { name: 'Criar conta manual', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('outros dados');
  await expect(page.getByRole('heading', { name: 'Sua conta está criada.' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Verificar e tentar novamente' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Voltar e revisar/ })).toBeDisabled();
  const original = { p_request_id: id, p_name: 'Pedido local fictício', p_opening_amount_minor: '1001', p_opening_on: '2020-01-02' };
  expect(sent).toEqual(mode === 'antes da consulta inicial' ? [original] : [original, original]);
  await page.getByRole('button', { name: 'Fechar e conferir contas' }).click();
  await expect(page.getByRole('heading', { name: 'Conta vencedora fictícia' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pedido local fictício' })).toHaveCount(0);
  const snapshot = await request(user, '/rest/v1/rpc/get_personal_account_snapshot', {});expect(snapshot.total_balance_minor).toBe('102002');
  expect(await request(user, '/rest/v1/accounts?kind=eq.asset&select=id')).toHaveLength(2);
  expect(await request(user, '/rest/v1/journal_entries?select=id')).toHaveLength(2);
});

test('C2: conflito real de payload não é convertido em confirmação pelo recibo existente', async ({ page }) => {
  const { user } = await ready();await login(page, user);await open(page);await review(page, 'Pedido original fictício');
  let writes = 0;
  await page.route('**/rpc/create_personal_asset_account', async route => {
    writes++;
    // Another caller wins the same UUID with different contents, between lookup and posting.
    const competing = { ...route.request().postDataJSON(), p_name: 'Pedido diferente fictício' };
    const winner = await route.fetch({ postData: JSON.stringify(competing) });expect(winner.status()).toBe(200);
    const response = await route.fetch();expect(response.status()).toBe(409);
    await route.fulfill({ response });
  });
  await page.getByRole('button', { name: 'Criar conta manual', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('outros dados');
  await expect(page.getByRole('heading', { name: 'Sua conta está criada.' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Verificar e tentar novamente' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Voltar e revisar/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Fechar e conferir contas' }).click();
  await expect(page.getByRole('heading', { name: 'Pedido diferente fictício' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pedido original fictício' })).toHaveCount(0);
  expect(writes).toBe(1);expect(await request(user, '/rest/v1/accounts?kind=eq.asset&select=id')).toHaveLength(2);
  expect(await request(user, '/rest/v1/journal_entries?select=id')).toHaveLength(1);
});

test('C2: rejeição, rede e falha na consulta de recibo conservam o UUID', async ({ page }) => {
  const { user } = await ready();await login(page, user);await open(page);await review(page);
  let mode = 'reject', receiptOffline = false;const keys: string[] = [];
  await page.route('**/rpc/create_personal_asset_account', async route => {
    keys.push(route.request().postDataJSON().p_request_id);
    if (mode === 'reject') await route.fulfill({ status: 400, json: { code: '22023', details: 'INVALID_INPUT', message: 'Parâmetros inválidos', hint: null } });
    else if (mode === 'offline') await route.abort('failed');else await route.continue();
  });
  await page.route('**/rpc/get_personal_operation_receipt', async route => { if (receiptOffline) await route.abort('failed');else await route.continue(); });
  await page.getByRole('button', { name: 'Criar conta manual', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('banco recusou');await page.getByRole('button', { name: /Voltar e revisar/ }).click();
  await page.getByRole('button', { name: 'Revisar conta', exact: true }).click();mode = 'offline';
  await page.getByRole('button', { name: 'Criar conta manual', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('mesmo pedido');await expect(page.getByRole('button', { name: /Voltar e revisar/ })).toBeDisabled();
  receiptOffline = true;await page.getByRole('button', { name: 'Verificar e tentar novamente' }).click();
  await expect(page.getByRole('alert')).toContainText('mesmo pedido');expect(keys).toHaveLength(2);
  receiptOffline = false;mode = 'ok';await page.getByRole('button', { name: 'Verificar e tentar novamente' }).click();await done(page);
  expect(keys).toHaveLength(3);expect(keys[1]).toBe(keys[2]);expect(keys[0]).not.toBe(keys[1]);
});

test('C2: sucesso com leitura indisponível, privacidade e nenhum rascunho no storage', async ({ page }) => {
  const { user } = await ready();await login(page, user);await open(page);await review(page, 'Leitura fictícia', '0,01');
  let writes = 0;page.on('request', r => { if (r.url().endsWith('/rpc/create_personal_asset_account')) writes++; });
  await page.route('**/rpc/get_personal_account_snapshot', route => route.abort('failed'));
  await page.getByRole('button', { name: 'Criar conta manual', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sua conta está criada.' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Sua conta foi criada');
  await page.unroute('**/rpc/get_personal_account_snapshot');await page.getByRole('button', { name: 'Atualizar contas', exact: true }).click();await done(page);
  expect(writes).toBe(1);await page.getByRole('button', { name: 'Ver minhas contas' }).click();
  await page.getByRole('button', { name: 'Ocultar valores', exact: true }).click();
  await page.getByRole('link', { name: 'Adicionar conta manual', exact: true }).click();
  await expect(page.getByLabel('Saldo inicial (R$)')).toHaveAttribute('type', 'password');
  await review(page, 'Não gravar fictícia', '2.345,67');await expect(page.getByText('R$ 2.345,67', { exact: true })).toHaveCount(0);
  await accessible(page);
  expect(await page.evaluate(() => ({ local: localStorage.length, session: Object.keys(sessionStorage) }))).toEqual({ local: 0, session: ['financeiro.local.auth'] });
  await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);expect(writes).toBe(1);
});

test('C2: logout durante pedido e resposta tardia não vazam conta de A para B', async ({ page }) => {
  const a = await ready(), b = await ready('0');await login(page, a.user);await open(page);await review(page, 'Conta adicional A fictícia', '50,00');
  let release!: () => void, requested!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });const started = new Promise<void>(resolve => { requested = resolve; });
  await page.route('**/rpc/create_personal_asset_account', async route => {
    const response = await route.fetch();requested();await gate;
    try { await route.fulfill({ response }); } catch { /* Abort on logout is expected. */ }
  });
  try {
    await page.getByRole('button', { name: 'Criar conta manual', exact: true }).click();await started;
    await page.getByRole('button', { name: 'Sair desta sessão', exact: true }).click();await login(page, b.user);release();
    await expect(page.getByTestId('personal-total')).toHaveText('R$ 0,00');
    await page.goto('/app/contas');await expect(page.getByRole('heading', { name: 'Conta adicional A fictícia' })).toHaveCount(0);
    expect(await request(b.user, '/rest/v1/accounts?kind=eq.asset&select=id')).toHaveLength(1);
    expect(await request(a.user, '/rest/v1/accounts?kind=eq.asset&select=id')).toHaveLength(2);
  } finally { release(); }
});

test('C2: rota direta, reload sem reenvio, teclado e responsividade no tema escuro', async ({ page }) => {
  const { user } = await ready();await login(page, user);let writes = 0;
  page.on('request', r => { if (r.url().endsWith('/rpc/create_personal_asset_account')) writes++; });
  await page.getByRole('button', { name: 'Ativar tema escuro', exact: true }).click();
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });await open(page);await accessible(page);
    await review(page, 'Rascunho fictício', '123,45');await accessible(page);
    await page.keyboard.press('Escape');await expect(page.getByRole('link', { name: 'Adicionar conta manual', exact: true })).toBeFocused();
  }
  await page.goto('/app/contas/nova');await review(page, 'Descartar ao recarregar fictício', '9,99');await page.reload();
  await expect(page.getByLabel('Nome da conta', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Saldo inicial (R$)')).toHaveValue('0,00');expect(writes).toBe(0);
});

test('C2: conta de um centavo conserva agregado acima do inteiro seguro de JavaScript', async ({ page }) => {
  const { user } = await ready('900000000000000');
  for (let i = 0; i < 10; i++) await request(user, '/rest/v1/rpc/create_personal_asset_account', {
    p_request_id: randomUUID(), p_name: `Conta sintética exata ${i}`, p_opening_amount_minor: '900000000000000', p_opening_on: '2020-01-02',
  });
  await login(page, user);await expect(page.getByTestId('personal-total')).toHaveText('R$ 99.000.000.000.000,00');
  await open(page);await review(page, 'Um centavo fictício', '0,01');
  await page.getByRole('button', { name: 'Criar conta manual', exact: true }).click();await done(page);
  await page.getByRole('button', { name: 'Ver minhas contas' }).click();
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Panorama', exact: true }).click();
  await expect(page.getByTestId('personal-total')).toHaveText('R$ 99.000.000.000.000,01');
});
