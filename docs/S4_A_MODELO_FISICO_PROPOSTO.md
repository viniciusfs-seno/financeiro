# S4-A — Modelo físico proposto e revisão pré-implementação

**PROPOSTA FÍSICA — AGUARDANDO APROVAÇÃO TÉCNICA E AUTORIZAÇÃO DE IMPLEMENTAÇÃO.**

28/10/2026. Base inspecionada `b197b7745e4eb94d8275b1d5fc4984095a14cb88`,
branch `docs/s3-encerramento-s4-preliminar`, árvore inicialmente limpa.
Somente especificação: nenhum objeto, privilégio, migration ou teste foi executado.
O Gate A anterior permanece histórico no [desenho §16](S4_A_DESENHO_TECNICO_PROPOSTO.md).

Autoridade funcional: [contrato](S4_A_CONTRATO_RECORRENCIAS.md) e
[20 decisões aprovadas](S4_REGISTRO_DECISOES.md). Autoridade técnica ainda proposta:
[protocolos IN/L/OP/PG](S4_A_PROTOCOLOS_INTEGRIDADE.md),
[auditoria AT-01–AT-08](S4_A_AUDITORIA_TECNICA.md) e os
[contratos de operações desta rodada](S4_A_CONTRATOS_OPERACOES_PROPOSTOS.md).
Os [87 critérios](S4_A_CRITERIOS_ACEITE.md) são não executados; os79 anteriores
foram preservados e A80–A87 cobrem DF-01.

**Revisão independente pontual — base `8e99ea8`,28/10/2026:** somente esclarecer
calendário F04.1, mutabilidade DF-01 em F03.1, cobertura/paginação e recuperação
de pedidos. Naquele checkpoint DF-01 estava pendente. O complemento abaixo
sucede essa pendência, sem aprovar mecanismos físicos ou sua implementação.
AT-01–AT-08 e demais protocolos permanecem, sem nova auditoria abrangente.

**Consolidação DF-01 — 28/10/2026, base `0de4770`: aprovada funcionalmente pelo
proprietário.** Direction imutável na série; nature classificatória versionada
somente por C02 nos slots livres. Contrato funcional consolidado,20 decisões
rastreadas; especificação técnica pronta para apreciação final, não aprovada
por extensão. Nenhum código, migration ou teste de produto foi executado.

## 1. Base real e limites de reutilização

Referências correspondem aos arquivos da base acima; símbolos permitem conferir
o trecho mesmo após mudanças de numeração. R = leitura reutilizável; N = estrutura
S4 nova proposta. Não há extensão de escritor antigo autorizada ou necessária
identificada nesta alternativa.

| Dependência real | Caminho / símbolo | Uso e limite |
| --- | --- | --- |
| PostgreSQL configurado | [config](../supabase/config.toml), db.major_version=17 | Alvo documental PG17; versão efetivamente instalada não consultada |
| Proprietário e espaço | [S0](../supabase/migrations/20261014190000_s0_foundation.sql), financial_spaces, prevent_space_owner_change | R: owner e ID imutáveis; UNIQUE(id,owner_user_id), RLS owner. Membership não amplia autorização |
| Conta, entrada e linha | Mesmo arquivo, accounts, journal_entries, journal_lines; [modelo S1-C](../supabase/migrations/20261015030000_s1c_operation_model.sql), journal_lines_space_id_unique | R: S0 define UNIQUE(entry_id,account_id); S1-C acrescenta UNIQUE(space_id,id) na linha. A base vigente permite FK composta diretamente à linha |
| Postagem | [integridade S0](../supabase/migrations/20261014200000_s0_integrity.sql), post_financial_event, lock_entry_for_line | R: contas SHARE antes da postagem; inserção de linha bloqueia cabeçalho, normalmente novo. S4 nunca chama postagem |
| Contexto pronto e tempo | [S1-C](../supabase/migrations/20261015031000_s1c_personal_operations.sql), personal_operation_space, validate_operation_date | R: autorização pessoal; S4 tem validação própria de expectativa futura, não aplica proibição de fato futuro a data prevista |
| Categoria e reclassificação | [modelo S1-C](../supabase/migrations/20261015030000_s1c_operation_model.sql), categories, line_category_events; S1-C classify_personal_movement | R: categoria sugestiva; reclassificação usa advisory financeiro:s1c:line:<line_id>, após categoria SHARE |
| Correção bancária | [S1-D](../supabase/migrations/20261015050000_s1d_corrections.sql), personal_corrections, correct_personal_movement; [substituto](../supabase/migrations/20261015053000_s1d_replacement_integrity.sql) | R: original/reversal/replacement e unicidade por original; não transfere alocação S4 automaticamente |
| Compra, refund e reversão | [modelo S2](../supabase/migrations/20261016010000_s2_card_model.sql), card_transactions/card_operations/card_agenda; [operações](../supabase/migrations/20261016011000_s2_card_operations.sql), mutate_personal_card/card_post | R: transação selecionada é capacidade; purchase_root_id localiza refunds, não unifica capacidade de substitutos |
| Guarda com visão integral | [guarda S2](../supabase/migrations/20261016012000_s2_card_integrity.sql), require_card_integrity | R como padrão de definer privado e autoria persistida; não conhece tabelas S4 |
| Observação e undo | [S3](../supabase/migrations/20261024061811_s3_imports.sql), confirm_personal_import/undo_personal_import/import_entry_effective/import_entry_lineage | R: undo compensa apenas criações; FITID/claim não cria capacidade. Helper bancário inclui naturezas inelegíveis para S4 |
| Consulta seletiva | [lookup bounds](../supabase/migrations/20261027130000_s3_import_lookup_bounds.sql) | R como evidência de filtrar IDs antes do trabalho caro; não copiar cache/reescrita textual |
| Primitivas e fronteira web | [domínio](../packages/domain/src/index.ts), Money/parseCivilDate/dateInMonth; [Imports](../apps/web/src/features/imports/Imports.tsx), edit/consult/confirm; [contratos](../apps/web/src/features/imports/contracts.ts) | R: bigint/datas/revisão explícita; N: domínio, schemas e feature S4. Não reutilizar importador para gerar calendário |
| Provas existentes | [correções](../supabase/tests/corrections.test.mjs), [cartões](../supabase/tests/cards.test.mjs), [cadeias](../supabase/tests/imports-chain.test.mjs), [HTTP500](../supabase/tests/imports-http-limit.test.mjs), [histórico](../supabase/tests/imports-history-http.test.mjs), [Panorama](../supabase/tests/period-summary-equivalence.test.mjs) | R: harness de COMMIT, sessões concorrentes e HTTP; nenhuma execução nova nesta inspeção |

Compatibilidade: [S0](DECISOES_S0.md), [S1-D](S1_D_CONTRATO_COMPENSACAO.md),
[S2](S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md), [S3 D1–D7](S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md).
Requisitos: [PRD RF-03/05/06/07/08](specs/01_PRD_v1.0.md),
[arquitetura](specs/02_ARQUITETURA_E_REGRAS_v1.0.md),
[roadmap B08/B11](specs/03_ROADMAP_E_CRITERIOS_v1.0.md).
Planejamento não é saldo; pagamento de fatura não é novo consumo.

## 2. Convenções físicas e minimalidade

Recomendação: **13 tabelas novas**, doze em public e uma em private. O schema
public não implica grants de escrita. Nenhuma tabela nova contém saldo bancário,
E corrente persistido, bit pago, FITID ou arquivo. Nomes/tipos/limites abaixo são
propostas para aprovação técnica, não objetos existentes nem código executável.

| Convenção | Especificação proposta |
| --- | --- |
| IDs | uuid; PK usual (space_id,id). IDs opacos não autorizam acesso |
| Contexto | space_id uuid obrigatório; FK ao bootstrap pessoal pronto quando a tabela é raiz; descendentes referenciam raízes S4 do mesmo espaço |
| Autoria | created_by uuid, created_at timestamptz do servidor; FK (space_id,created_by)→financial_spaces(id,owner_user_id) para trilhas/raízes, sem aceitar autor do cliente |
| Revisões | bigint positivo; revisão esperada zero significa ausência de cabeça. Overflow recusa atomicamente, nunca volta a zero |
| Valores | bigint por quantia, 0..900000000000000 para V conhecido, 1..900000000000000 para D/alocação; agregados numeric exato. API usa string decimal sem sinal/zeros à esquerda, salvo "0" permitido para V/revisões |
| Datas | date, finitas entre 1900-01-01 e 9999-12-31; instante de revisão separado. Não converter date pelo fuso do computador |
| Texto | text; nome aparado 1–100 pontos de código; motivo aparado 1–300; NUL recusado antes do cast. Sem NFC/caixa automática de nomes, IDs ou observações |
| JSON | jsonb fechado, discriminado e versionado; tipos e chaves extras recusados. Arrays canônicos por chave, sem IDs repetidos. Dinheiro continua string no JSON |
| Deleção | Sem DML cliente e sem cascata nova sobre fatos S0–S3; FKs NO ACTION/RESTRICT. Exclusão de usuário/produção não ganha nova promessa nesta etapa local |
| Referências internas | Todas as FKs entre entidades S4 incluem space_id e, quando necessário, série/ocorrência/origem. PK/UNIQUE alvo não diferível; índices nas colunas de busca das FKs |

Comparação: uma tabela genérica com JSON para tudo reduz DDL, mas enfraquece FKs,
tipos e acesso seletivo. Uma tabela separada por dispensa/D/reabertura duplica
trilhas sem benefício: recomenda-se evento tipado único F07. Projeções F01/F02/
F04/F05/F06/F08 são justificadas por CAS, calendário e ocupação; não são autoridades
financeiras. Manifesto F13 é discutido criticamente na seção 5.

## 3. Catálogo físico — F01–F13

Campos comuns de criação/autoria/operação seguem §2; last_operation_id aponta
para F13 e revision só cresce por comando. Nenhuma referência de estado derivado
é validada apenas no frontend. Cada tabela tem RLS habilitada.

Antes de calcular date/interval a partir de ordinal, comparar com o último
ordinal representável pela frequência/âncora até9999-12-31, em aritmética exata.
Aceitar uma string bigint sintaticamente válida não autoriza overflow de data.
Tipo/limite inválido recusa integralmente, sem clamp de data ou renumeração.

### F01 — public.recurrence_space_heads

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id uuid PK/FK→personal_space_bootstraps(space_id); revision bigint>0; last_operation_id uuid |
| Cardinalidade/mutação | 0..1 por espaço; criada no primeiro comando, nunca na consulta; comandos incrementam revisão |
| Constraints/índices | PK(space_id); FK(space_id,last_operation_id)→F13; revisão exata no manifesto |
| Invariante/risco | Serialização e cursor S4, IN07/11; não detecta correção S1/S2, requer vetor financeiro. Ausência lê revisão0 |

### F02 — public.recurrence_series

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,id uuid; revision bigint; created_by/at; lifecycle text active/cancelled; last_operation_id,last_event_id uuid |
| Cardinalidade/mutação | Espaço 1:N séries; identidade/autoria imutáveis; direction é identidade semântica fixa, obtida da primeira F03; nature pertence às versões F03, não é coluna global editável em F02; lifecycle/revision são projeção de eventos, sem DELETE |
| Constraints/índices | PK(space_id,id); FK espaço→F01, last_operation→F13; FK(space_id,id,last_event_id)→F07(space_id,series_id,id) diferível para ciclo de criação; índice(space_id,lifecycle,id) |
| Invariantes/risco | Duas séries semelhantes continuam distintas; cancelar não elimina protegidas/vencidas. Guarda reconstrói a mudança, lifecycle não é pagamento |

### F03 — public.recurrence_versions

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,id,series_id uuid; series_revision bigint; name text; direction income/expense; nature recurring_bill/subscription; medium bank/card; expected_account_id/expected_card_id/category_id uuid nullable; value_mode fixed/estimated/unknown; forecast_minor bigint nullable; operation_id uuid; autoria |
| Cardinalidade/mutação | Série 1:N versões imutáveis completas; direction copiada e sempre igual à primeira F03, nature pode mudar prospectivamente em nova versão por C02; não duplicar calendário nem D nesta tabela |
| Constraints | PK(space_id,id), UNIQUE(space_id,series_id,id), UNIQUE(space_id,series_id,series_revision); FK série; FKs opcionais(space_id,recurso) a accounts/credit_cards/categories; modo unknown↔V null, demais V>=0; meio impede referência do outro ramo |
| Índices/operação | (space_id,series_id,series_revision DESC); nova versão em criação/revisão; proprietário e natureza da categoria/conta validados no comando/guarda |
| Invariantes/risco | Versão arquivada não é apagada; recurso arquivado permitido como referência pendente. FK isolada não prova kind de conta/categoria; guarda valida condição declarada, sem exigir recurso ativo para sempre |

#### F03.1 DF-01 — direction fixa e nature versionada: aprovação funcional

O pedido do proprietário posterior à base `0de4770` aprovou direção fixa e
natureza classificatória versionável, não o congelamento dos dois campos da
recomendação antiga. Alternativas e pendência anteriores ficam no Git `0de4770`;
o [registro](S4_REGISTRO_DECISOES.md) contém o alcance da decisão vigente.

| Elemento | Especificação consolidada; mecanismos continuam propostos |
| --- | --- |
| F02 / direction | C01 fixa income/expense na primeira F03 (series_revision=1). Comandos/guarda comparam qualquer versão seguinte à direção inicial; nenhuma operação S4-A altera a direção da série. Nova direção exige C01 de outra série, sem migração de histórico |
| F03 / nature | Nova versão imutável por C02 pode trocar recurring_bill↔subscription em ambas direções; armazenar autor/instante/motivo e antes/depois. A distinção é classificatória e não muda regras financeiras |
| F05 / vigência | Repartir faixas somente para slots livres abrangidos pela revisão; nenhuma mudança de segmento por nature. Prévia lista faixas e protegidas preservadas |
| F06 / protegidas | applied_version_id mantém natureza anterior e condições preservadas; consulta não aplica última nature global. C14 não recebe direction/nature nem altera esses campos individualmente |
| C03 / Terms | Direção sempre coincide com a inicial; natureza é cópia de conferência da versão-base de condições apresentada/revalidada na transição, não campo editável por C03. Natureza nova usa C02 |

Guarda compara direção entre versões e classe do comando que mudou natureza,
além de manifesto/recibo/faixas/condições protegidas. Nature divergente em C03
ou qualquer direction divergente recusa, sem gravar metadados parciais. A
versão-base de C03 é resolvida pelo servidor conforme vigências existentes e
incluída na prévia; não aceitar versão arbitrária para simular mudança de natureza.
Mudança de calendário e de natureza requer comandos explícitos separados e nova
revisão entre eles, conforme o protocolo de um comando por transação já proposto.

Nenhuma tabela/coluna adicional em F02 ou mudança de FKs é necessária nessa
alternativa: direção canônica vem da primeira F03; classificação aplicada vem da
versão apropriada a cada slot. Mudar natureza não muda D/E, pagamentos, alocações,
saldo ou fatos S0–S3. Preço/categoria/meio seguem seus próprios contratos, sem
inverter direção incidentalmente. Testes documentados A80–A87/PG07/09/12 verificarão
direção, duas transições de nature, protegidas, K/segmento, replay e concorrência.

### F04 — public.recurrence_segments

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,id,series_id uuid; frequency weekly/monthly/yearly; anchor_on date; preferred_day smallint nullable; preferred_month smallint nullable; nominal_start date; initial_ends_before date nullable; nominal_end date nullable exclusivo para geração livre corrente; end_ordinal bigint nullable exclusivo; paused_ordinals int8multirange; revision bigint; created_operation_id,last_operation_id uuid |
| Cardinalidade/mutação | Série 1:N segmentos; identidade/âncora/frequência/start/initial_ends_before imutáveis; end/pausas/revisão são projeções auditáveis de cortes dos livres, não edição destrutiva |
| Constraints | PK(space_id,id), UNIQUE(space_id,series_id,id); FK série; semanal day/month null, mensal day1..31 e month null, anual day1..31/month1..12, preferência extraída da âncora; ordinal0 é o primeiro slot nominal elegível conforme F04.1, não necessariamente anchor_on; pausas finitas/não negativas dentro do domínio original |
| Índices/operação | (space_id,series_id,nominal_start,id), (space_id,series_id,nominal_end); criar/cortar/pausar/retomar por comando; multirange normalizada sem extensão |
| Invariantes/risco | Guarda serializada proíbe sobreposição de domínios livres de segmentos e corte estrutural que atravesse protegidas; cancelar geração livre não elimina protegidas além do corte. Não usar UNIQUE(data) para proibir coincidência de datas ajustadas. Intervalos não enumeram décadas |

#### F04.1 Âncora de cadência, início e ordinal inicial

Esclarecimento técnico que sucede a frase “ordinal0 é a âncora” da base
`8e99ea8`; não exige anchor_on=starts_on nem proíbe início anterior à âncora.
O contrato aprova K e cadência civil, mas não aprovou aquela convenção física.

| Campo/conceito | Regra proposta precisa |
| --- | --- |
| Schedule.anchor_on / F04.anchor_on | Referência civil imutável da grade, não limite inicial adicional; fornece fase semanal ou dia/mês preferidos |
| Schedule.starts_on / F04.nominal_start | Mesmo valor: limite inclusivo ORIGINAL da vigência nominal do segmento, imutável; não é substituído pela primeira data emitida |
| Schedule.ends_before / F04.initial_ends_before | Mesmo limite exclusivo original, ou null; se informado, maior que starts_on. Cortes posteriores de livres usam nominal_end, sem reescrever esse original |
| k_start | Deslocamento inteiro assinado da grade que produz a primeira data >=nominal_start. Derivado de âncora/início imutáveis, não nova coluna nem ordinal recebido do cliente |
| Ordinal n | Inteiro não negativo a partir do primeiro slot elegível: nominal(n)=grade(k_start+n). Não é a quantidade de itens entregues, não muda por pausa, preço, dispensa ou reagendamento |

Grade(k), conceitualmente, sem SQL executável: semanal=anchor_on+7k dias;
mensal=mês da âncora deslocado k meses, com dia preferido ORIGINAL limitado ao
último dia daquele mês; anual=ano da âncora+k com mês/dia preferidos ORIGINAIS e
mesma regra de mês curto. k pode ser negativo; não criar datas fora de1900–9999.
Encontrar k_start por diferença de dias/meses/anos e comparação com o candidato
local, não expandindo desde a âncora. Nunca calcular março somando mês a28/02.

No semanal, k_start=ceil((nominal_start−anchor_on)/7), com divisão matemática
correta também para diferenças negativas. No mensal, começar pela diferença
inteira dos meses; no anual, pela diferença dos anos: construir o candidato
com a preferência original e incrementar k uma vez se ele preceder o início.
Detectar exaustão de ano/mês em aritmética antes de construir date fora do limite.

Emitir somente n>=0 com data nominal dentro da vigência original e do domínio
civil, depois aplicar cortes de livres/pausas e exceções protegidas. A grade
anterior ao início não gera ocorrência, identidade materializada ou cobrança.
Um slot elegível pausado mantém seu n: o primeiro item VISÍVEL pode ter ordinal
maior que0. Reagendamento ajusta a seleção operacional, não refaz k_start ou n.
O limite de início vale para a data nominal; não introduz restrição adicional
ao reagendamento individual já aprovado. Não há ocorrências S4 implementadas
para renumerar: este ajuste substitui uma convenção técnica ainda proposta.

Se nenhuma data da grade couber no domínio/vigência, o conjunto é vazio e a
resposta informa esgotamento/ausência de slots elegíveis; não gerar ordinal0
fictício nem fazer clamp para o início/fim. Comando para K inexistente recusa.
Essa situação não impõe proibição nova de cadastro ou obrigação de igualar datas.
Em fim civil9999, encerrar geração em vez de tentar construir ano10000.

| Exemplo conceitual | k_start / sequência elegível |
| --- | --- |
| Semanal: âncora05/10/2026, início08/10/2026 | k_start=1; n0=12/10, n1=19/10;05/10 não é ocorrência dessa vigência |
| Semanal: mesma âncora, início27/09/2026 | k_start=-1; n0=28/09, n1=05/10; início anterior à âncora é aceito sem deslocar a semana |
| Mensal: âncora31/01/2026, início10/02/2026 | k_start=1; n0=28/02, n1=31/03; não criar10/02 ou preservar dia28 como nova âncora |
| Mensal: âncora31/01/2028, início10/02/2028 | n0=29/02, n1=31/03; regra bissexta, mesma preferência31 |
| Anual: âncora29/02/2024, início01/02/2025 | k_start=1; n0=28/02/2025, n1=28/02/2026, n2=28/02/2027, n3=29/02/2028 |
| Anual: mesma âncora, início01/01/2023 | k_start=-1; n0=28/02/2023, n1=29/02/2024; sem proibição de início anterior à referência |
| Limite inferior: mensal31/01/1900, início01/02/1900 | n0=28/02/1900;1900 não bissexto. Em2000 fevereiro pode ter29, em2100 tem28 |
| Limite superior: mensal31/12/9999, início31/12/9999 | Apenas n0 válido; próximo slot esgotado. Anual29/02/2024 com início01/03/9999 não tem slot representável antes do limite |

C01 cria segmento e faixas F05 a partir do domínio elegível, sem materializar
slots; ordinal inicial é0 se o domínio não estiver vazio. Em C03, exigir
Schedule.starts_on>=p_cutoff_on; nominal_start=starts_on do novo segmento, não
max implícito nem âncora forçada ao corte. A prévia mostra eventual intervalo
sem slots entre corte e primeiro nominal. Fim do segmento anterior limita seus
livres; os protegidos continuam sujeitos à recusa de corte já contratada. Cada
novo segmento tem seu k_start/n próprios, sem renumerar segmento antigo.
F05 cobre o domínio de ordinais elegíveis; F06 recalcula nominal pela mesma
função, usando vigência original. Não muda a definição financeira de competência.
Exemplos são especificações não executadas; provas futuras A01–A08/A23/A31,
PG07/PG15 incluem igualdade SQL/domínio, bordas e ausência de mutação em leitura.

### F05 — public.recurrence_version_ranges

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,series_id,segment_id,version_id uuid; from_ordinal bigint; until_ordinal bigint nullable; last_operation_id uuid |
| Cardinalidade/mutação | Segmento 1:N faixas correntes [from,until), contíguas/disjuntas no domínio aplicável; projeção reconstruível. Só comando divide/substitui/remove faixas, com antes/depois no evento |
| Constraints | PK(space_id,segment_id,from_ordinal); FKs(space_id,series_id,segment_id)→F04 e(space_id,series_id,version_id)→F03; início>=0, fim>início. Guarda de conjunto prova cobertura/ausência de sobreposição |
| Índices | PK sustenta versão predecessora por ordinal; índice(space_id,version_id). Sem extensão btree_gist proposta |
| Invariantes/risco | Preferida a escolher última revisão global: isso pode sobrescrever reajuste futuro já agendado sem revisão. Inclui vigência de nature por DF-01 somente em livres; protegida usa F06.applied_version_id, não a faixa corrente. DELETE técnico de projeção exige manifesto com imagem anterior e posterior, nunca DELETE da trilha |

### F06 — public.recurrence_occurrences

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,id,series_id,segment_id uuid; ordinal bigint; nominal_on date; applied_version_id uuid; adjusted_on date; revision bigint; intent active/paused/cancelled/waived; due_mode unknown/confirmed; due_minor bigint nullable; overrides jsonb fechado; closure_event_id,last_event_id,last_operation_id uuid nullable conforme ramo |
| Cardinalidade/mutação | 0..1 por K=(space,series,segment,ordinal); só materializa em comando. Identidade/nominal/primeira proteção imutáveis; demais campos projeções de eventos. Slot materializado permanece protegido mesmo após liberação/invalidação |
| Constraints | PK(space_id,id), UNIQUE K, UNIQUE(space_id,series_id,id); FK segmento com série, versão aplicada com série; ordinal>=0 e nominal recalculável; due_mode confirmed↔D>0, unknown↔D null; waived exige D corrente null e evento de dispensa, não D0 |
| FKs/índices | last_event e closure_event→F07 por espaço/ocorrência, diferíveis; (space_id,adjusted_on,series_id,segment_id,ordinal); (space_id,series_id,segment_id,ordinal); (space_id,intent,adjusted_on,id) |
| Invariantes/risco | Overrides só campos apresentados pela operação, schema fechado; direção/identidade e natureza aplicada da protegida não mudam por C14. Referência de versão não pode ser trocada para adotar natureza nova individualmente; condições individuais permitidas seguem revisão explícita, sem propagação global. E/configuração/validade do encerramento não são colunas autoritativas |

### F07 — public.recurrence_events

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,id,series_id uuid; occurrence_id uuid nullable; scope series/occurrence; series_revision,entity_revision bigint; event_type text de catálogo fechado; operation_id uuid; before_data,after_data jsonb canônicos; reason text quando exigido; created_by/at |
| Cardinalidade/mutação | Série/ocorrência 1:N eventos imutáveis; devido/dispensa/abatimento/reabertura/reagendamento/encerramento têm tipos distintos. Reabertura unknown é distinta de due_confirmed |
| Constraints | PK(space_id,id), UNIQUE(space_id,series_id,id), UNIQUE(space_id,occurrence_id,id), UNIQUE(space_id,series_id,series_revision); FK série e FK(space_id,series_id,occurrence_id)→F06; scope occurrence↔occurrence_id presente; FK operação→F13; esquema de before/after por event_type |
| Unicidade/índices | UNIQUE parcial(space_id,occurrence_id,entity_revision) para scope occurrence; índices(space_id,series_id,created_at,id), (space_id,occurrence_id,entity_revision). Todo comando altera uma série e emite um evento: series_revision incrementa sempre; entity_revision é a revisão do slot, ou igual à série no scope series |
| Invariantes/risco | Unicidades parciais imediatas não são alvo de FK nem diferíveis; referências usam PK/UNIQUE completas. Payload não é metadado arbitrário; guarda compara imagens com manifesto e projeções. FK/evento/operação individuais não provam que event.operation_id=allocation.operation_id: a guarda exige também essa igualdade |

### F08 — public.recurrence_origins

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,id uuid; kind bank/card_purchase; bank_line_id,card_transaction_id uuid nullable; current_allocation_id uuid nullable; revision bigint; created_operation_id,last_operation_id uuid |
| Cardinalidade/mutação | Uma por fato canônico; chaves do fato imutáveis. Ponteiro é a única ocupação corrente; titular deriva de F09, evitando coluna titular duplicada |
| Constraints bancárias | FK(space_id,bank_line_id)→journal_lines(space_id,id), usando journal_lines_space_id_unique acrescentada em S1-C. CHECK exige só ramo banco ou só cartão; conta/entrada são obtidas da linha, não duplicadas |
| Constraints cartão | FK(space_id,card_transaction_id)→card_transactions(space_id,id); comando/guarda provam kind purchase, natureza e efetividade; card_id é obtido do pai, não duplicado |
| Unicidades/ponteiro | UNIQUE parcial(space_id,bank_line_id) para banco; UNIQUE parcial(space_id,card_transaction_id) para cartão. FK(space_id,id,current_allocation_id)→F09(space_id,origin_id,id) diferível; ponteiro null=livre, não prova de capacidade válida |
| Índices/invariantes | Índices dos fatos e PK; (space_id,current_allocation_id) para lookup. Alocação parcial ocupa toda origem para aquela ocorrência; sobra não habilita outra. Corrigir não apaga origem nem libera ponteiro automaticamente |
| Risco residual | OriginRef externo entrada+conta resolve exatamente uma linha pela unicidade S0, depois guarda bank_line_id; aliases não criam outra origem. Natureza/signo/duas linhas/ativo efetivo continuam verificações transacionais, não propriedades da FK |

### F09 — public.recurrence_allocations

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,id,occurrence_id,origin_id,event_id,operation_id uuid; amount_minor bigint positivo; created_by/at |
| Cardinalidade/mutação | N origens→1 ocorrência; registros imutáveis; aumentar/reduzir atribuição libera antiga e insere nova na MESMA ocorrência, não soma dois pagamentos da mesma origem |
| Constraints | PK(space_id,id), UNIQUE(space_id,origin_id,id), UNIQUE(space_id,occurrence_id,id), UNIQUE(space_id,event_id,origin_id); FKs origem/ocorrência/evento com ocorrência/operação do mesmo espaço; amount dentro do limite |
| Índices/ocupação | (space_id,occurrence_id,id), (space_id,origin_id,id); F08 aponta no máximo uma corrente. Guarda prova conjunto de alocações sem liberação = ponteiro corrente e magnitude<=capacidade na decisão |
| Risco | Unicidade de ponteiro não basta: uma inserção órfã sem liberação poderia inflar soma; guardas de F13 e row guards rejeitam. Consultas E partem do ponteiro, jamais somam toda trilha |

### F10 — public.recurrence_allocation_releases

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,allocation_id,occurrence_id,event_id,operation_id uuid; reason text; created_by/at |
| Cardinalidade/mutação | Alocação 0..1 liberação imutável; desassociação/revisão de magnitude/reassociação |
| Constraints/índices | PK(space_id,allocation_id); FK(space_id,occurrence_id,allocation_id)→F09; FK evento com ocorrência; índice(space_id,event_id); operação do mesmo espaço |
| Invariantes/risco | Liberação só da atribuição corrente esperada; limpa/troca ponteiro atomicamente. Pode liberar origem inválida, não exige efetividade eterna. Replay antigo não libera atribuição posterior |

### F11 — public.recurrence_refund_proofs

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,occurrence_id,closure_event_id,allocation_id,refund_transaction_id,operation_id uuid |
| Cardinalidade/mutação | Evento de encerramento 1:N provas tipadas, cada refund associado à alocação/compra correspondente; imutáveis |
| Constraints | PK(space_id,closure_event_id,allocation_id,refund_transaction_id); FKs evento/ocorrência, alocação/ocorrência, refund→card_transactions(space_id,id), operação. Declaração explícita de aplicabilidade e ausência de obrigação exigível fica no evento, não inferida por número |
| Índices | (space_id,allocation_id,closure_event_id), (space_id,refund_transaction_id); consulta por evento via PK |
| Invariantes/risco | Guarda valida root/card/kind refund, soma de refunds reais efetivos por compra e prova integral de todas origens pertinentes. Uma FK não prova isso. Zero da fatura e reverse de erro não são refund. Prova inválida depois continua histórica, conclusão atual deriva/requer revisão |

### F12 — public.recurrence_operation_receipts

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,request_id uuid; command text; contract_version smallint; request_payload jsonb; result jsonb; created_by/at |
| Cardinalidade/mutação | 1 recibo imutável por manifesto; PK(space_id,request_id), FK do mesmo par→F13. request_id é também operation_id das tabelas novas |
| Constraints/índices | JSON object/version/espécie fechados; PK é índice de replay. Guarda exige resultado/payload canônicos iguais ao plano privado e IDs/revisões realmente gravados |
| Invariantes/risco | Autorização atual precede replay; comparação integral JSONB, não só hash. Recibo original não é estado atual; HTTP devolve após COMMIT. Sem dados bancários brutos ou rascunho |

### F13 — private.recurrence_operation_manifests

| Item | Especificação |
| --- | --- |
| Finalidade/campos | space_id,request_id uuid; transaction_id xid8; command text; actor_id uuid; created_at timestamptz; canonical_request,write_plan,financial_dependencies,expected_receipt jsonb fechados |
| Cardinalidade/mutação | 1 por comando novo/recibo, imutável; PK(space_id,request_id); UNIQUE(transaction_id) limita um comando S4 distinto por transação; FK(space_id,actor_id)→financial_spaces(id,owner_user_id) |
| Constraints/índices | xid8 é gerado por pg_current_xact_id(), nunca parâmetro; PK/replay, UNIQUE transação. IDs novos e imagens antes/depois planejados ANTES das escritas. JSON contém só IDs autorizados/valores/revisões necessários, não extratos |
| Operação/risco | Só dispatcher privado do comando pode inserir; sem SELECT/DML/EXECUTE cliente. Não basta possuir xid8 para autorizar. Plano serve à integridade da escrita daquela operação, não à validade financeira futura |

## 4. Viabilidade PostgreSQL e desenho das guardas

Documentação primária PG17 consultada, não teste: [constraints](https://www.postgresql.org/docs/17/ddl-constraints.html),
[constraint triggers](https://www.postgresql.org/docs/17/sql-createtrigger.html),
[snapshots](https://www.postgresql.org/docs/17/transaction-iso.html),
[volatilidade](https://www.postgresql.org/docs/17/xfunc-volatility.html),
[locks](https://www.postgresql.org/docs/17/explicit-locking.html),
[funções](https://www.postgresql.org/docs/17/sql-createfunction.html),
[RLS](https://www.postgresql.org/docs/17/ddl-rowsecurity.html),
[multiranges](https://www.postgresql.org/docs/17/rangetypes.html) e
[xid8](https://www.postgresql.org/docs/17/functions-info.html).

| Proteção | Mecanismo realmente aplicável / limite |
| --- | --- |
| Mesmo espaço | FKs compostas para PK/UNIQUE completas NÃO diferíveis dos pais; MATCH SIMPLE para relações opcionais, CHECK exige combinação de nulls correta. Não confiar em parte nullable para validar ramo obrigatório |
| Ciclos novos | FKs de ponteiros cabeça→evento/alocação diferíveis inicialmente diferidas; pais novos são inseridos antes das referências imediatas. Sem FK que exija futuro fato continuar efetivo |
| Unicidade | PK/UNIQUE completas imediatas nas identidades e recibos; parciais imediatas nos ramos de origem/evento. Índice parcial não é FK target, não oferece adiamento. Não usar ON CONFLICT com unicidade diferível como árbitro |
| Somas/capacidade | CHECK só magnitude da própria linha. Comando serializado + ponteiro único + guarda de conjunto, nunca CHECK com subconsulta ou soma cruzada supostamente declarativa |
| Faixas/segmentos | Comando com lock S4 e guarda compara interseções/cobertura normalizada; sem supor UNIQUE(início) suficiente. Evita extensão nova apenas para exclusão GiST, com custo de validação a medir |
| Write skew | Locks compartilhados com escritores financeiros + mutex S4 + CAS/releitura; adiar trigger sozinho não serializa nada |
| Guarda final | private.require_recurrence_operation_integrity proposta: constraint trigger AFTER INSERT FOR EACH ROW em F13, DEFERRABLE INITIALLY DEFERRED. Uma execução completa por manifesto, não por alocação |
| Linha indevida sem manifesto | private.guard_recurrence_write proposta: BEFORE ROW nas tabelas/projeções, valida manifesto PRIVADO da transação atual, chave exata, operação e imagens; trigger só no manifesto não capturaria linha forjada sem manifesto |
| Histórico | BEFORE UPDATE/DELETE rejeita trilhas F03/F07/F09/F10/F11/F12/F13. Projeções mutáveis exigem plano antes/depois e revisão; F05 admite DELETE somente como substituição prevista. TRUNCATE revogado |
| Ordem de triggers | Não depender de nome alfabético entre validadores: validação de imagem numa função única por classe; guarda final não depende da ordem de FKs diferidas. Forçar constraints IMMEDIATE prematuramente pode recusar operação incompleta, jamais validar metade |
| Snapshot | Escrita PL/pgSQL VOLATILE, Read Committed verificado; nova instrução depois dos locks renova leitura. STABLE em consulta única conserva snapshot da chamada, não entre requisições |
| Privilégio | Definer executa como seu owner, não significa bypass universal. Proposta escolhe owner técnico postgres com visão integral verificada na futura instalação, search_path vazio, objetos qualificados e helpers sem EXECUTE cliente |

### 4.1 O que a guarda final confere

Manifesto/recibo existentes e iguais, mesmo espaço/autor proprietário, transação
atual, espécie e conjunto exato de PKs/imagens. Conferir mudanças de F01/F02/F04/
F05/F06/F08, eventos, condições preservadas, alocações/liberações e provas F11.
Recalcular capacidade/efetividade do conjunto financeiro afetado sob os locks
já adquiridos. Operação sem novo vínculo também confere evidências anteriores.

Não conferir todas alocações antigas como elegíveis para sempre: uma operação
de liberação pode atuar em origem inválida. Guarda valida a transição permitida,
evidências que sustentam a DECISÃO nova e coerência estrutural das preservadas.
Correção posterior não dispara guarda S4 em tabela antiga nem exige novo recibo.

Row guards não consultam apenas RLS do cliente. Confrontam o manifesto privado
da transação e recusam linha adicional, imagem/tabela/chave não planejada ou
manifesto antigo. Guardas não são funções RPC nem autorizam o manifesto a partir
de GUC/UUID. O comando que o insere autentica e fecha o plano; cliente não pode
criar seu próprio plano. Testar também concessão acidental de DML só em negócio.

Em DELETE técnico de F05, localizar o manifesto pelo xid8 ATUAL e comparar a
imagem OLD planejada; não exigir que last_operation_id antigo seja da transação
nova. Em INSERT/UPDATE, NEW aponta para a operação atual e OLD deve coincidir com
o before previsto. Substituição de faixas remove as linhas antigas antes de
inserir novas com a mesma PK, sob mutex S4; a unicidade imediata não é suspensa.
Ordem das escritas é parte do plano; leitores MVCC não veem a lacuna intermediária.

Uma guarda por manifesto evita revalidar o lote inteiro N vezes no COMMIT.
BEFORE ROW faz lookup indexado do seu item de plano; um grande JSON varrido por
linha ainda pode ser quadrático. Recomenda-se plano como mapas por tabela/PK,
com lookup por chave, e medir deserialização/TOAST: se não cumprir 8s, rever
armazenamento do plano antes de autorizar escala; não declarar JSON lookup O(1)
nem introduzir cache GUC. Nenhum trigger ou índice novo foi implementado.

## 5. Manifesto privado — manter, reduzir ou eliminar?

| Alternativa | Benefício | Falha/custo |
| --- | --- | --- |
| Só autorização RPC, sem manifesto | Menos uma tabela e escrita | Defende API normal, mas não satisfaz a ameaça AT-06 de DML acidental em negócio e referência a recibo antigo sem plano exato |
| Embutir plano no recibo público | Mesma PK e menos tabela | Expõe dependências/imagens privadas, exige escrita inicial incompleta e mutação de recibo; contrapõe imutabilidade/saída pública mínima |
| F13 privado + F12 final | Fronteira de privilégio e plano exato por transação | Duplica payload por finalidade, armazenamento/guarda a medir; exige provar acoplamento e proibição de DML/EXECUTE |

Recomenda-se **manter F13**, com apenas footprint revisado e imagens das escritas,
sem snapshot integral de saldo/cartão/espaço ou todas as candidatas. Request e
receipt são cópias de auditoria da operação, não motores de efetividade. Um
refund corrigido depois não altera manifesto: leitura deriva novo estado dos
fatos; manifesto preserva por que o comando pôde confirmar naquela transação.
Rollback elimina F13/F12/escritas juntos. UNIQUE(xid8) e verificação no início
recusam segundo comando distinto na mesma transação; replay antigo não escreve.
Isso não é prova criptográfica contra DBA, que pode desabilitar todo mecanismo.

## 6. AT-01 físico — ordem real e interleavings

Protocolo completo L00–L09 permanece referência. Chaves propostas S4:
financeiro:s4a:request:<space>:<uuid> e financeiro:s4a:space:<space>, com
pg_advisory_xact_lock/hashtextextended(...,0), assim como padrão existente.
Colisão de hash pode serializar operações não relacionadas; nunca concede acesso.
Ordenar UUIDs por comparação uuid PostgreSQL, não localeCompare do navegador.

Contexto financial_spaces com SHARE antes dos locks financeiros. Fatos bancários
usam EXATAMENTE financeiro:s1d:original:<space>:<entry>; cartão usa
financeiro:s2:card:<card>; classificação pertinente financeiro:s1c:line:<line>.
Depois mutex S4, cabeças/controles S4 em ordem tabela/PK e atualização sem mudar
PK. Não adquirir UPDATE/SHARE em conta/categoria nem lock S3 depois de original.
FK em pai imutável obtém referência, não substitui o advisory de efetividade.

No banco, a linha de classificação NÃO é bank_line_id: classify_personal_movement
seleciona a linha cuja conta tem kind igual a income/expense do cabeçalho
(S1-C, linhas236–238). F08 identifica a linha de ativo. Quando categoria integra
a revisão, resolver também essa outra linha imutável e usar seu advisory exato;
bloquear só a linha de ativo não bloquearia a reclassificação pertinente.

| Escritor existente | Recursos / ordem real | S4 concorrente | Risco / resposta proposta |
| --- | --- | --- | --- |
| S0 post_financial_event | Pedido/posting e contas SHARE; novo cabeçalho UPDATE ao inserir linhas | Associação de fato já comprometido | Não referencia fato invisível/não comprometido nem insere linha; KEY SHARE da FK ao original não disputa cabeçalho novo |
| S1-D correct_personal_movement | Pedido→categoria/contas SHARE→original→inversão/substituto/recibo | Vínculo, D, dispensa com X já ligado | S4 compartilha original mas não pede conta/categoria após ele; após espera nova instrução e C1 completo |
| S1-C classify_personal_movement | Categoria SHARE→linha advisory→versão | Revisão que inclua categoria | S4 original→linha→S4, sem categoria tardia; writer não volta ao original depois da linha |
| S2 compra/correção/refund | Pedido→cartão→contas/categorias/FKs conforme ação→agenda | Vínculo compra/encerramento LF-02 | S4 cartão primeiro e nenhum dependente antigo incompatível depois; revalidar revisão/root/provas |
| S3 confirm_personal_import | Pedido→espaço S3→cartões→categorias/regras→contas→originais→linhas | Vínculo/D e novas observações | S4 não pede espaço S3; observação não altera capacidade; criação nova exige escolha posterior |
| S3 undo criação | Pedido→espaço S3→contas→originais→linhas→S1-D | Associar criado/confirmar D | Lock original comum; se undo posterior invalida E por consulta; nenhum FK a estado ativo |
| S3 undo observação | Mesma preparação, sem compensar manual | Leitura/vínculo do manual | Claim inativo não invalida fato; não bloquear undo por mera evidência S4 |
| Conta archive | UPDATE accounts pelo fluxo existente; não advisory original | Revisão/vínculo histórico | Sem lock incompatível de conta S4; arquivamento não invalida passado. Estado de configuração lido no snapshot é informativo, não promessa de origem ativa futura |
| Cartão archive | settings via mutate_personal_card, cartão/revisão | Vínculo e configuração | Mesmo cartão; nova instrução vê revisão/arquivamento. Permite histórico elegível, futuro pendente |

### 6.1 Provas condicionais de desenho

Todas usam C0 antes dos locks, C1 em NOVA instrução após espera, CAS e guarda
final. Se C1 contiver recurso não fechado, rollback; nenhuma aquisição tardia.
X já ligado é incluído mesmo quando comando só muda D. Contexto SHARE é
compatível com KEY SHARE de FKs; pais imutáveis não recebem UPDATE S4. Não há
aresta antigo→S4 identificada. Isso é argumento estático, não prova empírica
de inexistência de deadlocks, nem contrato de composição SQL arbitrária.

| Caso / estado | T1 / T2 e ponto de espera | Releitura / permitido / proibido | Prova futura |
| --- | --- | --- | --- |
| I01 X40 efetivo, D100 | T1 S1-D toma original e corrige; T2 vínculo/revisãoD espera original | C1 vê personal_corrections e recusa snapshot. Ordem inversa: S4 comita válido, correção posterior permitida e E passa inválido em leitura; proibido recibo novo baseado em X já corrigido | PG01/A16/A65, duas ordens, COMMIT |
| I02 compra100 ligada | T1 S2 corrige compra; T2 associação espera cartão | Revisão/transação/reversal relidos; não seguir substituto. Ordem inversa permite correção posterior e revisão derivada | PG03/A16/A76 |
| I03 compra/refund100 sustenta encerramento | T1 corrige/neutraliza refund; T2 OP10 espera cartão | Prova/root/corte relidos; recusa encerramento obsoleto. T2 primeiro: decisão válida depois reavaliada, não bloqueia T1 | PG05/A72–A79 |
| I04 despesa criada S3 | T1 undo espera/segura original; T2 vínculo tem mesmo original | Undo primeiro: E0/conflito; S4 primeiro: histórico válido e depois inválido; proibido parcial/novo bloqueio de undo. Observação manual: fato continua efetivo nas duas ordens | PG04/A13/A17 |
| I05 X100 livre, duas ocorrências | T1/T2 origens iguais, depois S4/controle; perdedor espera original/cartão ou S4 | Revisão/ponteiro C1 recusa segundo titular. Mesmo UUID/payload é replay; proibido dois vínculos correntes | PG02/08/A18/A25 |
| I06 D100/E40 e novo Y60 | T1 confirma/revisaD, T2 alocaY; compartilham X e mutexS4 | Ambos fecham existentes; C1 ou CAS diverge, segundo revisa; não gravar E/D de snapshots distintos | PG01/02/09/A60/A64 |
| I07 E0, dispensar e vincularX | Dispensa pode chegar a S4 sem X novo; vínculo espera mutexS4 | Após espera C1/CAS detecta estado dispensado ou nova origem; segundo recusa. Não adquirir X descoberto depois; não confirmar dispensada+Epositivo | PG09/A64 |
| I08 dispensada, reabrir e cancelar | T1/T2 mutexS4 e série/ocorrência | CAS série+slot conserva protegida; reabrir não retoma série, D pode ficar null; pedido antigo recusa | PG10/A68–A71 |
| I09 conta/cartão próprio arquivado durante revisão | Cartão compartilha advisory; conta pode mudar sem original | Releitura/configuração contextual; passado efetivo permanece elegível. Não interpretar nome/arquivo ativo como autorização, nem selecionar substituto | PG14/A44–A49 |
| I10 outra S4 mudou lista de evidências enquanto T2 aguardava | T2 bloqueou C0, T1 comitou controleS4 primeiro | C1≠C0, rollback completo, nova revisão; proibido buscar lock financeiro novo após mutexS4 | PG01/02/A18/A30 |

**Como invalidar sem alterar escritor antigo:** F06 não armazena E/paid/validade
financeira. Consulta usa F08→F09 correntes e conjunto de fatos autorizado; exclui
original com personal_corrections/reversão S2 e respeita corte. Refund atual
revalida F11. Mudança posterior afeta resultado derivado, não requer UPDATE de
F06, trigger novo em S1/S2/S3 ou liberação automática da origem. Recibo continua
resultado de sua transação, claramente separado do estado atual. Leituras
atômicas no snapshot de uma chamada; nada promete congelamento entre chamadas.

Adaptador proposto novo private.recurrence_evidence_state: banco resolve a linha,
confere entry.kind income/expense, conta asset, sinal e consulta correção/reversão
existente; pode consultar helper S3 somente após restringir IDs e naturezas.
Para cartão consulta card_transactions e reversão por reversal_of; descendente
é o transaction_id de result da card_operations correct ligada à reversão,
confrontado com request_payload.data.transaction_id e efetividade. A raiz não
substitui essa prova. Cadeias são percorridas somente para IDs autorizados,
com detecção defensiva de ciclo e erro de integridade, nunca truncagem silenciosa.
Refunds válidos da raiz e suas reversões seguem datas/recomposição S2; agenda
continua autoridade de fatura/crédito. Resultado informa bruto, líquido, corte,
correção e candidatos; nunca escolhe candidato na confirmação.

## 7. AT-06 físico — papéis, RLS e privilégios

Papéis existentes referenciados pelas migrations: PUBLIC (pseudo-papel), anon,
authenticated; service_role é administrativo e proibido no cliente. postgres é
o owner técnico **proposto** para objetos/funções novas, a confirmar na instalação;
arquivos de migration sem OWNER TO não provam ownership atual. Não criar novo
papel de aplicação ou conceder BYPASSRLS a authenticated.

| Estrutura | SELECT direto authenticated | DML direto cliente | RPC autorizada | Guarda privilegiada | RLS |
| --- | --- | --- | --- | --- | --- |
| F01/F02/F03/F04/F05/F06 | Owner do espaço, mínimo necessário; nenhuma política de membership | Negado, inclusive TRUNCATE/REFERENCES/TRIGGER | Comandos estreitos/consultas | Leitura integral do conjunto afetado | Habilitada, SELECT owner |
| F07/F08/F09/F10/F11 | Owner, sem IDs bancários brutos | Negado | Associação/histórico autorizados | Mesma visão completa | Habilitada, SELECT owner |
| F12 | Owner somente | Negado | Replay/lookup autorizado | Confronto integral com F13 | Habilitada, SELECT owner |
| F13 private | Negado a PUBLIC/anon/authenticated | Negado | Nenhuma RPC de manifesto; dispatcher interno | Owner técnico lê independente de JWT | Habilitada, sem política cliente |
| Funções públicas novas | Não aplicável | Não aplicável | Só EXECUTE authenticated em assinaturas explicitamente listadas | Não expor guardas | Autorização explícita em definer |
| Helpers/row guards/final guard privados | Sem USAGE/EXECUTE cliente | Não aplicável | Só chamadas internas | Definer owner técnico, search_path vazio | Bypass só pelo papel técnico verificado |

Revogar EXECUTE PUBLIC no mesmo pacote transacional de criação futuro; objetos
qualificados, sem SQL dinâmico baseado no cliente, search_path vazio e sem
resolver objeto em schema gravável. Nenhuma grant nova em S0–S3. Leituras
complexas como calendário usam definer estreito autorizado antes dos IDs; simples
SELECT pode usar RLS/invoker. Ambas limitam espaço antes dos joins caros.

Revisar também default privileges: revogar acesso de service_role aos objetos
S4 novos se herdado automaticamente; não oferecer caminho administrativo pela
API para o produto. Owner técnico postgres permanece responsável por instalação/
guardas, sem chave administrativa no frontend. A prova de visão integral deve
conferir atributos do papel e ownership/FORCE RLS efetivos, não apenas o nome
postgres. Se a instalação não permitir o owner recomendado, a revisão de papel
NOLOGIN alternativo é checkpoint técnico bloqueante antes de expor comandos.

Guarda final não autoriza por auth.uid() tardio. Confere actor_id persistido com
owner imutável e mesma autoria em evento/recibo/plano. Mudança de JWT antes do
COMMIT não oculta linhas: owner técnico tem visão completa e não a repassa ao
chamador. Erro de referência alheia é RESOURCE_NOT_AVAILABLE sem distinguir
inexistência/existência externa. RLS não substitui FKs, ACL ou manifesto.

Testes precisam verificar owner real/ACL/search_path, criação de função com
EXECUTE PUBLIC acidental, DML experimental sem acesso F13, troca JWT/role,
rows adicionais após guarda antecipada e rollback no COMMIT. DBA com poder
de forjar F13 e desabilitar triggers está fora do modelo da aplicação.

## 8. AT-02–AT-08 na tradução física e leituras

| Achado original | Resolução física proposta | Dependência / risco restante |
| --- | --- | --- |
| AT-02 P2 | F06 fixa versão/condições; F05 só rege livres; F04 novo segmento não corta protegida, K permanece | PG07, comparação canônica entre SQL e domínio; sem alteração S0–S3 |
| AT-03 P2 | Keyset (adjusted_on,series_id,segment_id,ordinal), união por K ANTES do cursor; revisãoS4/contexto e vetor financeiro completo do universo U para filtros financeiros | PG15; fingerprint não é snapshot estável entre HTTP, custo U por página não comprovado |
| AT-04 P2 | F08 ponteiro único por origem canônica, F09 atribuição, F10 liberação; guarda prova conjunto sem liberação/ponteiro e capacidade sob lock | PG02/08/12; partial unique só chave canônica, não soma; sem N↔N |
| AT-05 P2 | F06 due_mode unknown+null após evento reopened_unknown; D antigo no F07; confirm_due posterior explícito | PG10; dispensa e reabertura não recuperam evidências nem série |
| AT-07 P2 | F04 intervalos/ordinais aritméticos, F05 lookup por faixa; F06 índice ajustada/intenção e F08/F09 joins por IDs antes de efetividade | PG16; vencidos materializados extensos e mapa do manifesto custam; nenhuma performance afirmada |
| AT-08 P2 | F08 transação de compra específica, F11 refund/prova por alocação; Ebruto e líquido S2 separados, conclusão LF-02 derivada | PG03/05/11; origem parcial/refund ambíguo continua revisão; pagamento da fatura nunca nova evidência |

### 8.1 Calendário, cursor e histórico

Consulta única STABLE autoriza contexto e restringe segmentos pela janela;
calcula limites de ordinais sem iterar desde a origem. Busca também F06 por
adjusted_on; sobrepõe materializadas e condições protegidas por K e suprime a
representação calculada antiga. Duas K na mesma data continuam duas linhas.

Lifecycle cancelled da série é informativo para a geração futura, não filtro
que possa remover vencidos anteriores ou materializadas protegidas. Corte de
cancelamento limita apenas a cauda livre; F06 valida K contra a vigência ORIGINAL
do segmento (initial_ends_before), não contra o novo nominal_end dos livres.
Materializadas protegidas além desse corte continuam selecionáveis por ajustada;
versão fixada existe mesmo se F05 retirou faixa livre futura. Já mudança estrutural
de segmento recusa corte atravessando protegida, conforme A31. Não confundir
esses dois comandos nem permitir ao cancelamento apagar uma parcial futura.

Cursor contém versão, intervalo [from,to), filtros, timezone, dia financeiro,
cutoff, revisão F01, última chave e fingerprint financeiro quando necessário.
Não assinado como autorização: payload é validado e contexto recalculado. Para
filtro/total financeiro, U é TODA união lógica no intervalo antes do filtro e
keyset; vetor ordenado inclui ponteiros, correções/ausências, refunds/cadeia e
conteúdo/revisões pertinentes. Comparar hash ajuda transporte, não dispensa
servidor recomputar dependências; colisão criptográfica é risco técnico, não
prova matemática de igualdade. Usar SHA-256 disponível no projeto, com versão
de canonicalização e serialização inequívoca, sem concatenação ambígua.

Cada página verifica universo/dependências antes de aplicar última chave.
Mudou: CURSOR_CONFLICT/reinício. Sem filtro financeiro, E é ao vivo no snapshot
da página, com contexto; não anunciar E congelado. Totais integrais vêm de U,
não soma de páginas; timeout/prova incompleta é erro, não cobertura completa.
CalendarView dos contratos §3.1 distingue interval_evaluation de page.complete/
has_more/next_cursor: avaliar U inteiro não afirma que todas as páginas foram
entregues. O cliente só marca travessia recebida após a cadeia inteira coerente,
desde a primeira até a página sem próxima; conflito invalida a agregação anterior.

Vencidos externos: faixas de ordinais livres de F04 menos pausas/cortes/chaves
materializadas demonstram existência sem expandir décadas; livres não têm D,
dispensa ou evidência. Materializadas pertinentes são buscadas por índice e
avaliadas separadamente. Falso indicador de pendência só após prova completa;
se não terminar em 8s, consulta falha explicitamente. Detalhamento externo usa
janelas próprias até12 meses com cobertura declarada, sem desaparecer atrasados.

O indicador externo é ao vivo no snapshot de cada chamada e identifica esse
contexto; o cursor do intervalo não congela pendências de todo o passado. Uma
mudança fora de U pode mudar o indicador, mas não autoriza omitir item de U ou
afirmar cobertura de fora da janela. A consulta explícita externa terá seu próprio
universo/cursor. Qualquer futuro requisito de congelar também o indicador exige
incluir suas dependências na comparação, não reutilizar o digest de U como prova.

Histórico recomposto: D/intenção atualmente aplicáveis com aviso de revisão
posterior, E de fatos efetivos até C. Trilha F07 mantém datas reais e antes/depois;
não reproduz tudo que era conhecido em T. Cut antes de refund não usa refund
futuro; evidência liberada não reaparece por corte. Guardar prova de decisão
não transforma valor observado num snapshot autoritativo de saldo.

### 8.2 Escala a provar, sem novos limites funcionais

Manter SQL8s; séries1/100/500 e controle1000, janelas90dias/12meses, versões1/10/100,
eventos100/1000/10000, início1900 e recente, mesmo/outros espaços; páginas50/100
e origens1/10/100 por comando são cargas/limites técnicos PROPOSTOS, não aprovados.
Medir C0/C1, expansão, fingerprint U, vencidos externos, guarda e HTTP+COMMIT,
loops/buffers/espera/CPU, cinco repetições com todas falhas registradas. Não usar
mediana boa para esconder cancelamento. Sem benchmark nesta tarefa.

## 9. Matriz de provas futuras e sequência de implementação proposta

| Invariante / risco | Estrutura / operação | Critérios de aceite preservados | PG / evidência futura |
| --- | --- | --- | --- |
| IN02/03 identidade/calendário | F03–F07; criar/revisar/segmentar/reagendar | A01–A08,A21–A22,A31,A35,A54,A67,A78 | PG07/15; projeções canônicas SQL/TS, COMMIT e ausência de mutação em leitura |
| IN06 dispensa/reabertura/D | F06/F07; due/waive/reopen/rebate | A09–A12,A26,A36–A37,A50–A63,A66,A68–A71 | PG09/10/12; Dnull/0/positivo, mesmas chaves e recibos |
| IN04 parciais/N→1/capacidade | F08–F10; allocate/release/rebind | A10,A18,A25–A28,A30,A39,A43,A60 | PG02/08; aliases, ambas ordens, limites e rollback |
| IN05/07 correção/undo/atendimento | F08–F10/fatos S1/S2; todas decisões com evidência existente | A13,A16–A17,A24,A64–A65 | PG01/03/04; espera observada, nova leitura, estados após COMMIT |
| IN01/12 cartão/refund | F11/F07; close_refund/consulta | A14–A15,A29,A33–A34,A38–A39,A72–A79 | PG05/11; caixa/consumo/fatura/crédito por oráculos separados |
| IN10 RLS/visão completa | Todas/F13; comandos e consultas | A20,A24,A28,A30,A44–A49 | PG06/13/14; catálogo ACL, JWT A/B/anônimo, DML/role switch e falha diferida |
| IN08/09 trilha/replay | F07/F12/F13 e ponteiros | A19,A22,A27,A30,A63,A70 | PG12/13; último passo falha, resposta perdida, payload divergente e segundo comando na mesma transação |
| IN07 locks/snapshots/deadlocks | F01/F02/F06/F08 e locks antigos | A18,A30,A64–A65,A71,A76 | PG01–PG05/14; duas conexões, ambas ordens, isolamento/volatilidade efetivos |
| IN11 paginação/cobertura | F04–F06 e vetor U | A21,A32,A35,A40–A42,A54,A67,A77–A78 | PG15/16; alteração fora da página, recursos externos e nenhum falso completo |
| Valores/datas/histórico/escala | Todas; validação fechada/read model | A23,A24,A32,A37,A40,A43,A50–A52,A55,A66,A77 | PG08/11/16; abaixo/no/acima, Unicode, BigInt, cortes, planos HTTP e 8s |
| DF-01 direção fixa/natureza versionada | F02/F03/F05/F06; C01/C02/C03/C14 | A80–A87 | PG07/09/12; primeiro direction, faixas livres/protegidas, K/segmento e antes/depois, replay/concorrência, zero efeito financeiro |

A matriz cobre A01–A87 e PG01–PG16; cada teste futuro precisa registrar SHA,
ambiente, comandos/tempos/falhas e COMMIT real. Nenhum foi executado.

| Fatia planejada | Módulos futuros / dependências | Contrato de saída / conclusão e risco |
| --- | --- | --- |
| S4A-T1 domínio | packages/domain/src/recurrences.ts e testes novos; contrato funcional | Calendário/K/VDE/transições e DF-01 puros; comparar A01–A12/A23/A50–A87; sem SQL/ledger. Datas extremas, ordinal sem deriva e natureza só classificatória |
| S4A-T2 físico/segurança | Nova migration aditiva gerada futuramente; F01–F13/helpers/ACLs; depende T1/modelo aprovado | Instalação vazia, catálogo de constraints/grants, row/final guards e PG06/12/13; nenhuma migration antiga editada |
| S4A-T3 comandos | Novas funções S4/contratos web ainda não criados; depende T2 | Contratos da operação, recibo/manifesto, CAS e rollback; PG01/02/08/09/10. Prova de custo da guarda |
| S4A-T4 leituras | Adaptador privado S4 tipado de fatos e calendário/histórico; depende T2/T3 | Sem mutação, U/cursor/cortes/vencidos e cargas PG07/11/15/16; não copiar motor de correções |
| S4A-T5 integração financeira | Somente novas funções S4 sobre fatos existentes; depende T3/T4 | Correção/refund/undo reais, ambas ordens, PG01–PG05/14; parar se exigir mudança antiga não analisada |
| S4A-T6 interface | apps/web/src/features/recurrences e contratos; depende T3–T5 | Revisão/replay/erro acessível, sem browser storage financeiro; componentes e Auth Chromium/WebKit |
| S4A-T7 regressão/homologação | Harness SQL/API/E2E/documentação; depende demais |87 cenários,16 grupos, regressão S0–S3 e carga sem elevar timeout; homologação humana separada |

Nenhuma fatia iniciada nem data de conclusão estimada. Branch de implementação
e autorização de executar banco/testes devem ser decididas expressamente depois.

## 10. Tentativa de refutação e parecer desta rodada

| ID / cenário adversarial | Evidência / insuficiência | Ajuste proposto / prova futura |
| --- | --- | --- |
| RF01 alegação de FK(space,line_id) impossível olhando só S0 | Hipótese DESCARTADA: S1-C acrescenta journal_lines_space_id_unique. Ler somente foundation produziria inventário incorreto | F08 usa FK composta já suportada e não duplica entrada/conta; tentar linha de outro espaço/conta em PG06/08 |
| RF02 índice parcial como FK diferível | PG17 só aceita alvo elegível completo, partial unique não é adiável | Usar PK completas nos ponteiros; parciais só canonicalização imediata; PG08/12 |
| RF03 guarda só no manifesto aceita DML sem manifesto | Trigger de F13 nunca dispara se só inserir F09 | BEFORE ROW exige plano privado atual; guarda final compara conjunto; PG06/12/13 |
| RF04 guarda por linha repete validação global | Constraint trigger só ROW, deferred não vira STATEMENT | Uma guarda final em F13; guardas por linha lookup restrito de imagem. Medir TOAST/JSON e custo, PG16 |
| RF05 ponteiro único mas segunda alocação órfã | FK atual não prova ausência de outra alocação sem release | Igualdade do conjunto F09 menosF10 com ponteiro e plano no COMMIT; PG08/12 |
| RF06 status pago/encerrado persistido fica obsoleto | S1/S2/S3 não escrevem S4 após correção | Somente intenção/prova persistidas; validade/E derivados e releitura nos comandos; PG01/04/05/11 |
| RF07 versão mais recente sobrescreve futuro/protegida | Revisão global não define faixa da condição | F05 faixas completas + F06 versão fixada; PG07 |
| RF08 página1 fiscalizada, correção fora dela entra antes do cursor | Revisão S4 não detecta S1/S2 | Fingerprint de U antes do corte e reinício explícito; PG15; custo por U conhecido, não comprovado |
| RF09 novo lock financeiro descoberto após mutexS4 | C0 pode mudar enquanto espera | C1 diferente recusa, não amplia conjunto; PG01. Não afirmar ausência de deadlocks sem execução |
| RF10 refund100 mas obrigação ainda exigível/alocação ambígua | Soma zero não prova aplicabilidade LF-02 | Prova tipada e revisão explícita; se insuficiente mantém revisão, sem inventar nova função; PG05/11 |
| RF11 owner técnico/EXECUTE incorretos | SECURITY DEFINER sozinho não garante RLS/bypass seguro | Exigir owner/ACL/search_path concretos na instalação; PG06/13 antes de expor API |
| RF12 espera atravessa meia-noite, statement_timestamp antigo | Nova instrução PL/pgSQL não inicia outra requisição HTTP | Comparar também dia financeiro de clock_timestamp após espera ao dia da revisão; se mudou, conflito. Datas dos fatos intocadas; PG14 |
| RF13 cancelamento elimina vencidos/protegidas ao filtrar série active ou encurtar domínio de K | A08/A31 e contrato §3.3 distinguem corte dos livres e proteção histórica | F04 conserva domínio original, F06 sobrepõe protegidas e calendário não filtra cancelled antes de buscar passado; PG07/15 |
| RF14 advisory de classificação tomado na linha de ativo | S1-C classify_personal_movement236–238 usa a linha de income/expense, distinta da capacidade bancária | Resolver as duas finalidades separadamente; snapshot de categoria e advisory do escritor real, PG01/14 e A24 |

RF12 esclarece protocolo temporal: statement_timestamp identifica a chamada,
mas não renova relógio durante espera. O comando compara dia autorizado antes
e depois dos locks e novamente na guarda final; se atravessar dia, recusa pedido
novo e pede revisão. Replay não reexecuta a transição. Não usar now() fixo na
transação para afirmar que o dia não mudou; não alterar helper S0–S3.

**A — Completude documental após DF-01:** contrato funcional consolidado e
especificação física/operacional pronta para apreciação técnica final. Verificação
direcionada não identificou nova contradição bloqueante nem decisão funcional
necessária ao escopo inicial ainda pendente. DF-01 foi integrada em F02/F03/F05/
F06, Terms e C01/C02/C03/C14; nenhuma mudança de escritor S0–S3 foi proposta.

**B — Próximo gate: aprovação técnica e autorização expressa por etapas.**
Recomendável submeter a documentação consolidada ao proprietário, sem interpretar
o aceite funcional como aprovação de schema, RPC ou execução. AT-01/AT-06,
concorrência, RLS, guardas/COMMIT, replay e desempenho continuam dependentes
de PG01–PG16 e regressões futuras. Sem prova empírica, promessa de ausência de
deadlocks ou cumprimento de8s. P4-01/08/09 e B–F mantêm checkpoints fora do recorte;
retirada manual de encerramento LF-02 válido segue evolução fora do catálogo
inicial, não bloqueio funcional novo de S4-A. Nenhuma fatia foi iniciada.

Para encerrar a branch documental: revisar o diff e aceitar/ajustar os documentos;
push/PR/merge só com autorização própria. Para S4A-T1: obter autorização expressa
da fatia, definir branch/base apropriadas, então implementar apenas domínio puro
e seus testes de calendário/K/VDE/DF-01. SQL, migrations, banco e frontend ficam
nas fatias posteriores e no alcance da autorização que vier a ser concedida.

## 11. Histórico — verificações da entrega `8e99ea8`

Quatro arquivos Markdown no diff, UTF-8 válido e89 links locais com destino
existente. Os79 critérios permanecem literalmente iguais à base `b197b774`,
todos NE; a matriz desta proposta referencia todos eles e os16 grupos PG
continuam planejados. Conferidos13 entidades F,14 comandos C, seis consultas Q
e as19 decisões registradas. git diff --check sem erro; código, migrations,
AGENTS, fontes canônicas e contratos financeiros anteriores não alterados.
Validador temporário ignorado em .supabase, fora do commit. Não foram executados
testes de produto, consultas de banco, benchmarks ou verificações de catálogo
em instalação real. Existência de link/ID não comprova mecanismo PostgreSQL.

## 12. Histórico — verificação pontual após revisão independente, base `8e99ea8`

Somente os três documentos de especificação indicados foram alterados. UTF-8,
60 referências locais existentes e git diff --check conferidos. Os79 critérios
de aceite continuam idênticos à base e NE; linhas IN01–IN12, L00–L09, OP01–OP10
e PG01–PG16 preservadas literalmente. Permanecem13 tabelas,14 comandos/seis
consultas propostos; matriz RE01–RE08 acrescenta detalhamento de recuperação,
não resultados de teste. Contrato funcional, registro de aprovações e S0–S3
intactos; DF-01 não registrada como aprovada. Validador temporário ignorado,
fora do commit. Nenhum teste de produto, benchmark ou banco foi executado.

## 13. Consolidação documental DF-01 — verificação da base `0de4770`

DF-01 aprovada e integrada ao contrato funcional, registro, desenho/modelo,
operações e aceite; estado/índice/AGENTS refletem o fechamento para apreciação
técnica final. Nove arquivos Markdown, UTF-8 válido,169 referências locais com
destino existente e git diff --check sem erro. A01–A79 idênticos à base; A80–A87
novos, todos NE.20 decisões rastreadas,13 tabelas/14 comandos/seis consultas
propostos e87 critérios mapeados. Protocolos IN/L/OP/PG e seu arquivo completo
preservados;16 grupos PostgreSQL futuros, sem teste executado.

Código, migrations, contratos S0–S3 e fontes canônicas não modificados. Validador
documental temporário ignorado, fora do commit. A comprovação empírica, o aceite
técnico, a autorização da fatia S4A-T1 e qualquer publicação continuam separados.
