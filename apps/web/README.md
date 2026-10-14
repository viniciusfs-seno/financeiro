# Financeiro web — S1-A

Interface React/TypeScript/Vite com Tailwind, temas claro/escuro e componentes
Radix acessíveis. Funciona sem Supabase, credenciais, `.env` ou serviços externos.

Na raiz do repositório, com Node **24.14.0** e o lockfile versionado:

```sh
npm ci --ignore-scripts
npm run web:dev
```

Abra `http://127.0.0.1:5173/app`. Panorama, Movimentações, Contas e Ajustes usam
somente a amostra fictícia identificada no banner. Em Ajustes é possível explorar
carregamento, vazio e erro simulados. O novo lançamento permite preencher,
revisar, confirmar ou cancelar uma **simulação**; não altera saldos/histórico.

## Verificação

```sh
npm run check
npm run web:typecheck
npm run web:test
npm run web:build
npx --no-install playwright install chromium webkit
npm run web:e2e
```

No Linux, instale também as bibliotecas de navegador usando
`npx --no-install playwright install --with-deps chromium webkit`, como no CI.
O E2E inicia e encerra o preview do build em `127.0.0.1:4173`. Use uma porta livre;
os testes não exigem o servidor de desenvolvimento nem banco.

As capturas geradas ficam em `docs/evidencias/s1-a/`. As auditorias axe cobrem os
estados exercitados, incluindo contraste; não substituem avaliação humana com
leitor de tela ou teste em celulares físicos.

## Limites e organização

- `data/demo.ts`: eventos sintéticos passam pelo domínio S0, saldos derivados e
  contratos de apresentação com centavos transportados como strings inteiras.
- `lib/money.ts`: formatação exata com `bigint`, inclusive somas maiores que o
  limite de um lançamento. Sem conversão monetária para ponto flutuante.
- `components/`: apresentação, privacidade, preferências voláteis e diálogo.
- `pages/` e `features/`: navegação e fluxo demonstrativo, sem cliente de API.
- `styles.css`: tokens semânticos, temas, responsividade, foco e movimento reduzido.

Valores digitados, tema e privacidade existem apenas na memória da página.
Não há localStorage, sessionStorage, cookies, IndexedDB, service worker, Auth,
API, categorias persistidas ou compensação. Recarregar restaura a amostra.
O modo discreto mascara valores apresentados e a entrada monetária, mas não é
uma barreira de segurança do dispositivo. Não insira informações reais.

Dependências têm versões exatas em `package.json`/lockfile. Resultados e limites
da entrega estão em [RELATORIO_S1_A.md](../../docs/RELATORIO_S1_A.md).
