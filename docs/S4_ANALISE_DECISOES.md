# S4 — Análise arquitetural e financeira das decisões

27/10/2026. **Análise para decisão do proprietário; nenhuma recomendação aprovada.**
Base inspecionada: `cfbe546`, branch `docs/s3-encerramento-s4-preliminar`, sobre
o merge S3 `5631ee30479f39ba15363b5a22b1998b75082126`. O
[plano preliminar](S4_PLANO_PRELIMINAR.md) permanece inalterado como proposta histórica.
Este documento não cria contrato financeiro, schema, RPC, tela ou autorização de
implementação. Todos os exemplos são conceituais, com dados fictícios.

## 1. Resumo executivo

A divisão S4-A–F cobre M4/B08/B11/B12/B13, mas precisa de decisões sobre identidade
de ocorrência, substituição de estimativas por fatos e métrica de orçamento antes
de começar. O maior risco é contabilizar duas vezes o mesmo compromisso na
projeção, mesmo sem duplicar o diário. Outro risco é considerar uma ocorrência
realizada para sempre depois que seu lançamento foi neutralizado por S1/S2/S3.

Recomendo planejamento separado do diário; realização inicial por **vínculo
explícito a fato já existente**; projeção conservadora por padrão; orçamento de
consumo integral na compra; reservas virtuais sem nova movimentação; hábitos sem
XP. Esses são recortes propostos, não requisitos novos já aprovados.

Antes de S4-A: fechar P4-01/02/05/06/10/11/12 no recorte A e o núcleo temporal de
P4-03/04. Detalhes de orçamento, metas e hábitos podem ser decididos antes das
respectivas fatias, mas seus conceitos de consumo, reserva e evidência não podem
ser substituídos implicitamente por campos genéricos de previsão.

Ordem recomendada: contratos transversais → A → B → C e D → E → F. C/D podem ser
independentes após A; E de hábitos simples não depende tecnicamente de metas,
embora o marco completo B13 dependa de B12. F consolida; acessibilidade, integração,
autorização e testes acompanham cada entrega vertical desde A.

**Situação:** suficiente para deliberar, insuficiente para autorizar migrations ou
frontend. Homologação humana S0–S3 continua pendente; resultados automatizados
anteriores não foram reexecutados nem usados como aprovação das propostas S4.

## 2. Fontes, precedência e dependências reais

Foram lidos integralmente AGENTS, plano S4, os três specs, estado atual, decisões
S0, contrato D1–D7 e critérios S3. Contratos S1/S2 e trechos de implementação/testes
abaixo foram consultados para verificar as fronteiras. Requisito amplo não
substitui contrato aprovado; código comprova implementação, não aprova S4.

| Fonte | Evidência relevante e consequência |
| --- | --- |
| [PRD](specs/01_PRD_v1.0.md), RF-03/05/06/07/08/09 | Datas distintas quando aplicáveis; recorrências previstas; orçamento/objetivos; consumo versus caixa; associação a recorrência; hábitos e XP futuro |
| [Arquitetura](specs/02_ARQUITETURA_E_REGRAS_v1.0.md), §3/4/6/8 | Entidades conceituais não são DDL; projeção separada; consumo integral no crédito; estados de compromisso e T08/T10/T12/T14 |
| [Roadmap](specs/03_ROADMAP_E_CRITERIOS_v1.0.md), M4/B08/B11–13 | Dependências de planejamento; B14/M5 reservam gamificação/beta; não há contratos aprovados chamados S5/S6 |
| [S0](DECISOES_S0.md), complemento v0.2 | Corte inclusivo; `account_balances` integral pode incluir eventos postados futuros; somas numeric/texto; não usar a view integral como saldo de hoje |
| [S1-C](S1_C_CONTRATOS_FINANCEIROS.md), §2/3.3/5/6 | Postagem pessoal até dia autorizado; categoria atual em períodos passados; revisão/CAS; paginação ao vivo não autoriza somar páginas para obter totais |
| [S1-D](S1_D_CONTRATO_COMPENSACAO.md), itens 2/5/8 | Correção na data original; substituto pode ser corrigido; histórico financeiro é recomposto, sem editar originais |
| [S2](S2_PLANO_IMPLEMENTACAO.md), D1–D5, e [complemento](S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md) | Agenda versionada, consumo na compra, pagamento sem consumo, crédito sem entrada bancária, estorno real na sua data versus correção retroativa |
| [S3 D1–D7](S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md) e [RPCs](S3_CONTRATOS_RPC.md) | Reconcilia fatos efetivos, data/partida exatas; identidade forte não é identidade de previsão; desfazer conservador não conhece planejamento |
| [Critérios S3](S3_CRITERIOS_ACEITE.md) | Regressões de datas, claims/cadeias, RLS, replay, concorrência, COMMIT e HTTP 500 a preservar |
| [Estado atual](ESTADO_ATUAL.md) | S0–S3 na main, planejamento geral ausente, ambiente local fictício, homologação humana pendente |

### Conferência estática de código e testes

| Arquivo / símbolo inspecionado | O que existe de fato |
| --- | --- |
| [Domínio](../packages/domain/src/index.ts): `dateInMonth`, `addMonthsClamped`, `cardCycleForDate`, `planCardInstallments` | Dinheiro bigint; operação até 900000000000000 centavos; datas 1900–9999; calendário com âncora; 1–120 parcelas. Seleção de versão do cartão pertence ao servidor |
| [Leitura S2](../supabase/migrations/20261016013000_s2_card_reads.sql): `get_personal_cards` | Corte/as_of, horizonte e período; consumo à vista + crédito; caixa menos faturas remanescentes até horizonte, incluindo vencidas; agregados textuais. É definer autenticada, não invoker |
| [Modelo S2](../supabase/migrations/20261016010000_s2_card_model.sql): `card_agenda`, e [operações](../supabase/migrations/20261016011000_s2_card_operations.sql): `card_post` | Crédito segue ordem de faturas, estorno pertence à compra-raiz e não tem classificação independente; exemplos de estorno não podem presumir abatimento da primeira parcela |
| [Cards.tsx](../apps/web/src/features/cards/Cards.tsx) e [contratos web](../apps/web/src/features/cards/contracts.ts) | Rótulos consumo/caixa e limite da projeção S2; parser confere `cash - obligations = projected`. Não suporta fórmula geral S4 |
| [Panorama](../apps/web/src/features/ledger/Dashboard.tsx) e [resumo SQL](../supabase/migrations/20261026224642_s3_period_summary_correction_lookup.sql) | Indicador S1 é despesa à vista; não pode ser renomeado como consumo total nem servir sozinho ao orçamento com cartão |
| [Importação SQL](../supabase/migrations/20261024061811_s3_imports.sql): `import_entry_effective`, `confirm_personal_import`, `undo_personal_import` | Reconhece abertura/receita/despesa/transferência/pagamento efetivos; S3 cria só receita/despesa; vínculos e claims auditáveis; locks S3→cartões→recursos S1; undo não consulta entidades S4 |
| [Classificação/candidatos](../supabase/migrations/20261027130000_s3_import_lookup_bounds.sql) | Guardas e consultas privadas têm verificação de contrato; não adaptar S4 substituindo seus corpos ou invalidando fingerprints |
| [Importador web](../apps/web/src/features/imports/Imports.tsx) | Distinção bruto/novas postagens; escolha explícita de candidato/cadeia; futuros requerem exclusão; sem ligação direta a previsões |
| [Testes S2](../supabase/tests/cards.test.mjs), [calendário](../packages/domain/tests/cards.test.ts), [Panorama diferencial](../supabase/tests/period-summary-equivalence.test.mjs), [cadeia S3](../supabase/tests/imports-chain.test.mjs) | Casos existentes de consumo/caixa/créditos, âncora civil, correção, reconciliação e COMMIT. Leitura dos testes não significa execução nesta análise |

Não há motor geral de recorrência, orçamento, meta, projeto ou compromisso
implementado no domínio/features/migrations inspecionados. A agenda S2 e helpers
de calendário são dependências reutilizáveis, não implementação antecipada da S4.

## 3. Avaliação da divisão S4-A–F

| Fatia | Avaliação crítica | Ajuste recomendado, sujeito a aprovação |
| --- | --- | --- |
| A — previsões/projeção | Base correta, mas fórmula isolada não resolve identidade, vinculação e correções | Entregar previsão bancária simples + leitura coerente; definir desde A a interface conceitual de origem cartão, sem fingir calendário S4 completo |
| B — recorrências/assinaturas | Depende de A; template não pode ser o próprio fato | Âncora imutável, versões por vigência e identidade estável de ocorrência; assinatura é especialização de recorrência, não segundo motor |
| C — orçamento | Não exige B para medir consumo realizado; depende das definições de A para previsto | Primeiro categoria/período mensal, sem rollover; consumo conforme S1/S2, sem distribuir consumo pela parcela |
| D — metas/projetos | Meta não exige orçamento cadastrado; simulação não é compromisso assumido | Reserva virtual explícita e cenários separados; projeto aceito gera referências a previsões, sem cópias independentes |
| E — hábitos/compromissos | Hábito de revisão é independente de C/D; orçamento/meta usam suas métricas | Começar simples, depois ligar tipos budget/goal; mesmo histórico versionado, sem motor de recompensas |
| F — integração | Útil como conclusão, perigoso como primeira integração | Panorama/calendário, modo discreto e acessibilidade presentes em A–E; F fecha matriz cruzada e homologação |

## 4. Matriz das 12 decisões — alternativas, impactos e recomendação

Todas as seções abaixo têm **aprovação pendente**. Valores de limites sugeridos
são propostas de produto a validar, não parâmetros já homologados.

### P4-01 — Recorte, ordem e autorizações

**Decidir:** entregas mínimas, dependências e exclusões de S4, distinguindo aprovação
do desenho de autorização para implementar. Fonte: roadmap M4/B08/B11–13.

**Alternativas:** (a) todas as funções de uma vez: integração ampla, revisão e
diagnóstico difíceis; (b) fatias verticais A–F: resultados verificáveis e mudanças
menores, exige contratos transversais prévios; (c) só calendário/recorrências:
entrega menor, mas adia partes de M4 e precisa de redução explícita de escopo.

**Recomendo (b):** A, B, C/D, E, F, com integração contínua. Nada de cron, execução
de pagamentos, importação de cartão, juros automáticos ou XP nesta S4.

**Financeiro:** não introduz nova natureza contábil. **Técnico:** domínio → contrato
aditivo aprovado → PostgreSQL/RLS/RPC → UI → testes de cada fatia; evitar framework
genérico de workflows. **Riscos:** telas sem backend, antecipação de beta, tentar
resolver parcelamento ou importação ampliando contratos existentes.

**Exemplo:** A permite prever aluguel de R$ 1.000 sem postar; B replica a intenção
nos meses seguintes; só o fluxo financeiro aprovado registra o aluguel pago.
**Depende de:** nenhuma para o recorte; validar viabilidade em P4-11/12 antes de
executar. **Aprovar:** escopo, exclusões e sequência; execução é autorização separada.

### P4-02 — Estados, incompletude e ciclo da previsão

**Decidir:** o que constitui previsão utilizável e quais transições mudam projeção,
sem confundir intenção, obrigação financeira reconhecida e realização.

**Alternativas:** (a) status único pendente/pago: simples, perde pausa, valor
desconhecido e vínculo corrigido; (b) estados de negócio + qualificação de dados e
vínculo derivados: expressivo sem multiplicar enumerações; (c) event sourcing
universal: histórico rico, custo desnecessário para toda a aplicação.

**Recomendo (b):** intenção planejada, cancelada ou dispensada explicitamente;
adiamento como revisão de data, com motivo; atraso derivado de vencimento/dia
financeiro, não status gravado por relógio cliente. Valor/data podem faltar:
nesse caso, previsão incompleta, visível e fora da soma numérica, com aviso de
que o total não cobre todos os itens. Não transformar desconhecido em zero.
Valor zero explicitamente confirmado significa ocorrência sem cobrança, sem
lançamento zero. Direção separada e magnitude não negativa; negativa só em
impactos derivados. Realização é comprovada pelo vínculo efetivo de P4-05.

**Financeiro:** criar/editar/cancelar não toca saldo, receita, consumo ou passivo.
**Técnico:** tipos discriminados, validação JSON fechada no servidor, revisões/CAS,
trilha e RLS por espaço; UI distingue incompleto, atrasado e realizado. Testar
transições, nulidade, limites, duas abas e perda de resposta. **Riscos:** soma
enganosa, cancelamento que apaga pagamento, corrigir um fato mantendo status pago.

**Exemplo:** energia de 15/11/2026 sem valor: saldo R$ 3.000; projeção mostra
R$ 3.000 calculáveis **mais uma saída sem estimativa**, não “R$ 3.000 livres”.
Após estimativa explícita de R$ 180, calcula R$ 2.820. **Depende de:** P4-01;
P4-05/06/11 fecham elegibilidade. **Aprovar:** estados, zero, incompletude e
transições; nomes internos finais só no contrato posterior.

### P4-03 — Frequência, âncora e calendário civil

**Decidir:** recorrências fixas/variáveis, datas de compra/vencimento, vigência,
pausas e cancelamento, incluindo relação com calendário S2.

**Alternativas:** (a) somar dias ou meses sobre a última ocorrência: barato, deriva
31→28→28 e confunde anual com 365 dias; (b) gerar por âncora civil original:
determinístico e compatível com S2; (c) linguagem RRULE completa, feriados e dias
úteis: flexível, amplia complexidade e homologação sem requisito fechado.

**Recomendo (b):** semanal por data-âncora + múltiplos de sete dias civis; mensal
por dia preferido; anual por mês/dia original. Em mês curto, usar último dia,
retornando à âncora no seguinte; 29/02 anual vira 28/02 em ano comum. Sem ajuste
automático de feriado/fim de semana. Valor fixo ou estimativa variável explicitamente
informada; último valor pode ser sugestão, nunca nova certeza silenciosa.

Adiar uma ocorrência não move a série inteira. Reajuste/pausa/cancelamento têm
vigência explícita: “esta”, “esta e futuras não realizadas” ou “encerrar série”;
não editar fatos/versões antigas. Pausas não acumulam cobranças retroativas por
padrão; retomada conserva âncora, sem recuperar meses pulados sem nova decisão.
Ocorrência já vinculada não muda por editar template. Estimativas vencidas sem
fato exigem tratamento explícito, não somem porque a série foi cancelada.

**Financeiro:** previsão bancária usa vencimento; fato usa ocorrência/liquidação
reais do fluxo existente. No cartão, data estimada de compra e ciclo previsto
são distintos do vencimento; selecionar versão de ciclo autorizada no servidor,
sem alterar fatura/parcelas S2. **Técnico:** domínio puro, versões/ranges e
unicidade de ocorrência, RLS/RPC CAS; UI com prévia da mudança; testes meses
curtos, DST/fuso, limite 9999 e calendário alterado. **Riscos:** deriva, lacunas,
duas versões gerando mesma cobrança, atribuir feriado bancário não homologado.

**Exemplo:** dia 31: 31/01/2027, 28/02, 31/03. Adiar fevereiro para 02/03 não
elimina a ocorrência de março nem cria segunda ocorrência de fevereiro.
**Depende de:** P4-02/05; fechar com P4-04/11. **Aprovar:** cadências iniciais,
âncoras, pausa/retomada, vigência e semântica das duas datas do cartão.

### P4-04 — Geração, identidade de ocorrência e limites

**Decidir:** quando previsões são calculadas/persistidas, sua identidade e limites
de leitura/escrita; diferenciar versão da regra de identidade da cobrança.

**Alternativas:** (a) criar anos de ocorrências antecipadamente: simples de
consultar, acumula lixo e atualizações; (b) calcular tudo em memória na leitura:
baixo armazenamento, difícil auditar exceções/vínculos; (c) modelo híbrido com
regra versionada, expansão determinística e materialização explícita de exceção/
vínculo: menor estado, exige regra precisa; (d) cron: desnecessário no uso local.

**Recomendo (c):** leitura sem mutação; gerar sugestões no horizonte e gravar
somente por ação explícita. Identidade lógica por série + posição ancorada,
independente da data adiada e da versão. Alteração de cadência cria segmento de
vigência sem sobreposição; ocorrências materializadas preservam identidade,
pendentes antigas são canceladas/substituídas explicitamente, sem recriação oculta.

Proposta inicial: horizonte padrão 90 dias, máximo 12 meses; páginas até 100 itens,
limite de 500 ocorrências elegíveis por cálculo, a homologar em P4-12. Acima disso,
recusar cálculo completo e pedir redução de escopo; nunca somar primeiras páginas
e apresentar como total. Esse limite é novo e não deriva automaticamente do lote
S3. Anuais dentro do horizonte devem continuar visíveis; datas além de 9999 falham.

**Financeiro:** geração não posta nem cria dívida S2. **Técnico:** unicidade
composta de espaço/série/posição; RPC para exceções, RLS, paginação e resumo
integral com mesma referência; cliente não é autoridade. **Riscos:** GET que
grava, explosão de volume, IDs dependentes da versão, dois acessos duplicando
ocorrência, divergência de expansão TS/SQL. Testar equivalência e concorrência.

**Exemplo:** reajustar academia de R$ 100 para R$ 110 em dezembro mantém a
identidade da cobrança de dezembro, registra revisão e não gera R$ 210.
**Depende de:** P4-02/03/11; limites aprovados em P4-12. **Aprovar:** híbrido,
identidade, horizonte, teto e comportamento conservador quando excedido.

### P4-05 — Realização, vínculos e mudanças posteriores

**Decidir:** como uma intenção deixa de compor o previsto ao corresponder a fato
efetivo; como correções, estornos, desfazer e múltiplos pagamentos afetam o vínculo.

**Alternativas:** (a) marcar pago sem referência: fácil, não auditável; (b) gerar
fato e vínculo em duas chamadas como se atômicas: não aceitável; (c) novo
orquestrador transacional que reutiliza S1/S2: UX melhor, nova superfície de locks
e idempotência; (d) vincular explicitamente fato já postado, sem criação S4:
menos superfície e preserva contratos, com dois passos visíveis ao usuário.

**Recomendo (d) inicialmente**, deixando (c) para autorização própria se desejado.
Fato pode vir do fluxo S1/S2 ou da S3; depois uma operação de metadados S4 associa
a ocorrência. A ocorrência continua pendente de revisão até esse vínculo; não
afirmar que registrar no formulário S1/S2 concluiu o planejamento. Pendências
de associação tornam a projeção potencialmente sobreposta, com aviso; não há
deduplicação por nome/data/valor nem garantia automática contra intenção duplicada.

Um fato de consumo/recebimento efetivo satisfaz no máximo uma ocorrência de
recorrência inicialmente. Referências auxiliares de projeto/orçamento não
criam outras saídas. Não suportar divisão de um pagamento por várias ocorrências
nem vários pagamentos parciais de uma ocorrência nesta primeira versão; apresentar
limitação, não fabricar fato agregado. Valor/data efetivos podem diferir da
estimativa: revisar diferença, motivo e encerrar a intenção explicitamente, sem
modificar o fato. Para realização, uma assinatura no cartão aponta à **compra S2**;
pagamento de fatura liquida a fatura, não cada assinatura novamente. Não usar
abertura ou transferência como pagamento de despesa/recebimento de receita.

O vínculo tem origem imutável, autor, instante e versão; sua validade atual é
derivada. Original corrigido/neutralizado torna a associação pendente de revisão;
mostrar substituto compatível, mas não segui-lo automaticamente. Sem válido, não
suprimir a previsão silenciosamente; exibir incerteza até cancelar, reestimar ou
selecionar o substituto. Estorno real de compra não reabre assinatura automaticamente:
houve cobrança, depois devolução; refund afeta consumo/crédito conforme S2.

**Financeiro:** vínculo não posta nada, não grava FITID e não substitui claim.
S3 continua exigindo conta/data/valor/sinal exatos para vincular **arquivo a fato**;
previsto→fato é relação diferente. Importação cria/vincula fato, depois S4 o
associa, sem mudar payload ou snapshot S3. **Técnico:** nova escrita de metadados
com RLS/FKs de mesmo espaço, unicidade, CAS, recibo e verificação sob locks
compatíveis. Consultas derivam efetividade autorizada, com testes de COMMIT.

**Riscos:** vínculo permanece “pago” após undo; nova FK/trigger impede correção
legítima; guardar recibo como saldo; travar A→B e B→A. Não acrescentar dependência
bloqueante às RPCs S1/S2/S3 existentes. Undo S3 preserva a trilha S4 mas invalida
derivadamente sua satisfação; não apagar vínculo nem exigir nova regra D5. Se
essa garantia não puder ser implementada aditivamente, parar e propor alternativa
antes de código. Reutilizar helper privado não significa conceder EXECUTE ao cliente.

**Exemplo:** aluguel previsto R$ 1.000 em 05/11, despesa real R$ 980 em 06/11:
vínculo explícito com diferença registrada remove a estimativa inteira, saldo
reflete só R$ 980. Se a despesa for cancelada por S1-D, a associação exige revisão;
não recriar automaticamente R$ 980 nem alterar a data bancária.
**Depende de:** P4-01/02 e contrato P4-11; P4-06 define projeção pendente.
**Aprovar:** link-only inicial, cardinalidade, divergências, neutralização e
limitação de pagamentos parciais; wrapper futuro exige novo aceite.

### P4-06 — Fórmula, cenários, corte e dupla contagem

**Decidir:** quais fatos entram na projeção, quando, em quais contas, e como
representar estimativas incompletas, atrasados, receitas incertas e cartões.

**Alternativas:** (a) realizado + todas estimativas: otimista e pode prometer renda;
(b) conservador padrão sem recebimentos ainda previstos, cenário estimado opcional:
prudente e transparente, precisa de legenda; (c) probabilidade automática:
complexo, confiança fictícia sem dados/requisito homologado.

**Recomendo (b).** Base é saldo real de ativos no corte financeiro do servidor,
nunca passivo somado como caixa. Para horizonte H: base + impactos bancários
postados posteriores ao corte até H (se houver legado S0) − obrigações S2
remanescentes elegíveis − saídas bancárias previstas ainda não satisfeitas −
saídas estimadas de cartão ainda não representadas em agenda S2; cenário estimado
adiciona receitas previstas elegíveis. A fórmula exige identidade de origem
entre fontes; não basta somar os totais de módulos.

Fato S0 futuro já postado não é previsão S4: mostrar separadamente e respeitar
saldo por corte; ao incluí-lo no horizonte, suprimir estimativa explicitamente
vinculada. Pagamento S0 futuro em passivo legado não deve ser deduzido outra vez
como fatura S2; passivos legados não ganham agenda fictícia. Não criar novos
fatos futuros por S4. Trata-se de fronteira existente, não migração de legado.

Cartão: compra estimada gera **estimativa de saída na futura fatura**, não débito
bancário na data da compra. Após vínculo à compra S2, agenda real substitui essa
estimativa; somar só restante das faturas com vencimento até H, incluindo vencidas,
com créditos aplicados uma vez. Pagamento reduz base e restante, sem segunda
dedução. Crédito de cartão não é caixa disponível nem entrada futura garantida.

Saídas previstas vencidas não realizadas permanecem em bloco “pendentes vencidas”
incluído conservadoramente, sem alterar vencimento; receita vencida não entra no
conservador. Sem estimativa/data, apresentar contagem e total incompleto, não
limite garantido. Vínculo em conflito mantém aviso de cobertura incerta. Recorte
por conta exige saída atribuída; itens sem conta ficam em bloco não alocado no
consolidado. Conta preferida de pagamento S2 não prova qual banco será debitado:
não atribuir fatura silenciosamente a essa conta. Transferências previstas não
são novo tipo inicial; transferências realizadas somam zero no consolidado e
preservam efeitos nos recortes individuais.

**Financeiro:** projeção pode ser negativa, não bloqueia fato legítimo; reserva
virtual aparece em indicador separado, não reduz base nem projeção bancária.
**Técnico:** leitura nova e versionada, uma visão coerente de corte/fontes/revisões,
RLS, dinheiro textual e índices medidos; nenhuma alteração na resposta S2 ou em
seu parser `cash - obligations`. UI exibe premissas e menor caixa estimado no
percurso, pois saldo positivo em H pode esconder falta de caixa antes. Testar
equações, datas, legacy futuro, concorrência e ausência de truncamento.
**Riscos:** dupla contagem entre fontes, saldo de corte misturado ao integral,
entrada incerta apresentada como disponível e fatura debitada de conta presumida.

**Exemplo:** base R$ 2.000, fatura pendente R$ 300, aluguel R$ 1.000 e salário
estimado R$ 2.500: conservador R$ 700, estimado R$ 3.200. Ambos permanecem
estimativas; saldo real R$ 2.000. **Depende de:** P4-02/03/04/05/11.
**Aprovar:** modo padrão, fórmula, limites, atrasados, recorte de conta e cobertura
incompleta. Compatibilidade com S2 não significa substituir sua projeção atual.

### P4-07 — Orçamento: métrica, período e revisões

**Decidir:** teto por categoria/período, reconhecimento de usado/comprometido,
alterações de teto, estornos, reclassificação e saldo transferido entre períodos.

**Alternativas:** (a) caixa: intuitivo para pagar contas, mas parcela/fatura perde
categoria de consumo e pode duplicar compra; (b) consumo: alinha S1/S2, compra
parcelada usa total na compra; (c) competência por parcela: útil para outro tipo
de planejamento, conflita se apresentada como consumo S2; (d) ambas métricas
alternáveis: flexível, maior risco de rótulos/comparações inconsistentes.

**Recomendo (b) inicialmente**, mantendo fluxo de caixa na projeção. Orçamento
mensal civil por categoria de despesa, um teto ativo por categoria/mês; sem
sobreposição de categorias agrupadas, sem rollover automático. Novos períodos
personalizados são evolução da S4-C se aprovados antes, não necessidade de A.
Categoria não classificada tem bloco visível; não presumir gasto total coberto.

Usado = despesa à vista líquida de correções + compras S2 integrais − estornos
reais do período, por categoria atual; abertura/transferência/pagamento não entram.
Comprometido previsto = consumo estimado ainda não substituído por fato naquele
período; não é dívida reconhecida nem parcela de compra já consumida. Disponível
após previsões = teto − usado − comprometido estimado, com incompletude indicada;
mostrar também teto − usado. Negativo é excesso, não clamp para zero.

Reclassificação atual recompõe categorias de meses passados, coerente com S1-C.
No cartão, recomenda-se atribuir o estorno à categoria atual da compra efetiva
da mesma raiz/cadeia, pois S2 não classifica estorno independentemente. Sem
categoria, manter bloco não classificado; referência ambígua exige sinalização,
nunca sumir com o valor. Essa atribuição é proposta de leitura S4 a aprovar,
não uma funcionalidade por categoria já fornecida pela leitura S2 atual.

Correção de erro recompõe data original S1-D/S2; estorno real reduz consumo na
data do estorno S2, podendo deixar consumo líquido negativo num mês. Crédito
aplicado à fatura não reduz consumo novamente. Teto alterado no mês exige motivo
e versão; visão corrente recalcula disponível, preservando valores anteriores
na trilha. Relatório congelado “como se sabia naquela data” não existe hoje;
não prometê-lo sem modelo temporal próprio.

**Financeiro:** teto não move dinheiro nem impede registrar gasto real. **Técnico:**
leitura nova por categoria unindo trilhas S1/S2, RLS/CAS/recibos; totais não podem
vir da página de histórico ou apenas `expense_minor` S1. Períodos civis adjacentes
podem ser modelados semiabertos internamente, traduzindo aos cortes inclusivos
existentes, sem mudar RPCs S0–S3. UI explica total na compra e restituições.
**Riscos:** dupla contagem, distorção de orçamento por parcela, teto aumentado
apagando excesso anterior, soma de tetos como disponibilidade bancária.

**Exemplo:** teto R$ 800 em novembro, compra R$ 600 em 3x e estorno R$ 100 no
mesmo mês: usado R$ 500; caixa não muda até pagamento; primeira fatura não se
torna automaticamente R$ 100 — crédito segue agenda S2. **Depende de:** P4-02/05/06/11;
P4-03/04 quando houver recorrências. **Aprovar:** métrica, mês, sem rollover,
categorias, regra de estorno e recomposição histórica/versionamento do teto.

### P4-08 — Metas, reservas, projetos e aportes

**Decidir:** evidência de progresso, alocação do mesmo dinheiro a várias metas,
revisão de alvo/prazo e passagem de simulação de projeto a compromisso.

**Alternativas:** (a) progresso autodeclarado irrestrito: simples, pode superar
dinheiro existente; (b) conta exclusiva por meta: verificável, obriga estrutura
bancária e transferências desnecessárias; (c) reserva virtual rastreável, com
contas-fonte e progresso derivado das alocações: separa intenção de dinheiro;
(d) aportes por eventos: auditável, mas transferência não prova dinheiro guardado
se já foi gasto depois.

**Recomendo (c) inicial:** uma única autoridade de alocação virtual, com meta,
valor, conta-fonte e motivo; conta não precisa ser exclusiva. Progresso é reserva
líquida atribuída, não soma simultânea de reserva + transferência + autodeclaração.
Vínculo a transferência pode ser evidência auxiliar futura, nunca novo progresso
automático. Criar/aumentar reserva exige cobertura no saldo positivo das contas
selecionadas e nas reservas existentes, sob revisão/lock; permitir déficit depois
de gasto real, sem bloquear gasto S1/S2 ou redistribuir reservas silenciosamente.
Mostrar cobertura insuficiente; meta não é garantia de liquidez após obrigações.

Alvo/prazo/contribuição periódica são revisões auditáveis, valores monetários
exatos; sugestão por período com arredondamento explícito, sem lançamento.
Liberar reserva pode reduzir progresso atual sem apagar conquistas históricas
do hábito. Projeto é cenário desligado da projeção principal; promovê-lo cria
previsões referenciadas uma vez. Pagamento parcelado projetado não cria compra
S2; compra real substitui cenário/previsões após vínculo explícito.

**Financeiro:** reserva não muda caixa/patrimônio; mostrar “reservado virtual” e
“não reservado” separados, nunca subtrair reserva duas vezes como saída. **Técnico:**
RLS, revisões, exclusão de alocação duplicada, serialização de aumentos; nenhuma
coluna editável de saldo bancário. UI de cobertura/alvo/próximos aportes;
testes de duas metas concorrentes, gasto posterior e correção do fato-base.
**Riscos:** reserva fictícia, percentuais sem base, meta de gasto confundida com
acumulação, retorno de investimento presumido. Metas de acumulação e projetos
de gasto são tipos distintos.

**Exemplo:** R$ 1.000 em contas, reservas R$ 300 viagem + R$ 200 emergência:
progresso R$ 500, não reservado R$ 500, caixa R$ 1.000. Transferir R$ 200 entre
contas não aumenta progresso. **Depende de:** P4-02/05/06/11; P4-07 só para visão
compartilhada, não exige orçamento cadastrado. **Aprovar:** autoridade de progresso,
cobertura, contas, liberação, tipos de projeto/meta e promoção de cenário.

### P4-09 — Compromissos, evidência e ajuste sem punição

**Decidir:** habit/budget/goal, janelas, frequência, tolerância, conclusão, pausas
e evidência, sem implementar recompensas opcionais futuras.

**Alternativas:** (a) checkbox livre: fácil, evidência ambígua; (b) toda conclusão
automática por saldo/gasto: baixa fricção, falsos positivos; (c) prova interna
referenciada quando inequívoca + autodeclaração identificada: equilibrado;
(d) streak/XP desde agora: incentiva pressão e amplia B14 fora da S4.

**Recomendo (c):** tipos habit/budget/goal, janelas civis e estados do esboço
canônico `planned/completed/skipped/adjusted`, com qualificação da evidência.
Janela semanal segunda–domingo inicialmente, mensal civil; preferência diferente
precisa de aprovação temporal. Ação interna referencia ocorrência e operação
útil, sem armazenar extrato/valor em evidência desnecessária. Hábito externo usa
autodeclaração explícita. Importar/repetir UUID não conclui hábito repetidamente.

Budget/goal mostram “em acompanhamento” até fechar janela; avaliar por versão
de métrica/tolerância aprovada. Mudança posterior de fato/categoria gera revisão
da avaliação corrente, preservando evidência e conclusão anteriores; não apagar
história nem inventar política de XP. Pausa/ajuste é decisão com motivo opcional
de texto mínimo, nunca punição. Rever frequência vale prospectivamente; sem
recompensa por gastar, se endividar ou abrir o app compulsivamente.

**Financeiro:** compromisso não altera diário, teto ou reserva por estar completo.
**Técnico:** identidade de ocorrência e versões separadas; referência autorizada,
RLS/CAS/idempotência de conclusão; UI com fonte de evidência, preferências e
modo discreto; testes de janela, replay, pausa e revisão. **Riscos:** mesmo evento
contado várias vezes, cópia de saldo privado em logs, acoplamento do hábito ao ledger.

**Exemplo:** “Revisar extrato uma vez na semana” concluído por revisão explícita
em 09/11/2026 não rende outra conclusão ao reimportar no dia 10. Emergência permite
ajustar “reservar R$ 200” para R$ 50 mantendo histórico. **Depende de:** P4-02/03/04/11;
P4-07/08 para budget/goal. **Aprovar:** evidências, janela, tolerância, revisão e
ausência de XP; B14 fica para M5 ou fatia futura expressamente definida.

### P4-10 — Jornadas, rótulos e integração visível

**Decidir:** organização da informação e ações para distinguir saldo, obrigação,
previsto, simulação, reserva e progresso em desktop/mobile.

**Alternativas:** (a) tudo como “saldo livre”: curto, financeiramente ambíguo;
(b) módulos isolados: simples por equipe, impede enxergar dupla contagem;
(c) visão integrada por fontes e horizonte, detalhes próprios: mais explicações,
melhor rastreabilidade; (d) substituir todas as telas S1/S2: custo/risco sem necessidade.

**Recomendo (c):** preservar indicadores S1/S2; novo painel S4 com “saldo real
no corte”, “obrigações de cartão”, “saídas previstas”, “entradas estimadas”,
“projeção conservadora/estimada”, “reservado virtual” e aviso de cobertura.
Calendário identifica compra prevista versus vencimento bancário, oferece lista
acessível e mostra vencidos sem alterar datas. Alertas internos no app, sem
push/e-mail/serviço novo. Não usar só cor para certeza/atraso/conflito.

**Financeiro:** todos os valores têm corte, período, conta e definição; orçamento
e reserva não equivalem a caixa livre. **Técnico:** DTO novo com valores textuais,
fontes e revisão; UI derivada de resposta autorizada, limpeza de memória por
sessão e sem rascunhos financeiros em storage/URL. Testar foco, teclado, zoom,
temas, modo discreto, leitor de tela humano e motores atuais. **Riscos:** adicionar
projeção S4 a `projected_cash_minor` S2, gráfico esconder hipótese, mistura de
respostas de revisões diferentes, sucesso otimista após timeout.

**Exemplo:** “R$ 2.000 em contas; R$ 700 projetados até 30/11 sem salário estimado;
R$ 300 reservados virtualmente” são três grandezas, não três saldos somáveis.
**Depende de:** P4-02/05/06 e rótulos mínimos antes de A; detalhes C/D/E depois.
**Aprovar:** linguagem, default conservador, jornada link-only e acessibilidade;
layout definitivo pode esperar protótipo documental, antes de frontend.

### P4-11 — Modelo, autorização, RPCs e concorrência

**Decidir:** autoridades, estados derivados versus persistidos, contratos novos,
grants/RLS, locks, integridade temporal, replay e eventos auditáveis.

**Alternativas:** (a) CRUD direto em todas as tabelas: rápido, invariantes frágeis;
(b) estender JSON/enum de RPCs antigas e triggers para S4: reaproveita chamadas,
quebra contratos/fingerprints; (c) entidades/leituras/RPCs aditivas estreitas:
mais definição inicial, melhor isolamento; (d) novo serviço de planejamento:
operação/custo desnecessários nesta fase.

**Recomendo (c):** separar regra, versão/segmento, ocorrência/exceção, associação
ao fato, orçamento/teto, meta/alocação e compromisso/evidência. São conceitos,
não tabelas aprovadas. Versões e eventos append-only onde auditáveis; projeções
derivadas, sem cópia editável de saldo ou dual-write do diário. Autorização do
contexto pronto e proprietário no servidor; IDs nunca autorizados pela UI.

RLS em toda entidade exposta, FKs de mesmo espaço, sem DML direto nas trilhas;
leituras invoker quando viável e revisão específica de definer necessária à
agenda S2. Helpers privados sem grants públicos; `search_path` fixo; JSON fechado,
dinheiro canônico textual/BigInt e contagens Unicode compatíveis com PostgreSQL.
O limite por operação já existente é 900000000000000 centavos; sugerir o mesmo
para valores individuais S4, mas agregados numeric/texto podem ultrapassá-lo.
Zero/null/direção por tipo, descrições/motivos sem NUL e limites explícitos no
futuro contrato; não reutilizar um validador de postagem para negar previstos
com data futura ou confundir datas desconhecidas com inválidas.

UUID estável + payload canônico completo + autorização atual antes do replay;
replay antes do estado mutável; CAS para versões; recibo não é consulta de saldo.
Para vínculo, validar alvo/versão sob locks e no COMMIT; ler planejamento/ledger/
agenda num snapshot coerente. Eventos S1/S2 posteriores deixam associação histórica
intacta e satisfação derivada inválida, sem trigger novo nas tabelas antigas.
Uma leitura não resolve conflitos ou move vínculo silenciosamente.

Não declarar uma ordem de locks nova como provada: contrato deve mapear pedidos,
cartão, categorias, contas, original e linha conforme os caminhos S1/S2/S3 reais.
Novos locks S4 não podem ser adquiridos por código antigo por efeito colateral.
Link-only reduz superfície; wrapper financeiro futuro exige matriz real nas
duas ordens, COMMIT, locks e recuperação. Reserva virtual e gasto real podem
concorrer; gasto nunca recusado para manter uma promessa de cobertura virtual.

**Financeiro:** nenhuma nova natureza/postagem ou restrição retroativa a S0–S3.
**Técnico:** contratos aditivos, RLS, RPC, frontend e testes em conjunto. **Riscos:**
falsa atomicidade, dependência que bloqueia undo, deadlock, cache de autorização/
dia, agregados via JS Number, schema genérico de workflow difícil de proteger.

**Exemplo:** duas abas tentam vincular a mesma compra a duas assinaturas: uma
vence, a outra recebe conflito; repetir UUID da primeira recupera seu recibo,
sem novo vínculo. **Depende de:** P4-01/02/05/06 e requisitos de cada fatia;
especificação inicial precede A, detalhes C/D/E precedem suas migrations.
**Aprovar:** modelo conceitual/contratos e invariantes; DDL e assinatura final
devem ser revisados no checkpoint técnico antes da implementação autorizada.

### P4-12 — Evidências, carga, DoD e homologação

**Decidir:** matriz mínima, fronteiras de carga, evidência humana e política para
falhas; não inventar aprovação pela existência deste relatório.

**Alternativas:** (a) só unitários: rápidos, não cobrem autorização/COMMIT;
(b) só repetir suite S3: protege passado, não valida semântica S4;
(c) casos conceituais aprovados + novos testes críticos + regressão antiga:
custo maior, evidência adequada; (d) beta imediato: incompatível com M5 pendente.

**Recomendo (c):** matriz da seção 8, critérios por fatia e integração desde A.
Limites propostos P4-04 precisam medir HTTP, histórico/regras e consulta integral,
não só função pura ou primeira página. Manter SQL 8 s e timeouts existentes;
fronteiras 499/500/501 ocorrências sugeridas, regra semanal por 12 meses,
múltiplas séries/contas, correções/claims acumulados e expansão em duas versões.
S3 HTTP 500 e histórico até 2.000 são baselines históricos, não prova de capacidade S4.

**Financeiro:** comparar saldos, consumo, passivo e previsão com oráculo exato;
erro na última etapa/COMMIT não deixa metade da operação. **Técnico:** domínio,
componentes, SQL/API/RLS, concorrência real, build/bundle, HTTP e E2E Chromium/
WebKit; quatro jobs CI preservados. Leitor de tela, aparelho físico e compreensão
das grandezas exigem execução humana própria. **Riscos:** teste espelha algoritmo,
timeout oculto por repetição, contar suites históricas como nova aprovação.

**Exemplo:** resposta de vínculo perdida após COMMIT: retry integral do mesmo
UUID devolve a associação original; se fato foi corrigido depois, recibo é
histórico e situação atual aparece separada, sem recuperar validade fictícia.
**Depende de:** P4-01 e invariantes P4-02/05/06/11; completar por C/D/E.
**Aprovar:** casos, limites/critério de recusa e protocolo humano; resultados só
poderão ser marcados após execução futura efetiva.

## 5. Conflitos, lacunas e recortes propostos

São diferenças documentais ou fronteiras de desenho, **não bugs reproduzidos do
produto**. Não foi executada auditoria dinâmica do banco nesta tarefa.

| ID | Origem / conflito ou lacuna | Consequência | Solução sugerida / decisão |
| --- | --- | --- | --- |
| C01 | PRD RF-08 e roadmap S3.2 falam de previstos; D1/D2/S3 RPC aceitam fatos efetivos | Vincular OFX diretamente à previsão muda contrato | Importar/vincular fato no fluxo atual e associá-lo depois em S4; extensão do importador fica para decisão própria P4-05 |
| C02 | RF-05 “instâncias confirmadas viram registros efetivos” versus link-only proposto | Dois passos podem ser redução da UX esperada | Confirmar explicitamente esse recorte; atalho só se orquestrador aditivo atômico for aprovado depois. Não simular atomicidade com duas chamadas |
| C03 | Plano P4-05 não fecha parcial/muitos-para-muitos nem efeito de undo S3 | Ocorrência paga sem fato ou bloqueio de undo aprovado | Uma ocorrência/um fato inicial, satisfação derivada; pagamentos repartidos adiados. Proprietário precisa aprovar a limitação |
| C04 | “Realizado” em orçamento versus competência de parcelas | Orçamento de R$ 600 pode aparecer R$ 200 sem legenda | Consumo integral na compra; parcela só no caixa; alternativa por parcela exigiria métrica distinta P4-07 |
| C05 | Plano sugere consumo sem contrato de leitura por categoria S1/S2 | Não existe RPC única pronta para esse orçamento | Leitura nova por categoria, não somar páginas nem usar resumo S1 como total; P4-07/11 |
| C06 | Histórico preservado versus correções retroativas/categoria atual S1-C | Congelar orçamento/relatório sem modelo próprio contraria leituras atuais | Versões de plano preservadas + realizado recomposto; “como visto antes” explicitamente não oferecido inicialmente |
| C07 | Projeção geral versus equação/rótulo S2 e eventos S0 futuros | Somar duas projeções ou usar view integral duplica caixa | Leitura S4 nova por fontes/corte, tratamento explícito de postados futuros, preservar response S2; P4-06 |
| C08 | Conta preferida S2 versus projeção por conta | Preferência não autoriza débito futuro nem comprova fonte | Obrigações não alocadas no consolidado; escolha explícita para cenário por conta; P4-06/10 |
| C09 | Plano D cita “aporte”/reserva sem autoridade de progresso | Reserva + transferência pode duplicar meta e dinheiro | Uma autoridade virtual, transferência só evidência; cobertura atual/deficit visíveis; P4-08 |
| C10 | PRD RF-01 primeiro dia do período configurável; plano não fecha semanas/orçamentos | Padrão fixo pode parecer que preferência já existe | Propor mês civil/semana segunda inicialmente; configuração futura somente após aceite do recorte P4-03/07/09 |
| C11 | RF-03 tem datas distintas e split planejado; S1-C tem uma data e sem splits | Novas datas de intenção não podem reescrever partidas históricas | Separar data prevista, data de fato e instante UTC; split financeiro adiado, sem alterar ledger |
| C12 | PRD RF-09/arquitetura T12 misturam compromisso e XP; M4 versus M5 | Habits pode antecipar B14 | Históricos/identidade preparados; sem prêmio/streak financeiro em S4, XP futuro aprovado separadamente |
| C13 | Plano exige C/D para todo E e deixa F para o fim | Hábito simples artificialmente bloqueado; integração tardia | E hábito pode ser menor entrega após A/B, mas B13 completo depois de B12; F consolida o que já integra |
| C14 | RF-07 exportação e RF-01 privacidade; DoD geral exige direitos/backup para beta | S4 completa não equivale a beta seguro | Manter B17/B18/M5 explícitos; só dados fictícios locais, sem ampliar autorização |
| C15 | RF-05 alertas internos; plano trata recorrência, mas não define vencidos/pausas | Cobrança vencida pode desaparecer ou alerta parecer execução | Lista/alerta interno com origem, sem automatizar pagamento; P4-02/03/10 |
| C16 | Plano diz “fórmula canônica” mas default, horizonte e fontes não fechados | Aprovar plano pode parecer aprovar todos os números | Equação de direção é requisito; elegibilidade e cenários continuam P4-06 pendente |
| C17 | Modelo S2 classifica compra, não cada estorno, e leitura atual agrega consumo sem categoria | Orçamento por categoria não pode supor categoria independente de refund ou descartá-lo | Propor derivação pela compra efetiva da raiz, com não classificados explícitos; aprovar em P4-07 e testar correções/reclassificação |

Não há correção factual aplicada silenciosamente ao plano. As distinções acima
serão incorporadas a um contrato futuro somente após decisão. M5/M6 são nomes
canônicos; “S5/S6” ainda não estão definidos como fatias aprovadas. Recomenda-se
adiar para esses marcos: XP, notificações externas, beta/PWA operacional/exportação/
exclusão/restauração (M5), simulação probabilística, calendário bancário avançado,
splits/muitos-para-muitos e planejamento complexo (futuro, marco a aprovar).
Rollover e períodos personalizados podem ser evolução de C se desejados; não
são requisitos de entrada de A. Nenhuma pendência de privacidade é dispensada.

## 6. Exemplos financeiros completos

Aplicam as recomendações **ainda pendentes**, não execução ou aconselhamento
financeiro. Cada cenário começa separado, em BRL; corte fictício no fuso
autorizado. “Compromissos” nesta tabela significa saídas/obrigações, não pontuação
de hábito. Valores de orçamento são de consumo; projeção é de caixa.

| Cenário e sequência fictícia | Saldo real / consumo | Compromissos e orçamento | Projeção e histórico |
| --- | --- | --- | --- |
| E01 — Em 01/11/2026, caixa R$ 3.000, aluguel R$ 1.000 previsto em 05/11; pago e registrado em 05/11 | Antes R$ 3.000/consumo zero; depois R$ 2.000/consumo R$ 1.000 | Antes previsto Moradia R$ 1.000; depois usado R$ 1.000 e previsto zero após vínculo | Até 30/11, R$ 2.000 antes e depois do vínculo, não R$ 1.000. Se registro e vínculo estão separados, pendência é visível, sem falsa certeza; recibos S1 e vínculo S4 distintos |
| E02 — Energia em 15/11, caixa R$ 3.000, estimativa R$ 180; cobrança real R$ 210 | Prever mantém R$ 3.000; pagar deixa R$ 2.790 e consumo R$ 210 | Previsto R$ 180 passa a usado R$ 210, não R$ 390; diferença R$ 30 revisada explicitamente | Projeção R$ 2.820 passa R$ 2.790. Sem valor informado inicialmente, total incompleto; reajuste não reescreve estimativa anterior |
| E03 — Caixa R$ 1.000; salário R$ 2.500 previsto em 05/11 e aluguel R$ 800 em 10/11; salário não recebido | Real fica R$ 1.000, receita zero; pagar aluguel deixa R$ 200 | Receita vencida não é evidência de recebimento; orçamento de Moradia usa R$ 800 só quando fato registrado | Conservador R$ 200; estimado R$ 2.700 com aviso de atraso/incerteza. Salário não vira entrada automaticamente na virada do dia |
| E04 — Assinatura R$ 40 prevista para compra no cartão em 09/11; fecha 10, vence 17; caixa R$ 1.000 | Antes consumo zero/dívida zero; compra S2 real: consumo R$ 40/dívida R$ 40, caixa R$ 1.000 | Antes consumo previsto R$ 40; após vínculo consumo usado R$ 40. Próximo mês segue previsto, não há dívida futura criada pelo template | Até 17/11, R$ 960 por estimativa antes e por agenda real depois. Banco só cai para R$ 960 quando pagamento S2 ocorrer; não há lançamento automático pelo vencimento |
| E05 — Fatura de R$ 300 já inclui assinatura R$ 40, caixa R$ 1.000 | Consumo da assinatura já pertence à compra; pagar fatura dá caixa R$ 700, passivo zero, sem consumo adicional | Reconhecer a compra como realização elimina só sua estimativa R$ 40; outras compras somam R$ 260 na fatura | Projeção R$ 700, não R$ 660. Pagamento parcial R$ 100 deixa caixa R$ 900 e restante R$ 200; projeção segue R$ 700, sem projetar os R$ 300 inteiros |
| E06 — Aluguel previsto R$ 1.000 em 05/11; OFX informa débito R$ 1.000 em 06/11, caixa inicial R$ 3.000 | S3 cria despesa real em 06/11 ou vincula partida existente exata; caixa R$ 2.000 uma vez | S4 associa explicitamente ao fato efetivo de 06/11, revisando data esperada; orçamento usado R$ 1.000 | Previsto sai só após associação; FITID e recibo S3 preservados. Se manual era 05/11, D2 não permite link bancário ao manual sem resolver data no fluxo aprovado. S4 não autoriza bypass |
| E07 — Caixa R$ 1.000; meta R$ 1.200 até abril, reserva R$ 400; imprevisto de R$ 300 | Reservar não muda caixa; despesa real deixa R$ 700 e consumo R$ 300 | Liberar R$ 250 de reserva deixa progresso atual R$ 150, não reservado R$ 550; reduzir contribuição R$ 200→50/mês mantém versões | Caixa projetado sem outras saídas R$ 700, não R$ 550 nem R$ 450; reserva é indicador separado. Hábito ajustado preserva histórico, sem punição |
| E08 — Teto novembro R$ 800; compra R$ 600 em 3x em 09/11; fechas 10, vencimentos 17/11, 17/12, 17/01; estorno real R$ 100 em 11/11; caixa R$ 1.000 | Compra: caixa R$ 1.000, consumo/passivo R$ 600. Estorno: consumo líquido R$ 500, passivo R$ 500, caixa inalterado | Novembro usado R$ 500, disponível R$ 300; parcelas futuras não usam orçamento dezembro/janeiro outra vez | Na agenda S2, estorno entra no ciclo seguinte: novembro R$ 200, dezembro líquido R$ 100, janeiro R$ 200. Projeção até 30/11 R$ 800, até 31/12 R$ 700, até 31/01 R$ 500, não reduzir primeira parcela por intuição |

Detalhe de E08: se estorno só ocorrer em dezembro, novembro usado permanece
R$ 600; dezembro tem ajuste de consumo −R$ 100, sem pagamento contado como
despesa. Se era erro de cadastro corrigido S2 para R$ 500 na data original,
é outra operação: consumo de novembro e agenda são recompostos retroativamente,
parcelas recalculadas pelo contrato, sem inventar recebimento bancário. Se a
fatura já estava paga, crédito não vira caixa: segue as aplicações S2.

### Cenários cruzados que o contrato precisa fechar

- Correção/desfazer do fato E06: caixa é recomposto pelas RPCs atuais; associação
  S4 perde satisfação derivada e pede revisão, sem liberar identidade bancária
  ou recriar despesa. Reconciliação a substituto é explícita, cada uma no seu módulo.
- Projeto de viagem R$ 600/3x é simulação desligada. Ao promovê-lo, passa a
  estimativa por referências; ao registrar compra real, orçamento reconhece
  R$ 600 de uma vez e caixa segue agenda, sem manter mais três saídas duplicadas.
- Duas metas não podem reservar os mesmos R$ 100 como se fossem R$ 200; dois
  hábitos podem referenciar uma ação útil, mas nenhum deles aumenta dinheiro.
- Saldo final positivo não prova liquidez intermediária: R$ 100 hoje, aluguel
  R$ 200 amanhã, salário estimado R$ 1.000 depois: vale R$ −100 no ponto baixo,
  mesmo que cenário estimado termine R$ 900. Mostrar datas e mínimo, sem crédito automático.

## 7. Dependências e ordem recomendada de decisão

| Momento | Decisões necessárias | O que pode esperar |
| --- | --- | --- |
| Antes de autorizar S4-A | P4-01; P4-02; núcleo civil/identidade P4-03/04; P4-05; P4-06; rótulos/jornada A de P4-10; contrato/segurança A de P4-11; matriz A de P4-12 | Layout final C/D/E, tipos avançados, configuração de períodos |
| Antes de B | P4-03/04 completos, assinatura no cartão e compatibilidade P4-05/06; contrato/testes B | Cadências avançadas, feriados automáticos, cron, notificações externas |
| Antes de C | P4-07 completo e leitura S1/S2 por categoria; matriz de consumo/correção | Rollover e períodos customizados, salvo mudança expressa do recorte |
| Antes de D | P4-08, cobertura/concorrência e cenários, semântica de projetos parcelados | Aportes muitos-para-muitos, conta bancária exclusiva, rentabilidade |
| Antes de E | P4-09, respectivas métricas P4-07/08, revisões de evidência | XP/níveis/conquistas, ranking e antiabuso de recompensas |
| F e encerramento | P4-10/12 completos por jornada; conferência dos contratos P4-11 e humana | Nada de segurança/acessibilidade pode ser adiado a F |

P4-11 não pode “aprovar tudo” antes de definir semântica: primeiro fechar o núcleo
P4-02/05/06, então contrato técnico A. P4-12 transforma exemplos aprovados em
evidências exigidas, não aprova seu próprio resultado. Uma autorização contínua
de implementação pode cobrir fatias já contratadas; este relatório não a presume.

## 8. Riscos prioritários e proposta de critérios de aceite

| Prioridade | Risco | Critério proposto, ainda não executado |
| --- | --- | --- |
| Crítica | Duplicar assinatura prevista, compra, fatura e pagamento | E04/E05/E08 com pagamentos parciais, crédito aplicado e correção; identidade de origem única; projeção e consumo reconciliados separadamente |
| Crítica | Previsão satisfeita por fato neutralizado; novo vínculo bloqueia undo | E06 com S1-D e S3 undo nas duas ordens; sem novo efeito financeiro, sem restrição às RPCs antigas, histórico do vínculo preservado e revisão obrigatória |
| Crítica | Confundir fraca similaridade com identidade de cobrança | Dois Pix legítimos, duas ocorrências e uma compra; link consciente, mesmo FITID não cria segundo fato; nenhuma seleção automática de substituto |
| Crítica | Permissões/RLS e referências entre espaços | A/B/anônimo em cada leitura/escrita/recibo; IDs cruzados, DML direto, helpers e JWT atualizado; sem falso “not found” adotando outro espaço |
| Alta | Concorrência, COMMIT e resposta perdida | Duas abas, versões, correção/undo/arquivamento/reclassificação em ambas as ordens; rollback integral no último passo/COMMIT; replay igual e payload divergente |
| Alta | Deriva de vencimento ou referência temporal obsoleta | Dia 31, fevereiro comum/bissexto, fechamento, pausa/retomada, DST, meia-noite, fuso alterado e ano 9999; servidor revalida, não usar relógio do computador |
| Alta | Orçamento descolar do consumo existente | E08, estorno no mesmo/próximo mês, categoria atual alterada, cancelamento/substituto, crédito e cortes; oráculo BigInt independente de páginas e DTO |
| Alta | Projeção parcial parecer disponibilidade | Horizonte/páginas/limites/conta não alocada/incompletos; nenhuma soma truncada; mínimo intermediário; bases/fatos futuros e S2 sem duplicação |
| Alta | Reserva superalocada e gasto real bloqueado | Dois aumentos concorrentes de reserva, transferências, gasto depois/correção; nova reserva sem cobertura recusa, gasto legítimo continua, déficit fica visível |
| Alta | História de plano confundida com saldo “como visto antes” | Correções retroativas e categorias atuais recompõem métricas, versões antigas preservadas; nenhuma promessa de snapshot bitemporal |
| Alta | Carga superar capacidade HTTP | 1/100/499/500/501 ocorrências propostas, múltiplas regras/versões/espaços e histórico; nenhum aumento do SQL 8 s, nenhuma soma paginada incompleta |
| Média | Evidência de hábito falsa/punitiva | Replay, importação sobreposta, ajuste, pausa e revisão de fato; origem da evidência visível, sem saldo/XP fabricado |
| Média | Exposição de planejamento e metas | Sem extratos brutos, dados financeiros em logs/storage/URLs/traces; limpeza ao sair, bundle sem chave administrativa, modo discreto em toda jornada |

Critérios transversais futuros: dinheiro individual no limite e acima, agregados
além de MAX_SAFE_INTEGER, Unicode/NUL, JSON extra/tipos/nulidade, cursor e versões;
nenhuma mudança de assinatura/regra/migration S0–S3; instalação limpa aditiva;
quatro jobs CI; domínio, componentes, SQL S0/API/RLS/concorrência/COMMIT, HTTP,
lint/advisors, builds/bundle, demo e Auth Chromium/WebKit. Preservar os testes
S3 de 500 e histórico crescente, não usá-los como substitutos dos testes S4.

Homologação humana separada: entender E01–E08, distinguir consumo/caixa/projeção,
teclado/foco, leitor de tela, zoom e resoluções, mobile físico, claro/escuro e modo
discreto. Itens novos começam não executados. Intermitências históricas undo/WebKit
seguem registradas, sem diagnóstico novo por simples leitura de código.

## 9. Questões objetivas para o proprietário

1. Aprova o recorte A→B→C/D→E→F, com F integrado desde A e sem beta/XP/notificação
   externa? Isso aprovaria direção, não implementaria as fatias.
2. Concorda que previsão incompleta não valha zero, e que cancelamento/adiamento
   preservem histórico, sem nunca postar por calendário?
3. Aceita mensal/anual por âncora, clamp em mês curto, sem feriados; pausa sem
   recuperação automática e adiamento individual sem mover a série?
4. Prefere o modelo híbrido, leitura sem mutação, identidade independente de
   versão/data e limites iniciais 90 dias/12 meses/500 ocorrências, sujeitos à prova?
5. Aceita realização inicial por vínculo explícito a fato existente, um fato por
   ocorrência, sem liquidação parcial agregada; ou quer contratar já o orquestrador
   atômico (com mais custo e revisão) antes de A?
6. Aprova conservador sem receitas esperadas como padrão, cenário estimado opt-in,
   vencidos incluídos com rótulo e cobertura incompleta/contas não alocadas visíveis?
7. Para C, prefere consumo integral da compra, mês civil, sem rollover, categoria
   atual e métricas recompostas após correção/estorno, com teto versionado?
8. Para D, concorda com progresso por reserva virtual coberta, déficit posterior
   visível, transferência sem progresso automático e projeto desligado até promoção?
9. Para E, aceita evidência interna/autodeclaração distinguida, janelas civis,
   revisão de avaliações e ajustes sem punição, sem XP nesta S4?
10. Aprova os rótulos separados e a jornada com pendências explícitas, sem trocar
    indicadores existentes S1/S2 por um único “saldo livre”?
11. Concorda com contratos aditivos e satisfação derivada sem novos bloqueios às
    correções/undo existentes, submetendo modelo e RPCs finais antes de programar?
12. Aprova exigir a matriz financeira, carga, RLS/COMMIT/concorrência e avaliação
    humana por fatia, sem preencher aprovação humana pelos testes automatizados?

Respostas podem aprovar, rejeitar ou ajustar cada ID. Questões 1–6/10–12, com o
núcleo 3–4, bloqueiam a autorização técnica A; 7–9 podem aguardar suas fatias.
As restrições atuais de código e banco permanecem vigentes até nova autorização.

## 10. Verificação desta análise

Revisão estática documental e de código/testes nas fontes listadas; sem execução
SQL, conexão local/remota, stack, alterações financeiras, serviços ou dependências.
Verificações proporcionais: UTF-8, links locais, IDs P4-01–12 preservados, presença
das dez dimensões por decisão e cenários E01–E08, diff e escopo documental. Nenhum
teste de produto ou homologação humana foi executado nesta tarefa. Não há novos
resultados de desempenho/segurança nem achados dinâmicos classificados como corrigidos.

## Proposta de aprovação — pendente de decisão do proprietário

**Todos os IDs permanecem pendentes.** Esta matriz resume recomendações; não é
registro de aceite, autorização de banco/frontend ou substituto de contrato.

| ID | Decisão | Alternativa recomendada | Justificativa resumida | Risco | Depende de |
| --- | --- | --- | --- | --- | --- |
| P4-01 | Recorte/ordem | Fatias verticais A→B→C/D→E→F; integração contínua | M4 completo sem salto a M5 | Escopo/entrega parcial | Nenhuma; viabilidade 11/12 |
| P4-02 | Estados/incompletude | Estados de intenção + qualificações e satisfação derivada | Previsto separado de fato e de desconhecido | Total enganoso/estado pago obsoleto | 01; fechar com 05/06/11 |
| P4-03 | Recorrência/calendário | Âncora civil, mensal/semanal/anual; versões e pausas explícitas | Evita deriva e preserva S2/histórico | Duas cobranças/ciclo errado | 02/05; fechar com 04/11 |
| P4-04 | Geração/identidade | Híbrido sem escrita em leitura; identidade estável; horizonte limitado | Auditabilidade sem expansão infinita | Recriação/truncamento | 02/03/11/12 |
| P4-05 | Realizar/vincular | Link-only inicial, um fato/ocorrência, validade derivada | Menor superfície, sem alterar D1–D7 | Neutralização/pendência/dupla contagem | 01/02/11; 06 |
| P4-06 | Projeção | Conservador padrão, cenário estimado separado, fontes deduplicadas | Expõe incertezas e mantém caixa/agenda | Liquidez fictícia | 02/03/04/05/11 |
| P4-07 | Orçamento | Consumo integral, mês civil, sem rollover; teto versionado | Coerente com S1/S2 | Consumo duplicado/retroatividade oculta | 02/05/06/11; 03/04 se recorrente |
| P4-08 | Meta/projeto | Reserva virtual como progresso; cobertura e cenários explícitos | Sem despesa/transferência fictícia | Superalocação/dinheiro contado duas vezes | 02/05/06/11 |
| P4-09 | Compromissos | Evidências qualificadas, janelas/versões, sem XP | Ação útil, ajuste sem punição | Falso positivo/história apagada | 02/03/04/11; 07/08 por tipo |
| P4-10 | UX/integração | Grandezas e fontes separadas, pendências visíveis | Clareza sem substituir leituras aprovadas | Usuário confundir projeção/saldo | 02/05/06; demais por jornada |
| P4-11 | Contrato técnico | Modelo/RPCs aditivos, RLS/CAS/replay e validade derivada | Preserva autoridades e contratos existentes | Bypass/deadlock/COMMIT | 01/02/05/06; detalhes por fatia |
| P4-12 | Aceite | Casos aprovados + novas regressões + S0–S3 + avaliação humana | Evidência efetiva sem aprovação simulada | Cobertura/carga presumida | 01/02/05/06/11; demais por fatia |
