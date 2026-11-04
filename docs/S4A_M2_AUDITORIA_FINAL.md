# S4A-M2 — auditoria final e preparação de integração M1/M2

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


## Auditoria do transporte pós-PR18 —02/11/2026

Base integrada **3cd5a4f9686fab524399b63a52c02abf82cbbebb**, PR18 merged com
4238c5d/C13. Nova branch `feat/s4a-m2-interface-recorrencias-integrada`, sem
reescrever originais M14238c5d/M2b89ba0c.15 picks -x conferidos pelos footers;
nenhum commit/migration M1 reaplicado. Conflitos documentais no pick8 (AGENTS,
estado, índice) e pick15 (índice); preservadas ambas as evidências e relatórios M1.

Comparação após transporte: código funcional M2 idêntico ao original; diferenças
M1 herdadas incluem o SQL/teste/relatório C13, além de registros documentais.
Contra origin/main, zero delta de36 migrations, writers, domínio, scripts,
dependências, workflows, contratos financeiros e documentos da stakeholder.

**IM2-01 — P2 de acessibilidade reproduzido:** nova jornada C13/C11 parcial passou
por todas as asserções financeiras, mas falhou Axe color-contrast nos dois browsers.
Cores computadas sanitizadas97/115/116 sobre232/242/239,12px, razão4,36:1.
Corrigido somente o seletor M2 de callout para o token --action já existente,
razão calculada6,53:1 clara. Dirigidos depois2/2 em claro/escuro, sem relaxar teste.
Não foi defeito financeiro, nova regra C13 ou redesenho visual por preferência.

Código/teste em1d5215f; nenhum outro desvio funcional. Nova prova usa C13/C11 reais,
perda de resposta após COMMIT e replay de mesmo pedido, Q03/Q04/UI sem estado
válido obsoleto depois da confirmação, Q05/Q06 históricos e ausência de writers
financeiros no navegador. PostgreSQL continua a autoridade; sem fórmula de quitação
no frontend. Correções AM2-01/02/03/04 e foco WebKit originais foram preservadas.

**IM2-02 — P3 de fixture reproduzido:** rodada integral inicial117/118 parou na
espera implícita da primeira resposta do teste de paginação. f83a6d1 controla a
Promise da fixture e usa act para as respostas, conservando todos os asserts.
Nenhum hook, timeout, worker ou invariante alterado; dirigidos2/2 e componentes
118/118 passaram. Regressão integral reiniciada nesse SHA.

Regressão integral em execução; gates finais e novas contagens serão registrados
após os resultados, sem reaproveitar os números pré-C13. Permanecem memória após
reload, limite1000, homologação de acessibilidade/dispositivos e P3 de escala;
87 aceites integrais NE e limites AT-01/AT-06 mantidos. Seções abaixo históricas.

## Revisão e limites — 02/11/2026

Branch `feat/s4a-m2-interface-recorrencias`, recebida limpa em
`c2574cadfb29716bd0c7cd251fd1b34e4f1eb5e3`. Base explícita da M2:
`a1227ee295b281a7ab2d6c1b1607e4ef8279be7e`. Código após correções desta auditoria:
**1fbd660ade6352a21857b94fe2ed29f817834c9d**; encerramento documental posterior.
ce929f1 sincroniza somente a fixture Q04/Q05 da regressão de recibos;1fbd660
inclui o retorno de foco explícito e a jornada de toque móvel. Nenhum código
de produto foi alterado depois desse HEAD durante a regressão final.

Autorizados inspeção remota de CI, testes/correções locais M2 e documentação;
rerun único somente após comprovar ausência de bloqueio/gasto não autorizado.
Nenhuma autorização de merge, push M2, PR M2, deploy, banco remoto ou M3/M4.
M1 local preservada em `c69b74427b4935741697f414ab940475ccaf8602`.

Foram examinados módulos/testes de `apps/web/src/features/recurrences`, suíte
Auth associada, shell/Router/cliente Auth, contratos S4-A/M1, protocolos RE/L/AT,
auditoria T2, feedback e roadmap. Auditoria estática foi complementada por
reproduções negativas de componentes, HTTP/E2E reais e revisão visual. Componentes
com RPC simulada comprovam comportamento da UI, não autorização/COMMIT do banco.

## CI M1 — evidência remota, não teste local

[PR18](https://github.com/viniciusfs-seno/financeiro/pull/18): aberto, Draft,
head `c69b744`, base main `4b6658263e8c97a15622bd3b7fa9f83380283bf1`, não
incorporado, auto-merge ausente. A main remota foi conferida por API somente leitura.

[Execução41242608484](https://github.com/viniciusfs-seno/financeiro/actions/runs/41242608484):
attempt1, evento pull_request, criada31/10/2026 às21:13:52Z, encerrada21:13:57Z.
Os quatro jobs começaram em21:13:53Z; core/database terminaram21:13:55Z,
web/first-use21:13:56Z. Todos `failure`, **runner_id=0, runner_name vazio,
steps=0**. Não houve checkout ou execução de teste nesses jobs.

| Job | Check/job ID | Conclusão observada |
| --- | --- | --- |
| core |124659417327 | failure antes de etapas |
| database |124659417063 | failure antes de etapas |
| web |124659417284 | failure antes de etapas |
| first-use |124659417442 | failure antes de etapas |

As quatro annotations oficiais informam falha em pagamentos recentes **ou**
necessidade de aumentar limite de gastos, orientando verificar Billing & plans.
Não foi determinado qual alternativa corresponde à conta. O notice sobre
ubuntu-latest/Ubuntu26 não é a annotation de falha. Actions está habilitado,
com allowed_actions=all; isso não comprova orçamento ou pagamento regularizado.

Não foi obtida comprovação atual de liberação da restrição/ausência de gasto.
**Rerun não executado**: a condição expressa da autorização não foi satisfeita.
Não se presumiu liberação por virada do mês, nem se alterou billing, orçamento,
workflow, runner, dependência ou código M1. A listagem do SHA só mostrou as duas
execuções antigas41242608484/41242605899, ambas attempt1/failure. A execução
histórica local em a1227ee não substitui o check do HEAD c69b744.

O YAML foi lido: core faz check; database instala/testa SQL/API/lint/advisors;
web valida componentes/build/demo; first-use valida build conectado/Auth. Se
executado na M1, não inclui os testes exclusivos M2. Nenhum desses passos foi
executado na run falha em análise; resultados locais abaixo não são CI remoto.
Consulta final somente leitura às05:55:34Z de02/11 confirmou os mesmos SHAs,
Draft aberto, auto-merge ausente e attempt1/failure nos quatro jobs, sem etapas.

## Achados reproduzidos e riscos delimitados

| ID | Prioridade | Evidência | Tratamento / risco residual |
| --- | --- | --- | --- |
| AM2-01 | P2 | Após transporte incerto, um segundo erro42501 removia a opção de recuperar e permitia descartar o UUID; reproduzido em OperationHost.test | Corrigido em1dce885: incerteza anterior é preservada, sem novo UUID. HTTP injeta recusa antes do replay depois de COMMIT real e exige terceiro envio integral igual |
| AM2-02 | P2 | Ao falhar página seguinte, EvidencePicker apagava candidatos mas mantinha seleção no callback do formulário | Corrigido em4348b6f: limpar seleção e payload ao descartar a consulta; teste antes falhou, depois passou. Backend sempre revalidava a proposta; não foi demonstrado dinheiro duplicado |
| AM2-03 | P3 | Duas consultas Q06 fora de ordem mostravam o recibo antigo por último; fechar painel não invalidava leitura pendente | Corrigido em4a6199f: sequência local de leitura e invalidação no fechamento. Reprodução com duas respostas controladas, sem mutação de recibo financeiro |
| AM2-04 | P3 | count NaN ou negativo era aceito como prova de ausência; SDK instalado usa parseInt em Content-Range | Corrigido em4348b6f: só igualdade exata count=linhas entregues comprova ausência. Reprodução de resposta malformada simulada; não se afirma que PostgREST local produziu tal header espontaneamente |
| AM2-05 | P2, disponibilidade conhecida |1000 linhas/count1001 e candidato ausente causam erro explícito; reprodução no leitor de cliente com dados simulados | Limite conservador mantido; não há bypass financeiro. Afeta seleção C10/C12, não Q03/Q04/histórico/central em geral. Detalhes abaixo |
| AM2-06 | P3, arquitetura conhecida | Reload após resposta perdida encerra a memória do pedido; E2E confirma zero reenvio automático e acesso ao recibo histórico | Limitação mantida, sem storage financeiro. Não há garantia de recuperar payload/UUID integral depois de reload/logout/expiração da sessão |
| AM2-07 | P2, acessibilidade | Primeira suíte integral nova:144/148; quatro tamanhos WebKit não devolviam foco ao botão após Escape. Chromium passou; captura dependia de document.activeElement, diferente do acionador nesse fluxo | Referência explícita do acionador no Draft; ações rápidas devolvem foco ao toggle sobrevivente à desmontagem do menu. Provas posteriores discriminadas abaixo; sem mudança de lógica financeira |

Nenhum P1 novo foi reproduzido. Isso não é prova universal de ausência de falhas.
Textos de prévia/recibo foram ajustados para identificar o **Financeiro**, evitando
sugerir confirmação por instituição bancária externa ou exigir compreender COMMIT.
Nenhum cálculo de quitação, regra financeira ou contrato público foi alterado.

### AM2-01 — prova de resolução versus erro de outra tentativa

Protocolos [RE01–RE08](S4_A_PROTOCOLOS_INTEGRIDADE.md) já distinguem rollback
de uma tentativa de certeza sobre todas as anteriores.42501/22023 podem ocorrer
antes de L02.23514/40P01/40001/57014 descrevem no máximo a tentativa que retornou
o erro. Nenhum desses erros deve apagar incerteza anterior por conveniência.

`RecurrenceOperationHost.confirm` conserva um marcador apenas em memória até:

1. Receber e validar o recibo pelo replay integral original; ou
2. Receber **code55000/messageS4_REVIEW_CONFLICT da RPC contratada**, que prova
   ausência de recibo após lock/lookup e permite nova prévia e confirmação.

Essa segunda regra depende da M1 efetiva: `private.s4a_execute`, em
`20261029161343_s4a_m1_transactional_commands.sql`, linhas156–177, autoriza,
bloqueia pedido e procura recibo antes de CAS/decisão. As demais origens desse
erro no caminho de comando ficam depois desse ponto ou na guarda do COMMIT.
Não usar S4_CURSOR_CONFLICT, erro sem code correspondente, autenticação ou
consulta Q06 sem recibo como prova equivalente. Uma mudança futura dessa
semântica M1 exige revisar a dependência da UI.

UUID/payload/review são preservados entre rotas. Pedido incerto não pode ser
substituído por outro formulário, fechamento apenas minimiza e refresh que
desmontaria o host permanece bloqueado. O recibo antigo não redefine o estado
atual: Q04 recarrega separadamente. Não há retry automático, novo UUID para
destravar, localStorage/sessionStorage/URL de rascunho ou logs de credenciais.

Após reload, a nova instância não sabe o payload anterior. Ela não o recria nem
reenvia; Q05/Q06 permitem investigar o histórico autorizado, mas Q06 não é replay.
Uma nova submissão manual é nova intenção e pode duplicar planejamento se o
usuário ignorar o histórico. A limitação deve permanecer explícita; não foi
resolvida artificialmente com persistência de dados financeiros no navegador.

### AM2-05 — alcance do limite1000

`originReader` faz um GET owner-scoped, ordenado por id, `limit(1000)`, count
exato e revisão convertida para texto. Não há IDs econômicos na URL. Se todas
as origens solicitadas estiverem presentes, suas revisões podem ser utilizadas.
Se faltar qualquer uma, somente count exatamente igual ao número de linhas
entregues comprova ausência e permite revisão0; caso contrário falha.

Com mais de1000 origens do mesmo tipo, podem ficar indisponíveis candidatos
existentes após a primeira página **e** candidatos novos cuja ausência não pode
ser provada. Filtrar datas/paginar fatos bancários ou compras não pagina F08,
portanto não elimina o problema. O erro não é apresentado como lista vazia ou
quitação. Q01/COMMIT ainda revalidam revisões/ocupação; não se criou autoridade
financeira no cliente.

O teste novo de1000 linhas é prova do algoritmo cliente, não uma fixture de1001
origens persistidas em PostgreSQL. HTTP real A/B/anônimo/count/revisão foi
reexecutado no recorte já existente. Não se removeu o teto ou se improvisou
paginação multi-request como snapshot. Um lookup preciso ou paginação com
semântica comprovada requer revisão própria da fronteira com M1.

## Catálogo público — conferência dos vinte contratos

Símbolos: `client.prepare/execute`, `SeriesForm`, `OccurrenceForm`, parsers em
`contracts.ts` e `History/Calendar/OccurrenceDetail` em `Recurrences.tsx`.

| Operação | Conferência da UI e limite |
| --- | --- |
| C01 create_personal_recurrence | Terms/Schedule fechados, Vnull distinto de0, Q01 antes de UUID/confirmar; não materializa nem posta dinheiro pelo cliente |
| C02 revise_personal_recurrence | Segmento/ordinal explícitos, Terms com direção fixa; natureza prospectiva é classificação, protegidas ficam sob decisão M1 |
| C03 replace_personal_recurrence_schedule | Corte civil, frequência/âncora/fim do segmento selecionado; defaults por nominal_start, não UUID; natureza preservada |
| C04 set_personal_recurrence_lifecycle | Ação explícita; pause/resume com limite exclusivo, cancel com null; sem recuperar automaticamente pausadas |
| C05 reschedule_personal_recurrence_occurrence | K preservada, somente data ajustada enviada; reagendamento não cria outro ordinal |
| C06 set_personal_recurrence_due | D positivo por parseBRL/BigInt; confirmar/revisar explícitos; mudança concorrente de intenção pode exigir fechar/atualizar/reabrir formulário |
| C07 waive_personal_recurrence_occurrence | Confirmação de concessão real, sem interpretar como pagamento; E0 é conferido no servidor |
| C08 rebate_personal_recurrence_due | Redução real e D positivo explícitos; não descarta E/excesso ou altera ledger |
| C09 reopen_personal_recurrence_occurrence | LF-01 admite desconhecido explícito ou novo positivo; não restaura D antigo silenciosamente |
| C10 allocate_personal_recurrence_evidence | Origens/centavos/revisões exatos, confirmação D opcional explícita, N→1/capacidade/efetividade no servidor; AM2-01/02/04 corrigidos |
| C11 release_personal_recurrence_evidence | IDs de alocação escolhidos, motivo e Expected; preserva compra/pagamento/histórico |
| C12 rebind_personal_recurrence_evidence | Associação anterior e descendente legítimo escolhidos; nenhuma escolha automática de cadeia ou escritor legado |
| C13 close_personal_recurrence_by_refund | Provas efetivas e destinação confirmadas; fatura zero não autoriza encerramento; invalidação posterior via Q04 |
| C14 revise_personal_recurrence_occurrence_terms | Override omite direction/nature, situação individual restrita; backend recusa transições não contratadas |
| Q01 preview_personal_recurrence_command | Expected por Q02/Q04 atuais, argumentos canônicos comparados, zero comando/UUID definitivo até confirmar |
| Q02 get_personal_recurrence_series | Espaço validado por linha/versão/segmento, cursor e revisão textuais; filtros locais explicitamente sobre páginas carregadas |
| Q03 get_personal_recurrence_calendar |90dias/12meses, nominal/ajustada, cobertura separada de páginas, cursor opaco; conflito descarta dados, não presume vazio |
| Q04 get_personal_recurrence_occurrence | K conferida, V/D/E/estado do servidor, bruto/líquido/restante qualificados; não cria quitação no frontend |
| Q05 get_personal_recurrence_history | Histórico autorizado/paginado; motivo/autoria/revisão, sem escrita ou seleção automática de financeiro |
| Q06 get_personal_recurrence_receipt | Pedido/espaço do recibo conferidos, histórico separado do estado atual; AM2-03 fecha corrida de respostas |

Códigos públicos, assinaturas SQL, valores monetários, datas e limites M1 não foram
alterados. React/Router/Auth existentes foram reutilizados; nenhuma arquitetura
Next.js, backend paralelo, grant, migration, dependência ou writer antigo novo.

## Central e revisão de uso real

Q03 é a fonte de recorrências/assinaturas/ocorrências; S2 get_personal_cards é a
fonte das faturas; lembretes são derivados de datas/qualificações retornadas.
São seções com significados diferentes, sem somar consumo da assinatura ao
passivo da fatura como duas dívidas. V estimado e D desconhecido continuam
rotulados; vencer não paga, dispensa não é pagamento, lembrete não cria fato.

E2E novo associa compra real100 a assinatura com D desconhecido, confere uma
fatura S2, ausência de total200/quitação automática, caixa intacto e histórico
idêntico antes/depois das consultas. Avulsas só têm explicação de pendência;
não existe cadastro/schema disfarçado de série única. Preferências persistidas,
notificações externas, metas/projeção/PWA não foram implementadas.

Revisão visual real com dados fictícios:320×900,390×900,768×900,1440×900,
Central, formulário de D e prévia. Imagens locais ignoradas, sem capturar login,
tokens ou headers. Fluxos dirigidos cobrem nomes longos, modo claro/escuro,
texto200%, overflow, Tab/Shift+Tab/Escape e foco Radix/retorno ao acionador.
Não se atribui teste manual de NVDA/VoiceOver ou zoom nativo do navegador a
verificações de árvore ARIA/Axe ou ampliação CSS de texto. Homologação humana,
dispositivos físicos e leitores reais permanecem pendentes.
Uma jornada adicional usa contexto Playwright isMobile/hasTouch em390×844 e
tap no menu/abertura/fechamento, sem escrita de recorrência. É emulação de
toque/viewport, não execução em aparelho físico ou homologação mobile humana.

Na primeira execução integral, a verificação de retorno de foco falhou
deterministicamente nos quatro tamanhos WebKit, no encerramento após Escape
(`recurrences.spec.ts`, jornada "Central, nomes longos, foco e texto ampliado").
Axe, ausência de overflow e foco inicial/trap já haviam passado. A UI guardava
o elemento ativo, não necessariamente quem acionou o clique. A correção passa
esse alvo explicitamente nas aberturas de série/ocorrência; no menu flutuante,
o alvo é `rec-quick-toggle`, pois o item é desmontado ao abrir o diálogo. O
fallback continua no título da página se o acionador deixar de existir. Não se
alterou o comportamento nativo de foco do WebKit, nem se relaxou o assert.

Foi acrescentado um teste de componente com clique disparado sem tornar o
acionador ativo e outro caminho E2E no menu rápido. A regressão de corrida Q06
também passou a concluir as leituras imediatas Q04/Q05 dentro de act antes de
controlar respostas Q06 pendentes: uma execução completa anterior havia falhado
nessa preparação (116/117), sem evidência de falha nova no produto. Nenhum
timeout, skip ou retry foi aumentado/adicionado para esses testes.

## Novas validações locais

Docker Desktop estava fechado. Inicialização oficial normal recuperou Engine29.9.2;
sem restart, prune, remoção de volume, reset de banco ou alteração de rede.
Harness confirmou projeto/container/label e127.0.0.1:15422/API15421,35 migrations,
PostgreSQL17.11, zero sessão ativa concorrente e usuários exclusivamente fictícios.

Resultados de31/10 (180/109/359/136) permanecem históricos. Nesta rodada,
SQL S0 passou e SQL/API **359/359**, sem skips,455267ms, sobre os mesmos blobs
SQL/testes de banco presentes até1dce885. Inclui355 anteriores e4 HTTP M2,
com T2/C04/concorrência/escala contidos, não somados novamente. SQL lint passou;
advisors97, nenhum bloqueante. Build/bundle aprovados, sem chave administrativa.
Componentes novos primeiro reproduziram falhas; correções passaram nas provas
dirigidas. Após corrigir foco, a seleção WebKit passou **5/5** (ação rápida e
quatro resoluções),45,9s. Check/domínio180, tipagem e componentes118/118
passaram nessa árvore. A execução integral anterior foi144/148, com as quatro
falhas AM2-07 explicitadas; não foi apresentada como verde.

### Fechamento empírico no HEAD1fbd660 — 02/11/2026

| Verificação | Nova execução efetiva | Alcance |
| --- | --- | --- |
| npm run check | Aprovado;180/180 domínio, zero falhas/skips | Inclui lint/tipagem do domínio; legado preservado |
| npm run web:typecheck | Aprovado | Inclui novos componentes/testes |
| npm run web:test |118/118,25 arquivos, zero falhas/skips |109 anteriores+9 regressões novas; RPC simulada não comprova COMMIT |
| npm run test:sql | Aprovado | SQL S0 no banco local protegido |
| npm run test:db |359/359, zero falhas/skips,455267ms |355 anteriores+4 HTTP M2; mesmos blobs SQL/testes/harness até HEAD final |
| npm run db:lint | Aprovado | Nenhum SQL alterado nesta auditoria |
| npm run db:advisors |97 achados, nenhum bloqueante | Não equivale a ausência de riscos/security-definer |
| npm run web:local:build | Aprovado, bundle sem chave administrativa | Reconstruído com o código1fbd660 |
| npm run web:e2e:auth |**150/150**,75 Chromium+75 WebKit,15,3min, zero falhas/skips |120 anteriores+30 execuções M2;7 jornadas únicas novas nesta auditoria,14 execuções adicionais às136 históricas |

A suíte final terminou antes da conferência local de03:12:06−03. Check, tipagem,
componentes e build dessa bateria foram executados novamente no HEAD1fbd660;
nenhum código de produto mudou depois. SQL/API/lint/advisors foram executados
nesta mesma rodada antes do ajuste de foco, contra os mesmos blobs de banco,
testes SQL/API e harness, comprovadamente inalterados: não se reatribui seu
horário de execução à suíte Auth. O commit posterior é documental.

As quatro falhas WebKit AM2-07 não reapareceram após a correção, nos5 testes
dirigidos nem na integral final. Isso não resolve causalmente os antigos timeout
WebKit/ERR_NO_BUFFER_SPACE, que não foram reproduzidos nesta bateria e continuam
históricos/inconclusivos. Nenhuma investigação ilimitada ou flag de navegador nova.

AT-01/AT-06 mantêm o alcance da M1 nos interleavings executados, sem garantia
universal. A M2 não comprova isoladamente locks, RLS ou COMMIT com mocks.
Os87 critérios integrais continuam NE; feedback e20 decisões abertas preservados.

### Integridade do encerramento

Stack encerrada pelo harness (`npm run db:stop`: passed); Docker sem containers
em execução após o encerramento, volume `supabase_db_financeiro-s0-test`
preservado. Nenhum reset, migration nova, intervenção global de rede ou remoção
de volume nesta rodada. As64 capturas históricas foram conferidas contra c2574ca;
49 arquivos regravados nesta execução foram restaurados byte a byte, sem alterar
o acervo. O resultado histórico de52 regravações de31/10 não foi reescrito.

Diff desta auditoria limitado a13 arquivos de código/testes M2 e cinco documentos.
Contra a base M2 a1227ee, não há mudança em35 migrations, domínio, scripts/harness,
dependências/lockfile, workflows, contrato de critérios, feedback/roadmap ou
relatório M1. M1 local continua c69b744. Isso não apaga o delta documental M1
que deve ser preservado no futuro transporte.

`git diff --check`, UTF-8/LF dos35 SQL e66 referências Markdown locais conferidos.
Busca nos33 textos alterados não encontrou padrões reconhecíveis de chaves/JWTs
ou chave privada; é inspeção limitada, não prova universal de ausência de segredos.
Scripts/imagens diagnósticos desta execução são ignorados e removidos no
encerramento, sem versionamento; logs de validação locais ignorados não integram
o commit. Nenhum token, payload financeiro ou dado Auth foi publicado.

## Integração futura — preparada, não executada

### Diferenças entre históricos

Código M1 comum em a1227ee/c69b744: nenhuma diferença de produto, SQL, testes,
workflow, dependência ou harness. Os únicos commits M1 posteriores são:

- `97c99ca`: publicação PR18/revisão/CI.
- `c69b744`: registro do impedimento de billing.

Ambos alteram somente `AGENTS.md`, `docs/ESTADO_ATUAL.md` e
`docs/S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md`. A M2 altera concorrentemente os
dois primeiros; **não altera o relatório M1** em seu delta desde a1227ee.
Um patch entre as árvores c69b744 e M2 mostraria a retirada dos registros M1
de publicação, por ausência de ancestralidade documental; NÃO aplicar esse
patch inteiro ou sobrescrever a main com a árvore antiga M2.

### Commits exclusivos selecionados, em ordem

1. `03ffc325df358ecd9fbfcee74d9375c215d0a51e`
2. `1e6305cb787d1fabacf9133724b7f2f4f184a6ea`
3. `5881d63ce0cd8a0e57aa2f22c74ed747c465fb0e`
4. `2ae79704b3d30ddb88b4dd7607ee8b1ce29094fe`
5. `32517e0db3c18a893090b006470f9c0c0bcf0e31`
6. `5a9c3fce5ca42d2b8a6443d209049c39d13840ee`
7. `dacd4545676a6e1b18c5b19a4c8169bdd351a923`
8. `c2574cadfb29716bd0c7cd251fd1b34e4f1eb5e3`
9. `4348b6f43165ada0f8f84d72cd00afe44e638c6b`
10. `4a6199f4f43abfc7562127cdbda58f720133abca`
11. `1dce8853f8b1b1e0e98b9813b457b7a051f5ac81`
12. `ce929f1298441c4ace8a71eb64ebb50df167ab55`
13. `1fbd660ade6352a21857b94fe2ed29f817834c9d`
14. Commit documental de encerramento desta auditoria, identificado pelo SHA
    na entrega final; incluir só após conferir seu diff documental.

### Procedimento condicionado a nova autorização

1. Regularizar/verificar billing e executar CI no HEAD M1, sem gasto não autorizado.
2. Revisar e incorporar M1 à main somente com autorização específica. Nesta
   rodada não houve merge, nem recomendação para contornar os checks falhos.
3. Confirmar árvore limpa, fetch/main atualizada por fast-forward e ancestralidade
   do merge autorizado. Preservar as branches M1 e M2 originais.
4. Criar futura branch M2 de publicação dessa main. Conferir a lista com
   `git log --reverse --format="%H %s" a1227ee..feat/s4a-m2-interface-recorrencias`;
   não selecionar commits M1 nem os97c99ca/c69b744, já integrantes da main.
5. Transportar apenas os14 commits exclusivos conferidos, por cherry-pick local
   com `-x`. Não fazer merge/rebase indiscriminado ou force-push.
6. Resolver AGENTS/estado preservando os fatos de publicação/CI da M1 e os novos
   fatos M2 datados. O relatório M1 deve manter integralmente seus acréscimos.
7. Exigir zero diff de `supabase/migrations` contra essa main, sem duplicação das
   nove M1; inventário atual de35 migrations. Se a main avançar com outras mudanças,
   inspecioná-las antes de transportar. Exigir zero mudança M2 de writers/harness/
   contratos financeiros.
8. Comparar código/testes M2 da branch original com a reconstruída, particularmente
   feature/Router/Auth/CSS/E2E/metadata HTTP. Explicar qualquer diferença adicional;
   documentação pode diferir para preservar fatos mais recentes da main.
9. Reexecutar regressões e emitir gate de publicação. Só depois, com autorização,
   abrir um único Draft PR M2. Não publicar durante esta auditoria.

## Gates do checkpoint

| Gate | Parecer atual |
| --- | --- |
| A — CI M1 | **BLOQUEADO**: último HEAD sem etapas, restrição de cobrança/limite sem liberação comprovada |
| B — Segurança/contratos M2 | **APROVADO COM RESSALVAS**: defeitos reproduzidos corrigidos; AM2-05/06 mantidos, sem prova universal de segurança |
| C — UX/acessibilidade | **APROVADO COM RESSALVAS**: foco WebKit corrigido, Axe/teclado/temas/toque e viewport aprovados; humano/leitor real/zoom nativo pendentes |
| D — Regressões | **APROVADO** nos testes e camadas efetivamente executados; não é CI remoto ou aceite integral |
| E — Integração M2 | **NÃO RECOMENDÁVEL executar agora**: M1 não incorporada/CI bloqueado; procedimento preparado |
