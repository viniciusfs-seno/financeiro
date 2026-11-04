# S4A-M2 — interface operacional de recorrências

## Pós-merge PR19 e Central de Contas —02/11/2026

PR19 confirmado MERGED em22:31:16Z; merge **c8f6b5963740dc03e910ba8ca270da38dd5f4132**,
head incorporado f108c74. CI41513149967 daquele head passou em core/database/web/
first-use;371 SQL/API,120 componentes e152 Auth são provas históricas do head,
não novas execuções desta preparação nem aprovação dos87 critérios integrais.
Segunda revisão Codex sem novos achados; ressalvas de memória/1000/homologação
e limites AT-01/AT-06 mantidos. Registros de Draft/CI pendente abaixo são históricos.

M2 está incorporada; transporte histórico encerrado. Continuidade de avulsas e
lembretes persistentes é outra entrega local na branch feat/s4a-central-contas,
com [contrato ainda proposto](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md).
Nenhuma alteração retroativa à M2 ou aprovação funcional nova decorre deste merge.


## Correção da revisão remota do PR19 —02/11/2026

Draft publicado em https://github.com/viniciusfs-seno/financeiro/pull/19,
base3cd5a4f, primeiro SHA b997bda. Revisão Codex solicitada; comentário
https://github.com/viniciusfs-seno/financeiro/pull/19#discussion_r4446880507
identificou **CR-M2-01/P2**: get_personal_cards usa p_from apenas nos resumos,
não na lista de transações; a UI apresentava compras anteriores a Registros desde.

Reproduzido com dois testes negativos de C10/C12: antes1/3 passou e2/3 falharam,
com compra anterior indevidamente visível. Correção **50aa70a7c71ce206e1b539c90f504894706eaf2d**:
EvidencePicker filtra purchases por datas inclusivas from/to em cada página e
preserva next_cursor, inclusive se todos os candidatos da página forem excluídos.
Não interrompe a paginação por supor ordenação cronológica de revisões. Nenhum
SQL, contrato S2, capacidade ou autoridade financeira alterado.

Depois:3/3 dirigidos;120/120 componentes;check/domínio180;tipagem/build/bundle
aprovados.32/32 E2E de recorrências Chromium/WebKit aprovados, incluindo compras
reais com data anterior e data inicial inclusiva, C13, correção de refund e replay.
A rodada integral152 Auth e371 SQL/API acima ocorreu antes deste ajuste de UI,
no código f83a6d1; não foi reatribuída a50aa70a. Regressões afetadas repetidas;
CI do novo SHA executará novamente a integral. Primeira tentativa de build
pós-review recusada corretamente pelo harness com stack parada; após db:start
protegido, build/bundle/E2E passaram. Sem reset adicional ou mudança do harness.

Aguardam conclusão nova do CI e nova revisão Codex no SHA publicado corrigido;
os resultados remotos finais ficam no PR19. Comentário não resolvido
automaticamente. Sem merge/auto-merge/deploy/M3/M4. Originais e36 migrations
intactas;87 critérios NE e demais ressalvas preservados.


## Fechamento da validação integrada —02/11/2026

Código integral validado: **f83a6d1dd1a27b6b8b94237da0f798a13bc2d2ca**,
base main **3cd5a4f9686fab524399b63a52c02abf82cbbebb**. Commit posterior de
encerramento altera somente documentação; resultados não são atribuídos ao CI.

| Verificação local, nova execução | Resultado |
|---|---|
| Check: lint, tipagem e domínio | Aprovado;180/180 domínio |
| Web typecheck/componentes | Aprovado;118/118 |
| Instalação limpa protegida | PostgreSQL17.11;36/36 migrations |
| SQL S0 | Aprovado, rollback das fixtures |
| SQL/API integral |371/371, zero falhas/cancelamentos/skips |
| C04/T2/C13 e concorrência | Incluídos na integral, não somados novamente |
| SQL lint | Aprovado |
| Advisors |97 achados, nenhum bloqueante |
| Demo Chromium/WebKit |17 aprovados;1 skip preexistente só da captura canônica WebKit |
| Build autenticado e bundle | Aprovados;chave administrativa ausente |
| Auth Chromium/WebKit |152/152, zero falhas/skips |

Não foi introduzido skip: a captura canônica demo roda apenas no Chromium,
conforme configuração já incorporada; jornadas funcionais rodaram nos dois.
Auth inclui a nova jornada C13/C11 parcial/perda de resposta/replay, nos dois
navegadores, com histórico preservado e atualização automática de Q03/Q04.
Escala executada:500 séries, primeira página Q03 de90dias309ms e12meses1002ms;
medição local pequena, sem alegar escala universal ou remover risco P3.

IM2-01/P2 de contraste corrigido em1d5215f; IM2-02/P3 de fixture em f83a6d1.
Nenhum novo defeito financeiro/backend reproduzido. Todas as36 migrations,
writers S0–S3, T1, ACL/RLS, dependências e workflows permanecem idênticos à main.
Originais M14238c5d/M2b89ba0c preservadas. Os15 picks -x e conflitos documentais
estão mapeados no plano. Capturas históricas restauradas; volume preservado.

Gates locais: transporte **APROVADO**; contratos/segurança **APROVADO COM
RESSALVAS**; regressão local **APROVADO**. Publicação de um Draft autorizada,
condicionada à higiene final; CI/revisão remotos só recebem conclusão após
evidência do SHA publicado. Merge não executado nem automaticamente autorizado.
Limites: replay apenas em memória, teto1000 explícito, sem avulsas/notificações
persistentes, homologação física pendente,87 aceites integrais NE,20 decisões
abertas e limites AT-01/AT-06 preservados. Nenhuma M3/M4 iniciada.


## Integração definitiva com M1 —02/11/2026

PR18 merged, base **3cd5a4f9686fab524399b63a52c02abf82cbbebb**, incluindo C13
`20261102091247_s4a_m1_refund_closure_allocation_set.sql`. Branch integrada:
`feat/s4a-m2-interface-recorrencias-integrada`. Originais M2b89ba0c e M14238c5d
preservadas. Os15 commits exclusivos foram transportados com -x, na ordem do
[plano atualizado](S4A_M1_M2_PLANO_INTEGRACAO.md), que registra o mapeamento.

Conflitos apenas em AGENTS/estado/índice (commits c2574ca e b89ba0c). Mantidos os
acréscimos M1 de publicação, billing e correção C13, junto dos checkpoints M2;
nenhum lado escolhido indiscriminadamente. Os relatórios M1/C13 permaneceram
idênticos à main. Interface/testes eram idênticos à M2 original após os15 picks.

Únicos desvios funcionais novos, em **1d5215f43ac9146821dc182948b4e91988fbe7f8**:

- E2E autenticado adicional: duas compras/refunds reais, C13 pela UI e C11
  parcial. A primeira resposta C11 é perdida após COMMIT; replay preserva UUID/
  payload e não duplica liberação. Detalhe e calendário montado são invalidados
  automaticamente, sem recarregar manualmente. Q03/Q04 mostram needs_review e
  CLOSURE_PROOF_INVALID, sem badge de encerramento válido; Q05/Q06 mantêm C13
  histórico e recibo, zero chamada da UI a writers financeiros e caixa intacto.
- Correção localizada de acessibilidade: regra de parágrafo sobrescrevia o token
  de texto de .callout. Em ambos os navegadores, fg#617374/bg#e8f2ef/12px produziam
  contraste calculado4,36:1. `.recurrences .callout { color:var(--action) }`
  restaura o token existente (#155e63 claro,6,53:1), sem mudar palette ou módulos
  legados. Nenhum assert/timeout foi relaxado. Diagnóstico temporário removido.

Dirigidos: antes0/2 por color-contrast (asserções financeiras passaram); depois
**2/2**,18,7s, incluindo Axe claro/escuro. Nenhum defeito estrutural M1 encontrado.
São36 migrations herdadas, zero SQL novo/alterado, sem duplicar o motor financeiro.
**IM2-02 — P3 de fixture:** a primeira rodada integral parou em117/118 componentes
porque o teste de paginação aguardava implicitamente a primeira Promise sob carga
de25 ambientes jsdom. Em f83a6d1, somente a fixture passou a resolver explicitamente
a resposta dentro de act; asserts anteriores preservados, sem timeout/retry/skip.
Dirigidos2/2 e componentes118/118 passaram. Regressão completa reiniciada no SHA
**f83a6d1dd1a27b6b8b94237da0f798a13bc2d2ca**, sem outra mudança de produto.

Limites preservados: memória de pedido não sobrevive a reload/logout; metadata
F08 limitada a1000 pode bloquear C10/C12 com incompletude explícita; Central sem
CRUD de avulsas; lembretes derivados, sem serviço persistente/push/e-mail/WhatsApp;
leitor de tela real e aparelhos físicos sem homologação. Experiência anterior
de teclado/viewport/Radix/temas/toque permanece, sem declaração de WCAG universal.
Os87 aceites integrais continuam NE; feedback/20 decisões preservados.

Os checkpoints seguintes são históricos: M2 foi desenvolvida de a1227ee, não
retroativamente da main nova. Resultados antigos não validam esta integração.

## Checkpoint da auditoria integrada — 02/11/2026

A revisão independente posterior está em
[S4A_M2_AUDITORIA_FINAL.md](S4A_M2_AUDITORIA_FINAL.md). Ela atualiza o estado
efetivo sem reatribuir as execuções de31/10 abaixo ao código novo. Branch M2
mantida, recebida em c2574ca; código corrigido em **1fbd660**. Base a1227ee e
M1 em c69b744 preservadas, sem merge/rebase/transporte/publicação.

Correções com reprodução antes/depois: seleção de evidências invisível após
falha de página, corrida de resposta Q06, count malformado usado como prova de
ausência, descarte de incerteza anterior após nova recusa antes do replay e
retorno de foco ao acionador no WebKit, reproduzido nos quatro tamanhos.
Pedidos incertos conservam UUID/payload: só recibo válido ou a prova contratual
específica de ausência após lock/lookup permite resolver a incerteza. Uma falha
na tentativa seguinte não prova que a anterior deixou de gravar. Nenhuma
migration, writer, regra financeira ou persistência financeira no navegador nova.

Limites mantidos: reload/logout/expiração perdem a recuperação em memória;
Q05/Q06 ajudam a consultar a trilha, mas não reconstroem replay integral.
O teto1000 na metadata F08 afeta C10/C12: faltando uma origem, ausência só é
comprovada se count exato igualar linhas entregues; caso contrário erro explícito.
Paginar os fatos financeiros não pagina esses controles. Não se declarou solução
de escala, nem inexistência de candidatos ou quitação diante de incompletude.

Central mantém recorrências e faturas com significados distintos, sem soma dupla
de consumo/passivo, estimativa como fato ou dispensa como pagamento. Avulsas
seguem sem CRUD/schema. Revisão visual em320/390/768/1440px, teclado/Radix,
tema claro/escuro e texto200%; leitor de tela real, zoom nativo e homologação
em dispositivos físicos continuam pendentes.

PR18 permanece Draft, não incorporado. Os quatro jobs da execução41242608484
falharam antes de etapas (runner_id0); annotations apontam pagamento/limite de
gastos. Sem comprovação de liberação, não houve rerun ou alteração de orçamento.
O procedimento futuro no relatório de auditoria seleciona os commits exclusivos
M2 e preserva os dois commits documentais M1 posteriores à base; não aplicar
patch inteiro entre c69b744 e a árvore M2, que perderia registros de publicação.

As contagens novas e os gates finais estão discriminados na auditoria. Os87
aceites integrais permanecem NE e as20 decisões da stakeholder abertas.

Fechamento desta rodada no código1fbd660: check/domínio180/180, componentes
118/118, SQL/API359/359, Auth **150/150** (75 por navegador,15,3min), tipagens,
build/bundle, SQL S0/lint aprovados e advisors97 sem bloqueantes. SQL não mudou
entre sua execução e o código final. A primeira integral nova foi144/148, com
quatro falhas de retorno de foco WebKit; corrigidas e comprovadas por5/5 dirigidos
e pela integral final. A preparação da fixture Q06 também foi sincronizada após
falha116/117 de componentes; final118/118 sem relaxar assert ou timeout.
Resultados não são CI remoto, homologação humana ou aprovação dos87 cenários.
Stack parada pelo harness, volume preservado e64 capturas intactas;49 regravações
desta rodada restauradas aos bytes recebidos. Só documentação mudou após1fbd660.

## Escopo, base e autorização

Entrega local de 31/10/2026 em `feat/s4a-m2-interface-recorrencias`, criada de
**a1227ee295b281a7ab2d6c1b1607e4ef8279be7e**, base M1 solicitada e validada.
Na inspeção, a branch M1 estava em **c69b74427b4935741697f414ab940475ccaf8602**,
com dois commits posteriores exclusivamente documentais. Permanece intacta;
seu código é o mesmo da base utilizada. Não houve consulta/sincronização remota.
A M2 depende dessa M1 ainda não incorporada à main no contexto recebido.

Implementação/testes iniciados em `03ffc325` e `1e6305c`, com refinamentos
de prévia (`5881d63`), duas evidências (`2ae7970`), teclado (`32517e0`) e
preenchimento civil (`5a9c3fc`) e erro de prévia (`dacd454`). Código final:
**dacd4545676a6e1b18c5b19a4c8169bdd351a923**. Validações são discriminadas
abaixo por árvore/etapa; o fechamento posterior é documental.
Não houve push, PR, merge, rebase, deploy, banco remoto ou implementação M3/M4.

## Arquitetura e arquivos

A aplicação real é React19/Vite/React Router, não Next.js. Reutiliza o shell
autenticado, cliente Rpc, Auth por aba, Radix Dialog, Money, preferências em
memória, categorias/contas/cartões e o domínio puro T1. Nenhuma dependência nova.

`apps/web/src/features/recurrences/` concentra contratos e validação de resposta,
cliente de operações, host de confirmação, formulários, seleção de evidências,
paginação, listagem/detalhes/calendário, faturas e ações rápidas. Integração
aditiva em `ConnectedApp.tsx`, `PersonalSpace.tsx` e estilos conectados.

| Área | Operações existentes utilizadas | Comportamento entregue |
| --- | --- | --- |
| `/app/recorrencias` | Q02, Q03, C01 | Lista paginada, pesquisa/filtros explicitamente sobre itens carregados, direção/natureza, ciclo e próxima ocorrência no horizonte90dias; criação com prévia |
| Gestão da série | Q01, C02, C03, C04 | Condições prospectivas, classificação DF-01, substituição de grade, pausa/retomada finitas e cancelamento; seleção nominal de slot, segmento/ordinal avançados |
| `/app/recorrencias/calendario` | Q03 | Janela padrão90dias, intervalo civil até12meses, nominal/ajustada, estados, paginação, indicador externo de vencidos e erro explícito de cobertura/cursor |
| Detalhe da ocorrência | Q04, C05, C14 | Reagendamento, condições individuais, V/D/E, restante/excesso, configuração, identidade e revisões; direção/natureza individuais bloqueadas |
| Obrigação | C06, C07, C08, C09 | D positivo explícito, dispensa real confirmada, abatimento real e reabertura com D desconhecido ou positivo |
| Evidências | C10, C11, C12, C13 | Seleção de fatos existentes, associação parcial/múltipla, liberação, escolha de descendente legítimo e prova LF-02 com confirmação de destinação |
| Trilha | Q05, Q06 | Histórico paginado, autoria/motivo/revisões e recibo autorizado separado da posição atual |
| `/app/vencimentos` | Q03, S2 get_personal_cards | Acompanhamento de recorrências, assinaturas, vencidos e revisão; faturas em seção distinta, sem total financeiro duplicado |

Rotas novas são fixas. Seleção de série/ocorrência, formulário, prévia, evidências,
UUID, payload e recibos ficam em memória; não entram na URL ou em storage.
O Auth existente é a única persistência de sessão por aba. Logout/troca de
usuário desmontam a árvore e cancelam leituras; resposta antiga não invade a
sessão nova. Não há fixture como fallback no produto.

## Prévia, confirmação e recuperação

O host por espaço permanece montado entre rotas. Obtém revisões atuais por
Q02/Q04 e prévia canônica Q01; nenhuma escrita ou UUID definitivo nessa fase.
A primeira confirmação explícita vincula UUID ao payload/review e faz um único
comando. Conferem-se versão textual M1, espaço, pedido, comando, revisões,
identidade e decisão do recibo. Recibo legado numérico não é aceito como M1.

Conflito de revisão invalida a confirmação e exige prévia e confirmação novas.
Recusa conhecida não é sucesso. Falha de transporte, resposta inválida ou
40P01/40001/57014 preserva pedido original: recuperação somente por replay
integral explícito, nunca por UUID novo automático ou Q06 isolado. Minimizar e
navegar preservam o pedido. Recarregar/sair perde a memória e a tela avisa que
isso não cancela escrita já enviada. O refresh global que desmontaria a sessão
é bloqueado enquanto há pedido pendente.

O recibo só aparece após resposta conferida do banco. Leituras atuais são
recarregadas separadamente, sem prender a saída do recibo a uma atualização de
saldos. Proteção de duplo clique, estado ocupado e pequeno intervalo de saída
seguem o padrão de segurança do diálogo existente. Não há retry automático.

## Valores, evidências e autoridade financeira

Dinheiro entra por `parseBRL`/BigInt e sai como centavos textuais. V desconhecido,
V0 explícito, D desconhecido e D positivo são distintos. Atendimento, E, bruto,
líquido, restante, excesso e necessidade de revisão vêm do backend; a interface
não determina quitação. Reagendar conserva K. Revisar natureza usa C02; C03
preserva a natureza aplicável e C14 omite direção/natureza do override.

Candidatos bancários usam `list_personal_movements` (receita/despesa pertinente,
sem abertura/transferência/pagamento de fatura); compras usam `get_personal_cards`.
Originais corrigidos e origens ocupadas em outra ocorrência não são selecionáveis.
C12 exige associação anterior e seleção de um descendente informado pela M1.
C13 exige seleção dos estornos efetivos e confirmação explícita da obrigação.
Correção posterior é refletida ao atualizar Q04, sem congelar o recibo antigo.

A leitura F08 de revisão/ocupação usa **SELECT owner_read já existente na T2**,
sem grant, função ou schema novo. PostgREST transmite `revision::text` e count
exato; RLS limita ao dono. Nenhum ID financeiro é acrescentado à URL: lê-se o
conjunto do próprio espaço/tipo, ordenado, até1000 registros, e selecionam-se
em memória os candidatos. Ausência só vira revisão0 se a completude dessa
leitura for comprovada; truncamento/falha causa erro explícito. Origens já
encontradas podem ser usadas mesmo com outros registros fora do limite.

Essa fronteira é conservadora, mas há limitação de escala: se houver mais de1000
origens e faltar na página um candidato solicitado, a UI não permite presumir
disponibilidade. Um futuro lookup POST preciso pode ser discutido na M1; esta
entrega não criou RPC paralela nem enfraqueceu o harness. Revisão/ocupação são
apenas insumos otimistas: autorização, efetividade, capacidade, N→1, locks,
manifesto e COMMIT permanecem responsabilidade do motor existente.

## Central, lembretes e experiência

A Central separa consumo de cartão acompanhado por recorrência do passivo/caixa
das faturas S2. Não soma ambos nem infere quitação individual por saldo zero de
fatura; não cria obrigações ou lançamentos. O horizonte real de S2 é indicado
separadamente do calendário90dias; não se promete cobertura global do passado.
Intervalo avaliado, páginas ainda pendentes e vencidos externos são distintos.
Conflito de cursor descarta a lista anterior; K duplicada entre páginas falha.

Lembretes internos são derivados de vencimento próximo/passado, D desconhecido,
configuração pendente ou evidência em revisão. Linguagem neutra, sem punição;
sem preferência persistida, scheduler, e-mail, WhatsApp ou push.

FAB mobile compacto com área48px, safe area, menu de ações existentes e Escape
com devolução de foco. Não aparece sobre diálogos. Navegação mobile mantém
todos os destinos acessíveis por scroll/teclado. Formulários e páginas têm
labels, estados vazios distintos de erro, foco de diálogo/retorno, modo discreto
de valores existente e opções avançadas progressivas. Inspeção visual local em
390px/1440px motivou reduzir o FAB para não cobrir controles de data; imagens
diagnósticas próprias ficaram ignoradas, fora dos commits. Axe/overflow nos
fluxos E2E não equivalem a homologação manual de todos os dispositivos/leitores.

## Testes e revisão

Novos testes locais: contratos/cliente, host StrictMode, formulários,
paginação/cursor, posição monetária/lembretes e metadata de origens.
`supabase/tests/recurrence-interface-read.test.mjs` prova HTTP real F08 com
A/B/anônimo, count exato, revisão textual e ausência de escrita. Não instala
objetos auxiliares ou APIs públicas.

`apps/web/e2e-auth/recurrences.spec.ts`: oito jornadas em cada navegador:

1. Criação, D100/E40, abatimento para40, liberação, dispensa/reabertura desconhecida, duas origens40+60 e revisão da origem liberada.
2. Resposta perdida **depois** de route.fetch/COMMIT, navegação e replay integral idêntico.
3. Concorrência de revisão real, invalidação da confirmação, nova prévia/confirmar.
4. Mobile/teclado/Central, logout e isolamento de sessão A/B.
5. Correção S1-D e reassociação explícita do descendente, sem novo efeito em caixa.
6. Compra/refund S2, LF-02 e invalidação posterior da prova, voltando para revisão.
7. 31/01→29/02→31/03/2028, reagendamento de fevereiro para março sem duplicação e C14.
8. C02/DF-01, pausa/retomada, C03 e cancelamento preservando ocorrência protegida.

As execuções direcionadas encontraram seletores incorretos dos testes e fixture
S2 incompatível (nome do campo/refund), corrigidos sem mudar produto financeiro.
A revisão do frontend corrigiu controller de histórico sob StrictMode, fronteira
de refresh enquanto pedido incerto, validação de provas antes de render e limite
civil9999 em lembretes. Falhas de cursor/completude e metadata não viram vazio
ou revisão0. A ordem DOM do FAB foi reproduzida como falha por teste de Tab e
corrigida: ações vêm depois do botão, Escape retorna ao toggle. C03 passou a
preencher frequência/âncora/fim do segmento escolhido e escolher o default por
nominal_start, sem supor mensal ou UUID cronológico. Fixture semanal com UUID
fora de ordem comprova o preenchimento. Nenhum defeito M1 que exigisse
migration/writer foi reproduzido. Erro de transporte em Q01 é identificado como
falha de consulta sem nova escrita, distinto de erro após envio do comando;
não se oferece recuperação de UUID inexistente. Regressão de componente prova
essa separação. A confirmação também explicita comando, motivo, situação
operacional e magnitudes de associação, sem declarar pagamento por conta própria.

### Rodadas finais locais

| Verificação | Resultado observado / revisão |
| --- | --- |
| Check/lint, typecheck domínio e domínio | Aprovados,180/180; última execução em dacd454 |
| Web typecheck/componentes | Aprovados,109/109 (63 anteriores+46 novos),23 arquivos; dacd454 |
| SQL S0 | Aprovado, transação de prova revertida |
| SQL/API integral |359/359, sem skips;355 anteriores+4 metadata HTTP M2; iniciou em1e6305c e SQL/testes de banco permaneceram idênticos até dacd454;342309ms |
| SQL lint/advisors | Aprovado;97 findings, nenhum bloqueante; sem alterações de schema |
| Build autenticado/bundle | Aprovados em dacd454; configuração pública presente e chave administrativa ausente |
| Auth integral Chromium/WebKit | **136/136**,68 por navegador,12,1min;120 anteriores+16 execuções das8 jornadas M2, em dacd454; nenhuma falha/skip |

Os4 novos itens HTTP incluem3 subtestes e o teste pai, conforme runner; não são
quatro protocolos PG independentes. As63 provas T2 e22 C04 já estão contidas
na integral anterior, não somadas novamente. Corridas/escala M1 foram repetidas
pela integral: limite SQL8s mantido, até500 séries, sem promessa de escala geral.
Q03 nessa prova retornou primeira página de100 com `has_more=true`:500 séries
em90dias318ms e12meses1087ms. São medições locais controladas do backend,
não benchmark completo de UI ou de todo histórico financeiro.
O primeiro build da sequência foi recusado por tipos de testes novos (opção
`exact` de Testing Library e fixture de data estreita); corrigidos, tipagem e
componentes repetidos e build aprovado, sem ignorar erros.
Uma rodada Auth em5a9c3fc foi interrompida deliberadamente para incluir a última
regressão de erro Q01; não é contada como integral aprovada. A execução final
em dacd454 manteve workers1, timeout90s, sem retries/skips ou novas gravações
automáticas de Auth, traces, HAR, vídeo ou storageState.

Stack confirmada pelo harness: `financeiro-s0-test`, container/label esperados,
127.0.0.1:15422, API15421, shadow15420/Studio15423, PostgreSQL17.11 e35 migrations.
Usuários exclusivamente fictícios de teste e zero sessões de cliente ao iniciar.
Nenhum reset, nova migration, modificação de banco remoto ou volume removido.
Suítes de banco/Auth executadas sequencialmente, sem aumentar timeout ou skips.

### Encerramento e verificações

`npm run db:stop` aprovado; Docker sem containers em execução e volume
`supabase_db_financeiro-s0-test` presente. As64 capturas históricas foram
comparadas byte a byte com a base;52 regravadas pela suíte foram restauradas.
As35 migrations, domínio, scripts/harness, dependências/lockfile, workflows,
contratos/aceites e os dois documentos da stakeholder permaneceram inalterados.
Original M1 continua em c69b744. Nenhuma operação remota realizada.

Diff exclusivo M2:30 arquivos, agrupados em21 arquivos de feature (11 módulos
de produto e10 de teste/suporte),2 integrações Auth,1 CSS,1 suíte Auth E2E,
1 teste HTTP local e4 documentos. Sem arquivos temporários rastreados.
UTF-8,63 referências locais, `git diff --check`, padrões reconhecíveis de
segredos e comparação de arquivos protegidos verificados. Os helpers e duas
imagens diagnósticas criados nesta execução foram removidos; logs de validação
permanecem ignorados e não integram os commits.

### Parecer local

- Interface C01–C14/Q01–Q06: **APTA PARA REVISÃO LOCAL**, com jornadas executadas.
- Regressões e isolamento: **APROVADOS NO RECORTE EXECUTADO**, sem generalização
  para todos os estados possíveis ou homologação humana.
- Encerramento local: **APROVADO**, após documentação/commit e árvore limpa.
- Publicação: **NÃO EXECUTADA/NÃO AUTORIZADA**. Recomenda-se revisar a M2 e,
  somente depois da incorporação M1, preparar seu delta exclusivo conforme abaixo.

Não há bloqueio novo de contrato funcional identificado nesta entrega. Permanecem
a fronteira conservadora de metadata F08, escala, homologação humana e os
87 critérios integrais NE. Avulsas e preferências persistidas dependem de contrato
próprio; não foram implementadas por inferência.

## Rastreabilidade e limites

Todos os87 critérios integrais permanecem **NE**. A matriz M1 e o contrato de
aceite foram preservados. As provas abaixo são técnicas parciais da jornada UI,
não execução literal de cada cenário/corte/concorrência ou homologação humana.

| Critérios relacionados | Evidência nova M2 | Limite |
| --- | --- | --- |
| A01–A04, A21, A23 | parsing, calendário bissexto/zero, centavos grandes, coverage/cursor e datas civis | Não repete todos os valores/datas desses cenários |
| A05–A08, A82/A84/A85/A87 | gestão prospectiva, protegida, pausa/retomada, substituição, cancelamento e C14 | Não prova todos os interleavings ou revisão de natureza inversa |
| A09–A11, A14, A16, A27 | associação parcial, posição do banco, liberação e correção/rebind; caixa comparado | Duas contas, excesso e todos os tipos de origem não homologados integralmente na UI |
| A19/A20/A22, A63 | sessão, HTTP RLS A/B/anônimo, transporte perdido, recibo e revisão real | Não generaliza para toda falha de infraestrutura/concorrência |
| A56/A59/A68, A72/A76 | dispensa, D100/E40→D40, reabertura desconhecida, LF-02 e prova invalidada | Valores exemplares distintos de alguns critérios; ainda prova parcial |
| A24 | regressão local ampliada | Não é CI remoto ou aprovação humana |

AT-01/AT-06 e IA-M1-02/P3 mantêm os limites da M1; a UI não substitui PostgreSQL.
Grandes catálogos são paginados; próximas ocorrências usam lotes limitados a10
consultas paralelas. Não se afirma escala ilimitada, suporte offline, persistência
de pedido após reload ou fidelidade histórica bitemporal.

Avulsas seguem sem contrato aprovado: apenas espaço explicativo na Central,
sem schema/CRUD improvisado ou recorrência artificial. Preferências de alertas,
notificações externas, metas, projeção, eventos, PWA e widgets nativos continuam
fora do escopo. As seis propostas e20 decisões do feedback/roadmap foram preservadas.

## Transporte futuro — instrução não executada

Após a incorporação futura da M1, verificar a main atualizada e ancestralidade;
criar uma branch de entrega a partir dela. Inspecionar o delta dos commits M2
**posteriores a a1227ee**, transportar somente esses commits, conferir conflitos
documentais sem sobrescrever fatos mais recentes e revalidar. Não reaplicar as
nove migrations ou commits M1; não fazer rebase da M1 preservada. Esta rodada
não executou nenhum passo remoto desse procedimento.
