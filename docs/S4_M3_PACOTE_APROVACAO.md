# M3 — pacote funcional para aprovação

03/11/2026, Fortaleza. Proposta original; **aprovada funcionalmente em04/11/2026**
com os cinco esclarecimentos abaixo. Implementação local integrada autorizada
pelo proprietário, sem push/PR/merge/deploy, banco remoto, serviços pagos ou M4.

## Aprovação expressa —04/11/2026

“Aprovo funcionalmente o pacote recomendado D01-A–D11-A para a M3”.
Os esclarecimentos vinculantes complementam as cláusulas originais:

1. D01/D06: distribuível executável é conservador; planejamento exploratório
   pode sugerir com receitas futuras qualificadas, identificando condição e
   ausência de cobertura conservadora. Sugestão condicionada não cria reserva
   executável automaticamente. O servidor revalida cobertura conservadora na
   operação apropriada, mesmo que uma sugestão estimada tenha sido consultada.
2. D04: reservas virtuais podem coexistir na mesma conta, sem transferência.
   Transferência própria efetiva é prova auxiliar, não aumenta automaticamente
   reserva, saldo ou progresso. Sugerido/reservado/comprovado são distintos.
3. D07/D10: consumo econômico integral e caixa parcelado permanecem separados;
   nunca deduzir compra integral e suas parcelas na mesma projeção de caixa.
   Agenda S2 é autoritativa para compras/faturas reais.
4. D10: orçamento de projeto nesta M3; orçamento mensal geral por categoria e
   rollover automático permanecem no roadmap futuro, fora desta implementação,
   sem serem descartados do produto.
5. D01/D04/D11: reserva/obrigação correspondente oneram disponibilidade uma vez;
   liberação hipotética de cenário não altera reserva persistida. Liberação ou
   consumo real exigem operação apropriada e evidência válida.

Esclarecimento1 amplia explicitamente a leitura exploratória da proposta inicial,
que vedava sugestão executável sem cobertura, mas não contratava sugestão estimada.
Não há conflito com a segurança de reservas: exploração condicionada e execução
conservadora são caminhos distintos. Os demais esclarecimentos ratificam A.
O texto original abaixo preserva a elaboração e as recomendações, sucedido por
esta aprovação; referências a decisão pendente são históricas, não reabrem D01–D11.
Branch documental `docs/s4-m3-pacote-aprovacao`. Base incorporada:
`ac82ffc7424518571d348832ed0d54248520924e` (merge PR20).
O PR20 incorporou `1cb9e81a5adc48c09e8f8f3bb0e0494d7cb0cd68`, em
04/11/2026 01:11:53 UTC, equivalente a03/11/2026 22:11:53−03.
Main local atualizada exclusivamente por fast-forward; branch histórica
`feat/s4a-central-contas` preservada no head incorporado. Há42 migrations
rastreadas. Nesta preparação não houve instalação, reset ou nova suíte de produto.
Docker respondeu sem containers; volume `supabase_db_financeiro-s0-test` preservado.

## 1. Deliberação única e precedência

Este pacote reúne [decisões D01–D11](S4_M3_MATRIZ_DECISOES.md),
[arquitetura e fluxos](S4_M3_ARQUITETURA_PROPOSTA.md) e
[exemplos e aceites](S4_M3_CRITERIOS_E_EXEMPLOS.md).
Recomendação: aprovar conjuntamente as alternativas **D01-A a D11-A**, com
as regras deste contrato; exceções podem ser indicadas por ID. Ausência de
resposta não aprova nada. Aprovação funcional não equivale a autorização de
publicação, banco remoto ou implementação nesta rodada documental.

Fontes de verdade: PRD/arquitetura/roadmap em `specs/`,
[registro S4](S4_REGISTRO_DECISOES.md),
[fronteira S4-A §11](S4_A_CONTRATO_RECORRENCIAS.md),
[contrato Central](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md) e
[auditoria Central](CENTRAL_CONTAS_AUDITORIA_INDEPENDENTE.md).
[Feedback original](FEEDBACK_STAKEHOLDER_20261028.md) e
[roadmap](PLANO_MACROENTREGAS_POS_M1.md) permanecem históricos e preservados.

S4-A significa recorrências; **S4-B significa projeção**. M3 é a macroentrega
de produto que integra projeção, metas, compras e projetos. Não renomeia S4-C/D
históricas nem os marcos M0–M6 do roadmap v1.0. Os planos históricos
`S4_PLANO_PRELIMINAR.md`/`S4_ANALISE_DECISOES.md` usavam A/B em outra ordem.
P4-06 e P4-07 têm diretrizes preliminares aprovadas; suas recomendações detalhadas
não viram contrato por citação. Não foi encontrado contrato S4-B detalhado
independente já aprovado. Este pacote propõe preenchê-lo, sem substituir S4-A.
D01–D11 abaixo pertencem ao feedback da stakeholder, não às A-DC da S4-A.

## 2. Escopo de uma macroentrega futura

| Módulo | Entrega proposta | Fronteira |
| --- | --- | --- |
| Projeção S4-B | Caixa por corte, curvas conservadora/estimada, mínimo intermediário, cobertura e explicação por origem | Leitura; não altera o saldo nem a agenda S2 |
| Metas | Alvo/prazo/peso, sugestão mensal exata, reserva virtual e provas auxiliares | Nenhum aporte bancário automático |
| Compra planejada | Simulação à vista/parcelada, primeira data viável e premissas | Não registra compra nem dívida |
| Projetos/eventos | Orçamento versionado, itens, metas vinculadas, previsto/realizado e promoção explícita de intenções | Associação por referência, nunca cópia de fatos |

Orçamento da M3 é **do projeto/evento**. CRUD geral de tetos mensais por categoria,
rollover e hábitos não entram automaticamente; dependem de contrato próprio.
A visão de consumo por categoria pode explicar custos do projeto, respeitando
P4-07: compra integral na data do consumo, parcelas somente no caixa, sem rollover.
Sem rentabilidade presumida, investimento automático, PWA, push ou gamificação.

## 3. Grandezas e invariantes propostos

| Grandeza | Autoridade / significado | Nunca significa |
| --- | --- | --- |
| Saldo real C(B) | Diário efetivo por conta até corte civil B | Soma de previsões ou limite de cartão |
| Projeção P(t) | Base real mais fluxos futuros representados uma vez | Saldo já disponível ou promessa de renda |
| Disponibilidade A(t) | Projeção menos margem e reservas remanescentes no escopo | Novo dinheiro ou saldo contábil |
| Reserva R(t) | Destinação virtual rastreável de liquidez existente | Transferência, despesa ou garantia de custódia |
| Aporte comprovado | Referência a transferência própria efetiva, com valor e cadeia válidos | Renda nova ou prova de saldo ainda guardado |
| Consumo de cartão | Compra efetiva bruta/líquida segundo S2 | Pagamento de fatura |
| Fatura | Agenda/passivo S2 remanescente | Segundo consumo da mesma compra |
| Recorrência/avulsa | Intenção/obrigação V/D/E e referências M1/Central | Dinheiro postado pelo vencimento |
| Compra simulada | Fluxos hipotéticos identificados no cenário | Compra real S2 |
| Projeto | Contexto de orçamento, fontes e custos por identidade | Conta bancária ou dívida sintética |

1. Centavos inteiros assinados nos cálculos; dinheiro textual canônico em JSON.
   Somatórios intermediários exatos; overflow recusado. Percentuais são frações
   de inteiros, nunca dinheiro em float. Zero, null e ausente são distintos.
2. Origem canônica e relações comprovadas definem substituição; não há
   deduplicação por texto, valor, categoria ou proximidade de data.
3. Projeção não soma `projected_cash_minor` S2 a outro total S4. Lê os componentes
   necessários e explica cada representação. D18-A continua proibindo total
   heterogêneo na Central; M3 terá indicador separado com semântica própria.
4. Uma unidade de saída de caixa aparece uma vez; consumo e caixa têm visões
   diferentes. Pagamento de fatura reduz caixa/passivo, não cria outro consumo.
5. Reservar/sugerir/vincular projeto não escreve no diário. Nenhum comando M3
   chama writers S0–S3; nenhuma associação M3 contorna exclusividade M1×avulsas.
6. Correção, refund ou undo recompõem as leituras pela autoridade original;
   trilhas/recibos permanecem. Substituição de prova exige associação explícita,
   nunca adoção automática de descendente ou exclusão da prova histórica.
7. Um total só é completo para escopo, corte, horizonte e cenário declarados.
   Valores desconhecidos não viram zero. Sobreposição não resolvida invalida a
   disponibilidade demonstrável, em vez de produzir número aparentemente exato.
8. Writers antigos nunca são bloqueados para preservar reservas ou projeções.
   Gasto posterior pode deixar reserva sem cobertura; isso gera revisão, não
   compensação, redistribuição automática ou recusa de gasto financeiro legítimo.

## 4. Corte, horizonte, cenários e representação

### 4.1. Datas e escopo — D05-A/D06-A

Padrão proposto: corte B no dia financeiro do contexto pessoal, horizonte90dias,
máximo12meses civis. São escolhas novas para S4-B, não herança automática do
calendário S4-A. Corte histórico é permitido com condições atuais recompostas
e fatos efetivos até B, conforme AJ-02; não promete visão “como se sabia em B”.
Reservas/metas históricas exigem eventos próprios válidos no corte, sem backdating
de ações. Misturar corte histórico e preferência atual deve ser explicitamente
rotulado; não oferecer sugestão mensal executável em um corte histórico.

Base inclui fatos efetivos até o final civil de B. Fluxos posteriores vão até H
inclusivo. Pendências vencidas ainda devidas entram como pressão imediata em B,
com vencimento original preservado. Virada do dia/fuso invalida prévia executável.
Dentro de um dia futuro, calcular também o ponto após saídas e antes de entradas
previstas: um líquido diário positivo não prova disponibilidade intradiária.
Isso é hipótese conservadora de ordenação, não horário bancário garantido.

Escopo de liquidez é um conjunto explicitamente escolhido de contas de ativos
próprias, em BRL. Não presumir investimentos liquidáveis, incluir cartão como
ativo ou somar patrimônios sem liquidez. Conta arquivada com saldo exige decisão
visível de inclusão; seu arquivamento não faz o dinheiro desaparecer.
Obrigação sem conta de pagamento provada onera o conjunto conservadoramente;
não atribuir silenciosamente à conta preferida. Recorte por conta mostra parcela
não alocada e não afirma completude dessa conta. Exclusão de conta não exclui
automaticamente obrigações do espaço: hipóteses de financiamento externo precisam
de referência explícita e ficam fora da disponibilidade demonstrada daquele conjunto.

Conservador não adiciona qualquer receita ainda não recebida, mesmo que D seja
conhecido. Estimado adiciona receitas futuras com valor/data e qualificação
explícitos. Receita vencida exige nova data esperada confirmada no cenário;
nunca é transferida automaticamente para hoje. Despesas usam D quando conhecido;
senão V estimado qualificado; sem ambos, cobertura incompleta nos dois cenários.
Configuração pendente, revisão de evidência ou incerteza de data não são omitidas.

### 4.2. Substituição por fontes efetivas

| Situação | Tratamento proposto |
| --- | --- |
| Despesa bancária parcialmente atendida até B | Base já contém o pagamento; só resíduo elegível D−E (ou estimativa qualificada), sem nova dedução do pagamento |
| Fato S0 com data futura | Fora da base B; um fluxo futuro, separando receita excluída no conservador. Vínculo exato suprime a parcela correspondente da previsão, sem tratá-lo como E antecipado |
| Compra S2 já vinculada | Agenda de parcelas/faturas substitui a parcela representada da intenção; compra não vira débito bancário na data de consumo |
| Intenção de cartão ainda sem compra | Exige hipótese explícita de data de compra/cartão/parcelamento/custos e ciclo aplicável. Vencimento da recorrência não prova data da compra; sem hipótese, pressão de caixa não demonstrável |
| Fatura paga parcialmente | Somente restante S2; pagamento efetivo já está na base. Crédito segue aplicações S2, nunca receita bancária inferida |
| Refund ou encerramento LF-02 | Reavaliar conjunto completo de alocações/provas e agenda S2; encerramento de obrigação não apaga parcelas ou cria crédito bancário por si só |
| Importação confirmada | Ler fato econômico do ledger, não FITID/claim como novo fluxo |
| Projeto ou compra promovida | Referência de substituição liga intenção ao compromisso/fato; não manter cópia ativa dos mesmos fluxos |

Representação parcial tem valor, identidade e justificativa; não é fusão de totais.
Passivo legado S0 não ganha agenda S2 fictícia por existir no diário. Fato futuro
de pagamento só substitui uma obrigação quando a referência e a semântica
comprovam essa representação; não associar por similaridade nem assumir que
todo movimento em passivo é pagamento de uma fatura S2.
Se uma compra só cobre parte de D, preservar o resíduo ainda não representado;
uma compra com valor maior não libera dinheiro fictício. Se vínculos disponíveis
não bastarem para uma decomposição inequívoca, retornar revisão/incompletude.
Consumo bruto/líquido, capacidade de evidência e saída na fatura são grandezas
distintas; não derivar agenda de caixa somente de E líquido.

## 5. Disponibilidade, reservas e distribuição — D01-A a D04-A

Para cada ponto t do horizonte completo, na mesma unidade monetária:

```text
P_conservador(t) = C(B) − saídas futuras pertinentes (inclusive pressão vencida)
                  − transferências futuras para fora do conjunto líquido
P_estimado(t) = P_conservador(t) + receitas previstas elegíveis
                + transferências futuras elegíveis de entrada no conjunto
A(t) = P_conservador(t) − margem(t) − reservas_remanescentes(t)
B_distribuível = max(0, mínimo de A(t), incluindo pressão vencida em B)
```

Transferência interna ao conjunto soma zero; transferência para fora reduz
liquidez, mas não é despesa. Entrada futura de fora do conjunto não entra no
conservador enquanto não efetiva; no estimado é transferência, nunca renda.
Na fórmula, “saídas” exclui as transferências já discriminadas na linha seguinte;
os fluxos são disjuntos por identidade. Saldos negativos reais e dívidas não
ganham clamp: apenas o orçamento de sugestão usa max(0,...).
Sem margem explicitamente escolhida, cobertura financeira completa ou reservas
reconciliadas, **B_distribuível é indeterminado**, não zero nem saldo integral.
Proposta inicial de margem: valor absoluto constante escolhido pelo usuário,
zero somente por confirmação explícita; não impor percentual financeiro universal.

Reserva exige conta-fonte, meta e histórico. Seu aumento valida saldo positivo,
reservas existentes e disponibilidade conservadora sob revisão. Distribuição
mensal é sugestão; aceitá-la cria somente reservas virtuais após nova prévia.
Um plano contém a revisão do universo inteiro e expira com mudança material.
Não acumular sugestões mensais antigas como compromissos automáticos.

**Evitar dupla indisponibilidade:** reserva sem destinação mantém sua cobertura
integral; reserva explicitamente destinada a um fluxo planejado deixa de onerar
A(t) na medida em que esse mesmo fluxo já reduz P(t). A cobertura por referência
tem teto no menor entre reserva e saída residual; uma unidade de reserva não
cobre dois fluxos. Essa liberação é apenas hipotética na curva. A reserva real
continua até consumo/liberação explícita apoiada em fato válido. Não somar reserva
e despesa coberta como dois compromissos independentes. Referência ambígua bloqueia
a disponibilidade demonstrável; não elimina obrigações da curva.

Meta tem nome, alvo positivo, prazo opcional, peso inteiro1–1000, mínimo por
rodada e máximo opcionais. Pausada/atingida não recebe sugestão. O teto efetivo
é o menor entre máximo da rodada e alvo ainda não reservado, nunca negativo.
Progresso principal é reserva líquida atribuída; prova de aporte é painel
separado não somável. Alvo reduzido abaixo da reserva mostra excesso e exige
decisão explícita de liberação; não apaga valores/provas nem realoca sozinho.

Distribuição: retirar mínimos admissíveis; se a soma exceder B ou algum mínimo
exceder seu teto, informar plano inviável sem reservar parcialmente. Distribuir
o restante proporcionalmente aos pesos entre metas com capacidade; fixar tetos
alcançados e repetir. Na rodada sem saturação, usar piso racional e maiores
restos; empate por UUID estável da meta em ordem binária crescente. Nenhum
desempate usa ordem visual ou data de resposta. Limite da rodada é aplicado antes
de distribuir centavos. Soma das sugestões mais residual explícito = B.
Se todos os tetos forem atingidos, residual fica não distribuído: “sem sobra”
significa não perder centavos, não inventar destinação ou exceder um alvo.

Prova inicial de aporte: transferência própria efetiva explicitamente vinculada,
sem obrigar conta exclusiva por meta; uma prova não atende duas metas. É evidência
auxiliar de destinação, **não aumenta automaticamente reserva ou patrimônio**.
Receita, autodeclaração e despesa não são prova de aporte de acumulação nesta
proposta inicial. Autodeclaração pode ser anotação claramente não comprovada.
Prova perde validade após correção/undo; gasto posterior pode reduzir cobertura
mesmo sem invalidar transferência histórica. Não afirmar custódia atual pelo
histórico de aportes. Não reutilizar ocupação M1×avulsas como reserva de dinheiro.

## 6. Compras e projetos — D07-A a D11-A

Compra à vista tem custo total e data candidata. Parcelada exige entrada,
número de parcelas, custos/juros totais informados e agenda de vencimentos
explicada pelo ciclo ou datas explícitas. Não estimar juros ausentes nem usar
limite de crédito como caixa. Soma exata de entrada/parcelas/custos tem de
coincidir com total informado; centavos residuais nas primeiras parcelas.
Avaliar cada candidata inserindo fluxos hipotéticos e verificando A(t) em todo
o horizonte restante, inclusive após a última parcela. Se alguma parcela exceder
H, mostrar “avaliação parcial”, sem data viável comprovada. Não encontrar data
até H não significa impossibilidade permanente. Cenários sempre separados.

Converter intenção em meta exige confirmação; relação estável e idempotente
impede duplicar a intenção como custo ao mesmo tempo que se cria meta. Sugestão
usa orçamento B congelado, anterior às próprias sugestões; simulação de uma
compra não retroalimenta a rodada que a financia. Comparar rodadas é explícito.

Projeto tem nome, período, orçamento-teto versionado, itens/categorias planejados
e relações para metas e fatos. Orçamento não é previsão nem valor reservado.
Cada despesa efetiva pertence a **um projeto computável** inicialmente; pode ter
tags informativas em outros sem entrar nos seus totais. Rateio financeiro entre
projetos é alternativa não recomendada nesta versão, não inferido de vínculos.
Uma meta pode financiar um projeto ativo ou nenhum; projeto pode ter várias
metas. Valor de meta não é adicionado ao custo do projeto. Troca de projeto
tem vigência e trilha; não reescreve referências históricas silenciosamente.

Custos realizados usam fatos efetivos: compra integral na data de consumo;
refund real ajusta na sua data, correção de erro recompõe a original; pagamento
de fatura e transferência não são custo. Mostrar bruto, devoluções e líquido.
Custo ainda previsto considera apenas itens não substituídos por fatos, com
desconhecidos explícitos. Necessidade de financiamento vem dos custos pertinentes
e reservas destinadas, não simplesmente orçamento menos consumo.
Projeto/cenário nasce desligado da projeção principal. Promoção explícita cria
intenção de planejamento referenciada ou aponta obrigação já existente, nunca
compra/lançamento real automático. Sem duplicar item, obrigação e fatura.

## 7. Gate e pedido de aprovação

| Gate desta etapa documental | Estado |
| --- | --- |
| Base pós-PR20 e inventário | Confirmados por Git/GitHub;42 arquivos SQL, sem nova execução PostgreSQL |
| Especificação integrada | Proposta consolidada nos quatro documentos |
| Decisões D01–D11 | PENDENTES de deliberação conjunta |
| Implementação M3 | BLOQUEADA até aprovação funcional e autorização de execução |
| Homologação/escala/aceites M3 | NE; exemplos não são testes do produto |

Pedido único: **aprovar D01-A–D11-A e as invariantes/limites deste pacote,
ou listar os IDs e cláusulas a ajustar**. Reservas, prova de aporte, cobertura
de obrigações, prazo de avaliação e vínculo de projetos precisam de aprovação
explícita; nenhuma recomendação aqui modifica contratos implementados.
Os87 aceites históricos S4-A continuam NE; a nova matriz M3 é independente.
