# S4-A — Contrato funcional de recorrências, ocorrências e vínculos

**Escopo operacional posterior — S4A-T1, 28/10/2026:** após merge PR #14, o
proprietário autorizou somente implementação local do domínio puro e testes.
[Relatório T1](S4A_T1_RELATORIO_DOMINIO.md). As aprovações funcionais abaixo não
mudam; as indicações anteriores de implementação não autorizada são históricas
e continuam válidas para SQL, persistência, API, frontend e demais fatias. Nenhum
desenho físico ou protocolo PostgreSQL foi aprovado por extensão.

**DECISÕES FUNCIONAIS A-DC01–A-DC10 E AJ-01–AJ-04 APROVADAS PELO PROPRIETÁRIO.**
**DESENHO TÉCNICO PROPOSTO, AINDA NÃO APROVADO; IMPLEMENTAÇÃO NÃO AUTORIZADA.**

**DF-01 aprovada funcionalmente em 28/10/2026**, no pedido “consolidar DF-01 e
encerrar o planejamento técnico”, base `0de4770`: direction imutável na série;
nature classificatória versionável prospectivamente por C02, somente em livres,
preservando protegidas, segmento e K. São20 decisões funcionais rastreadas;
isso não aprova o desenho técnico, migrations, permissões ou implementação.

**Complemento funcional aprovado em 27/10/2026: PF-A01 e PF-A02**, conforme
pedido “S4-A: consolidação funcional final e desenho técnico proposto”. Este
aceite sucede as pendências da base `2f7ca64`, sem aprovar a
[proposta técnica](S4_A_DESENHO_TECNICO_PROPOSTO.md) ou sua implementação.

**Complemento funcional de 28/10/2026: PF-P01 aprovada expressamente pelo
proprietário**, no pedido “aprovação de PF-P01 e auditoria adversarial do desenho
técnico”, base `e04e170`. Integra dispensa integral, abatimento por revisão de D,
excesso e reabertura explícita. Não aprova desenho técnico nem implementação.

**LF-01/LF-02 aprovadas funcionalmente em28/10/2026**, no pedido “consolidar
LF-01/LF-02, resolver bloqueios P1 e reavaliar prontidão técnica”, base `0c90e3c`.
Reabertura com D desconhecido e encerramento por estorno integral comprovado
integram o contrato, sem aprovação automática dos protocolos ou implementação.

Consolidação em 27/10/2026, base `c60b085`, branch
`docs/s3-encerramento-s4-preliminar`. Evidência de aceite: pedido do proprietário
“S4-A: consolidação final das decisões aprovadas”, nesta conversa, que explicita
as dez decisões, as cinco restrições e os quatro ajustes. Não é aprovação por
inferência do agente. O rascunho anterior permanece no histórico Git `3e1f9ba`.
Regras funcionais desses IDs são o contrato vigente de planejamento; propostas
residuais expressamente identificadas e detalhes físicos/operacionais não são
aprovados por extensão. Não há DDL, RPC publicada, teste executado, alteração de
permissões ou implementação nesta entrega.

## 1. Autoridade, escopo e nomenclatura

O [registro do proprietário](S4_REGISTRO_DECISOES.md) é a fonte do alcance das
aprovações preliminares P4 e do aceite funcional A-DC/AJ. Este contrato não amplia
esse alcance para implementação ou para outros módulos. O
[plano preliminar](S4_PLANO_PRELIMINAR.md) e a [análise](S4_ANALISE_DECISOES.md)
ficam históricos: ali A era projeção/B recorrências e parciais não eram
recomendados. No pedido atual, A cobre recorrências/ocorrências/vínculos e B
cobre projeção. A ordem global P4-01 permanece pendente.

Fontes de requisitos: [PRD RF-03/05/06/07/08](specs/01_PRD_v1.0.md),
[arquitetura §3/4/5/7/8](specs/02_ARQUITETURA_E_REGRAS_v1.0.md),
[roadmap M4/B08/B11](specs/03_ROADMAP_E_CRITERIOS_v1.0.md).
Contratos financeiros preservados: [S0](DECISOES_S0.md),
[S1-C](S1_C_CONTRATOS_FINANCEIROS.md), [S1-D](S1_D_CONTRATO_COMPENSACAO.md),
[S2](S2_PLANO_IMPLEMENTACAO.md) e seu
[complemento](S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md),
[S3 D1–D7](S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md).

**Escopo funcional A:** modelos de receita/despesa prevista, assinatura e
conta periódica; calendário civil; versões/exceções; leitura sem mutação;
materialização explícita; vários vínculos parciais a fatos existentes; revisões,
desassociação e informação para B. Sem execução de pagamento ou lançamento.

**Fora de A:** motor completo de projeção B, orçamento C, reserva/meta D,
compromisso/hábito E, XP/S5, criação financeira conjunta, partilha financeira do
ledger, novos tipos contábeis, importação ampliada ou novos fluxos de devolução.
A parte mínima de ocorrências B08 antecede B11; isso não depende de B estar pronta.

### Evidência de implementação existente, inspecionada sem executar

- [Domínio](../packages/domain/src/index.ts): centavos bigint, datas civis,
  âncora de calendário S2 e divisão exata de parcelas. Não é motor de recorrência.
- [Leitura S2](../supabase/migrations/20261016013000_s2_card_reads.sql) e
  [agenda](../supabase/migrations/20261016010000_s2_card_model.sql): consumo,
  obrigações e pagamentos por fatura; não há rateio de pagamento por assinatura.
- [SQL S3](../supabase/migrations/20261024061811_s3_imports.sql): confirmação
  usa fatos efetivos e locks; undo só compensa criações próprias e preserva
  manuais vinculados; não conhece S4. Não acrescentar dependência bloqueante.
- [Testes S2](../supabase/tests/cards.test.mjs) e
  [cadeias S3](../supabase/tests/imports-chain.test.mjs): correção, COMMIT,
  replay, créditos e reconciliação existentes a preservar, não resultados novos.

## 2. Vocabulário e autoridades financeiras — A-DC02

| Conceito | Significado funcional | Autoridade |
| --- | --- | --- |
| Recorrência | Intenção de receber/gastar em cadência civil | Metadados S4, não dívida nem saldo |
| Ocorrência | Uma intenção identificável da série, com data nominal e exceções | Identidade estável e histórico S4 |
| V — previsto | Valor fixo esperado, estimativa informada ou desconhecido | Versão da intenção; nunca prova de cobrança |
| D — devido confirmado | Valor total da ocorrência explicitamente confirmado pelo proprietário, ou desconhecido | Metadado declarado, não obrigação contábil nova nem comprovação externa |
| Fato | Receita/despesa S1, compra/pagamento S2 ou fato existente identificado pela S3 | Diário e agenda aprovados, imutáveis |
| Alocação | Fração explícita de fato efetivo atribuída a uma ocorrência | Evidência S4; não é partida ou novo consumo |
| Realização de consumo | Compra/despesa efetiva, no valor/data do fato | S1/S2, sem inferir banco pela assinatura |
| Liquidação bancária | Saída/entrada real de ativo, no valor/data da partida | S1 ou pagamento S2; S4 não posta |
| Saldo/consumo/obrigação | Grandezas derivadas dos fatos | Ledger/agenda S0–S3, nunca status S4 |

S4 não atesta que uma conta é legalmente devida. D registra a declaração do
usuário para organizar a intenção e só fecha o seu acompanhamento. Não bloquear
um gasto real por previsão, saldo, limite de orçamento ou reserva.

## 3. Modelo de recorrência e calendário — A-DC01/A-DC07, AJ-01

### 3.1 Conteúdo de negócio

Nome, direção receita/despesa, natureza informativa conta periódica/assinatura,
meio esperado banco/cartão, referência própria de conta/cartão opcional,
categoria opcional compatível e somente sugestiva, política de valor,
frequência, âncora, início/fim, versões de vigência e situação da série.
Assinatura não é segundo mecanismo de cobrança. Não coletar dados de acesso.

**DF-01 — direção e natureza:** income/expense são identidades semânticas
imutáveis da série. C02, C03, C14 ou outra operação S4-A não podem inverter sua
direção. Criar outra série para receita↔despesa, preservando a anterior e sem
migrar automaticamente ocorrências, pagamentos ou vínculos.

recurring_bill↔subscription é classificação alterável prospectivamente por C02
em nova versão F03. Só slots livres da vigência recebem a nova natureza; os
protegidos mantêm a anteriormente aplicada. Mesma série, segmento e K, sem
segmentação por mera classificação. C14 não altera direction nem nature
individualmente. Registrar autor/instante/motivo e condições antes/depois.
Não mudar D, E, pagamentos, alocações, saldos ou fatos S0–S3; nenhuma regra
financeira adicional deriva do rótulo. Diferenças financeiras futuras exigem
contrato próprio. Reajustar preço, categoria ou meio não é inverter direção.

Valores: **fixo** é expectativa constante; **estimado** é quantia incerta;
**desconhecido** é null explícito, não zero. Último pagamento pode ser sugerido
para estimar, nunca copiado silenciosamente como valor certo.
PF-A02 aprova **V=null** para desconhecido e **V=0** como estimativa explicitamente
zero, informativa. Zero não prova pagamento, quitação, isenção ou dispensa.
Cobrança monetária confirmada exige **D>0**; ausência de pagamento exigível é
registrada por **dispensa explícita**, com estado próprio, autoria e histórico.
Dispensada não significa paga nem exige pagamento fictício. Nenhum fato financeiro
zero é criado pela S4. A dispensa individual sobrevive ao recálculo do calendário
e não altera os outros slots: assinatura de R$ 50 tem novembro dispensado por
concessão específica e dezembro continua previsto em R$ 50.
D inicia desconhecido mesmo em série fixa;
usuário pode confirmá-lo na mesma revisão de um vínculo, sem tela redundante. Mudar V não altera D
confirmado sem decisão explícita. Reduzir D após pagamentos mostra eventual excesso.

Conta/cartão esperados não autorizam alvo automaticamente. Vínculo que difere
da conta esperada requer revisão explícita e ajuste da expectativa da ocorrência,
sem mudar a conta da série ou do fato. Não há transferência/abertura prevista.

PF-A01 aprova preservar referências e vínculos históricos com recursos arquivados.
Fatos históricos ainda efetivos podem ser associados após revisão de elegibilidade;
isso não é nova postagem. Recorrência futura com conta/cartão arquivado continua
visível com **configuração pendente**: não cancelar, dispensar, quitar ou zerar
sua previsão. Não selecionar substituto automaticamente. O usuário revisa a forma
de pagamento antes de utilizar outra origem; S4 não cria movimentações financeiras
comuns em recursos arquivados. Operações históricas/corretivas já permitidas por
S1–S3 permanecem válidas. Não inferir uma nova proibição de cadastro de intenção
apenas por haver referência arquivada; esta não autoriza movimentar o recurso.

Exemplo: assinatura de R$ 40 no cartão A, depois arquivado. Registros antigos
continuam em A; futuras ocorrências exigem revisão explícita para cartão B, sem
criar compras em B. Arquivamento e validade da evidência são eixos distintos.

### 3.2 Cadências e datas

Cadências funcionais aprovadas: semanal, mensal e anual, sem RRULE genérica.
Semanal usa âncora + múltiplos de sete dias civis; mensal usa dia preferido original;
anual usa mês/dia original.
Dia 31: janeiro 31 → fevereiro 28/29 → março 31; anual em 29/02 cai em 28/02 em
ano comum, voltando a 29 em ano bissexto. Sem ajuste por feriado/fim de semana.
Regra civil usa o fuso autorizado atual do espaço e referência do servidor;
instantes de autoria em UTC não substituem datas civis.

Início inclusivo e fim exclusivo por **data nominal**. Data nominal é âncora do
slot; data prevista é o vencimento/recebimento ajustável daquela ocorrência.
Assim adiar 28/02 para 02/03 não muda sua identidade nem absorve o slot de março.
No cartão, data estimada de compra e vencimentos resultantes são distintos;
agenda S2 real conserva autoridade. Não inventar fatura por mera recorrência.

### 3.3 Alterações, pausas e cancelamento

Versões imutáveis com vigência, revisão esperada, autor, instante e motivo da
mudança. Não sobrescrever pagamentos nem materializações antigas. AJ-01 distingue:

1. Reagendamento individual altera só a data prevista ajustada e preserva slot,
   segmento e identidade nominal.
2. Mudança de valor ou de natureza classificatória por DF-01 cria versão com
   vigência, preservando cadência e identidade dos slots aos quais se aplica;
   natureza muda só por C02 em livres, sem reclassificar protegidas.
3. Mudança permanente da frequência ou da âncora estrutural do calendário
   (inclusive do dia preferido permanente) inicia **novo segmento prospectivo**.

Não tratar mudança permanente de dia como simples exceção de todos os slots.
Transição de segmento segue a seção 4: não sobrepor protegidas nem recriar
cobranças. Essa distinção substitui a redação ambígua do rascunho.

Prévia da alteração enumera calculadas, materializadas livres e protegidas
(com D confirmado, alocação, exceção individual, desassociação ou revisão histórica relevante).
Mudança em massa afeta só slots livres futuros; exceção individual
materializada prevalece. Alterar protegida exige revisão daquela ocorrência,
sem zerar alocações ou substituir valor devido. Nada de “editar tudo” silencioso.

Pausa de slots definidos ou intervalo nominal explícito: sem novas cobranças
nesses slots e sem catch-up na retomada. Os IDs não são reutilizados. Uma
ocorrência com pagamento não é apagada pela pausa; manter histórico e resolver
o restante explicitamente. Cancelar série encerra slots livres futuros, não
cancela fatos nem desaparece com atrasados/parciais. Ocorrências livres já
vencidas precisam decisão individual; cancelar série não é dar-lhes quitação.

Exemplo: reajuste R$ 100→110 a partir do slot dezembro, com novembro pago,
dezembro calculado e janeiro já parcialmente atendido: novembro intacto,
dezembro 110; janeiro não muda automaticamente e aparece como protegido.

## 4. Ocorrência, identidade e materialização — A-DC01, AJ-01/AJ-04

### 4.1 Identidade lógica aprovada; representação física pendente

Identidade lógica = **espaço + série + segmento de cadência + ordinal do slot**.
Ordinal é posição nominal, não número da página, data ajustada, nome, montante,
hash do arquivo ou versão de preço. Identificador opaco de transporte pode ser
derivado/associado a essa chave; sua representação técnica não está aprovada.
Uma versão de preço ou natureza classificatória por DF-01, ou uma exceção
individual de data, não cria nova identidade; mudar a âncora permanente cria
segmento prospectivo, conforme AJ-01.
Duas séries legítimas iguais podem existir, com aviso de similaridade;
não colapsar por nome/data/valor.

Mudar frequência ou âncora permanente inicia segmento novo com data de corte
nominal e fim do segmento anterior. Prefixo antigo mantém IDs/história, slots livres da cauda ficam
cancelados pela vigência, não renumerados. Recusar corte
que atravesse ocorrência protegida futura; escolher corte depois dela ou resolver
explicitamente sua intenção antes. Não associar automaticamente IDs antigos a
novos slots. A-DC07/AJ-01 exigem preservar as protegidas; essa regra é funcional,
não uma escolha de índice ou identificador físico.

Exceções de data/valor, pausa e cancelamento identificam o slot original.
Consulta posterior retorna mesma chave e versão aplicável. Duas versões nunca
emitem duas ocorrências ativas para uma mesma chave. Janela/cursor incompleto
não autoriza renumerar, truncar ou ocultar ocorrências.

### 4.2 Calculada versus persistida

AJ-04: a seleção do **calendário operacional usa a data prevista efetiva ou
ajustada**, não apenas a nominal. A expansão deve considerar também exceções
cuja origem nominal esteja fora da janela. Um slot nominal de fevereiro adiado
para março aparece na consulta de março com a mesma identidade; a nominal segue
acessível nos detalhes e no histórico. Não emitir outra ocorrência para substituí-lo.

Leitura expande deterministicamente regras/versões/exceções para o intervalo
pedido, sem INSERT, atualização de status, criação de fatura, recibo ou log
financeiro. Repetir consulta com mesmas referências retorna mesmo conjunto.
Se passou o dia ou mudou versão/fato, retornar referência temporal/revisões
novas e explicar a mudança; identidade permanece.

Materializar somente em escrita explícita: exceção, confirmação D, vínculo,
dispensa/cancelamento individual, desassociação ou resolução de conflito.
Vínculo materializa + aloca + registra histórico/recibo na mesma transação;
nenhuma ocorrência “fantasma” após falha. Versões e intervalos de pausa registram
exceções da série sem criar centenas de linhas só para uma leitura de calendário.

Série/segmento/ordinal inexistente, fora de vigência ou revisionado desde a prévia
não vira novo slot pelo pedido antigo: recusar e pedir revisão. Materialização
concorrente converge na mesma identidade, não em dois UUIDs de cobrança.

## 5. Estados, transições e quitação — A-DC02/A-DC08, AJ-02

Estado de intenção, qualidade do valor, evidência e atraso são eixos distintos,
não um único campo “pago” editável. Os nomes abaixo são semânticos, não enums SQL.

| Eixo | Situações e regras propostas |
| --- | --- |
| Intenção | Planejada; pausada/dispensada; cancelada. Pausa/cancelamento não apagam fatos nem fazem uma parcial virar paga |
| Valor | Fixo esperado, estimado ou desconhecido; D confirmado ou desconhecido |
| Atendimento bancário | Sem evidência; parcial; atendida; excesso em revisão. Depende de alocações efetivas e D |
| Atendimento em cartão | Sem compra; realização parcial/integral de consumo; com devolução; em revisão. Nunca significa fatura paga |
| Revisão | Regular; requer revisão por correção/neutralização/devolução/incompatibilidade; bloqueia declaração de quitação |
| Encerramento de acompanhamento | LF-02: encerrada por estorno integral comprovado, distinto de paga/dispensada; conclusão reavaliada quando a prova perde validade |
| Temporal | A vencer, hoje ou vencida, derivados da data prevista e dia financeiro; “atendida com atraso/antecipação” é informação histórica |

PF-A02 distingue dispensa de pausa e de pagamento: evento individual auditável,
preservado entre versões/consultas, sem lançamento e sem quitação monetária.
V=null, V=0, D positivo e dispensa são quatro situações diferentes; não representar
dispensa como D monetário zero. PF-A01 acrescenta o eixo de configuração:
referência arquivada exige revisão da origem futura, sem apagar os demais eixos.
Um fato histórico elegível não perde efetividade somente pelo arquivamento.

### 5.1 PF-P01 — dispensa, abatimento e reabertura aprovados

Dispensa integral exige ausência de atendimento financeiro positivo e concessão
de isenção integral, motivo e revisão explícitos. Vale também com V desconhecido
ou V=0: nenhum desses valores dispensa por si. Preservar identidade, decisões,
fatos e histórico; não criar pagamento zero, chamar de paga, afetar outros slots
ou permitir que regeneração reative a cobrança. A condição usa atendimento atual
válido no dia financeiro autorizado, não E de um corte antigo escolhido para
ocultar um pagamento posterior. Evidências antigas inválidas não são apagadas.

Após atendimento positivo, a redução real da obrigação usa **revisão explícita
de D**, não dispensa integral nem desistência de acompanhar dívida exigível.
Exemplo obrigatório: D original R$ 100, E válido R$ 40, fornecedor dispensa os
R$ 60 restantes: confirmar novo D=R$ 40 com motivo, autor e instante reais.
E=40 permanece, a ocorrência fica integralmente atendida se não houver outra
revisão pendente, e o histórico conserva D100→40. Nenhuma nova partida é criada.
Revisar D abaixo de E preserva o excesso e exige revisão, sem crédito/devolução
automáticos. As restrições de capacidade, N→1 e devoluções permanecem intactas.

| Estado anterior / ação | Transição funcional aprovada | Invariantes |
| --- | --- | --- |
| E atual=0 e isenção integral concedida | Dispensa explícita com motivo, revisão e recibo | Não é pago ou D monetário zero; não perder identidade |
| E positivo e abatimento real do restante | Revisão positiva de D, podendo igualar E | Preservar V, D anterior, E e vínculos; não ocultar obrigação ainda exigível |
| D revisado inferior a E | Excesso e revisão explícitos | Não truncar E nem criar crédito ou devolução |
| Dispensada e ação explícita de reabrir | Mesma ocorrência reaberta, histórico preservado, nova confirmação de devido quando aplicável | Sem lançamento, regeneração ou vínculo automático; concorrência/replay auditáveis |
| Pagamento corrigido após abatimento | D confirmado permanece até nova decisão; E reavaliado por efetividade | Não reduzir D automaticamente para conservar atendimento; reassociação explícita |

Exemplo posterior: D100→40 após E40; pagamento corrigido para30: antes de
reassociar o substituto, E antigo é inválido; após escolha explícita, E30/D40
deixa restante10 e revisão conforme o caso. Não transformar D em30 por conveniência.

**LF-01 aprovada:** reabrir explicitamente com devido desconhecido é permitido.
Não exigir valor inventado: D atual fica desconhecido, não zero nem restauração
do D anterior. A ocorrência fica reaberta, aguardando confirmação do devido;
sem novo D não há atendimento integral, mesmo se E conhecido coincide com V.
Dispensa, D anterior, revisões e identidade permanecem históricos. Confirmar D
depois é outra decisão explícita; nenhuma receita/despesa/compensação é criada.

Exemplo obrigatório: assinatura80 dispensada volta a ser cobrada sem valor
comunicado. Reabrir mantém o slot, D desconhecido e saldo inalterado. Evidências
liberadas ou inválidas não ressuscitam. Evidência ainda válida, se houver no
histórico compatível, é reavaliada pelos fatos, sem determinar D por inferência.
Não retomar série cancelada automaticamente; uma operação que precise mudar a
intenção da série exige a revisão própria já contratada.

Transições: planejar → materializar/revisar → vincular parcial → vincular novas
partes → atendida (se critérios abaixo); qualquer vínculo → desassociação
explícita → estado recomputado; fato alterado → requer revisão; revisão explícita
pode escolher descendente compatível ou desassociar, nunca criar lançamento.
Não se passa de desconhecida para quitada por exceder uma estimativa.

Para ocorrência bancária, em corte C: **E(C)** = soma das alocações válidas de
fatos bancários efetivos com data ≤ C, sem duplicar referências. Por AJ-02,
**D é o devido confirmado atualmente aplicável à ocorrência**, inclusive se
revisado depois de C; não é automaticamente o D que se conhecia em C. Se D é conhecido,
restante = max(D − E(C), 0), excesso = max(E(C) − D, 0). Se D é desconhecido, restante
é desconhecido; E pode ser conhecido, sem inferir D = E. “Atendida/quitada no
acompanhamento” exige D confirmado, E ≥ D e ausência de revisão pendente; excesso
exige reconhecimento explícito. Não prova quitação legal do credor.

V apenas estimado não dá saldo devido certo. Disponibilizar para B separadamente
resíduo estimado max(V − E, 0), **com qualidade estimada**, e resíduo confirmado
quando D existe; não oferecer os dois como saídas somáveis. Se E excede V sem D,
informar excedeu estimativa e restante desconhecido, não zero confirmado.

R$ 100 previsto, pagamento R$ 90: D=100 deixa R$ 10; D confirmado como 90 fecha
com divergência de R$ 10 registrada. Dois pagamentos R$ 40+60 e D=100 atendem.
Se D=100 e E=110, excesso R$ 10 não vira crédito, receita, reserva ou pagamento
de outra ocorrência automaticamente. Um fato bancário maior pode ser parcialmente
alocado, deixando montante não atribuído visível (seção 6).

Ocorrência vencida sem evidência continua pendente; não renovar saldo em atraso
como nova cobrança no slot seguinte. Slots de novembro e dezembro são distintos,
mesmo quando ambos vencidos. Sem juros/multa/rotativo inferidos. Receita vencida
não recebida continua prevista, não ganha entrada conservadora ou recebimento.

## 6. Pagamentos parciais, capacidade e alocação — A-DC03

### 6.1 Elegibilidade e capacidade

Receita prevista admite receita S1 efetiva; despesa bancária admite despesa S1
efetiva; assinatura no cartão admite compra S2 gerenciada efetiva (seção 7).
S3 pode ser a origem/observação do mesmo fato: usar ID da partida/evento, nunca
linha de arquivo, recibo de importação ou FITID como dinheiro adicional.
Recusar abertura, transferência, compensação, original corrigido, fato alheio,
passivo não gerenciado ou sinal/natureza incompatíveis. Fatos futuros postados
S0 ficam identificados para B, mas não satisfazem ocorrência como pagamento já
realizado antes da data financeira; nenhum novo futuro é postado por A.

Capacidade de evidência de um fato bancário = magnitude da **partida de ativo
elegível**, não soma dos dois lados do diário. Compra S2 usa magnitude de compra
efetiva como evidência de consumo, não o passivo e a despesa contados duas vezes.
Cada alocação tem valor inteiro positivo, fato/partida, ocorrência, autor,
instante, revisão e referência de origem. Mesma alocação repetida não é pagamento
novo. Categoria não aumenta capacidade nem reclassifica o fato.

O servidor resolve uma origem canônica: evento + partida de ativo no banco, ou
compra S2 identificada pelo seu evento/transação. Apresentar outro alias do mesmo
evento, recibo S1/S3 ou lado contábil não cria outra capacidade. A revisão
mostra essa identidade de origem, sem expor identificadores bancários brutos.

Para toda origem elegível, soma de alocações atualmente válidas ≤ capacidade.
Pedido acima dessa capacidade entra em revisão de excesso, mas não é confirmado
como alocação válida nem compõe E acima da evidência. Revisão não fabrica dinheiro.
Isso difere de E superar D: origem efetiva de R$ 110 pode sustentar E=110 para
D=100, deixando excesso de R$ 10 explícito, sem crédito ou dívida automática.
Predecessor corrigido tem capacidade válida zero; suas alocações históricas
continuam na trilha e nunca são somadas com as de substitutos. Descendente tem
capacidade própria, mas requer escolha explícita e revalidação. Não usar inatividade
de claim como autorização para reutilizar dinheiro ou identidade bancária.

### 6.2 Cardinalidade N→1 aprovada

**Incluído:** N fatos/pagamentos distintos → uma ocorrência, inclusive contas
bancárias distintas próprias quando reconhecidas explicitamente na revisão.
Exemplo: R$ 40 da conta A e R$ 60 da B atendem D=100; o diário permanece com
dois fatos, não um lançamento sintético de R$ 100.

**Regra inicial aprovada:** um fato de origem pertence a no máximo uma ocorrência
na sua alocação corrente. Pode-se alocar menos que a capacidade, deixando resto
**não atribuído e indisponível para outra ocorrência nesta versão**; informar
essa limitação. Isso impede dupla cobertura sem exigir divisão do ledger.
Não reutilizar o restante automaticamente nem registrar segunda despesa.

Um Pix de R$ 200 cobre dois meses de R$ 100: uma alternativa futura seria alocar
100+100 às duas ocorrências em uma revisão, com controle de capacidade global.
É compatível conceitualmente, mas amplia edição, desassociação, devolução e
revisões cruzadas. A-DC03 adia **um fato→várias ocorrências**:
na versão inicial, vincular R$ 100 a uma delas e manter a outra sem quitação,
mostrando R$ 100 não atribuídos. Nunca declarar os dois meses pagos ou pedir
ao usuário inventar dois fatos financeiros. Essa limitação foi conscientemente
aceita; distribuição N↔N exige contrato próprio futuro, sem mudar o ledger.

### 6.3 Desassociação

Novo evento explícito com motivo, autor, UUID e revisão esperada; não DELETE de
vínculo/recibo. Recalcular E/restante. Libertar capacidade de fato ainda efetivo
para nova associação consciente; concorrentes não podem ocupar o mesmo fato.
Se o fato mudou, preservar evidência original e registrar motivo da invalidação;
desassociar não restaura seu dinheiro nem refaz o lote S3. Replay retorna evento
original mesmo após posterior associação, com estado atual separado.

## 7. Cartões, compras, faturas e devoluções — A-DC04/A-DC09, AJ-03

### 7.1 Não misturar atendimento com saída bancária

Compra S2 vinculada satisfaz **realização do consumo/constituição da obrigação**
na magnitude escolhida. Não marca liquidação bancária da assinatura. Várias
compras compatíveis podem atender uma ocorrência por partes; inicialmente não
misturar banco e cartão na mesma ocorrência: exigir separar intenção com revisão,
para evitar medir a mesma cobrança em estágios diferentes.

Vincular compra integral de R$ 40 retira a estimativa correspondente da fonte
recorrente de B; agenda S2 passa a representar sua saída futura. Se D=100 e compra
parcial R$ 40, B recebe R$ 40 já representados e resíduo R$ 60, sem deduzir R$ 100
de recorrência mais os R$ 40 da fatura. Se o total devido não é confirmado, o
resíduo mantém qualidade estimada/desconhecida, nunca quitação por inferência.

Pagamento da fatura permanece exclusivamente no seu fluxo S2: pode referenciar
contexto da ocorrência, mas **não entra outra vez em E de consumo**. Uma fatura
de R$ 300 contendo assinatura R$ 40, paga parcialmente em R$ 100, não prova que
essa assinatura está liquidada em R$ 40, R$ 13,33 ou qualquer rateio. Mostrar
“compra vinculada; fatura parcialmente paga; liquidação por item não determinada”.
Mesmo quando a fatura foi integralmente coberta, distinguir pagamento bancário
de cobertura por crédito; expor situação da fatura, sem inventar caixa por item.

A leitura S2 é autoridade de faturas, restante, créditos, parcelas e cortes. A
não mantém uma dívida paralela nem redistribui pagamento/estorno. Versão de ciclo
usada na estimativa deve ser identificada; mudança na configuração invalida a
estimativa correspondente, não muda agenda já registrada.

### 7.2 Estorno real versus correção de erro

S2 mantém compra e estorno real em suas datas; crédito não é depósito bancário.
Conservar realização **bruta** da cobrança, mostrar devolução e consumo
líquido derivados de S2, marcar acompanhamento “com devolução/requer revisão”
até o usuário decidir se haverá nova cobrança, dispensa ou ajuste de D. Não
reabrir cobrança automaticamente nem manter rótulo genérico “quitada”.
Capacidade bruta da compra continua vinculada à origem, sem liberar valor
devolvido para cobrir outra ocorrência; líquido e bruto são métricas diferentes.
Se a alocação for menor que a compra e houver refund sem destinação identificável,
AJ-03 exige: conservar os fatos, não presumir rateio, não afirmar quitação
líquida e manter acompanhamento pendente de revisão. **A ambiguidade pode permanecer
explicitamente não resolvida nesta versão**, até haver evidência suficiente ou
operação futura contratada. Não fabricar resolução para fechar o estado, criar
nova cobrança, liberar capacidade ou gerar compensação. Isso é limitação funcional
aceita, não pendência a resolver automaticamente pela implementação.

### 7.3 LF-02 — encerramento por estorno integral comprovado

Uma compra vinculada efetiva pode sustentar acompanhamento **“Encerrada por
estorno integral”**, separado de dispensa integral, pagamento bancário e correção
de erro. Não converter atendimento bruto em zero nem apagar compra/refund/vínculo.
Compra100 e refund real S2 válido100 conservam bruto100 e líquido0. Isso não
quita fatura, cria crédito S4, receita, despesa, nova ocorrência ou cancela a série.

Não basta soma agregada zero: comprovar identidade e efetividade da compra,
estornos reais válidos associados, correspondência segura com a ocorrência,
ausência de ambiguidade de destinação e de obrigação ainda exigível. Uma
compensação por erro não é refund real. Sem prova suficiente de encerramento
da obrigação específica, manter revisão, mesmo que a compra inteira foi devolvida.
Estorno parcial/ambíguo não autoriza rateio ou conclusão automática.

O registro do encerramento preserva autor, motivo, revisão e referências da
prova examinada. O desenho propõe confirmação explícita da aplicabilidade à
ocorrência; a validade atual é derivada, não um bit definitivo. Se refund for
corrigido/neutralizado ou compra deixar de efetiva, reavaliar e mostrar revisão;
não seguir substitutos automaticamente nem produzir cobrança ou fato financeiro.
Não liberar a origem para outra ocorrência por ela ter sido devolvida.

Datas de refund e corte importam: corte anterior ao refund não apresenta como
comprovado um estorno financeiro futuro. A trilha mantém o instante real da
decisão, e a posição recomposta distingue bruto/líquido e revisões posteriores.
S4-B receberá estado/motivo/provas/pendências; suas fórmulas não são aprovadas aqui.

Refund corrigido segue a cadeia/agenda S2; não criar terceira devolução em S4.
Devolução bancária S1 não possui contrato próprio de reembolso equivalente ao
S2. Não usar S1-D (erro de cadastro) como devolução real nem classificar entrada
genérica como estorno por descrição. Registrar pendência de
revisão, sem liquidar/creditar automaticamente a ocorrência; eventual referência
informativa a receita existente não muda sua natureza/receita no ledger.
Reconhecimento financeiro completo de devolução bancária exige contrato separado.

## 8. Correções, neutralização e desfazer — A-DC05

| Situação posterior | Resultado funcional S4-A | Efeito financeiro |
| --- | --- | --- |
| Pagamento S1 corrigido sem substituto | Alocação antiga deixa de ser válida; ocorrência sai de atendida para revisão/parcial/pendente conforme demais fatos | Só a inversão S1-D na data original recompõe saldo |
| Pagamento corrigido com substituto | Preservar origem; mostrar descendente efetivo; nova associação explícita, com capacidade/revisão verificadas | Nunca seguir cadeia ou postar diferença automaticamente |
| Substituto com outra conta/data/valor | Requer nova decisão de compatibilidade/expectativa e D; pode ser recusado por natureza/espaço | Fato e correção não são alterados |
| Compra S2 corrigida | Realização antiga invalida; nova compra efetiva pode ser escolhida; agenda/crédito S2 prevalecem | S2 recompõe consumo/passivo e conserva pagamentos reais |
| Pagamento de fatura corrigido | Atualizar informação derivada da fatura; não apagar realização da compra da assinatura | S2 ajusta caixa/alocação na própria data |
| Undo S3 compensa despesa criada pelo lote | E da origem neutralizada passa a zero; pendência/revisão visível, histórico do vínculo intacto | Somente S3/S1-D compensam, uma vez |
| Undo S3 desativa observação de manual vinculado | Se manual continua efetivo, alocação S4 continua válida | Nenhuma compensação do manual; claim não é fato |
| Reimportação após undo cria novo fato legitimamente | Não reativar vínculo ao anterior; requer escolher novo fato efetivo | Regras D3/D5 intactas, sem dinheiro S4 |

S4 não altera assinatura, corpo, trigger, índice, snapshot, claim, recibo ou
recusa contratada de S0–S3. Vínculo S4 não deve acrescentar bloqueio ao undo/correção
existente: satisfação e capacidade atuais são derivadas de efetividade, não
bit “pago” persistido para sempre. Constraints/FKs novas não podem exigir que
um fato permaneça efetivo para admitir uma correção financeira legítima.

Uma correção pode vencer imediatamente depois de um vínculo válido ter COMMIT:
isso não torna o recibo falso; torna o **estado atual** revisável. Leitura posterior
tem de reavaliar. Não implementar trigger em tabela antiga para apagar/alocar
metadados novos. Se a garantia exigir mudar contrato S0–S3, interromper essa parte
e apresentar alternativa, não adaptar a migration/guarda antiga silenciosamente.

Realocar para descendente é operação única de metadados: desativar evidência
corrente anterior + criar nova alocação + recibo, com revisão de todas as partes.
Outras alocações válidas da ocorrência são preservadas. Corrigir R$ 60 para
R$ 50 em ocorrência D=100 com outro pagamento R$ 40 deixa R$ 10, após reassociação
explícita; não manter R$ 100 nem fabricar complemento.

## 9. Datas, histórico e consultas — A-DC06/A-DC08/A-DC10, AJ-02/AJ-04

Antecipado/atrasado: permitir fato efetivo antes/depois da data prevista após
revisão explícita, mantendo ambas as datas. Isso é vínculo intenção→fato, não
mudança de tolerância D2 para arquivo→partida. No corte anterior ao pagamento,
E(C) não inclui o pagamento posterior, mesmo que hoje o vínculo exista.

Reagendar uma ocorrência muda só sua data prevista, com motivo/revisão; não
muda slot, série, fato, competência ou agenda S2. Se protegida/parcial, manter
pagamentos e revisar somente expectativa do restante. Não retroagir data de
autoria da exceção para fingir que já era conhecida. Novo vencimento pode ser até
hoje ou futuro, civil válido; não usar evento ocorrido para editar o ledger.

Histórico de versões e decisões permite ver antes/depois. Duas modalidades
precisam ser distinguidas: (1) corte financeiro C **recomposto com conhecimento
atual**, respeitando datas e correções S1-D/S2; (2) “o que se sabia no instante T”,
que exigiria contrato temporal completo. Oferecer somente (1) para saldos/atendimento
derivados; trilha de eventos/versões separada não promete simulação bitemporal.
Snapshot antigo/recibo guarda resultado original e aponta situação atual à parte.

AJ-02 separa duas perspectivas:

- **Posição financeira recomposta:** usa D confirmado atualmente aplicável,
  inclusive revisão posterior ao corte, e somente fatos efetivos até C. Identificar
  que a posição utiliza informações revisadas depois de C; não somar pagamento
  posterior para quitar artificialmente o corte anterior.
- **Trilha histórica auditável:** conserva o valor anterior, a confirmação/revisão,
  autor e instante reais; não afirma que o proprietário conhecia o novo D antes
  da revisão. Não há reprodução bitemporal completa nesta versão.

Exemplo obrigatório: D de novembro era R$ 100, foi revisto em dezembro para
R$ 120. Com E até novembro de R$ 100, a consulta recomposta de novembro mostra
D=120, E=100 e restante R$ 20, com indicação da revisão em dezembro. Um pagamento
de R$ 20 em dezembro não compõe E de novembro. A trilha mantém a confirmação100
e revisão120 em seus instantes, sem dizer que120 já era conhecido em novembro.

PF-A02: uma dispensa registrada posteriormente também precisa de autoria e
instante reais. A posição recomposta identifica o estado atualmente aplicável
e a revisão posterior ao corte, sem chamar a ocorrência de paga e sem fabricar
fatos até C. A trilha conserva a expectativa/devido anteriores e a dispensa;
não oferece reprodução bitemporal completa. Uma dispensa não é automaticamente
cancelada por nova versão da série. PF-P01 (seção5.1) distingue reabertura
explícita de abatimento por revisão de D após atendimento positivo.

Abatimento de D registrado posteriormente também segue AJ-02: D100 de novembro
revisto para40 em dezembro, pagamento40 efetivo em novembro: posição recomposta
de novembro usa D40/E40 com indicação da revisão em dezembro; a trilha conserva
D100 e a concessão/revisão no instante real. Pagamento de dezembro não entra
no E de novembro. Isso não simula o conhecimento que existia naquela época.

Vencido sem evidência não se exclui nem se confirma; atraso não altera valor/D.
Leitura devolve data nominal, prevista, qualificação de valor, revisão e contexto
de fuso/dia atual. Prévia antiga, mudança de fuso ou de cadeia obriga revisão
antes de nova escrita; replay original continua autorizado/comparado antes do
estado mutável. Consultar calendário não grava marcação de “vencido”.

### Consulta operacional — horizonte, paginação e pendências

A-DC10 aprova janela inicial de **90 dias** e máximo de **12 meses por consulta**
da S4-A. Consulta acima desse limite é recusada explicitamente; não retornar as
primeiras ocorrências como se fossem o conjunto completo. Paginação estável deve
preservar identidade, seleção pela data prevista ajustada e cobertura declarada.
Detalhes físicos de cursor/limites de itens ainda serão revisados; nenhuma cota
de 500 da S3 é herdada automaticamente. O horizonte da projeção B é independente.

AJ-04 exige mecanismo explícito para acessar pendências vencidas fora da janela,
com indicação do intervalo coberto e da existência dessas pendências. Elas não
somem, não são quitadas e não são automaticamente transferidas ao próximo slot.
Datas nominais seguem nos detalhes/histórico, mesmo fora da seleção operacional.
A revisão técnica deve especificar acesso/cursor e tratamento de mudanças entre
páginas sem duplicação ou desaparecimento; não prometer conjunto completo com
uma página ou atravessar silenciosamente revisões incompatíveis.

## 10. Integridade técnica proposta, sem contratos SQL aprovados

- Autenticação atual/contexto pronto e autorização por espaço antes de ler,
  bloquear ou replay; RLS e referências de mesmo espaço em toda entidade nova.
  Sem DML direto em trilhas; leituras invoker quando viável, qualquer definer
  estreita com justificativa, `search_path` fixo e helpers privados sem API.
- Dinheiro em centavos inteiros/texto canônico; operações individuais propostas
  até 900000000000000, somas exatas numeric/BigInt, sem JS Number. Datas
  1900–9999; futuros permitidos só em metadados; fatos satisfatórios até dia
  financeiro. Descrições/motivos sem NUL, limites Unicode explicitados no
  contrato técnico posterior, sem coerção de JSON/magnitude/sinal.
- Revisão esperada de série/ocorrência/alocações e estado relevante do fato;
  conflitos recusados, não merge silencioso. Materialização + confirmação de D
  + vínculos parciais selecionados + histórico + recibo são atômicos. Falha na
  última alocação/COMMIT desfaz toda a operação, sem tocar diário.
- Capacidade verificada globalmente por origem, não apenas dentro da ocorrência
  ou aba; duplicatas do mesmo fato recusadas/no-op explícito, nunca somadas.
  Locks determinísticos de origens e ocorrências precisam ser compatíveis com
  S1/S2/S3 nas duas ordens. Não inventar nova ordem como se já provada; contrato
  SQL futuro detalha a prova sem introduzir locks S4 em chamadas antigas.
- UUID estável por comando e payload canônico completo; mesmo pedido retorna
  resultado original; divergente falha. Replay precede validação mutável,
  autorização precede replay. Lookup sem comparar payload não confirma sucesso.
  Resposta perdida exige mesmo UUID/pedido, não recriação automática.
- COMMIT confirma somente metadados consistentes; integridade estrutural das
  evidências históricas não exige validade financeira eterna. Nenhuma garantia
  baseada em botão, sessão SQL manipulável ou arquivo bruto.
- Leituras no mesmo snapshot financeiro/agenda/planejamento; totais completos
  não vêm da soma de páginas. Índices e estratégias medidos, SQL 8 s preservado;
  sem otimização especulativa ou aumento de timeout para passar teste.
- Sem extratos, FITIDs copiados sem necessidade, números bancários, rascunhos
  em browser storage/URL, logs financeiros ou traces Auth. Recibos guardam IDs,
  decisões, valores de alocação aprovados, revisão, autor e instante necessários.
  Ocorrências persistidas são dados de negócio, não rascunhos automáticos.

Ainda deverão ser apresentados: modelo relacional/constraints/índices, formato
canônico de comandos/respostas/erros, assinaturas e privilégios exatos, ordem
de locks, leitura de efetividade e testes de COMMIT. Não estão aprovados por
este aceite funcional, mesmo quando são escolhas técnicas de implementação.

## 11. Fronteira com S4-B — dados versus cálculos

A fornece fatos de planejamento e evidências; B fará cálculo de projeção após
contrato próprio. Não copiar totais de fatura como dívida editável de ocorrência.
Não somar `projected_cash_minor` S2 com outro total projetado S4.

| Origem/situação | Informação que A deve disponibilizar | Responsabilidade de B, ainda a contratar |
| --- | --- | --- |
| Recorrência | Identidade/segmento/slot/versão, direção/meio, nominal/prevista, V/D e qualidade, status de intenção, revisão | Elegibilidade e posicionamento no horizonte de projeção |
| Bancária parcialmente atendida | Alocações/fatos válidos e datas, E(C), restante confirmado ou estimado/desconhecido e excesso/revisão | Contar só resíduo elegível; fato realizado já está na base/corte, não outra saída |
| Receita futura | V/D conhecidos ou null, data, atraso e parcela ainda não recebida | Conservador não adiciona; estimado decide elegibilidade/premissas, especialmente receita vencida |
| Despesa sem valor | Identidade/data/meio e qualidade desconhecida; pagamentos conhecidos não inventam total | Total incompleto/contagem visível, nunca zero silencioso; contrato de variáveis |
| Configuração pendente PF-A01 | Referência arquivada, motivo, V/D e qualificação preservados; nenhuma origem substituta inferida | Expor incerteza da alocação futura, sem omitir obrigação ou converter desconhecido em zero |
| Zero ou dispensa PF-A02 | V=0 informativo separado de null; dispensa individual explícita com revisão/autoria, sem estado pago | Distinguir ausência de estimativa, estimativa zero e dispensa; não criar caixa nem nova obrigação |
| Compra recorrente no cartão | Compra/alocação, bruto realizado, refund/líquido e revisões; referências de parcela/fatura da agenda autorizada | Substituir estimativa representada por obrigação S2; resíduo da recorrência só uma vez |
| Faturas S2 abertas/futuras/parciais/vencidas | A apenas referencia fontes; valores, vencimentos, pagamentos e créditos são lidos da agenda S2 no corte | Deduzir restante elegível, inclusive política de vencidos, sem dobrar compra/pagamento ou tratar crédito como banco |
| Mudança de ciclo/compra corrigida | Estado da associação/revisão e origem efetiva escolhida; estimativa de ciclo identificada | Recomputar cenário com versão autorizada, sem editar agenda histórica |
| S0 postado futuro/transferência | Não é realização antecipada S4; referência quando pertinente | Curva por corte, não usar saldo integral como saldo hoje, não criar receita por transferência |
| Reservas virtuais | Não implementadas por A; nenhuma alocação S4-A vira reserva | Módulo D definirá indicador distinto, sem nova saída bancária implícita |
| Corte/histórico | Evidências, datas, revisões e estado recomposto, sem usar pagamento posterior no corte | Fórmulas de base/horizonte, histórico e mínimo intermediário, sem promessa de visão “sabida em T” |

Chaves de origem rastreiam **a mesma obrigação**: compra S2 e suas parcelas
substituem só a parte já representada da intenção; observação S3 do mesmo evento
não aumenta E/capacidade. Não deduplicar fontes por similaridade. Enquanto falta
vínculo/decisão, informar risco de sobreposição, não prometer projeção exata.

Exemplo conceitual para B: caixa R$ 1.000, D=100 bancário, pagamento efetivo
R$ 40: base já é R$ 960, resíduo R$ 60 → conservador R$ 900. Não deduzir os
R$ 100 inteiros nem os R$ 40 outra vez. Com compra cartão R$ 40, caixa ainda
R$ 1.000: obrigação S2 R$ 40 + resíduo R$ 60 → R$ 900 no horizonte que contém
ambos. Fórmula/visibilidade final dependem do contrato B, não estão implementadas.

## 12. Revisão das 17 lacunas históricas após o aceite funcional

Os IDs C01–C17 da análise histórica são preservados. A situação abaixo sucede
o checkpoint anterior somente no alcance A-DC/AJ; resolução funcional não é
implementação ou homologação.

| ID | Classificação primária | Resultado verificável / encaminhamento |
| --- | --- | --- |
| C01 | Deliberada funcionalmente em A | Seções 6/8: associar ao fato após S3, sem link de arquivo a previsão; D1–D7 intocadas |
| C02 | Resolvida pelas diretrizes preliminares | Link-only inicial expressamente aceito; lançamento+vínculo atômicos adiados; não fingir duas chamadas como uma |
| C03 | Deliberada funcionalmente em A | N→1, D/E, capacidade, correções/undo e exclusão de N↔N aprovados em A-DC02/03/05; implementação pendente |
| C04 | Resolvida pelas diretrizes preliminares | P4-07 aceita consumo integral na compra e não repetição no pagamento; implementação apenas C |
| C05 | Pertence a S4-C/D/E/F | S4-C precisa leitura por categoria S1/S2; não construir orçamento em A |
| C06 | Deliberada funcionalmente em A | AJ-02 usa D atual aplicável com fatos até C e identifica revisão posterior; trilha separada, sem bitemporal completo; orçamento continua C |
| C07 | Depende da S4-B | Seção 11 fornece fontes; fórmula nova não altera leitura S2, considera S0 futuro no corte |
| C08 | Depende da S4-B | Conta preferida S2 não comprova banco a debitar; A fornece expectativa, B decide não alocados |
| C09 | Pertence a S4-C/D/E/F | Reserva/progresso continuam D e P4-08 pendente; alocação de pagamento não é reserva |
| C10 | Deliberada em A; restante em C/E | Cadências, segmentos AJ-01 e horizonte90dias/12meses A-DC10 aprovados; semana de hábitos/períodos de orçamento não aprovados |
| C11 | Deliberada funcionalmente em A | A-DC03/06 e AJ-04 separam datas, calendário ajustado e alocação de metadados de split contábil; este fica fora |
| C12 | Resolvida pelas diretrizes preliminares | Sem XP na S4 confirmado; gamificação futura S5/B14/M5 sem aprovação de escopo completo |
| C13 | Exige decisão expressa do proprietário | Nova designação A/B registrada, divisão global P4-01 e dependências C/D/E/F não definitivamente aprovadas |
| C14 | Fora do escopo atual | Privacidade/exportação/exclusão/backup/beta operacional continuam exigências de M5, sem dispensa; dados fictícios locais |
| C15 | Deliberada funcionalmente em A | A-DC07/08/10 e AJ-04: vencidos acessíveis fora da janela, pausa sem recuperação automática, consultas sem postagem |
| C16 | Depende da S4-B | Conservador aprovado como direção; fórmula, horizonte/corte e variáveis completos continuam contrato B |
| C17 | Pertence a S4-C/D/E/F | Categoria de refund e orçamento dependem de C; A mostra devolução S2 sem inventar classificação |

Não há alegação de 17 problemas implementados ou homologados. A classificação
anterior (3/5/3/3/2/1) pertence ao rascunho `3e1f9ba`, não ao estado de aprovação
atual. B/C/D/E/F e P4-01/08/09 conservam seus checkpoints. PF-A01/PF-A02 foram
aprovadas expressamente no complemento atual, sem ampliar as demais subetapas.

## 13. Pendências remanescentes e próximo checkpoint

As dez decisões funcionais e os quatro ajustes foram aprovados expressamente;
as quatro ambiguidades do checkpoint estão resolvidas nas seções 3/4/7/9. Não
há contradição entre essas aprovações: N→1 admite parciais sem partilhar uma
origem; excesso sobre D não autoriza exceder evidência; cartão não é banco.

PF-A01/PF-A02 estão aprovadas funcionalmente nas seções 3/5/9/11. A proposta
anterior de exigir apenas valores conhecidos positivos foi substituída pelo aceite
explícito de V=0; D monetário continua positivo. Arquivamento não impede vínculo
histórico elegível nem autoriza novas postagens. Nenhum detalhe físico foi aprovado.

**PF-P01 aprovada em 28/10/2026:** a seção5.1 sucede a pendência da base `e04e170`.
Dispensa integral sem E positivo, abatimento por revisão auditável de D, excesso
sem crédito automático e reabertura explícita estão aprovados. LF-01/LF-02 foram
deliberadas no complemento da base `0c90e3c`: D desconhecido na reabertura e
encerramento por estorno integral comprovado (§7.3), sem dispensa por equivalência.

Próximo checkpoint: revisar o [desenho técnico proposto](S4_A_DESENHO_TECNICO_PROPOSTO.md),
revisar os [protocolos de integridade](S4_A_PROTOCOLOS_INTEGRIDADE.md), a
[auditoria técnica](S4_A_AUDITORIA_TECNICA.md) e os contratos de dados/operações
antes de autorização expressa de implementação. Os [critérios](S4_A_CRITERIOS_ACEITE.md)
continuam não executados. Detalhes da seção10, schema, RPCs, privilégios, locks e
limites técnicos não recebem aprovação automática. Sem banco nesta etapa.

## DECISÕES COMPLEMENTARES — APROVAÇÃO FUNCIONAL REGISTRADA

**A-DC01–A-DC10 aprovadas pelo proprietário nesta conversa**, no pedido de
consolidação final. As alternativas abaixo preservam o raciocínio do checkpoint,
não são opções simultaneamente adotadas. Detalhes físicos não estão aprovados;
nenhuma autorização de schema/migration/RPC ou implementação decorre do aceite.

### A-DC01 — Identidade e calendário da cobrança

**Problema:** manter a mesma cobrança através de reajuste/reagendamento/cadência.
**Alternativas e riscos:** identidade por data/versão recria cobrança; slot por
série/segmento/ordinal exige transição explícita; uma série imutável por frequência
é simples mas dificulta alterar contrato recorrente. **Decisão funcional aprovada:** slot estável,
semanal/mensal/anual ancorados, segmento novo por mudança permanente de frequência
ou âncora estrutural (AJ-01), ajuste ao último dia em mês curto,
sem ajuste automático por feriados. **Impacto financeiro:** não há nova dívida ao versionar.
**Exemplo:** fevereiro 31→28 e adiamento a 02/03 continuam um único slot; março
tem outro. **Relação:** detalha P4-03/04; identidade lógica aprovada, estrutura física pendente.

### A-DC02 — Estimativa, devido e critério de quitação

**Problema:** montante pago não prova o total devido. **Alternativas e riscos:**
quitar ao atingir V confunde estimativa com dívida; exigir sempre valor fixo impede
conta variável; D explícito permite parcial mas exige confirmação adicional.
**Decisão funcional aprovada:** V e D separados; confirmação de D na revisão,
inclusive em série fixa e sem tela redundante; sem D não declarar
quitada; inferior deixa resto, superior informa excesso com reconhecimento
explícito ou revisão de D, nunca crédito automático. **Impacto financeiro:** só
acompanha fatos, sem reescrever saldo/consumo. **Exemplo:** V100/E90 pode ficar
resto10 com D100 ou atendida com D90 e diferença registrada. **Relação:** P4-02/05/06.

### A-DC03 — Parciais e compartilhamento de uma origem

**Problema:** vários pagamentos atendem uma ocorrência; um Pix pode cobrir várias.
**Alternativas e riscos:** N→1 atende a diretriz com menor complexidade, mas deixa
Pix agregado sem distribuição completa; N↔N resolve o caso com controle global
de capacidade e revisões cruzadas; duplicar fato para repartir viola integridade.
**Decisão funcional aprovada:** N→1 agora, valor alocado ≤ origem, sem partilhar restante entre
ocorrências inicialmente. **Impacto financeiro:** nenhuma dupla satisfação.
**Exemplo:** Pix200 pode alocar100 a novembro, restante100 fica explícito e dezembro
não quitado; N↔N dependerá de contrato próprio. **Relação:** parciais P4-05 aprovados,
com a limitação N→1 conscientemente aceita.

### A-DC04 — Cartão: atendimento versus liquidação

**Problema:** compra, parcela e pagamento são estágios diferentes. **Alternativas
e riscos:** tratar compra como banco pago inventa liquidez; ratear fatura paga
por item inventa prioridade; mostrar realização da compra e estado agregado
da fatura preserva S2, sem atestar quitação individual. **Decisão funcional aprovada:** terceira
opção, sem misturar banco/cartão na mesma ocorrência inicialmente. **Impacto
financeiro:** consumo uma vez, caixa só no pagamento. **Exemplo:** assinatura40
em fatura300 com pagamento100 não prova qual item foi liquidado. **Relação:** P4-05/06/10.

### A-DC05 — Correção, desassociação e desfazer

**Problema:** fato antes válido deixa de existir economicamente. **Alternativas
e riscos:** manter quitada mente; bloquear correção/undo amplia contrato antigo;
seguir substituto automaticamente oculta escolha; reavaliar e reassociar
explicitamente preserva história com revisão adicional. **Decisão funcional aprovada:** última,
desassociação por evento, sem bloqueio novo em S0–S3. **Impacto financeiro:** só
fluxos atuais compensam; E válido cai e restante/revisão reaparece. **Exemplo:**
40+60 corrigidos para40+50 pedem novo vínculo e deixam10. **Relação:** P4-05/11.

### A-DC06 — Datas diferentes e exceção isolada

**Problema:** antecipação/atraso/adiamento não devem alterar identidade ou diário.
**Alternativas e riscos:** igualdade total bloqueia pagamentos legítimos; mover
fato para coincidir viola S1/S2; permitir diferença revisada preserva datas mas
requer mensagem clara. **Decisão funcional aprovada:** terceira, com exceção sobre slot,
inclusive sobre restante parcial, sem mexer série ou fato. **Impacto financeiro:**
mantém cortes históricos. **Exemplo:** previsto05/11 pago06/11 continua pago06;
S3 link de arquivo com manual05 continua recusado por D2. **Relação:** P4-03/05.

### A-DC07 — Vigência, protegidas, pausa e cancelamento

**Problema:** alteração em massa não pode reescrever parcelas já vinculadas.
**Alternativas e riscos:** atualizar tudo perde história; congelar toda a série
inviabiliza ajuste; alterar slots livres e exigir revisão dos protegidos é
conservador, pode exigir resolução manual. **Decisão funcional aprovada:** terceira,
sem recuperação automática de cobranças de períodos pausados e corte de nova
cadência após protegidas. **Impacto financeiro:**
não duplica cobranças nem cancela fatos. **Exemplo:** reajuste110 atualiza dezembro
livre, não janeiro com pagamento40. **Relação:** P4-03/04, com segmentação alinhada a AJ-01.

### A-DC08 — Vencidos, desconhecidos e histórico recomposto

**Problema:** atrasado pode desaparecer; consulta antiga pode incluir pagamento
futuro ou fingir conhecimento da época. **Alternativas e riscos:** renovar atraso
duplica cobrança; zerar desconhecido subestima; manter pendência e qualificação
é fiel, sem total completo garantido; reconstrução bitemporal completa amplia
escopo. **Decisão funcional aprovada:** pendência explícita, resíduo confirmado/estimado/null,
corte recomposto com D atual aplicável (AJ-02), separado da trilha, sem visão
“sabida em T”. **Impacto financeiro:**
não altera datas nem confirma recebimento. **Exemplo:** energia sem V com pagamento40
tem E40 e restante desconhecido. **Relação:** P4-02/05/06; fórmula final é B.

### A-DC09 — Devoluções e excesso

**Problema:** refund real não é erro de registro nem dinheiro livre para realocar.
**Alternativas e riscos:** reabrir tudo automaticamente pode cobrar outra vez;
ignorar devolução deixa estado enganoso; gross + líquido S2 + revisão explícita
preservam fatos. Modelar devolução bancária integral agora amplia contrato S1.
**Decisão funcional aprovada:** terceira para cartão; AJ-03 admite ambiguidade
explicitamente não resolvida nesta versão. Banco fica revisão informativa até contrato
próprio, sem comando financeiro novo. **Impacto financeiro:** não fabrica receita,
crédito bancário ou reutilização do reembolso. **Exemplo:** compra100/refund20 mantém
cobrança bruta100, consumo líquido80, estado com devolução; nenhuma saída extra20
ou entrada bancária20 inventada. **Relação:** P4-05/06, S1-D/S2 preservados.

### A-DC10 — Horizonte de calendário e continuidade das consultas

**Problema:** calendário precisa ser finito sem ocultar cobranças. **Alternativas
e riscos:** geração sem limite consome recursos; truncar total omite dívida;
janela explícita paginada com recusa de consulta ampla mantém completude declarada.
**Decisão funcional aprovada:** terceira, com padrão90 dias/máximo12 meses; limite técnico
de itens deve ser demonstrado depois, sem importar automaticamente500 da S3.
**Impacto financeiro:** nenhuma quitação ou soma integral baseada só na primeira
página; atrasados fora da janela aparecem como pendência não coberta. **Exemplo:**
consulta de novembro não cancela aluguel vencido em outubro. **Relação:** P4-04/12;
horizonte de projeção B terá contrato próprio. Os90 dias/12 meses operacionais
estão aprovados; quantidade técnica de itens/cursor continua sujeita a revisão.

## Ajustes aprovados — rastreabilidade nas seções funcionais

| ID | Solução aprovada pelo proprietário | Integração no contrato |
| --- | --- | --- |
| AJ-01 | Exceção individual mantém slot; valor versiona; frequência/âncora permanente segmentam prospectivamente, sem sobrepor protegidas | Seções3.3/4.1; A-DC01/07 |
| AJ-02 | D atual aplicável na posição recomposta, só fatos até o corte, aviso da revisão posterior e trilha no instante real; sem reprodução bitemporal completa | Seções5/9; A-DC02/08 |
| AJ-03 | Devolução sem destinação segura permanece em revisão, inclusive sem resolução nesta versão; sem rateio ou quitação inventados | Seção7.2; A-DC09 |
| AJ-04 | Calendário filtra data prevista efetiva/ajustada, preserva identidade nominal, acessa vencidos fora da janela e não duplica/omite entre páginas | Seções4.2/9; A-DC06/10 |
