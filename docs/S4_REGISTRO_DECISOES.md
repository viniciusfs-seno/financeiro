# S4 — Registro de decisões do proprietário

**04/11/2026 — aprovação expressa M3:** proprietário aprovou funcionalmente
D01-A–D11-A do feedback, com cinco esclarecimentos registrados no
[pacote](S4_M3_PACOTE_APROVACAO.md). Implementação integrada local autorizada,
sem publicação, M4 ou mudanças em writers/contratos históricos. Não confundir
esses IDs com A-DC01–10. Aceites técnicos/humanos não são aprovados por autorização.

**Checkpoint documental pós-PR20 —03/11/2026:** main ac82ffc incorpora a Central;
42 migrations preservadas. [Pacote M3](S4_M3_PACOTE_APROVACAO.md) propõe detalhar
S4-B/projeção e integrar metas/compras/projetos em uma macroentrega futura.
D01–D11 do feedback têm alternativas/recomendações em
[matriz própria](S4_M3_MATRIZ_DECISOES.md), todas PENDENTES, sem implementação.
Não são as A-DC01–10 deste registro. D17-A/D18-A/D19 e subconjunto D13 da Central
mantêm as aprovações originais; outras propostas não viram regras por inferência.
P4-06/P4-07 continuam com seu alcance preliminar; P4-08 não é aprovado por esta
especificação. S4-A=recorrências, S4-B=projeção; preservar nomenclaturas históricas.

**Autorização operacional posterior — S4A-T1, 28/10/2026:** pedido expresso
“implementação do domínio puro e testes”, após merge PR #14 em `384dc4b`.
Somente TypeScript puro, testes locais, documentação e commits na branch
`feat/s4a-t1-dominio`. Não é nova decisão funcional nem aprovação global do
desenho técnico; SQL/RPC, privilégios, locks, persistência e outras fatias
continuam pendentes. Evidências em [relatório T1](S4A_T1_RELATORIO_DOMINIO.md).
As restrições históricas abaixo são sucedidas exclusivamente nesse recorte.

**Consolidação:** 27/10/2026, base `c60b085`.
**Natureza atual:** aprovação funcional expressa de A-DC01–A-DC10, AJ-01–AJ-04, PF-A01/PF-A02, PF-P01, LF-01/LF-02 e DF-01;
schema, migration, SQL/RPC, permissões e implementação **não autorizados**.
Evidência: pedido do proprietário “S4-A: consolidação final das decisões
aprovadas”, nesta conversa, que enumera o conteúdo deliberado. Não é aprovação
por silêncio nem inferência de aceites não apresentados. O registro preliminar
da base `389be21`, consolidado em `3e1f9ba`, é preservado abaixo como histórico.

## Aprovação funcional atual — S4-A

### DF-01 — aprovada funcionalmente em 28/10/2026, base `0de4770`

Evidência: pedido expresso do proprietário “consolidar DF-01 e encerrar o
planejamento técnico”. São **20 decisões funcionais rastreadas** no recorte A;
essa aprovação não aprova automaticamente o desenho técnico nem sua execução.

| ID | Estado | Alcance aprovado |
| --- | --- | --- |
| DF-01 | Aprovada funcionalmente | direction income/expense imutável em toda a série; outra direção exige série nova, sem migração automática de ocorrências/pagamentos/vínculos. nature recurring_bill/subscription alterável nos dois sentidos, prospectivamente por C02 e nova F03, somente em slots livres; preservar série/segmento/K e natureza aplicada às protegidas. C14 não altera nenhum desses campos. Natureza apenas classificatória, sem mudar D/E/alocações/ledger ou atribuir novas regras financeiras |

Autor, instante, motivo e condições anteriores/posteriores são preservados.
Mudança apenas de natureza não cria segmento. Preço, categoria sugerida e meio
de pagamento seguem suas regras próprias e não mudam direction por consequência.
Exemplo: conta periódica de R$40 pode virar assinatura para os próximos slots
livres na mesma série; slot já protegido continua conta periódica. Receita
prevista não vira despesa nessa série: criar outra intenção sem transportar fatos.

A recomendação anterior de congelar **ambos** os campos não foi a alternativa
escolhida: o proprietário aprovou direção fixa e natureza versionada por C02.
Contratos F03/C02/C03/C14 são consolidados nessa distinção, sem implementação.
P4-01/08/09 e os contratos detalhados B–F continuam nos checkpoints próprios.

**Complemento de 27/10/2026, base `2f7ca64`:** o pedido “S4-A: consolidação
funcional final e desenho técnico proposto” aprova expressamente PF-A01/PF-A02.
Este registro sucede a pendência anterior sem inferir autorização técnica.

| ID | Estado | Conteúdo funcional aprovado |
| --- | --- | --- |
| PF-A01 | Aprovada funcionalmente | Arquivamento preserva recorrências/vínculos; fatos históricos efetivos seguem elegíveis após revisão; futuro com recurso arquivado fica visível com configuração pendente; sem troca automática, cancelamento, quitação ou postagem comum; operações históricas/corretivas S1–S3 preservadas |
| PF-A02 | Aprovada funcionalmente | V=null desconhecido, V=0 previsão informativa, D monetário positivo; dispensa individual explícita e auditável é estado próprio, não pagamento ou lançamento zero; persiste após recálculo, preserva histórico e não dispensa outros slots |

Exemplos aprovados: assinatura40 no cartão A arquivado conserva o passado e pede
revisão futura para B, sem compra automática. Assinatura50 com novembro gratuito
recebe dispensa individual; dezembro permanece50. S4-B recebe configuração e
qualidade monetária sem transformar obrigação incerta em zero. AJ-02 mantém
posição recomposta e trilha de conhecimento separadas também para dispensas.

**PF-P01 aprovada funcionalmente em 28/10/2026**, no pedido “aprovação de PF-P01
e auditoria adversarial do desenho técnico”, base `e04e170`. Sucede a pendência
registrada no checkpoint anterior:

- Isenção integral com E atual válido zero: dispensa individual explícita, com
  motivo/histórico, nunca pagamento ou postagem zero; não ressuscita por calendário.
- D100/E40 e concessão real dos60 restantes: revisar D para40, preservando D100,
  E40, motivo/autor/instante; integralmente atendida sem novo lançamento.
- D reduzido abaixo de E: excesso/revisão, sem descartar vínculos ou criar crédito.
- Reabrir dispensa: ação explícita, mesma identidade/histórico, nova confirmação
  de devido quando aplicável; revisão, concorrência, replay e auditoria obrigatórios.

V=null, V=0, D positivo, dispensa, abatimento e reabertura permanecem distintos.
Nenhum aceite técnico ou da S4-B decorre desse complemento. As bordas LF-01/LF-02
identificadas na auditoria de `0c90e3c` receberam aprovação funcional posterior:

### LF-01/LF-02 — aprovação expressa de28/10/2026, base `0c90e3c`

Evidência: pedido “consolidar LF-01/LF-02, resolver bloqueios P1 e reavaliar
prontidão técnica”. O proprietário escolheu os comportamentos abaixo; não é
inferência do agente nem aprovação do protocolo SQL.

| ID | Estado | Alcance aprovado |
| --- | --- | --- |
| LF-01 | Aprovada funcionalmente | Reabrir explicitamente com D atual desconhecido, sem inventar valor ou restaurar D anterior. Mesmo slot, história de dispensa/D preservada, sem fato novo ou quitação automática; novo D explícito será necessário para determinar atendimento integral; revisão, concorrência e replay |
| LF-02 | Aprovada funcionalmente | Encerramento do acompanhamento por estorno integral comprovado e aplicável à obrigação específica. Preservar compra, refund real S2, bruto/líquido, vínculos e série; não é dispensa, pagamento bancário, correção, crédito novo ou quitação de fatura. Sem conclusão por zero agregado; ambiguidade/estorno parcial continuam revisão; correção/neutralização do refund reavalia a conclusão |

Exemplos: assinatura80 dispensada é reaberta sem novo montante comunicado:
D atual desconhecido, aguardando confirmação, identidade e saldo inalterados.
Compra100/refund real válido100 conserva bruto100/líquido0 e pode resultar em
“Encerrada por estorno integral” somente com correspondência segura e ausência
de obrigação ainda exigível comprovadas na revisão. Não encerra a série.

Evidências inválidas/liberadas não são reativadas por LF-01. LF-02 não presume
rateio nem ausência de obrigação só porque a compra foi devolvida; casos sem
prova suficiente permanecem revisão, como já aprovado. Detalhes de confirmação,
manifesto, locks e guardas são [propostas técnicas](S4_A_PROTOCOLOS_INTEGRIDADE.md).

As diretrizes preliminares P4-02/03/04/05/06/07/10/11/12 continuam no alcance
anterior; o aceite atual detalha o recorte funcional A, não aprova integralmente
todos os módulos P4. **P4-01, P4-08 e P4-09 não estão integralmente aprovadas.**

| ID | Estado | Conteúdo funcional aprovado |
| --- | --- | --- |
| A-DC01 | Aprovada funcionalmente | Identidade lógica espaço/série/segmento/ordinal; exceção mantém slot; valor versiona, assim como natureza classificatória por DF-01 posterior; mudança permanente de frequência/âncora cria segmento prospectivo, sem recriar ou perder vínculos; meses curtos sem deriva e sem feriados automáticos |
| A-DC02 | Aprovada funcionalmente | V previsto, D confirmado pelo proprietário e E por fatos válidos separados; sem D não há quitação integral, mesmo em série fixa; confirmar D na revisão do vínculo sem tela redundante; parciais/diferenças/excesso explícitos, sem alterar ledger |
| A-DC03 | Aprovada funcionalmente | N→1 inicial; vários fatos por ocorrência, uma origem não distribuída entre ocorrências; restante não atribuído não reutilizável por outra; pedido além da capacidade exige revisão, não capacidade fictícia; N↔N só em contrato futuro |
| A-DC04 | Aprovada funcionalmente | Compra comprova consumo/obrigação, não saída bancária; pagamento da fatura não duplica consumo/atendimento; sem rateio por item nem mistura banco/cartão na mesma ocorrência; situação agregada S2 |
| A-DC05 | Aprovada funcionalmente | Efetividade atual reavaliada; neutralizada/substituída invalida evidência, reassociação explícita; desassociação auditável; sem alterar fato ou bloquear correções/undo vigentes; desfazer observação não neutraliza manual efetivo |
| A-DC06 | Aprovada funcionalmente | Antecipado/atrasado mediante revisão; nominal/ajustada/efetiva/revisão distinguíveis; exceção não altera diário; D2 S3 preservada |
| A-DC07 | Aprovada funcionalmente | Alterações prospectivas/versionadas em livres; protegidas por pagamento/confirmação/exceção/história exigem revisão; sem recuperar cobranças pausadas, apagar passado ou compensar pagamentos; segmentação AJ-01 |
| A-DC08 | Aprovada funcionalmente | Vencidos visíveis, desconhecido não é zero; restante confirmado/estimado/desconhecido distinto; histórico recomposto e trilha separados conforme AJ-02, sem reprodução bitemporal completa |
| A-DC09 | Aprovada funcionalmente | Bruto/líquido distintos; estorno/crédito S2; devoluções bancárias complexas sem liquidação automática até contrato próprio; ambiguidade pode permanecer em revisão; nenhum crédito/cobrança/quitação automática |
| A-DC10 | Aprovada funcionalmente | Consulta operacional padrão90 dias e máximo12 meses, paginação estável, recusa acima do limite sem truncar, cobertura e pendências externas explícitas; leitura sem mutação; sem herdar limites S3; horizonte B separado |

| ID | Estado | Ajuste aprovado |
| --- | --- | --- |
| AJ-01 | Aprovado funcionalmente | Reagendamento individual preserva slot; reajuste de valor versiona; âncora estrutural/frequência permanente inicia segmento prospectivo sem sobrepor protegidas |
| AJ-02 | Aprovado funcionalmente | Posição recomposta usa D atual aplicável mesmo se revisado depois, só fatos efetivos até C e indicação de revisão posterior; trilha registra instantes reais, sem antecipar conhecimento |
| AJ-03 | Aprovado funcionalmente | Devolução sem destinação segura conserva fatos, não rateia nem quita sem fundamento; pode permanecer não resolvida nesta versão até evidência suficiente/operação futura contratada |
| AJ-04 | Aprovado funcionalmente | Calendário seleciona pela data prevista efetiva/ajustada; nominal mantém identidade/história; fevereiro adiado aparece em março sem novo fato; acesso explícito a vencidos fora da janela e consistência entre páginas |

### Cinco restrições de comportamento conscientemente aceitas

1. D também precisa ser confirmado em recorrência fixa; atingir V não basta.
2. Pagamento agregado não quita várias ocorrências nesta versão; Pix200 para
   dois meses100 deixa parte não atribuída, sem simular dois lançamentos.
3. Compra de cartão não comprova banco pago; sem rateio de fatura por assinatura
   e sem misturar banco/cartão na mesma ocorrência.
4. Devolução bancária complexa fica fora da liquidação automática; ambiguidades
   podem continuar não resolvidas, sem rateio ou conclusão fabricados.
5. Calendário operacional padrão90 dias/máximo12 meses, com cobertura declarada
   e acesso explícito a pendências externas; isso não define a projeção B.

### Fronteiras e pendências que não receberam aprovação por extensão

- A: recorrências, ocorrências, confirmação de D, vínculos, evidências e atendimento.
  B: projeções consolidadas, cenários e deduplicação entre fontes; contrato B não
  integralmente aprovado. P4-06 mantém apenas suas diretrizes gerais.
- C: consumo integral e ausência de rollover inicial continuam preliminarmente
  aceitos em P4-07; demais regras de orçamento aguardam seu contrato. D/E/F
  conservam checkpoints próprios; P4-08/09 pendentes. Sem XP na S4.
- Detalhes físicos e operacionais: representação da identidade, modelo relacional,
  assinaturas, grants, constraints, locks, cursores, limites de itens, schemas de
  mensagens e execução de testes continuam para revisão técnica, sem autorização
  de implementação, banco, infraestrutura, push/merge/deploy ou dependências.
- PF-A01/PF-A02, antes propostas residuais, foram aprovadas no complemento acima.
  PF-P01 e LF-01/LF-02 foram aprovadas nos complementos de28/10, nos alcances acima.
  O desenho técnico é proposta; não autoriza migrations, RPCs ou implementação.

As quatro ambiguidades do checkpoint final estão resolvidas por AJ-01–AJ-04.
Não há incompatibilidade entre os 14 aceites: excesso sobre D não permite
ultrapassar evidência efetiva; múltiplos fatos por ocorrência não significam
dividir uma origem; crédito S2 não é caixa; correção não apaga trilha S4.

## Histórico das diretrizes preliminares — estado anterior ao aceite A-DC/AJ

O conteúdo abaixo registra o pedido anterior “S4: registrar decisões aprovadas e
elaborar o contrato da S4-A”. Estados de pendência desta matriz são os daquele
checkpoint, sucedidos no recorte A pelos aceites acima. Não são pendências atuais
de A-DC/AJ nem autorização anterior de schema/implementação.

## Alcance e precedência

O [plano](S4_PLANO_PRELIMINAR.md) e a [análise](S4_ANALISE_DECISOES.md), inclusive
as 17 lacunas e as 12 perguntas, ficam preservados como propostas históricas.
Este registro os sucede somente no alcance explicitado abaixo. Requisitos
[PRD](specs/01_PRD_v1.0.md), [arquitetura](specs/02_ARQUITETURA_E_REGRAS_v1.0.md)
e [roadmap](specs/03_ROADMAP_E_CRITERIOS_v1.0.md) não são reescritos; contratos
S0–S3 continuam vigentes. Recomendação de agente não equivale a decisão humana.

O pedido atual usa **S4-A = recorrências/ocorrências/vínculos** e **S4-B = projeção**.
Os documentos anteriores usavam A = projeção e B = recorrências. Adota-se a nova
designação para este checkpoint solicitado, sem atribuir aprovação definitiva
de toda a divisão/ordem a P4-01. Base de ocorrências de B08 acompanha A; o motor
geral de projeção de B08 fica em B. Isso explicita a dependência B11→fundamentos
B08 sem exigir que toda a projeção esteja pronta antes das recorrências.

## Matriz histórica P4-01–P4-12

| ID | Estado do aceite | Conteúdo preliminar aprovado | O que permanece sem aprovação final |
| --- | --- | --- | --- |
| P4-01 | Pendente | Nenhum aceite definitivo da divisão/ordem completa A–F | Recorte final, sequência e checkpoints; apenas designação A/B do pedido atual usada aqui |
| P4-02 | Diretriz preliminar aprovada | Previsão não posta no ledger nem altera saldo; ausente não é zero; realização usa fatos efetivos sem duplicar contabilização | Estados, critérios de quitação, valor devido, transições e detalhes temporais |
| P4-03 | Diretriz preliminar aprovada | Âncora civil, preservação do dia preferido em meses curtos, vigência/histórico de alterações de valor/frequência/vencimento, pausa/cancelamento explícitos; exceções individuais podem ser propostas | Cadências exatas, efeito de cada alteração/exceção em ocorrências calculadas, materializadas, vinculadas ou parciais |
| P4-04 | Diretriz preliminar aprovada | Geração híbrida, persistência necessária à identidade/exceções/vínculos/histórico; consultas sem mutação; identidade estável | Composição exata da identidade, cortes de geração, segmentos, limites e recuperação |
| P4-05 | Diretriz preliminar aprovada, com parciais | Vínculo a fatos existentes; nenhuma geração automática de lançamento; criação conjunta atômica fica futura; vários pagamentos parciais explícitos por ocorrência; origem efetiva/auditável; sem reutilização incompatível; correção/neutralização/desfazer reavaliam; associação não altera nem duplica fato | Inferior/igual/superior, antecipado/atrasado, um fato para várias ocorrências, estornos/devoluções, estimado versus devido, descendentes, compra versus fatura, concorrência/replay, desassociação e quitação |
| P4-06 | Diretriz preliminar aprovada | Conservador principal sem receitas futuras não confirmadas; cenário estimado separado; desconhecido não vira zero; obrigação já representada não se repete; saldo/obrigação/projeção/reserva distintos | Desconhecidos/variáveis/vencidos, horizontes/cortes, faturas abertas/futuras/parciais, realização parcial, correções, origens e comunicação de incerteza; contrato de B |
| P4-07 | Diretriz preliminar aprovada, reservada a C | Orçamento por consumo; compra parcelada usa valor integral no mês da compra; parcelas no caixa sem novo consumo; sem rollover automático inicial | Estornos/correções/categorias, tetos/revisões/comparações históricas e contrato S4-C; nenhum orçamento na S4-A |
| P4-08 | Pendente | Nenhum aceite definitivo de regras de metas/reservas | Progresso, cobertura, alocação, aportes, projetos; checkpoint D |
| P4-09 | Pendente | Nenhum aceite definitivo de compromissos/hábitos | Tipos, evidências, conclusão/tolerância, ajustes e história; checkpoint E |
| P4-10 | Diretriz preliminar aprovada | Saldo real, obrigações conhecidas, previsões estimadas, reservas, consumo e caixa separados; não rotular tudo como imediatamente disponível | Jornadas, rótulos/estados concretos e contratos de leitura; nenhum frontend aprovado |
| P4-11 | Diretriz preliminar aprovada | Futuro aditivo, RLS/autorização por espaço, transações quando necessárias, revisão, replay/idempotência, integridade no COMMIT, concorrência, histórico, preservação S0–S3 | Nenhum schema, assinatura RPC, migration, trigger, constraint, grant ou contrato SQL aprovado |
| P4-12 | Diretriz preliminar aprovada | Regressões S4 próprias; domínio/SQL/RLS/concorrência/COMMIT/integração/E2E/carga e homologação humana própria | Matriz final e limites por fatia; nenhum teste S4 executado ou presumido aprovado |

XP fica fora da S4. “S5” é a designação futura mencionada pelo proprietário para
gamificação, alinhada a B14/M5; não aprova uma divisão técnica S5 completa, beta,
infraestrutura ou uso real. P4-08/09 não são aprovadas por essa exclusão.

## Mudanças explícitas em relação à análise histórica

1. P4-05 passa a contemplar **múltiplos pagamentos parciais de uma ocorrência**.
   A recomendação antiga de um fato por ocorrência, sem parciais, não é a diretriz
   atual. Partilhar um fato entre várias ocorrências continua em aberto.
2. Cenário conservador e separação de grandezas têm aceite preliminar; fórmulas,
   elegibilidade, datas e limites sugeridos na análise não receberam aceite total.
3. P4-07 aprova consumo integral e ausência de rollover inicial. Mês civil,
   categoria atual, restituições e versionamento do teto continuam para C.
4. A nova designação A/B não reescreve os arquivos históricos nem aprova toda P4-01.
5. Nenhum limite numérico de horizonte/carga, política de quitação, composição de
   identidade ou comportamento de refund foi aprovado implicitamente.

## Próximo checkpoint após a consolidação funcional

O [contrato funcional A](S4_A_CONTRATO_RECORRENCIAS.md) integra o aceite e os
[critérios](S4_A_CRITERIOS_ACEITE.md) descrevem verificações futuras, todas NE.
Revisar o [desenho técnico proposto](S4_A_DESENHO_TECNICO_PROPOSTO.md), os
[protocolos](S4_A_PROTOCOLOS_INTEGRIDADE.md) e a
[auditoria independente](S4_A_AUDITORIA_TECNICA.md) antes
de autorizar os fluxos correspondentes. Aprovação funcional não aprova schema, migration,
assinatura RPC ou permissões. Esta tarefa cobre somente documentação e commits.
