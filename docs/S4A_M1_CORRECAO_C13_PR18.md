# PR18 — correção P2 do conjunto de provas LF-02/C13

## Escopo e referências — 02/11/2026

[Achado original](https://github.com/viniciusfs-seno/financeiro/pull/18#discussion_r4440263901),
de chatgpt-codex-connector[bot], em c69b744, linha202 da migration de leitura.
Correção exclusiva na branch `feat/s4a-m1-motor-operacional`, sem novo PR,
merge/auto-merge, deploy ou banco remoto. M2 preservada em
**b89ba0cef711713684c83f564ea836956146866d**, com seus15 commits exclusivos.

Base recebida: **c69b74427b4935741697f414ab940475ccaf8602**. Commit de código:
**1d581c609d3fb1e42a73556ed7e46799952fb6b7**. Fechamento posterior documental.
Não há alteração das35 migrations anteriores, domínio T1, writers S0–S3,
contratos funcionais, dependências, workflows, RLS ou ACL.

## Causa e reprodução real

`private.s4a_attendance` iterava somente as evidências ainda correntes. O contador
`proof_count` contava essas sobreviventes e era comparado ao tamanho do mesmo
array. Assim, a prova histórica de uma alocação liberada deixava de participar
da conclusão, embora permanecesse imutável em F11.

Reprodução com RPCs/COMMIT reais, em identidade fictícia proprietária:

1. Criar cartão e duas compras S2 legítimas de2000/3000 centavos.
2. Criar recorrência de cartão e associar as duas compras por C10, D desconhecido.
3. Registrar refunds reais integrais e confirmar C13 com provas das duas alocações.
4. Liberar apenas uma alocação por C11 e consultar Q04.

**Antes:** Q04 retornou `closure_valid=true` e `closed_by_refund`, apesar do
conjunto histórico conter duas alocações e o atual conter uma. C11 não é proibido
nesse fluxo; sua transação confirmou. Corrigir depois o refund da compra liberada
também não invalidava a conclusão. Replay do recibo antigo não corrigia a leitura.

Baseline de10 testes, com fixture final: **7 passaram/3 falharam**, todos os três
com Q04 ainda `closed_by_refund`: liberação parcial, correção posterior do refund
liberado e leitura após replay histórico. Uma execução preparatória anterior
teve erro na fixture de acesso ao campo Q04; foi corrigida antes desse baseline,
sem tratá-la como defeito do SQL.

## Migration aditiva e garantia

`supabase/migrations/20261102091247_s4a_m1_refund_closure_allocation_set.sql`,
criada pelo CLI oficial, redefine **somente** `private.s4a_attendance(uuid,jsonb,date)`.
É a décima migration M1 e a36ª no inventário completo; a migration histórica
`20261029155959_s4a_m1_financial_read_model.sql` permaneceu intacta.

O predicado existente de encerramento recebe uma condição adicional:

- P: IDs distintos de alocação em F11 para o mesmo espaço, ocorrência e
  **closure_event_id registrado**.
- A: IDs de todas as alocações correntes retornadas pelo adaptador existente.
- Exigir ausência de elementos em **P EXCEPT A** e **A EXCEPT P**.

Isso é igualdade de conjuntos, independente da ordem de UUIDs, não igualdade
de quantidades. DISTINCT/EXCEPT consideram uma única alocação mesmo quando ela
possui vários refunds/provas. O escopo do evento impede que provas de decisões
anteriores contaminem uma nova confirmação C13 legítima.

Continuam obrigatórias as verificações individuais de compra efetiva, datas de
corte, magnitude e total dos estornos, conjunto exato de refund IDs e confirmação
explícita da obrigação. Nenhuma prova/evento/recibo é apagado ou atualizado;
`closure_valid` continua derivado, sem criar dinheiro, D ou compensação financeira.

## Evidências novas e oráculo T1

Arquivo: `supabase/tests/recurrence-refund-closure.test.mjs`.

| Casos | Prova executada |
| --- | --- |
| A/F | Duas alocações com duas provas válidas e, separadamente, três refunds/provas para duas alocações; ambos continuam closed_by_refund; confirmação=false recusada |
| B/G/I | C11 parcial confirma; Q03/Q04 passam a closure_valid=false, needs_review e CLOSURE_PROOF_INVALID; E/provas não são confundidos com zero |
| C | C11 total invalida, mantendo provas históricas e evento C13 |
| D | Refund da compra liberada corrigido depois: conclusão não reaparece |
| E | Liberação total seguida de novas alocações legítimas das mesmas origens: mesma cardinalidade, IDs diferentes; conclusão histórica inválida |
| Adicional | Terceira compra/refund e alocações novas não são cobertas pelo evento antigo |
| Novo C13 | Nova confirmação explícita para o conjunto remanescente volta a ser válida; provas/evento antigos preservados |
| MVCC | Duas conexões reais: Q03/Q04 veem o conjunto completo enquanto C11 não confirma e o conjunto reduzido inválido somente após COMMIT |
| Q05/Q06/replay | Evento C13, provas e recibo histórico preservados; replay não reativa validade atual nem altera as13 estruturas |
| H/segurança | A/B/anônimo, acesso privado e DML cliente recusados; owner também não pode excluir provas por fora do manifesto |
| H/COMMIT | Falha diferida injetada localmente no manifesto de C11: recibo provisório não é sucesso; COMMIT recusa e as13 estruturas/ledger voltam ao snapshot anterior |

São **12 testes distintos**, não a soma dos rótulos dessa tabela. Após a instalação
limpa os10 casos iniciais passaram; a bateria ampliada passou12/12,11,9s,
zero falhas/skips. Os mesmos12 foram executados na integral SQL/API.

O oráculo importa `evaluateRecurrenceAttendance` de T1, que usa `closureValid`
sem modificar suas regras. A fixture fornece o livro completo de alocações e
liberações, incluindo históricas, e agrupa todas as provas do evento por alocação;
não reconstrói a prova a partir do subconjunto corrente de Q04. Compara estado,
motivos, revisão e E. O adaptador financeiro é o SQL existente; essa comparação
é independente para a regra de conjuntos, não outra implementação do ledger.

Os snapshots financeiros abrangem diário, linhas, transações e operações de
cartão. C13/C11/consultas não os alteram; a correção financeira do casoD é feita
somente pela RPC S2 existente. Snapshots são digests de fixture de teste, não
nova autoridade financeira ou artefato contendo corpos financeiros.

## Instalação, segurança e revisão correlata

Docker Engine29.9.2 disponível, stack iniciada exclusivamente por `npm run db:start`.
Harness validou projeto/container/label financeiro-s0-test,127.0.0.1:15422,
API15421 e configuração15420–15423. Antes do reset local autorizado: zero sessões
concorrentes ativas e zero usuários não fictícios identificados; volume preservado.
`npm run db:reset` passou. **36 migrations**, PostgreSQL **17.11**, última20261102091247.
Nenhuma ação em Supabase hospedado, rede global ou volume foi realizada.

Catálogo real após CREATE OR REPLACE: owner postgres, rolsuper=false,
rolbypassrls=true (característica já existente), SECURITY DEFINER, STABLE,
search_path vazio. EXECUTE de PUBLIC/anon/authenticated/service_role **false**.
RLS/ACL não foram ampliadas; wrappers continuam autorizando antes da leitura
privilegiada. Não se usou o nome postgres como prova de bypass: flags consultadas.

| Caminho revisado | Resultado |
| --- | --- |
| Q03 / vencidos externos / Q04 | Todos usam o mesmo s4a_attendance para materializadas; correção central, sem cálculo paralelo |
| C11 / C12 / C13 | Semântica existente consulta atendimento; C11 pode liberar, C12 e decisões posteriores respeitam validade derivada; C13 mantém construção explícita de provas |
| Q05 / recibos / replay | Trilha e decisão histórica imutáveis; não representam validade financeira corrente |
| Manifestos / guardas | Conjunto/imagens continuam protegidos; guarda operacional chama atendimento e exige closure_valid em C13; rollback real comprovado |
| Correções S2 | Adaptador continua reavaliando efetividade/refunds; prova liberada não é descartada da igualdade histórica |

Nenhum segundo defeito correlato foi reproduzido. Não houve refatoração,
writer legado alterado, índice especulativo ou mudança do timeout8s.
O custo adicional da comparação não comprova escala ilimitada; IA-M1-02/P3 e
limites de generalização AT-01/AT-06 continuam abertos. Os87 aceites integrais NE,
feedback/20 decisões e15 commits M2 permanecem preservados.

## Regressão local e publicação

| Validação desta rodada | Resultado observado |
| --- | --- |
| Check / domínio |180/180, zero falhas/skips |
| Tipagem web / componentes | Aprovados;63/63 |
| SQL S0 / SQL/API integral | Aprovados;**367/367** (355 anteriores+12 novos),330111ms, zero falhas/skips |
| T2/C04/concorrência | Recortes da integral:63 T2,22 C04 e38 provas operacionais anteriores; nova leitura MVCC descrita separadamente, não somada à contagem de testes |
| SQL lint | Aprovado |
| Advisors |97 achados, nenhum bloqueante |
| Build autenticado / bundle | Aprovados, sem chave administrativa no bundle |
| Auth Chromium/WebKit |**120/120**,60 por navegador,9,9min, zero falhas/skips |

As suítes foram executadas sequencialmente pelo harness, sobre os blobs do commit
de código1d581c6. Não houve código de produto alterado depois desse commit.
Nenhum teste de domínio/componente foi modificado para obter verde.
As provas locais estão concluídas; nenhuma execução CI posterior ao push é
presumida por esses resultados. Código/testes permanecem os do1d581c6; o commit
seguinte contém somente documentação. A descrição do PR recebe o SHA efetivamente
publicado e os links/resultados remotos observados, sem gerar um ciclo de novos
commits documentais para reatribuir validação a outro SHA.

A run anterior [41242608484](https://github.com/viniciusfs-seno/financeiro/actions/runs/41242608484),
agora attempt2, foi consultada: success em **c69b744**, quatro jobs success com
etapas/runner, atualizada02/11 às07:32:23Z. Isso não valida a nova correção. Não
houve alteração de billing, orçamento ou workflow. Publicação da correção no
mesmo PR e nova revisão Codex ficam registradas na descrição/discussão do PR18;
não transformar pedido de revisão ou CI pendente em aprovação de merge.

Encerramento local: stack parada pelo harness, volume preservado e64 capturas
históricas intactas;48 regravações desta rodada restauradas aos bytes de c69b744.
Verificados diff --check,82 referências locais, UTF-8/LF e ausência de temporários
rastreados. Comparação textual confirma que a única diferença funcional da
redefinição é o novo predicado de conjuntos. Não há alteração das35 migrations
anteriores, frontend, domínio, scripts, dependências, workflows ou dados da stakeholder.

M2 não é transportada nesta rodada. Após merge M1 futuro autorizado, sua nova
base deve conter também esta migration36; transportar só os15 commits exclusivos
M2 e conciliar documentos, sem reaplicar ou remover SQL M1. Não inicia M3/M4.
