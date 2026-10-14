# S1-A — Fundação Visual e Navegação

**Referência:** 14/10/2026. Implementação na branch `feat/s1-a-frontend`, após
incorporação do planejamento pelo PR #2. Entrega para revisão, sem merge ou
implantação automática. S1-B permanece fora do escopo.

## O que existe

- React/TypeScript/Vite, Tailwind, ícones Lucide e diálogos Radix; versões exatas
  nos manifests e lockfile. Node 24.14.0 preservado.
- Panorama, Movimentações com busca/tipo/período, Contas e Ajustes. Rotas diretas,
  histórico do navegador e fallback para rota desconhecida.
- Fluxo demonstrativo de despesa, receita e transferência: validação, revisão,
  confirmação, cancelamento e descarte do rascunho. Confirmar não altera os
  saldos/histórico da amostra. Sem chamadas de API ou persistência financeira.
- Tema claro/escuro inicialmente segue o sistema, privacidade visual, estados
  de carregamento, vazio e erro deliberadamente simulados em Ajustes.
- Componentes de apresentação recebem centavos como strings inteiras. A amostra
  deriva os saldos pelo domínio S0 com `bigint`: abertura R$ 1.000,00, despesa
  R$ 35,00, transferência R$ 100,00; contas R$ 865,00 e R$ 100,00, soma R$ 965,00.
  Receitas R$ 0,00; abertura e transferência não contam como receitas/despesas.
- Workflow com jobs `core` e `database` preservados, acrescentando `web` com
  tipagem, componentes, build, Chromium/WebKit, axe e artefatos de evidência.

Não há cliente Supabase, Auth, endpoint, nova migration, categorias, compensações,
importadores, gamificação ou serviço pago. Nenhum projeto hospedado foi utilizado.
Os arquivos de domínio, scripts e banco da S0 foram preservados.

## Decisões de design

Superfícies claras levemente aquecidas, azul-petróleo e tipografia do sistema.
O saldo tem hierarquia principal e uma data explícita; receitas e despesas são
secundárias. Sem gráficos decorativos, pontuações ou projeções fictícias.
Tokens CSS semânticos concentram temas, cores de estado, foco, espaçamento e
superfícies. Cores de consumo são discretas e não significam punição.

Desktop usa navegação lateral, ação global no topo e leitura em duas colunas no
Panorama. Celular usa navegação inferior e botão de lançamento com alvo amplo;
o formulário ocupa a tela e mantém rolagem própria. As listas são a mesma
informação em ambas as experiências, sem tabela densa no celular.

Há link de pular para conteúdo, landmarks, rótulos, foco visível, foco contido e
restaurado nos diálogos, erros associados aos campos, confirmação anunciada e
preferência de movimento reduzido. O modo discreto remove valores formatados
dos textos/nomes acessíveis e mascara a entrada monetária. Ele protege a
apresentação, não o dispositivo nem o estado de memória do JavaScript.

O banner de demonstração é permanente. Todos os dados são sintéticos; tema,
privacidade e rascunho são voláteis. Recarregar restaura a amostra, sem cookies,
localStorage ou sessionStorage. Não usar dados reais nesta interface.

## Verificações executadas

| Comando | Resultado local nesta entrega |
| --- | --- |
| `npm run check` | Aprovado: lint, tipagem do domínio e 11/11 testes S0 |
| `npm run web:typecheck` | Aprovado |
| `npm run web:test` | Aprovado: 9/9 testes em 2 arquivos |
| `npm run web:build` | Aprovado: bundle JS ~343 kB (gzip ~108 kB), CSS ~28 kB |
| `npm run test:sql` | Aprovado: suíte original finalizada com `ROLLBACK` |
| `npm run test:db` | Aprovado na repetição isolada: 12/12 cenários, sem alterar timeouts S0 |
| `npm run db:lint` | Aprovado, inclusive sem warnings PL/pgSQL |
| `npm run db:advisors` | Aprovado: Splinter com 2 achados conhecidos, nenhum bloqueante |
| E2E completo no CI | 17 aprovados, 1 skip intencional; Chromium e WebKit |
| Retestes locais do fluxo final | Chromium aprovado; WebKit/Windows aprovado após `tabIndex=0` explícito no link de salto |
| `npm run db:stop` | Aprovado: somente a stack descartável do Financeiro parada |

Após o desligamento, houve falha de inicialização
do Docker (`HCS_E_CONNECTION_TIMEOUT` no WSL/Rancher). Reiniciar o aplicativo
recuperou o runtime sem reset de distribuições ou exclusão de volumes.
A nova execução aplicou as migrations existentes somente no banco descartável
e aprovou a suíte SQL original com `ROLLBACK`. Na integração, um cenário de
concorrência excedeu o timeout local; a repetição isolada dos 12 cenários passou.
Os limites e testes S0 não foram alterados para acomodar o ambiente.

No [CI desta branch, execução 21](https://github.com/viniciusfs-seno/financeiro/actions/runs/38651198083),
commit `8107fde`, **`core`, `database` e `web` passaram**. A execução contém SQL,
12/12 cenários de integração, lint SQL, Splinter e E2E com **17 aprovados e 1 skip
intencional** (não duplicar as capturas no WebKit). As 16 verificações funcionais
de navegador cobrem ambos os motores; a 17ª gera o conjunto de capturas Chromium.
O [PR #3](https://github.com/viniciusfs-seno/financeiro/pull/3) recebe checks para
os commits seguintes, incluindo o ajuste explícito de tabulação no Windows.

O job web inicialmente encontrou fechamento acidental da confirmação por clique
duplo. Foram corrigidos o clique na ação substituta, o descarte pelo overlay e a
retenção do foco. O retorno fica desabilitado por 500 ms para absorver o segundo
clique; a confirmação exige fechar/retornar ou Escape, sem descarte pelo overlay.
O E2E verifica esses casos, armazenamento vazio, ausência de requisições de
mutação/externas, recarga, fluxo mobile e foco contido/restaurado. Há auditorias
axe WCAG A/AA e 2.1 AA em cinco larguras (360, 390, 768, 1280 e 1440 px), temas
e estados exercitados, além de reflow equivalente a 200%.

Execuções interrompidas ou com falhas não são consideradas aprovadas.

Na retomada, duas rodadas E2E compartilharam temporariamente o mesmo preview;
encerrar a primeira encerrou o servidor da segunda. As verificações afetadas
foram repetidas isoladamente. Não executar duas instâncias `web:e2e` na porta
4173 ao mesmo tempo. Limites de 15 s por jornada de componente e 120 s por
cenário/aquecimento E2E acomodam ambientes mais lentos sem excluir asserções.

Reprodução: [guia do frontend](../apps/web/README.md). A regressão SQL usa somente
o Supabase local descartável protegido pelos scripts S0; não é dependência do
frontend. Os testes E2E usam o build de produção e um preview local temporário.

## Capturas da interface

| Tela | Desktop | Celular |
| --- | --- | --- |
| Panorama | [Claro](evidencias/s1-a/panorama-desktop.png) · [Escuro](evidencias/s1-a/panorama-desktop-escuro.png) | [390 px](evidencias/s1-a/panorama-mobile.png) |
| Movimentações | [1440 px](evidencias/s1-a/movimentacoes-desktop.png) | [390 px](evidencias/s1-a/movimentacoes-mobile.png) |
| Contas | [1440 px](evidencias/s1-a/contas-desktop.png) | [390 px](evidencias/s1-a/contas-mobile.png) |
| Ajustes | [1440 px](evidencias/s1-a/ajustes-desktop.png) | [390 px](evidencias/s1-a/ajustes-mobile.png) |
| Novo lançamento | [1440 px](evidencias/s1-a/novo-lancamento-desktop.png) | [390 px](evidencias/s1-a/novo-lancamento-mobile.png) |

Imagens geradas pelo teste Chromium com dados fictícios e data de referência
fixa. Não são wireframes nem imagens de uma aplicação conectada.

## Limitações e próximos aceites

- Auditoria automatizada de acessibilidade não certifica conformidade integral.
  Falta avaliação humana com leitor de tela e aceite visual pelo proprietário.
- Viewports de navegador cobrem desktop/celular; não houve teste em aparelhos
  físicos. Reflow a 720 px equivale ao espaço CSS de 1440 px com zoom 200%, mas
  não substitui teste manual do zoom do navegador/sistema.
- WebKit automatizado não equivale à validação completa do Safari/iOS real.
- Não há PWA instalável, offline financeiro, integração de dados ou envio de
  formulário. Recarregar perde ajustes e qualquer rascunho deliberadamente.
- A marca permanece provisória. Não há autorização para avançar à S1-B;
  onboarding exige revisão do contrato SQL e compensações aprovação em S1-D.

O aceite técnico considera somente esta fundação demonstrativa. O fluxo
financeiro autenticado descrito para a S1 completa ainda não foi entregue.

## Critérios de aceite da fatia

| Critério | Evidência disponível |
| --- | --- |
| Quatro telas e navegação responsiva | Testes de rotas, viewport e capturas desta entrega |
| Novo lançamento somente demonstrativo | Validação, revisão, confirmação, cancelamento e saldo inalterado nos testes |
| Temas, privacidade e estados | Testes de componentes e navegação, auditorias axe nos estados exercitados |
| Precisão financeira preservada | Fixtures pelo domínio S0; formatação acima de `MAX_SAFE_INTEGER` testada |
| Ausência de persistência/envio financeiro | Storage/cookies vazios, recarga restaura amostra e ausência de requisições de mutação/externas no E2E |
| Validação S0 preservada no CI | Jobs `core` e `database` mantidos; domínio, scripts e migrations sem alteração |
| Qualidade visual e uso assistivo real | Capturas revisadas pelo agente; aceite do proprietário e leitor de tela manual pendentes |

Os critérios técnicos automatizados foram atendidos. As pendências de avaliação
humana acima permanecem explícitas; não são substituídas pelo resultado do axe.

S1-A pode ser revisada como interface demonstrativa; encerramento depende do
aceite visual do proprietário e da aprovação dos checks do PR. Não autoriza S1-B.
