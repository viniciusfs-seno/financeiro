# M3 — contrato técnico implementado localmente

04/11/2026. Deriva de D01-A–D11-A e dos cinco esclarecimentos aprovados em
[pacote funcional](S4_M3_PACOTE_APROVACAO.md). Não altera S0–Central. S4-B
continua sendo projeção; M3 reúne o produto de planejamento. Implementação
local em `feat/s4-m3-planejamento-integrado`, base main `ac82ffc` e pacote
documental `35fb6f8`. Autorização posterior permite publicação de um único Draft
após auditoria/regressão satisfatórias; não permite merge ou deploy.

## Transporte e dados próprios

Todas as RPCs abaixo são owner-only, derivando espaço/autor de Auth e onboarding.
`jsonb` preserva o tipo JSON original antes da validação; UUID é string válida,
data é civil real, dinheiro é string canônica de centavos sem sinal ou zeros
à esquerda. Limite monetário900000000000000; cálculo SQL numeric inteiro e
domínio bigint, nunca float. Inteiros como peso/horizonte são números JSON
inteiros, não strings. Objeto fechado recusa propriedades extras.

Quatro tabelas públicas: `planning_resources`, `planning_heads`,
`planning_events`, `planning_receipts`; manifesto `private.planning_manifests`.
RLS de leitura por owner; clientes sem DML, anon sem EXECUTE, helpers privados
sem EXECUTE para PUBLIC/anon/authenticated/service_role. Funções privilegiadas
usam search_path vazio e autorização explícita. Owner técnico com BYPASSRLS
não é substituto da ACL nem das guardas.

`planning_resources` é catálogo fechado de metadados, não outro ledger. Kind:

| Kind | Corpo fechado principal |
| --- | --- |
| policy | accounts UUID[], margin_minor, horizon_days1..366, limitado a12 meses civis |
| goal | name, target_minor positivo, deadline nullable, weight1..1000, minimum_minor, maximum_minor nullable, paused, project_id nullable, purchase_id nullable |
| reserve | goal_id, account_id, amount_minor, coverage[{identity,amount_minor}], consumptions[{origin,amount_minor}] append-only |
| proof | goal_id, entry_id de transferência própria, active; canonical_identity derivada |
| project | name, starts_on, ends_on, budget_minor, active |
| purchase/item | name, total_minor, entry_minor, entry_on, due_dates[], active, project_id nullable, real_origin nullable, target nullable, medium, card_id nullable; real_identity derivada |
| cost/tag | project_id, origin, active; canonical_identity derivada |

`item.total_minor=null` explicita desconhecido. Uma compra com valor conhecido
tem entrada menor que total e 1..120 parcelas positivas; à vista usa uma parcela.
As datas explícitas são a hipótese de caixa. UI gera datas mensais sem deriva
de âncora e as mostra na prévia; compras reais seguem exclusivamente S2.
Uma unidade de custo computável só pertence a um projeto; tags não somam.
Prova auxiliar é exclusiva entre metas; não aumenta reserva nem progresso.
Reserva pode coexistir com outras na mesma conta. Consumo exige saída bancária
efetiva ou liquidação real de fatura na conta-fonte e capacidade não reutilizada.
Pagamento de fatura serve para consumo de reserva, nunca como segundo custo.

## RPCs e fluxos

| RPC | Parâmetros |
| --- | --- |
| get_personal_planning_context | nenhum |
| preview_personal_planning_command | p_action text, p_resource_id jsonb nullable, p_kind text, p_body jsonb, p_expected jsonb, p_reason jsonb |
| mutate_personal_planning | p_request_id jsonb e os parâmetros da prévia, p_review jsonb |
| get_personal_financial_projection | p_query jsonb={}; base_on/horizon_on opcionais |
| get_personal_planning_resources | p_kind text, p_cursor jsonb=null, p_limit integer=20 |
| get_personal_planning_resource | p_resource_id jsonb |
| get_personal_planning_children | p_parent_id jsonb, p_kind text, p_cursor jsonb=null, p_limit integer=20 |
| suggest_personal_goal_distribution | p_scenario text=conservative |
| preview_personal_goal_distribution | p_account_id jsonb, p_suggestion jsonb, p_expected jsonb, p_reason jsonb |
| accept_personal_goal_distribution | p_request_id jsonb e parâmetros da prévia, p_review jsonb |
| simulate_personal_planned_purchase | p_purchase_id jsonb, p_from jsonb=null, p_to jsonb=null |
| get_personal_planning_receipt | p_request_id jsonb |
| get_personal_planning_history | p_resource_id jsonb, p_before jsonb=null, p_limit integer=20 |

Actions fechadas: save_policy, save_goal, save_project, save_purchase, save_item,
reserve, release, consume, proof, release_proof, assign_cost, release_cost, tag,
convert_purchase. Conversão mantém identidade de intenção/item imutável e única.
Não recebe SQL ou plano de escrita do cliente. Expected individual tem
space_revision/resource_revision como strings naturais; lote só space_revision.
Prévia retorna corpo normalizado, contexto, nomes, fingerprint e resumo de
cobertura. Recibo individual contém actor/event/resource/request, revisões,
corpo confirmado, horário, replayed e no_financial_writes. Lote contém changes.

UUID/payload ficam em memória no SessionDecisionHost existente; desconhecimento
de resposta mantém o pedido original. Replay autorizado precede a validação de
estado mutável; mesmo UUID divergente409/23505, idêntico mesmo recibo/IDs.
Consulta de recibo não substitui replay. Reload/logout podem perder a recuperação;
não há persistência financeira em URL/localStorage/sessionStorage.

## Transações, locks e prova de efeitos

READ COMMITTED: lock advisory do pedido → replay → contexto financeiro FOR SHARE
→ C0 → mutexes S2 por UUID → contas de ativos ordenadas FOR UPDATE → mutex S4
do espaço → mutex M3 → C1 e comparação integral da prévia, revisão/fingerprint/dia
→ manifesto privado construído no servidor → efeitos exatos → recibo → COMMIT.
FK KEY SHARE de novos lançamentos conflita com o lock das contas. Writers antigos
permanecem intactos; gasto legítimo posterior pode descobrir reserva já existente.
Deadlock/serialização/timeout não são sucesso; transporte deve recuperar o pedido
original. O limite SQL permanece8 s.

Guarda por linha confere transação/autor/espaço/chave/imagens antes/depois e
observação única. Guarda diferida confere conjunto exato, imagens finais,
eventos correspondentes, recibo e dependências financeiras. Aumento de reserva
reconfere curva conservadora final e caixa da conta. Mutação histórica/exclusão
é recusada. Não compor comandos M3/M1/Central numa transação. Fixtures técnicas
de corrupção de manifesto provam rollback, não autorização pública.

## Projeção, identidade e limites publicados

Base por contas selecionadas e corte civil; fluxos posteriores e vencidos
pendentes resolvidos por identidade. Conservador não inclui renda não recebida.
Estimado inclui renda futura qualificada; renda vencida não migra para hoje.
D prevalece sobre V qualificado; desconhecido/configuração/revisão impedem
disponibilidade completa. Saídas precedem receitas previstas no mesmo dia.
Menor ponto menos margem e reservas determina orçamento, não o saldo final.

M1/Central fornecem resíduos e validade; diário fornece caixa, S2 fornece
agenda real. Compra/custo integral não é somado ao pagamento da fatura.
Intenção pode substituir obrigação específica por target tipado. Realização
referenciada substitui hipótese; projeto exige atribuição do custo real antes.
Mudança posterior invalida representação, não adota outro fato silenciosamente.
Cobertura destinada libera reserva apenas na curva, sem write. Destinação fora
do projeto não permite afirmar financiamento completo desse projeto.

Distribuição usa mínimos obrigatórios, pesos inteiros, tetos/alvo remanescente,
maiores restos e UUID menor no empate. Residual permanece explícito. Aceitação
atômica só de sugestão conservadora recalculada; exploração estimada é condicional.
Todos os parâmetros financeiros reaparecem na prévia de decisão.

Limites técnicos, sempre com erro explícito em vez de truncamento:

- 100 contas;100 destinações/consumos por reserva;120 parcelas;99 reservas por lote.
- 5000 candidatos de recorrência,5000 avulsas/fluxos;1000 recursos históricos M3.
- Simulação: trabalho `(dias candidatos)*(fluxos+parcelas+1)` até20000.
- Página1..100; cursor amarrado a kind/parent/revisão/fingerprint/identidade.
- Fato S2 posterior ao corte: `FUTURE_CARD_FACT_REQUIRES_REPRESENTATION`.
- Intenção card sem agenda explícita: `CARD_INTENT_SCHEDULE_REQUIRED`.
- Target planejado com evidência futura: `PLANNED_TARGET_FUTURE_EVIDENCE`.

Esses três últimos cenários têm avaliação incompleta, nunca disponibilidade
inventada. Histórico é recomposto com condições atuais e fatos no corte, não
visão bitemporal “como se sabia”. Reservas históricas vêm de eventos próprios.
Fingerprint inclui histórico financeiro do espaço: custo de crescimento permanece
P3.500 séries/90 dias foi ensaio controlado, não garantia para qualquer combinação;
500 séries/12 meses excedem o orçamento e são recusadas. Ver medições no relatório.

As migrations corretivas de capacidade e cobertura sucedem as seis fundadoras,
sem reescrevê-las. O teto de1000 recursos é validado antes de novas decisões e
no trigger de inserção sob mutex do espaço; lote cruza o teto → rollback integral.
Leitura, edição e replay no teto continuam disponíveis. Registros antigos/inativos
também contam: não há expurgo automático de histórico.

Meta e projeto expõem revisão quando a reserva perde caixa efetivo na conta,
fica fora da liquidez escolhida ou sua prova de consumo perde validade. Isso
não zera o valor virtual nem bloqueia writers antigos; o projeto não afirma
financiamento completo com conta excluída. Derivação pertence ao banco.

Projeto mostra orçamento, bruto/refunds/líquido, custos planejados e financiamento
separados. Lacuna de valor, destinação divergente ou reserva descoberta resulta
em necessidade indeterminada, não zero. Orçamento mensal por categoria/rollover
seguem futuros. Categoria detalhada dos itens e agregação visual por categoria
ainda não são uma capacidade desta interface; itens individuais permanecem
identificados. Nenhum investimento, pagamento, compra ou transferência automática.

No contrato JSON, `funding_complete` qualifica a completude da avaliação de
financiamento; não significa que a necessidade é zero nem que houve pagamento.
O consumidor deve apresentar `known_funding_gap_minor` separadamente (inclusive
positivo). A interface atual faz essa separação; nomenclatura desse booleano
merece atenção em integrações futuras para não criar um selo indevido de quitação.

## Correção da auditoria independente —04/11/2026

Migration9 `20261104153622_s4b_m3_audit_coverage_and_realization.sql`,
migration10 `20261104160938_s4b_m3_required_active_references.sql` e
migration11 `20261104165456_s4b_m3_evidence_horizon.sql`, total53.
Saldo agregado positivo não reconcilia reserva descoberta em outra conta-fonte:
a disponibilidade permanece indeterminada até cobertura real ou decisão explícita
de liberação. Prova de consumo invalidada numa reserva ainda remanescente também
exige revisão, sem reconstituir valores. Liberar todo o remanescente permite nova
avaliação; a prova histórica continua inválida e visível, não é apagada.

Uma realização vinculada a item de projeto exige manter o custo computável ativo
no mesmo projeto/raiz. Sua liberação invalida a representação atual e a afirmação
de financiamento completo, preservando recibos/ledger. Reatribuição válida é
explícita. Ver reproduções em [auditoria](S4_M3_AUDITORIA_INDEPENDENTE.md).
Destinos obrigatórios não aceitam null: reserva exige meta e referência ativa
de prova/custo/tag exige meta/projeto autorizado. Referência antiga inválida
pode ser explicitamente liberada (active=false), preservando trilha e permitindo
nova associação legítima; a migration não altera dados existentes.
Evidência bancária posterior ao corte só substitui obrigação no horizonte se
seu fluxo financeiro estiver dentro de (B,H]. Se posterior a H, não pode apagar
a pressão de uma obrigação devida até H. Ao estender H, ledger e resíduo continuam
representados uma vez. Não altera o atendimento M1/Central nem o próprio fato.
