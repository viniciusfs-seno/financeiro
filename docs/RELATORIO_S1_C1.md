# S1-C / C1 — Fundação SQL e testes locais

Referência: **15/10/2026**, branch `feat/s1-c1-base-sql`, criada da `main`
`2ee8175` após o proprietário incorporar o planejamento PR #6 e autorizar
**exclusivamente C1**. Não é encerramento da S1-C nem autorização para C2.

## Entrega efetiva

Três migrations aditivas, sem editar as migrations S0/S1-B:

- `20261015030000_s1c_operation_model.sql`: categorias, eventos de classificação,
  recibos, RLS/grants, índices/FKs de mesmo espaço e `UNIQUE(space_id,id)` em
  `journal_lines`; proteções de imutabilidade e serialização.
- `20261015031000_s1c_personal_operations.sql`: cinco RPCs mutantes, helpers privados
  e consulta de recuperação `SECURITY INVOKER`.
- `20261015032000_s1c_receipt_integrity.sql`: checks diferidos que conferem a
  correspondência entre pedido, evento, conta e revisão. Classificação órfã é recusada.

RPCs de escrita implementadas, com as assinaturas do contrato aprovado:

| RPC | Efeito transacional |
| --- | --- |
| `create_personal_asset_account(uuid,text,text,date)` | Conta asset BRL + abertura S0 opcional + recibo; zero não cria evento e conserva data no pedido |
| `post_personal_movement(uuid,text,uuid,uuid,text,date,text,uuid)` | Receita/despesa/transferência via S0 + classificação inicial quando aplicável + recibo |
| `create_personal_category(uuid,text,text)` | Categoria própria sem seed e recibo |
| `archive_personal_category(uuid,uuid)` | Arquivo terminal e recibo; referências históricas preservadas |
| `classify_personal_movement(uuid,uuid,uuid,text,text)` | Nova revisão com motivo/CAS e recibo, sem alterar diário |

As mutações autenticam `auth.uid()` e exigem o vínculo pessoal S1-B `ready`,
incluindo proprietário/membership. Não recebem espaço ou autor do cliente.
Novas tabelas concedem somente SELECT sob RLS ao autenticado; anon não possui
grants. Funções privadas não têm EXECUTE pelos papéis API. `search_path=''`,
referências qualificadas e nenhum SQL dinâmico nas funções de produção.

Categoria não contém dinheiro nem cria conta contábil: receitas/despesas usam os
mapeamentos técnicos S1-B. Nome único por espaço/tipo, `lower(btrim(name))`,
incluindo arquivadas, sem remover acentos. Sem renomeação, restauração, delete ou
catálogo automático. Reclassificação exige motivo e revisão esperada; no-op novo
é recusado. Evento ordinário legado sem trilha parte de revisão lógica zero.
A conta pode estar arquivada para reclassificar um fato, mas não para nova postagem.

Dinheiro de entrada é texto canônico de centavos, validado antes do cast bigint;
zero permitido somente na abertura. Limite S0 preservado. Não há bloqueio novo
por saldo insuficiente: ativo negativo continua possível. Datas novas são civis,
1900–9999 e até hoje no fuso validado do espaço. A RPC S0 continua aceitando seu
contrato original, inclusive datas futuras; saldos por corte permanecem derivados.

## Retornos e recuperação

As cinco escritas retornam JSONB com `version: 1`, `operation`, `request_id`,
`space_id`, `account_id`, `entry_id`, `category_id`, `classification_id`,
`revision` e `replayed`. Referências não aplicáveis são null. Revisão é **texto**;
IDs são UUIDs textuais. Não há saldo ou montante numérico JSON nesses retornos.
Mesmo UUID/pedido normalizado retorna os mesmos IDs, variando apenas `replayed`.
Replay precede revalidação de atividade, data atual e CAS; não reaplica classificação.
Conteúdo diferente, incluindo categoria, recebe `IDEMPOTENCY_CONFLICT`.

`get_personal_operation_receipt(p_operation text,p_request_id uuid)` é invoker:
retorna `{version:1,state:'found',result:...}` ou
`{version:1,state:'not_found'}` somente no próprio vínculo. Sem sessão/contexto
é erro. A consulta existe na C1 para provar recuperação independente da resposta
da escrita; a UI de recuperação ainda não foi implementada. Consulta pós-COMMIT
é testada, sem alegar simulação de perda de rede do navegador nesta etapa.

Não houve mudança no transporte dos saldos S1-B: somas SQL numeric são texto
antes do JSON. O teste HTTP C1 confirmou `9900000000000001` centavos exatos.
As futuras leituras S1-C devem também serializar linhas/impactos antes de JSON;
não usar o REST bruto de journal_lines para transportar montantes grandes ao app.

## Locks e compatibilidade S0

Ordem escrita também nos comentários da migration, antes do DDL:

1. Autorizar vínculo → advisory lock `(espaço, operação, UUID)` → replay.
2. Categoria `FOR SHARE` quando aplicável, com rechecagem após espera.
3. Contas `FOR SHARE` em ordem de UUID, como na S0.
4. Advisory lock `(espaço, chave financeira)` → recusar chave sem recibo → S0.
5. Advisory lock por linha para revisão → classificação → recibo.

Reclassificação usa pedido → categoria → linha; arquivo usa pedido → categoria
`FOR UPDATE`. Não se faz UPDATE no diário para obter lock de classificação.
Guardas de classificação seguem a mesma ordem categoria → linha.

O trigger BEFORE INSERT de journal_entries compartilha somente o lock financeiro,
restrito a `s1c:v1:`; autentica espaço/autor de chamadas API antes de bloquear.
Não adquire lock de pedido nem altera a assinatura/fingerprint S0. Se a S0 direta
ganha e confirma uma chave nova, o wrapper recusa `UNBOUND_IDEMPOTENCY_KEY`;
se ela reverte, o wrapper pode criar seu próprio fato. Se o wrapper confirma
primeiro, a S0 mantém o replay/conflito financeiro original. Nenhum evento legado
é adotado ou classificado silenciosamente por colisão.

Testes usam conexões reais e verificam `pg_stat_activity.wait_event_type='Lock'`
antes de liberar o vencedor. Cobrem as duas ordens S0×wrapper, rollback de ambos,
pedido divergente inclusive por categoria, CAS concorrente, arquivo de categoria
nas duas ordens, arquivo S0 de conta, transferências opostas, colisão de nome e
repetição simultânea das cinco escritas. Não houve aumento de timeout existente
nem remoção de regressão. Isso prova os cenários listados, não ausência universal
de deadlocks em transações SQL arbitrárias: `40P01`/`40001` conservam retry pelo mesmo UUID.

## Verificações executadas

Ambiente e ferramentas fixadas de [AMBIENTE_LOCAL_S0.md](AMBIENTE_LOCAL_S0.md)
e [AMBIENTE_LOCAL_S1_B.md](AMBIENTE_LOCAL_S1_B.md), sem novas dependências.
Somente stack descartável `financeiro-s0-test`, porta local 55422; nenhum projeto
hospedado, migração remota, dados reais ou serviço pago.

| Verificação local | Resultado |
| --- | --- |
| `npm run db:start` / `npm run db:reset` | Aprovados; todas as migrations reaplicadas desde zero no banco local |
| `npm run check` | Lint, tipagem do domínio e 11/11 testes aprovados |
| `npm run test:sql` | Suíte SQL S0 aprovada, termina em ROLLBACK |
| `npm run test:db` | 36/36 aprovados: 23 existentes + 13 C1 |
| Teste focado adicional de constraints diferidas | 1/1 aprovado após ampliar casos de recibo ligado ao evento errado e revisão órfã |
| `npm run db:lint` | Check oficial PL/pgSQL public/private aprovado, fail-on warning |
| `npm run db:advisors` | Aprovado após revisão exata; 15 achados: 8 INFO de índices e 7 WARN definer intencionais |
| `npm run web:typecheck` | Aprovado |
| `npm run web:test` | 15/15 aprovados |
| `npm run web:build` | Aprovado |
| `npm run web:e2e` | 17 aprovados e 1 skip intencional de captura duplicada no WebKit, Chromium/WebKit |
| `npm run web:local:build` | Aprovado, incluindo verificação de ausência de chave administrativa no bundle |
| `npm run web:e2e:auth` | 18/18 aprovados, Chromium/WebKit |
| Lint final / `git diff --check` / links Markdown locais | Aprovados; 54 links válidos nos documentos da entrega |

O primeiro reset revelou duas expressões CASE sem parênteses na sintaxe PL/pgSQL;
foram corrigidas antes da aplicação final aprovada. Os primeiros testes revelaram
problemas de preparação: comparação de fixtures com papéis diferentes, seleção
administrativa sem espaço e PATCH sem filtro. Corrigidos e testes repetidos.
O catálogo S0 foi ampliado para exigir RLS também nas três tabelas novas,
preservando as verificações de privilégios/search_path de todas as funções.

Injeção de falha cobre conta, cabeçalho, cada sinal de linha, classificação,
categoria/arquivo e recibo. Há falha diferida no COMMIT com verificação posterior
da ausência de sobras. Guardas recusam imutabilidade violada, FK entre espaços,
recibo com payload incompatível, revisão órfã e revisão vinculada ao evento errado.
As guardas diferidas não dependem do JWT vigente no COMMIT.

E2E demonstrativo executado antes do build local/Auth, sem disputa de preview na
porta 4173 e sem concorrer com a suíte SQL de concorrência. As capturas S1-A/B
regeneradas durante a regressão não entram no PR, pois não houve mudança visual.
O encerramento do preview demonstrativo produziu mensagem npm de processo
terminado; o comando Playwright encerrou com código 0 e nenhum teste falhou.

Jornada SQL validada: abertura R$ 1.000 → despesa R$ 35 = R$ 965 → receita R$ 200
→ transferência R$ 100 = contas R$ 1.065/R$ 100; consolidado R$ 1.165. Receita
R$ 200, despesa R$ 35, patrimônio de abertura R$ 1.000 e diário soma zero.
Reclassificar não muda nenhuma linha/valor/conta/data financeira.

## Revisão dos avisos oficiais

Cinco novas exceções `authenticated_security_definer_function_executable` foram
adicionadas a `scripts/local-db.mjs` **por nome e argumentos completos**, depois
dos testes SQL/HTTP. São as cinco escritas da tabela acima; duas exceções S0/S1-B
permanecem. Qualquer outra assinatura/erro de segurança continua bloqueante.

| RPC nova | Por que definer é necessário / controle verificado |
| --- | --- |
| Criar conta | Gravar abertura/recibo sem conceder INSERT no diário; vínculo próprio e transação única |
| Postar movimento | Gravar diário/classificação/recibo; resolve contrapartida no servidor e recusa IDs alheios/técnicos |
| Criar categoria | Clientes sem INSERT em metadados; tipo/nome/autoria e unicidade validados |
| Arquivar categoria | Clientes sem UPDATE; propriedade, estado e lock exclusivo conferidos |
| Reclassificar | Clientes sem INSERT na trilha; propriedade, elegibilidade, categoria, motivo e CAS conferidos |

Os INFO de índices variam conforme o histórico de uso do banco descartável;
mantê-los para FKs/integridade, sem removê-los por uma suíte pequena. Checks
oficiais não substituem a autorização funcional testada. Documentação primária
reconsultada nesta implementação: [locks PostgreSQL 17](https://www.postgresql.org/docs/17/explicit-locking.html),
[funções Supabase](https://supabase.com/docs/guides/database/functions) e
[RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Aceite e limites

| Critério C1 | Avaliação |
| --- | --- |
| Modelo aditivo sem saldos paralelos ou mudanças S0/S1-B | Atendido |
| Cinco escritas + recibo, atomicidade e replay | Atendido nos testes SQL/HTTP listados |
| RLS A/B/anon, contexto e grants privados | Atendido |
| Integridade de correspondência e revisão/CAS | Atendido |
| Corridas reais S0×S1-C e arquivo | Atendido nos cenários listados |
| Precisão monetária, corte e datas civis | Atendido nos testes SQL/HTTP; sem UI nova |
| Regressão frontend | Atendido: componentes/builds e ambas as suítes E2E aprovados |
| CI da implementação | Atendido no commit `70a178b`: quatro jobs aprovados; alterações posteriores são somente o registro documental dos resultados |

Os testes `*.test.mjs` entram automaticamente em `npm run test:db`, já executado
pelo job `database`. Nenhum job anterior foi retirado e não foi necessário mudar
o workflow. O [CI da implementação](https://github.com/viniciusfs-seno/financeiro/actions/runs/38680639664)
aprovou `core`, `database`, `web` e `first-use` no commit `70a178b` do
[PR #7](https://github.com/viniciusfs-seno/financeiro/pull/7). Novos pushes documentais
acionam novamente o workflow; conferir também os checks do HEAD antes do merge.

**C1 pronta para revisão e aceite**, com os limites abaixo. A aprovação do CI e
o aceite técnico C1 não encerram a S1-C inteira nem autorizam automaticamente C2.

Não implementados: telas C2–C4, leituras paginadas de categorias/histórico/detalhe,
recuperação no navegador, capturas de UI nova, E2E S1-C, compensação S1-D ou
resumos S1-E. Os fluxos conectados de Movimentações/Novo lançamento continuam
indisponíveis. Não houve persistência de rascunhos no browser nem mudança visual.
Uso financeiro real, beta, backup/restauração, exclusão/exportação e infraestrutura
hospedada continuam fora do aceite. Revisão/merge pertencem ao proprietário.
