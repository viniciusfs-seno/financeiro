# Manutenção coordenada das portas do Supabase local

**Checkpoint vigente —29/10/2026:** manutenção **APTA COM RESSALVAS** para
solicitar autorização de transporte; ver a última seção. WebKit e Chromium
continuam com ocorrências históricas de causa local inconclusiva, não corrigidas.
As contagens119/120 e os gates bloqueados anteriores são históricos de suas
respectivas rodadas; não devem ser substituídos por resultados de repetição.

28/10/2026. Branch `fix/local-supabase-ports`, da main sincronizada
`f60a03eccecd332cf1f1266c95d5d8a2ff790215`. Autorização expressa para manutenção
local, regressões, commits e transporte posterior por cherry-pick para T2.
Sem push/PR/merge/deploy ou alteração financeira. Nenhuma migration S4 faz
parte desta branch de manutenção.

## Motivo, alcance e segurança

A faixa55355–55454 permanece excluída no Windows em IPv4/IPv6. A única
reinicialização do Docker autorizada na rodada anterior não a liberou.
Revalidadas as quatro portas15420–15423 antes da edição: sem exclusões em
ambas famílias e sem listeners. Nenhuma configuração global foi alterada.

| Serviço | Porta anterior | Porta atual |
| --- | --- | --- |
| Shadow |55420 |15420 |
| API |55421 |15421 |
| PostgreSQL |55422 |15422 |
| Studio |55423 |15423 |

Studio permanece excluído pelo script oficial de testes. Seu binding configurado
também foi remapeado para que uma inicialização futura não carregue porta
conhecidamente bloqueada. Não se habilitou Studio nem alteraram outras portas.
Vite5173, preview4173 e redirects Auth correspondentes permanecem iguais.

Preservados: project_id `financeiro-s0-test`, container
`supabase_db_financeiro-s0-test`, label `com.supabase.cli.project`, volume
existente, conexão PostgreSQL127.0.0.1 e binding exato15422 nas interfaces locais
já aceitas, whitelist API127.0.0.1/localhost:15421 e chaves públicas somente no
browser. Nenhuma origem remota, porta/env arbitrários ou fallback para porta
antiga. `DATABASE_URL` não fornece o destino da conexão protegida.

`validateLocalContainer` foi extraída do mesmo `connect` para testar metadados
inválidos sem criar banco arbitrário. O `connect` real continua executando a
validação antes de abrir PostgreSQL. Três testes unitários complementares cobrem
identidade, porta antiga/arbitrária, binding ausente e interface remota; não
simulam prova financeira, RLS ou transação. Teste web recusa explicitamente a
porta antiga e conserva os demais negativos de URL/chave.

## Arquivos e dependências

Alterações executáveis limitadas a config.toml, local-db.mjs, local-auth.mjs,
teste HTTP S0, allowlist/teste Auth local, contador API do E2E first-use e o novo
`supabase/tests/local-target.test.mjs`. Guias locais atualizados. Migrations,
RPCs, ledger, dependências e lockfile não alterados. Relatórios históricos
preservam as portas usadas nas execuções originais.

Workflows CI usam os mesmos scripts, sem portas literais: nenhuma alteração
necessária. local-web/local-user/check-local-bundle e HTTP S1–S3 herdam a
configuração protegida; build antigo deve ser recompilado. Nenhum `.env` ou
arquivo de credenciais criado, nenhum segredo incluído em relatório ou commit.

## Alvo comprovado e execução

Docker Desktop Engine29.9.2; Node canônico24.22.1; CLI fixa2.121.0;
PostgreSQL17.11. Antes: árvore limpa e nenhum container. Volume com label do
projeto preservado. A stack iniciou com API publicada15421 e DB15422.
`connect` validou identidade e binding reais antes da inspeção e do reset.
Havia128 usuários sem e-mail externo a example.invalid,128 espaços e4422
entradas de fixtures do histórico de testes, nenhuma outra sessão SQL ativa.
Alvo local descartável confirmado; executado reset protegido autorizado.

| Validação | Resultado da primeira rodada, preservado como histórico |
| --- | --- |
| Instalação/reset protegido S0–S3 | Aprovado;24 migrations anteriores, nenhuma S4 |
| SQL original S0 | Aprovado, termina em ROLLBACK |
| SQL/API completo |170/170, zero falhas/skips;167 anteriores +3 novos de metadata;173s |
| SQL lint | Aprovado |
| Advisors oficiais |43 achados, nenhum bloqueante segundo as exceções estritas já revisadas; nenhuma exceção nova |
| `npm run check` | Aprovado;180/180 domínio, lint e tipagem |
| Web typecheck / componentes | Aprovados;61/61 componentes |
| Build autenticado / verificação do bundle | Aprovados; configuração pública nova, chave administrativa ausente |
| E2E Auth integral Chromium/WebKit |119/120 em10,9min;1 timeout WebKit, zero skips; execução não aprovada |
| Diagnóstico isolado do caso WebKit |1/1, teste6,4s / execução8,7s; sem mudanças; não substitui a execução integral nem resolve a causa |

Os testes SQL/API incluem concorrência real, RLS A/B/anônimo, COMMIT, replay,
correções/cartões/claims, lotes HTTP500, desfazer500 e histórico progressivo.
Não se alteraram timeouts/asserts para obter aprovação.64 capturas históricas
foram preservadas a partir dos bytes do commit-base limpo e restauradas após os
testes; nenhuma imagem regenerada integra o commit de manutenção.

## Falha observada e limite do diagnóstico

Na execução integral, o teste WebKit
`apps/web/e2e-auth/s1.spec.ts:118` — “compensação e substituto, correção sucessiva
e saldos históricos auditáveis” — excedeu90000ms na chamada `confirm` da linha123.
O ponto de espera foi `s1.spec.ts:44`, clique em “Conferir registros”, depois de
“Registro confirmado.”. O log do locator registrou o botão desabilitado; o
snapshot final inspecionado mostrava o botão disponível. Não foi determinada
a transição exata que deixou de completar durante a espera. Chromium passou60/60;
WebKit59/60. A interface/fluxo de correção não foram alterados pela manutenção.

Inspeção somente leitura de `OperationDialog.tsx`: botão depende de
`busy || !dismiss`; dismiss vem de timer500ms após recibo, busy só é removido
após a tentativa de atualização de leitura. Portanto o locator não identifica,
sozinho, qual condição/espera foi responsável. Não alterar o componente ou o
teste financeiro para transformar essa hipótese em correção de portas.

Na amostragem durante a espera não havia consulta SQL ativa: seis sessões idle
ClientRead, uma idle Extension e um processo de extensão sem state. CPU instantânea
do DB0,08%, PostgREST0,07%, Auth0,01%, Kong8,86%; memória DB186,8MiB em15,56GiB.
Essas amostras não são diagnóstico contínuo nem provam ausência de evento anterior.
Nenhum57014 foi observado no log E2E; isso não prova causa de browser, rede ou SQL.
Não se habilitaram traces/headers/logs de payloads para investigar.

O [relatório histórico S3](RELATORIO_S3.md#webkit-e-perfis-finais-o-que-não-foi-declarado-resolvido)
também registra espera em “Conferir registros” no WebKit, em outro cenário
(cards.spec.ts:101). Semelhança do sintoma não demonstra mesma causa nem permite
descartar a falha atual como irrelevante.

Após terminar a suíte, uma execução isolada do mesmo caso/projeto foi usada
**somente para diagnóstico**, sem mudar código, asserts ou timeout. Passou em6,4s.
O resultado integral permanece119/120. Causa ainda inconclusiva; não somar o
reteste para anunciar120/120 nem afirmar que o problema antigo de WebKit foi
resolvido. Log integral e log isolado ficam ignorados em `.supabase/ports-auth.log`
e `.supabase/ports-webkit-isolated.log`, fora do commit; não publicar artefatos Auth.

Uma investigação posterior poderá observar de forma redigida a atualização de
leitura e estados busy/dismiss/recibo, sem tokens ou dados financeiros, preservando
os90s e todas as asserções. Mudança de frontend financeiro ou alteração do helper
para mitigar a falha exige avaliar escopo e evidência antes de implementar.
Não há prova de que a mudança de portas causou ou resolveu essa intermitência.

## Gate histórico e encerramento da primeira execução

**Gate manutenção: BLOQUEADA para aceite/transporte**, apesar de remapeamento,
SQL/API e componentes aprovados. Falta validação integral E2E satisfatória ou
resolução fundamentada da falha observada. Nenhum cherry-pick executado.

**Gate T2: INCOMPLETA, não retomada nesta rodada.** A branch
`feat/s4a-t2-integridade` permanece em `7f7603ac689e3981cadbef7c3882beeb7c42b858`,
com as duas migrations e relatório WIP preservados. Não trazer esse relatório
ou migrations para a branch de manutenção. Instalações S4:0; PG06/12/13 novos
não executados. AT-01/AT-06 e os87 aceites integrais continuam pendentes.

`npm run db:stop` passou após a execução isolada. Stack parada, volume preservado,
sem remoção de dados/volumes pelo encerramento; reset anterior foi o reset local
descartável explicitamente autorizado e comprovado. Artefatos de teste não
integram o Git. Sem push/PR/merge/deploy ou alteração de Windows.

Próximo checkpoint: investigar a falha WebKit dentro de escopo técnico aprovado,
manter esta falha registrada e obter validação integral satisfatória antes de
transportar a manutenção e retomar T2. Não repetir suites apenas até obter verde.

## Reversão e fronteiras

Parar somente a stack identificada, preservar volume/project_id e aplicar patch
inverso revisado do commit de manutenção. Não usar reset/clean Git ou purge.
Reverter arquivos não libera portas antigas no Windows; pode restaurar o bloqueio.
Reset do banco nunca é mecanismo de rollback de portas. Sem mudanças em contratos
S0–S3. Aprovação desta manutenção não prova AT-01/AT-06 nem autoriza T3.

## Investigação controlada WebKit — base `c5dc5e6`,28/10/2026

Autorização específica: diagnóstico seguro, correção mínima se demonstrada,
regressões e commits locais. Sem cherry-pick ou início de T2 nesta rodada.
Branch `fix/local-supabase-ports`, árvore inicialmente limpa; T2 preservada em
`7f7603ac689e3981cadbef7c3882beeb7c42b858`. Nenhuma migration S4 na manutenção.

### Fluxo real inspecionado

`OperationDialog.confirm` mantém `pending.current` contra duplicação; valida
recibo por `runOperation/readReceipt`, publica receipt, aguarda `read/after`
e libera busy no finally quando o sinal ainda é válido. Dismiss tem uma segunda
condição: timer500ms após receipt. O botão requer ambas: `!busy && dismiss`.
O recibo visível sozinho não demonstra que a consulta posterior terminou.

Em `CorrectMovement`, after é `MovementDetail.reloadAfter`: lê
get_personal_movement, valida a identidade, atualiza detalhe e solicita reload
do histórico, depois aguarda refreshAccounts/get_personal_account_snapshot.
History é atualizado por usePage em paralelo, mas esse reload não é aguardado
pelo after. RefreshAccounts atualiza snapshot sem trocar o RPC estável nem a
chave do MovementDetail. OperationDialog não tem cleanup dependente de after;
seu controller é cancelado ao desmontar. Nenhuma mudança desses fluxos foi feita.

Consultados também PersonalSpace, ConnectedApp/SessionSpace, usePage, contrato
S1-D e as implementações SQL de correct_personal_movement,
get_personal_movement e get_personal_account_snapshot. A correção preserva
UUID/recibo e original, com inversão/substituto atômicos. Nada no diagnóstico
autoriza reescrever essas regras ou modificar SQL. Leituras de detalhe/saldo
são invoker e a API aplica os limites existentes; não se observou atraso que
justificasse planos SQL ou alterações de locks/timeout.

### Instrumentação temporária, removida antes das validações finais

Foram adicionados temporariamente emissores de etapas ao diálogo, reloadAfter
e SessionSpace, além de hooks no teste S1. Registrados somente fase, tempo relativo,
booleans busy/dismiss/receipt/uncertain/readFailed/pending/aborted, nome de RPC,
sequencial técnico local de requests, duração HTTP e status. MutationObserver
observou presença/disabled do botão; pageerror registrava somente classe sanitizada.
Não foram lidos/logados parâmetros, IDs financeiros, Auth, headers ou corpos.
Nenhum trace, HAR, vídeo ou screenshot de credenciais foi habilitado.

A coleta mediu confirmação, validação do recibo, fetch e conclusão da leitura,
timer, commit de estado, foco por frame e cleanup/abort. O próprio diagnóstico
pode alterar timing: suas execuções não substituem provas sem instrumentação.
Os quatro arquivos temporariamente alterados foram restaurados pelos bytes do
HEAD-base antes de recompilar. O bundle final voltou ao mesmo asset de aplicação
ConnectedApp-CNY-eiEX.js da manutenção original. Nenhum hook diagnóstico deve
integrar código, testes E2E, config ou commit.

### A — três execuções específicas, seis confirmações

Rodaram três repetições limitadas do cenário afetado, WebKit, workers1 e90s,
com os mesmos asserts financeiros.3/3 passaram em25,0s no total. Cada uma
executou primeira correção com substituto e correção sucessiva sem substituto.

| Etapa desde início da confirmação | Primeira correção, três amostras | Correção sucessiva, três amostras |
| --- | --- | --- |
| Receipt validado |97–108ms |37–45ms |
| after concluído / finally |145–177ms |83–110ms |
| Commit de busy=false |191–223ms |130–159ms |
| Timer dismiss executado |672–673ms |607–612ms |
| Commit de dismiss=true |714–735ms |667–673ms |

Nas seis confirmações, nenhum readFailed/uncertain, cancelamento prematuro ou
erro de página foi registrado. Abort ocorreu no cleanup após o fechamento.

| RPC durante confirmação | Duração HTTP nas seis confirmações | Status |
| --- | --- | --- |
| correct_personal_movement |35–106ms |200 |
| get_personal_movement, leitura posterior |7–23ms |200 |
| get_personal_account_snapshot |30–47ms |200 |
| list_personal_movements, atualização concorrente |11–27ms |200 |

Tempo HTTP não é duração isolada de SQL nem prova de performance sob toda carga.
Não ocorreu RPC lenta nas amostras que justificasse investigação invasiva de
backend. Não extrapolar ausência de SQLSTATE observado para o evento histórico.

### B — contexto completo WebKit, com ordem e fixtures originais

Uma rodada completa do projeto WebKit incluiu todos os testes precedentes:
60/60 em6,1min; cenário afetado6,5s. Sem reset entre A e B: histórico fictício
das execuções foi conservado. Não houve outra suíte ou carga de banco em paralelo.

Na primeira correção: receipt103ms, after145ms, busy=false190ms,
dismiss=true736ms. Na sucessiva: receipt36ms, after86ms, busy=false129ms,
dismiss=true675ms. HTTP: correção101/34ms, detalhe8/14ms, snapshot31/33ms,
histórico9/11ms, todos200. Nenhum cleanup antecipado ou erro no cenário afetado.
Os400 esperados de testes negativos de autorização em outros cenários não são
falhas novas. A falta de reprodução em B não elimina hipótese de interferência
do projeto Chromium ou particularidade intermitente do driver.

### Regressões permanentes adicionadas e limites

Dois testes em OperationDialog.test.tsx exercitam condições observáveis:

1. Recibo confirmado e timer já passado não liberam saída com after pendente;
   dois cliques não fazem outro envio; concluir a leitura permite fechar.
2. After já concluído não permite saída aos499ms; aos500ms permite. O UUID e
   o número de envios não mudam.

São testes de UI com promessa controlada/relógio virtual, não evidência de
financeiro/SQL/COMMIT. Os testes existentes com userEvent/double click e E2E
financeiro real continuam preservados. Não se inseriu waitForTimeout ou retry.
Não se alteraram timeout90s, workers, timers do produto, recibos, recuperação,
proteções de foco/acessibilidade ou contratos financeiros.

A primeira redação dos testes novos usou opção exact incompatível com ByRole
da Testing Library; typecheck a recusou. Também houve dois timeouts dos testes
novos por interação userEvent/relógio virtual, corrigidos usando eventos dentro
de act para esse teste de relógio. Não são reprodução da falha WebKit. As
condições/asserções temporais foram mantidas; o arquivo focado passou6/6 e a
suíte final de componentes63/63. Nenhum timeout foi aumentado.

### C — validações integrais com aplicação original

C1 executou o comando Auth completo, sem instrumentação, e terminou119/120
em9,8min. O cenário de correção passou em Chromium4,8s e WebKit6,7s. A falha
foi distinta: Chromium, cards.spec.ts:65 (1440px), page.reload na linha98
retornou net::ERR_NO_BUFFER_SPACE em10,8s. Não foi timeout de SQL nem a espera
WebKit por Conferir registros. A segunda rodada não foi iniciada automaticamente
após essa falha. O resultado119/120 permanece registrado, sem substituição por
reteste isolado.

Inspeção somente leitura posterior:103 conexões Bound,89 TimeWait,99 Established,
64 Listen e1 SynSent;28 TimeWait nos destinos locais15421/15422/4173. Havia cerca
de6GiB de memória física livre. O último evento TCP4231 encontrado foi às
01:15:02UTC, enquanto C1 iniciou01:45:39UTC e terminou01:55:29UTC de29/10.
Portanto o evento anterior não comprova a causa desta falha. Contagens isoladas
também não demonstram esgotamento de portas ou buffers. Nenhuma faixa dinâmica,
reserva, serviço, processo de outro projeto ou configuração Windows foi alterada.

C2 terminou120/120 em11,3min após a inspeção, com aplicação original e hook temporário
requestfailed nos testes. Somente fase, duração relativa, classe navigation/rpc/asset,
nome de RPC e código ERR são coletados. Auth, URL completa, parâmetros, payloads,
headers e credenciais são excluídos. Não há retry automático nem mudança de
workers, timeout ou asserções. ERR_FAILED deliberadamente provocados pelos
cenários de recuperação de rede serão distinguidos de falhas não esperadas.
O cenário afetado passou em Chromium5,5s e WebKit6,9s. Não houve novo
ERR_NO_BUFFER_SPACE. A coleta também contém abortos provocados por route.abort,
offline/logout e troca de páginas; TRANSPORT_ERROR é uma classe redigida e não
prova, sozinha, falha inesperada. Não foram registradas falhas de transporte nas
confirmações do cenário afetado. O hook foi removido após a rodada; os oito
arquivos usados nas duas instrumentações voltaram ao conteúdo do HEAD. As64
capturas históricas foram restauradas. Nenhum artefato Auth será versionado.

Foram feitas duas integrais nesta investigação, não um loop até obter verde.
C1 falhou; C2 passou. Não somar as execuções para anunciar aprovação cumulativa
nem declarar duas integrais verdes. O WebKit passou60/60 em ambas, além de B;
isso não explica retroativamente o timeout original. Não houve patch de produto
entre C1 e C2; o hook sanitizado pode influenciar timing.

Referência de diagnóstico: [Microsoft — TCP/IP port exhaustion](https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/tcp-ip-port-exhaustion-troubleshooting).
A documentação orienta confirmação por evidências; não se atribui a falha apenas
a conexões TIME_WAIT ou a evento ocorrido fora do intervalo.

### Hipóteses e limites da conclusão causal

| Hipótese | Evidência obtida / limite |
| --- | --- |
| Falha real do fluxo de confirmação | Recibo, primeira inversão/substituto, correção sucessiva e saldos foram verificados pelos asserts originais em A/B; nenhuma falha de produto reproduzida. O evento histórico continua sem observação interna |
| Corrida React ou remontagem | A/B não mostraram perda de receipt, reset de dismiss ou cleanup anterior ao fechamento; controller permaneceu válido. Isso não prova ausência de toda corrida possível |
| after ou atualização de contas pendente | As oito confirmações instrumentadas terminaram leitura/finally em83–177ms. Uma Promise de after que nunca resolve manteria busy por contrato, mas essa situação não foi observada no caminho real |
| PostgreSQL/lock/SQL57014 | RPCs rápidas/200 no cenário afetado; não houve evidência para EXPLAIN/alteração SQL. Não atribuir a causa a backend com base na amostra idle do evento anterior |
| Sincronização inadequada do helper | O helper original aguarda recibo e usa locator.click, que já possui auto-wait de enabled/visible/stable. Não se demonstrou que acrescentar toBeEnabled, força ou atraso fixo corrigiria a causa; helper preservado |
| Contexto de suíte/saturação | B executou todos os predecessores WebKit sem reproduzir o problema; execução sequencial, sem concorrência de suites ou reset. Não elimina interferência intermitente ou relação com o projeto Chromium anterior |
| Particularidade WebKit/driver | O sintoma anterior foi no WebKit; três repetições e uma rodada completa do projeto passaram. Nenhum bug específico do engine foi demonstrado; relatos externos semelhantes não são prova deste caso |

Referência primária de sincronização consultada:
[Playwright — auto-wait/actionability](https://playwright.dev/docs/actionability).
O clique aguarda enabled; usar force ou apenas trocar a espera sem reproduzir
o defeito seria uma mitigação não demonstrada. Não há patch causal de frontend,
SQL, framework, timeout ou dependência nesta rodada. Os novos testes reforçam
proteções existentes; não são apresentados como correção da intermitência.

### Validação desta rodada

| Verificação | Resultado efetivamente observado |
| --- | --- |
| `npm run check` | Aprovado; lint, tipagem de domínio e180/180 testes, sem falhas/skips |
| `npm run web:typecheck` | Aprovado |
| `npm run web:test` |63/63, incluindo os dois novos; arquivo OperationDialog6/6 |
| `npm run web:local:build` | Aprovado; bundle público local e ausência de chave administrativa verificados |
| A: cenário específico WebKit |3/3, com seis confirmações instrumentadas |
| B: projeto WebKit completo |60/60, aplicação temporariamente instrumentada |
| C1: Auth Chromium + WebKit |119/120; erro Chromium de transporte na navegação; correção passou em ambos |
| C2: Auth Chromium + WebKit |120/120; aplicação original, hook temporário de metadados de transporte |
| SQL original S0 | Aprovado, ROLLBACK final |
| SQL/API S0–S3 e destino |170/170 em245,0s; zero falhas/skips; inclui HTTP500, histórico, RLS, concorrência e COMMIT |
| `npm run db:lint` | Aprovado |
| `npm run db:advisors` |41 achados nesta execução, nenhum bloqueante segundo o verificador existente; nenhuma exceção nova |

Os resultados históricos da primeira rodada permanecem na tabela inicial.
Nenhum teste foi desabilitado; sem retries, aumento de timeout ou redução de
asserções. Nenhuma terceira integral foi executada apenas para substituir C1.
Não houve reset nesta investigação; o alvo local protegido e o histórico
fictício foram preservados. Nenhum banco remoto acessado.

Os43 achados da primeira rodada continuam registrados como históricos;41 é
a contagem desta execução, não uma correção de41 problemas. Não houve alteração
de SQL, índices, regras do advisor ou exceções para produzir esse resultado.

### Gate histórico da investigação WebKit e próximo checkpoint

**AINDA BLOQUEADA para transporte.** O remapeamento e as proteções de destino
continuam funcionais. O cenário original passou nas três execuções específicas,
na rodada completa WebKit e nos dois projetos de ambas integrais. Entretanto,
não se reproduziu a condição interna do timeout histórico: não é possível dizer
se busy ou dismiss foi responsável naquela execução. A falha conhecida ocorreu
na primeira correção (chamada da linha123), não na correção sucessiva da linha128.
Nenhuma correção causal de frontend foi demonstrada ou aplicada.

C1 acrescentou uma falha de transporte Chromium na navegação de cartões;
a causa de ERR_NO_BUFFER_SPACE também não foi comprovada. C2 verde não elimina
esse registro. Não há evidência de defeito financeiro, efeito parcial ou espera
SQL no cenário de correção nas amostras atuais. Isso é uma limitação de cobertura,
não prova de que o evento histórico foi inofensivo.

Próximo checkpoint recomendado: diagnóstico local específico do erro de
transporte/navegação, com métricas de recursos correlacionadas no instante da
falha e coleta sanitizada das etapas de confirmação caso a espera original
reapareça. Não alterar reservas/portas globais nem aplicar mitigação financeira
sem causa demonstrada. Não executar novas repetições integrais apenas até obter
verde. Nenhum cherry-pick nesta rodada; T2 permanece em7f7603a, sem migrations
S4 instaladas. AT-01/AT-06 e os87 critérios integrais S4-A continuam pendentes.

Encerramento local: `npm run db:stop` aprovado; nenhum container em execução
após o comando, volume Financeiro preservado. Diff da investigação limitado a
OperationDialog.test.tsx e este relatório. Commit dos testes489b3c3; relatório
em commit documental separado. Verificados UTF-8, referências locais, diff sem
whitespace inválido e64 PNGs idênticos aos bytes do HEAD. Hooks removidos; logs
e scripts diagnósticos em `.supabase/` ignorados e fora do conjunto versionado.
Sem alteração de produto, migrations, dependências, contratos, configuração
global de Windows, push, PR, merge ou deploy.

## Checkpoint proporcional — ERR_NO_BUFFER_SPACE,29/10/2026

Base desta rodada: `f21b6a423387fb8e1b0a4efeb2778248b412869a`, árvore limpa.
Inspeção, experimento mínimo sem Auth e documentação, sem alterar flags
permanentes, produto, banco ou Windows. A classificação abaixo substitui a
recomendação operacional dos gates anteriores, preservando seus resultados.
Não representa aprovação do proprietário nem execução do transporte.

### Ambiente real e aplicabilidade da hipótese externa

| Item | Evidência coletada nesta rodada |
| --- | --- |
| Windows | Windows11 Pro25H2, versão10.0.26200, build completo26200.8655; CIM e registro somente leitura |
| Playwright instalado |1.64.1, pacote e lockfile não modificados |
| Navegador efetivamente iniciado | CDP Browser.getVersion: HeadlessChrome/156.0.8078.4, revisão f842f52ef39fd97b449eb27cff414bf05a98ddce; browsers.json: revisão Playwright1248 |
| TcpPortRandomizationWin | Nome presente no executável headless e em chrome.dll; ausente da lista padrão local de disable-features; nenhuma ativação/desativação específica na configuração Auth |
| Docker | Engine29.9.2 responde; contexto desktop-linux; nenhum container listado, Supabase permanece parado; volume supabase_db_financeiro-s0-test preservado |
| Portas locais | Sem listeners15420–15423; fora das exclusões IPv4/IPv6 atuais. A exclusão55355–55454 continua ativa |
| TCP dinâmico IPv4 |49152–65535,16384 portas; nenhuma configuração alterada |
| Amostra anterior ao experimento |95 Bound,40 TIME_WAIT,96 Established,60 Listen; cerca de10GiB de memória física livre |
| Processos de navegador |18 chrome e9 msedge na primeira amostra;0 Playwright. Totais de navegadores variaram26–28 antes dos blocos, pertencentes a outros usos e não encerrados |

O [relato Chromium572515601](https://issuetracker.google.com/issues/572515601)
descreve falhas intermitentes de loopback em Windows11 com randomização de portas.
A abertura direta exigiu login; a busca retornou a descrição pública indexada,
com Chromium153/build26300, diferente do ambiente local. O relato isolado é uma
hipótese, não um diagnóstico do Financeiro.

Há evidência primária adicional no
[issue oficial Playwright43545](https://github.com/microsoft/playwright/issues/43545):
uma primeira investigação não reproduziu a falha; outra reproduziu com a amostra
fornecida. Os ambientes e volumes diferem dos nossos. O
[PR43605](https://github.com/microsoft/playwright/pull/43605/files), incorporado
ao repositório upstream em25/10, acrescenta a desativação à lista padrão. Esse
patch não está na lista do pacote1.64.1 instalado; não foi instalada atualização.
Isso sustenta a plausibilidade técnica externa, sem atribuir a ocorrência local
ao mesmo defeito.

A [definição Chromium de referência](https://chromium.googlesource.com/chromium/src/net/+/2fbb313ef06df2e7c6b63b5f172b96a281aa4a06/base/features.cc)
habilita o recurso por padrão, com mínimo Windows11 22H2. Essa referência não é
a revisão exata do binário; existência local foi conferida separadamente no
binário e a lista efetiva de flags foi inspecionada. Windows25H2 atende ao requisito
de plataforma. Não houve instrumentação Winsock nem comprovação direta de
SO_RANDOMIZE_PORT/erro nativo10055 no Financeiro; não declarar o estado interno
do kernel como medido.

A primeira consulta CDP da linha de comando foi recusada por ausência de
enable-automation. O processo foi fechado no finally. Em seguida, a coleta usou
somente as opções enable/disable-features extraídas em memória dos processos
ms-playwright. Não se gravou a linha de comando completa nem se acrescentou
enable-automation para contornar a recusa.

### O que os registros históricos permitem concluir

| Pergunta | Evidência e limite |
| --- | --- |
| Recurso solicitado | cards.spec.ts:98 faz reload do documento operacional de Cartões, em preview127.0.0.1:4173. Não é chamada explícita de RPC. O log não contém requestfailed/CDP da execução C1 para identificar qual socket/recurso de baixo nível falhou |
| Resposta HTTP | page.reload rejeitou com net::ERR_NO_BUFFER_SPACE e não retornou Response/status. Não houve resposta HTTP utilizável registrada; sem instrumentação nessa rodada, não se prova se o servidor recebeu alguma parte da tentativa |
| Antes/depois | No próprio cenário, leituras API e verificações de compra, pagamento, estorno e correção passaram antes do reload. O caso Chromium seguinte, cards.spec.ts:101, passou9,3s e os testes restantes continuaram. Os mesmos percursos passaram em C2 |
| Navegador indisponível | Não houve falha global da suíte. Playwright cria página/contexto por teste; a continuidade de outros testes não prova que o contexto que falhou conseguiria recuperar a conexão |
| Servidor preview/Supabase | Houve operações locais bem-sucedidas antes/depois. Não há falha correspondente de servidor registrada no log C1; isso não exclui um evento transitório não capturado. Não há health check simultâneo à falha para afirmar resposta ininterrupta |
| Contextos e sockets | O erro ocorreu no reload do mesmo contexto, após testes anteriores. Não foram medidos processos/sockets no instante do erro; nenhuma correlação quantitativa com criação/destruição de contextos foi demonstrada |
| Esgotamento | As amostras posteriores e o evento4231 anterior à rodada não comprovam esgotamento. ERR_NO_BUFFER_SPACE isolado não mede portas livres, memória de kernel ou buffers |

Não inspecionar/republicar corpos, credenciais ou snapshots Auth para preencher
essas lacunas. A instrumentação de C2 não reconstitui a ocorrência C1.

### Experimento limitado sem Auth — A/B

Servidor Node temporário ligado somente a127.0.0.1:4173, sem conflito de listener,
servindo documento sintético e seis recursos estáticos pequenos, com no-store.
Nenhuma aplicação financeira, Auth, cookie, token, RPC ou Supabase foi usado.
Dois blocos por condição, ordem A–B–B–A; cada bloco25 contextos novos, uma
navegação e um reload por contexto. Total100 contextos e200 navegações, não
milhares. Um único navegador por vez; sem retries, paralelismo ou loops abertos.

- A: opções padrão do Playwright instalado.
- B: desativação somente no processo de teste. A opção disable-features original
  foi retirada por correspondência exata usando ignoreDefaultArgs e recolocada
  com a mesma lista mais TcpPortRandomizationWin. A lista efetiva foi conferida
  em cada lançamento, com uma única opção; nenhum default descartado.

Isso evita o problema descrito no issue43545: uma segunda opção disable-features
pode substituir a lista padrão inteira. Nenhuma configuração de teste, browser
do usuário, dependência ou arquivo rastreado recebeu a flag experimental.

| Bloco | Contextos / navegações | Falhas de navegação/requests | HTTP não200 / recursos incompletos | Mediana navegação | Bloco total* |
| --- | --- | --- | --- | --- | --- |
| A1 padrão |25 /50 |0 /0 |0 /0 |31ms |8854ms |
| B1 desativado |25 /50 |0 /0 |0 /0 |29ms |8745ms |
| B2 desativado |25 /50 |0 /0 |0 /0 |29ms |8966ms |
| A2 padrão |25 /50 |0 /0 |0 /0 |30ms |9084ms |

*Total inclui criação/fechamento de contextos, inspeções e fechamento do browser;
não é benchmark de rede. Navegações individuais13–50ms. Cada bloco serviu350
requests e a prova de saúde ao final respondeu200:1404 respostas contando quatro
provas. Servidor:0 clientError e0 erros. Todos os assets foram conferidos, não
somente o evento load.

No início do experimento:98 TIME_WAIT,96 Established,96 Bound. Amostras após
blocos: TIME_WAIT198/294/393/468; ao fechar servidor470, Established98 e Bound99.
Esse crescimento é compatível com o churn limitado e inclui tráfego de outros
processos; não demonstra pressão de buffers. Havia cerca de10GiB livres.
As amostras durante cada bloco mostraram3 processos Playwright, e0 após cada
fechamento e no fim. Outros navegadores permaneceram intactos. Não houve vazamento
persistente de processo de teste observado. Não se mediu capacidade livre do
pool de sockets/kernel; não inferir esse número da contagem TCP.

**Resultado: inconclusivo para causalidade.** A não falhou, B não falhou; não
existe ganho causal demonstrado nem justificativa para versionar a flag. Esta
carga pequena não reproduz toda a suíte nem a amostra extensa do relato externo.
Não ampliar para milhares de navegações apenas para tentar provocar o erro.
Servidor e browsers foram fechados; Supabase não foi iniciado nesta rodada.
Scripts/resultados sanitizados ficaram ignorados em `.supabase/`, fora do commit.

### Revisão final do diff contra main

Main local `f60a03e`; diff completo revisado,15 arquivos, sem mudança de base.

| Grupo | Caminhos e alcance |
| --- | --- |
| Portas e destino local | supabase/config.toml; scripts/local-db.mjs e local-auth.mjs; apps/web/src/auth/local-client.ts. Portas fixas15420–15423, mesma identidade, extração de validateLocalContainer sem aceitar destino externo |
| Testes de destino | supabase/tests/local-target.test.mjs (três negativos/positivos de metadados), http.test.mjs (porta), auth/contracts.test.ts (allowlist e recusa da antiga), e2e-auth/first-use.spec.ts (contador API) |
| Proteção de UI | OperationDialog.test.tsx: dois testes, nenhuma mudança em OperationDialog/CorrectMovement/MovementDetail/operation de produção |
| Documentação | AGENTS.md, ambientes S0/S1-B, ESTADO_ATUAL, índice e este relatório |
| Temporários | Scripts, logs e resultados em .supabase ignorados; nenhum rastreado, nenhum hook diagnóstico em apps |

Não há diff em migrations, escritores/RPCs/triggers/RLS, domínio financeiro,
dependências/lockfiles, CI/deploy, timeouts ou workers. A alteração de allowlist
frontend é exclusivamente do destino local, não da lógica financeira. As64
capturas históricas continuam idênticas aos bytes da main. Nenhuma alteração
global do Windows; volume preservado. T2 permanece exatamente em7f7603a.

### Gates separados e recomendação vigente

| Gate | Classificação e fundamento |
| --- | --- |
| A — Funcionalidade das portas | Validada localmente: publicação/conexão nas portas novas e destino protegido, SQL/API170/170, domínio180/180, componentes63/63, typechecks/build/bundle, lint e advisors aprovados nas rodadas registradas |
| B — WebKit | **Ocorrência histórica não reproduzida, causa inconclusiva.** Nenhum patch causal; estados busy/dismiss/after normais nas amostras. Preservados timeout e resultados históricos |
| C — Chromium | **Hipótese de bug Chromium/Windows**, com evidência upstream aplicável à plataforma/recurso, mas causa local inconclusiva. A/B não reproduziu. Não classificar como defeito local corrigido nem responsabilizar PostgreSQL/frontend/Playwright |
| D — Transporte | **APTA COM RESSALVAS** para solicitar autorização. Manutenção funcional validada, última integral120/120, sem regressão de produto reproduzida ou evidência causal contra o remapeamento. Intermitências históricas continuam abertas como risco operacional |

O gate proporcional substitui o bloqueio por insuficiência causal da rodada
anterior; não apaga119/120, não transforma hipótese externa em diagnóstico,
não aprova tecnicamente S4-A nem prova AT-01/AT-06. Não há requisito de repetir
integrais indefinidamente. Aceitar a manutenção com ressalvas significa aceitar
possível nova falha intermitente em teste local, custo de diagnóstico e ausência
de explicação completa do evento histórico. Se reaparecer, preservar metadados
sanitizados antes de concluir se é transporte ou produto; falha financeira
reproduzida continua bloqueante.

Recomendação: solicitar autorização específica para transportar os commits
locais da manutenção à T2, conferindo conflitos e revalidando o alvo antes dos
testes físicos S4. Não transportar nesta rodada. Não aplicar automaticamente
flag ou atualização de Playwright; eventual mitigação exige revisão própria.
Nenhuma nova integral, teste de produto ou banco foi necessária nesta rodada
documental/diagnóstica; os resultados de170/180/63/120 são os executados e
registrados anteriormente, não uma nova aprovação presumida.

Verificação de encerramento desta rodada: UTF-8 válido, referências locais
existentes, diff --check aprovado; somente este Markdown alterado.64 PNGs
comparados byte a byte com main e preservados; nenhum temporário rastreado ou
hook diagnóstico em apps. Servidor4173 fechado,0 processos ms-playwright e
nenhum container em execução; volume e T2 preservados. Sem cherry-pick,
push/PR/merge/deploy, migrations S4 ou início de T3.
