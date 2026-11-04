# M3 — matriz conjunta D01–D11

03/11/2026, elaboração original. **D01-A–D11-A APROVADAS em04/11/2026**,
com os cinco esclarecimentos vinculantes do
[contrato](S4_M3_PACOTE_APROVACAO.md#aprovação-expressa-04112026).
Alternativas B/C permanecem fora do escopo aprovado. Referências originais a
deliberação pendente abaixo documentam a proposta, não o estado vigente.
Em D01/D06, leitura exploratória pode produzir sugestões condicionadas com renda
qualificada; somente cobertura conservadora autoriza reserva real. D04 admite
várias reservas na mesma conta, sem transferência. D07/D10 não duplicam consumo
integral e parcelas no caixa. Orçamento mensal/rollover seguem futuros, sem
descarte do produto. D01/D04/D11 não baixam reserva persistida por cenário.
Complementa o [pacote funcional](S4_M3_PACOTE_APROVACAO.md).
IDs preservam o [feedback original](FEEDBACK_STAKEHOLDER_20261028.md).
A recomendação conjunta é **A para D01–D11**. Regras comuns, exemplos e limites
do pacote integram a deliberação; não basta aprovar títulos isoladamente.
Prioridade P0 aqui significa segurança da futura M3, não severidade de bug.

| ID | Problema / recomendação resumida | Prioridade | Complexidade relativa |
| --- | --- | --- | --- |
| D01 | Disponibilidade pelo mínimo conservador, margem explícita e liquidez escolhida | P0 | Alta |
| D02 | Pesos inteiros, pisos/tetos e maiores restos determinísticos | P1 | Média |
| D03 | Mínimos inviáveis recusam plano; residual explícito após tetos | P0 | Média |
| D04 | Reserva é progresso virtual; aporte comprovado é prova auxiliar não somável | P0 | Alta |
| D05 | Corte civil,90dias/12meses e verificação de todo o percurso | P0 | Alta |
| D06 | Conservador sem renda futura; estimado separado; desconhecido bloqueia certeza | P0 | Alta |
| D07 | Custo total explícito e agenda parcelada completa | P0 | Alta |
| D08 | Intenção única, conversão explícita e orçamento congelado por rodada | P0 | Média |
| D09 | Um projeto computável por despesa; demais vínculos informativos | P0 | Média |
| D10 | Teto de projeto separado de custo, reserva e financiamento | P0 | Alta |
| D11 | Meta financia um projeto ativo; sem partilha implícita | P1 | Média |

## D01 — Dinheiro distribuível e margem

**Problema:** saldo em conta pode estar comprometido ou fora do conjunto líquido.
**A (recomendada):** escolher contas, margem absoluta explícita e horizonte;
usar mínimo de caixa conservador menos margem/reservas remanescentes, com
substituição da parcela de reserva que já cobre uma saída da curva.
**B:** distribuir saldo de hoje menos margem; simples, ignora vencimentos.
**C:** percentual automático de renda/saldo; exige regra arbitrária e pode
atribuir disponibilidade a renda incerta. Não recomendar B/C para reservas.

**Justificativa:** A explica cada dedução e não depende de renda futura ou
saldo final enganoso. Não se prescreve uma margem financeira universal.
**UX:** configurar contas e margem antes da primeira sugestão, mostrar mínimo,
data e itens incompletos; zero de margem exige escolha, não valor oculto.
**Banco/API:** política versionada, conta-fonte de reserva, revisão do universo
e resposta com cobertura; aumento de reservas serializado no espaço/contexto.
**Dupla contagem:** base por corte, reservas destinadas não oneram de novo o
mesmo fluxo; não somar passivo/cartão, compra e pagamento de fatura.
**Casos-limite/testes:** saldo negativo, contas arquivadas, saída sem conta,
reservas sem cobertura após gasto e duas metas concorrentes (M3-01/04/07/13).
**Dependências:** D04/D05/D06; sem aprovação desta base, sugestão fica bloqueada.

## D02 — Pesos e centavos

**Problema:** proporcionalidade precisa conservar cada centavo e ter desempate.
**A (recomendada):** pesos inteiros1–1000, pausa explícita; depois dos mínimos,
distribuição proporcional exata com saturação de tetos e maiores restos, empate
por UUID binário estável. Prazo não modifica peso automaticamente.
**B:** prioridades ordinais que financiam uma meta por vez; mais simples, pode
deixar metas menores sem contribuição. **C:** pesos percentuais decimais livres;
normalização e validação de precisão ficam mais difíceis sem benefício inicial.

**Justificativa:** A admite importância relativa sem sugestão punitiva por prazo.
**UX:** pesos apresentados como proporções, com prévia de centavos e teto;
adiar/pausar uma meta não é fracasso. Todos pausados produzem residual explícito.
**Banco/API:** peso inteiro, meta/revisão e regra de desempate versionada no plano;
backend refaz a distribuição, não aceita totais calculados pelo navegador.
**Dupla contagem:** proporções repartem um B fixo, não multiplicam patrimônio.
**Casos-limite/testes:** B=1, pesos iguais, ordem visual invertida, alvo atingido,
várias saturações e valores grandes sem float (M3-08/09).
**Dependências:** D01/D03; recomendação responde à hipótese F01, ainda não aprovada.

## D03 — Mínimos, máximos e residual

**Problema:** mínimos podem exceder o orçamento; todos os alvos podem ser atingidos.
**A (recomendada):** mínimo inválido ou soma maior que B recusa plano executável,
sem reserva parcial oculta. Máximo/alvo limitam contribuição; o residual só é
redistribuído entre metas com capacidade. Sem capacidade, fica não distribuído.
**B:** reduzir mínimos proporcionalmente; a palavra “mínimo” perderia seu sentido.
**C:** exceder tetos para consumir B; contradiz alvo e pode comprometer liquidez.

**Justificativa:** conservação significa sugestões+residual=B, não gastar a sobra
a qualquer custo. A mantém escolha explícita em restrições incompatíveis.
**UX:** explicar qual restrição impede o plano e permitir editar/simular outra
rodada; não criar prioridade automática para escolher qual mínimo desobedecer.
**Banco/API:** validação de mínimo≤teto efetivo, capacidade restante e plano
inteiro; revisão obsoleta invalida aceitação. Nenhum centavo residual é perdido.
**Dupla contagem:** planos antigos não acumulam como reservas a cada mês/reload.
**Casos-limite/testes:** B≤0, B desconhecido, alvo reduzido, max=0 confirmado,
nenhuma meta elegível e mínimos exatamente iguais a B (M3-08/09/13).
**Dependências:** D01/D02/D04. Não recomendar “mínimo obrigatório” sem cobertura.

## D04 — Reserva, aporte e progresso

**Problema:** reserva, transferência e sugestão podem representar o mesmo dinheiro.
**A (recomendada):** reserva líquida é o progresso virtual principal; painel
separado de transferências próprias efetivas como provas auxiliares explícitas.
Uma prova só atende uma meta; não aumenta reserva automaticamente nem comprova
custódia atual. Despesa/receita/autodeclaração não são aporte de acumulação.
**B:** conta exclusiva por meta e progresso pelo saldo atual dessa conta;
verificável, mas obriga contas e transferências que o usuário pode não querer.
**C:** progresso só autodeclarado; flexível, sem prova financeira demonstrável.

**Justificativa:** A preserva a direção histórica P4-08 proposta e a separação
exigida pela stakeholder; não apresenta prova auxiliar como saldo guardado.
**UX:** “reservado virtualmente”, “aporte com referência” e “sugerido” separados,
nunca somados. Cobertura insuficiente é informação neutra e exige revisão.
**Banco/API:** eventos de reserva/liberação/consumo, conta-fonte, vínculo de prova
com cadeia efetiva, revisões e recibos; nenhuma nova autoridade de saldo.
**Dupla contagem:** transferência interna ao conjunto não cria renda; dinheiro
fora dele não pode continuar como reserva coberta por contas de dentro. Cobertura
de fluxo futuro é distinta de consumo real da reserva e tem unicidade própria.
**Casos-limite/testes:** transferência corrigida/undo, gasto posterior, duas metas
disputando cobertura/prova, reserva parcialmente destinada (M3-07/10/13/17).
**Dependências:** D01/D11. Liberações explícitas preservam trilha; writers antigos
não passam a pedir aprovação das metas para registrar fatos legítimos.

## D05 — Horizonte, corte e data viável

**Problema:** saldo final positivo não prova cobertura até a data ou depois da compra.
**A (recomendada):**90dias padrão, máximo12meses civis; avaliar todos os eventos
até H e saídas antes de entradas previstas no mesmo dia. Corte histórico recomposto
é informativo, sem plano executável e sem promessa bitemporal.
**B:**24/36meses já na primeira versão; mais alcance, muito mais hipóteses e custo.
**C:** mês atual ou somente saldo final; não demonstra compromissos intermediários.

**Justificativa:** A permite contrato/custo verificáveis sem afirmar que a data é
garantida; o limite é decisão própria S4-B e pode exigir ampliação futura aprovada.
**UX:** data-base, horizonte e conjunto de contas sempre visíveis; “nenhuma data
demonstrada neste horizonte” difere de “nunca será possível”. Última parcela fora
do horizonte impede selo de viabilidade completa, não é descartada.
**Banco/API:** datas civis reais/fuso, revisão de contexto, cursor/fingerprint do
universo e cobertura temporal explícita. Orçamento técnico não pode truncar fontes.
**Dupla contagem:** fato futuro fica fora da base e entra no fluxo uma vez; vencido
continua com sua data original e pressão em B, sem segunda obrigação.
**Casos-limite/testes:** fevereiro/ano bissexto, virada do dia durante espera,
fuso alterado, salário posterior ao gasto, corte histórico (M3-01/05/11/16).
**Dependências:** D01/D06/D07. Prazos de metas/projetos além de H não são proibidos,
mas a aplicação não comprova a viabilidade financeira completa desses prazos.

## D06 — Receitas estimadas e desconhecidos

**Problema:** D confirmado não é recebimento; custo desconhecido não é zero.
**A (recomendada):** conservador sem receitas ainda não recebidas; estimado
separado com premissas explícitas. Saída usa D ou, na falta, V qualificado;
sem valor/data/representação, resultado incompleto e nenhuma sugestão executável.
Receita vencida só ganha nova data mediante hipótese explícita do cenário.
**B:** incluir toda receita pelo vencimento; pode financiar reserva fictícia.
**C:** probabilidades automáticas de recebimento; falsa precisão sem dados/contrato.

**Justificativa:** A concretiza a direção P4-06 sem esconder riscos nos totais.
**UX:** subtotal conhecido, contagem/motivos de lacunas e comparação de cenários,
sem pintar estimativa como garantia. Revisão não desaparece por pagar uma fatura.
**Banco/API:** valor e qualidade separados, lista de dependências, flags de
completude da avaliação e da página. Hipóteses editadas exigem nova revisão.
**Dupla contagem:** mesmas identidades nos dois cenários; receita recebida passa
à base e sai da lista futura, sem ser adicionada novamente.
**Casos-limite/testes:** V=0 distinto de null, despesas desconhecidas, LF-02
invalidado, evidência posteriormente corrigida e completude recusada (M3-02/06/17).
**Dependências:** D01/D05 e adaptadores S4-A/Central/S2/S3 existentes, sem mudar writers.

## D07 — Compra à vista e parcelada

**Problema:** parcela pequena ou limite de cartão não prova capacidade de pagar.
**A (recomendada):** total/entrada/custos/agenda explícitos, centavos exatos e
hipótese de ciclo de cartão; validar o percurso até a última parcela dentro de H.
**B:** dividir preço pelo número de meses sem taxas/ciclo; omite custos e datas.
**C:** cotação automática de crédito/rentabilidade; exige serviço/contrato fora da M3.

**Justificativa:** A simula o que se sabe sem contratar compra ou financiamento.
**UX:** dois cenários, premissas de juros/ciclo visíveis, resultado parcial quando
datas/custos faltam. Confirmar simulação não é confirmar compra no cartão.
**Banco/API:** intenção/scenario IDs próprios, parcelas virtuais com soma exata,
nenhum ID de compra/fatura definitivo e nenhuma chamada ao writer S2.
**Dupla contagem:** promoção/vínculo à compra real substitui os fluxos hipotéticos;
não mantém simulação e dívida real simultaneamente no cenário principal.
**Casos-limite/testes:**10000centavos/3, entrada, taxas desconhecidas, mudança de
ciclo, última parcela fora de H, refund da compra posteriormente vinculada (M3-11/12).
**Dependências:** D05/D06/D08; compra no débito e no crédito não têm a mesma data de caixa.

## D08 — Conversão em meta e ausência de circularidade

**Problema:** sugestão de contribuição pode criar o próprio dinheiro que a financia.
**A (recomendada):** orçamento B congelado por rodada, sem sugestões como entrada;
conversão explícita e idempotente de intenção em meta com relação estável. Meta
sozinha não ativa saída; promoção de custo é ação separada e referenciada.
**B:** reajustar automaticamente contribuição e compra até convergir; pode oscilar
e esconde precedência. **C:** duplicar intenção como meta/custo sem relação;
mais simples tecnicamente, permite dupla contagem.

**Justificativa:** A permite explicar/reproduzir a decisão com o mesmo universo.
**UX:** comparar antes/depois, indicar que novo dado exige nova rodada; nenhuma
conversão executa transferência ou compra, nem troca UUID de pedido incerto.
**Banco/API:** vínculo único da conversão, versão do plano, UUID/recibo, replay
idêntico e conflito de payload divergente; sem novo dispatcher financeiro.
**Dupla contagem:** sugestão não entra em caixa nem se soma ao alvo como aporte;
origem de intenção permanece única entre projeto, meta e simulação.
**Casos-limite/testes:** duplo clique, perda de resposta após COMMIT, conversão
simultânea, mudança de preço/meta e replay após nova revisão (M3-09/12/13/15).
**Dependências:** D01–D07; a simulação não altera automaticamente reservas existentes.

## D09 — Despesa em múltiplos projetos

**Problema:** uma compra pode ser relevante para mais de um projeto, sem custar duas vezes.
**A (recomendada):** um projeto computável por fato econômico; tags em outros
são informativas e excluídas de totais financeiros desses projetos.
**B:** rateio explícito por centavos com soma limitada à capacidade; mais flexível,
exige contrato novo de distribuição, revisões e refunds proporcionais.
**C:** total integral em cada projeto; útil como tag, incorreto como agregado financeiro.

**Justificativa:** A dá orçamento/progresso explicável sem rateio implícito.
**UX:** distinguir “custo deste projeto” de “relacionado”; mover classificação
exige confirmação e trilha. Um vínculo M1 existente pode coexistir como contexto.
**Banco/API:** atribuição computável exclusiva por raiz financeira efetiva,
versionamento e referências compostas por espaço, tags sem valor próprio.
**Dupla contagem:** exclusividade de custo de projeto não substitui ocupação
M1/Central; despesa pode atender obrigação e classificar projeto sem segunda saída.
**Casos-limite/testes:** descrições/valores iguais legítimos, disputa simultânea,
substituto, devolução parcial e cadeia ambígua (M3-03/14/17).
**Dependências:** D10; compartilhamento por rateio segue pendente se A for aprovada.

## D10 — Orçamento, previsto, realizado e necessidade

**Problema:** teto de evento, custo previsto e dinheiro faltante não são equivalentes.
**A (recomendada):** orçamento versionado por projeto; itens planejados, consumo
real bruto/líquido e financiamento em painéis separados. Projeto nasce cenário
desligado; promoção explícita por referência. Sem CRUD geral de orçamento mensal.
**B:** orçamento total como compromisso de caixa imediato; distorce datas e duplica
custos. **C:** implementar também S4-C geral/rollover na M3; amplia decisões e escopo.

**Justificativa:** A entrega eventos/projetos sem alterar a direção P4-07 (consumo
integral na compra; sem rollover automático). Saldo de teto não prova dinheiro necessário.
**UX:** casamento/viagem mostram teto, previstos não substituídos, realizado,
reservado e lacunas; alterar teto não apaga excesso anterior. Replanejar é neutro.
**Banco/API:** revisões de teto/itens, item→obrigação/fato, trilha e promoção
idempotente. Totais derivados, nunca valor editável de saldo/progresso.
**Dupla contagem:** pagamento de fatura não é custo, parcela não repete consumo,
item ligado a avulsa/recorrência não gera outra previsão independente.
**Casos-limite/testes:** refund real no mês seguinte, correção retroativa, item
desconhecido, orçamento aumentado/diminuído e item parcialmente realizado (M3-14/17/18).
**Dependências:** D05–D09/D11; orçamento geral e contratos de hábitos continuam futuros.

## D11 — Metas e financiamento de projetos

**Problema:** uma meta compartilhada pode fazer dois eventos acreditarem que têm os mesmos recursos.
**A (recomendada):** meta financia um projeto ativo ou nenhum; um projeto aceita
várias metas. Reservas com destino explícito cobrem fluxos uma vez, dentro do
valor reservado e do custo residual. Troca de vínculo tem vigência/histórico.
**B:** meta compartilhada com rateio por centavos e limites; requer divisão de
reservas/provas/estornos, maior complexidade. **C:** vínculos livres computáveis;
permite capacidade financeira duplicada.

**Justificativa:** A separa organização de caixa e dispensa soma de alvos como custo.
**UX:** saldo reservado e parcela destinada visíveis; tags em outros projetos
não afirmam financiamento. Mover meta não reescreve despesas históricas do projeto.
**Banco/API:** referência de financiamento com revisão; cobertura de fluxo é
exclusiva/capada e distingue consumo hipotético de baixa real de reserva.
**Dupla contagem:** não somar meta+reserva+aporte+item como recursos independentes;
nem cobrar reserva e saída coberta duas vezes na disponibilidade.
**Casos-limite/testes:** duas destinações concorrentes, cancelamento de evento,
reserva maior que custo, refund e destino fora do conjunto líquido (M3-07/10/13/14).
**Dependências:** D01/D04/D09/D10; rateio futuro depende de nova aprovação.

## Decisões correlatas e sequência de aprovação

D12 (conforto/acessibilidade) orienta os fluxos; homologação humana continua
pendente. D13 só tem o subconjunto de lembretes internos aprovado; gamificação
não entra. D14–D16 e D20 não autorizam PWA, overlay, armazenamento offline ou
notificações externas. D17-A/D18-A/D19-A foram aprovadas para Central e não são
reabertas por este pacote. As20 entradas originais permanecem rastreáveis.

P4-06/P4-07 são bases preliminares; D01/D05/D06/D10 detalham propostas novas.
P4-08 não está aprovado por esta redação. Autorizar D01–D11 funcionalmente
permitirá fechar contratos técnicos antes da implementação autorizada, na
mesma futura macroentrega, sem pedir aprovação por cada função interna.
Qualquer opção B/C altera as dependências indicadas e exige conciliação do
pacote antes de codificar a parte afetada.
