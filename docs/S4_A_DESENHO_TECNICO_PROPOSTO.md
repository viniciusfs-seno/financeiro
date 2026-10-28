# S4-A — Desenho técnico proposto

**PROPOSTA TÉCNICA — AGUARDANDO REVISÃO E AUTORIZAÇÃO EXPRESSA DE IMPLEMENTAÇÃO.**

27/10/2026. Inspeção estática da branch `docs/s3-encerramento-s4-preliminar`,
base `2f7ca64`; S3 incorporada pelo merge `5631ee3`. Não há implementação,
DDL, migration, RPC nova, benchmark ou aprovação de testes nesta entrega.
Nomes de entidades e operações abaixo são conceituais, não assinaturas SQL.

**Histórico da revisão adversarial, base `e04e170`:** PF-P01 foi aprovada
funcionalmente. A [auditoria independente](S4_A_AUDITORIA_TECNICA.md) encontrou
lacunas de especificação e riscos ainda abertos. O parecer atual é **não apto,
com bloqueios identificados**, para aprovação técnica irrestrita. Mudanças abaixo
são propostas revisadas, não decisões técnicas aprovadas. O texto original fica
preservado no Git `e04e170`; seção15 e auditoria registram razões e alternativas.
**Estado vigente após `0c90e3c`: LF-01/LF-02 aprovadas funcionalmente; GATE A —
apto para submeter o desenho técnico à aprovação.** Os
[protocolos de integridade](S4_A_PROTOCOLOS_INTEGRIDADE.md) e a seção16 sucedem
as pendências anteriores. Nada foi implementado/testado ou aprovado tecnicamente.

Fontes: [contrato funcional](S4_A_CONTRATO_RECORRENCIAS.md),
[registro de decisões](S4_REGISTRO_DECISOES.md),
[87 cenários de aceite](S4_A_CRITERIOS_ACEITE.md),
[PRD](specs/01_PRD_v1.0.md), [arquitetura](specs/02_ARQUITETURA_E_REGRAS_v1.0.md)
e [roadmap](specs/03_ROADMAP_E_CRITERIOS_v1.0.md).
O plano e a análise históricos permanecem preservados. A-DC01–10, AJ-01–04 e
PF-A01/PF-A02/PF-P01/LF-01/LF-02/DF-01 estão aprovadas funcionalmente; nenhuma opção técnica recebe
aprovação por extensão. P4-01/08/09 e contratos B–F não estão integralmente aprovados.

**Encerramento do planejamento após DF-01 — 28/10/2026, base `0de4770`:**
direction é identidade semântica imutável da série; nature recurring_bill/
subscription é classificação versionada prospectivamente por C02 em livres,
mantendo protegidas, segmento e K. C14 não altera nenhum dos dois campos.
Contrato funcional consolidado (20 decisões); modelo físico e operações prontos
para apreciação técnica final. Implementação e testes ainda exigem autorização
expressa separada. DF-01 não adotou a recomendação histórica de congelar nature.

## 1. Síntese e alternativas arquiteturais

Recomenda-se um módulo aditivo de planejamento, com domínio puro TypeScript,
leituras autorizadas PostgreSQL e comandos transacionais estreitos. Não criar
um serviço de agendamento, um segundo ledger ou um importador S4. A interface
associa fatos existentes; criar lançamento mais vínculo atomicamente fica futuro.

| Tema | Alternativas | Recomendação e custo |
| --- | --- | --- |
| Geração | Antecipar todas as ocorrências; calcular tudo; híbrida | Híbrida: calcular slots livres, persistir identidade/exceções/decisões quando houver comando. Evita escrita em leitura sem perder histórico; exige união cuidadosa de exceções |
| Histórico | Atualizar estado em lugar; trilha integral de eventos; eventos com projeções de controle | Eventos imutáveis e projeções transacionais reconstruíveis para revisão/ocupação; não reconstruir toda a série a cada vínculo |
| Atendimento | Bit pago; cache atualizado por triggers antigos; leitura derivada | Derivar de fatos efetivos e alocações não liberadas, sem mudar tabelas/fluxos S0–S3. Custo limitado ao conjunto autorizado selecionado |
| Operações | CRUD direto; orquestração pelo browser; comandos no banco | Comandos atômicos com RLS e autorização explícita, recibo/replay; consultas sem mutação |
| Capacidade | Soma local por ocorrência; distribuição N↔N; exclusividade global por origem | Uma origem ocupada por no máximo uma ocorrência; alocações parciais nessa ocorrência, restante não compartilhável. N↔N excluído |

Não se propõe generalizar event sourcing para o aplicativo inteiro. Só os novos
metadados precisam de versões/eventos; diário e agenda existentes continuam autoridades.

## 2. Inventário verificável da base

Classes: **R** reutilizável sem alteração; **A** extensão aditiva necessária;
**N** recurso novo; **F** dependência futura não implementada. Uma referência a
arquivo prova existência de código, não aprovação dinâmica nesta rodada.

| Base / caminho | Estrutura ou comportamento observado | Classe e uso proposto |
| --- | --- | --- |
| [Domínio](../packages/domain/src/index.ts) | Money bigint, parseBRL, parseCivilDate, dateInMonth, addMonthsClamped, cardCycleForDate, planCardInstallments | R para primitivas; N para série/slot/V-D-E. Não aplicar clamp repetido sobre fevereiro como nova âncora |
| [S0 foundation](../supabase/migrations/20261014190000_s0_foundation.sql), [integridade](../supabase/migrations/20261014200000_s0_integrity.sql), [decisões](DECISOES_S0.md) | Espaço/proprietário, contas, entradas/linhas balanceadas e imutáveis, saldos por corte | R; S4 só referencia fatos. View integral não equivale a saldo de hoje |
| [Onboarding](../supabase/migrations/20261015010000_s1b_personal_onboarding.sql) e [operações](../supabase/migrations/20261015031000_s1c_personal_operations.sql) | Contexto pessoal pronto/autorizado, post_personal_movement, arquivamento/atividade | R para contexto e jornadas existentes; S4 não chama postagem para associar |
| [Modelo S1-C](../supabase/migrations/20261015030000_s1c_operation_model.sql) | categories, line_category_events, personal_operation_receipts; leitura owner e escrita por funções | R como padrão; N para recibos/revisões S4. Categoria não cria capacidade |
| [Correções S1-D](../supabase/migrations/20261015050000_s1d_corrections.sql), [integridade do substituto](../supabase/migrations/20261015053000_s1d_replacement_integrity.sql) | personal_corrections, original único, inversão original e substituto atômico; locks por pedido/recursos/original | R; A somente leitura tipada de evidência nova, sem editar esses contratos ou funções |
| [Modelo S2](../supabase/migrations/20261016010000_s2_card_model.sql), [operações](../supabase/migrations/20261016011000_s2_card_operations.sql), [integridade](../supabase/migrations/20261016012000_s2_card_integrity.sql), [leituras](../supabase/migrations/20261016013000_s2_card_reads.sql) | credit_cards, card_operations/settings/cycle_versions/invoices/transactions/items/classifications/credit_audits; mutate_personal_card e card_agenda | R para autoridade de compra, estorno, correção, fatura e crédito. A para leitura restrita dos fatos selecionados; sem rateio por assinatura |
| [Importações S3](../supabase/migrations/20261024061811_s3_imports.sql) | import_batches/rows/claims/claim_reconciliations/undos; lineage, efetividade, confirmação, recibo e undo | R; identidade S4 é o fato, não FITID/claim. A para adaptador de leitura, sem alterar unicidade/guards S3 |
| [Cache de datas](../supabase/migrations/20261026010000_s3_date_validation_cache.sql), [Panorama](../supabase/migrations/20261026224642_s3_period_summary_correction_lookup.sql), [lookup bounds](../supabase/migrations/20261027130000_s3_import_lookup_bounds.sql) | Restrições temporais e consultas limitadas por IDs antes de trabalho caro | R, preservar corpos e regressões; não transplantar otimização textual nem cache sem medição |
| [Diálogos](../apps/web/src/features/ledger/OperationDialog.tsx), [correção](../apps/web/src/features/ledger/CorrectMovement.tsx), [cartões](../apps/web/src/features/cards/Cards.tsx), [importação](../apps/web/src/features/imports/Imports.tsx) | Revisão explícita, contratos de resposta, erro/conflito, replay e recibos; importação no worker | R como padrões; N para telas/contratos S4, sem reutilizar parser como gerador de recorrências |
| [Worker](../apps/web/src/features/imports/parser.worker.ts), [contratos](../apps/web/src/features/imports/contracts.ts) | Parsing local e fronteira validada, sem nova capacidade por observação | R para regressão de privacidade; nenhum dado de arquivo necessário ao vínculo S4 |
| [Testes financeiros](../supabase/tests/corrections.test.mjs), [S2](../supabase/tests/cards.test.mjs), [cadeia S3](../supabase/tests/imports-chain.test.mjs) | Correções, dependências, replay, RLS e COMMIT reais | R como regressão; N para combinações S4 |
| [HTTP500](../supabase/tests/imports-http-limit.test.mjs), [histórico](../supabase/tests/imports-history-http.test.mjs), [Panorama diferencial](../supabase/tests/period-summary-equivalence.test.mjs) | Limites HTTP e crescimento histórico, equivalência financeira | R obrigatória, não substitui carga S4 |
| Projeção consolidada B, orçamento C, metas D e hábitos E | Não implementados pela S4-A nem autoridades atuais do ledger | F; consumirão contrato próprio, não pré-requisitos inventados para todo vínculo A |

### 2.1 Limites de reutilização importantes

`private.import_entry_effective` admite opening/income/expense/transfer/card_payment,
mas não compra S2. Sua elegibilidade bancária S3 não é a elegibilidade S4:
abertura, transferência e pagamento de fatura não atendem assinatura em S4-A.
Recomenda-se um **adaptador privado novo, tipado por origem**, que restringe banco
a receita/despesa e consulta compras S2 pela relação de reversão existente.
Não copiar um motor de compensações; não alterar o helper S3 para aceitar compras.

Linhas de identidade e reconciliações S3 permanecem intactas. Alias de recibo,
observação CSV e OFX do mesmo evento resolvem para uma origem de capacidade única.
Descendentes podem ser apresentados pela cadeia existente, mas não escolhidos
automaticamente. Uma simples FK à entrada não prova natureza ou efetividade.

## 3. Modelo lógico recomendado

Tipos conceituais comuns: IDs opacos UUID; espaço obrigatório; revisão/ordinal
inteiros exatos transportados como texto; data civil; autoria UUID do JWT; instante
UTC do servidor. Moeda BRL; montantes em centavos inteiros, não float. Valores agregados
exatos não limitados ao inteiro seguro JavaScript. Nomes abaixo não são DDL.

| Entidade proposta | Finalidade e campos essenciais | Relações / imutabilidade | Constraints e índices propostos |
| --- | --- | --- | --- |
| Série | id, espaço, autor/instante de criação | Raiz estável, direção semântica fixa pela primeira versão, 1:N versões e segmentos; não excluir histórico | Chave composta espaço/id; leitura owner; índice por espaço/id; outra direction exige série nova, sem migração automática |
| Versão de série | id, série, revisão, vigência por slot/corte, nome, direção, natureza, meio esperado, referência própria opcional, categoria sugestiva, política V, V nullable | Append-only; direção deve coincidir com a primeira versão; natureza pode mudar por C02 prospectivamente em livres, sem novo segmento; V/nature não determinam D | Revisão única por série; origem/categoria no mesmo espaço; índice série/vigência/revisão; natureza das protegidas preservada pela versão aplicada |
| Segmento e eventos de vigência | id, série, frequência, âncora civil, dia/mês preferidos, início/fim nominal; eventos de corte/pausa/retomada/cancelamento | Regra original imutável; encerramento por evento, não reescrita do passado; ordinais estáveis | Sem sobreposição de caudas ativas; corte não atravessa protegidas; índice espaço/série/início/fim |
| Identidade materializada de ocorrência | espaço, série, segmento, ordinal; id opaco opcional, nominal verificável; versão/condições aplicadas ao proteger o slot | Uma por chave lógica, criada por comando; condições protegidas só mudam por revisão explícita, nunca pelo preço novo global | Unicidade das quatro partes; FKs compostas; ordinal válido; versão pertence à série/espaço e recibo comprova condições preservadas (AT-02) |
| Evento de ocorrência | id, ocorrência, revisão, espécie, dados tipados de exceção/V/D/dispensa/reabertura/encerramento por estorno/pausa, motivo, autoria/instante, operação | Append-only; abatimento, dispensa, reabertura e encerramento LF-02 são distintos; histórico antes/depois | Revisão única; Dpositivo ou desconhecido qualificado, V>=0 ou null; sem D0 para dispensar; encerramento tem prova própria; índice ocorrência/revisão |
| Origem financeira canônica | espaço, tipo banco/compra, entrada/partida elegível ou transação S2, referências de auditoria | Identificação imutável; não contém saldo editável nem cópia de FITID; pode ser representada junto ao primeiro vínculo | Única por origem econômica; FK composta ao fato; exatamente um ramo do tipo, sem referência cruzada |
| Alocação | id, ocorrência, origem, magnitude positiva, operação, autoria/instante | Várias origens por ocorrência; cada origem corrente pertence a no máximo uma ocorrência; registros antigos imutáveis | Sem duplicação ativa origem/ocorrência; soma válida <= capacidade efetiva; índice espaço/origem e ocorrência/id |
| Evento de desassociação/reassociação | id, alocação anterior, motivo, operação; nova alocação opcional na mesma operação | Liberação auditável, não DELETE; reassociação explícita a descendente; não retocar a alocação antiga | Uma liberação por alocação; mesma ocorrência/espaço; referência à cadeia para substituição; índice alocação/id |
| Recibo de comando | espaço, UUID, versão/tipo, payload canônico completo, resultado/IDs/revisões, autor/instante | Imutável; resposta perdida recuperada pelo mesmo pedido; estado atual lido separadamente | Único espaço/UUID; comparação integral de payload; índice de replay autorizado |
| Manifesto interno de operação | IDs planejados, espaço/autor/UUID, espécie/payload, revisões e conjunto de dependências/provas, identidade de transação gerada pelo banco | Privado imutável e inacessível ao cliente; comando escreve após locks; recibo final separado | Plano/conjunto exatos no COMMIT, uma operação distinta por transação; não GUC ou prefixo como autorização; índices operação/UUID/transação |
| Projeções de controle | revisão corrente série/ocorrência/espaço, posição ajustada, intenção; origem titular, geração/revisão de ocupação e referências às alocações correntes | Reconstruíveis da trilha, atualizadas atomicamente só pelos comandos, sem DML cliente; quantia atribuída é controle de metadados, não saldo financeiro | Uma ocupação por origem canônica global; soma corrente e liberações conferidas contra eventos no COMMIT; CAS; índices espaço/data ajustada/chave e espaço/origem (AT-04) |

Cada entidade tem espaço e referências compostas, inclusive eventos, recibos e
projeções. Constraints locais validam tipos/nulidade/magnitudes. Regras entre linhas
exigem comando serializado e guardas diferidas novas; unicidade não equivale a
conferência da soma. Indicar por escrito o que cada guarda comprova na revisão física.

### 3.1 Persistido versus derivado e retenção

Persistir decisões, versões, exceções, confirmações D, dispensas, alocações,
liberações e recibos. Derivar vencimento, E válido, restante/excesso, original
neutralizado, revisão necessária e configuração pendente de recurso arquivado.
Não armazenar um booleano pago ou saldo como autoridade. Projeções de controle
podem guardar posição de calendário/revisão, mas não congelar efetividade financeira.

Trilha de negócio e recibos são preservados sem exclusão por cancelamento ou undo.
Retenção/eliminação de dados de produção exige o futuro contrato de privacidade,
não uma cascata nova sobre o ledger. O piloto permanece local e fictício.
Guardar só IDs/valores/decisões necessários, sem extrato ou identificadores bancários.

## 4. Geração híbrida e identidade

1. Autorizar o espaço e validar intervalo antes de expandir séries.
2. Selecionar segmentos relevantes e calcular o intervalo de ordinais por
   aritmética civil; não iterar do início de 1900 até a janela solicitada.
3. Gerar slots livres pela âncora original; mensal31 retorna a31 após fevereiro.
   Somente preço muda versão, não chave; cadência/âncora permanente cria segmento.
4. Aplicar vigências e pausas, suprimir cauda encerrada e sobrepor decisões
   individuais pela mesma chave lógica. Não excluir slots protegidos em massa.
5. Buscar também exceções materializadas por data ajustada na janela, ainda que
   sua nominal esteja fora; retirar a representação nominal substituída e unir
   por chave, não por valor/nome. Fevereiro adiado não absorve março.
6. Retornar contexto, cobertura e cursor. Nada é materializado na consulta.

Materialização ocorre na primeira decisão individual, D, dispensa ou vínculo.
Revalidar revisão/segmento/ordinal sob locks e unicidade; duas sessões convergem
para uma identidade ou recebem conflito, nunca duas cobranças. Segmentação tem
prévia de protegidas; corte incompatível recusa. Ordinal não é renumerado por pausa.
Dispensa persistida tem precedência sobre regeneração e versão de preço da série.

AT-02: proteger um slot fixa suas condições/version_id aplicáveis, não só sua
chave, D ou pagamento. Versão110 a partir de dezembro não pode alterar janeiro
protegido100 por mera regra de vigência. A expansão sobrepõe condições protegidas
antes da projeção final; somente revisão individual explícita pode alterá-las.
Isso não congela a efetividade de fatos financeiros, que continua derivada.

Frequências iniciais são semanal, mensal e anual conforme contrato, sem RRULE
genérica. O contexto de consulta/revisão identifica o fuso autorizado, o dia
financeiro do servidor e as revisões usadas; virada do dia ou mudança de fuso
exige nova validação para comando novo, sem alterar datas civis dos fatos.

### 4.1 Horizonte e continuidade

Padrão90 dias, máximo12 meses por consulta, com intervalo coberto explícito e
recusa acima do limite; não truncar. Propõe-se intervalo início inclusivo/fim
exclusivo e máximo por meses civis, sujeito à revisão do protocolo exato de borda.
Não confundir esses limites operacionais aprovados com o horizonte da projeção B.

Cursor recomendado: ordenação por data ajustada + série/segmento/ordinal, contexto
de filtros/intervalo/fuso e revisão S4 do espaço. Mudança que altere o conjunto
invalida o cursor e pede reinício, em vez de atravessar versões silenciosamente.
Não usar offset como identidade nem gerar um snapshot persistido numa leitura.
Pendências externas têm indicador de existência e consulta explícita por janelas
anteriores limitadas; não são migradas para o próximo mês nem apagadas.

Para evitar promessa inviável de snapshot congelado entre requisições HTTP:
paginação operacional ordena por datas/chaves S4, não filtra pelo estado financeiro
mutável de E. O atendimento de cada página é atual naquele snapshot e expõe seu
contexto; corrigir um fato não muda a identidade do calendário. Visão filtrada de
pendências requer revalidação das origens relevantes e revisão do cursor, sem
usar apenas revisão S4 como prova de imutabilidade de S1/S2. Contrato desse cursor
é ponto técnico de revisão. Totais integrais nunca resultam da soma das páginas.

AT-03: revisão S4 não muda quando S1/S2/S3 corrigem fatos. O protocolo §10.2
especifica universo U antes de filtrar/paginar, vetor canônico completo de
dependências/corte e comparação a cada página antes do cursor. Mudança recusa
cursor e reinicia; não basta fingerprint da página lida. O custo de recalcular
dependências de U é explícito e será medido, não oculto nem prova de performance.
AT-07 usa faixas de ordinais livres e materializados indexados para vencidos
externos (§10.3), sem escrever snapshot, enumerar décadas ou afirmar falso completo.

## 5. V, D, E, dispensa e configuração

| Situação | Representação recomendada e resultado |
| --- | --- |
| V=null | Qualidade desconhecida, não zero; resíduo desconhecido quando não há D |
| V=0 | Estimativa explicitamente zero, não ausência confirmada de cobrança |
| D confirmado | Quantia positiva com evento/autor/revisão; fixo também exige confirmação, possível no vínculo |
| E | Soma exata de alocações não liberadas, factualmente elegíveis/efetivas e com data até o corte; banco e cartão separados |
| Parcial/integral/excesso | Restante confirmado max(D−E,0); excesso max(E−D,0), com revisão/reconhecimento; sem D não atestar integral |
| Dispensa | Evento próprio para ausência de pagamento exigível, não pago/D0; histórico persistido, sem ledger, não regenerar cobrança |
| Evidência inválida | Preservar alocação histórica, excluir de E atual e explicar origem corrigida/neutralizada; sem seguir substituto |
| Configuração pendente | Derivada do recurso esperado arquivado; preservar V/D e pendência, exigir revisão de outra origem, sem cancelamento |

**PF-P01 aprovada em28/10:** dispensa integral com atendimento atual válido zero
e isenção real; após E positivo, abatimento revisa D explicitamente. D100/E40 e
concessão dos60 restantes resultam em D40/E40, com trilha e sem novo fato. Reduzir
D abaixo de E mantém excesso/revisão, sem crédito ou devolução automáticos.
Reabertura é evento explícito com mesma identidade, histórico e nova confirmação
de devido quando aplicável; nunca efeito da leitura/calendário.

Propor estado de devido discriminado: desconhecido, confirmado positivo ou
dispensado. D numérico antigo continua no histórico, não é convertido em0 nem
restaurado silenciosamente ao reabrir. **LF-01 aprovada:** reabertura com D atual
desconhecido é permitida, exige confirmação posterior para determinar integral;
antigo D e dispensa permanecem históricos. Evidências inválidas/liberadas e série
cancelada não podem ser reativadas por consequência implícita.

### 5.1 Capacidade e N→1

Resolver origem no servidor pelo fato econômico: banco usa a partida de ativo
da receita/despesa; cartão usa a compra S2, não cada parcela nem ambos os lados
contábeis. Fato meramente observado em S3 é a mesma origem, mesmo após novo FITID.
Não aceitar IDs de abertura, transferência, compensação ou pagamento de fatura
como evidência de consumo de assinatura. Rejeitar alias de origem não homologado.

Ocupação serializada por origem guarda uma ocorrência titular. Alocações da mesma
origem não são somadas duas vezes nem distribuídas a outra ocorrência; aumento
de atribuição exige operação explícita/revisão com histórico, não novo pagamento.
Capacidade não atribuída fica visível, mas indisponível a outra ocorrência até
desassociação explícita da ocupação. O desenho físico deve comprovar como todas
as parcelas ativas são liberadas atomicamente, sem sobra de titularidade contraditória.

Com origem100 e pedido110: recusar alocação válida acima da capacidade, mostrar
revisão, não incluir110 em E. Com origem110/D100: E110 pode existir com excesso10
reconhecido, sem crédito contábil. Pix200 para dois meses100 continua sem rateio
N↔N. Nenhuma divisão artificial do diário ou criação de cobrança extra.

Ocupação histórica não afirma capacidade válida eterna. Correção do fato pode
zerar E sem modificar a ocupação pela RPC antiga; a origem antiga não se torna
nova capacidade. Liberação/reassociação explícita preserva a trilha anterior.

AT-04: recomenda-se uma atribuição corrente por origem, com pointer/revisão e
titular único. Aumento/redução substitui essa atribuição por evento de liberação
e nova alocação na mesma ocorrência, atomicamente; não é outro pagamento. Soma
de E usa atribuições correntes de origens distintas, não trilha já liberada.
Guardas confrontam manifesto/trilha/controle/capacidade. Desassociar origem
inválida continua possível; não exigir efetividade eterna do fato referenciado.

### 5.2 Cartão, recursos arquivados e fatura

Não misturar evidências banco/cartão na mesma ocorrência. Compra prova consumo
e obrigação S2; a fatura prova restante agregado, não atendimento individual por
pagamento. Fatura300 com assinatura40 e pagamento100 não liquida automaticamente
13,33 ou40 da assinatura. Não ratear nem criar uma segunda despesa.

Cartão/conta arquivados continuam referências válidas de fatos históricos efetivos.
Expectativa futura fica configuração pendente, sem escolher B no lugar de A.
Nova revisão de origem precisa ser explícita; S4 não chama postagem financeira.
Corrigir um registro histórico continua sujeito às regras existentes, sem bloqueio S4.

## 6. Correções, estornos, undo e histórico

| Evento existente | Leitura S4 e comando permitido | Proteção |
| --- | --- | --- |
| S1-D original corrigido | E antigo inválido; listar descendente efetivo compatível; reassociar explicitamente | Não seguir cadeia automaticamente, nem alterar original/reversal |
| Compra S2 corrigida | Mesmo princípio via transação/reversão S2; agenda do substituto é autoridade | Não reutilizar helper bancário como prova de compra efetiva |
| Pagamento de fatura corrigido | Atualizar situação agregada; não retirar consumo da compra só por isso | Não alocar pagamento novamente à assinatura |
| Estorno S2 real | Conservar bruto e líquido S2, sinalizar devolução/revisão | Não liberar capacidade nem presumir rateio de refund parcial |
| Devolução ambígua | Estado pode permanecer em revisão, sem conclusão fabricada | AJ-03; sem nova receita, dívida ou quitação |
| Undo S3 de criação | Fato compensado invalida E; vínculo e recibo S4 continuam auditáveis | Nenhuma dependência nova que bloqueie undo permitido |
| Undo S3 de observação manual | Manual ainda efetivo conserva E | Claim/observação não é capacidade nem vida do fato |

Adaptador de leitura retorna motivo da invalidação e IDs autorizados da cadeia;
reassociação materializa liberação anterior + nova alocação + recibo atomicamente.
Não atribuir um substituto arbitrário de mesmo valor. Duas correções sucessivas
exigem escolha atual, conjunto de IDs restrito, término defensivo e teste de cadeia.

Para corte C, aplicar recomposição financeira S1-D/S2, não inventar regra temporal
paralela. E exclui pagamentos posteriores a C. D é atualmente aplicável (AJ-02):
D novembro100 revisto em dezembro120, E novembro100 => restante20 no corte de
novembro, com aviso da revisão posterior. Dispensa posterior é identificada como
revisão do estado, não pagamento antecipado; trilha conserva instantes reais.
Recibos antigos preservam resultado original, enquanto leitura atual pode ser diferente.
Não há motor bitemporal completo nem promessa de saber exatamente o que era conhecido em T.

AT-08: adaptador de compra precisa retornar, além da efetividade, origem da
transação selecionada, raiz de devoluções, magnitude bruta, datas, revisão S2,
refund líquido até C e motivo de revisão. purchase_root_id não é a chave de
capacidade de todos os substitutos. Não usar refund futuro no corte passado,
nem aplicar uma decisão de revisão atual como prova de que já era conhecida.
**LF-02 aprovada:** conclusão distinta “Encerrada por estorno integral”, sem
dispensa por equivalência. OP10 no protocolo exige compra/refunds reais efetivos,
integralidade por origem/raiz e aplicabilidade à obrigação específica na revisão;
zero agregado não prova nada. Preservar bruto/líquido/ocupação, não criar crédito,
pagamento, segunda ocorrência ou cancelar série. Refund corrigido/neutralizado
invalida conclusão derivada, sem apagar decisão histórica nem bloquear S2.

## 7. Operações propostas — comandos e consultas

Contrato comum **C** dos comandos: contexto pessoal pronto/autorizado no servidor;
UUID + payload canônico versionado completo, revisões esperadas, motivo quando
cabível. Autorizar antes de locks/replay; mesmo pedido retorna recibo original,
divergência retorna conflito; validação mutável só para pedido novo. Sem alteração
do ledger. Materialização/eventos/projeções/recibo na mesma transação, inclusive COMMIT.
Payload malformado não é coercido; dados de outro espaço não são revelados por erro.

| Operação conceitual | Entradas específicas / pré-condições | Persistência e saída | Concorrência/erros além de C |
| --- | --- | --- | --- |
| Criar recorrência | Nome, direção, meio/referência, V/política, cadência/âncora, intervalo; revisão inicial | Série/versão/segmento/recibo, sem expandir todos os slots | UUID único; referência própria, arquivada sinaliza configuração; datas/valor inválidos recusados |
| Revisar série | Revisão esperada, condições, corte nominal; prévia de livres/protegidas | Nova versão, inclusive natureza classificatória por C02; direção fixa; segmento novo só por mudança estrutural do calendário; recibo lista efeitos | Natureza nova só em livres; protegidas preservadas; alteração de direção recusa e exige série nova |
| Pausar/retomar/cancelar | Revisão, intervalo/corte e motivo; sem remoção de história | Eventos de vigência e recibo | Não recuperar pausa; protegido exige revisão específica; cancelamento não quita vencido |
| Reagendar ocorrência | Chave estável, revisões série/slot, data ajustada, motivo | Materialização/exceção/recibo | Pagamento parcial preservado; concorrência invalida revisão; nominal não muda |
| Confirmar/revisar D, inclusive abatimento PF-P01 | Chave, D positivo, revisão, motivo da concessão/revisão | Evento devido/recibo; pode compor comando de vínculo; D100→40/E40 preserva pagamento | Fechar origens já vinculadas (AT-01); excesso não cria crédito; não inferir D=V |
| Registrar dispensa integral | Chave, revisão, motivo, isenção integral e E atual válido zero | Evento dispensa/recibo, sem zero financeiro; preserva histórico | E verificado no servidor, não no corte antigo; pagamento concorrente conflita |
| Reabrir dispensa | Chave, revisão, motivo e modo de devido desconhecido ou novo positivo | Evento reabertura/recibo com mesma identidade; sem restaurar vínculos ou antigo D | LF-01: sem D novo, não integral; nunca efeito de consulta ou versão |
| Encerrar por estorno integral | Chave, revisões, compras/refunds examinados e confirmação de aplicabilidade | Evento/prova LF-02 e recibo, bruto preservado e conclusão atual reavaliada | Sem prova ou com obrigação ainda exigível, revisão; sem dispensa ou crédito S4 |
| Vincular evidências | Chave, lista de origens canônicas/montantes, contexto financeiro revisto, D opcional explicitamente confirmado | Materialização + alocações/ocupação + D opcional + recibo | Capacidade, meio, natureza e efetividade revalidados; alias ou origem ocupada recusa |
| Desassociar | IDs de alocação, revisões e motivo; origem atual revalidada | Liberação/ocupação e recibo, sem apagar fato | Pedido obsoleto não libera vínculo posterior; operação inteira atômica |
| Reassociar substituto | Alocação antiga e descendente explicitamente escolhido, revisões e montante | Liberação + alocação nova + recibo único | Provar cadeia e elegibilidade; nenhuma seleção automática após conflito |

| Consulta conceitual | Entrada / saída | Garantias |
| --- | --- | --- |
| Listar/detalhar séries | Filtros autorizados e cursor; regras/versões/configuração | RLS, sem criação de próximas ocorrências |
| Consultar calendário/vencidos | Intervalo/cursor/contexto; chaves/datas/V/D/estados/cobertura | 90dias/12meses, exceções incluídas, pendências externas acessíveis |
| Revisar comando | Intenção e revisões; candidatos/efeitos/invalidações, token de revisão | Zero mutação, não reserva capacidade nem garante que confirmação posterior passe |
| Consultar atendimento/histórico | Chave e corte; E válido, bruto/líquido, resíduos, trilha/revisões | Mesmo snapshot relevante, sem pagamento futuro indevido e sem bitemporal prometido |
| Recuperar recibo | UUID autorizado; resultado original e contexto de estado atual separado | Lookup não substitui comparação do payload para confirmar sucesso após resposta perdida |

Nomes públicos, assinaturas SQL, schemas JSON e catálogo exato de erros serão
propostos no checkpoint de implementação. Classes de erro: entrada inválida,
recurso indisponível, revisão obsoleta, capacidade ocupada/excedida, meio incompatível,
intervalo/cursor inválido e colisão de idempotência; nunca retornar IDs bancários brutos.
Client mantém o mesmo UUID/payload após resposta perdida e não refaz com UUID novo.

## 8. Segurança, concorrência e COMMIT

### 8.1 Autoridade e acesso

Propor RLS de proprietário por espaço em todas as entidades novas e mínimo
de grants. Cliente não tem DML nas trilhas ou projeções; comandos definer estreitos
justificados por atomicidade, search_path fixo, auth atual e helpers não executáveis
por anon/authenticated. Leituras invoker quando viáveis; eventual leitura definer
autorizada deve justificar bypass e limitar IDs, sem usar service_role no browser.
Índices de FK não substituem validação de natureza, relacionamento e capacidade.
Recibos/replay têm a mesma autorização de uma operação nova.

AT-06: propor especificamente guardas diferidas novas **privadas definer**, com
search_path fixo e EXECUTE revogado. Elas conferem o conjunto completo delimitado
por IDs/espaço persistidos e autoria contra proprietário/recibo, inclusive após
troca de JWT/role antes do COMMIT. Comando autoriza JWT atual; guarda não pode
aprovar integridade por uma soma vazia causada por RLS nem confiar em GUC.
Papéis/ACL exatos e prova em PostgreSQL continuam pendentes, não aprovados.

RLS não restringe automaticamente o proprietário técnico da tabela; funções
definer precisam validar autorização explicitamente. Referência oficial:
[PostgreSQL — Row Security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html).

### 8.2 Ordem de locks proposta, a provar

Inspeção da base: S1-D bloqueia pedido, categoria/contas em ordem e depois
`financeiro:s1d:original:espaço:entrada`. S2 usa pedido → cartão → dependentes;
S3 confirm usa pedido → espaço S3 → cartões ordenados → categorias/regras →
contas → originais → linhas; undo usa pedido → espaço S3 → contas → originais/linhas.
Não se propõe inserir locks S4 em nenhum desses fluxos.

As etapas abaixo resumem L00–L09 dos protocolos, autoridade da proposta corrente.
Um comando S4 por transação RPC, sem composição de mutações antigas; várias
alocações da revisão fazem parte do mesmo comando, não de chamadas encadeadas.

Para comando S4, recomenda-se:

1. Autorizar, validar forma do payload, serializar UUID S4 e recuperar replay.
2. Proteger contexto do espaço com linha SHARE antes dos recursos financeiros;
   fechar conjunto autorizado de dependências (AT-01): origens já vinculadas,
   novas, liberadas/reassociadas no comando e substitutos escolhidos, também em
   comandos que só revisam D, dispensam ou reabrem. Capturar revisões relevantes.
   Adquirir cartões S2 ordenados **antes** de originais bancários S1-D ordenados
   se ambos forem necessários; depois advisory de linhas S1-C pertinentes à
   revisão, antes dos controles S4. Não bloquear categoria/contas depois disso.
3. Adquirir lock de escrita S4 por espaço, depois revisões de série/ocorrência
   e controles de origem em ordem determinística; revalidar tudo após espera.
4. Se o conjunto financeiro necessário mudou, recusar/revisar; não descobrir um
   novo lock antigo e adquiri-lo depois dos locks S4. Releitura de efetividade e
   fingerprint financeiro deve ocorrer em nova instrução após a espera, não numa
   consulta cujo snapshot já foi fixado antes do lock. Escrever só metadados novos.
5. Escrever manifesto privado, eventos/controles e recibo; conferir o conjunto
   completo em guarda privada definer e COMMIT; todos os locks são transacionais.

Serialização S4 por espaço é mais simples que só locks por ocorrência e cobre
materialização/segmentos; pode limitar throughput e deve ser medida. O lock
financeiro de original impede correção concorrente durante a associação; o de
cartão coordena compras, estornos e correções S2. Arquivamento de conta pode
acontecer sem esse lock de original: ele não invalida associação histórica por
PF-A01; configuração é derivada e pode mudar logo depois, sem falsa postagem.
Cartão arquivado é detectado pela revisão S2, não causa cancelamento implícito.

É uma proposta de grafo sem dependência antiga→S4, **não prova executada de
ausência de deadlocks**. FKs adquirem locks implícitos; revisar cada modo antes
do DDL e testar conexões reais nas duas ordens. Se uma integração exigir novo
bloqueio de correção/undo, parar e submeter alternativa ao proprietário.

Leituras e escritas precisam distinguir snapshots: em Read Committed, nova
instrução pode observar commit após espera; não manter decisão pré-lock como
autoridade. Escolha de volatilidade/helper e local da releitura deve ser verificada
no desenho SQL futuro. Referências oficiais:
[isolamento](https://www.postgresql.org/docs/17/transaction-iso.html) e
[locks](https://www.postgresql.org/docs/17/explicit-locking.html).

### 8.3 Matriz concorrente e validação diferida

| Corrida, em ambas as ordens | Resultado exigido / mecanismo proposto |
| --- | --- |
| Dois vínculos mesma origem, mesma ou outra ocorrência | Um vence; outro replay igual ou conflito; ocupação única/soma validada |
| Confirmar D versus nova alocação | Revisão CAS conflita; nenhum E/D incompatível confirmado silenciosamente |
| Dispensar versus confirmar D ou vincular pagamento | CAS e fechamento AT-01; E positivo não vira dispensa integral, D não reabre dispensa implicitamente |
| Reabrir versus cancelar série | Revisar série/slot protegido, manter identidade/histórico; não retomar série ou evidência; D pode ficar desconhecido por LF-01 |
| Encerrar por estorno versus correção do refund | Mesmo cartão e revisão/prova completas; snapshot anterior recusa, correção posterior reavalia a conclusão sem ser bloqueada |
| Reagendar versus parcial | Proteger slot e revisão; não mover pagamento ou mudar identidade |
| Cancelar série versus vínculo | Mesma serialização S4; prévia de protegidas refeita; nenhum cancelamento oculto |
| Arquivar versus associação histórica | Associação efetiva permitida, origem futura pendente; nenhuma postagem comum |
| Corrigir S1/S2 versus associar | Após lock revalidar; se associação vence, correção posterior invalida E; se correção vence, pedido antigo recusa |
| Undo S3 versus associar | Originais compartilhados; neutralização invalida E, observação manual desfeita não; undo conserva suas recusas originais |
| Reclassificar versus vínculo | Categoria não muda dinheiro/capacidade; se exibida na revisão, token detecta alteração relevante, sem reclassificar automaticamente |
| Perder resposta e repetir | Mesmo recibo/IDs após autenticação e payload; nunca nova alocação |
| B/anônimo versus IDs de A | Sem leitura/efeito nem erro que exponha dados de A; tentativa também no COMMIT |

Guardas novas no COMMIT conferem operação completa, autoria/contexto, mesma chave
e espaço, versão/revisão, D/V/dispensa tipados, ocupação/capacidade e ligação com
recibo. Validar tentativas privilegiadas incompletas e mudança de identidade antes
do COMMIT. Não criar trigger em tabela antiga que exija validade eterna da evidência:
correção legítima posterior deve passar e a leitura S4 invalidará o atendimento.
Falha na última alocação/guarda diferida remove todos os novos metadados e recibos,
sem efeito parcial e sem tocar diário. Verificar estado após cancelamento HTTP,
não deduzir rollback apenas da mensagem recebida.

## 9. Escala, consultas e limites a medir

Restringir espaço e IDs autorizados antes de joins de fatos/correções. Carregar
origens da página/conjunto de agregação uma vez, evitando função recursiva por
slot calculado. Nunca varrer todas as correções globais para cada ocorrência.
Sem cache de E com invalidação por triggers S0–S3; primeiro medir consultas
conjuntas delimitadas. índices recomendados estão no modelo, não foram criados.

| Carga futura proposta | Medição / invariante |
| --- | --- |
| 1/100/500 séries; controle de 1.000 se sustentável | Expansão semanal até12 meses, milhares de slots; planejamento aritmético, paginação, totais/cobertura corretos |
| 1/10/100 versões/segmentos por série | Buscar vigência relevante sem multiplicar ocorrências ou partir do primeiro dia histórico |
| 100/1.000/10.000 eventos de vínculo/liberação no mesmo espaço e em outros | Custo correlacionado com IDs relevantes, planos/buffers/loops e estimativa real; isolamento preservado |
| Muitas protegidas, reagendamentos externos e vencidos | União sem duplicar/omitir; consulta externa explícita, índice data ajustada |
| 1/10/100 origens por revisão, tamanho de página proposto50/100 | Comparar custo/UX; escolher limites só após prova, não herdar500S3 |
| Sequência completa repetida HTTP com correções/undo | SQL vigente8s, sem aumentar timeout; registrar primeira falha, lock/CPU/I/O e ausência de efeitos parciais |

As quantidades de carga/página são propostas técnicas, não novas restrições
funcionais aprovadas. Se trabalho exceder orçamento, erro explícito de cobertura,
nunca total truncado ou omissão silenciosa. Não manter transação aberta entre
páginas nem reservar capacidade na prévia. Sem benchmarks executados agora.

AT-07: indicador global de vencidos e filtro por E não estão automaticamente
limitados pela janela12meses. Algoritmo de faixas/ordinais e consultas por
dependências precisa evitar expansão de décadas por página. Medir separadamente
indicador, filtro, recomposição e guardas, incluindo histórico de outros espaços.
Na matriz da auditoria, propõe-se cinco repetições controladas por cenário,
registrando todas as falhas e planos/loops/buffers; todas devem respeitar SQL8s.
Nenhuma ausência de pendência pode ser afirmada a partir de conjunto truncado.

## 10. Interface e contrato para S4-B

Propor feature própria de recorrências usando diálogos/revisão/erros existentes,
sem misturar `/demo` com `/app`. Mostrar nominal, ajustada, fato e autoria;
V/D/E qualificados, parcial/excesso, motivo de invalidação, configuração pendente
e dispensa diferente de pago. Troca de origem/decisão invalida confirmação preparada;
resposta de erro não mostra sucesso. Corrigido exige nova escolha explícita.
Modo discreto, teclado/foco, leitores de tela, mobile e zoom são parte do aceite.
Sem rascunho/valores em storage/URL/logs; descartar estado na troca de sessão.

| A disponibiliza, no mesmo contexto de leitura | B calcula depois de contrato próprio |
| --- | --- |
| Chave/versão/segmento, nominal/ajustada, intenção e configuração pendente | Posição no horizonte da projeção e atribuição a conta |
| V com null/zero/qualidade, D confirmado, dispensa e revisão | Cenários conservador/estimado, incerteza e completude |
| Origens válidas, datas, E(C), restante confirmado ou estimado e excesso | Resíduo elegível; não descontar de novo fato já incluído no saldo real |
| Compra S2, parcelas/faturas referenciadas, bruto/líquido e devolução ambígua | Deduplicação de obrigações com agenda S2 e restante parcial, sem soma dupla |
| Revisões posteriores e corte financeiro, sem pagamentos depois de C | Projeção histórica recomposta e premissas; não visão bitemporal completa |

Exemplo: D100 pago40 no banco já reduz saldo1000→960; B recebe resíduo60, não
mais100. Compra40 no cartão conserva caixa1000, representa obrigação40 na S2
e resíduo60 na recorrência; não100+40. Configuração pendente não suprime os100
nem converte unknown em zero. S4-A não cria dívida/fatura/total de caixa próprio.

## 11. Matriz técnica de testes futuros

Todas as linhas são **não executadas**; nenhuma aprovação humana ou técnica é
simulada. Os87 IDs funcionais são a fonte do resultado esperado; A01–A79 preservados.

| Critérios | Invariantes / operações | Camadas e evidência futura |
| --- | --- | --- |
| A01–A08, A21–A22, A31, A35 | Âncora, versões, protegidas, pausa/cancelamento; gerar/revisar/reagendar | Domínio determinístico/metamórfico + SQL/API + E2E; comparar chaves/datas completas, contagens antes/depois de leituras |
| A09–A12, A25–A27, A36, A43 | N→1, V/D/E, capacidade, excesso, desassociação | Domínio BigInt, RPC malformada, constraints/COMMIT e E2E; saldo/ledger idênticos ao associar |
| A13, A16–A17, A28, A30 | Importado, correção, cadeia, undo, última linha/falha diferida | SQL/API HTTP e COMMIT real, ambos sentidos concorrentes; recibo original e estado atual separados |
| A14–A15, A29, A33–A34, A38–A39 | Compra/fatura/refund, bruto/líquido, sem mistura/rateio | Integração S2/S3, domínio/contratos e E2E Chromium/WebKit; oráculos de caixa/consumo/passivo |
| A18–A20, A27, A30 | Ocupação, revisões, replay, autoria e isolamento | Conexões reais, JWT A/B/anônimo, DML e helper negados, COMMIT e perda de resposta |
| A23, A32, A37, A40–A42 | Datas/limites, histórico recomposto, horizonte/páginas/escala | Abaixo/no/acima dos limites; ano9999, fevereiro/fuso/virada, carga HTTP, plano/buffers e consulta sem efeitos |
| A44–A49 | PF-A01 histórico/arquivamento/configuração | SQL/API/COMMIT/RLS, concorrência e E2E; fatos históricos elegíveis, nenhuma nova postagem |
| A50–A55 | PF-A02 null/zero/D positivo/dispensa | Domínio/JSON/SQL/COMMIT/replay, calendário/histórico/E2E; novembro dispensado não regenera, dezembro preservado |
| A56–A67 | PF-P01 dispensa E0, abatimento, excesso, reabertura e recomposição | SQL/API/COMMIT/replay, concorrência, domínio e E2E; D100→40/E40 não altera ledger |
| A68–A79 | LF-01 D desconhecido e LF-02 encerramento integral comprovado | PG01–PG16 dos protocolos; bruto/líquido, revisão/cortes/replay e série preservados, sem fato novo |
| A80–A87 | DF-01 direção fixa, natureza classificatória prospectiva C02, sem mudança individual C14 | PG07/09/12; versão/faixas/protegidas, K/segmento, replay/concorrência e ledger inalterados |
| A24 e todos os fluxos visuais | S0–S3 preservadas e UX acessível | Quatro jobs CI, SQL original, HTTP500/undo/histórico/Panorama, domínio/componentes/builds/lint/tipos/advisors/audit/bundle, demo e Auth Chromium/WebKit; homologação humana separada |

Verificações transversais: dinheiro no limite e acima, agregado além de inteiro
seguro JS; JSON com campo extra/tipo indevido/null; Unicode/NUL e motivo vazio;
ordinais inválidos, séries de outro espaço, corpus de datas extremas. Limites
textuais exatos e regras de normalização pertencem à revisão do schema de comandos,
comparando contagem Unicode com PostgreSQL. Não truncar/coagir dados para passar.
Não elevar timeout, adicionar skips ou substituir concorrência por mocks.

## 12. Revisão adversarial da proposta

Esta é análise de riscos do desenho, não lista de defeitos reproduzidos na S4
(ainda inexistente). Mitigações também são propostas a verificar.

| Risco / como ocorre | Invariante e mitigação proposta | Teste futuro / decisão humana |
| --- | --- | --- |
| R01 versão de preço emite outra cobrança | Chave não inclui versão; segmentação só estrutural e protegidas preservadas | A05/A06/A31; regra funcional já aprovada |
| R02 recorrência+compra+fatura somadas | Origens/representação S2 identificadas; A não consolida projeção nem rateia | A14/A15/A33; B requer contrato próprio |
| R03 correção deixa quitada | E derivado, origem substituída inválida, reassociação explícita | A16/A17; técnica do adaptador a revisar |
| R04 alias ou duas sessões reutilizam capacidade | Canonização e ocupação global + soma/COMMIT, N→1 | A18/A25/A43; não requer nova regra financeira |
| R05 D/pausa/vínculo concorrentes incompatíveis | CAS e serialização S4, revalidar após locks | A18/A30; ordem física a provar |
| R06 consulta ou edição V posta fato | Módulo só metadados, sem chamada de postagem; leitura sem mutação | A21/A49/A51; não autorizado ampliar orquestrador |
| R07 histórico usa fato futuro ou conhecimento retroativo falso | Fatos até C, D atual sinalizado, trilha real separada | A12/A22/A37/A55; AJ-02 aprovado |
| R08 dispensa é D0/pago ou apaga parcial | PF-P01 preservada; LF-01 reabre D desconhecido, LF-02 encerra por prova real sem dispensa | A50–A79; OP07–OP10, PG09–PG11 |
| R09 recurso arquivado tratado como ativo | Configuração derivada, passado preservado, nova origem explícita | A44–A49; PF-A01 aprovado |
| R10 calendário materializa em leitura e perde exceção | Híbrido, união por chave/data ajustada, dispensa protegida | A21/A35/A54; protocolo de cursor a revisar |
| R11 histórico global custa trabalho por slot | Restringir espaço/IDs, operações conjuntas, índices medidos e paginação | A32/A40–A42 e carga seção9; sem aumento de timeout |
| R12 FK/trigger S4 bloqueia correção ou undo antigo | Integridade estrutural não exige validade eterna; sem guardas em tabelas antigas | A16/A17/A24/COMMIT; qualquer mudança de contrato exige parar |
| R13 espera de lock usa snapshot obsoleto | Releitura pós-lock e CAS, revisão de volatilidade e grafo | Matriz seção8 nas duas ordens; prova técnica pendente |
| R14 cursor S4 ignora mudança financeira | Não prometer E congelado; filtros financeiros exigem token próprio restrito | A41 e correção entre páginas; protocolo técnico pendente |
| R15 detalhes/recibos vazam outra pessoa | Autorizar antes de resolver/replay, FKs compostas/RLS, erros mínimos | A20, DML/helper/COMMIT e Auth; sem secret no bundle |

## 13. Checkpoint de revisão e autorização

Antes de implementar, apresentar e revisar:

1. Modelo físico mínimo e reconstrução das projeções, unicidades, FKs/índices,
   guardas novas e prova de que S0–S3 não ganham bloqueio funcional.
2. Schemas de comandos/respostas/erros e canonicalização, tipos/limites/cursor,
   assinaturas e privilégios exatos. Os nomes conceituais aqui não são endpoints aprovados.
3. Adaptador de fatos e consultas por corte, sem replicar correção contábil;
   fingerprint de revisão e tratamento de mudança após espera/paginação.
4. Ordem completa de locks incluindo implícitos, rollback/COMMIT/replay e plano
   de testes nas duas ordens com correção, undo, arquivamento e reclassificação.
5. Limites técnicos sustentados por cenários de carga e cobertura declarada,
   sem mudar 8s nem limites funcionais90dias/12meses.
6. Rever os protocolos propostos de AT-01–AT-08, com LF-01/LF-02 já aprovadas
   funcionalmente. Provas empíricas permanecem obrigatórias após futura autorização;
   gate A de submissão não aprova mecanismos físicos ou autoriza implementação.

Depois da revisão, obter autorização expressa de implementação e definir branch
apropriada. Esta proposta não autoriza implementar, instalar dependências,
criar migrations, modificar banco, abrir PR, push, merge ou deploy. Não há novo
resultado de produto: apenas inspeção e validação documental proporcional.

## 14. Histórico — verificação da entrega documental de27/10/2026

Estado inicial: branch documental correta, HEAD `2f7ca64`, árvore limpa; referências
locais `main` e `origin/main` ambas em `5631ee30479f39ba15363b5a22b1998b75082126`.
Não houve atualização remota das referências nesta rodada. Commits anteriores
preservados; diferenças da branch perante main eram exclusivamente Markdown.

Verificado: sete arquivos Markdown no escopo atual, UTF-8, existência dos destinos
de110 referências locais, IDs A-DC/PF e riscos R01–R15,43 linhas de critérios
anteriores idênticas e12 novas, total55 NE. Diff sem erros de whitespace e sem
código, migrations, specs, contratos S0–S3 ou lockfile modificados. Artefatos de
diagnóstico em `.supabase/` continuam ignorados e fora do índice; nenhum log ou
script temporário integra a entrega. O validador documental local não é teste S4.

Não foram executados testes de produto, consultas SQL, stack, instalação ou
benchmark, pois o escopo autoriza documentação e inspeção estática. O desenho
aguarda revisão técnica e autorização expressa; nenhuma segurança ou melhoria
de desempenho foi declarada validada por uma proposta escrita.

## 15. Histórico — revisão adversarial anterior, até `0c90e3c`

| Achado | Razão da revisão do desenho | Estado real |
| --- | --- | --- |
| AT-01 P1 | Fechamento de origens existentes e novas; cartões antes de originais; snapshot fresco pós-espera | Proposta esclarecida, grafo/COMMIT não provados empiricamente |
| AT-02 P2 | Modelo não explicitava condições/version_id das protegidas | Referência e precedência adicionadas à proposta; schema/testes pendentes |
| AT-03 P2 | Revisão S4 insuficiente para paginação filtrada por estado financeiro | Fingerprint completo proposto; protocolo e custo ainda bloqueiam gate |
| AT-04 P2 | Redação N→1 contraditória e unicidade de ocupação sem prova de soma/liberação | Corrigida redação por origem; projeção/conferência propostas, não implementadas |
| AT-05 P2 | Reabertura sem novo valor não tem transição completamente escolhida | PF-P01 aprovada; LF-01 exige deliberação funcional específica |
| AT-06 P1 | Guarda diferida sem papel executor completo pode depender de RLS/JWT tardio | Padrão privado definer especificado como proposta; prova/ACL pendentes |
| AT-07 P2 | Janela não limita automaticamente indicador de vencidos/histórico | Critérios mensuráveis adicionados; algoritmo e carga ainda não comprovados |
| AT-08 P2 | Compra efetiva, raiz de refund e contexto por corte são diferentes; LF-02 dispensa após refund integral | Adaptador esclarecido como proposta; LF-02 ainda exige deliberação; sem implementação/teste |

Os15 riscos R01–R15 permanecem;8 achados de projeto não são8 bugs reproduzidos.
PF-P01 foi incorporada funcionalmente;55 critérios anteriores foram preservados
e12 acrescentados (67 NE). A matriz de rastreabilidade e as corridas detalhadas
estão na [auditoria](S4_A_AUDITORIA_TECNICA.md). Propostas anteriores continuam
no histórico Git `e04e170`, com razões de alteração explícitas acima.

**Gate daquele checkpoint: não apto, com bloqueios identificados.** Rever LF-01/LF-02, protocolos,
guardas, locks e modelo físico mínimo; não aprovar tecnicamente em nome do
proprietário. Não executar código, banco ou testes de produto nesta rodada.

## 16. Consolidação de LF-01/LF-02, DF-01 e protocolos — estado vigente

LF-01/LF-02 foram aprovadas no pedido posterior à base `0c90e3c`, em28/10/2026.
As seções funcionais e o registro integram os aceites; antigos estados de pendência
nas seções14/15 e na auditoria original são históricos, não dúvidas atuais.

[Protocolos de integridade](S4_A_PROTOCOLOS_INTEGRIDADE.md): IN01–IN12,
L00–L09, OP01–OP10 e PG01–PG16. Especificam fechamento e releitura de evidências,
papéis/manifesto/guardas de conjunto completo, capacidade N→1, cursor/fingerprint
do universo U, indicador de vencidos por faixas e prova LF-02. Não há necessidade
identificada de modificar S0–S3; essa premissa precisa ser confirmada pelo DDL/testes.

**GATE A — apto para submeter o desenho técnico à aprovação.** AT-01/06 têm
protocolos coerentes para revisão; P2 têm resolução conceitual ou protocolo
proposto, aguardando validação. Severidades originais e riscos empíricos não
foram apagados.87 cenários de aceite NE, preservadas as79 linhas anteriores.
Não há aprovação técnica do proprietário nem autorização de implementação.

DF-01 foi aprovada funcionalmente no pedido posterior a `0de4770`. A direção
da primeira versão permanece fixa em F02/F03; natureza muda por C02/F03/F05
somente em livres. F06 conserva natureza aplicada da protegida, C14 não a edita
e C03 não recebe mudança de natureza pelo atalho de calendário. O
[modelo físico](S4_A_MODELO_FISICO_PROPOSTO.md) e os
[contratos de operações](S4_A_CONTRATOS_OPERACOES_PROPOSTOS.md) consolidam isso.
20 decisões e87 critérios NE; A01–A79 preservados e A80–A87 acrescentados.

Verificação documental direcionada: nenhuma pendência funcional necessária ao
escopo inicial identificada. P4-01/08/09 e contratos B–F não são aprovados por
extensão. AT-01/06 e provas de concorrência/RLS/COMMIT/replay/desempenho seguem
pendentes empiricamente, com16 grupos PostgreSQL planejados. Os protocolos
IN/L/OP/PG não foram alterados: DF-01 qualifica condições versionadas e elegibilidade
sem mudar serialização, capacidade financeira ou ledger. Próximo checkpoint:
apreciação técnica final e autorização expressa para S4A-T1, ainda não executada.
