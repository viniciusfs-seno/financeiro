# Feedback da stakeholder — descoberta de produto

## Deliberação posterior — Central de Contas

O proprietário aprovou expressamente o pacote recomendado de
[CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md):
D17-A avulsa expense independente; D18-A identidades por fonte e ausência de total
heterogêneo; D19/D13-A lembretes internos ativos/3dias, visto/adiamento por situação,
silêncio por tipo e sem expurgo automático. Somente esse recorte está aprovado.
As seis propostas, vinte decisões originais e alternativas abaixo são preservadas
como registro da descoberta; D13 permanece parcial, D20 e demais decisões abertas.
Nenhuma funcionalidade M3/M4 ou canal externo decorre dessa deliberação.


Referência do feedback:28/10/2026; formalização:31/10/2026.
**PROPOSTAS DE DESCOBERTA — SEM APROVAÇÃO FUNCIONAL OU AUTORIZAÇÃO DE IMPLEMENTAÇÃO.**

F01–F06 abaixo são identificados como **FB-F01–FB-F06**, para não confundir com
as tabelas físicas F01–F13 da S4-A. São necessidades recebidas e hipóteses a
validar, não alterações dos20 aceites funcionais existentes. O roadmap sugerido
está em [PLANO_MACROENTREGAS_POS_M1.md](PLANO_MACROENTREGAS_POS_M1.md).

## Fronteiras comuns

Ledger/agenda S0–S3 continuam únicos para saldo, consumo, dívida de cartão e
caixa. S4-A fornece intenções, D declarado e evidências derivadas, não dinheiro
novo. Orçamento, previsão, reserva virtual, sugestão e aporte comprovado devem
ter nomes/estados diferentes. Desconhecido não vale zero; vencimento não é
pagamento; transferência própria não é despesa nem receita; fatura paga não é
segundo consumo. Correções/refunds/undo exigem reavaliação de referências.

Valores e distribuições serão exatos em centavos inteiros/BigInt/numeric,
inclusive agregados grandes; pesos podem ser representados por razões inteiras,
sem transformar dinheiro em float. Toda proposta terá versão, data-base, fuso,
premissas, cobertura, autoria e revisão; consultar/simular não posta fatos.
Nenhuma feature nova recebe automaticamente RPC, tabela ou permissão de escrita.

## FB-F01 — objetivos mensais dinâmicos

**História:** como pessoa com várias prioridades, quero comparar uma sugestão
mensal de destinação para meus objetivos sem confundi-la com dinheiro transferido.

**Exemplo fictício:** distribuível conhecido R$100,01, pesos3 e2, sem limites
ativos: proposta R$60,01 eR$40,00. Se o primeiro objetivo precisa somente R$50,
o limite de saldo-alvo deve ser respeitado e a proposta recalculada. Se ambos
atingiram o alvo, não se inventa outro destino ou aporte para consumir a sobra.

**Reutilizar:** dinheiro/datas de packages/domain, contas/saldos S1 e projeção
futura alimentada por S2/S4-A. Não existe hoje motor de metas ponderadas nem
pool de reservas comprovado. **Necessário:** objetivos e versões (nome, alvo,
prazo, peso, mínimo/máximo), propostas mensais, disponibilidade explicável,
reservas virtuais e referências auditáveis de aportes; são conceitos, não schema.

**Regras financeiras obrigatórias:** sugestão não muda saldo; reserva não é
despesa; aporte só é comprovado por evidência elegível segundo contrato próprio.
Uma transferência pode ser relevante, mas a elegibilidade de metas não herda a
restrição de evidências S4-A a income/expense. Não reutilizar F08 como alocador
genérico para metas. Não somar a mesma reserva ou o mesmo aporte várias vezes.

**Padrão conservador proposto:** distribuível calculado depois de obrigações,
margem e reservas já comprometidas, com escopo de liquidez explícito. Dados
insuficientes → sugestão não demonstrável; distribuível conhecido<=0 → nenhuma
nova destinação positiva. Não impor margem0 quando ela não foi configurada.
Considerar somente objetivos ativos/não atingidos; pesos nulos/todos zero pedem
revisão, sem divisão por zero ou distribuição igual presumida.

Algoritmo candidato: quocientes inteiros de B×peso/somaPesos; centavos residuais
por maiores restos, desempate estável documentado. Recalcular ao atingir máximos
ou alvo; preservar a identidade soma(destinações)+nãoDestinado=B. Mínimos cuja
soma excede B produzem incompatibilidade explícita, não dinheiro adicional.
“Ausência de sobra positiva” precisa ser esclarecida: pode significar orçamento
distribuível<=0, não obrigação de gastar todo residual quando há tetos.

**Opções UX:** escala de prioridade, comparador de propostas, ajuste manual e
explicação de mínimos/tetos. Replanejamento mantém propostas anteriores e aportes;
alterar um alvo não reescreve o dinheiro já movimentado.

**Decisões abertas:** D01 fórmula de distribuível/margem/contas líquidas; D02
pesos e desempate; D03 mínimos incompatíveis, máximos e residual sem destino;
D04 prova de aporte, ocupação entre metas/reservas e progresso versus alvo/prazo.

**Aceites futuros NE:** FB-F01-A01 reproduz10001→6001+4000; A02 verifica B0,
Bnegativo, desconhecido, todos pesos0 e metas atingidas; A03 testa caps/mínimos
inviáveis e somas acima de MAX_SAFE_INTEGER; A04 replaneja sem alterar diário,
reserva ou aporte anterior e recusa dupla contagem entre objetivos.

## FB-F02 — prever quando um gasto será viável

**História:** quero informar um gasto e comparar datas projetadas de viabilidade,
entendendo quais receitas, compromissos e incertezas sustentam cada cenário.

**Exemplo fictício:** saldo R$1000, obrigações R$600 e margem R$200 deixam R$200
na hipótese simplificada, sem reservas. Compra R$300 não cabe hoje. Receita
estimada R$400 em10/11 pode mudar o cenário estimado nessa data, se nenhum outro
fluxo o impedir; isso não garante a data nem altera a previsão conservadora.

**Reutilizar:** saldo/data-base S1, faturas/créditos S2, ocorrências/evidências
M1 e fuso pessoal. **Necessário:** motor de projeção S4-B, intenção de compra,
cenários versionados, índices de cobertura e busca temporal; nada disso é
fornecido integralmente por Q03. Horizonte da projeção é decisão própria, não
herança automática do limite90dias/12meses do calendário S4-A.

**Regras financeiras obrigatórias:** deduplicar fato bancário já no saldo,
resíduo da recorrência e obrigação de fatura. Uma assinatura40 já na fatura300
não acrescenta outra saída40. Reserva e meta não podem consumir duas vezes o
mesmo dinheiro. Compra simulada não cria compra S2, despesa, dívida ou aporte.

**Padrão conservador proposto:** margem exigida e despesas obrigatórias em cada
ponto futuro relevante, não apenas na data da compra. Receita estimada só no
cenário que a inclui explicitamente. Obrigação relevante desconhecida impede
afirmar viabilidade conservadora completa; não preenchê-la com zero. Resultado:
data candidata, não demonstrável com dados atuais ou não encontrada no horizonte,
com hipóteses e incompletudes. Nenhuma data garantida ou promessa de renda futura.

Parcelamento exige entrada, parcelas, custo total e regra de ciclo conhecidos;
não presumir juros0 ou capacidade de crédito. Usar S2 como referência de agenda,
sem criar transações. Reserva de metas e contribuição apenas sugerida não são
idênticas: evitar ciclo automático em que a projeção aumenta a meta e a meta
volta a reduzir a mesma projeção sem política declarada.

**Opções UX:** comparar compra única/parcelada, mostrar o gargalo por data,
editar premissas e escolher “converter em objetivo”. Conversão é ação confirmada
e idempotente de metadados, sem executar compra ou reaproveitar confirmação antiga.

**Decisões abertas:** D05 horizonte, critério de segurança ao longo do tempo e
contas elegíveis; D06 receitas estimadas/despesas desconhecidas/cenários; D07
parcelamento e custos; D08 conversão em meta e precedência das reservas/metas.

**Aceites futuros NE:** FB-F02-A01 compara data-base e os dois cenários; A02
retorna indeterminação para obrigação desconhecida e mantém V0 distinto; A03
testa fatura parcialmente paga/recorrência representada sem dupla saída; A04
simula parcelas e converte intenção uma vez, com diário/faturas inalterados.

## FB-F03 — eventos e projetos financeiros

**História:** ao planejar viagem, casamento, mudança ou reforma, quero reunir
orçamento, custos, metas e fatos relacionados sem criar outra contabilidade.

**Exemplo fictício:** viagem com orçamento R$6000 e gasto efetivo R$1500 pode
mostrar25% do orçamento consumido. Isso não prova que faltam exatamente R$4500
de financiamento: custos ainda desconhecidos e reservas/progresso precisam ser
explicados separadamente.

**Reutilizar:** categorias, fatos e correções S1/S2/S3, referências S4-A e metas
futuras. **Necessário:** projeto com nome/período, orçamento versionado, categorias
de custo, receitas/despesas planejadas, vínculos de metas e referências de fatos.
Progresso de consumo, necessidade restante e financiamento são métricas distintas.

**Regras financeiras obrigatórias:** associar fato não o copia nem o posta;
orçamento não é saldo; reserva não é gasto; refund/correção reavaliam a visão.
Um fato já vinculado à recorrência pode ser referência de contexto do projeto,
mas não uma segunda saída na projeção. Não usar pagamento de fatura como segunda
despesa de projeto além da compra correspondente.

**Padrão conservador proposto:** referência exclusiva para cômputo em um projeto,
até decisão de rateio; tags informativas não somam novas parcelas. É recomendação,
não regra aprovada. Alternativas: frações explícitas somando<=capacidade, ou
múltiplas etiquetas sem soma financeira entre projetos. Não herdar nem ampliar
automaticamente N→1 da S4-A. Exibir necessidade monetária desconhecida quando
faltam estimativas, sem completar por subtração de um teto arbitrário.

**Opções UX:** modelos opcionais de evento, progresso por categoria/tempo,
filtro de fatos associados e revisão de orçamento sem linguagem de fracasso.

**Decisões abertas:** D09 política de um lançamento em múltiplos projetos;
D10 orçamento versus custo esperado/financiamento, revisões e devoluções;
D11 metas compartilhadas entre projetos e atribuição de reservas/aportes.

**Aceites futuros NE:** FB-F03-A01 associa lançamento existente com contagens
do diário idênticas; A02 exercita a política D09 quando aprovada e impede soma
duplicada; A03 corrige/refunda/desfaz fato vinculado e preserva trilha; A04
distingue orçamento, custo conhecido, reserva e valor ainda indeterminado.

## FB-F04 — experiência confortável e sem pressão

**História:** quero organizar as finanças no meu ritmo, com informações verdadeiras
e ações claras, sem culpa por atrasos ou ajustes de objetivo.

**Exemplo:** “Esta conta está vencida; revise o valor e a evidência” informa o
risco. “Você perdeu sua sequência” não é necessário para informar o vencimento.
Replanejar uma meta preserva o histórico, sem rótulo de fracasso.

**Reutilizar:** modo discreto, componentes acessíveis e estados de operação/replay
existentes. **Necessário:** pesquisa com usuários, hierarquia progressiva,
preferências de alertas e revisão de textos. A diretriz de planejamento foi
solicitada para M2 em diante; não é aprovação dos contratos financeiros novos.

**Obrigatório preservar:** dívidas/atrasos/riscos visíveis e estados pago/dispensa/
estorno distintos; privacidade de valores; erro ou resultado incerto não é sucesso.
**Padrões propostos:** interface básica, detalhes sob demanda, linguagem neutra,
sem punições/streak obrigatória, gamificação opt-in e desligável, alertas
configuráveis, ações rápidas mobile, teclado/foco/contraste/responsividade.

**Opções UX:** preferências visuais, progressos discretos e nível de detalhe.
**Decisões abertas:** D12 conteúdo/textos e acessibilidade com a stakeholder;
D13 preferências/defaults de alertas e eventual gamificação, sem antecipar P4-09.

**Aceites futuros NE:** FB-F04-A01 completa tarefa por teclado/mobile sem bloquear
leitura de risco; A02 modo discreto cobre listas/detalhes/recibos; A03 ajustar
meta não apaga história nem aplica punição; A04 opt-out e silêncio de alertas
não ocultam a obrigação ou alteram saldo.

## FB-F05 — ação rápida web, PWA e widgets

**História:** quero abrir rapidamente a ação mais comum no celular sem expor meus
valores ou precisar dar permissões desnecessárias ao sistema operacional.

| Variante | O que representa | Recomendação / dependência |
| --- | --- | --- |
| A — botão flutuante web | Controle dentro da página, inclusive sobre conteúdo dessa página | Primeiro recorte M2, sem encobrir campos/ações/foco |
| B — PWA com atalhos | Instalação e links de tarefas conforme suporte do navegador/SO | Primeiro recorte mobile M4; fallback pela navegação comum |
| C — widget nativo | Componente na tela inicial do sistema | Hipótese; exige validar plataforma e possível app/extensão nativa |
| D — bolha sobre outros apps | Overlay de sistema, fora da página | Hipótese de maior risco; não decorre de instalar PWA |

**Exemplo:** A abre “Registrar movimentação” na jornada autenticada existente;
B pode abrir a Central pelo ícone. Nenhuma opção registra dinheiro pelo simples
toque no atalho, transporta token em URL ou dispensa a confirmação contratada.

**Reutilizar:** app responsivo/rotas autenticadas/operador de recibo. **Necessário:**
manifest/instalação/service worker e política de cache/privacidade para B; estudo
nativo/permissões para C/D. Não existe PWA/widget pronto por extensão da M1.

**Padrão conservador proposto:** A primeiro, B em seguida na trilha mobile;
sem guardar rascunhos ou dados financeiros offline. Eventual cache inicial só
de assets públicos aprovados, nunca JWT, RPC financeira ou resposta de outro
usuário. A política atual de somente Auth em sessionStorage por aba permanece.
Não prometer escrita offline nem agenda de lembrete com app fechado.

**Decisões abertas:** D14 tarefas do atalho e suporte-alvo de navegador/SO;
D15 cache/offline e revogação/limpeza; D16 necessidade real de C/D, exposição
de valores na tela bloqueada, permissões e custo de manutenção nativa.

**Aceites futuros NE:** FB-F05-A01 botão mantém foco/teclado e não cobre conteúdo;
A02 atalho suportado abre rota autorizada e fallback funciona; A03 logout/troca
A→B não expõe cache/rascunho de A; A04 C/D só recebem parecer de viabilidade,
não status implementado ou equivalência automática a PWA.

Fontes técnicas consultadas31/10: [instalação PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)
e [shortcuts, com suporte limitado](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/shortcuts).
Android documenta [widgets](https://developer.android.com/develop/ui/views/appwidgets/overview)
e [permissão de overlay](https://developer.android.com/reference/android/Manifest.permission#SYSTEM_ALERT_WINDOW)
como capacidades próprias. Não se generaliza suporte Android para iOS.

## FB-F06 — Central de Contas a Pagar e lembretes

**História:** quero visualizar compromissos e pendências num lugar, distinguindo
o que venceu, o que foi pago e o que ainda precisa de confirmação.

**Exemplo:** fatura300 inclui assinatura40 já vinculada. A Central pode explicar
a relação; não anunciar340 de saída bancária. Pagamento100 mantém200 na fatura,
sem outro consumo100 nem “pagamento por assinatura” presumido.

**Reutilizar:** C/Q M1, agenda/faturas S2, fatos S1/S3 e fuso do espaço.
**Necessário:** contrato de conta avulsa, agregador de identidade de obrigações,
preferências/estados de lembrete e descoberta de pendências. A Central não é
cadastro de contas bancárias. M1 não fornece RPC avulsa ou central unificada.
Não representar avulsa por série artificial de um slot sem deliberação explícita.

**Regras financeiras obrigatórias:** vencimento não quita; sem postagem automática;
identidade canônica e origem já representada impedem duplicação por fatura,
recorrência ou fonte importada. Conta vencida desconhecida continua desconhecida.
Não somar uma lista heterogênea como total de caixa enquanto deduplicação e
cobertura não forem comprovadas. Consumo e desembolso exigem visões distintas.

**Padrão conservador proposto:** lembretes internos, calculados ao usar o app,
sem prometer entrega em background. Badges/textos neutros e silêncio configurável;
intervalos de antecipação/atraso exigem preferência explícita. Não pedir push
ao abrir. Preferências persistidas precisam de modelo/ACL próprios aprovados.
Push futuro depende de infraestrutura, consentimento, privacidade e entrega
best-effort, conforme a [Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API).

**Opções UX:** filtros de vencidos, próximos e revisão pendente; adiar/dispensar
um lembrete não dispensa a cobrança. “Confirmar atendimento” seleciona fato
existente e usa Q01+C10. Criar movimentação pela jornada S1/S2 é confirmação
financeira separada; se depois o vínculo falhar, mostrar associação pendente,
sem compensar silenciosamente o fato nem compor escritor S0–S3 dentro da S4.

**Decisões abertas:** D17 entidade/identidade/ciclo de vida de avulsas; D18 regra
de deduplicação/totalização e confirmação pendente; D19 antecedência, recorrência,
snooze e retenção de lembretes; D20 canais externos/consentimento/privacidade.

**Aceites futuros NE:** FB-F06-A01 distingue conta bancária de cobrança avulsa;
A02 lista fatura/assinatura sem duplicar obrigação; A03 vencer, consultar e lembrar
não altera diário; A04 revisão de pagamento parcial/correção/dispensa/refund mantém
estados próprios; A05 adiar lembrete não quita e não promete push sem infraestrutura.

## Priorização proposta e validação

| Feedback | Prioridade sugerida | Complexidade relativa | Risco principal / dependência |
| --- | --- | --- | --- |
| FB-F01 | Alta em M3 após projeção | Alta | Distribuir dinheiro já comprometido; D01–D04 |
| FB-F02 | Alta em M3 | Alta | Promessa indevida e dupla contagem; D05–D08 |
| FB-F03 | Média em M3 integrado | Alta | Rateio/progresso/reserva incoerentes; D09–D11 |
| FB-F04 | Transversal desde M2 | Média e contínua | Ocultar risco ou produzir pressão; D12–D13 |
| FB-F05 | A alta em M2; B em M4; C/D exploratórias | A baixa, B média, C/D altas | Privacidade, suporte e permissões; D14–D16 |
| FB-F06 | Alta em M2 | Alta na agregação/avulsas | Obrigações duplicadas e falsas confirmações; D17–D20 |

Prioridades/complexidades não são estimativas de prazo ou aprovação de escopo.
Protótipos propostos: Central→detalhe→revisão de evidência (M2), disponibilidade→
metas ponderadas e simulação de compra→cenários→conversão explícita (M3), projeto→
planejado/reservado/efetivo (M3). Fluxos e gates detalhados no plano de macroentregas.
Todos os aceites FB são **NE/propostos**, separados dos A01–A87. Nenhuma nova
funcionalidade deste feedback foi implementada nesta rodada.
