# Financeiro web — demonstração e espaço pessoal local

Interface React/TypeScript/Vite com Tailwind, temas claro/escuro e componentes
Radix acessíveis. A demonstração funciona sem Supabase, credenciais, `.env` ou serviços externos.
Login/onboarding/leitura conectada exigem somente a stack descartável local;
veja [AMBIENTE_LOCAL_S1_B.md](../../docs/AMBIENTE_LOCAL_S1_B.md).

C1 está incorporada pelo PR #7. A C2 em revisão acrescenta conta manual em
`/app/contas/nova`, com saldo zero/positivo, revisão e recibo. Pedidos financeiros
ficam somente em memória; resposta incerta conserva o UUID e consulta o recibo
antes de repetir. Não há formulário conectado de lançamentos/categorias ainda.
Veja [RELATORIO_S1_C2.md](../../docs/RELATORIO_S1_C2.md).

Na raiz do repositório, com Node **24.22.1 LTS** (`.nvmrc`) e o lockfile versionado:

```sh
npm ci --ignore-scripts
npm run web:dev
```

Abra `http://127.0.0.1:5173/demo`. Panorama, Movimentações, Contas e Ajustes usam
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
- `pages/`: telas demonstrativas, sem cliente de API.
- `features/accounts/`: formulário C2, DTOs e reconciliação; usa apenas RPCs C1
  autenticadas e snapshot S1-B, sem migrations ou armazenamento financeiro no browser.
- `styles.css`: tokens semânticos, temas, responsividade, foco e movimento reduzido.

Na demonstração, valores digitados, tema e privacidade existem apenas na memória
da página. Não há storage, cookies, Auth ou chamadas de API; recarregar restaura
a amostra. Na sessão S1-B, somente Auth usa sessionStorage por aba; saldos e
rascunhos não persistem no browser. Não há categorias ou compensações conectadas.
O modo discreto mascara valores apresentados e a entrada monetária, mas não é
uma barreira de segurança do dispositivo. Não insira informações reais.

Dependências têm versões exatas em `package.json`/lockfile. Resultados e limites
das entregas estão em [RELATORIO_S1_A.md](../../docs/RELATORIO_S1_A.md) e
[RELATORIO_S1_B.md](../../docs/RELATORIO_S1_B.md).
