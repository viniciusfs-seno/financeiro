# S4A-T1 — Domínio puro e testes locais

28/10/2026. **T1 implementada localmente; S4-A não concluída.**
Autorização expressa: pedido “S4A-T1: implementação do domínio puro e testes”.
Base da main local/remota: `384dc4b1c39dd14f4a6ac84c0c270af4fe09a2f2`, merge
PR #14; branch `feat/s4a-t1-dominio`. Árvore inicialmente limpa, main atualizada
somente por fast-forward após fetch. Sem push/PR/merge nesta entrega.

## Autoridade e revisão dirigida antes da implementação

Foram confrontados o [contrato funcional](S4_A_CONTRATO_RECORRENCIAS.md), o
[registro](S4_REGISTRO_DECISOES.md), os [87 critérios](S4_A_CRITERIOS_ACEITE.md),
o desenho/modelo/operações/protocolos/auditoria S4-A e as três fontes canônicas
em specs. As propostas físicas não foram tratadas como objetos implementados
ou aprovados. O recorte puro não revelou decisão funcional nova bloqueante.

Reutilizadas as primitivas existentes parseCivilDate/toCivilDate/dateInMonth
de [index.ts](../packages/domain/src/index.ts). S1-D recompõe o original na
data original; S2 distingue refund real de correção, compra de pagamento e
consumo de caixa; S3 claim/observação não é capacidade financeira. Conferidos
os respectivos contratos e símbolos correct_personal_movement,
mutate_personal_card, import_entry_effective/import_entry_lineage,
confirm_personal_import/undo_personal_import nas migrations existentes, somente
em leitura. Nenhum helper SQL foi transplantado ou alterado.

## Interfaces e decisões técnicas dentro da T1

| Módulo | Entradas / funções principais | Saída e limite |
| --- | --- | --- |
| [recurrences.ts](../packages/domain/src/recurrences.ts) | Schedule, RecurrenceSeries, TermsVersion/TermsRange, ProtectedOccurrence, OccurrenceKey; recurrenceNominalOn/expandRecurrenceCalendar | Calendário civil determinístico, chaves lógicas e condições; sem UUID físico ou materialização |
| Mesmo módulo | reviseRecurrenceTerms/replaceRecurrenceSchedule/setRecurrencePause/cancelRecurrenceSeries | Nova proposta de série imutável em tipos; versões anteriores e protegidas preservadas, sem persistência |
| Mesmo módulo | overrideOccurrenceTerms/rescheduleRecurrenceOccurrence/recurrenceQueryRange/recurrenceConfigurationPending | C14 puro com campos permitidos, data ajustada, 90 dias/12 meses e sinal de configuração; sem cursor/API |
| [recurrence-attendance.ts](../packages/domain/src/recurrence-attendance.ts) | AttendanceState/AttendanceContext, FinancialOrigin/FinancialRefund, EvidenceBook; evaluateRecurrenceAttendance | E, resíduos qualificados, excesso, bruto/líquido, motivo de revisão e estado recomposto; não saldo bancário |
| Mesmo módulo | transitionRecurrenceAttendance | Proposta explícita de confirmar/revisar D, abater, dispensar, reabrir e encerrar LF-02; trilha de D e metadados fornecidos |
| Mesmo módulo | allocate/release/reviseAllocation/rebindRecurrenceEvidence (prefixos completos no código) | Novo conjunto de atribuições/liberações, sem alterar fato ou escolher descendente; não transação/replay real |
| [index.ts](../packages/domain/src/index.ts) | Exports aditivos dos dois módulos | Contratos e corpos públicos S0–S3 preservados |

Frequências semanais/mensais/anuais calculam a grade a partir da âncora original.
Ordinal0 é o primeiro nominal elegível após startsOn, mesmo quando a âncora fica
antes ou depois do início. Limites originais são inclusivo/exclusivo; cortes
dos livres não mudam o domínio histórico de protegidas. O limite de ordinal
representável é calculado antes da conversão para number; esgotamento retorna
null, sem data fictícia, clamp de calendário ou cota arbitrária de ocorrências.
Number só participa de aritmética civil limitada, nunca de dinheiro.

K é a tupla espaço/série/segmento/ordinal, serializada sem concatenação ambígua.
Não é UUID físico nem escolha de schema aprovado. Expansão busca o primeiro
ordinal da janela e une protegidas pela data ajustada, suprimindo o nominal
correspondente antes da ordenação. Comparação textual usa ordem explícita,
sem locale implícito. Não existe geração RRULE nem leitura que escreva.

V desconhecido usa null; zero conhecido permanece zero informativo. Quantias
individuais usam bigint até900000000000000; agregados bigint podem ultrapassar
MAX_SAFE_INTEGER. D é positivo ou desconhecido, nunca inferido de V ou E.
Excesso requer revisão ou reconhecimento explícito compatível com o D/E e IDs
de alocações fornecidos; reconhecimento antigo não cobre alteração desse conjunto.
O reconhecimento puro não substitui o snapshot autorizado do servidor futuro.

Origem canônica, efetividade e cadeia são **projeções explícitas fornecidas**.
O futuro adaptador deverá comprová-las; TypeScript não descobre nem autentica
ledger, conta, root S2 ou descendente. EvidenceBook precisa conter a ocupação
completa do espaço, não só a ocorrência/aba. Uma atribuição corrente por origem
impede repartir sobra entre ocorrências; alteração de magnitude libera a antiga
e propõe nova atribuição, sem somar como outro pagamento. IDs históricos ficam
preservados. Falta de projeção de fato corrente recusa cálculo, não prova E=0.

Meios banco/cartão não se misturam; abertura, transferência, compensação e
pagamento de fatura não atendem uma despesa recorrente como novo consumo.
Compra conserva bruto, refund conserva natureza S2 e valor líquido separado.
Alocação parcial com refund sem destinação não produz rateio líquido inventado.
LF-02 exige prova explícita por compra/refunds, integralidade e aplicabilidade
inequívoca; valor agregado zero não encerra. Prova invalidada posteriormente
faz retornar revisão, sem apagar o encerramento histórico. Reassociação exige
escolha explícita e predecessor fornecido, nunca similaridade de valor.

Dia financeiro, corte, instante UTC e dia civil da revisão são explícitos.
O módulo não converte o relógio do computador em autoridade. D atual aplicável
é usado no corte recomposto; só fatos efetivos até o corte entram em E, e
revisões posteriores têm aviso. Não há reconstrução bitemporal nem comparação
ingênua da data UTC com o dia financeiro. Dispensa usa E do dia financeiro atual,
mesmo quando a consulta recebida tinha corte antigo.

## Testes e rastreabilidade — cobertura parcial, não aceite integral

Os arquivos novos são [recurrences.test.ts](../packages/domain/tests/recurrences.test.ts)
e [recurrence-attendance.test.ts](../packages/domain/tests/recurrence-attendance.test.ts).
Os títulos identificam critérios; a tabela delimita o que foi efetivamente
exercitado. **Nenhum A01–A87 é declarado integralmente aprovado. Todas as87
linhas originais e estados NE são preservados.**

| Critérios | Evidência unitária executada | Parte que permanece fora da T1 |
| --- | --- | --- |
| A01–A08 | Grade mensal/anual/semanal, início diferente da âncora, fim, protegidas, reajuste, novo segmento, pausa/retomada sem catch-up, cancelamento mantendo passado/protegidas | Persistência, revisão autorizada e jornadas web |
| A09–A12 | E inferior/igual/superior a D, parciais40+60, D explícito e corte anterior/posterior ao fato | Vínculo/recibo reais, datas revisadas no servidor |
| A13,A16,A17 | Canonicalização como pré-condição de entrada; um mesmo ID não duplica E; projeção neutralizada invalida, manual efetivo permanece; reassociação explícita60→50 com outro40 | OFX/CSV, claims/undo/correções reais e COMMIT |
| A14,A15 | Compra é consumo, pagamento de fatura recusado como novo atendimento; sem inferência de caixa por item | Fatura parcial/total, crédito e caixa reais S2 |
| A21–A23 | Consulta sem mutação, K estável, termos históricos, cortes, 1900–9999, dinheiro/ordinais inválidos, Unicode/NUL e agregados exatos | Contagens de banco, payload RPC e autoria/revisão no servidor |
| A25–A28 | N→1, sobra indisponível a outra ocorrência, D desconhecido, liberação/substituição de magnitude e rejeição de natureza/sinal/espaço/descendente arbitrário | Ocupação global comprovada, autorização, replay/concorrência/COMMIT |
| A29,A38,A39,A43 | Refund real parcial100→80 e correção para90; parcial40 com refund20 mantém líquido indeterminado; mistura e sobrecapacidade recusadas; excesso reconhecido só no conjunto atual | S2 real, refund ambíguo autorizado e interface |
| A31,A35 | Corte estrutural não atravessa protegida; fevereiro reagendado para março conserva K e não duplica | Calendário SQL e conflitos concorrentes |
| A36,A37,A66 | V não quita; confirmação D explícita; D novembro revisto depois, E até novembro sem pagamento futuro | Trilha/recibo persistidos, contratos web e S1-D/S2 reais |
| A40,A41 | Padrão90 dias, máximo12meses, recusa acima; projeção integral da janela igual à união de subintervalos, ordem determinística | Cursores/continuidade entre HTTP, fingerprint e completude externa |
| A48,A50–A52 | Configuração pendente independente de null/zero; D positivo e tipos inválidos recusados | Arquivamento/validação de recursos reais |
| A53,A54,A56–A61,A67,A68,A69 | Dispensa explícita com Vnull/0/positivo, E0 atual, abatimento D100→40, redução a20 com excesso, reabertura Dnull, histórico preservado e dispensa que não regenera | Motivo/autor autenticados, calendário persistido, replay/CAS/concorrência |
| A72–A77 | LF-02 com bruto100/líquido0 e prova real; negativos parcial/correção/ambiguidade/obrigação exigível/prova alheia; perda de prova e corte antes do refund | Root/refunds/cadeias S2 comprovados, COMMIT e corridas reais |
| A78,A79 | Protegida reagendada não reaparece por versão; encerramento não zera bruto nem cria evento/pagamento, sem dado de fatura convertido em E | Histórico/fatura/crédito/replay reais e Chromium/WebKit |
| A80–A85,A87 | Direction fixa, nova série independente, nature nos dois sentidos apenas em livres, K/segmento protegidos, C14 recusa campos semânticos | DML/RPC/COMMIT, persistência de antes/depois e E2E |

A18–A20,A24,A30,A32–A34,A42,A44–A47,A49,A55,A62–A65,A70–A71,A86:
não houve execução dos respectivos cenários de integração. Mesmo onde um teste
usa cenário relacionado (por exemplo, estado neutralizado de A65), isso não
comprova correção, autorização, HTTP, replay ou concorrência reais. A matriz
acima não converte nenhuma etiqueta de teste em aceite integral.

Também exercitados: metamorfismo de partição da janela/termos, 5.580 combinações
determinísticas de dia/mês em cinco anos para três anos-base, quatro fusos de
processo, limites extremos e independência das entradas (structuredClone).
Não são benchmarks, testes de carga ou prova de lock.

## Revisão adversarial e falhas intermediárias

Inspeção do código novo, com regressões próprias, encontrou e corrigiu durante
a construção: projeção ausente usada como zero em vez de erro; recuperação da
cauda livre por nova segmentação após cancelamento; uso da data UTC da revisão
em vez da data financeira explícita; prova de refund antiga potencialmente
impedindo reassociação explícita; reconhecimento de excesso sem prender D/E/IDs;
comparador dependente de locale. Histórico de D contraditório, domínio de pausa
inexistente e segmento sem mudança estrutural também são recusados. São problemas
do desenvolvimento T1, não bugs financeiros S0–S3 reproduzidos.

Falhas intermediárias efetivas: oito testes iniciais do calendário falharam por
fixture nova sem direction (corrigida); lint recusou expressão regular com NUL
(substituída por includes, sem supressão); checagem adicional dos testes detectou
template de data com tipo string amplo (anotação ISODate corrigida). Resultados
finais não omitem essas ocorrências. Sem skips, timeout aumentado ou alteração
de asserções/arquivos de testes anteriores.

## Validação final

Runtime final: Node **24.22.1** portátil já existente em .supabase/tools,
colocado no PATH da sessão de validação; undici embutido7.30.1. O Node padrão
24.20.0 foi identificado na inspeção, não usado para alegar validação final
na versão canônica. Nenhuma instalação ou alteração de dependência/lockfile.

| Comando / verificação | Resultado final |
| --- | --- |
| npm run typecheck:domain | Aprovado |
| npm test |173/173:106 anteriores preservados +67 novos T1; zero falhas/skips |
| npm run lint | Aprovado |
| npm run check | Aprovado: lint, tipagem e173/173 novamente |
| tsc --noEmit --strict --target ES2022 --module NodeNext --allowImportingTsExtensions --skipLibCheck nos dois testes novos | Aprovado; complemento porque tsconfig de domínio inclui src, não tests |
| git diff --check; UTF-8; links locais; critérios A01–A87 idênticos à base | Conferidos na revisão final |
| Banco, SQL/API/RLS/COMMIT/concorrência, frontend/build/E2E, carga e homologação humana | Não executados: fora do escopo autorizado T1; nenhuma stack iniciada/resetada |

Os números históricos S3 e os16 grupos PG continuam históricos/planejados;
esta rodada não demonstra resultados de banco, UI ou desempenho SQL.

## Pendências e próximo checkpoint

- Revisar os módulos e a cobertura parcial T1, sem declarar S4-A concluída.
- Antes de T2: aprovar especificamente desenho físico/segurança e autorizar a
  próxima fatia. Nenhuma tabela, RPC, grant, lock ou manifesto foi implementado.
- Adaptador futuro precisa entregar origens canônicas autorizadas, efetividade,
  cadeia/refunds completos por corte e ocupação global. Dados incompletos ou
  forjados no browser não podem ser autorizados por estas funções puras.
- CAS, snapshots C0/C1, replay de UUID, recibos, COMMIT, RLS/ACLs, integração
  S1/S2/S3 e as duas ordens de concorrência permanecem PG01–PG16. Tipos readonly
  não são autorização nem proteção do banco.
- O domínio não fornece paginação HTTP, indicador global de vencidos, relógio
  autorizado, prova de cobertura do banco, motor S4-B ou armazenamento auditável.
  Não se presume que a janela12meses limite o custo do histórico global.
- E/configuração/validade LF-02 são derivados dos dados atuais, sem bloquear
  correções/undo antigos nem persistir uma segunda autoridade contábil.

Nenhuma nova decisão funcional foi aprovada pelo agente. Protocolos físicos e
limites técnicos propostos continuam para revisão; implementação T2 não iniciada.
