# M5 — inventário da base incorporada

## Perfil de exportação auditado

O inventário de datasets permanece fechado. Snapshot/pacote v2 adiciona
`dataset_schema`, com tipo PostgreSQL e codificação de todas as colunas;
colunas ausentes/desconhecidas impedem a declaração de completude. JSONB
histórico é exportado como texto JSON exato, preservando centavos maiores que
o inteiro seguro JavaScript. Essa representação não transforma valores
derivados em fatos financeiros novos. Documentos JSON com chaves de credenciais
proibidas são recusados antes da entrega.

Backup e exportação pessoal possuem escopos distintos: o restore compara as
18 tabelas Auth persistentes em ambiente isolado; a exportação pessoal não
inclui senhas, sessões, tokens ou credenciais. Dados transitórios de sessão
não podem voltar a autorizar acesso após restauração.

Base519f43a,55 migrations.59 tabelas public/private verificadas no PostgreSQL local.
Dados auth são projetados explicitamente; segredos e sessões não fazem parte do pacote.

|Tabela|Escopo|Tratamento|
|---|---|---|
|`private.card_validation_cache`|técnico|Excluído: cache derivado/transitório|
|`private.central_operation_manifests`|space_id|Registro próprio e histórico autorizados|
|`private.central_origin_claims`|space_id|Registro próprio e histórico autorizados|
|`private.import_date_validation_cache`|space_id|Excluído: cache derivado/transitório|
|`private.planning_manifests`|space_id|Registro próprio e histórico autorizados|
|`private.recurrence_operation_manifests`|space_id|Registro próprio e histórico autorizados|
|`private.user_experience_preference_receipts`|user_id|Registro próprio e histórico autorizados|
|`private.user_experience_preferences`|user_id|Registro próprio e histórico autorizados|
|`public.accounts`|space_id|Registro próprio e histórico autorizados|
|`public.card_classifications`|space_id|Registro próprio e histórico autorizados|
|`public.card_credit_audits`|space_id|Registro próprio e histórico autorizados|
|`public.card_cycle_versions`|space_id|Registro próprio e histórico autorizados|
|`public.card_invoices`|space_id|Registro próprio e histórico autorizados|
|`public.card_items`|space_id|Registro próprio e histórico autorizados|
|`public.card_operations`|space_id|Registro próprio e histórico autorizados|
|`public.card_settings`|space_id|Registro próprio e histórico autorizados|
|`public.card_transactions`|space_id|Registro próprio e histórico autorizados|
|`public.categories`|space_id|Registro próprio e histórico autorizados|
|`public.central_events`|space_id|Registro próprio e histórico autorizados|
|`public.central_operation_receipts`|space_id|Registro próprio e histórico autorizados|
|`public.central_reminder_preferences`|space_id|Registro próprio e histórico autorizados|
|`public.central_reminder_states`|space_id|Registro próprio e histórico autorizados|
|`public.central_space_heads`|space_id|Registro próprio e histórico autorizados|
|`public.classification_rule_versions`|space_id|Registro próprio e histórico autorizados|
|`public.credit_cards`|space_id|Registro próprio e histórico autorizados|
|`public.financial_spaces`|id próprio|Registro próprio e histórico autorizados|
|`public.import_batches`|space_id|Registro próprio e histórico autorizados|
|`public.import_claim_reconciliations`|space_id|Registro próprio e histórico autorizados|
|`public.import_claims`|space_id|Registro próprio e histórico autorizados|
|`public.import_rows`|space_id|Registro próprio e histórico autorizados|
|`public.import_undos`|space_id|Registro próprio e histórico autorizados|
|`public.journal_entries`|space_id|Registro próprio e histórico autorizados|
|`public.journal_lines`|space_id|Registro próprio e histórico autorizados|
|`public.line_category_events`|space_id|Registro próprio e histórico autorizados|
|`public.memberships`|space_id|Registro próprio e histórico autorizados|
|`public.payable_allocation_releases`|space_id|Registro próprio e histórico autorizados|
|`public.payable_allocations`|space_id|Registro próprio e histórico autorizados|
|`public.payable_obligations`|space_id|Registro próprio e histórico autorizados|
|`public.payable_refund_proofs`|space_id|Registro próprio e histórico autorizados|
|`public.personal_corrections`|space_id|Registro próprio e histórico autorizados|
|`public.personal_operation_receipts`|space_id|Registro próprio e histórico autorizados|
|`public.personal_space_bootstraps`|space_id|Registro próprio e histórico autorizados|
|`public.planning_events`|space_id|Registro próprio e histórico autorizados|
|`public.planning_heads`|space_id|Registro próprio e histórico autorizados|
|`public.planning_receipts`|space_id|Registro próprio e histórico autorizados|
|`public.planning_resources`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_allocation_releases`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_allocations`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_events`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_occurrences`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_operation_receipts`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_origins`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_refund_proofs`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_segments`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_series`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_space_heads`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_version_ranges`|space_id|Registro próprio e histórico autorizados|
|`public.recurrence_versions`|space_id|Registro próprio e histórico autorizados|
|`public.technical_accounts`|space_id|Registro próprio e histórico autorizados|

A migration M5 congela também o fingerprint de colunas/tipos. Uma tabela/coluna
nova ou removida exige classificação explícita; exportação falha fechada até isso.
Pacotes M5 não exportam recursivamente snapshots anteriores: somente protocolos
próprios sem o corpo, enquanto a tabela de catálogo não é dado pessoal.
Exclusão real, expurgo e backups externos continuam bloqueados pelos gates próprios.

## Metadados acrescentados pela M5

|Estrutura privada|Conteúdo e finalidade|Exposição no pacote|
|---|---|---|
|m5_export_catalog|Nomes/fingerprints de schema e classificação explícita|Não é dado pessoal; controla completude|
|m5_privacy_requests|Protocolo,ator,escopo,snapshot,expiração/revogação/hold|Somente protocolos próprios,sem recursão de snapshots|
|m5_pilot_control|Modo local,suspensão e revisão|Excluído:controle operacional|
|m5_invitations|E-mail fictício,hash do token,prazo e uso|Projeção própria sem hash/token|
|m5_participants|Identidade,convite,estado,revisão e revogação|Projeção própria; nenhum participante alheio|
|m5_retention_settings|Janelas provisórias,hold e revisão jurídica falsa|Excluído:política operacional|
|m5_control_receipts|UUID,payload técnico fechado e recibo administrativo|Excluído:controle operacional,sem campos financeiros|
|m5_incidents|Código,classificação,estado,hold e revisão|Excluído:registro restrito de incidente|
|m5_incident_events|Histórico técnico imutável dos incidentes|Excluído:registro restrito de incidente|

Total final68tabelas public/private. Sete metadados novos são classificados no
catálogo com exclusão explícita;catálogo e requests têm tratamento próprio.
57datasets financeiros/de preferências continuam canônicos,9exclusões
de catálogo são informadas no pacote. auth.users fornece somente projeção
própria de identidade; schemas Auth e metadados secretos não são exportados
integralmente ao titular. Não há objetos/arquivos originais de importação
persistidos nesta implementação. O backup sintético é outro contrato e inclui
dados de autenticação necessários cifrados,sem senhas de roles e sem sessões
transitórias restauráveis. Inventário de configurações/segredos é separado.

## Integração Muse (WhatsApp) — 06/12/2026

|Estrutura privada|Conteúdo e finalidade|Exposição no pacote|
|---|---|---|
|integration_clients|Rótulo, conta padrão, leitura aceita (versão e data), permissões extras, uso e revogação da chave|Exportada por user_id|
|integration_movements|Qual chave criou cada lançamento, para limitar correções aos lançamentos dela|Exportada por space_id|
|integration_secrets|SHA-256 da chave|Excluída: material de credencial|
|integration_usage|Contagem de pedidos por chave e minuto, por 2 dias|Excluída: controle operacional|

**Destinatário externo:** a Meta, como operadora do Muse, recebe o que a pessoa escreve ao assistente e as respostas da API:
nomes de categorias e contas, o lançamento criado e, só com a leitura ligada (`leitura-v1`), data, tipo, valor, descrição e
categoria dos lançamentos do período pedido. Em `possible_duplicate`, data, descrição, valor e categoria de até 3 lançamentos
parecidos. Saldos não são enviados. O Financeiro não controla a retenção desses dados na Meta.
Revisão jurídica pendente.

## Categorias editáveis — 06/12/2026

|Estrutura privada|Conteúdo e finalidade|Exposição no pacote|
|---|---|---|
|category_events|Renomeações e reativações de categoria: nome anterior, nome novo, autor e data|Exportada por space_id|
