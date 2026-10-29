# S4A-T2 — infraestrutura e integridade PostgreSQL local

**Checkpoint atual:** reconstrução pós-PR16 ao final; nova base35ce91e e branch
`feat/s4a-t2-integridade-pr`. Os resultados anteriores mantêm suas bases originais.

**Execução vigente de29/10/2026:** transporte autorizado, migrations instaladas
e testes reais descritos no complemento final. Os bloqueios e contagens abaixo
são históricos dos checkpoints anteriores; não os interpretar como estado atual.
Os87 critérios integrais continuam NE. Nenhum comando de negócio S4 foi criado.

Checkpoint histórico de28/10/2026: **T2 NÃO CONCLUÍDA. Migrations escritas, NÃO INSTALADAS nem
validadas em PostgreSQL. Não publicar nem iniciar T3 com este checkpoint.**

## Base e autorização

Branch `feat/s4a-t2-integridade`, criada da `main` após `git fetch origin` e
fast-forward para `f60a03eccecd332cf1f1266c95d5d8a2ff790215`, merge do PR #15.
`origin/main` estava exatamente nesse SHA; árvore inicial limpa. T1 preservada.
Autorização específica: infraestrutura aditiva local, segurança, guardas, testes
e commits locais; nenhum comando C01–C14, consulta Q01–Q06, frontend ou escritor
S0–S3 autorizado nesta fatia. As restrições antigas T1 são históricas neste alcance.

Referências: [modelo F01–F13](S4_A_MODELO_FISICO_PROPOSTO.md),
[protocolos IN/L/OP/PG](S4_A_PROTOCOLOS_INTEGRIDADE.md),
[contrato funcional](S4_A_CONTRATO_RECORRENCIAS.md) e
[critérios integrais](S4_A_CRITERIOS_ACEITE.md). Os87 critérios continuam NE.

## Bloqueio efetivamente observado

O harness [local-db.mjs](../scripts/local-db.mjs) exige container
`supabase_db_financeiro-s0-test`, label de projeto `financeiro-s0-test` e porta
5432 publicada em55422. A primeira execução de `npm run db:start`, com Node
24.22.1 e CLI fixada2.121.0, falhou ao iniciar o banco a partir do volume local.
Nova execução diagnóstica da CLI mostrou `ContainerStartError`: Docker não
conseguiu publicar `0.0.0.0:55422`, com erro Windows de socket proibido.

`netsh interface ipv4 show excludedportrange protocol=tcp` confirmou reserva
**55355–55454**, abrangendo55422. Não é SQLSTATE57014 nem falha demonstrada de
migration: nenhuma migration S4 chegou a ser aplicada. Não houve reset.
Não foram alterados Windows, portas, config do projeto ou proteções do harness.
O volume local anterior foi preservado; não se removeu backup ou volume.
As tentativas de início foram limpas pela CLI. `docker ps -a` ao encerrar não
mostrou containers: a stack está parada.

Diagnósticos locais ignorados: `.supabase/s4a-t2-start.log` e
`.supabase/s4a-t2-db-tests.log`. Não integrar ao Git. Não contêm extratos reais;
não foram habilitados logs de payload financeiro. Não houve acesso remoto.

## Código preparado — sem comprovação de instalação

Arquivos gerados inicialmente por `supabase migration new`, depois preenchidos:

- [20261028215315_s4a_recurrence_infrastructure.sql](../supabase/migrations/20261028215315_s4a_recurrence_infrastructure.sql).
- [20261028215426_s4a_recurrence_guards.sql](../supabase/migrations/20261028215426_s4a_recurrence_guards.sql).

São definições de13 tabelas: doze `public.recurrence_*` e
`private.recurrence_operation_manifests`. **Quantidade instalada nesta rodada:0.**
F01 cabeça por espaço; F02 série; F03 condições imutáveis; F04 segmento; F05
faixas de versão; F06 ocorrência protegida; F07 eventos; F08 origem canônica;
F09 alocação; F10 liberação; F11 provas de refund; F12 recibo; F13 manifesto.
Não se acrescentam saldo, E persistido, bit pago, FITID ou escrita no diário.

As definições incluem PK/FKs compostas por espaço, ponteiros cíclicos diferidos,
unicidades imediatas por origem bancária/compra, identidade K, limites monetários
individuais bigint e datas1900–9999, eventos de catálogo e trilhas imutáveis.
Índices novos cobrem calendário, intenção/data, série/tempo, versões, origens,
liberações e refunds. Ainda faltam execução e avaliação de catálogo/advisors;
não se afirma que todos os índices necessários estejam suficientes.

### Guardas preparadas

- `private.recurrence_key`: resolve PK de tabela em whitelist fechada.
- `private.recurrence_image`: lookup pela PK tipada, opcionalmente `FOR UPDATE`,
  sem scan JSON por todas as linhas; identificadores vêm do catálogo/whitelist.
- `private.guard_recurrence_manifest`: vincula xid8 atual, autor proprietário,
  Read Committed e plano fechado; toma apenas mutex S4, bloqueia imagens anteriores,
  recusa duplicidade e compara imagens completas normalizadas pelos tipos SQL.
- `private.guard_recurrence_row`: exige plano privado atual e comparação exata
  OLD/NEW; rejeita escrita extra, mutação de trilha, identidade e revisão indevidas.
- `private.require_recurrence_integrity`: constraint trigger diferível em F13;
  confronta estado final de todas as imagens, recibo e evento, autoria, revisões,
  partição das faixas, direção, ocupações/alocações/liberações, capacidade
  monetária estrutural e relação compra/refund. Não se limita a existir manifesto.

Formato interno implementado do plano: array de objetos com exatamente
`table`, `key`, `before`, `after`. `null` identifica ausência. Imagens são linhas
SQL completas canônicas; não são payloads monetários da API nem nova autoridade
financeira. Evento contém mapas de imagens de negócio, excluindo evento/recibo
para evitar autorreferência recursiva. A chave textual é tabela + PK JSONB
canônica do PostgreSQL, não identificador financeiro público.

Uma nova operação por xid8; F13 e F12 imutáveis. Manifesto/recibo armazenam
conteúdo integral para comparação futura de replay. **Nenhum dispatcher,
registrador genérico de plano ou endpoint de replay está exposto.** Somente
fixtures privilegiadas locais poderão construir planos nos testes.

### Segurança definida, ainda não observada no catálogo

RLS habilitada em13 tabelas; leitura das12 públicas apenas pelo proprietário
via `financial_spaces.owner_user_id=auth.uid()`, sem membership ampliada. DML,
TRUNCATE, REFERENCES e TRIGGER não concedidos aos clientes; privilégios herdados
de `service_role` revogados somente nos objetos novos. Manifesto privado sem
leitura/escrita pelo cliente. EXECUTE das cinco funções novas revogado de
PUBLIC/anon/authenticated/service_role. Definers privados com search_path vazio
e objetos qualificados. Helpers privilegiados não são autorização de negócio.

O owner esperado é o instalador postgres. Seus atributos, ownership, FORCE RLS
e visão integral **não foram verificados**, pois o banco não iniciou. Teste de
catálogo foi preparado para verificar a realidade, não confiar só no nome.
Não se alteraram grants/policies/funções antigas.

## Compatibilidade transacional inspecionada e limites

| Escritor existente / símbolo | Referência verificável | Ordem relevante observada / limite T2 |
| --- | --- | --- |
| S1-D `correct_personal_movement` | [migration](../supabase/migrations/20261015050000_s1d_corrections.sql), request/original advisory | Pedido, categorias/contas SHARE, original; não conhece S4 |
| S1-C `classify_personal_movement` | [migration](../supabase/migrations/20261015031000_s1c_personal_operations.sql), categoria SHARE e `financeiro:s1c:line` | Linha de income/expense, não partida de ativo; S4 não pode adquirir categoria tardiamente |
| S2 `mutate_personal_card` | [migration](../supabase/migrations/20261016011000_s2_card_operations.sql), request/card advisory | Pedido/cartão antes das escritas e guardas financeiras; refunds têm identidade real S2 |
| S3 confirmação/undo | [migration](../supabase/migrations/20261024061811_s3_imports.sql), request/space/card/original/line | Confirmação: pedido/espaçoS3/cartões/categorias/regras/contas/originais/linhas; undo: pedido/espaçoS3/contas/originais/linhas |

FK de origem bancária utiliza a unicidade composta de journal_lines acrescentada
na [S1-C](../supabase/migrations/20261015030000_s1c_operation_model.sql).
Origem de cartão referencia identidade imutável de `card_transactions`, sem
presumir efetividade eterna; campos purchase_root_id/reversal_of vêm do
[modelo S2](../supabase/migrations/20261016010000_s2_card_model.sql).

O código T2 não chama escritores financeiros, não toma seus locks depois do
mutex S4 e não faz leitura de saldo. A seleção completa C0, locks financeiros
na ordem L00–L09, C1 após espera, capacidade **efetiva**, categoria pertinente,
virada de dia e prova LF-02 completa continuam dependentes de T3/T5. Escritores
antigos não atualizam S4: validade posterior deverá ser derivada nas leituras,
sem status pago autoritativo nem bloqueio novo ao undo/correção.
Nenhuma ausência de deadlock, write skew ou snapshot obsoleto foi demonstrada.

## Testes e resultados reais

Runtime utilizado: `.supabase/tools/node-v24.22.1-win-x64/node.exe`.
Nenhuma dependência instalada/atualizada. Timeout SQL8s preservado.

| Verificação | Resultado desta rodada |
| --- | --- |
| `npm run typecheck:domain` | Aprovado |
| `npm test` |180/180; zero skips/falhas; regressão anterior preservada |
| `npm run lint` | Aprovado após corrigir duas falhas de lint no teste novo |
| `npm run check` | Aprovado, incluindo nova execução180/180 |
| Início Supabase local | Falhou: porta55422 reservada pelo Windows |
| Novo arquivo SQL/API T2 |17 testes tentados;0 aprovados,17 falhas de preparação no connect, zero skips |
| SQL S0 / regressão SQL/API S0–S3 | Não executados: ambiente indisponível; não presumir contagens anteriores |
| Instalação limpa / incremental | Não executadas |
| SQL lint / advisors / owner / ACL reais | Não executados |
| COMMIT, rollback, RLS, capacidade e guardas | Sem execução de SQL; nenhuma garantia empírica nova |
| Desempenho de instalação/guardas | Não medido; tempo de falha de conexão não é desempenho PostgreSQL |

A primeira tentativa do arquivo novo tinha9 casos e todos falharam no connect;
depois da ampliação,17/17 falharam no mesmo pré-requisito em864ms. Erro comum:
`Not the disposable Financeiro S0 container`. Isso é recusa correta do harness
sem container, não demonstra defeito de domínio nem aprovação de infraestrutura.
Não foram introduzidos skips, retries que escondam falhas ou timeouts maiores.

### Cobertura preparada, não comprovada

[recurrence-infrastructure.test.mjs](../supabase/tests/recurrence-infrastructure.test.mjs)
usa `connect()` real do projeto. Não altera a proteção do alvo. Fixtures são
fictícias/privilegiadas e criam bootstrap pelo fluxo existente. Casos positivos
e negativos usam COMMIT real planejado, não somente rollback de teste.

| Grupo | Casos no arquivo | Estado real |
| --- | --- | --- |
| PG06 | A/B/anônimo, SELECT, DML negado, FK de conta de outro espaço | Bloqueados antes do SQL |
| PG12 | Plano/imagens/recibo/evento, escrita ausente/extra, COMMIT inválido, rollback sem resíduos, xid anterior, limites monetários/datas | Bloqueados antes do SQL |
| PG13 | Owner/ACL/search_path, manifesto privado, imutabilidade, troca JWT no COMMIT | Bloqueados antes do SQL |

Não equiparar estes17 testes aos16 grupos PG completos nem aos87 aceites A.
A ampliação exige validar os próprios testes no banco; também podem conter
erros ainda não detectados. Demais cenários PostgreSQL permanecem pendentes.

## Revisão adversarial e pendências para retomar T2

Não houve reprodução de defeito SQL: o servidor sequer iniciou. Revisão estática
levou a explicitar capacidade sem abs(bigint) com overflow, rejeição de manifesto
antigo, recusa de origem bancária não income/expense, vínculo de refund bancário
inválido e comparação de imagens completas. São medidas escritas, não correções
empiricamente demonstradas. Lint detectou variável não usada e global ausente
no novo teste; ambos corrigidos e lint reexecutado.

**Ainda dentro de T2, antes de encerrá-la:**

1. Disponibilizar a porta55422 do ambiente protegido. Não mudar o alvo silenciosamente.
2. Iniciar stack; confirmar label, binding, config e conteúdo fictício/local antes
   do reset autorizado. Capturar versão PG17 e migrations realmente instaladas.
3. Aplicar migrations em instalação limpa e na base S0–S3; corrigir qualquer
   erro de instalação/PLpgSQL/DDL ou dos testes. Não aceitar este código como compilado.
4. Completar provas estruturais ainda insuficientes: nominal do ordinal conforme
   F04.1, domínio original/pausas, slots protegidos/cortes, schemas internos de
   overrides/referências e de eventos por comando. Comparar SQL com T1.
5. Completar matriz de falhas de conjunto: alocação órfã, liberação incompatível,
   capacidade/reutilização, manifesto após guarda antecipada, recibo divergente,
   grant experimental e visão integral. Não alegar cobertura só por existir guarda.
6. Executar17 casos e ampliar onde os ataques exigirem; SQL S0, SQL/API integral,
   lint/advisors e inspeção real de ownership/grants. Registrar todos os resultados.

**Dependências legítimas de T3/T5, que não podem ser simuladas em T2:**

- Construção fechada dos payloads/planos por C01–C14, CAS, autorização antes de
  IDs, revisão financeira C0/C1 e seleção explícita de substituto.
- Semântica integral de dispensa/E0, abatimento, due transitions, capacidade
  efetiva e confirmação de excesso; uma imagem exata não prova intenção funcional.
- Locks e releituras com escritores reais, prova de efetividade sob concorrência,
  semântica LF-02 completa com ausência de obrigação exigível e devolução ambígua.
- Replay autorizado e igualdade integral de pedido na RPC futura. F12/F13 não
  são por si sós uma operação de recuperação HTTP implementada.
- T4 leituras derivadas/cortes/paginação; T5 integração real S1–S3. Nenhuma
  chave estrangeira deve tornar fato corrigido eternamente elegível.

Não há autorização para expor acesso genérico de escrita dos planos. O fechamento
dos mecanismos acima deve anteceder qualquer comando de produto. Se demandar
alteração de escritor S0–S3, interromper a parte e pedir deliberação específica.

## Gates e estado final do checkpoint

**A — Infraestrutura física: INCOMPLETA, COM BLOQUEIOS.** Definições e testes
preparados, mas instalação, catálogo, guardas e integridade não executados;
pendências estruturais T2 acima não podem ser transferidas para um aceite fictício.

**B — Prontidão para T3: NÃO RECOMENDÁVEL SOLICITAR AUTORIZAÇÃO AINDA.**
Retomar e encerrar T2 após resolver o bloqueio local e provar os requisitos.
AT-01 e AT-06 permanecem sem comprovação completa, com severidades históricas
preservadas. Não afirmar ausência de regressão SQL; apenas domínio foi reexecutado.

Checkpoint local de trabalho em andamento, sem push/PR/merge/deploy. Código de
domínio, frontend, writers/migrations históricos, configuração e contratos S0–S3
inalterados. Banco remoto não acessado. Próxima atividade é continuar T2, não T3.

## Diagnóstico posterior de portas — base WIP `78229cd`, 28/10/2026

**Resultado: portas continuam excluídas; validação PostgreSQL não retomada.**
Inspeção iniciada na branch `feat/s4a-t2-integridade`, HEAD completo
`78229cd7160455c0a64995670ec08a6d8ee4ad07`, árvore limpa. Conferidas as duas
migrations e o teste novo, sem modificá-los. Lidos o guia do ambiente, este
relatório, AGENTS, `scripts/local-db.mjs` e `supabase/config.toml`.

### Evidência coletada somente por leitura

| Consulta | Resultado observado |
| --- | --- |
| IPv4 TCP `show excludedportrange ... store=active` | Faixa55355–55454 continua presente, sem asterisco de exclusão administrada |
| IPv4 TCP `... store=persistent` | Código de saída0, stdout vazio: nenhuma entrada retornada |
| IPv6 TCP `show excludedportrange protocol=tcp` | Mesmo conjunto de faixas ativas, incluindo55355–55454 |
| IPv6 TCP `... store=persistent` | Nenhuma entrada retornada |
| IPv4 TCP `show dynamicportrange` | Início49152,16384 portas:49152–65535; as portas do Financeiro ficam dentro desse intervalo |
| `Get-NetTCPConnection -State Listen`, filtrado55420/55421/55422 | Contagem0; nenhum processo escutando nessas portas |
| `docker version` | Cliente29.9.2 e servidor29.9.2 respondem |
| `docker info` | Name=docker-desktop, OS=Docker Desktop, OSType=linux;0 containers/0 em execução |
| Contexto atual | `desktop-linux`, endpoint local `npipe:////./pipe/dockerDesktopLinuxEngine` |
| `docker ps -a` | Nenhum container; não há container Financeiro a inspecionar/iniciar manualmente |
| `docker volume ls` | Volume `supabase_db_financeiro-s0-test` continua listado; não montado, removido ou alterado nesta rodada |
| Processos | Docker Desktop/com.docker.backend/com.docker.build observados; nenhum processo com nome correspondente a Rancher/rdctl |
| Serviços locais | HNS e WinNAT em Running; isso não identifica o autor da reserva |
| Rancher | `rdctl` não encontrado no PATH; executável ausente nos dois caminhos padrão inspecionados de Program Files e instalação por usuário |
| `wsl --list --verbose` | Ubuntu-24.04 e docker-desktop listados como Stopped, versão2, no instante da consulta |

Faixas ativas IPv4 e IPv6 observadas:2869–2869,5357–5357,12665–12665,
27339–27339,50000–50059*,55355–55454,62203–62302,62844–62943,
63034–63133,63134–63233,63463–63562,63586–63685,63786–63885.
O asterisco apareceu somente em50000–50059, conforme legenda do próprio netsh.
Não atribuir dono/PID às exclusões a partir dessa listagem.

O estado Stopped de uma distribuição WSL não foi usado para concluir falha do
Engine: a API Docker respondeu às consultas acima. Não foi feito teste de iniciar
container arbitrário nem alteração do runtime para investigar essa observação.
O guia S0 registra Rancher Desktop como ambiente histórico; o runtime observado
agora é Docker Desktop. Isso não comprova instalação/desinstalação do Rancher
nem quem criou a reserva. Nenhum contexto foi trocado e nenhum daemon remoto
foi acessado. A compatibilidade do runtime atual com a suíte continua a validar.

### Causa imediata e limites da conclusão

**Exclusão ativa do Windows, não ocupação por listener.** As portas shadow55420,
API55421 e PostgreSQL55422 estão todas na faixa55355–55454. O erro Docker
preservado do início anterior é:

```text
ContainerStartError
ports are not available: exposing port TCP 0.0.0.0:55422 -> 127.0.0.1:0:
listen tcp 0.0.0.0:55422: bind:
An attempt was made to access a socket in a way forbidden by its access permissions.
```

Esse erro é do log anterior `.supabase/s4a-t2-start.log`, lido localmente; não
foi produzida uma nova falha de publicação nesta rodada. A exclusão continua
ativa, portanto não se insistiu em `db:start`. Não há evidência de erro de
configuração: project_id, portas e proteções concordam entre config e harness.
O Engine responde, mas publicar o banco nessas condições já falhou anteriormente.
Não houve execução de SQL nem base para diagnosticar migration/constraint/RLS.

**Ainda inconclusivo:** qual componente criou a faixa. HNS/WinNAT em execução
e o intervalo dinâmico sobreposto são contexto, não prova de causalidade. A
ausência de entradas persistentes não garante que um serviço deixe de recriar
exclusões ativas após reiniciar. Não atribuir o problema ao Rancher Desktop,
Docker Desktop ou WSL sem prova adicional.

### Opções de recuperação — nenhuma executada

Ordem recomendada pelo menor alcance de alteração, sujeita a aprovação específica:

1. **Uma reinicialização controlada somente do Docker Desktop atual.** Preserva
   portas, arquivos e proteções do Financeiro, sem mudar reservas globais por
   comando. É uma tentativa diagnóstica, não correção garantida da exclusão.
   Procedimento: salvar trabalho dos projetos que usam esse runtime, conferir
   containers novamente, autorizar uma única ação Restart Docker Desktop no
   menu Troubleshoot, aguardar o Engine e repetir as consultas de exclusões e
   listeners. Não selecionar Clean/Purge, factory reset ou reset Kubernetes.
   O impacto é interrupção de cargas que usem o mesmo Engine; havia0 containers
   no momento da coleta, mas isso deve ser revisto imediatamente antes da ação.
   Nenhuma configuração/volume deve ser apagado; se o app não voltar, reabri-lo
   normalmente e interromper a tentativa. Não há promessa de restaurar exatamente
   reservas de rede voláteis. Se a faixa permanecer, parar e reportar, sem loop.
2. **Mudança coordenada das portas locais do projeto**, se preservar55420–55422
   continuar inviável. Evita alterar exclusões/intervalo dinâmico global do
   Windows, mas exige autorização para config, harness e todas as referências
   relacionadas. Escolher portas somente após nova inspeção de disponibilidade
   e exclusões, preferencialmente fora do intervalo dinâmico observado. A busca
   atual encontrou dependências em `supabase/config.toml`, `scripts/local-db.mjs`,
   `scripts/local-auth.mjs`, `supabase/tests/http.test.mjs`,
   `apps/web/src/auth/local-client.ts`, seu teste, `apps/web/e2e-auth/first-use.spec.ts`
   e no guia local. Preservar verificação exata de projeto/container/loopback/porta;
   nunca aceitar destino arbitrário. Revisar também portas opcionais antes de
   habilitar outros serviços. Fazer alteração isolada versionada e validada;
   reversão por patch inverso revisado, conservando volumes, sem reset/clean Git.
   Essa opção ainda não é necessária nem está autorizada: primeiro avaliar a1.
3. **Investigação administrativa de rede**, caso a exclusão persista e se queira
   manter as portas atuais. Identificar o responsável antes de propor intervenção
   direcionada em HNS/WinNAT ou outro componente. Reiniciar serviços de rede,
   WSL/host ou alterar reservas tem alcance maior e pode afetar outros projetos,
   distribuições, VPNs e eventual Rancher. Não há procedimento de remoção seguro
   demonstrado enquanto o dono da reserva for desconhecido. Não recomendar
   `delete excludedportrange`, mudança global do intervalo dinâmico ou registro
   como correção automática. Qualquer ação futura exige plano e aprovação próprios.

A opção1 preserva integralmente as proteções atuais sem editar o projeto. Uma
troca de portas não foi demonstrada como inevitável. Não se recomenda iniciar
ou instalar Rancher em paralelo para resolver um problema do runtime atual:
isso acrescentaria outro ambiente e poderia introduzir conflitos/novos volumes.

Referências primárias consultadas para a semântica dos comandos e opções do app:
[Microsoft netsh interface](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netsh-interface)
e [Docker Desktop Troubleshoot](https://docs.docker.com/desktop/troubleshoot-and-support/troubleshoot/).
Essas fontes documentam comandos e Restart; não provam que reiniciar liberará
essa exclusão específica.

### Resultado desta rodada e gates preservados

- Nenhuma recuperação executada; stack Financeiro continua parada e volume
  preservado. Nenhum container criado, removido ou reiniciado.
- Migrations S4 instaladas:0. PG06/PG12/PG13 e regressões SQL/API não reexecutados.
  Os17 erros anteriores são históricos; não houve17 falhas novas nesta rodada.
- Sem reset, SQL lint/advisors, testes de produto ou benchmarks.180/180 domínio
  continua resultado da execução anterior, não uma nova medição.
- Nenhuma correção SQL feita. Ambos arquivos de migration e o teste continuam
  idênticos ao WIP. Nenhum código, config, harness, contrato ou dependência alterado.
- **Gate A: infraestrutura incompleta, com bloqueios. Gate B: não recomendar T3.**
  Permanecem as lacunas estruturais T2 e as provas AT-01/AT-06 já registradas;
  liberar uma porta não basta para encerrar T2.

Próximo checkpoint: obter autorização específica para a opção1 ou outra escolha
do proprietário; executar somente essa ação, reler as condições e retomar o
harness original apenas se todas as portas estiverem disponíveis. Antes de
reset, verificar novamente identidade do alvo e dados locais a preservar.

## Reinicialização autorizada e plano de remapeamento — base `559be7a`

**28/10/2026 — uma tentativa realizada; portas não liberadas. Plano abaixo
AGUARDANDO APROVAÇÃO ESPECÍFICA. Nenhum remapeamento aplicado.**

### Execução e resultado

Branch e HEAD iniciais confirmados: `feat/s4a-t2-integridade`,
`559be7a85ba10160a9c4b3ae15687ba7779ba8a7`, árvore limpa. Volume
`supabase_db_financeiro-s0-test` listado antes e depois. Os contextos encontrados
foram `default` e `desktop-linux`, este último ativo; nenhum contexto trocado.
`docker ps -a` vazio, Kubernetes disabled/stopped e nenhum cliente
docker/nerdctl/rdctl/kubectl/helm/buildctl observado em execução na consulta de
processos. Não foi identificado outro projeto ativo ou operação de build/pull.
A consulta limitada de eventos não retornou dados e expirou em10s: é inconclusiva
e não foi usada como prova de ausência de operações.

Conferidos `docker desktop --help`, `docker desktop restart --help` e o
[comando oficial](https://docs.docker.com/reference/cli/docker/desktop/restart/).
Executado **uma única vez** `docker desktop restart --timeout 45`.
O limite45s é da espera administrativa pelo aplicativo, não alteração do timeout
SQL8s. Comando terminou com código0 e `Starting Docker Desktop`.
Depois: `docker desktop status` running, sessão nova, Engine29.9.2 respondendo;
antes o status do Desktop era stopped, embora a API do Engine respondesse.
Nenhuma conclusão de causa da exclusão foi inferida dessa diferença.

O restart não liberou55355–55454. Não se repetiu a ação nem se iniciou Supabase.
Nenhum reset, purge, prune, instalação, remoção de volume/container, encerramento
forçado ou alteração de Windows/WSL/firewall foi executado. Docker Desktop ficou
running, sem containers, e a stack Financeiro continua parada.

| Porta / uso | Exclusão ativa IPv4 | Exclusão ativa IPv6 | Listeners após restart |
| --- | --- | --- | --- |
|55420 shadow atual | Sim | Sim |0 |
|55421 API atual | Sim | Sim |0 |
|55422 PostgreSQL atual | Sim | Sim |0 |
|15420 shadow proposta | Não | Não |0 |
|15421 API proposta | Não | Não |0 |
|15422 PostgreSQL proposta | Não | Não |0 |

Consultas persistentes IPv4/IPv6 voltaram a retornar saída vazia com código0.
Intervalo dinâmico IPv4 permanece49152–65535. As três alternativas ficam abaixo
dele, acima das portas privilegiadas e fora de todas as exclusões ativas
observadas. **Livres nesta inspeção não significa publicação Docker testada ou
reserva futura garantida**: não houve bind de prova nem container arbitrário.
Revalidar imediatamente antes de uma aplicação autorizada. Nenhuma reserva
global nova está sendo proposta.

O bloqueio continua sendo exclusão ativa sem listener, não migration SQL.
Origem da reserva ainda desconhecida. Não há evidência de erro de project_id ou
desacordo entre config/harness. O Engine respondeu após restart; isso não prova
que o Supabase instalará ou que o schema seja válido.

### Inventário completo de referências rastreadas na base desta rodada

`git grep -n -E '55420|55421|55422'` encontrou18 arquivos. São os arquivos abaixo;
as linhas exatas poderão mudar com documentação, portanto os símbolos também
são indicados. Não fazer substituição global em relatórios históricos.

| Arquivo | Referência / ação futura proposta |
| --- | --- |
| `supabase/config.toml` | [api].port55421→15421; [db].port55422→15422; shadow_port55420→15420; manter project_id e PG17 |
| `scripts/local-db.mjs` | `connect`: binding55422, conexão127.0.0.1/55422; `main`: validação literal de config. Todos passam juntos para15422, mantendo rejeição de destino arbitrário |
| `scripts/local-auth.mjs` | `readLocalAuth` e `createLocalTestUser`: URL exata127.0.0.1:55421→15421; preservar domínio fictício e confidencialidade das chaves |
| `supabase/tests/http.test.mjs` | Expectativa exata de status.API_URL; manter teste HTTP real A/B/anônimo |
| `apps/web/src/auth/local-client.ts` | Allowlist de origens127.0.0.1/localhost:15421; remover antigas, sem fallback de porta/host e sem liberar URL remota |
| `apps/web/src/auth/contracts.test.ts` | Positivos para nova origem, negativos credenciais/query/remoto/chave administrativa na nova porta e negativos explícitos para a antiga porta; sem relaxar asserts |
| `apps/web/e2e-auth/first-use.spec.ts` | Contador de requests API passa a observar15421; preservar a asserção de isolamento existente, não zerá-la artificialmente |
| `docs/AMBIENTE_LOCAL_S0.md` | Portas operacionais e procedimento de reprodução; registrar remapeamento sem apagar histórico do runtime |
| `docs/AMBIENTE_LOCAL_S1_B.md` | URL local permitida pelos scripts/builds e efeitos sobre sessões |
| `AGENTS.md` | Atualizar apenas instruções operacionais vigentes após comprovação; conservar o diagnóstico histórico |
| `docs/ESTADO_ATUAL.md` | Registrar recuperação real somente depois de execução e testes; manter o histórico de bloqueio |
| `docs/INDICE_DOCUMENTACAO.md` | Resumo do estado da infraestrutura e referência a evidências novas |
| `docs/RELATORIO_S1_C1.md` | Histórico: não substituir porta usada na execução antiga |
| `docs/RELATORIO_S3.md` | Histórico: preservar todas as referências às execuções originais |
| `docs/RELATORIO_S3_PREPARACAO.md` | Histórico: preservar referência ao harness então existente |
| `docs/S1_B_PLANO_IMPLEMENTACAO.md` | Plano aprovado histórico: preservar whitelist original e apontar complemento operacional atual, sem alterar regras financeiras |
| `docs/S3_CRITERIOS_ACEITE.md` | Preservar cenário/resultado histórico; complementar apenas orientação operacional se necessário |
| `docs/S4A_T2_RELATORIO_INTEGRIDADE.md` | Preservar estas medições e acrescentar execução futura sem reclassificar falhas antigas como aprovação |

### Dependências indiretas, CI e artefatos fora da configuração

- `.github/workflows/ci.yml` não tem literal55420/21/22. Jobs database/first-use
  usam scripts do repositório: devem validar novas portas por esses scripts,
  mantendo cleanup `if: always()`, timeouts e isolamento; nenhuma alteração do
  workflow foi identificada como necessária. O CI remoto não foi executado.
- `package.json` chama os mesmos scripts; não há dependência/lockfile a mudar.
  `scripts/local-web.mjs`, `scripts/local-user.mjs` e
  `scripts/check-local-bundle.mjs` dependem de `readLocalAuth` e herdam a URL
  validada. Não duplicar portas em novos parâmetros de ambiente.
- Suites HTTP S1/S2/S3, incluindo lotes500/histórico/undo, leem `readLocalAuth`
  e/ou `connect`; não mudar fixtures financeiras. O teste S0 HTTP tem o literal
  próprio listado acima. Os testes SQL usam o container e a conexão protegida,
  sem outro PostgreSQL ou fallback remoto.
- `apps/web/playwright.auth.config.ts` usa preview4173, que permanece igual.
  Vite5173 e redirects de Auth4173/5173 não mudam com a porta da API. Não alterar
  essas URLs por substituição global.
- Um bundle ignorado existente `apps/web/dist/assets/ConnectedApp-ZE7KUS87.js`
  contém referência antiga. Não editar ou versionar esse arquivo; um futuro
  build autenticado autorizado deve recompilar a configuração pública e rodar
  o verificador de ausência de chave administrativa. Nenhum build/demo nesta rodada.
- Não existem `.env`, `.env.local`, `apps/web/.env`, `apps/web/.env.local` ou
  `.supabase/.env` nos caminhos inspecionados. VITE_SUPABASE_URL herdada não está
  definida no processo de inspeção. Não introduzir arquivo de credenciais.
  `supabase/.temp/project-ref` também não existe no caminho inspecionado.
- Sessões antigas do navegador podem conter tokens/issuer/URLs da API anterior.
  Não prometer reutilização: revisão humana deve encerrar sessões e autenticar
  novamente no ambiente remapeado. Não apagar storage/tokens automaticamente nem
  exportar traces de Auth. Não há mudança contratual no isolamento por aba.
- Volume e project_id permanecem os mesmos. O remapeamento deve reutilizar o
  volume local, sem criar outro projeto para contornar a proteção. Conteúdo ainda
  não foi inspecionado em PostgreSQL: antes de reset autorizado confirmar dados
  fictícios e ausência de material a preservar; se houver dúvida, interromper.
- Studio55423 continua dentro da exclusão, mas é omitido por `db:start`; não é
  uma quarta mudança autorizada implicitamente pelo plano das três portas.
  Outros serviços excluídos/opcionais e portas não envolvidas permanecem como
  estão. Iniciar a stack completa fora do harness exigirá avaliar esses bindings.

### Sequência proposta, reversível e isolada — não iniciada

**Recomendação: branch própria de manutenção**, por exemplo
`chore/local-supabase-ports`, criada da main sincronizada após autorização.
Validar primeiro o ambiente S0–S3/T1 sem as migrations WIP S4. Assim um erro SQL
da T2 não será confundido com remapeamento, e o commit de manutenção não levará
schema S4 incompleto. Não criar essa branch nem trocar branches nesta rodada.

1. Registrar HEAD/árvore e volumes; revalidar ausência de projetos/operações
   concorrentes e as seis portas/exclusões. Não mudar contexto Docker, Windows,
   intervalos dinâmicos ou reservas. Capturar estado antes/depois sem credenciais.
2. Aplicar somente os sete arquivos de configuração/código/teste operacionais
   da tabela e documentação vigente pertinente, em commit de manutenção isolado.
   Não alterar ledger, writers, RPCs, migrations históricas, dependências ou
   regras financeiras. A alteração no cliente web é só allowlist local e depende
   da autorização específica deste plano, não da autorização original de T2.
3. Preservar literalmente os controles: projeto `financeiro-s0-test`, nome e
   label do container, conexão apenas127.0.0.1, binding exato15422 nas interfaces
   locais já admitidas, config exata, API127.0.0.1:15421 e allowlist web
  127.0.0.1/localhost:15421. Não aceitar DATABASE_URL/porta/host arbitrários por env.
   Não manter aceitação simultânea da porta antiga como fallback.
4. Testar recusas de host remoto, credenciais na URL, porta antiga e chaves
   privilegiadas; acrescentar prova direcionada dos controles de metadata do
   harness sem substituí-los por configuração livre. Uma prova unitária de
   validação não substitui conexão real ao container identificado.
5. Iniciar pelo harness, conferir container/label/binding/Engine/PG17, verificar
   dados/atividade antes de qualquer reset. Se houver dados a preservar, parar
   para procedimento próprio; não executar reset apenas porque a porta mudou.
6. Quando o alvo descartável estiver comprovado, executar instalação/reset
   protegido, SQL S0, SQL/API S0–S3 completo (RLS, COMMIT, concorrência, replay,
   HTTP500/histórico/undo), SQL lint/advisors e `npm run check`. Registrar contagens
   reais, falhas e runtime; manter SQL8s e asserts existentes.
7. Validar cliente local com web:typecheck/web:test e, mediante aprovação desse
   escopo de manutenção, build autenticado/verificador de bundle e E2E Auth
   Chromium/WebKit sequenciais, incluindo isolamento e fechamento de sessão.
   Não preparar/modificar a demonstração visual ou acrescentar funcionalidade.
8. Encerrar somente a stack do projeto conservando volumes. Revisar diff e
   separar erros do remapeamento de defeitos financeiros; nenhum push/PR/merge
   automático. Uma falha não autoriza reduzir cobertura ou aumentar timeouts.
9. Só após manutenção aprovada/incorporada na base, transportar o commit isolado
   para a T2 por operação local especificamente autorizada, sem rebase/reset ou
   descarte do WIP. Retomar as duas migrations/17 casos e demais lacunas T2.
   Não iniciar T3 e não afirmar que manutenção valida AT-01/AT-06.

**Reversão:** parar apenas a stack Financeiro quando houver container corretamente
identificado; conservar volume e project_id; aplicar patch inverso revisado
somente do commit de manutenção, mantendo commits T2 e documentação histórica.
Recompilar futuramente o build local se ele tiver sido alterado. Não usar Git
reset/clean, factory reset ou purge. Restaurar arquivos antigos não libera as
portas55420–55422: o ambiente poderá voltar ao bloqueio anterior. Não executar
reset de dados como mecanismo de rollback do remapeamento.

### Evidências, alterações e gates desta tentativa

Somente este relatório alterado. Migrations, testes, config, harness, cliente e
demo intactos. Não foram executados testes de produto, SQL/API, lint SQL,
advisors ou benchmarks depois do restart; não há nova contagem de aprovação ou
falha PostgreSQL. Migrations S4 instaladas continuam0; os17 erros de conexão e
180/180 domínio são históricos, não reexecuções desta tentativa.

**Infraestrutura T2: incompleta/com bloqueios. Prontidão T3: não recomendável.**
AT-01/AT-06 e lacunas estruturais já registradas permanecem pendentes. Próximo
checkpoint é aprovação específica do remapeamento15420/15421/15422, da manutenção
isolada e de suas validações. Não há autorização implícita para aplicar o plano.

## Retomada autorizada e evidências físicas —29/10/2026

### Transporte e identidade local

O proprietário aceitou expressamente as ressalvas da manutenção e autorizou
cherry-pick local e retomada T2. Branches inicialmente limpas no único worktree;
ambas descendem de main/PR15 `f60a03eccecd332cf1f1266c95d5d8a2ff790215`.
T2 anterior `7f7603a` e manutenção `40830db` conferidas antes do transporte.

| Commit de origem | Cherry-pick com -x na T2 | Alcance |
| --- | --- | --- |
| c5dc5e6a1cdddd559aea7998eb550c0988cd96ee | e613f8c | Portas/harness/destino e documentação |
| 489b3c315e0bdb72490c31fca2d62f94b799672a | ccfe782 | Dois testes de condições do botão do recibo |
| f21b6a423387fb8e1b0a4efeb2778248b412869a | 73076d7 | Histórico da investigação WebKit |
| 40830dbab1377eb6372608fdbbdf53e73560befa | 52ad0a4 | Hipótese Chromium e gate com ressalvas |

Sem conflitos; AGENTS/estado/índice foram combinados automaticamente e
conferidos. Não se substituiu o WIP T2 pela documentação histórica da manutenção.
Os três commits anteriores e ambas migrations permaneceram preservados.
Nenhum arquivo ignorado foi transportado. A branch de manutenção não foi alterada.
O [relatório de portas](RELATORIO_PORTAS_LOCAIS.md) conserva as intermitências;
aceitá-las não equivale a declará-las corrigidas.

Destino comprovado: Docker Desktop29.9.2, contexto desktop-linux, projeto/label
financeiro-s0-test, container supabase_db_financeiro-s0-test; conexão exclusivamente
127.0.0.1:15422, API15421, shadow15420, Studio configurado15423/omitido pelo harness.
Três testes de destino passaram e lint passou antes da instalação. Nenhum
fallback remoto/antigo, URL arbitrária ou DML cliente foi acrescentado.

O volume preservado tinha614 usuários de fixtures,612 espaços e30296 entradas;
zero e-mails fora de example.invalid e zero outras sessões SQL de cliente ativas.
Histórico era das regressões fictícias anteriores, sem dados a preservar fora
das evidências já registradas. Alvo local descartável confirmado antes do reset
protegido explicitamente autorizado. Não houve acesso a banco remoto ou mudança
de Windows. PostgreSQL real17.11;24 migrations S0–S3 antes da instalação S4.

### Instalação, estruturas e segurança observadas

Arquivos instalados, sem editar migrations S0–S3:

- `20261028215315_s4a_recurrence_infrastructure.sql` (194 linhas originais).
- `20261028215426_s4a_recurrence_guards.sql` (corrigida e ampliada nesta rodada).

Primeiro reset: primeira migration S4 instalada, segunda recusada por42601.
Diagnóstico transacional pelo connect protegido isolou dois CASE sem parênteses
na PL/pgSQL. Após correção, reset completo aprovado e17 testes iniciais passaram.
Durante os ataques, apenas definições privadas T2 foram reaplicadas localmente,
em transação, para ciclos curtos. Um reset final voltou a instalar todos os
arquivos na ordem real:26 migrations, incluindo as duas S4. Não usar reaplicação
de helper como substituto dessa prova final de instalação.

Catálogo real: **13 tabelas**,129 constraints,39 índices (incluindo PK/UNIQUE),
27 triggers não internos e13 políticas:12 de SELECT owner e uma negação privada
explícita. Tabelas:
F01 recurrence_space_heads, F02 recurrence_series, F03 recurrence_versions,
F04 recurrence_segments, F05 recurrence_version_ranges, F06 recurrence_occurrences,
F07 recurrence_events, F08 recurrence_origins, F09 recurrence_allocations,
F10 recurrence_allocation_releases, F11 recurrence_refund_proofs,
F12 recurrence_operation_receipts e F13 private.recurrence_operation_manifests.
Não há coluna autoritativa de saldo, E efetivo, pagamento ou consumo.

As13 tabelas têm RLS habilitada e FORCE RLS desabilitada. As12 públicas têm
SELECT owner para authenticated; anon não lê, nenhum dos clientes anon,
authenticated/service_role tem INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER
nos objetos novos. F13 tem política false para anon/authenticated/service_role,
sem grants cliente; nenhum acesso privado foi aberto. Nenhuma política de membership.

Owner real das tabelas/funções: postgres, **rolsuper=false, rolbypassrls=true**.
Isso foi consultado, não inferido do nome. Guardas têm visão integral e a troca
do JWT antes do COMMIT foi exercitada. Nove funções privadas, todas com
search_path vazio e EXECUTE negado a PUBLIC/anon/authenticated/service_role:

- recurrence_key e recurrence_image: whitelist de tabelas e lookup por PK.
- guard_recurrence_manifest e guard_recurrence_row: mutex S4, before/after exatos,
  transação atual, autor, revisão, tabela/chave/identidade e trilhas imutáveis.
- require_recurrence_integrity: conferência diferida do conjunto, evento/recibo,
  calendário, condições, ocupação/capacidade estrutural e relações de refund.
- recurrence_grid_offset, recurrence_slot_count e recurrence_slot_date: helpers
  imutáveis de aritmética civil, sem relógio, IO ou enumeração de décadas.
- require_recurrence_terms: tipos e referências das condições/overrides,
  incluindo espaço/kind; referências arquivadas continuam permitidas.

São cinco definers privados e quatro funções invoker. Nenhuma RPC pública S4,
registrador de planos ou dispatcher provisório foi criado. Fixtures de teste
montam planos diretamente com privilégios locais, sem instalar endpoint.

### Defeitos reproduzidos, correções e regressões

| ID local | Entrada/causa observada antes | Menor correção aplicada / prova |
| --- | --- | --- |
| T2-R01 | Segunda migration não compilava: IF com expressões CASE ambíguas,42601 nas duas posições | Parênteses nos dois CASE; diagnóstico em ROLLBACK, reset real e testes de COMMIT |
| T2-R02 | Slot0 nominal27/02 no segmento ancorado31/01/iniciado10/02, ou ordinal1 com nominal28/02, comitava; pausas além do domínio também | Helpers civis limitados e validação de K/nominal, fim/corte, pausas, domínios livres e protegidas; oráculos explícitos e diferencial com T1 |
| T2-R03 | Cauda livre vazia com end_ordinal0/sem F05 era recusada por comparação com NULL | Não exigir última faixa inexistente quando domínio vazio; regressão positiva sem faixa fantasma |
| T2-R04 | Overrides como nome numérico, V negativo ou referência a conta de B comitavam: CHECK só fechava nomes de chaves | Tipos/valores/relações de condições efetivas verificados; negativos e V desconhecido/zero com referência arquivada positivos |
| T2-R05 | Duas origens no mesmo plano: a primeira podia apontar para contrapartida expense, pois a validação de kind estava fora do loop | Validar cada origem afetada dentro do loop; regressão com primeira inválida e última válida |
| T2-R06 | Um manifesto válido alterava projeção de outra série sem seu próprio evento/revisão | Footprint limitado à série/ocorrência do evento; duas séries reais no mesmo espaço demonstram recusa |
| T2-R07 | Slot dispensado com evento de reagendamento podia comitar | Scope/tipo do evento e projeções de dispensa/reabertura/devido/encerramento coerentes; sem substituir futura conferência de E0 |
| T2-R08 | Versão recebia instante histórico divergente do manifesto | Comparar created_at de novas trilhas com instante capturado da operação; negativo com instante forjado |
| T2-R09 | Evento refund_closed e ponteiro comitavam sem qualquer F11 | Exigir prova e ponteiro do mesmo evento; compra/refund S2 reais: positivo, raiz errada e prova ausente negativos |
| T2-R10 | Nova F03 podia declarar series_revision200 num evento de revisão2 | Conferir proveniência da revisão das condições contra evento da operação; teste que comitava antes passou a recusar |
| T2-R11 | Advisor vigente recusou F13 com RLS habilitada e nenhuma política, embora grants já estivessem negados | Política privada false para papéis clientes, sem grant ou exceção nova no advisor; teste com SELECT experimental confirma negação e rollback do grant |
| T2-R12 | Validação de condições rejeitou23514 para forecast_minor textual canônico de override, por tratar JSON tipado de coluna e JSON de Money como o mesmo formato | Separar representações: coluna bigint continua tipada; override monetário exige texto decimal canônico, sem conversão por Number; regressões positiva/negativa e reinstalação registradas abaixo |

As correções acrescentam integridade de planejamento, não lançamentos financeiros.
Não representam contratos novos de C01–C14. Para cada recusa de conjunto, o teste
espera erro no COMMIT e verifica rollback quando pertinente; não trata retorno
provisório como sucesso. Sem redução de asserts/skips/aumento de timeout.

Falhas de teste separadas de defeitos SQL: TRUNCATE antes de pendências diferidas
retornava55006 antes da guarda; passou a ser exercitado após COMMIT, mantendo
23514 esperado. Fixtures de versão nova precisavam inserir F03 antes de F05 por
FK imediata; ordem corrigida sem tornar FK permissiva. Um ordinal bigint máximo
decodificado por JSON.parse era arredondado no helper de teste: o negativo de
imagem usa inteiro representável, e o máximo9223372036854775807 é testado por
parâmetro SQL textual direto. Não se alterou o produto para acomodar esses erros.
O teste de catálogo S0 tinha uma lista fechada de26 tabelas públicas. A primeira
integral terminou219/220 por não incluir as12 S4; os50 testes T2 passaram.
A lista foi ampliada pelos12 nomes explícitos, mantendo igualdade exata, todos
os nomes anteriores e todas as asserções RLS/search_path/ACL. Nova integral
220/220 passou antes das últimas correções R10/R11; não usar essa contagem
intermediária como aprovação da versão final.

### Lacunas do WIP: destino de cada garantia

| Lacuna anterior | Evidência/encaminhamento atual |
| --- | --- |
| Ambiente/porta e instalação | Superada pelo transporte autorizado, validação de alvo e reset real nas portas novas |
| F04.1 e domínio/pausas | Implementados no helper privado e guardas; mensal31, anual29/02, semanal com início anterior à âncora, fim exclusivo intermediário e extremos civis comparados com oráculos/T1 |
| Protegidas/cortes/versões | F06 nominal/K/applied_version imutáveis; domínio original separado do corte livre. Teste de natureza nova nas faixas conserva versão antiga da protegida; sobreposição é recusada |
| JSON de condições e referências | Fechamento de chaves existente + tipos/valores/referências no mesmo espaço adicionados. Payloads públicos fechados por comando/normalização integral pertencem a T3 |
| Eventos/projeções | Antes/depois completos e autoria/instante/scope/espécie/footprint coerentes verificados. Intenção financeira integral, confirmações de fornecedor e eficácia de evidências pertencem a T3/T5 |
| Matriz de conjunto | Orfandade, alias, capacidade individual, liberações, recibo divergente, evento divergente, imagens, manifesto antigo, guarda antecipada, grant acidental, rollback e visão integral exercitados |

F05 de mesma PK pode ser revisada por UPDATE planejado antes/depois. DELETE
planejado é aceito apenas com after=null; substituir por outra PK usa DELETE e
INSERT distintos. A forma descrita no desenho proposto de DELETE+INSERT da
MESMA PK não está implementada pelo plano de uma imagem por PK; T3 deve usar
UPDATE equivalente (encaminhamento técnico para revisão T3, não nova aprovação
do proprietário) ou submeter extensão de passos do plano se demonstrar que
é indispensável. Não se expôs caminho permissivo nem se alterou a semântica
funcional de vigências/protegidas para simular esse suporte.

### Dependências T3/T5 e riscos remanescentes

- C01–C14 deverão autenticar/revisar, construir planos fechados, confirmar intenção
  e serializar UUID/replay com comparação integral. Recibo F12/F13 não é RPC de
  recuperação implementada. Aritmética civil/validação não materializa consultas.
  A igualdade result/expected_receipt já é conferida; o schema público Receipt
  final e suas listas/IDs/revisões por comando ainda não existem e deverão ser
  ligados ao conjunto efetivamente gravado em T3. Não expor wrappers antes de
  fechar conjuntamente construtores e guardas desse contrato público.
- Efetividade de S1-D/S2/S3, origens antigas ainda ligadas, C0/C1 e locks financeiros
  L00–L09 são fechamento futuro. Helpers/guardas T2 não chamam/ editam writers antigos, não adquirem
  lock financeiro depois do mutex S4 e não persistem E. Fixtures usam RPCs
  anteriores para gerar fatos fictícios, sem modificar suas implementações.
  FKs não exigem efetividade
  eterna. Correção/undo posterior deverá alterar resultado derivado, não histórico.
  financial_dependencies é armazenado como objeto privado, mas seu conteúdo
  financeiro/C0/C1 ainda não é validado por estes helpers estruturais. Não confundir
  presença do campo com prova de locks, snapshot ou elegibilidade de comando.
- E0 de dispensa, abatimento positivo, excesso revisado, elegibilidade atual e
  LF-02 integral sem ambiguidade ainda exigem T3/T5. F11 prova relações estruturais;
  não prova sozinha soma líquida/efetividade/aplicabilidade/obrigação encerrada.
- AT-01: uma espera real no mutex S4 e releitura de imagem obsoleta são testadas;
  não são as duas ordens de interleaving com cada writer financeiro. KEY SHARE
  implícito de FK e a ordem antiga não foram modificados. Não declarar ausência
  geral de deadlock/write skew ou segurança de snapshots de comandos inexistentes.
- AT-06: ACL/RLS/visão integral/manifesto/COMMIT têm provas físicas nesta fatia;
  autorizações, construtores de plano, replay HTTP e escopo dos comandos futuros
  ainda precisam ser provados. DBA que desabilita mecanismos está fora do modelo.
- Plano atual é array de imagens, com lookup por linha e custo potencial quadrático
  em planos grandes. Validação da série lê versões/slots afetados. Sem benchmark
  de calendário ou escala S4, sem cache financeiro/GUC, sem promessa de cumprir
 8s em toda carga futura. T3/PG16 deverão limitar/medir footprints antes de ampliar
  volume; não aumentar timeout nem copiar otimizações S3 por hipótese.
- Os87 aceites integrais e os16 grupos PostgreSQL completos não foram aprovados
  por estes recortes físicos. Não iniciar T3 automaticamente.

### Validações de encerramento efetivamente executadas

| Verificação | Resultado |
| --- | --- |
| Instalação final via reset protegido | Aprovada;26 migrations/13 tabelas novas;22,85s incluindo reset/restart e S0–S4, não benchmark isolado de S4 |
| `npm run check` | Aprovado; lint/tipagem e180/180 domínio, zero falhas/skips |
| SQL original S0 | Aprovado, termina em ROLLBACK |
| `npm run test:db` final |224/224 em185,55s;170 anteriores/destino +54 T2, zero falhas/skips |
| PG06/PG12/PG13 aplicáveis |54 casos distintos:6 marcados PG06,48 PG12,5 PG13; números se sobrepõem, não somar como casos exclusivos |
| `npm run db:lint` | Aprovado |
| `npm run db:advisors` |81 achados, nenhum bloqueante pelo verificador estrito vigente; nenhuma exceção nova |
| `npm run web:typecheck` | Aprovado |
| `npm run web:test` |63/63 em7,33s |
| `npm run web:local:build` / bundle | Aprovado; mesma aplicação ConnectedApp-CNY-eiEX.js, chave administrativa ausente |
| `npm run web:e2e:auth` |120/120 em9,2min, Chromium60/60 e WebKit60/60; uma integral nesta retomada, sem retries/skips/timeout maior |
| `npm run db:stop` | Aprovado ao encerrar; volume preservado |

Escopo temporal da prova Auth: executada depois da instalação física, R10/R11
e da regressão222/222, antes do último ajuste privado R12. Depois de R12 houve
nova instalação limpa,224/224 SQL/API e qualidade/build novamente aprovados.
R12 só é invocado nas entidades S4, que ainda não têm comandos/frontend; não
altera nenhum caminho Auth/S0–S3 exercitado. Não houve segunda integral Auth
apenas para repetir os mesmos fluxos. Não alegar E2E de comando S4 inexistente.
O cenário de correção WebKit passou5,8s; as ocorrências históricas de browser
continuam inconclusivas, não corrigidas nem apagadas por este resultado.

Os54 casos incluem COMMIT real positivo, rollback sem resíduos, RLS A/B nos
dois sentidos (com linhas positivas, inclusive alocações/liberações/provas),
anon/DML negado, owner/ACL reais, funções inacessíveis, manifesto antigo/extra,
imagens/recibo/evento divergentes, grant experimental de negócio e privado,
guarda antecipada, direção fixa/protegidas, pares N→1 e capacidade, tipo/refund
S2 e erro de revisão após espera advisory observada em pg_stat_activity.
Fixtures não implementam nem expõem C01–C14; schemas/autorizações de comando,
integração financeira concorrente e replay HTTP S4 não foram executados.

Regressões antigas preservadas incluem RLS/HTTP real A/B/anônimo, cadeia de
correções/reconciliações, concorrência nas duas ordens, falha diferida no COMMIT,
Panorama equivalente e lotes500. Na final: desfazer500+COMMIT com histórico
0/100/500/1000 levou1328/1891/986/985ms; confirmação HTTP500+COMMIT1264ms e
desfazer financeiro HTTP5001164ms. São amostras locais, não garantia de latência.
Testes T2 têm timeout de instrução8s; catálogo confirma authenticated8s e anon3s
inalterados. Tempos por teste incluem conexão/fixtures e não isolam custo da
guarda; nenhum benchmark completo de calendário ou escala S4 foi executado.
Na final, casos T2 completos levaram78,81–402,65ms cada, incluindo preparação;
não apresentar esse intervalo como tempo isolado do trigger.

Falhas intermediárias foram preservadas nos diagnósticos locais:42601 na
instalação, teste mascarado por55006, catálogo219/220, advisor1 bloqueio e
contraexemplos de integridade. Os testes monetários R12 terminaram52/54 na
definição anterior e passaram após correção. Não se substituíram esses resultados
por alegação retroativa de aprovação. Não publicar logs/artefatos Auth.

### Gates finais e próximos passos

1. **Transporte: APROVADO.** Quatro cherry-picks com -x, sem conflitos,
   destino/volume protegidos, WIP preservado e ressalvas aceitas mantidas.
2. **Infraestrutura T2: APTA PARA REVISÃO LOCAL.** Migrations instaláveis,
  13 tabelas fechadas, constraints/ACL/guardas aplicáveis comprovadas, regressões
   aprovadas e nenhuma regressão financeira observada. Não significa S4-A pronta.
3. **Prontidão T3: RECOMENDÁVEL SOLICITAR AUTORIZAÇÃO**, após revisão desta entrega.
   A autorização futura deve cobrir construtores fechados, schemas de pedido/
   Receipt e guardas correspondentes, locks/releituras/efetividade e replay,
   com provas T3/T5 antes de expor comandos. Não iniciar por consequência do gate.

Não há nova decisão funcional aprovada ou alterada nesta retomada. O uso de
UPDATE planejado em F05 de mesma PK e os contratos físicos de comandos futuros
permanecem encaminhamentos técnicos para a revisão seguinte. AT-01/AT-06
continuam com severidades históricas e comprovação parcial, sem afirmar segurança
empírica completa, ausência de deadlock ou desempenho irrestrito.

Commits de correção: f3a76a1 (compilação/primeira prova) e0a78e90 (invariantes,
ACL e regressões adversariais). Documentação em commit separado após conferência.
Portas e T2 permanecem somente locais; manutenção original preservada em40830db.
Nenhum push, PR, merge, deploy, banco remoto ou início de T3 realizado.

Conferência final: UTF-8 e referências locais válidos, diff --check aprovado,
87/87 critérios integrais ainda NE,64 capturas idênticas à main. Somente duas
migrations novas no diff contra main; nenhuma migration histórica, domínio T1
ou dependência alterada. Quatro helpers diagnósticos temporários desta execução
foram removidos; logs sanitizados ignorados preservam evidências, sem arquivo
de .supabase rastreado ou hook em apps. Stack parada, volume preservado e nenhum
container em execução. Documentação vigente em AGENTS, estado e índice atualizada.

## Auditoria adversarial final —29/10/2026

Continuação autorizada em `feat/s4a-t2-integridade`, partindo de8ce9a75;
base/main permanece f60a03e. Resultado independente e reproduções em
[S4A_T2_AUDITORIA_FINAL.md](S4A_T2_AUDITORIA_FINAL.md).

Foram reproduzidos e corrigidos três defeitos P2 da guarda de conjunto:
primeira materialização com versão fora de F05 (AF-01), meio de pagamento
incompatível com evidências correntes/anteriores (AF-02) e prova nova de refund
apontando para alocação já liberada (AF-03). Não havia exploração cliente
demonstrada, pois DML/EXECUTE continuam fechados. Correções em cb84381,
sem alteração financeira S0–S3 ou mudança da PK/modelo F05.

F05 foi testada com UPDATE de mesma PK + INSERT de faixa prospectiva,
segunda conexão vendo somente estados confirmados, histórico before/after e
slot protegido idêntico. DELETE que deixa buraco falha no COMMIT e faz rollback;
DELETE/INSERT não substitui um UPDATE no plano. A pendência anterior de mesma
PK fica resolvida neste recorte físico, sem redesenho nem criação de C02/C03.

Regressão final SQL/API233/233:170 anteriores +63 T2 distintos. Os nove novos
casos acrescentam cobertura de F05, meio, prova liberada, disputa concorrente
de origem, ACL/BYPASSRLS/identidade e formatos/limite monetário textual.
PG06:7, PG12:56 e PG13:6 rótulos sobrepostos, não69 testes independentes.
Domínio180/180, componentes63/63, check, tipagens, build/bundle, SQL S0,
lint SQL e advisors81/nenhum bloqueante aprovados. Instalação limpa repetida
após correções, com destino descartável comprovado e sem outra sessão ativa.

Owner postgres não-superuser/BYPASSRLS tem visão integral; service_role não
ganha acesso por isso, pois ACL S4 foi revogada. PUBLIC sem EXECUTE nas funções
recurrence, schema private somente owner, nenhuma sequence nova. Guardas não
dependem das linhas visíveis ao JWT no COMMIT. Os novos testes confirmam autoria
ausente/incompatível recusada mesmo executando como técnico.

Amostras limitadas de10/50/150 faixas: manifesto10,61/18,07/51,59ms;
COMMIT23,60/21,38/42,80ms. Não são benchmark completo; o risco de planos array
e série histórica extensa continua. Sem alteração do limite8s ou de índices.

Auth integral final:120/120 em10,1min, no commit cb84381,29/10 das08:28 às08:38
(America/Fortaleza), após o último ajuste monetário e as correções desta auditoria.
Chromium60/60 e WebKit60/60, sem falhas/skips/retries; correção sucessiva WebKit
em6,8s. Uma execução integral adicional fecha a lacuna temporal, sem declarar
corrigidas as intermitências históricas. Catálogo final confirmou13 tabelas,
129 constraints,39 índices,27 triggers,9 funções e13 políticas; timeouts8s/3s
preservados. Stack encerrada, volume e64 capturas preservados, helpers temporários
removidos, nenhum arquivo de diagnóstico rastreado.

Gates da auditoria: **A físico APTO; B segurança APTO no recorte T2 fechado;
C compatibilidade APTO COM RESSALVAS históricas; D PR RECOMENDÁVEL** mediante
autorização posterior. AT-01/AT-06 continuam parciais; construtores/receipt
semântico, efetividade e locks financeiros com S0–S3 são dependências T3/T5.
Os87 aceites integrais continuam NE. Publicação recomendada: manutenção primeiro,
depois integração de base T2 com autorização específica e conferência do diff;
cherry-picks não tornam automaticamente a manutenção ancestral da T2.
Nenhum push/PR/merge/deploy ou início de T3 nesta auditoria.
## Reconstrução pós-PR16 —29/10/2026

Checkpoint operacional novo; as execuções históricas acima continuam vinculadas
aos seus SHAs originais. Não foram reatribuídas à nova branch.

- Merge do PR #16/main remota conferida após fetch:
  `35ce91eacc959f7b27c329b970d7e1fc9ff9b54c`, com pais f60a03e e40830db.
- Branch original `feat/s4a-t2-integridade` preservada integralmente em
  `6163fae512f021b8cf9050a4dc9f8485d57c4413`, sem rebase, merge ou alteração de ref.
- Branch nova `feat/s4a-t2-integridade-pr`, criada diretamente dessa main,
  sem upstream de publicação e sem executar merge/rebase/cherry-pick.
- Método: inspeção do diff **direto entre duas árvores**, `git diff origin/main
  feat/s4a-t2-integridade`, e aplicação do patch binário desse delta, conferido
  antes com git apply --check. Não se usou diff de três pontos para seleção.
- Commit de reconstrução: `c4baf9abc1d4280788dd4d7adae1e86d30a695d9`.
  Sua árvore completa é idêntica à original6163fae, agora com35ce91e como ancestral.
  Os quatro cherry-picks antigos de portas não foram reaplicados.

### Delta líquido transportado

Nove arquivos, sem remoções:

1. `AGENTS.md` — estado/autorização T2, preservando o complemento de portas.
2. `docs/ESTADO_ATUAL.md` — checkpoints T2 adicionados, histórico main preservado.
3. `docs/INDICE_DOCUMENTACAO.md` — duas entradas T2, sem retirar manutenção.
4. `docs/S4A_T2_RELATORIO_INTEGRIDADE.md` — relatório e histórico original.
5. `docs/S4A_T2_AUDITORIA_FINAL.md` — auditoria e evidências anteriores.
6. `supabase/migrations/20261028215315_s4a_recurrence_infrastructure.sql`.
7. `supabase/migrations/20261028215426_s4a_recurrence_guards.sql`.
8. `supabase/tests/recurrence-infrastructure.test.mjs` —63 físicos originais.
9. `supabase/tests/foundation.test.mjs` — catálogo aditivo S4, asserts antigos intactos.

Os dois SQLs permanecem byte a byte iguais aos blobs originais e em LF.
Os testes têm os mesmos blobs Git; CRLF de checkout Windows não foi confundido
com mudança de código. PKs, FKs, ACL/RLS, guards, dinheiro e correções AF-01/02/03
não receberam edição nesta reconstrução. Nenhum writer/migration S0–S3 mudou.
Nenhum diagnóstico de `.supabase` foi copiado para a branch.

Após o transporte exato, somente quatro Markdown recebem diferenças intencionais
contra6163fae: este relatório, auditoria final, estado e AGENTS, para registrar
base/branch/resultados novos e substituir a orientação operacional antiga de
publicação pela preparação atual. O índice e toda a implementação permanecem
iguais à árvore original. Configuração, harness, allowlist, testes de portas/UI,
dependências e64 capturas são herdados da main; não integram o delta deste PR.

### Referências aos commits originais

| Grupo da branch original | SHAs e tratamento |
| --- | --- |
| WIP/diagnóstico inicial T2 |78229cd,559be7a,7f7603a; históricos preservados no relatório, sem recriar os commits |
| Cherry-picks antigos da manutenção |e613f8c,ccfe782,73076d7,52ad0a4; efeitos já na main pelo PR16, excluídos do transporte líquido |
| Correções de infraestrutura |f3a76a1,0a78e90,cb84381; conteúdo final preservado integralmente |
| Relatórios/auditoria |8ce9a75,6163fae; evidências e bases originais mantidas |

### Nova validação local

Alvo verificado antes do reset: Docker Financeiro/projeto/label/volume esperados,
host127.0.0.1 e binding15422; PostgreSQL17.11,353 usuários fictícios e nenhum
e-mail fora dos domínios de fixtures verificados, nenhuma outra sessão cliente
ativa. Volume descartável autorizado, sem operação/dado real a preservar.
Reset protegido aprovado. Nova execução no commit de transporte
`c4baf9abc1d4280788dd4d7adae1e86d30a695d9`; somente os quatro Markdown de
checkpoint foram editados durante as validações, sem mudança de código/SQL.

| Verificação repetida | Resultado desta reconstrução |
| --- | --- |
| Reinstalação desde S0 | Reset protegido aprovado; duas migrations T2 aplicadas na ordem, sem edição |
| Check / domínio | Lint e tipagem aprovados,180/180, zero falhas/skips |
| SQL S0 | Aprovado, ROLLBACK final |
| SQL/API integral |233/233 em237,98s;170 anteriores/destino +63 T2, zero falhas/skips |
| PG06/PG12/PG13 físicos |63 casos distintos preservados;7/56/6 rótulos sobrepostos, não69 testes independentes |
| Web typecheck / componentes | Aprovados;63/63 em14 arquivos |
| Build autenticado / bundle | Aprovados; configuração pública presente, chave administrativa ausente |
| SQL lint | Aprovado |
| Advisors oficiais |81 achados, nenhum bloqueante pelo verificador vigente, nenhuma exceção nova |
| Auth integral Chromium/WebKit |120/120 em11,4min; Chromium60/60 e WebKit60/60;11:45–11:56 de29/10 (America/Fortaleza), no código c4baf9a |
| Catálogo após regressões |26 migrations, incluindo ambas S4;13 tabelas,129 constraints,39 índices,27 triggers não internos,9 funções privadas e13 políticas |
| Roles/timeouts reais | Owner postgres: rolsuper=false, rolbypassrls=true; authenticated8s e anon3s preservados |
| Encerramento | db:stop aprovado, nenhum container ativo; volume preservado e64 PNGs históricos sem diff contra35ce91e |

Nenhum teste foi removido/alterado, nenhum skip/retry/timeout ampliado. O build
informou callbacks lentos de plugins Vite/Tailwind/worker, mas concluiu; não houve
alteração do bundler ou dependências para contornar a observação. As durações
são amostras locais, não benchmark ou prova de desempenho futuro S4.

Os63 físicos reexecutados cobrem catálogo/ownership e RLS A/B/anônimo,
ACL/EXECUTE privado, manifesto da transação/autor/plano, imagens e conjunto exato,
recibo/evento, guardas diferidas e rollback integral, F05/protegidas, origens/
ocupação N→1/capacidade, limites monetários, refund proofs e os três P2 corrigidos.
A prova concorrente interna S4 continua incluída; isso não substitui as futuras
operações T3 nem a corrida com efetividade financeira dos writers antigos T5.

Blobs Git dos SQLs, iguais na original e na reconstruída:

| Migration | Blob |
| --- | --- |
|20261028215315_s4a_recurrence_infrastructure.sql |b7b7e2d552d5ef67545a88ad5785348a9807f3f1 |
|20261028215426_s4a_recurrence_guards.sql |fe049997313d19c8bc7f2531274aa055455623fa |

AT-01/AT-06 continuam parciais; comandos, replay, locks financeiros/efetividade
e integração T3/T5 não decorrem da igualdade das árvores nem da instalação.
Os87 aceites integrais permanecem NE. Sem publicação ou início de T3.

Nenhum erro SQL ou falha de teste foi observado nesta repetição. Não se fez
correção de produto/SQL, retry, skip ou ampliação de timeout. O cenário WebKit
de correção sucessiva passou7,0s; não houve ERR_NO_BUFFER_SPACE. Uma execução
integral verde não determina a causa dos dois eventos históricos, que continuam
inconclusivos e aceitos como ressalva operacional, sem alegação de correção.

Conferência final: comparação de dois e de três pontos com a nova base retorna
os mesmos nove caminhos T2; nenhum arquivo de portas/harness/frontend no diff.
Diferenças contra a original6163fae restritas aos quatro Markdown declarados,
sem alteração dos blobs de implementação/testes. UTF-8, referências locais,
LF dos SQL, diff --check e pesquisa de padrões reconhecíveis de segredo aprovados.
Os quatro helpers locais desta rodada foram removidos, nenhum diagnóstico de
`.supabase` rastreado; logs sanitizados ficam ignorados, fora da entrega.

### Gates desta reconstrução

| Gate | Parecer | Limite |
| --- | --- | --- |
| A — Reconstrução | **APROVADO** | Base35ce91e ancestral, original6163fae preservada, delta líquido sem duplicação de PR16 |
| B — Integridade/regressões T2 | **APROVADO COM RESSALVAS** | Instalação/catálogo/63 físicos e regressões integrais aprovados; permanecem as intermitências históricas inconclusivas e as provas futuras T3/T5 |
| C — Publicação de PR Draft | **RECOMENDÁVEL** | Solicitar autorização específica para publicar somente a nova branch; nenhum push/PR executado aqui |

Próximo checkpoint: revisão do delta de nove arquivos e autorização de publicação
Draft da branch `feat/s4a-t2-integridade-pr` contra main. Não transportar commits
antigos de portas nem reescrever a original. T3 exige revisão/autorização própria;
AT-01/AT-06 continuam parciais, sem comprovação completa de efetividade, locks
financeiros/replay por comandos ou desempenho de grandes footprints.
