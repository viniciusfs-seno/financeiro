### Transporte executado após merge PR18 —02/11/2026

## Pós-merge PR19 e Central de Contas —02/11/2026

PR19 confirmado MERGED em22:31:16Z; merge **c8f6b5963740dc03e910ba8ca270da38dd5f4132**,
head incorporado f108c74. CI41513149967 daquele head passou em core/database/web/
first-use;371 SQL/API,120 componentes e152 Auth são provas históricas do head,
não novas execuções desta preparação nem aprovação dos87 critérios integrais.
Segunda revisão Codex sem novos achados; ressalvas de memória/1000/homologação
e limites AT-01/AT-06 mantidos. Registros de Draft/CI pendente abaixo são históricos.

M2 está incorporada; transporte histórico encerrado. Continuidade de avulsas e
lembretes persistentes é outra entrega local na branch feat/s4a-central-contas,
com [contrato ainda proposto](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md).
Nenhuma alteração retroativa à M2 ou aprovação funcional nova decorre deste merge.


## Correção da revisão remota do PR19 —02/11/2026

Draft publicado em https://github.com/viniciusfs-seno/financeiro/pull/19,
base3cd5a4f, primeiro SHA b997bda. Revisão Codex solicitada; comentário
https://github.com/viniciusfs-seno/financeiro/pull/19#discussion_r4446880507
identificou **CR-M2-01/P2**: get_personal_cards usa p_from apenas nos resumos,
não na lista de transações; a UI apresentava compras anteriores a Registros desde.

Reproduzido com dois testes negativos de C10/C12: antes1/3 passou e2/3 falharam,
com compra anterior indevidamente visível. Correção **50aa70a7c71ce206e1b539c90f504894706eaf2d**:
EvidencePicker filtra purchases por datas inclusivas from/to em cada página e
preserva next_cursor, inclusive se todos os candidatos da página forem excluídos.
Não interrompe a paginação por supor ordenação cronológica de revisões. Nenhum
SQL, contrato S2, capacidade ou autoridade financeira alterado.

Depois:3/3 dirigidos;120/120 componentes;check/domínio180;tipagem/build/bundle
aprovados.32/32 E2E de recorrências Chromium/WebKit aprovados, incluindo compras
reais com data anterior e data inicial inclusiva, C13, correção de refund e replay.
A rodada integral152 Auth e371 SQL/API acima ocorreu antes deste ajuste de UI,
no código f83a6d1; não foi reatribuída a50aa70a. Regressões afetadas repetidas;
CI do novo SHA executará novamente a integral. Primeira tentativa de build
pós-review recusada corretamente pelo harness com stack parada; após db:start
protegido, build/bundle/E2E passaram. Sem reset adicional ou mudança do harness.

Aguardam conclusão nova do CI e nova revisão Codex no SHA publicado corrigido;
os resultados remotos finais ficam no PR19. Comentário não resolvido
automaticamente. Sem merge/auto-merge/deploy/M3/M4. Originais e36 migrations
intactas;87 critérios NE e demais ressalvas preservados.


## Fechamento da validação integrada —02/11/2026

Código integral validado: **f83a6d1dd1a27b6b8b94237da0f798a13bc2d2ca**,
base main **3cd5a4f9686fab524399b63a52c02abf82cbbebb**. Commit posterior de
encerramento altera somente documentação; resultados não são atribuídos ao CI.

| Verificação local, nova execução | Resultado |
|---|---|
| Check: lint, tipagem e domínio | Aprovado;180/180 domínio |
| Web typecheck/componentes | Aprovado;118/118 |
| Instalação limpa protegida | PostgreSQL17.11;36/36 migrations |
| SQL S0 | Aprovado, rollback das fixtures |
| SQL/API integral |371/371, zero falhas/cancelamentos/skips |
| C04/T2/C13 e concorrência | Incluídos na integral, não somados novamente |
| SQL lint | Aprovado |
| Advisors |97 achados, nenhum bloqueante |
| Demo Chromium/WebKit |17 aprovados;1 skip preexistente só da captura canônica WebKit |
| Build autenticado e bundle | Aprovados;chave administrativa ausente |
| Auth Chromium/WebKit |152/152, zero falhas/skips |

Não foi introduzido skip: a captura canônica demo roda apenas no Chromium,
conforme configuração já incorporada; jornadas funcionais rodaram nos dois.
Auth inclui a nova jornada C13/C11 parcial/perda de resposta/replay, nos dois
navegadores, com histórico preservado e atualização automática de Q03/Q04.
Escala executada:500 séries, primeira página Q03 de90dias309ms e12meses1002ms;
medição local pequena, sem alegar escala universal ou remover risco P3.

IM2-01/P2 de contraste corrigido em1d5215f; IM2-02/P3 de fixture em f83a6d1.
Nenhum novo defeito financeiro/backend reproduzido. Todas as36 migrations,
writers S0–S3, T1, ACL/RLS, dependências e workflows permanecem idênticos à main.
Originais M14238c5d/M2b89ba0c preservadas. Os15 picks -x e conflitos documentais
estão mapeados no plano. Capturas históricas restauradas; volume preservado.

Gates locais: transporte **APROVADO**; contratos/segurança **APROVADO COM
RESSALVAS**; regressão local **APROVADO**. Publicação de um Draft autorizada,
condicionada à higiene final; CI/revisão remotos só recebem conclusão após
evidência do SHA publicado. Merge não executado nem automaticamente autorizado.
Limites: replay apenas em memória, teto1000 explícito, sem avulsas/notificações
persistentes, homologação física pendente,87 aceites integrais NE,20 decisões
abertas e limites AT-01/AT-06 preservados. Nenhuma M3/M4 iniciada.


M1 incorporada, base **3cd5a4f9686fab524399b63a52c02abf82cbbebb** confirmada
por fetch/ancestralidade e PR18 merged, incluindo4238c5d e a migration C13
20261102091247. São36 migrations herdadas, sem reaplicação ou alteração SQL.
Nova branch **feat/s4a-m2-interface-recorrencias-integrada**, diretamente da
origin/main. Originais M14238c5d e M2b89ba0c/15 commits permanecem preservadas.

### Mapeamento dos15 commits transportados (-x)

| Ordem | Original M2 | Commit integrado |
| --- | --- | --- |
|1 |`03ffc325df358ecd9fbfcee74d9375c215d0a51e` |`538ebc40146f754556dc9b83ba226e46f604c944` |
|2 |`1e6305cb787d1fabacf9133724b7f2f4f184a6ea` |`fcb5e5ffdab8263ed46d7d49750dbc07a73c1c7d` |
|3 |`5881d63ce0cd8a0e57aa2f22c74ed747c465fb0e` |`d039ec847e284465dbad7296a54493b4b0007ffb` |
|4 |`2ae79704b3d30ddb88b4dd7607ee8b1ce29094fe` |`91570b8ab1d9069384c0e7b21f65380522fece92` |
|5 |`32517e0db3c18a893090b006470f9c0c0bcf0e31` |`82834c2614f25e79b3d95f41c9e7d4bbbda49e57` |
|6 |`5a9c3fce5ca42d2b8a6443d209049c39d13840ee` |`403ca823de799fd50912dfea40a58671fa9615e2` |
|7 |`dacd4545676a6e1b18c5b19a4c8169bdd351a923` |`0070cb5f50268110bdd8df39a59603f56887e7e2` |
|8 |`c2574cadfb29716bd0c7cd251fd1b34e4f1eb5e3` |`6f86d826072e550d5fe0d75c4eb4551a5173c89e` |
|9 |`4348b6f43165ada0f8f84d72cd00afe44e638c6b` |`58d6ee38c638d2fb4dc3068a8fea66d2153245a1` |
|10 |`4a6199f4f43abfc7562127cdbda58f720133abca` |`136bcfe2d761bc186ec97be7e3c6f824d3e38435` |
|11 |`1dce8853f8b1b1e0e98b9813b457b7a051f5ac81` |`60f2f38e32372bf2cd977c0ba9c7db9b40096cf6` |
|12 |`ce929f1298441c4ace8a71eb64ebb50df167ab55` |`123c4f9605dc69f4d96e31ca92573a6a8f75d46e` |
|13 |`1fbd660ade6352a21857b94fe2ed29f817834c9d` |`0cd6618ba0e2c6295bc8c26c1aa0a1fa2e90f2d7` |
|14 |`dc22c6dfb004ae032edd5b04adb984783f345cae` |`ab77fa6d0b60d0d9e4fdaec02670c458775f9b62` |
|15 |`b89ba0cef711713684c83f564ea836956146866d` |`639f9576ccf5bc393be882af4d7b126c5dddb6ac` |

Os footers de todos os15 foram conferidos contra a lista original e na mesma
ordem. Não foram selecionados97c99ca/c69b744,1d581c6/4238c5d ou merge M1:
eles já são ancestrais da main. Não houve rebase, reset destrutivo ou merge local.

### Conciliação e diferenças intencionais

- Pick c2574ca: conflitos em AGENTS.md, ESTADO_ATUAL.md e índice. Preservados
  os registros recentes M1/publicação/C13 e inseridos os registros históricos M2,
  sem copiar o documento antigo inteiro por cima da main. Cabeçalho C04 mantido
  uma única vez. Índice mantém entradas de C13 e M2.
- Pick b89ba0c: conflito de inserção no índice; preservadas ambas as entradas.
- Demais picks aplicados sem conflito; nenhum conflito funcional/SQL. Relatórios
  M1/C13 e36 migrations idênticos à base, inclusive correção por conjuntos LF-02.
- Comparação funcional com b89ba0c era zero após os15 picks. Desvios novos em
  **1d5215f43ac9146821dc182948b4e91988fbe7f8**: regressão E2E C13/C11 parcial/
  replay e uma linha CSS de contraste comprovadamente necessário. Detalhes e
  antes/depois na auditoria/relatório M2. Nenhuma regra financeira no frontend.
- Diferenças diretas de árvore em relação à M2 original incluem a correção M1
  C13 (SQL/teste/relatório) herdada da main. Isso não é SQL novo no diff do PR M2.

### Revalidação e publicação atuais

Destino protegido verificado em127.0.0.1:15422, projeto/container/label esperados;
antes do reset, zero sessões ativas concorrentes e usuários não fictícios. Reset
local autorizado instalou todas as36 migrations em PG17.11. Código1d5215f está
em regressão integral; resultados antigos abaixo permanecem históricos.

Publicar somente esta branch integrada, em um único Draft, depois de árvore
limpa, diff exclusivo, testes, bundle/segredos/UTF-8/LF e capturas preservadas.
CI e Codex do novo SHA serão conferidos separadamente dos resultados da M1.
Não fazer merge, auto-merge, deploy ou banco remoto; não iniciar M3/M4.

Limites: memória não persiste pedido após reload/logout, metadata1000 pode
bloquear C10/C12 com erro explícito; Central sem CRUD de avulsas, lembretes
internos sem notificações persistentes/externas, leitor real/aparelhos físicos
pendentes.87 aceites integrais NE e20 decisões abertas preservados.

As seções seguintes registram a preparação anterior ao merge e suas condições
à época; não descrever esta execução como se M2 tivesse nascido da main nova.

 S4A-M1/M2 — plano consolidado de integração

## Checkpoint de preparação — 02/11/2026

Preparação local, sem transporte, merge, rebase, push ou novo PR. Não inicia
M3/M4 nem autoriza gastos, deploy, alterações de billing ou banco remoto.
Branch de trabalho: `feat/s4a-m2-interface-recorrencias`, recebida limpa em
**dc22c6dfb004ae032edd5b04adb984783f345cae**. Código validado anteriormente:
**1fbd660ade6352a21857b94fe2ed29f817834c9d**. dc22c6d altera apenas cinco Markdown;
as verificações desta rodada não encontraram alteração posterior de produto.

Este plano complementa a [auditoria M2](S4A_M2_AUDITORIA_FINAL.md) e o
[relatório de interface](S4A_M2_RELATORIO_INTERFACE.md), preservando datas,
SHAs e limites das provas anteriores. Nenhuma regra funcional nova foi aprovada.

## M1 e CI: impedimento externo ainda sem liberação comprovada

[PR18](https://github.com/viniciusfs-seno/financeiro/pull/18) consultado nesta
rodada: aberto, **Draft**, não incorporado, auto-merge ausente. Head remoto:
**c69b74427b4935741697f414ab940475ccaf8602**; main remota:
**4b6658263e8c97a15622bd3b7fa9f83380283bf1**. A referência local M1 tem o mesmo SHA
e permanece preservada. Consultas remotas foram exclusivamente de leitura.

Às **06:38:57Z de02/11**, a API retornou seis runs para a branch M1, sem run
posterior a31/10. Não existe nova execução bem-sucedida do HEAD c69b744.

| SHA | Evento | Run | Resultado observado |
| --- | --- | --- | --- |
| c69b744 | pull_request | [41242608484](https://github.com/viniciusfs-seno/financeiro/actions/runs/41242608484) | failure, attempt1,31/10 às21:13:52Z–21:13:57Z |
| c69b744 | push |41242605899 | failure |
|97c99ca | pull_request / push |41242393427 /41242389071 | failure |
| a1227ee | pull_request / push |41241054770 /41241025909 | success histórico em outro SHA; não aprova o HEAD atual |

| Job da run41242608484 | ID | Estado | Runner / etapas |
| --- | --- | --- | --- |
| core |124659417327 | completed/failure | runner_id0, nome vazio,0 etapas |
| database |124659417063 | completed/failure | runner_id0, nome vazio,0 etapas |
| web |124659417284 | completed/failure | runner_id0, nome vazio,0 etapas |
| first-use |124659417442 | completed/failure | runner_id0, nome vazio,0 etapas |

As quatro annotations de falha indicam pagamentos recentes que falharam **ou**
necessidade de aumentar limite de gastos, orientando consultar Billing & plans.
O notice Ubuntu26 é separado e não constitui evidência da causa da recusa.
Não houve runner executando checkout/testes nessa run; não há falha de produto
demonstrada por ela. Não foi possível determinar qual alternativa administrativa
se aplica, nem comprovar o estado atual de regularização da conta. A annotation
histórica persiste na run; isso não comprova, por si só, o estado financeiro atual.

**Nenhum rerun foi executado.** A instrução vigente exige comprovação da
regularização **e nova autorização do usuário** antes de executar novamente.
Não cadastrar pagamento, aumentar orçamento, alterar workflow/dependências ou
código para contornar a restrição. Depois da liberação/autorização, conferir
os quatro jobs no SHA vigente; queued/in_progress/skipped não são success.
Uma aprovação antiga em a1227ee não substitui esse gate.

## Relação verificável entre branches

Base comum real de M1/M2: **a1227ee295b281a7ab2d6c1b1607e4ef8279be7e**.
M2 não descende de c69b744: a diferença é documental, não falta de código M1.

### Dois commits M1 posteriores à base M2

| Commit | Conteúdo |
| --- | --- |
|97c99cad6e03eb030d8d723191b0f8e9e42a87de | Registro de publicação, revisão e CI remoto M1 |
| c69b74427b4935741697f414ab940475ccaf8602 | Registro do bloqueio externo de cobrança/limite |

Juntos modificam apenas `AGENTS.md`, `docs/ESTADO_ATUAL.md` e
`docs/S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md`. Inspecionados os acréscimos de
publicação, CI, autorizações e prioridades operacionais. Não alteram produto,
migrations, testes, harness, workflows ou dependências.

### Os14 commits exclusivos M2 recebidos, em ordem

| Ordem | Commit completo | Responsabilidade |
| --- | --- | --- |
|1 |03ffc325df358ecd9fbfcee74d9375c215d0a51e | Contratos e recuperação em memória |
|2 |1e6305cb787d1fabacf9133724b7f2f4f184a6ea | Interface e Central |
|3 |5881d63ce0cd8a0e57aa2f22c74ed747c465fb0e | Prévia explícita |
|4 |2ae79704b3d30ddb88b4dd7607ee8b1ce29094fe | Evidências múltiplas |
|5 |32517e0db3c18a893090b006470f9c0c0bcf0e31 | Teclado mobile |
|6 |5a9c3fce5ca42d2b8a6443d209049c39d13840ee | Preenchimento de grade civil |
|7 |dacd4545676a6e1b18c5b19a4c8169bdd351a923 | Falha de prévia distinta de escrita incerta |
|8 | c2574cadfb29716bd0c7cd251fd1b34e4f1eb5e3 | Fechamento local inicial |
|9 |4348b6f43165ada0f8f84d72cd00afe44e638c6b | Evidências, contagem e provas de auditoria |
|10 |4a6199f4f43abfc7562127cdbda58f720133abca | Respostas obsoletas de recibos |
|11 |1dce8853f8b1b1e0e98b9813b457b7a051f5ac81 | Preservação de incerteza anterior |
|12 | ce929f1298441c4ace8a71eb64ebb50df167ab55 | Sincronização da fixture de histórico |
|13 |1fbd660ade6352a21857b94fe2ed29f817834c9d | Retorno de foco e prova de toque |
|14 | dc22c6dfb004ae032edd5b04adb984783f345cae | Auditoria e fechamento documental |

O commit que introduz **este plano** será adicional aos14: fechamento somente
documental desta rodada, compondo15 commits exclusivos. Seu SHA consta na entrega
e pode ser recuperado sem ambiguidade por:

```text
git log --diff-filter=A --format="%H %s" -- docs/S4A_M1_M2_PLANO_INTEGRACAO.md
git log --reverse --format="%H %s" a1227ee..feat/s4a-m2-interface-recorrencias
```

Antes de qualquer transporte futuro, conferir novamente o intervalo completo;
se houver commits posteriores, revisar seu conteúdo em vez de selecionar por
contagem fixa. Não transportar os dois commits M1 novamente.

### Arquivos e conciliação

O delta recebido a1227ee→dc22c6d contém **33 arquivos**. Inventário completo:

```text
git diff --name-status a1227ee dc22c6d
git diff a1227ee c69b744 -- AGENTS.md docs/ESTADO_ATUAL.md docs/S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md
```

| Área | Arquivos / ação futura |
| --- | --- |
| Conflito documental efetivo | `AGENTS.md` e `docs/ESTADO_ATUAL.md`: preservar registros M1 de publicação/billing e acrescentar checkpoints M2 datados; prioridade atual não deve ser substituída por autorização histórica |
| Relatório M1 | `docs/S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md`: manter integralmente a versão da main pós-M1; nenhum commit M2 recebido o modifica |
| Índice / documentação M2 | `docs/INDICE_DOCUMENTACAO.md`, relatórios M2, auditoria e este plano: conciliar links/novas entradas se a main avançar, preservando evidências e seus SHAs |
| Navegação / sessão | `apps/web/src/auth/ConnectedApp.tsx`, `PersonalSpace.tsx`: integração React/Router existente, sem arquitetura paralela |
| UI e estilos | `apps/web/src/features/recurrences/` e `apps/web/src/styles.css`: módulos, formulários, contratos, clientes, host, histórico, Central, faturas e ações rápidas |
| Testes | Componentes na feature, `apps/web/e2e-auth/recurrences.spec.ts`, `supabase/tests/recurrence-interface-read.test.mjs` (quatro leituras HTTP) |
| SQL/harness/dependências | Zero delta M2 de `supabase/migrations`, scripts, workflows, package/lockfile ou domínio;35 migrations idênticas às referências M1 |
| Temporários / capturas | Nenhum `.supabase/` rastreado;64 capturas históricas sem delta; não copiar diagnósticos ignorados |

**Não aplicar patch integral c69b744→M2 nem copiar a árvore inteira M2 sobre a
main:** isso retiraria acréscimos documentais M1 ausentes nesta ancestralidade.
Comparação de árvores é instrumento de revisão, não autorização de sobrescrita.

## Revisão funcional dirigida e limites

Os cinco arquivos de teste correspondentes foram reexecutados nesta rodada:
**24/24 testes em5 arquivos,6,33s, sem falhas/skips**, Node24.22.1. Código é o
mesmo de1fbd660; nenhuma correção adicional foi necessária.

Comando executado com o Node canônico24.22.1 no PATH:

```text
npm --workspace apps/web run test -- src/features/recurrences/OperationHost.test.tsx src/features/recurrences/EvidencePicker.test.tsx src/features/recurrences/History.test.tsx src/features/recurrences/origins.test.ts src/features/recurrences/client.test.ts
```

| Proteção preservada | Símbolo / evidência | Limite da comprovação |
| --- | --- | --- |
| Erro posterior não descarta pedido incerto | `OperationHost.confirm`, `unresolved`, `provesNoOriginalReceipt`; UUID/payload preservados até recibo ou prova contratual suficiente | Teste dirigido de componente; prova HTTP/COMMIT anterior continua datada na auditoria |
| Falha de evidências limpa intenção invisível | `EvidencePicker` catch limpa seleção e callback `change([])` | Não substitui validação de capacidade no servidor |
| Foco retorna ao acionador | `Draft.returnFocus`, chamadores em Recurrences e QuickActions | Componente passou hoje; WebKit/touch150 anteriores não foram reexecutados nesta rodada |
| Recibo antigo não sobrescreve o selecionado | `History.readSequence`, fechamento invalida respostas pendentes | Leitura UI, sem mutação do recibo financeiro |
| Contagem inválida não comprova ausência | `originReader`: ausência exige count=linhas; NaN/negativo/truncamento recusados | Fixture cliente, não benchmark ou catálogo real com1001 origens |

Limitações não convertidas em funcionalidades concluídas:

- Reload/logout/expiração perdem UUID/payload pendentes em memória. Q05/Q06
  ajudam a consultar histórico; não reconstroem replay integral nem cancelam uma
  gravação já enviada. Não persistir dados financeiros em storage/URL como atalho.
- Limite1000 de metadata pode impedir seleções C10/C12, inclusive candidatos
  novos cuja ausência não seja comprovável. O erro é explícito, não lista vazia;
  não afeta genericamente Q03/Q04/Central. Não remover limite ou mudar backend
  sem desenho/contrato e prova apropriados.
- Leitor de tela real, zoom nativo e aparelhos físicos permanecem sem homologação.
  Axe, viewport e toque emulado não equivalem a essas provas.
- Contas avulsas não possuem CRUD/schema operacional aprovado nem implementado.
  Central reúne fontes existentes, sem recorrência artificial ou dívida duplicada.

## Resultados anteriores preservados, não reexecutados como CI

| Validação local anterior | Resultado registrado |
| --- | --- |
| Domínio/check |180/180 |
| Componentes |118/118 |
| SQL/API |359/359; inclui355 anteriores+4 HTTP M2 |
| Auth |150/150,75 Chromium+75 WebKit |
| Tipagem/build/bundle/SQL S0/lint | Aprovados |
| Advisors |97 achados, nenhum bloqueante |

As execuções completas de02/11 e seus limites de SHA/horário estão na auditoria
M2. Nesta preparação somente os24 testes dirigidos e verificações Git/documentais
foram executados novamente. Não iniciou Docker/stack, não resetou banco, não
executou SQL/API ou E2E integral. Não atribuir resultados locais ao CI remoto.
Verificações documentais/Git desta rodada: diff --check limpo, quatro Markdown
em UTF-8,67 referências locais válidas,35 SQL UTF-8/LF preservados, nenhum
temporário rastreado ou padrão reconhecível de credencial nos textos alterados.
Docker foi somente consultado: nenhum container em execução, volume
`supabase_db_financeiro-s0-test` presente; stack não iniciada nem volume modificado.

## Procedimento futuro, condicionado — não executado

1. Proprietário verificar/regularizar billing sem gasto não autorizado. Somente
   depois de comprovação **e nova autorização**, executar CI M1 no SHA vigente.
   Exigir success de core/database/web/first-use e revisar eventuais falhas reais.
2. Deliberar revisão/merge M1 separadamente; nenhuma aprovação deste plano efetua
   merge ou dispensa os checks. Manter M1/M2 originais preservadas.
3. Após merge autorizado, conferir árvore limpa e ausência de operações locais;
   fazer fetch, verificar merge/ancestralidade e mudanças posteriores da main,
   atualizar main somente por fast-forward e criar uma única branch M2 de entrega.
4. Fixar o SHA original M2 que será transportado e conferir a lista exclusiva
   desde a1227ee:14 commits recebidos+este fechamento documental (15 no encerramento
   atual). Transportar apenas essa sequência revisada por cherry-pick `-x`.
   Não incluir commits M1, rebase, merge indiscriminado ou force-push.
5. Resolver conflitos documentais pontualmente conforme a matriz acima. Preservar
   os checkpoints M1, M2 e os resultados históricos com seus SHAs. Parar a parte
   afetada se um conflito exigir decisão funcional, sem descartar uma das versões.
6. Conferir zero delta de migrations contra a main pós-M1 e nenhuma duplicação
   das nove M1. Inventário esperado atual35; se main avançar, inspecionar as mudanças.
   Exigir zero mudança M2 de writers antigos, contratos, harness e dependências.
7. Comparar código/testes finais com o SHA original M2 fixado: feature, Auth/Router,
   estilos, E2E e teste HTTP devem ser idênticos, salvo correção comprovada com
   revisão própria. Explicar diferenças documentais intencionais; não mascará-las.
8. Em stack local protegida15420–15423, confirmar projeto/container/label/host
   e dados descartáveis antes de qualquer reset. Revalidar sequencialmente check,
   SQL S0, SQL/API integral, lint/advisors, tipagem/componentes, build/bundle e
   Auth Chromium/WebKit. Não aumentar timeout, reduzir asserts ou criar skips.
   Registrar contagens reais e SHA reconstruído, não copiar contagens históricas.
9. Conferir diff exclusivo contra a nova main, commits, UTF-8/LF, links, ausência
   de segredos/temporários e capturas preservadas. Parar somente a stack Financeiro,
   preservando volumes. Emitir novo gate de publicação.
10. Somente com nova autorização, publicar essa branch M2 em **um PR Draft**.
    Não habilitar auto-merge nem implementar funcionalidades novas durante o transporte.

## Gates deste planejamento

| Gate | Parecer | Fundamento |
| --- | --- | --- |
| A — M1 pronta para merge | **BLOQUEADO** | HEAD vigente sem CI executado/aprovado; regularização administrativa não comprovada |
| B — M2 preservada e validada | **APROVADO COM RESSALVAS** | Código/evidências preservados,24 testes dirigidos verdes; limites de memória/metadata/homologação explícitos |
| C — Estratégia de transporte | **APROVADO** | Lista e ancestralidade verificadas, conciliação definida; transporte não executado |
| D — Publicação M2 | **RECOMENDÁVEL APÓS M1** | Condicionada a merge M1 autorizado, reconstrução/revalidação e nova autorização de push/Draft M2 |

O gateD é recomendação futura: não contradiz a proibição de integrar/publicar
agora. Nenhum gate aprova automaticamente os87 critérios integrais, ainda **NE**.
AT-01/AT-06 continuam restritos aos cenários comprovados, sem garantia universal;
IA-M1-02/P3 de escala permanece. As seis propostas e20 decisões abertas da
stakeholder permanecem preservadas, sem implementação adicional.

## Condições recomendadas antes de iniciar M3

- Concluir revisão, CI e integração autorizada M1/M2 e registrar a base resultante.
- Delimitar e aprovar o contrato da macroentrega M3 separadamente, resolvendo as
  decisões da stakeholder pertinentes a projeção, sobra, metas, compra/projetos
  e dupla contagem; não presumir aprovação das20 decisões em bloco.
- Definir dados faltantes, incerteza, margens, reservas/contribuições sugeridas e
  aportes comprovados sem criar dinheiro ou alterar a autoridade S0–S3.
- Definir critérios/testes verificáveis, dependências e riscos de escala;
  homologação pendente deve ser identificada, sem converter prova técnica em aceite.
- Obter autorização expressa de implementação. Este plano, merge M1/M2 ou eventual
  Draft futuro não iniciam M3/M4, avulsas, projeção, metas ou novas notificações.
