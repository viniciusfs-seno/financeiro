# Plano de macroentregas pós-M1

## Leitura vigente pós-M5 — 11/11/2026

M1–M5 e Central foram incorporadas. Este plano preserva a organização e as
deliberações de suas datas; “vigente”, “próxima” ou “pendente” nos checkpoints
anteriores devem ser lidos nesse contexto. Estado verificável em
[ESTADO_ATUAL.md](ESTADO_ATUAL.md). A próxima fase proposta é
[homologação operacional OP-01–OP-06](S5_INFRA_PRIVACIDADE_E_DECISOES.md), sem
implementação autorizada nesta consolidação. M5 de fundação técnica não equivale
ao M6 histórico de evolução após uso real. S4-A e S4-B mantêm seus nomes.

## Recorte vigente M4 aprovado —06/11/2026

M3 incorporada pelo PR21/main `1235ac5692158217c80e9c30d6b07b8222f5e27d`.
O proprietário aprovou M4-01A/02A/03A/04/05B/06/07/08 para implementação
**somente local** em `feat/s4-m4-mobile-pwa`: PWA, mobile, cache público,
offline conservador, preferências por usuário e apoio visual opcional.
Contrato efetivamente adotado, evidências e gates em
[S4_M4_RELATORIO_IMPLEMENTACAO.md](S4_M4_RELATORIO_IMPLEMENTACAO.md).

Web Push é proposta futura separada, sem permissão solicitada ou entrega externa.
P4-09/check-ins persistentes, B14/XP, nativo/overlay, serviços pagos e M5 ficam
fora. Orçamento mensal geral por categoria e rollover continuam futuros,
sem implementação M4. Homologação física/HTTPS externo depende de autorização.
As propostas e autorizações históricas abaixo mantêm suas datas e fronteiras;
não significam proibição contra este recorte posteriormente aprovado.

## Aprovação M3 e fronteiras —04/11/2026

D01-A–D11-A aprovadas com cinco esclarecimentos no pacote. Implementação local
integrada autorizada em `feat/s4-m3-planejamento-integrado`; sem publicação ou M4.
Orçamento próprio de projetos entra na M3. **Orçamento mensal geral por categoria
e rollover automático continuam no roadmap futuro do Financeiro**, sujeitos a
contrato e autorização próprios; não foram descartados do produto.

## Organização vigente pós-PR20 —03/11/2026

M1, M2 e Central incorporadas; base atual ac82ffc7424518571d348832ed0d54248520924e,
42 migrations. As descrições de implementação em curso abaixo são checkpoints
históricos, não o estado atual. A Central mantém contrato D17-A/D18-A/D19/D13-A.

Próxima macroentrega **M3 de produto** proposta em um
[pacote único de aprovação](S4_M3_PACOTE_APROVACAO.md): projeção **S4-B**, metas,
compra simulada e projetos/orçamento próprio. Sem renomear S4-A ou os marcos
homônimos v1.0, sem incluir orçamento geral/gamificação por inferência.
[D01–D11](S4_M3_MATRIZ_DECISOES.md) ainda pendentes; arquitetura, modelo conceitual,
fluxos, critérios e checkpoints internos vinculados no pacote. Esta rodada só
documenta; código/migrations M3 dependem de aprovação e autorização futura.
M4/mobile/PWA/push permanecem fora; conforto/acessibilidade são transversais.

## Central de Contas — aprovação funcional e implementação local

Resposta expressa do proprietário: **“Aprovar o pacote recomendado descrito no contrato”**.
D17-A/D18-A e D19/D13-A (alertas internos somente) aprovadas conforme
[contrato](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md). Alternativas e
demais decisões não foram aprovadas; o registro original permanece histórico.
Branch única feat/s4a-central-contas, base c8f6b59 pós-PR19. Implementação em
curso: avulsas independentes, V/D/E separados, ocupação exclusiva compartilhada
com M1, lembretes persistentes e interface sobre o mesmo host de confirmação.
39 migrations locais (36 antigas intactas +3 novas); PostgreSQL real protegido
127.0.0.1:15422, volume preservado. Domínio195, componentes127 e provas dirigidas
SQL/HTTP/concorrência aprovados; regressão integral final ainda pendente neste
checkpoint. Ler CENTRAL_CONTAS_RELATORIO para provas e gates efetivos.
Sem push/PR/merge/deploy, banco remoto, writers S0–S3, M3/M4 ou canais externos.
87 aceites integrais NE; homologação humana/aparelhos/leitores físicos pendentes.


## Pós-merge PR19 e Central de Contas —02/11/2026

PR19 confirmado MERGED em22:31:16Z; merge **c8f6b5963740dc03e910ba8ca270da38dd5f4132**,
head incorporado f108c74. CI41513149967 daquele head passou em core/database/web/
first-use;371 SQL/API,120 componentes e152 Auth são provas históricas do head,
não novas execuções desta preparação nem aprovação dos87 critérios integrais.
Segunda revisão Codex sem novos achados; ressalvas de memória/1000/homologação
e limites AT-01/AT-06 mantidos. Registros de Draft/CI pendente abaixo são históricos.

Organização vigente: M1/backend e M2/interface já incorporados; Central de Contas
continua agora em uma única branch local feat/s4a-central-contas para completar
avulsas e lembretes internos, dependentes de D17–D19/D13. O plano original abaixo
é histórico e não será renomeado. Sem antecipar projeção M3 ou mobile/PWA M4.
Contrato e alternativas: [Central de Contas](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md).


31/10/2026. **PLANO PROPOSTO — DEPENDE DE CONTRATOS, DELIBERAÇÃO E AUTORIZAÇÃO
EXPRESSA DE CADA MACROENTREGA. NÃO AUTORIZA IMPLEMENTAÇÃO NESTA RODADA.**

Fontes: [feedback FB-F01–FB-F06](FEEDBACK_STAKEHOLDER_20261028.md),
[PRD](specs/01_PRD_v1.0.md), [arquitetura](specs/02_ARQUITETURA_E_REGRAS_v1.0.md),
[roadmap canônico](specs/03_ROADMAP_E_CRITERIOS_v1.0.md),
[contrato S4-A](S4_A_CONTRATO_RECORRENCIAS.md) e
[auditoria M1 vigente](S4A_M1_AUDITORIA_INDEPENDENTE.md).

## Base e nomenclatura

S0–S3/T1/T2 estão incorporadas; M1 é backend local ainda não publicado. Sua
revisão encontrou IA-M1-01/C04: correção aditiva preparada e PostgreSQL pendente
por indisponibilidade do Docker. Publicação M1 não é recomendável até revalidar.
Os resultados333/180/63/120 de29/10 são históricos, não provas da nova correção.

O [plano preliminar](S4_PLANO_PRELIMINAR.md) chamava projeção de S4-A e
recorrências de S4-B. O [registro vigente](S4_REGISTRO_DECISOES.md) passou a usar
**S4-A=recorrências** e **S4-B=projeção**. Não renomear contratos, tabelas, RPCs
ou resultados anteriores. M2/M3/M4 são agrupamentos de entrega, não novas fontes
de autoridade ou aprovação tácita dos escopos antigos.

| Organização proposta | Conteúdo / referências | Situação |
| --- | --- | --- |
| S4A-M1 | Motor recorrências C01–C14/Q01–Q06; B08/B11 | Local; revisão bloqueia publicação até prova C04 |
| S4A-M2 | Experiência operacional, Central, avulsas e lembretes internos | Descoberta/contratos novos e autorização pendentes |
| S4-M3 | Projeção S4-B + objetivos/projetos/orçamentos; B08/B12 e FB-F01/02/03 | Planejamento proposto, sem motor implementado |
| S4-M4 | Mobile/PWA e engajamento opcional; B13/B14/B16 | Planejamento proposto; nativo/overlay apenas hipóteses |

P4-01/08/09 e contratos detalhados de projeção, progresso/reserva e hábitos
continuam pendentes nos seus escopos. P4-07 não aprova todo orçamento/rollover;
DF-01 não cria regra financeira por rótulo. Os87 critérios S4-A continuam NE.

## Política de execução proposta

Uma branch e uma entrega integrada por macro, com commits/checkpoints internos
por responsabilidade. A aprovação de escopo deve incluir o conjunto de contratos,
decisões financeiras e limites antes de começar; não solicitar novo prompt por
função/tela. Interromper a parte dependente por nova decisão funcional, P1 estrutural,
risco de dados ou impedimento real. Não ampliar silenciosamente o que foi aprovado.

Planejamento/protótipos podem avançar sem implementar. Nenhuma autorização de
execução de M2/M3/M4, infraestrutura hospedada, push/PR/merge ou deploy decorre
deste documento. C/D nativos e notificações externas exigem seus próprios gates.

## S4A-M2 — interface operacional e Central de Contas

**Valor entregue proposto:** uma jornada completa de identificar vencimento,
revisar condições e comprovar atendimento, com ação rápida mobile e histórico.
FB-F04 é transversal desde o primeiro fluxo, não um polimento reservado à M4.

### Entrada e lacunas reais

M1 deve ter IA-M1-01 validada e revisão/autorização de uso definida. Reutilizar
20 RPCs, domínio T1, componentes de operação/recibo, Auth, RLS e agenda S2.
Não reconstruir confirmação financeira no frontend.

| Recorte | Reutilização | Lacuna / decisão antes de implementar |
| --- | --- | --- |
| Recorrências/assinaturas, calendário/detalhe/histórico | C01–C14/Q01–Q06 | Contrato visual/estados e acessibilidade; correção C04 validada |
| Central com faturas e ocorrências | Agenda S2 + K/evidências/representação M1 | D18: identidade, deduplicação e semântica de totais; M1 não é agregador global |
| Contas avulsas | Datas/dinheiro, autorização e padrões transacionais existentes | D17: entidade independente ou reutilização expressamente contratada; sem hack de série de um slot |
| Lembretes internos | Fuso/data-base e pendências consultáveis | D19/D13: preferência, snooze, estado lido e retenção; modelo/serviço novos, não disponíveis na M1 |
| Ação rápida web | Rotas/formulários e fluxo de confirmação existentes | D14: tarefas e interação; sem permissão de overlay/PWA exigida |

O pacote M2 completo precisa aprovar os contratos de avulsas/lembretes/agregação,
inclusive backend aditivo necessário. Não prometer que toda M2 será apenas CSS e
consumo das20 RPCs. Se esses contratos atrasarem, o proprietário pode autorizar
um escopo menor explicitamente; não reduzir a macroentrega por inferência.

### Checkpoints internos propostos

1. Contratos visuais e unificação de identidades; testes de estados/erros.
2. Telas reais de série, calendário, edição prospectiva e detalhe protegido.
3. Revisão/recibo/replay, associação explícita e recuperação após falha.
4. Central, avulsas e lembretes internos conforme contratos aprovados.
5. Mobile, acessibilidade, regressão integral e homologação com a stakeholder.

**Protótipo textual M2:** Central → próximos/vencidos/revisão → detalhe com
V/D/E e nominal/ajustada → selecionar evidência existente → Q01 e confirmação →
recibo → leitura atual. Ramo conta gratuita usa dispensa explícita; ramo estorno
usa prova LF-02; nenhum deles é rotulado pago. Valor desconhecido recebe ação
de revisar, não zero. Arquivado mostra configuração pendente sem seleção automática.

Ramo de nova movimentação abre a jornada financeira S1/S2 já existente, com
confirmação própria; depois retorna para associação S4. Falha de associação não
desfaz silenciosamente dinheiro já postado. Recibo financeiro e recibo S4 são
distintos. Recibo Q06 não substitui replay do pedido integral com UUID original.

**Aceites M2 propostos/NE:** rotas A/B/anônimo e IDs forjados negados; nenhuma
escrita em leitura; API/DOM distinguem desconhecido/zero/D/pagamento/dispensa/refund;
cursor inválido informa reinício, não omite página; lembrete não quita; fatura e
assinatura não duplicam obrigação; mobile/teclado/foco/valores ocultos funcionam;
E2E autenticado Chromium/WebKit e homologação S4-A por critério, sem promover
automaticamente os87 aceites. Nenhum push externo ou escrita offline neste pacote.

## S4-M3 — projeção e planejamento inteligente

**Valor entregue proposto:** comparar cenários explicáveis de caixa/disponibilidade,
propor contribuições mensais e planejar compra/evento sem executar dinheiro.

**Dependências:** fatos S0–S3, evidências M1, contratos de avulsas/identidades M2,
decisões D01–D11/D18, P4-01/P4-08 e orçamento detalhado. M2 homologada é a ordem
recomendada de produto; parte do desenho de domínio pode ser estudada antes,
mas não autoriza implementação paralela nesta rodada.

### Ordem técnica interna proposta

| Checkpoint | Contrato de entrada → saída | Principal prova futura |
| --- | --- | --- |
| Projeção canônica | Saldo real/data-base + compromissos + cobertura → cenários conservador/estimado e incertezas | Não duplicar realizado, recorrência e fatura; indeterminação explícita |
| Disponibilidade distribuível | Projeção + margem + reservas elegíveis → orçamento qualificado por período | Reserva não é despesa; nada comprometido duas vezes |
| Objetivos ponderados | Orçamento + objetivos/pesos/caps → proposta mensal versionada | Conservação exata de centavos, residual, mínimos inviáveis e metas atingidas |
| Planejar compra | Valor/custos/parcelas/segurança → datas candidatas ou não demonstrável | Nenhuma compra/fatura/receita criada; horizonte/hipóteses explícitos |
| Eventos/projetos/orçamentos | Custos/receitas previstos + referências reais → visões separadas de progresso | Política de múltiplos projetos, correção/refund/undo sem cópia de fato |
| Integração visual e homologação | Mesmos serviços autorizados → experiência explicável ponta a ponta | Segurança, concorrência, carga, responsividade e E2E |

Serviços/modelos ainda necessários: cenário/projeção, ocupação de reservas,
objetivo/proposta/contribuição, intenção de compra, projeto/orçamento versionado
e referências elegíveis. São fronteiras conceituais, não nomes/tabelas aprovados.
Persistir somente decisões/metadados necessários, sem segundo ledger de saldos.
Resultados calculados devem indicar versão e dependências, não virar autoridade
financeira autônoma. Não reutilizar cursor M1 como fingerprint de toda a projeção.

### Invariantes de não duplicidade a contratar e provar

- Fato bancário já no saldo não é abatido outra vez como cobrança realizada.
- Só resíduo ainda pertinente de obrigação entra na previsão futura; desconhecido
  não vira0. V é estimativa, não garantia de obrigação nem prova de dispensa.
- Compra representada por fatura S2 não soma outra saída recorrente equivalente.
  Pagamento parcial já refletido no caixa deixa somente a obrigação restante.
- Limite de orçamento não é uma despesa adicional; projeto é agrupador, não fato.
- Reserva/objetivo/aporte não comprometem o mesmo dinheiro duas vezes; transferência
  própria pode mudar liquidez do escopo, sem mudar o saldo real consolidado.
- Deduplicação usa identidades/cadeias/referências, nunca apenas texto/data/valor.
- Correção/refund/undo reavaliam planos atuais e preservam propostas/recibos antigos.

**Protótipo textual M3 — metas:** disponibilidade e cobertura → escolher/confirmar
margem → objetivos/pesos → proposta em centavos + limites → ajustar → salvar plano
explicitamente. Outra ação registra reserva ou associa aporte; não são sinônimos.

**Protótipo textual M3 — compra:** informar valor/à vista ou parcelada → exibir
premissas de custo/ciclo → comparar cenários/datas/limitações → alterar intenção
ou converter em objetivo após confirmação. Nenhum botão efetua compra/investimento.

**Protótipo textual M3 — projeto:** nome/período → orçamento/categorias → custos
previstos → metas/reservas → associar fatos existentes → progresso com legenda
planejado/reservado/efetivo e valor desconhecido. Rateio depende de D09 aprovada.

**Aceites M3 propostos/NE:** invariantes acima em domínio/SQL/HTTP/concorrência;
pesos/caps/arredondamento metamórficos; caixa mínimo por data e custos parcelados;
cenários incompletos sem data garantida; mudança de versão não reescreve aportes;
eventos/metas/faturas sem soma concorrente indevida; isolamento A/B/anônimo;
provas de desempenho com orçamento explícito e falha segura, mantendo SQL8s.
Não herdar a carga500 mensal da M1 como benchmark do novo motor.

## S4-M4 — experiência mobile e engajamento

**Valor entregue proposto:** acesso instalável e personalizado, atalhos e lembretes
opt-in, sem pressão nem exposição desnecessária de dados.

**Dependências:** núcleo responsivo M2, decisões D12–D16/D20, plataformas-alvo e
política de privacidade/cache. M3 só é dependência obrigatória para recursos que
usam seus objetivos/projeções; instalar PWA não depende tecnicamente de metas.
Ordem recomendada continua M2→M3→M4, sem inventar essa dependência rígida.

Checkpoint1: PWA/manifest/instalação e atalhos com fallback; checkpoint2:
personalização e hábitos opcionais aprovados; checkpoint3: push opt-in somente
com infraestrutura/consentimento/retentiva/revogação aprovados; checkpoint4:
parecer de viabilidade de widgets nativos. Overlay C/D não integra automaticamente
a implementação. Serviços pagos/hospedados e desenvolvimento nativo exigem
autorização própria. PWA não concede overlay sobre outros aplicativos.

**Aceites M4 propostos/NE:** navegador sem suporte continua utilizável; logout e
troca de identidade não vazam cache; nenhum segredo/financeiro persistido offline
por extensão da política Auth atual; atalhos não executam dinheiro; permissão de
push negada/revogada tem fallback interno; mensagem evita valores na tela bloqueada
por padrão proposto; hábito é opcional e ajustes não punem. Entrega de notificação
não é garantia temporal de pagamento nem confirmação de atendimento.

## Deliberações e gates anteriores à execução

| Pacote de decisão | Quem valida | Antes de qual dependência |
| --- | --- | --- |
| Correção IA-M1-01 em PostgreSQL e gates M1 | Proprietário/revisão técnica, após testes | Publicação M1 e uso do motor na M2 |
| D12–D14, D17–D19 e contrato visual/avulsas/central | Proprietário + stakeholder; revisão financeira/técnica | M2 completa, em uma aprovação de escopo consolidada |
| D01–D11, D18 e contratos P4 pendentes pertinentes | Proprietário + stakeholder; revisão financeira/técnica | Motor M3 e seus metadados |
| D13–D16/D20, privacidade e plataformas | Proprietário + stakeholder; revisão técnica | M4 e canais externos específicos |

As decisões D01–D20 estão descritas por feature no feedback, ainda abertas.
Não é necessário decidir overlay nativo para prototipar botão web, nem juros de
parcelamento para desenhar a navegação de recorrências existente. Bloquear somente
a parte dependente; não presumir aprovação das alternativas para destravar código.

Cada macro terá gates de contrato, integridade, segurança, regressões, UX/homologação
e publicação. Uma grande entrega não permite aceitar metade de uma operação como
sucesso, misturar evidência técnica com aceite humano ou deixar riscos invisíveis.
Manter matriz por critério e SHAs/datas reais de execução. B17/B18/B19 do roadmap
canônico (privacidade/exportação/exclusão/backup/convites) continuam pré-requisitos
de beta, não são dispensados por concluir M4 local.

**Próxima ação recomendada:** primeiro validar a correção local M1 quando o Docker
estiver disponível; em paralelo de descoberta, revisar com a stakeholder os fluxos
M2 e decidir avulsas/deduplicação/lembretes. Publicação e implementação de qualquer
macro dependem de autorização posterior. Nenhuma M2/M3/M4/S4-B foi iniciada.
