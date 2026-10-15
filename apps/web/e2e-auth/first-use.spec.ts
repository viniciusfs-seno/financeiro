import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { readLocalAuth, createLocalTestUser, type LocalAuth, type LocalTestUser } from '../../../scripts/local-auth.mjs';

let auth: LocalAuth;
test.beforeAll(async () => { auth = await readLocalAuth(); });
async function login(page: Page, user: LocalTestUser) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail de teste').fill(user.email);
  // No fill(password) call log, trace, video or storageState artifacts.
  await page.locator('input[type="password"]').evaluate((element, password) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(element, password); element.dispatchEvent(new Event('input', { bubbles: true }));
  }, user.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}
async function review(page: Page, amount = '1.234,56', name = 'Conta fictícia Aurora') {
  await expect(page.getByRole('heading', { name: 'Um começo com clareza.' })).toBeVisible();
  await page.getByLabel('Nome da primeira conta').fill(name);
  await page.getByLabel('Saldo inicial (R$)').fill(amount);
  await page.getByRole('button', { name: 'Revisar primeiro uso' }).click();
  await expect(page.getByRole('heading', { name: 'Tudo certo para começar?' })).toBeFocused();
}
async function finish(page: Page) {
  await page.getByRole('button', { name: 'Criar meu espaço', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Panorama', exact: true })).toBeVisible();
}
async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
async function capture(page: Page, name: string) {
  if (test.info().project.name !== 'chromium') return;
  const path = resolve('docs/evidencias/s1-b'); await mkdir(path, { recursive: true });
  await page.screenshot({ path: resolve(path, name + '.png'), fullPage: true });
}
async function userRequest(user: LocalTestUser, path: string, body?: unknown) {
  const signed = await fetch(auth.url + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: auth.publicKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email, password: user.password }) });
  if (!signed.ok) throw new Error('Login de fixture falhou; resposta omitida');
  const session = await signed.json();
  const result = await fetch(auth.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { apikey: auth.publicKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!result.ok) throw new Error('Consulta de fixture falhou; resposta omitida');
  return result.json();
}
for (const width of [390, 1440]) test(`primeiro uso acessível e persistência local em ${width}px`, async ({ page }) => {
  const user = await createLocalTestUser(auth);
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/entrar'); await accessible(page); await capture(page, `entrar-${width}`);
  await login(page, user);
  await expect(page.getByRole('heading', { name: 'Um começo com clareza.' })).toBeVisible();
  await accessible(page); await capture(page, `onboarding-${width}`);
  await review(page); await accessible(page); await finish(page);
  await expect(page.getByTestId('personal-total')).toHaveText('R$ 1.234,56');
  await accessible(page); await capture(page, `panorama-${width}`);
  const nav = page.getByRole('navigation', { name: width < 768 ? 'Navegação no celular' : 'Navegação principal' });
  await nav.getByRole('link', { name: 'Contas', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Conta fictícia Aurora' })).toBeVisible();
  await accessible(page); await capture(page, `contas-${width}`);
  await nav.getByRole('link', { name: 'Ajustes', exact: true }).click(); await accessible(page);
  await page.getByRole('button', { name: 'Usar tema escuro' }).click(); await accessible(page);
  await nav.getByRole('link', { name: 'Panorama', exact: true }).click();
  await capture(page, `panorama-escuro-${width}`); await accessible(page);
  await page.getByRole('button', { name: 'Ocultar valores', exact: true }).click();
  await expect(page.getByText('R$ 1.234,56', { exact: true })).toHaveCount(0);
  const storage = await page.evaluate(() => ({ local: localStorage.length, keys: Object.keys(sessionStorage) }));
  expect(storage.local).toBe(0); expect(storage.keys).toEqual(['financeiro.local.auth']);
  await page.reload(); await expect(page.getByTestId('personal-total')).toHaveText('R$ 1.234,56');
  await page.getByRole('button', { name: 'Sair desta sessão', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Entre no seu espaço' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  await page.goBack(); await expect(page.getByRole('heading', { name: 'Entre no seu espaço' })).toBeVisible();
});

test('resposta perdida depois do COMMIT é reconciliada sem segunda abertura', async ({ page }) => {
  const user = await createLocalTestUser(auth); let calls = 0;
  await login(page, user); await review(page);
  await page.route('**/rest/v1/rpc/complete_personal_onboarding', async route => {
    calls++; const response = await route.fetch(); expect(response.status()).toBe(200); await route.abort('failed');
  });
  await page.getByRole('button', { name: 'Criar meu espaço', exact: true }).dblclick();
  await expect(page.getByRole('heading', { name: 'Panorama', exact: true })).toBeVisible();
  expect(calls).toBe(1);
  const entries = await userRequest(user, '/rest/v1/journal_entries?select=id'); expect(entries).toHaveLength(1);
  await page.reload(); await expect(page.getByTestId('personal-total')).toHaveText('R$ 1.234,56');
});

test('rejeição permite correção e falha de rede preserva UUID sem gravar rascunho', async ({ page }) => {
  const user = await createLocalTestUser(auth); const keys: string[] = []; let offline = true, rejected = true;
  await login(page, user); await review(page);
  await page.route('**/rest/v1/rpc/complete_personal_onboarding', async route => {
    if (rejected) { await route.fulfill({ status: 400, json: { code: '22023', message: 'Parâmetros inválidos', details: 'INVALID_INPUT', hint: null } }); return; }
    keys.push(route.request().postDataJSON().p_request_id);
    if (offline) await route.abort('failed'); else await route.continue();
  });
  await page.getByRole('button', { name: 'Criar meu espaço', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('banco recusou');
  await page.getByRole('button', { name: 'Voltar e revisar' }).click();
  await review(page);
  rejected = false;
  await page.getByRole('button', { name: 'Criar meu espaço', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('mesmo pedido');
  await expect(page.getByRole('button', { name: 'Voltar e revisar' })).toBeDisabled();
  offline = false;
  await page.getByRole('button', { name: 'Verificar e tentar novamente' }).click();
  await expect(page.getByTestId('personal-total')).toHaveText('R$ 1.234,56');
  expect(keys).toHaveLength(2); expect(keys[0]).toBe(keys[1]);
});

test('abas A/B isoladas, logout, rede indisponível e demonstração sem requisições', async ({ page, context, browser }) => {
  const a = await createLocalTestUser(auth), b = await createLocalTestUser(auth);
  await login(page, a); await review(page, '100,00', 'Conta fictícia A'); await finish(page);
  const other = await context.newPage();
  await login(other, b); await review(other, '0,00', 'Conta fictícia B'); await finish(other);
  await expect(other.getByTestId('personal-total')).toHaveText('R$ 0,00');
  const isolated = await browser.newContext({ baseURL: 'http://127.0.0.1:4173' });
  try {
    const independent = await isolated.newPage(); await login(independent, b);
    await expect(independent.getByTestId('personal-total')).toHaveText('R$ 0,00');
    await expect(independent.getByText('R$ 100,00', { exact: true })).toHaveCount(0);
  } finally { await isolated.close(); }
  await page.reload(); await expect(page.getByTestId('personal-total')).toHaveText('R$ 100,00');
  await page.route('**/rest/v1/rpc/get_personal_onboarding_context', route => route.abort('failed'));
  await page.getByRole('button', { name: 'Atualizar saldos' }).click();
  await expect(page.getByRole('heading', { name: 'Não conseguimos consultar seu espaço' })).toBeVisible();
  await expect(page.getByTestId('personal-total')).toHaveCount(0);
  await page.unroute('**/rest/v1/rpc/get_personal_onboarding_context');
  await page.getByRole('button', { name: 'Tentar novamente' }).click(); await expect(page.getByTestId('personal-total')).toHaveText('R$ 100,00');
  // The connected Panorama now loads its summary/recent list independently.
  // Finish those requests before measuring whether the demo initiates any API calls.
  await expect(page.getByTestId('period-income')).toHaveText('R$ 0,00');
  await expect(page.getByText('Consultando últimos registros…', { exact: true })).toHaveCount(0);
  let apiCalls = 0; page.on('request', r => { if (r.url().includes(':55421/')) apiCalls++; });
  await page.goto('/demo'); await expect(page.getByText('R$ 965,00', { exact: true })).toBeVisible();
  expect(apiCalls).toBe(0);
  await other.close();
});

test('sessão expirada sem refresh remove dados e retorna ao login', async ({ page }) => {
  const user = await createLocalTestUser(auth);
  // Install before the app creates its native expiry/refresh timers.
  await page.clock.install();
  await login(page, user); await review(page); await finish(page);
  // Store only the Auth session; simulate expiry without exposing it to Node/artifacts.
  await page.evaluate(() => { const key = 'financeiro.local.auth'; const session = JSON.parse(sessionStorage.getItem(key)!); session.expires_at = Math.floor(Date.now() / 1000) - 10; session.refresh_token = 'invalid-local-test'; sessionStorage.setItem(key, JSON.stringify(session)); });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Entre no seu espaço' })).toBeVisible();
  await expect(page.getByTestId('personal-total')).toHaveCount(0);
  await login(page, user);
  await expect(page.getByTestId('personal-total')).toHaveText('R$ 1.234,56');
  await page.route('**/auth/v1/token?grant_type=refresh_token', route => route.abort('failed'));
  const remaining = await page.evaluate(() => {
    const value = JSON.parse(sessionStorage.getItem('financeiro.local.auth')!);
    return value.expires_at * 1000 - Date.now();
  });
  expect(remaining).toBeGreaterThan(0);
  await page.clock.fastForward(remaining + 1000);
  await page.clock.runFor(100);
  await expect(page.getByRole('heading', { name: 'Entre no seu espaço' })).toBeVisible();
  await expect(page.getByTestId('personal-total')).toHaveCount(0);
});

test('resposta tardia de A é descartada após sair e entrar como B', async ({ page }) => {
  const a = await createLocalTestUser(auth), b = await createLocalTestUser(auth);
  await login(page, a); await review(page, '100,00', 'Conta fictícia A'); await finish(page);
  let release!: () => void, requested!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { requested = resolve; });
  let held = false;
  await page.route('**/rest/v1/rpc/get_personal_account_snapshot', async route => {
    if (held) { await route.continue(); return; }
    held = true;
    const response = await route.fetch(); requested(); await gate;
    try { await route.fulfill({ response }); } catch { /* Client canceled on identity change. */ }
  });
  await page.getByRole('button', { name: 'Atualizar saldos' }).click(); await started;
  await page.getByRole('button', { name: 'Sair desta sessão' }).click();
  await login(page, b); await review(page, '0,00', 'Conta fictícia B'); await finish(page);
  release();
  await expect(page.getByTestId('personal-total')).toHaveText('R$ 0,00');
  await expect(page.getByText('R$ 100,00', { exact: true })).toHaveCount(0);
});

test('leitura integral e navegação nos viewports restantes, sem overflow', async ({ page }) => {
  const user = await createLocalTestUser(auth);
  await login(page, user); await review(page, '9.000.000.000.000,00'); await finish(page);
  const mappings = await userRequest(user, '/rest/v1/technical_accounts?purpose=eq.opening_equity');
  const context = await userRequest(user, '/rest/v1/rpc/get_personal_onboarding_context', {});
  for (let i = 0; i < 11; i++) await userRequest(user, '/rest/v1/rpc/post_financial_event', {
    p_space_id: context.space_id, p_kind: 'opening', p_debit_account_id: context.first_asset_account_id,
    p_credit_account_id: mappings[0].account_id, p_amount_minor: i === 10 ? '1' : '900000000000000',
    p_effective_on: '2020-01-01', p_description: 'Agregado fictício', p_idempotency_key: `browser-exact-${i}`,
  });
  await page.getByRole('button', { name: 'Atualizar saldos' }).click();
  await expect(page.getByTestId('personal-total')).toHaveText('R$ 99.000.000.000.000,01');
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ['Contas', 'Movimentações', 'Ajustes', 'Panorama']) {
      await page.getByRole('navigation', { name: width < 768 ? 'Navegação no celular' : 'Navegação principal' }).getByRole('link', { name, exact: true }).click();
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
      await accessible(page);
    }
  }
});

test('espaço legado exige revisão sem criação automática nem formulário', async ({ page }) => {
  const user = await createLocalTestUser(auth);
  await userRequest(user, '/rest/v1/financial_spaces', { owner_user_id: user.id, name: 'Legado fictício' });
  await login(page, user);
  await expect(page.getByRole('heading', { name: 'Seu espaço precisa de revisão' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Criar meu espaço' })).toHaveCount(0);
  await expect(page.getByLabel('Nome da primeira conta')).toHaveCount(0);
  await accessible(page);
});
