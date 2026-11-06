import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const routes = [
  ['/demo','Panorama'], ['/demo/movimentacoes','Movimentações'],
  ['/demo/contas','Contas'], ['/demo/ajustes','Ajustes'],
];
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}
async function accessible(page: Page) {
  const result = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(result.violations.map(v => ({id:v.id, nodes:v.nodes.map(n => n.target)}))).toEqual([]);
}

for (const width of [360,390,768,1280,1440]) {
  test(`navegação, contraste e ausência de overflow em ${width}px`, async ({page}) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({width,height:900});
    await page.goto('/demo');
    const nav = page.getByRole('navigation',{name:width<768 ? 'Navegação no celular':'Navegação principal'});
    for (const [,title] of routes) {
      await nav.getByRole('link',{name:title,exact:true}).click();
      await expect(page.getByRole('heading',{level:1,name:title})).toBeVisible();
      await noOverflow(page);
      await accessible(page);
    }
    expect(errors).toEqual([]);
  });
}

test('fluxo completo por teclado, foco, privacidade e memória volátil', async ({page}) => {
  const mutations: string[] = [];
  const external: string[] = [];
  page.on('request', request => {
    if (!['GET','HEAD'].includes(request.method())) mutations.push(request.url());
    if (!request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url());
  });
  await page.goto('/demo');
  // React's first render can follow the load event on a cold/slow browser.
  await expect(page.getByRole('heading',{name:'Panorama',exact:true})).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button',{name:/^(Como instalar o Financeiro|Instalar Financeiro)$/})).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link',{name:'Pular para o conteúdo'})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const launch = page.getByRole('button',{name:'Novo lançamento',exact:true});
  await launch.focus(); await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog',{name:'Novo lançamento'});
  await expect(dialog.getByLabel('Valor da despesa')).toBeFocused();
  await dialog.getByLabel('Valor da despesa').fill('35,00');
  await dialog.getByLabel(/Descrição/).fill('Apenas uma simulação');
  await accessible(page);
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
  await launch.click();
  await expect(dialog.getByLabel('Valor da despesa')).toHaveValue('');
  await dialog.getByLabel('Valor da despesa').fill('1.234,56');
  await dialog.getByRole('button',{name:'Revisar demonstração'}).click();
  await expect(dialog.getByText('R$ 1.234,56')).toBeVisible();
  await expect(dialog.getByRole('heading',{name:'Despesa de demonstração',exact:true})).toBeFocused();
  await accessible(page);
  await dialog.getByRole('button',{name:'Confirmar simulação'}).dblclick();
  await expect(dialog.getByRole('status')).toContainText('Nenhum dado foi gravado.');
  await expect(dialog.getByRole('heading',{name:'Simulação concluída.'})).toBeFocused();
  await page.mouse.click(10,10);
  await expect(dialog.getByRole('status')).toContainText('Nenhum dado foi gravado.');
  await accessible(page);
  await dialog.getByRole('button',{name:'Voltar ao meu espaço'}).click();
  await expect(page.getByText('R$ 965,00',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Ocultar valores',exact:true}).click();
  await expect(page.getByText('R$ 965,00',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:/Almoço no bairro/}).click();
  await expect(page.getByRole('dialog').getByLabel('Valor oculto')).toBeVisible();
  await expect(page.getByRole('dialog').getByText('R$ 35,00')).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => ({local:localStorage.length, session:sessionStorage.length, cookies:document.cookie}))).toEqual({local:0,session:0,cookies:''});
  await page.reload();
  await expect(page.getByText('R$ 965,00',{exact:true})).toBeVisible();
  expect(mutations).toEqual([]); expect(external).toEqual([]);
});

test('tema escuro, estados simulados, formulário inválido e foco contido', async ({page}) => {
  await page.goto('/demo/ajustes');
  await page.getByRole('button',{name:'Escuro',exact:true}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  for (const [path] of routes) { await page.goto(path); await page.getByRole('button',{name:'Ativar tema escuro'}).click(); await accessible(page); }
  await page.goto('/demo/ajustes');
  const nav = page.getByRole('navigation',{name:'Navegação principal'});
  for (const [value,title] of [['empty','Seu espaço pode começar assim'],['error','Um erro também precisa ser claro'],['loading','Organizando a amostra…']]) {
    await page.getByLabel('Como o espaço se apresenta').selectOption(value);
    await nav.getByRole('link',{name:'Panorama',exact:true}).click();
    await expect(page.getByRole('heading',{name:title})).toBeVisible();
    await accessible(page);
    await nav.getByRole('link',{name:'Ajustes',exact:true}).click();
  }
  await page.getByLabel('Como o espaço se apresenta').selectOption('ready');
  await page.getByRole('button',{name:'Novo lançamento',exact:true}).click();
  const dialog = page.getByRole('dialog',{name:'Novo lançamento'});
  await dialog.getByRole('button',{name:'Revisar demonstração'}).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await accessible(page);
  for(let i=0;i<14;i++) { await page.keyboard.press('Tab'); expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true); }
});

test('reflow equivalente a 200% e novo lançamento no celular', async ({page}) => {
  // At 200% a 1440 CSS-pixel desktop viewport provides ~720 CSS pixels of layout.
  await page.setViewportSize({width:720,height:900});
  for (const [path] of routes) { await page.goto(path); await noOverflow(page); }
  await page.setViewportSize({width:360,height:800});
  await page.goto('/demo');
  await page.getByRole('button',{name:'Novo lançamento',exact:true}).click();
  const dialog = page.getByRole('dialog',{name:'Novo lançamento'});
  await dialog.getByRole('button',{name:'Transferência',exact:true}).click();
  await dialog.getByLabel('Valor da transferência').fill('100,00');
  await dialog.getByLabel('Conta de destino').selectOption('bank');
  await dialog.getByRole('button',{name:'Revisar demonstração'}).click();
  await expect(dialog.getByText('Escolha uma conta de destino diferente da origem.')).toBeVisible();
  await dialog.getByLabel('Conta de destino').selectOption('reserve');
  await dialog.getByRole('button',{name:'Revisar demonstração'}).click();
  await noOverflow(page); await accessible(page);
  await dialog.getByRole('button',{name:'Confirmar simulação'}).click();
  await expect(dialog.getByText('Nenhum dado foi gravado.')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading',{name:'Panorama',exact:true})).toBeVisible();
});

test('capturas desktop e celular das telas principais', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium','One canonical screenshot set, both engines verified separately');
  const directory = fileURLToPath(new URL('../../../docs/evidencias/s1-a/', import.meta.url));
  await mkdir(directory,{recursive:true});
  for (const [label,width,height] of [['desktop',1440,1000],['mobile',390,844]] as const) {
    await page.setViewportSize({width,height});
    for (const [path,name] of [['/demo','panorama'],['/demo/movimentacoes','movimentacoes'],['/demo/contas','contas'],['/demo/ajustes','ajustes']]) {
      await page.goto(path); await page.screenshot({path:resolve(directory,`${name}-${label}.png`),fullPage:label === 'desktop'});
    }
    await page.goto('/demo/novo-lancamento');
    await page.getByLabel('Valor da despesa').fill('35,00');
    await page.getByLabel(/Descrição/).fill('Almoço de demonstração');
    await page.screenshot({path:resolve(directory,`novo-lancamento-${label}.png`),fullPage:false});
  }
  await page.setViewportSize({width:1440,height:1000}); await page.goto('/demo');
  await page.getByRole('button',{name:'Ativar tema escuro'}).click();
  await page.screenshot({path:resolve(directory,'panorama-desktop-escuro.png'),fullPage:true});
});
