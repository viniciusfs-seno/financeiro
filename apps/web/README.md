# Financeiro web — demonstração e espaço pessoal local

Interface React/TypeScript/Vite com Tailwind, temas claro/escuro e componentes
Radix acessíveis. A demonstração funciona sem Supabase, credenciais, `.env` ou serviços externos.
Login/onboarding/leitura conectada exigem somente a stack descartável local;
veja [AMBIENTE_LOCAL_S1_B.md](../../docs/AMBIENTE_LOCAL_S1_B.md).

Estado de referência em 11/11/2026: S0–M5 incorporadas à `main` `72b4f5b`,
com [CI pós-merge aprovado](https://github.com/viniciusfs-seno/financeiro/actions/runs/42989364694).
A área conectada inclui contas, lançamentos/categorias, transferências,
cartões/faturas, importação OFX/CSV, recorrências, Central de Contas,
planejamento/metas/projetos, preferências e privacidade. A exclusão é somente
simulada e identidade/recuperação M5 foram exercitadas em ambiente sintético.
Veja o [estado funcional e limites](../../docs/ESTADO_ATUAL.md).

Pedidos incertos conservam UUID e payload originais apenas em memória e exigem
recuperação explícita. Reload/logout/fechamento forçado podem perder essa memória,
sem cancelar um COMMIT já realizado. Não há fila financeira offline, reenvio
automático na reconexão ou reload automático por atualização PWA.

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

No Linux local, instale também as bibliotecas de navegador usando
`npx --no-install playwright install --with-deps chromium webkit`.
O job web do CI usa imagem oficial Playwright compatível com a versão fixada,
com navegadores e bibliotecas já disponíveis; consulte o workflow vigente.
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
- `components/`: apresentação, acessibilidade, privacidade e diálogos.
- `pages/`: telas demonstrativas, sem cliente de API.
- `features/`: jornadas conectadas de contas, ledger, cartões, importações,
  recorrências, Central, planejamento, preferências e privacidade, por RPCs
  autenticadas; o browser não é fonte de verdade financeira.
- `pwa/` e `pwa-build.ts`: instalação/atualização e cache de arquivos públicos
  permitidos, verificados pelos hashes dos bytes finais. Offline mostra
  indisponibilidade genérica; não oferece dados financeiros atualizados.
- `styles.css`: tokens semânticos, temas, responsividade, foco e movimento reduzido.

Na demonstração, valores digitados, tema e privacidade existem apenas na memória
da página. Não há persistência desses dados da amostra, Auth ou chamadas de API;
recarregar restaura a amostra. O cache público da PWA é distinto desses dados.
Na aplicação conectada, Auth usa sessionStorage por aba; saldos e
payloads de operações não são persistidos para uso offline. Preferências M4
autenticadas são mantidas no servidor por usuário, com revisão e replay.
O service worker não persiste dados autenticados, RPCs, tokens, recibos ou
exportações. O cache público não constitui acesso financeiro offline.
O modo discreto mascara valores apresentados e a entrada monetária, mas não é
uma barreira de segurança do dispositivo. Não insira informações reais.

Dependências têm versões exatas em `package.json`/lockfile. Resultados e limites
das entregas estão no [índice](../../docs/INDICE_DOCUMENTACAO.md), com registros
históricos separados da referência atual. Instalação Android/iOS e leitores
de tela físicos seguem pendentes. C06 permanece inconclusivo na
[issue #25](https://github.com/viniciusfs-seno/financeiro/issues/25); CI verde
não é homologação operacional nem autorização para receber usuários reais.
