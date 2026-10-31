# S4-A — Contratos de operações propostos

**Checkpoint M1,29/10/2026:** catálogo autorizado para implementação local
integrada pelo proprietário, após PR17/main `4b665826`. Resultados e gates em
[relatório M1](S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md). A proposta original e suas
deliberações permanecem históricas; implementação não equivale a aceite dos87
critérios integrais, UI, publicação ou autorização de S4-B.

### Compatibilidade material comprovada no transporte HTTP

Testes reais reproduziram HTTP200 ao enviar JSON number para Money, Natural,
motivo e confirmação; C05 também aceitava timestamp truncado para date. Os
parâmetros SQL faziam o PostgREST coagir o valor **antes** dos validadores.
A cláusula de incompatibilidade material da
autorização M1 é aplicada somente a esses tipos de entrada. Nomes de parâmetros,
JSON válido,20 endpoints e regras funcionais permanecem os mesmos.

| Comandos / campos | Tipo SQL proposto anteriormente | Tipo SQL implementado / JSON obrigatório |
| --- | --- | --- |
| C02 from_ordinal; C04 from_ordinal/until_ordinal | text nullable conforme campo | jsonb, contendo Natural textual canônico ou null permitido |
| C03 cutoff_on; C05 adjusted_on; Q03/Q04 cutoff | date nullable conforme campo | jsonb, string YYYY-MM-DD real; null somente no corte de consulta |
| C06/C08 due_minor | text | jsonb, contendo Money textual positivo |
| C02–C14 reason | text | jsonb, contendo string aparada de1–300 pontos de código |
| C07 supplier_waiver_confirmed; C08 supplier_reduction_confirmed; C10 accept_excess; C13 obligation_closed_confirmed | boolean | jsonb, contendo boolean JSON real; verdade literal quando a operação a exige |

JSON number, objeto/array ou string truthy não substituem esses tipos. Os
validadores comuns fazem essa conferência antes de locks/escritas. Não há
overloads permissivos text/boolean/date preservados. Para chamada SQL direta, usar
por exemplo to_jsonb de texto, não um número JSON; HTTP continua enviando strings
de centavos/ordinais/motivos/datas e booleans, exatamente como contratado.
Datas externas C03/C05/Q03/Q04 usam jsonb para validar a string civil original,
sem truncar timestamp ou interpretar today/tomorrow. UUIDs continuam tipados e
passam por ownership/canonicalização. Erros de cast do transporte (22P02) podem
preceder o corpo da RPC; representam entrada recusada, nunca confirmação.

Esta é correção técnica de representação de entrada, não nova decisão financeira
ou alteração de S0–S3/T2. As linhas do catálogo abaixo refletem esses tipos SQL;
as regras de domínio, L00–L09 e RE01–RE08 permanecem.

Histórico: proposta de28/10/2026, base `b197b774`. A notação deste documento
não é SQL executável; a implementação local M1 é identificada acima.
Fontes: [contrato funcional](S4_A_CONTRATO_RECORRENCIAS.md),
[modelo físico F01–F13](S4_A_MODELO_FISICO_PROPOSTO.md),
[protocolos IN/L/OP/PG](S4_A_PROTOCOLOS_INTEGRIDADE.md),
[87 critérios NE](S4_A_CRITERIOS_ACEITE.md) e [aprovações](S4_REGISTRO_DECISOES.md).

**DF-01 aprovada funcionalmente em 28/10/2026, base `0de4770`:** direction fixa
na série; nature classificatória só muda prospectivamente por C02 em nova F03
para livres. São20 decisões funcionais; nenhum contrato técnico ou comando foi
implementado/aprovado por extensão. Os79 cenários anteriores permanecem intactos.

Recomendam-se **14 comandos e seis consultas**. Os quinze grupos solicitados
separam confirmar/revisar/abater e leitura de série/recibo/atendimento/histórico;
uma operação individual de condições protegidas é necessária para cumprir
AT-02/PF-A01 sem alterar silenciosamente série inteira. Não é nova funcionalidade
financeira: revisão específica já consta do contrato §3.3/4.

## 1. Tipos exatos de fronteira e regras comuns

### 1.1 Tipos conceituais de transporte

| Tipo / nome | Formato fechado |
| --- | --- |
| UUID | String UUID válida no JSON; parâmetros externos uuid quando indicados. Sem IDs/space/actor obtidos de texto livre |
| Natural | String decimal canônica, sem sinal, expoente ou zeros à esquerda, entre0 e bigint máximo. Montantes têm limite menor descrito no modelo |
| Money | String decimal; V permite0, D/alocação estritamente positivos; não aceita número JSON. Somatórios retornam string exata |
| CivilDate | String YYYY-MM-DD, calendário real finito1900–9999; não timestamp |
| K | Objeto {series_id:UUID, segment_id:UUID, ordinal:Natural}; space_id sempre derivado do servidor |
| Expected | {space_revision:Natural, series_revision:Natural ou null para criação, occurrence_revision:Natural ou null quando sem ocorrência}; slot não materializado usa"0" |
| Forecast | {mode:"unknown", amount_minor:null} ou {mode:"fixed"/"estimated", amount_minor:Money>=0} |
| PaymentExpectation | {medium:"bank", account_id:UUID ou null, card_id:null} ou {medium:"card", account_id:null, card_id:UUID ou null}; fonte deve ser própria, arquivada gera configuração pendente |
| Terms | {name:text1–100, direction:"income"/"expense", nature:"recurring_bill"/"subscription", payment:PaymentExpectation, category_id:UUID ou null, forecast:Forecast}; card só direction expense. C01 define ambos; depois direction sempre confere com a inicial, e nature só é editável por C02, prospectivamente em livres, conforme DF-01 aprovada |
| Schedule | {frequency:"weekly"/"monthly"/"yearly", anchor_on:CivilDate, starts_on:CivilDate, ends_before:CivilDate ou null}; anchor_on é referência da grade, starts_on é limite inclusivo=F04.nominal_start; ordinal0 é primeiro slot nominal elegível, não necessariamente a âncora; regra completa em modelo F04.1 |
| OriginRef | {kind:"bank", entry_id:UUID, account_id:UUID} ou {kind:"card_purchase", transaction_id:UUID}; não admite FITID/claim/recibo/parcela como origem |
| AllocationInput | {origin:OriginRef, amount_minor:Money>0, expected_origin_revision:Natural, replaces_allocation_id:UUID ou null}; sem duas entradas para a mesma origem canônica |
| DueChoice | {mode:"unknown", amount_minor:null} ou {mode:"confirmed", amount_minor:Money>0}; confirm_due/rebate aceitam só confirmed; desconhecido é usado em reopen |
| Override | Subconjunto fechado de name/payment/category_id/forecast; ausência=preservar, null só onde tipo permite; direção/natureza/K não são editáveis pela revisão individual |
| Range | {from:CivilDate,to:CivilDate}, [from,to), from<to e to<=from+12 meses civis; padrão [diaFinanceiro,diaFinanceiro+90dias); overflow de limite civil recusa, sem truncar |

Todas as chaves da linha são obrigatórias salvo indicação de subconjunto/ausência.
Nulidade é explícita, não valor vazio. Texto aparado com política btrim compatível
em TS/SQL; contagem por pontos de código (PostgreSQL char_length, não UTF-16.length).
NUL, surrogates isolados e campos extras recusados antes de cast. Não reformatar
identidades bancárias; estes comandos não recebem os identificadores do arquivo.

Para termos bancários de receita, natureza é informativa, não muda ledger. Uma
origem bancária de income só atende direction income; expense atende expense;
card_purchase só expense e medium card. Não misturar banco/cartão numa ocorrência.
Conta esperada é sugestiva: aceitar outra conta própria exige mudança explícita
da expectativa individual na mesma revisão, preservando série e fato.

### 1.2 Envelope de revisão, autorização e resultado

Todos os comandos abaixo têm parâmetros comuns:
**p_request_id uuid, p_expected jsonb:Expected, p_review jsonb:Review**,
além dos parâmetros específicos apresentados. Retornam **jsonb:Receipt**.
Sem overloads/defaults ambíguos; assinaturas finais terão apenas esses parâmetros
e os listados, sem parâmetros de actor/space. Chamadas permitidas só a authenticated.

Review é objeto fechado: {version:"1", command:text do catálogo, arguments:objeto
normalizado completo dos parâmetros específicos e Expected, context:{timezone:text,
financial_day:CivilDate}, dependencies:objeto}. Dependencies contém revisões de
origens/ponteiros/segmentos/versões e vetor financeiro canônico autorizado completo
do conjunto C0, inclusive existentes, correções/ausências e provas de refund.
Não omitir recurso porque o browser não sabe que existe: preview calcula a lista;
comando descobre C1 de novo e compara conteúdo, não só um hash enviado pelo cliente.
Novas séries/versões ainda não têm IDs na prévia: IDs gerados só no comando;
intenção/referências e expectativa de ausência continuam no Review.

O valor de command é o ID estável C01–C14, não nome de função fornecido para
execução dinâmica. Cada wrapper público aceita somente seu ID no Review;
Q01 despacha por whitelist de schemas, nunca por SQL construído do texto.

Receipt: {version:"1", command, request_id, space_id, created_by, created_at,
replayed:boolean, revisions:{space,series,occurrence}, changes:{series_id,
occurrence_key, event_ids, allocation_ids, release_ids, closure_event_id},
review_context:{timezone,financial_day}, result:objeto específico normalizado}.
Campos não aplicáveis são null/lista vazia, não omitidos de forma variável.
Resultado registra acompanhamento decidido e valores revisados naquele momento;
não afirma validade eterna. Corpo persistido tem replayed=false; replay retorna
o mesmo conteúdo/IDs com replayed=true. Resultados monetários são strings.

Catálogo fechado de event_type F07: series_created, terms_revised,
schedule_replaced, lifecycle_paused, lifecycle_resumed, lifecycle_cancelled,
occurrence_rescheduled, due_confirmed, due_revised, waived, rebated,
reopened_unknown, reopened_confirmed, evidence_allocated, evidence_released,
evidence_rebound, refund_closed e occurrence_terms_revised. Um comando emite
um evento na série, com scope occurrence quando afeta slot. before_data/after_data
contêm as imagens tipadas das entidades afetadas; nenhuma chave arbitrária.
Combinação vínculo+D usa evidence_allocated com due_confirmation explícita no
payload/evento, e não duas revisões concorrentes do mesmo slot.

Fluxo comum **W**: L00–L09, ordem
pedido→contexto SHARE→cartões→originais→linhas pertinentes→mutex/cabeças S4.
Implementação futura PL/pgSQL VOLATILE em Read Committed; rejeitar isolamento
não suportado antes de mutação. Mesma transação não compõe comandos distintos
S4 ou escritores S0–S3. Depois das esperas: nova instrução, C1/revisões/contexto/
dia comparados; se recurso mudou, recusa e nova revisão, nunca lock antigo tardio.
Dia observado após espera usa clock_timestamp no fuso protegido; timestamp da
requisição sozinho não prova ausência de virada de dia. Guarda final repete
verificação temporal; nenhum helper antigo é modificado.

Servidor autentica JWT atual via padrão personal_operation_space, não aceita
owner/space do cliente. Autorizar IDs antes de locks/replay; referências alheias
parecem indisponíveis. Pedido novo fecha também fatos já vinculados; todo comando
que conclui D/E/intenção revalida agregado, capacidade e efetividade. Comando
puramente de série preserva protegidas sem rever todo ledger histórico.

No L08, planejar IDs/imagens, inserir F13, aplicar escritas permitidas por row
guards, inserir F12; uma guarda diferida em F13 confere conjunto completo no
COMMIT. Eventos históricos imutáveis. Alteração de projeção só com revisão
prevista, plano e prova antes/depois. Rollback integral em qualquer falha.

### 1.3 Idempotência, erro público e retry

Payload canônico = versão, nome do comando, Expected, Review e TODOS parâmetros
específicos normalizados. Mesmo espaço/UUID serializado; F12 igual retorna antes
de validar fatos mutáveis, após autorização atual. Divergente recusa. UUID não
é reutilizado para outra espécie de comando. Não persistir pedido que falhou.

| Erro proposto | SQLSTATE proposto / comportamento |
| --- | --- |
| S4_INVALID_INPUT / S4_RANGE_INVALID |22023; tipos/formato/nulidade/intervalo; não ecoar conteúdo bancário |
| S4_RESOURCE_NOT_AVAILABLE |22023; indisponível ou alheio, sem informar existência externa |
| S4_REVIEW_CONFLICT / S4_CURSOR_CONFLICT |55000; recarregar prévia/páginas antes de novo UUID |
| S4_ORIGIN_OCCUPIED / S4_CAPACITY_EXCEEDED |55000; explicação de N→1/capacidade, sem truncar alocação |
| S4_STATE_CONFLICT / S4_EVIDENCE_INVALID |55000; dispensa/D/meio/cadeia/refund incompatível; nenhum fallback financeiro |
| S4_IDEMPOTENCY_CONFLICT |23505; mesmo UUID com payload divergente; não tentar com novo UUID automaticamente |
| S4_INTEGRITY_ERROR |23514; falha de guarda, rollback; UI não mostra sucesso nem detalhes internos |
| S4_TRANSACTION_UNSUPPORTED |0A000; isolamento/composição não suportados, sem novos locks de recursos |
|42501,40P01,40001,57014 | Preservar classe de autorização/deadlock/serialização/cancelamento; não capturar e continuar, não aumentar timeout |

Resposta perdida/erro de transporte: repetir UUID/payload original; se comitou,
replay retorna recibo. Lookup sem comparar payload não confirma qual pedido foi
executado. Depois de recusa de revisão, mostrar nova prévia e pedir nova confirmação.
Retry técnico nunca escolhe substituto, montante, D ou refund sozinho; falhas
intermitentes devem ser registradas/investigadas, não escondidas por repetição.

Falha diferida ocorre depois do corpo da RPC e não pode ser capturada como se
fosse erro local da última chamada interna. Guardas emitem mensagens mínimas;
cliente mapeia erro não catalogado para falha genérica e nunca mostra sucesso.
Mapear mensagem não suprime exceção/rollback nem registra payload sensível.

A [matriz de recuperação dos protocolos §7.1](S4_A_PROTOCOLOS_INTEGRIDADE.md)
é a regra específica para perda de resposta,40P01/40001/57014, conflitos,
evidência alterada, integridade diferida e replay divergente. Uma tentativa
abortada não prova que outra tentativa anterior do mesmo UUID não comitou;
lookup sem recibo tampouco prova ausência de pedido em curso. Não trocar UUID
para recuperar resultado desconhecido nem alterar payload sob o mesmo UUID.

## 2. Catálogo de comandos — C01–C14

Todos usam W, retornam Receipt e guardas/erros comuns. As linhas abaixo fixam
recursos/validações específicos; nenhum comando toca ledger/agenda/claims S0–S3.

### C01 — public.create_personal_recurrence

- **Parâmetros específicos:** p_terms jsonb:Terms, p_schedule jsonb:Schedule.
- **Responsabilidade/pré-condições:** criar intenção própria; Expected série/slot
  null, espaço revision0 ou atual; campos de data futura são permitidos só aqui
  como previsão. Recursos opcionais próprios, inclusive arquivados sinalizados.
- DF-01: define direction/nature iniciais. C01 de outra direção cria série nova
  independente, sem transportar ocorrências, D, pagamentos ou vínculos da anterior.
- **Locks/releitura:** W sem origens de atendimento; cartão esperado entra no
  conjunto se sua configuração foi revista. Revalidar ausência/referências.
- **Persistência/COMMIT:** F01 se ausente, F02/F03/F04/F05, evento de criação F07,
  F13/F12; domínio elegível calculado conforme modelo F04.1, ordinal0 no primeiro
  nominal >=starts_on quando houver slot. Não materializar próximas ocorrências.
- Schedule.anchor_on e starts_on podem diferir em qualquer ordem: preservar a
  grade e não emitir nominal anterior ao início. F04.nominal_start=starts_on;
  não substituir esse limite pelo primeiro nominal. Prévia informa domínio vazio/
  esgotado, sem inventar uma cobrança ou impor igualdade de datas.
- **Resultado:** IDs série/versão/segmento, condições, configuração contextual e
  revisão1. Concorrente com mesmo UUID é replay; similaridade não deduplica séries.
- **Invariantes/testes:** IN01/02/08/09/10; A01–A04,A20–A24,A44–A52,A81; PG06/07/12/14.

### C02 — public.revise_personal_recurrence

- **Parâmetros:** p_series_id uuid, p_segment_id uuid, p_from_ordinal jsonb:Natural,
  p_terms jsonb:Terms, p_reason jsonb:Text.
- **Escopo:** condições prospectivas de slots livres, sem mudar cadência/âncora.
  Expected série obrigatório; Review lista exatamente faixas/livres/protegidas.
- **DF-01 aprovada:** direction recebida deve coincidir com a primeira versão;
  divergência recusa (S4_STATE_CONFLICT), mesmo sem evidências ou protegidas.
  nature pode trocar recurring_bill↔subscription em nova F03, somente nos slots
  livres da vigência prospectiva. Mesma série/segmento/K; protegidas preservam
  versão/natureza aplicada. Não modificar D/E, fatos ou alocações, nem gerar novas
  regras financeiras. Reajuste de valor/categoria/meio mantém suas regras próprias.
- **Locks/releitura:** W série/S4, recursos de configuração pertinentes; reler
  faixas e cabeças protegidas. Não bloquear todas as origens de protegidas só
  porque mudou preço de livres; protegida permanece com versão própria.
- **Persistência/guarda:** F03 nova, divisão F05 e evento com antes/depois; validar
  cobertura/não sobreposição e nenhuma alteração de F06 protegida. F01/F02 crescem.
- Registrar autor, instante, motivo, natureza anterior/posterior por faixa na
  revisão/recibo/trilha. Troca apenas de natureza não cria F04 ou ocorrência nova.
- **Resultado/erro:** lista de faixas e protegidas preservadas; corte passado ou
  conjunto/revisão divergentes recusam. Não substituir versão futura sem apresentá-la
  como efeito explícito na prévia. Replay não reaplica versão.
- **Critérios:** IN02/03/08/11; A05,A22,A31,A54,A67,A78,A80,A82–A86; PG07/09/12/15.

### C03 — public.replace_personal_recurrence_schedule

- **Parâmetros:** p_series_id uuid, p_segment_id uuid, p_cutoff_on jsonb:CivilDate,
  p_schedule jsonb:Schedule, p_terms jsonb:Terms, p_reason jsonb:Text.
- **Pré-condições:** mudança permanente de âncora/frequência, corte prospectivo
  nominal; Schedule.starts_on>=p_cutoff_on, F04.nominal_start=starts_on e nova
  grade conforme modelo F04.1. A âncora pode preceder/suceder o início; nenhum
  slot nominal anterior ao início é criado. Mostrar lacuna até o primeiro slot,
  não preencher cobranças por catch-up nem deslocar a âncora para o corte.
  Rejeitar qualquer protegida na cauda que seria cortada; resolver intenção
  individual ou escolher corte após ela, conforme contrato, nunca remapear K.
- DF-01 rege p_terms: direction confere com a inicial. nature é cópia de
  conferência da versão-base de condições que o servidor apresenta e revalida
  na transição, respeitando vigências existentes; divergência recusa, sem escolher
  versão arbitrária. C03 muda calendário, não natureza. Se também quiser mudar
  a classificação, usar C02 explicitamente e revisar de novo entre comandos.
- **W/COMMIT:** reler fronteiras/protegidas após mutex; cortar domínio livre F04,
  novas F03/F04/F05 e evento F07; validar domínios nominais disjuntos e preservação
  das identidades. Fatos financeiros não participam de geração automática.
- **Saída/concorrência:** IDs de segmento e intervalo coberto; mudança concorrente
  conflita por revisão/cursor. Same-date de exceções não é colisão de K.
- **Critérios:** IN02/03/11; A04,A06,A07,A21,A22,A31,A35,A41,A78,A80,A82; PG07/15.

### C04 — public.set_personal_recurrence_lifecycle

- **Parâmetros:** p_series_id uuid, p_segment_id uuid, p_action text
  pause/resume/cancel, p_from_ordinal jsonb:Natural, p_until_ordinal jsonb:Natural nullable,
  p_reason jsonb:Text. Pause/resume exigem faixa finita; cancel usa corte e fim null.
- **Pré-condições:** vigência prospectiva, revisão da série e conjunto de livres/
  protegidas revisado. Cancel da série preserva vencidos e protegidas; resume
  termina pausa para slots futuros escolhidos, não recupera slots pausados passados.
- **W/COMMIT:** sem mutação financeira; projeção de intervalos F04/evento F07,
  F02 lifecycle no cancel, revisões. Pausa não apaga decisão individual. Revisão
  específica de protegida tem C14, não edição em massa.
- **Saída/conflito:** intervalos aplicados e protegidas preservadas; não cancelar
  uma parcial silenciosamente. C14/C09 concorrentes mudam Expected e recusam
  pedido obsoleto. Replay igual não pausa de novo.
- **Critérios:** IN02/03/08/11; A07,A08,A21,A31,A54,A67,A71; PG07/10/15.

### C05 — public.reschedule_personal_recurrence_occurrence

- **Parâmetros:** p_key jsonb:K, p_adjusted_on jsonb:CivilDate, p_reason jsonb:Text.
- **Pré-condições:** slot real da série/segmento, data ajustada válida hoje/futura
  conforme contrato; revisão série/slot. Não alterar nominal/ordinal/preferred_day.
- **W:** fechar evidências existentes de slot protegido para revisar situação
  apresentada; se associação surgiu durante espera, C1/CAS recusa. Datas dos
  fatos permanecem iguais, mesmo em pagamento antecipado/atrasado.
- **COMMIT/resultado:** materializar F06 se necessário, evento/pointer/revisões,
  data ajustada; índice/cursor usa nova data com mesma K. Nenhum slot novo em março
  para substituir o nominal de fevereiro.
- **Critérios:** IN02/03/05/07/11; A06,A12,A21,A22,A35,A41,A67,A78; PG01/07/15.

### C06 — public.set_personal_recurrence_due

- **Parâmetros:** p_key jsonb:K, p_mode text confirm/revise,
  p_due_minor jsonb:Money>0, p_reason jsonb:Text.
- **Pré-condições:** confirm requer D desconhecido e intenção não dispensada;
  revise requer D confirmado. Confirmar D fixo é explícito; não inferir V/E.
- **W:** C0/C1 inclui TODAS alocações existentes; revisãoE não é só novo vínculo.
  Recalcular restantes/excesso sob locks, não alterar alocações para fazer caber.
- **COMMIT/saída:** F06/F07/F01/F02/F12/F13, D antes/depois, E contextual e
  restante/excesso/revisão. D desconhecido em reabertura pode ser confirmado aqui.
  Excesso permanece sinalizado, sem crédito ou quitação silenciosa.
- **Critérios:** IN05/06/07/08; A09–A12,A26,A36,A37,A43,A52,A60,A61,A66,A69; PG01/09/10/11.

### C07 — public.waive_personal_recurrence_occurrence

- **Parâmetros:** p_key jsonb:K, p_reason jsonb:Text, p_supplier_waiver_confirmed jsonb:Boolean.
- **Pré-condições:** concessão integral confirmada=true, E atual válido0 no dia
  autorizado; V null/0/positivo não interfere. Não usar corte antigo para ocultar E.
- **W/COMMIT:** fechar fatos antigos, reler após mutex, impedir corrida com
  alocação/D; evento de dispensa e F06 intent waived, due_mode unknown/Dnull,
  D antigo na trilha. Não apagar evidências inválidas/histórico.
- **Saída/erro:** dispensada, não paga; Epositivo exige C08, não fallback D0.
  Replay de dispensa antiga não desfaz reabertura posterior.
- **Critérios:** IN02/05/06/08/09; A50,A51,A53–A58,A63,A64,A67; PG09/12.

### C08 — public.rebate_personal_recurrence_due

- **Parâmetros:** p_key jsonb:K, p_due_minor jsonb:Money>0, p_reason jsonb:Text,
  p_supplier_reduction_confirmed jsonb:Boolean=true obrigatória.
- **Pré-condições:** D confirmado e redução real da obrigação explicitada,
  novo D positivo menor que D atual; não mera desistência de acompanhamento.
- **W:** mesmas origens existentes de C06, capacidade e E atual relidos.
- **COMMIT/saída:** evento rebate com D antes/depois, preserva E; D100/E40→D40
  pode integral; D20/E40 mostra excesso/revisão, sem descarte ou crédito.
- **Critérios:** IN05/06/07/08; A59–A61,A65,A66; PG01/09/11.

### C09 — public.reopen_personal_recurrence_occurrence

- **Parâmetros:** p_key jsonb:K, p_due jsonb:DueChoice, p_reason jsonb:Text.
- **Pré-condições:** intenção dispensada, revisão série/slot; desconhecido
  expressamente permitido LF-01, não restaura D antigo nem exige quantia inventada.
- **W/COMMIT:** reavaliar evidências correntes, sem reativar liberadas/substituídas;
  F06 intenção active e D conforme escolha, evento específico; mesma K, nenhuma
  retomada incidental de série cancelada ou postagem financeira.
- **Saída:** reaberta aguardando D se unknown, mesmo com E=V; confirmação posterior
  em C06 necessária para integral. Cancel/reopen/waive concorrentes usam CAS.
- **Critérios:** IN02/05/06/08/09; A62,A63,A67–A71; PG10/12.

### C10 — public.allocate_personal_recurrence_evidence

- **Parâmetros:** p_key jsonb:K, p_allocations jsonb:AllocationInput[],
  p_due_confirmation jsonb nullable (confirmed somente), p_override jsonb:Override,
  p_accept_excess jsonb:Boolean, p_reason jsonb:Text.
- **Responsabilidade:** uma ou várias origens legítimas/novos parciais na mesma
  ocorrência; pode confirmar D explicitamente na revisão sem tela redundante.
  Não permite distribuir uma origem entre ocorrências.
- **Pré-condições:** lista não vazia/canônica, origem efetiva própria não futura,
  natureza/sinal/meio e expectativa compatíveis. Mesma origem já ligada exige
  replaces_allocation_id exato, liberação+nova magnitude; sem parâmetro não somar
  ou tratar repetição como novo pagamento. Excesso sobre D requer reconhecimento
  explícito, nunca aumenta capacidade; confirmação D não reabre dispensa.
- **W:** C0 de antigas+novas+substituídas, cartões→originais→linhas→S4; C1 e
  capacidade por origem, current_allocation_id e Expected/revisões completos.
  Snapshot alterado recusa; não trocar para outro fato de mesmo valor.
- **COMMIT/saída:** materializar K, F08/F09/F10 quando revisão de atribuição,
  F06/D/override explícitos, eventos/manifesto/recibo. Retornar IDs/valores de
  atribuições, E/contexto, restante/excesso e configuração; zero escrita no diário.
- **Critérios:** IN01/04/05/06/07/09/10; A09–A20,A23,A25–A30,A36,A39,A43,A47,A60,A64,A69; PG01–PG04/06/08/09/12/14.

### C11 — public.release_personal_recurrence_evidence

- **Parâmetros:** p_key jsonb:K, p_allocation_ids jsonb:UUID[], p_reason jsonb:Text.
- **Pré-condições:** lista não vazia sem duplicatas, atribuições correntes da
  MESMA ocorrência; pode liberar evidência atualmente neutralizada. Não exigir
  capacidade positiva de fato inválido como condição de desassociação.
- **W/COMMIT:** fechar todas atuais+selecionadas, validar ponteiros/revisões,
  registrar F10/F07, limpar F08; liberar uma única vez, nenhuma outra alocação
  atingida e nenhuma exclusão de fato/trilha. Guarda permite estado inválido antigo
  mas proíbe ponteiro/capacidade forjados.
- **Saída/replay:** IDs liberados/E atual recalculado; replay não libera origem
  que foi associada posteriormente com outro pedido.
- **Critérios:** IN04/05/08/09; A16,A17,A19,A27,A30,A65,A70; PG01/04/08/12.

### C12 — public.rebind_personal_recurrence_evidence

- **Parâmetros:** p_key jsonb:K, p_previous_allocation_id uuid,
  p_replacement jsonb:AllocationInput, p_override jsonb:Override, p_reason jsonb:Text.
- **Pré-condições:** descendente escolhido explicitamente, comprovadamente na
  cadeia S1-D/S2, efetivo e compatível com decisão; não é qualquer mesmo valor.
  Dados divergentes de conta/data/valor precisam estar na revisão, sem mudar fato.
- **W:** inclui original/descendente/todas atuais e revisão do cartão se houver;
  cadeia muda ou novo descendente surge→conflito, não seguir automaticamente.
- **COMMIT/saída:** libera antiga e aloca nova atomicamente; origem nova ocupada
  por outra ocorrência recusa, preserva demais pagamentos e D confirmado.
- **Critérios:** IN04/05/07/08; A16,A17,A28,A30,A65,A70; PG01/03/04/08/12.

### C13 — public.close_personal_recurrence_by_refund

- **Parâmetros:** p_key jsonb:K, p_proofs jsonb de objetos
  {allocation_id:UUID, refund_transaction_ids:UUID[]},
  p_obligation_closed_confirmed jsonb:Boolean, p_reason jsonb:Text.
- **Pré-condições:** LF-02, compra efetiva vinculada e refunds reais válidos;
  confirmação=true de aplicabilidade segura/ausência de obrigação ainda exigível.
  Servidor resolve TODOS refunds relevantes da raiz e confronta com revisão,
  soma líquida válida exatamente igual à compra efetiva, sem inferir por fatura0.
- **W:** cartão antes de controles S4; todas origens correntes/provas fechadas,
  nova leitura após espera e conferência de efetividade/corte/card_revision.
  Parcial, ambiguidade de destino ou prova insuficiente recusa encerramento;
  manter acompanhamento em revisão, não fabricar conclusão nem evento financeiro.
- **COMMIT/saída:** F07 de encerramento, F11 com provas e F06.closure_event_id;
  bruto e ocupação preservados, D não vira0; Receipt registra decisão. Compra ou
  refund corrigido depois invalida conclusão DERIVADA, sem bloquear S2.
- **Critérios:** IN01/05/07/08/12; A14,A15,A29,A38,A72–A79; PG03/05/11/12.

### C14 — public.revise_personal_recurrence_occurrence_terms

- **Parâmetros:** p_key jsonb:K, p_override jsonb:Override,
  p_intent text active/paused/cancelled ou null para preservar, p_reason jsonb:Text.
- **Responsabilidade:** revisão específica de protegida/expectativa, necessária
  a AT-02/PF-A01, sem promover reajuste em massa. Não altera K, direction, D,
  dispensa ou encerramento por esse atalho. Para dispensa/reabertura usar C07/C09;
  dados não cobertos pelo catálogo recebem STATE_CONFLICT, sem transição implícita.
- p_intent active pode retomar uma pausa individual revisada, não reabrir uma
  ocorrência cancelada/dispensada ou retirar encerramento LF-02 por esse atalho.
- DF-01 aprovada mantém Override sem direction/nature. Campo extra recusa como
  S4_INVALID_INPUT; não promover pedido individual a revisão da série. Natureza
  da protegida permanece a aplicada; mudança em livres da série é somente C02.
- **W:** fecha origens correntes quando a expectativa afeta decisão de atendimento;
  meio novo incompatível com alocações correntes recusa em vez de misturar banco/
  cartão. Referência arquivada preservada e configuração pendente explícita.
- **COMMIT/saída:** evento com condições antes/depois, override de F06, revisão;
  previsão alterada não muda D nem pagamentos. Não substitui âncora permanente.
- **Critérios:** IN02/03/05/07/08; A05–A08,A22,A31,A39,A44–A49,A54,A67,A78,A80,A87; PG07/09/14.

## 3. Consultas — Q01–Q06

Todas retornam jsonb, sem manifesto/recibo/materialização/log financeiro. Funções
SQL/PLpgSQL STABLE com snapshot da chamada e sem locks de escrita; definer
estreito quando precisam ler tabelas privadas, autorização explícita e EXECUTE
apenas authenticated. Nenhum cliente ganha EXECUTE em helper privado.

| ID / nome técnico e parâmetros | Resultado / responsabilidade | Validação/contexto/concorrência | Aceite / testes |
| --- | --- | --- | --- |
| Q01 public.preview_personal_recurrence_command(p_command text,p_arguments jsonb,p_expected jsonb) | Review canônico, efeitos propostos, existentes/novas/protegidas e conflitos; sem reservar capacidade/IDs novos | Catálogo C01–C14 e schemas exatos; owner/IDs antes de ler, descobrir dependências completas; comando posterior relê sob locks e pode recusar | A18,A20,A21,A30,A32,A64; PG01/06/09/14 |
| Q02 public.get_personal_recurrence_series(p_series_id uuid nullable,p_cursor jsonb nullable,p_page_size integer) | Série/versões/segmentos/condições e configuração atual; lista paginada por série UUID | Cabeças/space_revision e filtros no cursor; revisão mudou→CURSOR_CONFLICT. Página técnica proposta50 padrão/máximo100, sujeita revisão; não limita séries totais | A05,A20–A22,A44–A49; PG06/07/15/16 |
| Q03 public.get_personal_recurrence_calendar(p_range jsonb nullable,p_cutoff jsonb:CivilDate nullable,p_filters jsonb,p_cursor jsonb nullable,p_page_size integer) | Calendário/pendências e dados para B, universo do intervalo avaliado, página completa e has_more/next_cursor explícitos; indicador externo separado | Range padrão90dias/máximo12meses; cutoff<=diafinanceiro para posição realizada. Filtros fechados series_ids UUID[],direction income/expense/null,medium bank/card/null,intents lista,financial_state all/pending; não permitir filtro arbitrário. Keyset/data ajustada/K, universo U antes do cursor e fingerprint para pending/totais; snapshot de uma chamada, não entre chamadas; sem afirmar entrega de todas as páginas por avaliar U | A21,A32,A33,A35,A37,A40–A42,A48,A55,A66,A77,A78; PG07/11/15/16 |
| Q04 public.get_personal_recurrence_occurrence(p_key jsonb,p_cutoff jsonb:CivilDate nullable) | Nominal/ajustada, condições/V/D/E, evidências válidas/inválidas, bruto/líquido, revisão/dispensa/encerramento/fatura/configuração; mesma K ainda calculada pode ser retornada sem persistir | Efetividade atual/corte recomposto; D atual e revisão posterior explícitos; não recuperar alocação liberada nem inferir pagamento por fatura. Inclui revisões; Review de um comando específico é obtido em Q01 | A09–A17,A26–A29,A33–A39,A46,A50–A79; PG01/04/05/10/11/14 |
| Q05 public.get_personal_recurrence_history(p_series_id uuid,p_key jsonb nullable,p_cursor jsonb nullable,p_page_size integer) | Eventos/versões/recibos referenciados antes/depois, autoria e instantes reais | Ordenação(series_revision,id) para série inteira e(entity_revision,id) para slot; cursor prende revisão/head e filtros, revisão mudou→reinício. Não afirmar bitemporalidade ou que D revisto era conhecido no passado | A19,A20,A22,A37,A55,A63,A66,A70,A77; PG06/11/12/15 |
| Q06 public.get_personal_recurrence_receipt(p_request_id uuid) | F12 original autorizado, separado do estado atual | Não retorna manifesto privado; UUID desconhecido/alheio RESOURCE_NOT_AVAILABLE. Só comando replay compara payload integral. Não revalida estado mutável para alterar recibo | A19,A20,A63,A70,A79; PG06/12 |

page_size entre1 e100, padrão50, são parâmetros técnicos propostos para revisão,
não novo limite de itens totais nem herança da S3. Todas as páginas podem ser
percorridas sob contexto válido; acima do orçamento SQL deve falhar explicitamente,
não indicar ausência de pendências. Q03 permite acesso a vencidos por outra
janela explícita, sem empurrá-los ao dia atual.

### 3.1 Resposta canônica de ocorrência e cobertura

OccurrenceView contém key K, occurrence_id nullable, revisions/conditions,
nominal_on,adjusted_on, forecast, due:{mode,amount_minor}, intent,
attendance:{medium,gross_effective_minor,net_card_consumption_minor nullable,
confirmed_remaining_minor nullable,estimated_remaining_minor nullable,
excess_minor nullable,needs_review,reasons[]}, configuration:{pending,reason},
closure:{requested_event_id nullable,current_valid:boolean,reason nullable},
evidence[], invoice_context nullable, context:{timezone,financial_day,cutoff,
recomposed:true,later_revisions:boolean}.

Se D desconhecido, remaining confirmado e excess=null; E conhecido não inventa
D. Se dispensa, rótulo é dispensada, não pago; se closure válido LF-02, rótulo é
encerrada por estorno integral, mantendo D/história/bruto sem converter tudo em0.
Cartão não usa attendance como prova de saída bancária; invoice_context vem de S2.
Dados monetários ausentes têm qualificador, não string0 inventada.

CalendarView contém version,context,range,ordering,space_revision,
financial_dependency_digest nullable,items[],next_cursor nullable,
coverage:{interval_evaluation:"complete",page:{complete:true,returned_count:integer,
has_more:boolean},overdue_outside:{exists:boolean,context:objeto de referência
temporal da chamada,access:"explicit_range"}}. **complete_for_range foi retirado
da proposta**, pois não distingue avaliação do universo de entrega das páginas.
Nenhuma RPC anterior existia para exigir compatibilidade com esse campo.

| Conceito | Semântica obrigatória |
| --- | --- |
| Universo U | União de slots calculados e exceções/materializadas pela data ajustada no intervalo, por K, ANTES de filtro financeiro e keyset; não é só a página já entregue |
| interval_evaluation=complete | U e as dependências necessárias à consulta foram avaliados sem truncamento no snapshot desta chamada. Não significa que todos os itens de U foram enviados |
| Conjunto R | Resultado dos filtros sobre U. A página P é o próximo trecho ordenado de R após a chave do cursor, até page_size |
| page.complete=true | O trecho P solicitado foi calculado integralmente, sem corte por erro/limite oculto; returned_count=items.length. Página parcial por timeout não é resposta de sucesso |
| has_more / next_cursor | has_more=true se há outro item em R após P; equivale a next_cursor não null. false identifica última página, não prova que o cliente recebeu as anteriores |
| Continuidade | Revisões/contexto e, quando pertinente, dependências financeiras de U revalidados ANTES do keyset. Conflito invalida a travessia; começar outra consulta, sem juntar revisões |
| Dependências financeiras | Fingerprint do universo pertinente para filtros/totais financeiros, nunca apenas da página. Sem filtro, E pode ser ao vivo; entregar todas K não congela seus valores entre chamadas |
| Pendências externas | Indicador exists exige prova completa no snapshot atual, mas refere-se a OUTRO conjunto fora do intervalo. Não integra nem é congelado pelo cursor de U; acesso explícito com janela/cursor próprios |

Cliente só apresenta “todas as páginas recebidas” quando iniciou sem cursor,
seguiu toda cadeia de next_cursor sem saltos/conflitos e chegou a has_more=false
sob o contexto de continuidade. O servidor sem estado não atesta recepção de
páginas anteriores pelo browser. Em conflito, descartar a agregação/travessia
antiga; não anunciar completude e não somar páginas para total financeiro.

Exemplo: três itens com page_size2: primeira página avalia U inteiro, entrega
dois e retorna has_more=true; segunda entrega o último com has_more=false.
Se uma correção inserir uma pendência antes do cursor, dependências de U mudam:
segunda chamada recusa cursor e exige reinício, não retorna “última página”.
Se não for possível provar U, página ou existência de pendências externas dentro
do orçamento, RPC falha explicitamente; não retornar cobertura indeterminada
como completa, indicador falso ou itens silenciosamente truncados.

## 4. Limites de estado e comportamento seguro

- Dispensa só E atual0, requer isenção explícita; abatimento com Epositivo é
  revisão de D, não uma segunda forma de dispensa. Reabertura LF-01 aceita null.
- Origem liberada/neutralizada não ressuscita ao reabrir; se uma evidência ainda
  corrente for válida, deve ser reavaliada. Sem D novo não declarar integral.
- Confirmar/revisar D ou expectativa não deve contradizer um encerramento LF-02
  vigente sem revisão explícita. Se o pedido pretende nova cobrança/retirada de
  encerramento que NÃO esteja prevista nas transições aprovadas, recusar com
  STATE_CONFLICT e apresentar como evolução funcional pendente, sem inventar
  uma operação de reabertura LF-02. LF-01 é reabertura de dispensa, não de tudo.
- Fatos financeiros corrigidos invalidam a satisfação atual em consultas mesmo
  sem o escritor conhecer S4. Desassociação/reassociação são explícitas;
  revisão de D não escolhe descendente nem libera capacidade.
- Override protege histórico e não autoriza converter uma ocorrência com fatos
  bancários em cartão ou o inverso para computar as duas etapas da mesma cobrança.
- Encerra por refund apenas com prova integral real/aplicável, não pela igualdade
  E/D ou zero de fatura. Ambiguidade permanece revisão conforme AJ-03/LF-02.

Nenhuma nova decisão funcional foi tomada para ampliar esse catálogo. Retirar
manualmente um encerramento LF-02 ainda válido para registrar uma NOVA exigência
do fornecedor, sem mudança de evidência financeira, não tem operação funcional
contratada: fica fora do catálogo inicial, distinto da invalidação derivada por
correção aprovada. Se essa jornada for exigida para o início, o proprietário deve
deliberá-la antes da implementação; não mascará-la como reaplicação de C09.

## 5. Rastreabilidade, segurança e conclusão

F01–F13/IN01–IN12/L00–L09/PG01–PG16 são definidos no modelo/protocolos. C06/C08
correspondem OP03/04/08; C07=OP07, C09=OP09, C10=OP01/02, C11=OP05, C12=OP06,
C13=OP10. C01–C05/C14 cobrem série/calendário/condições já exigidos pelo contrato.
Q01–Q06 cobrem leitura/revisão/recibo sem comandos implícitos.

As19 decisões anteriores continuam rastreadas na auditoria §10.4; DF-01 adiciona
o vigésimo aceite no registro e modelo F03.1, sem reescrever a auditoria histórica.
Os20 aceites estão
representadas aqui: A-DC01/06/07+AJ-01/04 em C01–C05/C14/Q03, A-DC02/08+AJ-02
em C06/C08/Q04/Q05, A-DC03/05 em C10–C12, A-DC04/09+AJ-03+LF-02 em C13/Q04,
A-DC10 em Q03, PF-A01 em C01/C02/C14/Q04, PF-A02/PF-P01/LF-01 em C06–C09/Q04.
DF-01 está em Terms/C01/C02/C03/C14; Q01–Q05 leem condições conforme a versão
aplicável e Q06 conserva o recibo original, sem reinterpretá-lo pela natureza atual.
A80–A87/PG07/09/12 cobrem imutabilidade, classificação prospectiva e auditabilidade.
Todas operações têm W ou leitura sem mutação, mesma autorização owner, erros
fechados e testes futuros. ACL/COMMIT ainda não foram executados.

**Parecer operacional após DF-01, base `0de4770`:** contrato funcional consolidado
e catálogo técnico pronto para apreciação final. Nenhuma decisão funcional
necessária ao escopo inicial ficou pendente nesta verificação direcionada.
Autorização expressa de implementação e aceite técnico continuam separados e
não foram obtidos por esta consolidação. AT-01/06, concorrência, RLS, COMMIT,
replay e desempenho precisam de prova futura. As fatias continuam planejamento;
nenhum teste de produto, banco ou implementação foi executado.
