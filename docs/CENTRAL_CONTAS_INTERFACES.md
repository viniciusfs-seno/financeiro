# Central de Contas — interfaces implementadas

Auditoria de03/11/2026: três migrations corretivas aditivas se somam às três
iniciais;42 no inventário completo. Reconciliação de ocupação na instalação,
supressão de cobrança para slot M1 livre pausado e D da prévia alinhado à imagem
planejada, sem novas assinaturas públicas. Ver
[auditoria](CENTRAL_CONTAS_AUDITORIA_INDEPENDENTE.md). A prova de instalação
populada/concorrente pode ser repetida com `npm run test:db:upgrade`, somente
no banco descartável protegido; esse comando reinstala a base36 e elimina fixtures.

Complementa o [contrato aprovado](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md),
sem substituir decisões financeiras S0–S3/M1. Cliente React em
`apps/web/src/features/central`, domínio em `packages/domain/src/central.ts`
e `payables.ts`. Valores monetários e revisões são strings canônicas; centavos
não passam por float. Booleanos JSON devem ser booleanos originais.

## Prévia e decisão

`get_personal_central_context()` informa contexto pessoal, revisão do espaço e
preferências existentes, sem materializar padrões. `preview_personal_central_command`
recebe `p_action text`, `p_obligation_id jsonb`, `p_data jsonb`, `p_expected jsonb`.
`p_expected` tem somente `space_revision` e `entity_revision`, textuais naturais.
Na criação ou primeira preferência/decisão de lembrete, revisão da entidade0.
Espaço e autor não são parâmetros de autoridade; vêm da sessão pronta do owner.

Prévia contém argumentos normalizados, contexto, dependências e proposta exata.
O cliente preserva também o payload original fechado. Executar não permite campos
extras recebidos do servidor serem recolocados inadvertidamente no input:
`direction='expense'` é normalização interna, não campo editável de `terms`.

`mutate_personal_payable(p_request_id jsonb,p_action text,p_obligation_id jsonb,
p_data jsonb,p_expected jsonb,p_review jsonb)` aceita somente o catálogo abaixo.
Preferências e decisões de lembrete usam wrappers dedicados
`set_personal_reminder_preferences` e `set_personal_reminder_state`, sem `p_action`
ou ID de obrigação. Todos recebem UUID textual em JSON, payload original,
expected e review. Não são dispatchers de SQL nem escritores financeiros.

Todos os payloads incluem `reason` (1–300 caracteres) e somente os campos
correspondentes à ação:

| Ação | Campos adicionais de `p_data` |
|---|---|
| create | terms, due_on, due |
| revise | terms |
| reschedule | due_on |
| due | mode=confirm/revise, due_minor positivo |
| waive | supplier_confirmed=true |
| rebate | due_minor positivo, supplier_confirmed=true |
| reopen / restore | due={mode:unknown/confirmed,amount_minor:null/texto positivo} |
| cancel | Nenhum |
| allocate | allocations, accept_excess booleano |
| release | allocation_ids |
| rebind | previous_allocation_id, replacement |
| close_refund | proofs, obligation_closed_confirmed=true |
| preferences | source_kind, enabled, lead_days textual0–365, overdue |
| reminder | target, situation_token, action=seen/snooze, until=null/data futura |

`terms`: name, payment={medium:bank/card,account_id,card_id}, category_id e
forecast={mode:unknown/fixed/estimated,amount_minor:null/texto não negativo}.
Não há série, natureza ou periodicidade da avulsa. `allocations` reutiliza
origem M1 canônica, magnitude, revisão esperada de controle M1 e referência
opcional à associação substituída;1–30 itens únicos por decisão. Refunds têm
allocation_id e IDs explícitos de refunds reais, não prova por fatura zerada.

Após normalizar/autorizar IDs: lock de pedido, replay antes de estado mutável,
lock de contexto, descoberta C0, locks financeiros existentes, locks de recursos,
mesmo lock por espaço da M1, contexto/C1 relidos após espera, revisão/prévia,
manifesto, plano exato, evento e recibo. Guarda diferida confere conjunto/imagens/
revisões/ator/espaço/contexto e provas aplicáveis no COMMIT. Só um comando novo
Central/M1 por transação; replay histórico não cria efeitos.

Mesmo UUID/payload completo retorna o mesmo recibo com replayed=true. UUID com
payload/review diferente recusa. `CENTRAL_REVIEW_CONFLICT` após lookup de recibo
prova que aquele pedido não foi gravado e exige nova prévia/confirmação. Uma
recusa de autorização posterior a resultado incerto não apaga a incerteza anterior.

## Consultas

| RPC | Parâmetros e cobertura |
|---|---|
| get_personal_payable | p_obligation_id jsonb, p_cutoff jsonb opcional; posição atual e fatos no corte explícito, sem reescrever histórico |
| get_personal_payables | p_from/p_to/p_cursor jsonb opcionais, p_limit integer1–100; datas inclusivas, padrão90dias, máximo12meses, orçamento500 candidatos avaliados |
| get_personal_central_history | p_obligation_id/p_cursor jsonb opcionais, p_limit integer1–100; keyset por revisão imutável do recibo |
| get_personal_central_receipt | p_request_id jsonb; recibo autorizado separado da posição atual; não faz replay |
| get_personal_central_reminder | p_target jsonb; material, preferência efetiva, decisão persistida e elegibilidade atuais |
| get_personal_central_reminders | p_targets jsonb; até100 identidades únicas, lote completo ou erro |
| get_personal_central_origins | p_kind text, p_ids jsonb; até30 IDs canônicos explícitos, metadados de ocupação compartilhada, resposta completa ou erro |

Targets de lembrete: `{kind:'payable',id}`, `{kind:'recurrence',key:K}` ou
`{kind:'invoice',card_id,id}`. Assinatura usa a identidade da ocorrência, não
outro item. Consultas não criam obrigação, preferência implícita, manifesto,
evento ou recibo. Um erro não equivale a vazio ou a evidência zero.

Paginação de avulsas avalia as dependências do universo pertinente antes de
recortar a página; fingerprint inclui contexto, revisões e posição financeira.
Mudança invalida cursor. Acima do orçamento retorna `CENTRAL_COVERAGE_LIMIT`
(54000), sem truncamento silencioso. Pendência vencida anterior ao intervalo é
sinalizada explicitamente. Não existe total monetário heterogêneo na resposta.

## Segurança e limites operacionais

Doze wrappers públicos com EXECUTE somente authenticated, owner explícito e
search_path vazio; nenhuma função privada executável por cliente. Nove tabelas
públicas têm leitura owner/RLS e DML negado. Duas estruturas privadas não têm
acesso direto. Owner técnico/BYPASSRLS não substitui autorização, ACL e guardas.

Ocupação canônica tem PK(espaço,kind,canonical_id) e apenas um destino corrente:
M1 ou avulsa. Alocação/liberação mantém trilha imutável; índice de ocupação é
derivado e conferido no COMMIT. Novos triggers/decisor privado M1 são aditivos;
as36 migrations incorporadas e escritores S0–S3 não são reescritos.

Frontend usa POST RPC, identidades em memória, sem payload financeiro em URL,
storage ou logs. Host compartilhado mantém apenas um pedido incerto entre rotas,
com UUID/payload/review originais. Logout/reload perdem essa recuperação local;
recibo já gravado permanece consultável pelo backend. Sem job, push, e-mail,
pagamento automático, banco remoto ou deploy.
