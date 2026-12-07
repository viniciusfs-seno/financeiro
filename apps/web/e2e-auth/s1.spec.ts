import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readLocalAuth, createLocalTestUser, type LocalTestUser } from '../../../scripts/local-auth.mjs';

let auth: Awaited<ReturnType<typeof readLocalAuth>>;
test.beforeAll(async () => { auth = await readLocalAuth(); });
async function raw(user: LocalTestUser | null, method: string, body: unknown) {
  let token = '';
  if (user) {
    const login = await fetch(auth.url + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: auth.publicKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email, password: user.password }) });
    if (!login.ok) throw new Error('Fixture Auth indisponível; resposta omitida');
    token = (await login.json()).access_token;
  }
  return fetch(auth.url + '/rest/v1/rpc/' + method, { method: 'POST', headers: { apikey: auth.publicKey, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
}
async function rpc(user: LocalTestUser, method: string, body: unknown) {
  const response = await raw(user, method, body); if (!response.ok) throw new Error(`Fixture RPC ${method}: ${response.status}; corpo omitido`); return response.json();
}
async function ready() {
  const user = await createLocalTestUser(auth);
  const bootstrap = await rpc(user, 'complete_personal_onboarding', { p_request_id: randomUUID(), p_space_name: 'Espaço fictício S1', p_timezone: 'America/Sao_Paulo', p_account_name: 'Conta Aurora fictícia', p_opening_amount_minor: '100000', p_opening_on: '2020-01-02' });
  const snapshot = await rpc(user, 'get_personal_account_snapshot', {});return { user, bootstrap, snapshot };
}
async function login(page: Page, user: LocalTestUser, expected = 'R$ 1.000,00') {
  await page.goto('/entrar');await page.getByLabel('E-mail de teste').fill(user.email);await page.getByLabel('Senha local').fill(user.password);
  const [response] = await Promise.all([page.waitForResponse(r => r.url().endsWith('/auth/v1/token?grant_type=password')), page.getByRole('button', { name: 'Entrar', exact: true }).click()]);
  expect(response.status()).toBe(200);await page.waitForURL('**/app');await expect(page.getByTestId('personal-total')).toHaveText(expected);
}
async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
async function capture(page: Page, name: string) {
  if (test.info().project.name !== 'chromium') return;
  const path = resolve('docs/evidencias/s1');await mkdir(path, { recursive: true });await page.screenshot({ path: resolve(path, name + '.png'), fullPage: false });
}
async function confirm(page: Page) {
  await page.getByRole('button', { name: 'Confirmar registro', exact: true }).dblclick();
  await expect(page.getByRole('heading', { name: 'Pronto, salvo.', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Conferir registros', exact: true }).click();
}
async function fillMovement(page: Page, account: string, kind: string, amount: string, description: string, destination?: string) {
  await page.getByRole('link', { name: 'Novo lançamento', exact: true }).click();
  await page.getByLabel('Tipo de lançamento').selectOption(kind);await page.getByLabel('Valor (R$)', { exact: true }).fill(amount);
  await page.getByRole('combobox', { name: kind === 'transfer' ? 'Conta de origem' : 'Conta', exact: true }).selectOption(account);
  if (destination) await page.getByRole('combobox', { name: 'Conta de destino', exact: true }).selectOption(destination);
  await page.getByLabel('Descrição (opcional)').fill(description);await page.getByRole('button', { name: 'Revisar lançamento', exact: true }).click();
}
async function seededExpense(f: Awaited<ReturnType<typeof ready>>, description = 'Despesa fictícia de teste', category: string | null = null) {
  return rpc(f.user, 'post_personal_movement', { p_request_id: randomUUID(), p_kind: 'expense', p_account_id: f.bootstrap.first_asset_account_id,
    p_destination_account_id: null, p_amount_minor: '3500', p_effective_on: f.snapshot.as_of, p_description: description, p_category_id: category });
}

for (const width of [390, 1440]) test(`S1: jornada despesa, receita, transferência e Panorama em ${width}px`, async ({ page }) => {
  const f = await ready();const extra = await rpc(f.user, 'create_personal_asset_account', { p_request_id: randomUUID(), p_name: 'Carteira fictícia', p_opening_amount_minor: '0', p_opening_on: f.snapshot.as_of });
  await page.setViewportSize({ width, height: 900 });await login(page, f.user);
  await fillMovement(page, f.bootstrap.first_asset_account_id, 'expense', '35,00', 'Almoço fictício');await capture(page, `revisao-${width}`);await confirm(page);
  expect((await rpc(f.user, 'get_personal_account_snapshot', {})).total_balance_minor).toBe('96500');
  await fillMovement(page, f.bootstrap.first_asset_account_id, 'income', '200,00', 'Recebimento fictício');await confirm(page);
  await fillMovement(page, f.bootstrap.first_asset_account_id, 'transfer', '100,00', 'Transferência fictícia', extra.account_id);await confirm(page);
  await expect(page.getByRole('link', { name: /Transferência fictícia/ })).toHaveCount(1);
  await expect(page.getByRole('link', { name: /Transferência fictícia/ })).toContainText('Conta Aurora fictícia → Carteira fictícia');
  await capture(page, `movimentacoes-${width}`);await accessible(page);
  const snapshot = await rpc(f.user, 'get_personal_account_snapshot', {});expect(snapshot.total_balance_minor).toBe('116500');
  expect(snapshot.accounts.find((a: { id: string }) => a.id === extra.account_id).balance_minor).toBe('10000');
  await page.goto('/app');await expect(page.getByTestId('personal-total')).toHaveText('R$ 1.165,00');
  await expect(page.getByTestId('period-income')).toHaveText('R$ 200,00');await expect(page.getByTestId('period-expense')).toHaveText('R$ 35,00');await capture(page, `panorama-${width}`);await accessible(page);
  for (const [path, name] of [['contas', 'Contas'], ['ajustes', 'Ajustes']]) {
    await page.goto(`/app/${path}`);await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();await capture(page, `${path}-${width}`);await accessible(page);
  }
  await page.goto('/app');await expect(page.getByTestId('period-expense')).toHaveText('R$ 35,00');
  await page.getByRole('button', { name: 'Ativar tema escuro', exact: true }).click();await accessible(page);await capture(page, `panorama-escuro-${width}`);
  if (width === 390) { await page.setViewportSize({ width: 360, height: 800 });await accessible(page); }
});

test('S1: histórico pagina sem duplicar e filtros distinguem vazio de erro de rede', async ({ page }) => {
  const f = await ready();
  for (let i = 0; i < 31; i++) await seededExpense(f, `Histórico fictício item ${i}`);
  await login(page, f.user, '−R$ 85,00');
  await page.goto('/app/movimentacoes');
  const rows = page.getByRole('link', { name: /Histórico fictício item/ });
  await expect(rows).toHaveCount(30);await page.getByRole('button', { name: 'Carregar mais movimentações', exact: true }).click();await expect(rows).toHaveCount(31);
  await expect(page.getByRole('button', { name: 'Carregar mais movimentações', exact: true })).toHaveCount(0);
  await page.getByLabel('Buscar descrição').fill('Não há esta descrição fictícia');await page.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nenhum registro neste período' })).toBeVisible();await expect(rows).toHaveCount(0);
  await page.route('**/rpc/list_personal_movements', route => route.abort('failed'));
  await page.getByRole('button', { name: 'Limpar filtros', exact: true }).click();await expect(page.getByRole('heading', { name: 'Não conseguimos consultar os registros' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nenhum registro neste período' })).toHaveCount(0);
  await page.unroute('**/rpc/list_personal_movements');await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click();await expect(rows).toHaveCount(30);
});

test('S1: categoria criada na UI, conflito entre abas, trilha e arquivo preservam saldos', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const f = await ready();await login(page, f.user);await page.goto('/app/ajustes/categorias');
  await page.getByRole('button', { name: 'Adicionar categoria', exact: true }).click();await page.getByLabel('Nome da categoria').fill('Alimentação fictícia');
  await page.getByRole('button', { name: 'Revisar categoria' }).click();await confirm(page);
  const cat = (await rpc(f.user, 'list_personal_categories', { p_kind: 'expense' })).items[0];
  const m = await seededExpense(f, 'Despesa categorizada fictícia', cat.id);
  await page.goto(`/app/movimentacoes/${m.entry_id}`);await page.getByRole('button', { name: 'Alterar categoria' }).click();
  await page.getByLabel('Nova categoria').selectOption('');await page.getByLabel('Motivo da alteração').fill('Revisão fictícia entre abas');
  await page.getByRole('button', { name: 'Revisar alteração' }).click();
  await rpc(f.user, 'classify_personal_movement', { p_request_id: randomUUID(), p_entry_id: m.entry_id, p_category_id: null, p_expected_revision: '1', p_reason: 'Outra aba fictícia' });
  await page.getByRole('button', { name: 'Confirmar registro', exact: true }).click();await expect(page.getByRole('alert')).toContainText('outra aba');
  await page.getByRole('button', { name: 'Fechar e conferir registros' }).click();
  await page.getByRole('button', { name: 'Alterar categoria' }).click();await page.getByLabel('Nova categoria').selectOption(cat.id);
  await page.getByLabel('Motivo da alteração').fill('Classificação revisada fictícia');await page.getByRole('button', { name: 'Revisar alteração' }).click();await confirm(page);
  await expect(page.getByRole('heading', { name: 'Histórico de categoria' })).toBeVisible();await expect(page.getByText('Revisão 3 · Alimentação fictícia', { exact: true })).toBeVisible();
  await capture(page, 'classificacao-1440');await accessible(page);await page.setViewportSize({ width: 390, height: 900 });await capture(page, 'classificacao-390');expect((await rpc(f.user, 'get_personal_account_snapshot', {})).total_balance_minor).toBe('96500');
  await page.goto('/app/ajustes/categorias');await page.getByRole('button', { name: 'Arquivar Alimentação fictícia' }).click();await page.getByRole('button', { name: 'Revisar arquivamento' }).click();await confirm(page);
  await page.getByLabel('Incluir arquivadas').check();await expect(page.getByText('Despesa · Arquivada', { exact: true })).toBeVisible();await capture(page, 'categorias-390');await page.setViewportSize({ width: 1440, height: 900 });await capture(page, 'categorias-1440');
  const item = (await rpc(f.user, 'get_personal_movement', { p_entry_id: m.entry_id })).item;expect(item.category_id).toBe(cat.id);expect(item.category_archived_at).not.toBeNull();
});

test('S1: compensação e substituto, correção sucessiva e saldos históricos auditáveis', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const f = await ready();const m = await seededExpense(f);await login(page, f.user, 'R$ 965,00');
  await page.goto(`/app/movimentacoes/${m.entry_id}`);await page.getByRole('button', { name: 'Corrigir registro' }).click();
  await page.getByLabel('Motivo da correção').fill('Valor informado incorretamente na fixture');await page.getByLabel('Registrar substituto na mesma operação').check();
  await page.getByLabel('Valor correto (R$)').fill('30,00');await page.getByRole('button', { name: 'Revisar correção' }).click();await capture(page, 'correcao-1440');await page.setViewportSize({ width: 390, height: 900 });await capture(page, 'correcao-390');await confirm(page);
  await expect(page.getByRole('heading', { name: 'Correção auditável' })).toBeVisible();await expect(page.getByRole('button', { name: 'Corrigir registro' })).toHaveCount(0);
  expect((await rpc(f.user, 'get_personal_account_snapshot', {})).total_balance_minor).toBe('97000');
  expect((await rpc(f.user, 'get_personal_period_summary', { p_from: f.snapshot.as_of, p_to: f.snapshot.as_of })).expense_minor).toBe('3000');
  await page.getByRole('link', { name: 'Substituto', exact: true }).click();await page.getByRole('button', { name: 'Corrigir registro' }).click();
  await page.getByLabel('Motivo da correção').fill('Cancelar substituto fictício');await page.getByRole('button', { name: 'Revisar correção' }).click();await confirm(page);
  expect((await rpc(f.user, 'get_personal_account_snapshot', {})).total_balance_minor).toBe('100000');
  const original = (await rpc(f.user, 'get_personal_movement', { p_entry_id: m.entry_id })).item;expect(original.amount_minor).toBe('3500');expect(original.corrections).toHaveLength(1);
  await page.getByRole('link', { name: 'Lançamento desfeito', exact: true }).last().click();await expect(page.getByRole('button', { name: 'Corrigir registro' })).toHaveCount(0);
});

test('S1: resposta perdida exige replay, privacidade e nenhum rascunho persistido', async ({ page }) => {
  const f = await ready();await login(page, f.user);await page.getByRole('button', { name: 'Ocultar valores', exact: true }).click();
  await fillMovement(page, f.bootstrap.first_asset_account_id, 'expense', '35,00', 'Rede fictícia');await expect(page.getByText('R$ 35,00', { exact: true })).toHaveCount(0);
  const requests: unknown[] = [];
  await page.route('**/rpc/post_personal_movement', async route => { requests.push(route.request().postDataJSON());const response = await route.fetch();expect(response.status()).toBe(200);if (requests.length === 1) await route.abort('failed');else await route.fulfill({ response }); });
  await confirm(page);expect(requests).toHaveLength(2);expect(requests[0]).toEqual(requests[1]);
  expect((await rpc(f.user, 'get_personal_account_snapshot', {})).total_balance_minor).toBe('96500');
  expect(await page.evaluate(() => ({ local: localStorage.length, session: Object.keys(sessionStorage) }))).toEqual({ local: 0, session: ['financeiro.local.auth'] });
  await page.goto('/app/novo-lancamento');await expect(page.getByLabel('Valor (R$)', { exact: true })).toHaveValue('');await page.reload();await expect(page.getByLabel('Valor (R$)', { exact: true })).toHaveValue('');
});

test('S1: novas RPCs HTTP e detalhe por URL respeitam A/B/anon', async ({ page }) => {
  const a = await ready(), b = await ready(), m = await seededExpense(a);
  for (const method of ['get_personal_movement', 'list_personal_classification_history']) expect((await raw(b.user, method, { p_entry_id: m.entry_id })).status).toBe(400);
  expect((await raw(b.user, 'correct_personal_movement', { p_request_id: randomUUID(), p_entry_id: m.entry_id, p_reason: 'Ataque fictício', p_replacement: null })).status).toBe(400);
  for (const [method, body] of [['correct_personal_movement', { p_request_id: randomUUID(), p_entry_id: m.entry_id, p_reason: 'Anônimo fictício', p_replacement: null }], ['get_personal_period_summary', {}], ['list_personal_movements', {}]] as const)
    expect([401, 403]).toContain((await raw(null, method, body)).status);
  await login(page, b.user);await page.goto(`/app/movimentacoes/${m.entry_id}`);await expect(page.getByRole('alert')).toContainText('Registro indisponível');await expect(page.getByText('Despesa fictícia de teste', { exact: true })).toHaveCount(0);
});
