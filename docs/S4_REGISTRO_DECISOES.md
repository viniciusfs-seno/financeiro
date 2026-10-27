# S4 — Registro de diretrizes preliminares do proprietário

**Data do registro:** 27/10/2026. Base documental: `389be21`.
**Natureza:** aprovação preliminar de diretrizes; contrato final e implementação
não autorizados. Evidência: pedido do proprietário “S4: registrar decisões
aprovadas e elaborar o contrato da S4-A”, nesta conversa. O próprio pedido
reafirma o conteúdo aprovado; não se atribuem datas, mensagens ou aceites anteriores
que não estejam documentados. Não há aprovação por silêncio.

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

## Matriz P4-01–P4-12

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

## Próximo checkpoint

O [contrato proposto A](S4_A_CONTRATO_RECORRENCIAS.md) e seus
[critérios](S4_A_CRITERIOS_ACEITE.md) detalham alternativas para aprovação final.
Suas decisões A-DC01–A-DC10 são **pendentes**, inclusive quando recomendam algo
compatível com as diretrizes acima. Aprovar diretriz não aprova esses detalhes.
Nenhuma implementação começa sem aprovação expressa do contrato final e do
escopo de execução. Esta tarefa cobre somente documentação e commits locais.
