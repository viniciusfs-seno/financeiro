# M3 — auditoria adversarial e preparação do Draft

04/11/2026. Branch `feat/s4-m3-planejamento-integrado`, base incorporada
`ac82ffc7424518571d348832ed0d54248520924e`, revisão inicial `d290f84`.
Autorização posterior permite correções locais M3, push exclusivo da branch,
um PR Draft, acompanhamento de CI e solicitação de revisão Codex. Não permite
merge/auto-merge, deploy, banco hospedado, serviços pagos, writers antigos ou M4.

## Método e fronteiras

Revisão separada da implementação: contratos D01–D11/cinco esclarecimentos,
diff direto contra main, oito migrations iniciais, domínio, treze wrappers,
funções privadas/guardas, transportes e componentes. Hipóteses financeiras
foram reproduzidas com APIs reais e dados sintéticos no harness protegido.
Não é homologação humana nem prova de ausência universal de defeitos.

Main remota conferida por fetch: `ac82ffc`; árvore inicial limpa e ancestralidade
correta. PostgreSQL17.11, Node24.22.1, CLI fixado2.121.0. Docker respondeu,
sem outros containers em execução. O harness iniciou somente Financeiro.
Antes dos resets: nenhum cliente ativo e nenhum usuário com dados fora das
fixtures reconhecidas. Volume e64 capturas inventariados, sem remoção de volumes.

## Achados reproduzidos e correções

Correção `f062c24`, migration aditiva criada pelo CLI:
`20261104153622_s4b_m3_audit_coverage_and_realization.sql`.
Redefine somente três funções privadas de leitura; não altera writers, DML,
ACL, domínio ou as42migrations incorporadas, nem as oito M3 anteriores.
Correção adicional `9778469`, migration10
`20261104160938_s4b_m3_required_active_references.sql`, redefine apenas m3_body.
Correção visual `9b9e555` não muda SQL: expõe efeitos na confirmação.
Correção de horizonte `4c9ba81`, migration11
`20261104165456_s4b_m3_evidence_horizon.sql`: limita às datas (B,H] a evidência
que substitui saída dentro do horizonte; mantém AM3-01/03. Total53migrations.

| Achado | Reprodução anterior | Correção e regressão |
| --- | --- | --- |
| AM3-01/P2 — cobertura agregada indevida | Conta A100000, B100000, reserva80000 em A; despesa legítima50000 em A. Meta exigia revisão, mas curva completa oferecia70000 distribuíveis | Conferir reserva remanescente contra conta-fonte no mesmo corte. Mantém mínimo numérico70000 como subtotal, porém complete=false/budget=null e sugestão recusada55000. Nova renda real30000 em A restaura cobertura sem transferência virtual implícita |
| AM3-02/P2 — realização sem custo do projeto | Item realizado referenciava despesa10000 e custo ativo do projeto. Após release_cost, projeto continuava sem revisão e hipótese permanecia suprimida | Realização precisa conservar atribuição computável ativa no mesmo projeto/raiz; liberação gera revisão, lacuna null e projeção incompleta. Reatribuição explícita válida restaura leitura; eventos/diário não mudam |
| AM3-03/P2 — consumo inválido em reserva remanescente | Reserva20000, consumo10000 comprovado; correção S1 neutraliza a despesa. A leitura da reserva já acusava prova inválida, mas a projeção permanecia completa | Enquanto existe reserva remanescente, prova invalidada impede disponibilidade executável. Não restaura reserva automaticamente. Liberação explícita do remanescente resolve essa pressão; prova histórica continua inválida/visível. Reserva zerada não bloqueia todo planejamento para sempre |
| AM3-04/P2 — referências exclusivas sem destino | Comandos públicos gravaram custo ativo com project_id=null e prova ativa com goal_id=null, ocupando raízes sem projeto/meta | Validação UUID obrigatória para destinação de referência ativa;22023 antes da gravação. Liberação inativa de referência histórica continua disponível; upgrade prova liberação e nova atribuição legítima, sem alterar eventos anteriores |
| AM3-05/P2 — confirmação visual incompleta | Duas regressões de componente falharam: prévia omitia destinações/prova nova de consumo e pausa da meta | Prévia mostra referências, valores destinados, variação/valor anterior da reserva, consumo novo, pausa, meio, conversão e datas pertinentes. Referência liberada não recebe rótulo de cenário desligado.149componentes passaram; banco continua autoridade |
| AM3-06/P2 — evidência posterior ao horizonte | Recorte B02/01/2020,H10/01; obrigação10000 em03/01, pagamento efetivo01/02. Recorrência/avulsa ofereciam100000 em vez de90000; alocação2500 de saída4000 oferecia92500 | Substituição por fluxo financeiro só quando a data está dentro do horizonte. Quatro regressões públicas falharam0/4 antes e passaram depois, com horizonte curto e extensão até02/02. Recorte histórico já era não executável, mas sua leitura financeira estava incorreta |

Antes: AM3-01/02 falharam0/2 nos asserts financeiros; AM3-03 falhou0/1 ao
repor temporariamente a definição original no banco local. Depois:5/5 dirigidos,
incluindo as duas ordens da disputa real de custo entre projetos. Contagem de
linhas de diário do teste reforçado foi corrigida de3 para2: abertura zero da
fixture não gera fato; era erro do teste, não falha financeira ou assert removido.

O assert anterior que esperava budget=0 após reserva descoberta foi fortalecido:
mantém mínimo negativo e exige indeterminação explícita, conforme o contrato.
Novo teste de componente ignora cancelamento intencionalmente e entrega resposta
antiga após refresh, verificando que não substitui o estado atual. Outra regressão
confere a explicação de cobertura perdida. Um erro TS2769 no novo teste (opção
exact não pertence ao Testing Library ByRoleOptions) foi corrigido antes do build.
AM3-04: duas regressões falharam0/2 por ausência da recusa esperada; depois7/7
dirigidos passaram. Foi acrescentada após a integral intermediária461/461, que
não é atribuída à migration10 nem aos dois testes novos. O teste de resposta
antiga foi fortalecido para mudar efetivamente filtro de horizonte e aguardar
a resolução da promessa cancelada;147componentes passaram.
AM3-05:15/17 casos do módulo passaram antes, com2falhas nos novos asserts;
depois149/149 na suíte integral de componentes. A expansão da prévia usa
somente o corpo revisado/antes retornado pelo servidor e BigInt para exibir
variação; não decide capacidade, pagamento, efetividade ou quitação no cliente.
AM3-06 foi identificado depois da integral463 e Auth194: essas rodadas são
intermediárias, não provas da migration11. Depois da correção:11/11 dirigidos.
Não altera D/E, alocações, recibos ou fatos financeiros, somente a representação
da saída em (B,H]. A extensão de H continua contando o ledger e o resíduo uma vez.

AM3-07/P3 de testes: repetição de componentes produziu148/149; C03 encontrou
a data no option do seletor avançado de segmento, antes de o seletor nominal
carregar. A execução isolada anterior à correção passou11/11, o que não resolve
a sincronização. `bf20912` usa within no controle nominal; mantém todos os
asserts financeiros, sem sleep, retry, timeout maior ou alteração do formulário.

## Revisão financeira e de segurança

- Curva considera mínimo intermediário/base/pressão vencida e saídas antes de
  renda hipotética; conservador não antecipa receita. Estimado é exploratório,
  aceitação recalcula conservador. Desconhecido não vira zero.
- Cobertura explicitamente destinada libera reserva só no cenário e até o
  valor representado. O caso de reserva de outro compromisso financiando projeto
  permanece coberto pela regressão original de M3-IA02; não foi reaberto por
  mudança de regra. Orçamento, bruto/refund/líquido, previsto e financiamento
  continuam campos separados, sem total heterogêneo na Central.
- Distribuição usa numeric inteiro/bigint, mínimos/tetos, maiores restos e UUID
  estável; conservação confrontada com oráculo independente. Reserva na mesma
  conta não exige transferência. Prova auxiliar não é reserva nem novo progresso.
- Compra à vista/parcelada usa agenda explícita e total único. Realização S2
  usa faturas; liquidação de fatura não é custo computável adicional. Conversão
  mantém identidade exclusiva e replay; simulações não escrevem dinheiro.
- Treze wrappers autorizam por personal_operation_space; helpers privados sem
  EXECUTE público, search_path vazio, DML direto fechado e RLS complementada por
  autorização/ACL sob owner BYPASSRLS. Plano vem do servidor, não do cliente.
- Lock pedido/replay precede estado mutável; C0/C1 após espera, mutexes S2,
  contas FOR UPDATE, S4 e M3. Escritores antigos preservados; gasto posterior
  legítimo pode descobrir reserva. AT-01/AT-06 continuam provas por cenário.
- Guardas imediatas/diferidas conferem imagens e conjunto exato, evento e recibo;
  corrupção privilegiada local testa rollback, não autorização pública.
- Limite1000 inclui inativos/histórico. Última vaga concorrente, recusa de lote
  e rollback depois de linha intermediária permanecem testes obrigatórios.
- UI mantém sequenciamento/cancelamento, remount por identidade/revisão, UUID e
  payload em memória e validação do recibo. Sem storage/URL financeiro, traces,
  vídeo ou captura Auth. Recuperação após reload/logout continua limitada.

## Instalação e regressão

Instalações limpas51/51,52/52 e53/53 passaram em seus checkpoints.
Upgrade36→53 com M1 populada/em andamento passou1/1.
Upgrade50→53 com reservas M3 já descobertas passou1/1: recursos, eventos, recibos,
heads, entradas e linhas preservados byte a byte como JSON ordenado; muda somente
a qualificação da leitura. O teste específico é
`supabase/tests/installation/planning-upgrade.test.mjs`, executado localmente após
reset protegido a50; inclui referências nulas antigas liberadas e reassociadas
explicitamente após o upgrade. Não integra automaticamente o workflow de upgrade
Central. O inventário instalado é confrontado com os arquivos Git, sem duplicações.
O upgrade também preserva obrigações/evidências/eventos/recibos Central e prova
a correção do horizonte histórico. Comparação usa SHA256 do JSON ordenado para
não imprimir corpos financeiros em falhas de assert.

Um diagnóstico de catálogo foi iniciado durante o reset e recebeu42P01 porque
o schema de migrations ainda não existia naquele instante. Não era falha de SQL
da migration; inspeção repetida somente após término da instalação.

Código financeiro da rodada52 `97784694bee949de007f8a2bb3756717de0168ed`:
SQL S0 e **463/463 SQL/API** aprovados, sem falha/skip,935,85s.56casos M3
incluídos (49 anteriores+7 auditoria),407regressões anteriores. Concorrência
não é contagem independente:14esperas do arquivo operacional,1última vaga e
2disputas de custo da auditoria; há ainda1recusa sequencial, além das corridas
M1/Central/S0–S3. Guardo as935,85s como tempo da suíte, não timeout de uma query.

Frontend `9b9e555122438e7a3c5cc8b0ff1e9cb4c519b297` contém somente confirmação
visual adicional ao backend acima. Check/lint/domínio215, tipagem,149componentes,
build autenticado e bundle passaram. Feature62,30KB, ConnectedApp472,43KB,
index347,62KB; nenhuma chave administrativa no bundle. SQL não foi reatribuído
como nova execução após mudança puramente visual: arquivos SQL/testes financeiros
permanecem idênticos aos executados. Auth integral nesse frontend passou194/194,
sem falhas/skips,22,8min, incluindo20M3 nos dois browsers. Ocorreu antes de
AM3-06: fechamento após53migrations será registrado separadamente abaixo.
Demo ainda pendente nesta rodada; não atribuir o resultado histórico17+1 a ela.

SQL lint aprovado após52migrations. Advisors153:78FKs,14índices sem uso e61avisos
de wrappers autenticados. Delta estrutural M3:6FKs técnicas e13wrappers
intencionais, classificação por assinatura exata após ACL/HTTP;1aviso de índice
M3 sem uso no momento. Variação151→153 não significa2defeitos novos: estatísticas
de uso mudam. Não se adicionou isenção ampla nem grant; escala de FKs/histórico
permanece P3. Catálogo efetivo confirmou5tabelas RLS,30helpers sem EXECUTE cliente,
owner postgres com BYPASSRLS e sem superuser, DML cliente/anon fechados.

Medições da integral intermediária463, sem reutilizar medidas intermediárias:
1série118/118ms (90dias/12meses),100séries332/2530ms,500séries90dias3267ms,
500/12meses recusado54000em140ms; COMMIT pequeno415ms, acesso4buffers/0,028ms.
As medidas da intermediária461 (78/83,196/1416,1750ms,54ms de recusa e268ms de
COMMIT) pertencem à rodada anterior. Não são benchmark de escala universal.

## Escala, aceite e gates

P3 permanece: fingerprint financeiro histórico e arrays/manifestos podem crescer
superlinearmente. Teto e recusa54000 não são garantia de desempenho universal.
Fatos futuros S2 não representáveis, cobertura parcial ambígua e orçamento de
simulação excedido falham explicitamente. Não se ampliaram limites nem timeout8s.
Orçamento mensal por categoria/rollover continuam futuros, não descartados.
Sem homologação de aparelhos/leitores físicos, aceites M3 integrais ou87S4-A.

Gates finais abaixo. Publicação depende da regressão satisfatória;
solicitação Codex não equivale a aprovação.

## Fechamento local sobre53 migrations

Código financeiro validado: 4c9ba81; frontend 9b9e555; sincronização de
teste legado bf20912758d203c6ae9db98055adbd4b9fc9d276. A última alteração
não modifica produto nem SQL. Rodada integral final: **467/467 SQL/API**,
770,79s, sem falhas, cancelamentos ou skips;60casos M3 incluídos
(49anteriores+11auditoria) e407regressões anteriores. C04/C13/T2/concorrência
estão contidos nessa contagem. SQL S0 e lint SQL passaram após instalação53.
Advisors finais:152achados,78FKs sem índice,13índices sem uso e61notices
de funções autenticadas SECURITY DEFINER; nenhum bloqueante conforme
classificação por assinatura exata e revisão de ACL/HTTP. O total varia com
estatísticas de utilização; não equivale a152falhas de segurança.

Medições finais da M3:1série88/91ms (90dias/12meses);100séries200/1463ms;
500séries90dias1765ms;500/12meses recusado54000em55ms. COMMIT de meta
pequena278ms; acesso paginado4buffers/0,017ms. Sem ampliação de timeout.
Check/domínio215,149componentes,tipagem/build/bundle passaram nos checkpoints
de código acima. Auth integral sobre53migrations iniciou depois da integral467;
seu resultado e a demo serão registrados após o término, sem reciclar194
intermediários nem o resultado demo histórico.

### Ocorrência na primeira Auth final

A primeira Auth sobre53migrations encontrou falha Chromium no teste legado
S3 CSV→OFX→OFX sobreposto: getByLabel Decisão da linha1 não apareceu em5s.
O contexto sanitizado conservava o recibo e dois lotes confirmados, sem nova
interpretação. Em Imports.confirm, receipt/clear precedem afterWrite/history;
parse retorna quando pending.current ainda está ativo. O helper confirm do
teste aguardava somente o título do recibo. Hipótese localizada de sincronização
AM3-08/P3: aguardar a inclusão desse recibo no histórico antes de interpretar
outro arquivo. Sem mudança financeira ou timeout; será validada separadamente
e a falha desta rodada não será omitida.

A rodada Auth anterior terminou192/194,18,7min: além de AM3-08, o WebKit
reapresentou Conferir registros desabilitado no primeiro category_create da
jornada S1. Esse diálogo não tem callback after nesse uso; o artefato não
instrumentado não permite distinguir busy de dismiss. Não se atribuiu a falha
a PostgreSQL, React ou M3. Os10casos M3 em cada navegador passaram nessa rodada.
A correção377226b é somente de teste: o cenário S3 aguarda o lote do recibo
no histórico. Duas repetições dos dois cenários em cada navegador passaram8/8
em1,0min; não prova correção causal do sintoma WebKit. Sem mudança em
OperationDialog, writers, timeout, retries ou asserts financeiros.
Check/lint/domínio215 e tipagem passaram novamente em377226b. Uma segunda
Auth integral foi iniciada nesse HEAD; resultado ainda pendente naquele ponto.

## Encerramento efetivo e bloqueio da publicação

Código consolidado `377226bccf197cdfc0daa963264c739f121fbcf0`. Comparação
`bf20912..377226b` contém somente o teste de importação: o SQL da integral467,
o domínio e o frontend de produção são idênticos. O commit documental posterior
não é apresentado como nova execução das suítes. As contagens anteriores a
AM3-06, inclusive194Auth verdes, continuam intermediárias.

Na segunda Auth final, o Chromium passou97/97. No WebKit, a jornada S2 de
cartão390px excedeu90s no mesmo botão Conferir registros desabilitado após o
recibo. A execução foi interrompida para diagnóstico após111aprovações e1falha;
82casos ficaram sem conclusão. Não é um integral aprovado ou82skips, e a falha
não foi escondida por retry automático. A jornada1440px e a seguinte passaram
antes da interrupção. Nenhuma evidência demonstrou regressão financeira M3.

Diagnóstico limitado, temporário e não versionado: estados busy/dismiss/receipt,
presença de after, tempos relativos, nome da RPC e conclusão/cancelamento.
Sem headers, parâmetros, corpos, IDs financeiros, tokens, credenciais, HAR,
trace ou vídeo. Seis casos WebKit passaram6/6 em1,3min, cobrindo cartão390/1440
e categorias, duas vezes. Nas transições observadas, read terminou, busy=false
e dismiss disparou aproximadamente500ms depois; get_personal_cards e
get_personal_account_snapshot concluíram em dezenas de milissegundos nos
exemplos registrados. Isso não demonstra os estados da execução que falhou.
Não foram reproduzidos bloqueio SQL, promessa presa, defeito de React ou falha
do timer sob instrumentação. A causa permanece **inconclusiva**, sem correção
de produto ou atribuição causal a browser/PostgreSQL/frontend.

Não houve terceira tentativa integral para buscar um verde por repetição.
OperationDialog, cards.spec e s1.spec foram restaurados byte a byte a partir
das cópias anteriores à instrumentação; git diff confirmou ausência de mudanças.
Build autenticado/tipagem/bundle passaram novamente sem instrumentação; feature
62,30KB, ConnectedApp472,43KB, index347,62KB. Build de demo passou depois.
Demo:17aprovados e1skip histórico,51,3s; nenhum skip novo. As54capturas
regravadas foram restauradas; os64hashes históricos conferem.

### Evidências locais finais

| Verificação | Resultado efetivamente observado |
| --- | --- |
| Instalação limpa |53/53, PostgreSQL17.11 |
| Upgrade36→53 /50→53 populados |1/1 cada; histórico/ledger preservados |
| SQL S0 / lint SQL | Aprovados |
| SQL/API integral |467/467,770,79s,0falhas/skips;60M3 incluídos |
| Check/lint/domínio |215/215 em377226b |
| Componentes |149/149 embf20912; nenhum componente mudou depois |
| Tipagens/build autenticado/bundle | Aprovados novamente após remover instrumentação |
| Demo Chromium/WebKit |17aprovados,1skip histórico |
| Auth integral final | **BLOQUEADO**: primeira192/194; segunda interrompida após1falha |
| Jornadas M3 em Auth |20/20 na primeira final; não equivalem ao integral194 |
| Repetições dirigidas |8/8 sem instrumentação;6/6 WebKit instrumentadas |
| Advisors |152avisos classificados; nenhum bloqueante |

### Gates A–I

| Gate | Parecer | Evidência/limite |
| --- | --- | --- |
| A — Git/migrations | APROVADO |42incorporadas e8M3 originais intactas; três correções aditivas; UTF-8/LF e artefatos conferidos |
| B — Cálculos/cobertura/dupla contagem | APROVADO COM RESSALVAS | Seis P2 reproduzidos e corrigidos; completude e escala limitadas aos cenários |
| C — Concorrência/COMMIT/idempotência | APROVADO COM RESSALVAS | Esperas reais/duas ordens, manifestos e rollback na integral467; AT não universal |
| D — Contratos/RLS/ACL | APROVADO |13wrappers, A/B/anônimo, cinco tabelas RLS,30helpers privados, sem DML financeiro |
| E — UX/acessibilidade | APROVADO COM RESSALVAS |20jornadas M3 e testes componentes; bloqueio WebKit legado permanece; sem HH física |
| F — Regressões locais | BLOQUEADO | Auth integral final sem conclusão verde; não inferir aprovação das repetições |
| G — CI remoto | PENDENTE | Não publicado por condição de regressão não satisfeita |
| H — Revisão Codex | PENDENTE | Não solicitada sem Draft publicado; nenhum parecer remoto presumido |
| I — Decisão humana de merge | BLOQUEADO | Publicação/merge não recomendáveis enquanto F estiver bloqueado |

Nenhum push, PR, merge, auto-merge, deploy ou banco remoto nesta rodada.
Título do Draft preparado: `feat(finance): planejamento, projeções, metas e
projetos M3`. A descrição deverá preservar os seis achados/correções,53migrations,
resultados acima, limites AT/escala e a ocorrência WebKit ainda inconclusiva.
CI cobrirá core, database, web e first-use; upgrade M3 específico50→53 é local
e não está automaticamente no workflow. Não alterar YAML para contornar falha.

Próximo checkpoint técnico: reproduzir o botão legado no contexto integral
WebKit com métricas sanitizadas suficientes no instante da falha, distinguir
busy/dismiss/sinal e somente então corrigir a causa demonstrada. Não mudar
timeout, proteção de confirmação, escrituração ou contratos para obter verde.
Após correção comprovada, concluir Auth integral no código sem instrumentação;
só então usar a autorização de publicar esta mesma macroentrega num único Draft,
verificar CI e solicitar revisão Codex. Sem nova funcionalidade ou M4.

20aceites M3 integrais e87históricos S4-A continuam NE. Aparelhos físicos,
leitores de tela e homologação humana não executados. Orçamento mensal geral
e rollover permanecem no roadmap. Riscos P3 de fingerprint, histórico e arrays
continuam abertos; recuperação de pedidos permanece apenas em memória.

Encerramento operacional: db:stop aprovado pelo harness; docker ps sem
containers ativos e volume supabase_db_financeiro-s0-test preservado.
Conferência final:50migrations pré-auditoria intactas (42incorporadas+8M3),
50arquivos textuais do diff sem padrões reconhecíveis de segredo; SQL UTF-8/LF.
Nenhum arquivo temporário rastreado. Capturas64/64 preservadas por SHA256.
Limpeza final removeu somente18helpers/cópias temporários desta auditoria;
nenhum diagnóstico foi versionado. Nenhum container permaneceu ativo.

## Retomada dirigida Auth/WebKit —04/11/2026

Base recebida `786a40f42e5c56883241e4e91396347a8ce1c44e`, main remota
conferida por fetch: `ac82ffc7424518571d348832ed0d54248520924e`. Árvore inicial
limpa. Esta rodada não reiniciou a auditoria financeira nem alterou produto,
contratos, writers, migrations ou timeouts. As seis correções AM3-01–06
permanecem byte a byte iguais;467SQL/API,215domínio e149componentes anteriores
são evidências históricas, não reexecuções desta retomada.

### Condição real de prontidão e localização

`Imports.tsx` não contém o botão Conferir registros; sua confirmação tem outro
fluxo. O ajuste377226b de aguardar o histórico continua preservado.
O botão é renderizado por `ledger/OperationDialog.tsx`:
`disabled={busy || !dismiss}`. Recibo validado não significa saída imediatamente
liberada: `read/after` precisa terminar e o timer de proteção de500ms precisa
liberar dismiss. A trava do diálogo também considera uncertain; pending.current
impede envio concorrente e o AbortSignal protege componentes descartados.
Não foi encontrada autorização contratual para retirar essas proteções.

### Execuções novas, separadas por finalidade

Node24.22.1; harness local confirmou PostgreSQL17.11/53migrations, projeto e
container esperados em127.0.0.1:15422. Sem reset ou reinstalação. Nenhum outro
cliente ativo foi observado na conferência de banco.

| Execução | Resultado | Limite |
| --- | --- | --- |
| Falhos históricos, WebKit sem instrumentação |4/4,45,5s | Cartão390/1440, CSV→OFX e categoria; não prova causalidade |
| Recorte ordenado contas/cartões/importação/categoria, duas repetições WebKit |30/30,3,3min | Observação passiva, sem alteração de produto |
| Contexto WebKit com parada na primeira falha |13aprovados,1falho,83não executados,2,8min | Reproduziu o botão bloqueado, não é um integral aprovado |
| Contas/cartões após corrigir o registro do coletor |14/14,1,5min | Recorte dirigido; não reproduziu a falha |
| Cartão/categoria Chromium e WebKit, duas repetições |16/16,3,0min | Último lote dirigido; nenhum retry automático |
| OperationDialog e operações incertas/replay, componentes |13/13,2,68s | Não comprova ausência do problema em browser |
| Build autenticado/tipagem/bundle | Aprovados | Mesmo código de produção de786a40f |

As execuções se sobrepõem; não somar rótulos como cobertura financeira nova.
Não houve nova Auth integral194 nesta retomada, nem reexecução pesada SQL/API,
demo, concorrência ou advisors: nenhum código financeiro foi alterado.

### Reprodução observada e coleta

O contexto WebKit falhou em `cards.spec.ts`, cenário corrigir compra paga gera
crédito/cancelar pagamento/corrigir estorno. Primeira correção da compra,
chamada reviewAndConfirm: título Registro confirmado visível, botão Conferir
registros encontrado com disabled, timeout90s em locator.click. O reporter
mostrou duas esperas por enabled/stable e novas tentativas internas da ação;
nenhum timeout foi ampliado. Não é evidência de falha de COMMIT.

A primeira versão do observador compartilhado não registrou hooks nos arquivos
seguintes devido ao cache de módulo do Playwright; não capturou busy/dismiss
nesse erro. Foi corrigida para instalação explícita por arquivo. Isso é falha
do coletor temporário, não diagnóstico do produto. Os lotes seguintes passaram,
logo **os estados no instante da falha real continuam não demonstrados**.

O coletor lê somente booleanos do diálogo e do AbortSignal, estado disabled,
visibilidade, estágio do efeito e nomes/durações/status de RPC. Leitura de
internos React é diagnóstico temporário e dependente desta versão; não é API
do produto. Nenhum timer, estado ou resposta da aplicação foi modificado.
Trace/HAR bruto Auth permaneceu desativado; captura é restrita ao botão, apenas
após falha. Não há headers, corpos, sessões, tokens ou dados financeiros no
registro. A captura real não foi obtida; nenhuma imagem de calibração foi
apresentada como evidência do defeito.

O registro corrigido foi validado por uma autoverificação sintética que falhou
intencionalmente, sem Auth ou banco, e gerou JSON/PNG sanitizados. Esse teste
temporário e seus artefatos foram removidos; ele não integra as contagens de
produto acima e não comprova a causa da falha real.

### Resultado e próximo passo mínimo

Classificação: **causa inconclusiva**, produto versus teste versus infraestrutura
ainda não discriminados. A ocorrência não foi descartada como inofensiva.
Não se introduziu correção especulativa de React, sincronização adicional,
liberação precoce de saída, grant, timeout maior ou nova RPC/migration.

Limite dirigido atingido: não repetir integrais ou perseguir um verde. A próxima
prova necessária é capturar busy/dismiss/pending/aborted e término das leituras
na mesma ocorrência bloqueada. O coletor passivo corrigido fica somente local,
ignorado, em `.supabase/auth-checkpoint-diagnostics.ts`; instalador/runner
também ignorados. Não integra o futuro PR. Com a stack protegida iniciada,
instalar por `node .supabase/auth-checkpoint-hooks.mjs`, executar um contexto
WebKit com `--max-failures=1` e restaurar os testes por
`node .supabase/auth-checkpoint-hooks.mjs restore`. A coleta ocorre após falha,
sem mudar o comportamento da aplicação. Revisar a captura antes de qualquer
nova correção; depois, testes dirigidos e Auth integral limpa sem o coletor.

Gate de causa/correção: **BLOQUEADO**. Gate Auth integral: **BLOQUEADO**.
CI/Codex: **PENDENTES, não solicitados**. Draft/merge: **NÃO RECOMENDÁVEIS**.
Demais gates financeiros da seção anterior permanecem com seus limites e SHAs,
sem promoção das seis correções ou aceites a homologação integral.

Encerramento: arquivos de teste restaurados e diff de src/e2e/SQL/domínio contra
786a40f vazio. Quinze capturas regravadas foram restauradas;64hashes históricos
preservados. Stack parada pelo harness, volume preservado. Nenhum push, PR,
merge, deploy, banco hospedado ou M4. O commit desta rodada é documental.

## Coleta instrumentada dirigida —04–05/11/2026, após66783ad

Código recebido `66783ad1a335eadbd14ce9655106ae039ab46941`; base conhecida
ac82ffc. OperationDialog, CorrectMovement e MovementDetail foram confrontados
com origin/main: conteúdo normalizado em LF idêntico. Mantêm
`disabled={busy || !dismiss}`, proteção500ms e leitura posterior. O fluxo S2
observado usa Cards.after/get_personal_cards/refreshAccounts; não atribuir suas
leituras a reloadAfter S1, instrumentado mas não exercitado aqui.

### Coletor validado antes da reprodução

Fixture Playwright automática associada à página real substituiu registro de
hooks por efeito colateral de módulo. A coleta começa antes do teste. Sonda
temporária registra em memória render/mount/unmount, confirm, recibo presente,
read, afterWrite, refreshAccounts, agendamento/disparo/limpeza da proteção e
sinal abortado. Sem novos hooks React ou escritas financeiras; identidade
diagnóstica é contador por instância, nunca ID financeiro.

Os atributos do próprio botão refletem busy/dismiss da renderização commitada.
A versão final compara a instância DOM com o ref React e lê somente booleanos
atuais pending/aborted, sem inspecionar payloads dos hooks. Esse mapeamento
privado depende desta versão/layout; foi validado em fixture controlada, não
numa falha real nesta rodada. A captura não depende somente de afterEach.

Observador Node paralelo após3s pode salvar o estado enquanto o click original
espera, antes do timeout/teardown. Sem sleep ou timeout maior no fluxo real.
JSON é escrito antes de screenshot/trace; captura e outcome são separados para
não classificar leitura lenta como falha definitiva. Namespace por execução/
worker e reset por espera evitam misturar instâncias ou sobrescrever evidências.
RPCs são registradas só por nome/status/duração; console por nível/classe e rota
por área lógica. Sem corpo, header, token, sessão ou identificador financeiro.

Trace restrito inicia apenas na captura, depois da observação, com DOM/rede/
screenshots/sources desativados; PNG separado contém só o botão. Inicialmente o
trace iniciava antes do click; a repetição removeu essa chamada do caminho normal
para reduzir interferência. Nenhum trace bruto de login/Auth foi habilitado.

### Execuções novas e limites

| Execução | Resultado | Natureza |
| --- | --- | --- |
| Calibração inicial de quatro combinações busy/dismiss |4/4,7,9s | Fixture controlada, não prova de produto |
| Cenário WebKit corrigir compra paga/estorno |1/1,16,9s | Teste real dirigido, sem falha |
| Contexto contas11 + cartões3, parada na primeira falha |14/14,1,8min | Recorte real, nenhuma falha |
| Única repetição prevista desse contexto |14/14,1,9min | Sem início de trace no caminho normal |
| Calibração após ajuste do trace |4/4,6,0s | Quatro estados controlados |
| Captura paralela antes da conclusão da ação/teardown |1/1,8,0s | Fixture bloqueada até gravar, depois liberada |
| Validação final de vínculo de instância/refs |4/4,6,1s | Fixture controlada, sem Auth/banco |
| OperationDialog e operações incertas/replay |13/13,21,27s | Componentes durante instrumentação |
| Tipagem/build autenticado/bundle após restauração | Aprovados | Produto original, sem instrumentação |

Calibrações se sobrepõem e não são somadas à cobertura financeira. O clique de
calibração tem limite100ms exclusivamente na fixture; nenhum timeout real mudou.
Nenhuma falha real reapareceu nesta janela delimitada. Não se executou Auth194
ou nova integral SQL/API para tentar obter verde.467SQL/API,215domínio e149
componentes anteriores mantêm seus SHAs históricos; seis P2 e53migrations intactos.

Três controles reais preservaram read72–76ms e proteção505–513ms. Último render:
busy=false/dismiss=true/receipt=true/pending=false/aborted=false; unmount ocorreu
depois da liberação. Isso demonstra a sequência dos controles, não a causa dos
timeouts históricos. Não se demonstrou dependência de ordem/carga/navegação nem
se excluiu interferência de timing da instrumentação.

### Artefatos para análise, sem publicação automática

Diretório local ignorado: `test-results/webkit-diagnostic/README.md`.
Contém controles reais, calibrações separadas, código do coletor/patch temporário,
manifesto SHA256 com78itens inventariados. Treze traces de calibração inspecionados: arquivos
de rede vazios e nenhum padrão reconhecível de credencial. Screenshots/traces
controlados NÃO são capturas da falha real. Não há estado real bloqueado para
classificar como A/B/C/D/E; os estados históricos permanecem desconhecidos.

Limite de reprodução atingido: **causa ainda inconclusiva**, sem correção de
produto ou de teste. Próxima prova necessária: ocorrência real capturada antes
do teardown. Pacote é referência para análise externa, não autorização para novos
loops, mudanças especulativas ou upload automático de artefatos.

Gate causa/correção e Auth: **BLOQUEADOS**. Draft/merge: **NÃO RECOMENDÁVEIS**.
CI/Codex: **PENDENTES, não iniciados**. Nenhum PR/push, deploy, banco remoto ou M4.
Fontes instrumentadas restauradas byte a byte; entradas temporárias removidas.
Build original recompilado; diff de apps/domínio/SQL/scripts/dependências contra
66783ad vazio.64capturas preservadas por hash, stack parada e volume preservado.
## Encerramento controlado e autorização de Draft —05/11/2026

Este checkpoint posterior preserva os resultados e bloqueios históricos abaixo.
O proprietário autorizou expressamente publicar um único Draft se uma única
Auth integral passar, mesmo sem causa conclusiva para a instabilidade WebKit.
Essa exceção substitui somente o bloqueio de publicação anterior; não autoriza
merge e não declara o defeito corrigido.

Execução única: **194/194 Auth aprovados,18,2min**,97 Chromium e97 WebKit,
Node24.22.1,um worker,timeout90s,sem retries ou novos skips. Código funcional
`820dbe61a95aa872c17f6114f45b845af3ab710d`, com sonda temporária sanitizada
disponível antes das operações. Não foi uma execução sem instrumentação: a
sonda observou estados sem alterar regras financeiras, esperas ou transições.
Seu possível efeito de timing continua sendo um limite da evidência.

Coletor:20contextos reais observados,20aprovados,nenhuma observação bloqueada
após3s e nenhum trace iniciado. Não existe captura de uma falha real nesta
execução; busy/dismiss/pending na falha histórica continuam desconhecidos.
**Causa inconclusiva, nenhuma correção causal, instabilidade sob acompanhamento.**
Não houve outra integral nem novos recortes para acumular resultados verdes.

Artefatos sanitizados e origem/hash do patch ficam somente no diretório local
ignorado `test-results/m3-auth-final-20261105`: execution-origin.json,
collector-summary.json,trace-safety.json,collector-source e manifest-sha256.json.
Sem payloads, credenciais, corpos HTTP ou gravação de Auth. Instrumentação
removida; seis fontes restauradas e helper removido. Diff de apps/SQL/domínio/
scripts/dependências contra820dbe6 vazio.64capturas preservadas por hash;
51regravadas pelo E2E foram restauradas.

SQL/API467/467,domínio215/215,componentes149/149,lint/advisors e upgrades
36→53/50→53 permanecem evidências anteriores, com seus SHAs originais. O diff
de supabase/packages/domain/apps/web/src/scripts entrebf20912 e820dbe6 é vazio;
não se reexecutou a auditoria financeira nem se reatribuiu essas provas ao SHA
documental.53migrations,42incorporadas intactas,seis P2 preservados. Nenhuma
mudança de produto,teste financeiro,writer ou timeout foi feita nesta rodada.

Após restauração: tipagem,build autenticado e segurança do bundle aprovados.
Stack Financeiro encerrada pelo harness com volume preservado ao concluir os
testes. Artefatos locais não integram o PR.

Gates locais: Auth **APROVADO**; causa histórica **INCONCLUSIVA**; publicação
Draft **APROVADA COM RESSALVAS** pela exceção explícita. CI e revisão Codex
dependem do SHA publicado e serão registrados no PR, separados dos resultados
locais. Merge permanece sujeito a CI,revisão e deliberação humana posterior.
AT-01/AT-06 limitados aos cenários exercitados,P3 de escala,recuperação somente
em memória,homologação física/humana e20aceites M3/87históricos NE preservados.
## Revisão remota PR21 —05/11/2026, posterior ao encerramento controlado

Draft publicado: https://github.com/viniciusfs-seno/financeiro/pull/21,
primeiro SHA6aedcbc90c9f05a86c63fcbdc706f24c881b23e5,baseac82ffc.
A revisão Codex efetiva desse SHA identificou dois novos P2, não falhas WebKit:

- **AM3-07/P2:** compra/item com agenda em03/01 e realização bancária em01/02
  desaparecia da projeção histórica02/01–10/01, embora o fato realizado estivesse
  fora do horizonte. O ramo de realização não verificava effective_on contra H.
- **AM3-08/P2:** item80000 com destinação80000 reduzido para40000 mantinha o
  detalhe do projeto completo, enquanto a curva acusava destinação excedida.
  A leitura aceitava somente o prefixo do item, sem capacidade agregada atual.

Reprodução real anterior: **0/4**,7,39s,quatro asserts financeiros falhos nas
funções de53migrations (compra/item históricos e uma/duas reservas). Não houve
falha de instalação ou ajuste de expectativa para obter verde.

Migration corretiva aditiva12M3:
`20261105035846_s4b_m3_remote_review_read_models.sql`,total54. Redefine somente
m3_planned_flows/m3_resource_view e mantém revogação de EXECUTE cliente.
Realização posterior a H torna a avaliação explicitamente incompleta,com motivo
REALIZATION_REQUIRES_REVIEW e orçamento null; ao incluir o fato em H a leitura
volta a reconciliar90000. Não inventa agenda realizada nem reserva executável.
O detalhe de projeto reutiliza a agenda planejada autoritativa até o limite
civil de12meses,confere identidade exata/pertinência e soma as destinações de
todas as reservas para verificar capacidade atual. Destinação não demonstrável
exige revisão,sem liberação automática ou mudança no dinheiro reservado.

Upgrade local protegido53→54 aplicado sobre fixtures populadas,PostgreSQL17.11,
sem reset ou operação concorrente. Quatro regressões originais:4/4 depois,7,94s.
Quinto caso adicional cobre remoção de ordinal sem aceitar o prefixo como prova;
os controles incluem capacidade agregada válida,restauração do valor e fato
exatamente no último dia do horizonte. Arquivo planning-remote-review.test.mjs.
Validações ampliadas e CI do SHA corretivo serão registrados a seguir/no PR;
não atribuir467SQL/API ou194Auth anteriores à migration12. Nenhum frontend,
writer,contrato financeiro,migration existente,manifesto ou ACL foi alterado.
O risco P3 de custo de leituras agregadas permanece; não se promete escala universal.

### Validação local da correção remota12 —05/11/2026

Regressão M3 completa dirigida: **65/65**,142,45s,sem falhas/skips (60anteriores
e5novos),incluindo HTTP/A-B-anônimo,concorrência real,replay,COMMIT/rollback,
capacidade e escala. Check/lint JavaScript/tipagem de domínio aprovados,
domínio215/215 em3,27s. SQL lint aprovado;advisors152 sem bloqueantes,mesmo
inventário anterior.500séries/90dias:2068ms;12meses:recusa54000/55ms;COMMIT de
meta266ms. São ensaios limitados,não benchmark universal de projetos/destinações.
Não se repetiu Auth local por precaução:frontend e teste Auth não mudaram;a
integral remota no SHA corretivo validará a aplicação sem a sonda temporária.
Instalação limpa e SQL/API integral do SHA novo serão provas do CI,sem atribuir
a elas o467/467 anterior. Até conclusão,CI e nova revisão permanecem pendentes.
## Estabilização pontual do CI do PR21 —05/11/2026

Base5722c90,árvore limpa. Run136/pull_request41965536262 passou nos quatro jobs:
215domínio,472SQL/API,149componentes e194Auth em19,8min. Run135/push41965529447
passou core/database/web;first-use esgotou o orçamento global25min após187Auth
aprovados,sem falha de teste registrada e7sem conclusão. Não foi classificado
como nova reprodução causal do botão. Codex concluiu5722c90 sem novos achados.

Autorização específica posterior restringe o ajuste ao workflow:push somente
main,pull_request preservado,gatilho workflow_dispatch e orçamento de first-use
35min,incluindo setup. A execução verde levou23min53s de job; o cancelado chegou
a25min24s com7testes restantes. A margem adicional não altera timeout individual
90s,worker único,retries,asserts,comandos,permissões ou política de artefatos.
Gatilho manual ficará disponível pela interface quando a definição integrar
a branch padrão; não se executou dispatch nem rerun nesta rodada.

Um único workflow ativo e nenhuma dependência workflow_run/script de push em
branch de desenvolvimento encontrada. Consulta de proteção main retornou403
por recurso indisponível no plano; não se inferiu configuração nem se alterou
cobrança/regras.54migrations e todos os fontes de produto/writers preservados.
Os dois P2 anteriores são atendidos pela migration12/c5fe03b e5regressões já
incluídas no472/472; respostas e resolução das discussões registradas no PR.
O novo SHA exige CI e revisão próprios; resultados finais ficam no PR21,sem
atribuir as provas de5722c90 antecipadamente ao commit de workflow.

Instabilidade WebKit histórica permanece sem causa conclusiva/sem correção
causal;20aceites M3/87históricos,limites AT-01/AT-06,escala e homologação humana
mantêm suas ressalvas. Sem mudança financeira,reset/banco local ou hospedado,
deploy,merge,auto-merge ou M4.
### Falha de fixture durante a revalidação do CI —05/11/2026

O SHA063720c gerou somente um run,pull_request42132982988. Codex concluiu sem
novos achados,mas database teve471/472:central-scale falhou com55000/
CENTRAL_REVIEW_CONFLICT. Logs demonstram início23:59:08UTC,100criações às
23:59:21 e recusa às00:00:00.054UTC. A fixtureUTC atravessou o dia financeiro
entre prévia e confirmação;central_execute compara o contexto novamente e
recusou corretamente a prévia antiga. Nenhuma migration ou writer é defeituoso
por recusar esse snapshot. A falha permanece no histórico,não foi rerodada.

Ajuste restrito ao harness de teste:fixture aceita timezone opcional,UTC por
padrão;somente a prova de escala escolhe UTC ouEtc/GMT+12 pela hora real do banco,
mantendo o contexto sintético a pelo menos6h da meia-noite. Não congela relógio,
não modifica função financeira,não altera os500comandos/as5páginas/recusa501.
Sem retries ou capturas de erro para insistir até passar. Nova prova das24horas
e caso PostgreSQL de prévia com dia obsoleto preservam a recusa55000 e ausência
de escrita antes de nova confirmação explícita. Testes de fronteira continuam
separados da medição de escala;nenhuma garantia do produto foi removida.

Docker Desktop estava fechado;inicialização oficial normal e db:start protegido
recuperaram o ambiente,sem reset/restart/remoção de volume.54migrations presentes,
nenhum outro SQL ativo;64capturas intactas. O novo SHA exige CI/revisão próprios;
os resultados finais serão registrados no PR,sem atribuir o run falho ao ajuste.
Validação local da fixture:8/8 escala/concorrência em72,32s,sem falhas/skips;
500obrigações,5páginas,500IDs únicos e recusa501 preservados. A prova de contexto
obsoleto também passou isoladamente após o ajuste sintático exigido pelo lint.
Lint final aprovado. Nenhum retry/sleep ou alteração de timeout foi introduzido.

### Diagnóstico dirigido de abertura C05 no WebKit —05/11/2026

Base revisada `09852aeeeef0036d289a7c3af6ae2b492154e0c8`, main `ac82ffc`.
PR21 confirmado aberto/Draft no mesmo SHA. Run42135479682 teve core215,
database474 eweb149 aprovados;first-use193/194,com timeout individual90s
aguardando `Nova data ajustada` após `Reagendar`. Não atingiu o limite35min.
Não havia estado DOM/React preservado dessa falha; sua causa continua inconclusiva.

Foram lidos integralmente o teste,Recurrences/forms/OperationHost,
SessionDecisionHost,seus testes e esta auditoria. C05 só renderiza o campo em
OccurrenceForm;as leituras de opções não condicionam sua montagem. A jornada
investigada cria C01 pela fixture HTTP do Node,entra no calendário e abre C05
como primeira operação da interface. Portanto não há evidência de um pedido
anterior preservado nesse teste. O ramo `if(draft)` do host é necessário para
não substituir um UUID/payload incerto;não foi alterado por hipótese.

A jornada foi separada em cinco test.step,sem remover dados ou asserts:
preparação,seleção nominal29/02/2028,abertura C05,revisão C14 e calendário final.
Após o clique confere a mesma ocorrência,o diálogo/título Reagendar e o campo
visível dentro desse diálogo. Esses asserts são observabilidade/sincronização
explícita,não uma correção causal demonstrada do timeout anterior.

Coletor restrito a essa página/teste começa antes da operação e captura em
afterEach antes do teardown. Registra somente estados booleanos,instância local,
comando C05,enum do título,DOM allowlisted,nomes/status/durações de RPCs e
classes seguras de erros. Não serializa props,DOM bruto,URLs,IDs,payloads,
mensagens de console,headers,tokens ou corpos. Trace/video/screenshot Auth
continuam desabilitados;artefatos Auth continuam excluídos dos uploads do CI.
Somente o JSON sanitizado é impresso quando o teste falha.

A leitura de hooks React é auxiliar,best-effort,validada pelo layout conhecido
e pela árvore atual;marca supported=false se incompatível. Não é assert do
produto e depende de internals do React/build. MutationObserver e listeners
são passivos,sem sleeps,escritas de estado ou novas consultas;possível efeito
de timing da observação não foi excluído. Esta sonda deve ser removida após
capturar/encerrar o diagnóstico,não adotada como API do aplicativo.

Provas desta rodada,no código de produto inalterado de09852ae:

- Jornada C05 com etapas legíveis,antes do coletor:WebKit1/1.
- Dois controles C05 com coletor:WebKit1/1 cada.
- Uma execução de todo o arquivo de recorrências:WebKit16/16,2,2min.
- Controle C05 Chromium:1/1,sem falha capturada.
- Host/formulários:22/22,última execução8,91s,incluindo dois testes novos.
- Tipagem web,lint,build autenticado e segurança do bundle aprovados.

Nos controles observados,o mesmo host passou de draft=false/visible=false
antes do clique para draft=true/visible=true/formCommands=[C05];a ocorrência
nominal permaneceu29/02 e o campo estava presente,visível,habilitado e associado
ao label. Não se alcançou o ramo de draft anterior na jornada real observada.
O novo teste de componente comprova abertura com opções ainda pendentes;outro
comprova que um pedido C01 incerto é preservado se houver tentativa de C05 e
que o replay reutiliza exatamente o UUID/payload original,sem executar C05.

Uma fixture temporária provocou falha controlada de assert em label inexistente
depois da abertura C05 normal. O afterEach preservou o diagnóstico antes do
teardown,com host/DOM corretos. Essa falha é calibração,foi arquivada separada
e não é reprodução do defeito do produto. A fixture foi removida. Houve quatro
pageerrors não classificados em uma calibração e em um controle anterior;
outros controles não tiveram pageerror. Mensagens não foram registradas;nenhum
vínculo causal com o timeout foi demonstrado. RPCs de fundo ainda pendentes ao
encerrar um teste aprovado não foram classificadas como deadlock ou falha C05.

Artefatos locais ignorados em `test-results/c05-diagnostic-20261105`:
webkit-target-pass-1/2,webkit-context-16,chromium-target-1 e
calibration-failure-before-teardown.json. Não integram commits. Nenhuma nova
Auth194 integral ou repetição SQL foi executada para acumular verdes;os474SQL
e215domínio remotos acima permanecem provas do SHA09852ae,não novas execuções.
54migrations,writers,produto,contratos,timeout90s,worker e política de retries
permanecem intactos. As64capturas rastreadas não foram alteradas.

**Conclusão:nenhuma correção de produto foi aplicada.** Falha histórica C05
não reproduzida localmente;hipótese de draft anterior não demonstrada. Teste
mais legível e coleta validada permitem distinguir clique/diálogo/formulário
e pedido anterior na próxima ocorrência real. Não iniciar ciclos locais
indefinidos nem promover esses verdes a comprovação causal. PR permanece Draft;
merge continua bloqueado pela falha Auth remota sem diagnóstico conclusivo.
Ressalvas WebKit anterior,AT-01/AT-06,escala e critérios não homologados mantidas.

### CI web com imagem oficial Playwright —06/11/2026

Base `ee1d93de2f1b55c82555ddd6e828d653ae224494`. Run42151940356 teve
core215/database474/first-use194 aprovados;C05 passou nos dois navegadores.
Codex concluiu ee1d93d sem novos achados relevantes. Isso não determina a
causa histórica do C05 nem a do botão Conferir registros. O job web aprovou
tipagem/build/151componentes,mas foi cancelado no limite20min durante downloads
apt pelo mirror Ubuntu,antes do E2E demo. Annotation confirma esse limite;
não houve evidência de falha funcional do demo e nenhum rerun foi executado.

Correção restrita a `.github/workflows/ci.yml`,somente job web:

- Contêiner oficial `mcr.microsoft.com/playwright:v1.64.1-noble`,mesma versão
  de @playwright/test no lockfile. Digest OCI multi-arquitetura consultado
  diretamente no registro MCR e confirmado por docker pull:
  `sha256:2f05f8a734509a7b3f26a912639488ee08f58a7b292d14d62271bcff9038768f`.
  A referência combina versão exata e digest,não usa latest nem digest inventado.
- Usuário não-root1001,init e1GiB de memória compartilhada isolada;sem modo
  privilegiado,capabilities adicionais,host IPC ou alteração de sandbox.
  Essa configuração não é uma afirmação de sandbox Chromium habilitado.
- setup-node existente continua fixado por SHA e aplica `.nvmrc`24.22.1.
  A imagem verificada traz Node26.13.0;portanto o Node embutido não é tomado
  como canônico. O passo novo exige o Node24.22.1 efetivamente selecionado.
- Removida apenas a instalação redundante `playwright install --with-deps`
  do job web. Não há apt/browser download nessa preparação;os executáveis
  vêm em `/ms-playwright`,conforme ENV da imagem. npm ci --ignore-scripts,
  tipagem,componentes,build,E2E demo integral e artefatos foram preservados.
- Passo de verificação abre e fecha Chromium/WebKit,confere versão do pacote,
  Node/UID e existência dos executáveis. Imprime somente metadados técnicos.
- Vite preview e navegadores executam no mesmo contêiner;127.0.0.1:4173 segue
  válido,sem porta publicada ou servidor remoto. Screenshots e axe continuam
  exercitados pela mesma suíte,sem trocar snapshots/asserts por hipótese.

Documentação oficial consultada:
[Docker Playwright](https://playwright.dev/docs/docker),
[CI por contêiner](https://playwright.dev/docs/ci#via-containers),
[GitHub job containers](https://docs.github.com/en/actions/how-tos/write-workflows/choose-where-workflows-run/run-jobs-in-a-container).
O exemplo oficial usa UID1001 com checkout/setup-node. A prova definitiva de
permissões de workspace,cache e artifacts é a execução real do runner.

Validação local proporcional:pull da referência imutável aprovado;contêiner
efêmero não-root,workspace somente leitura,Chromium156.0.8078.80 eWebKit27.2
iniciaram e encerraram sem instalação adicional. Primeiro smoke recusou o
Node26 embutido corretamente;a variante local de inspeção dos browsers não
exigiu Node24,pois setup-node só será aplicado no runner. A guarda Node24 do
workflow permanece obrigatória. Validação estática confirmou comandos,versão,
escopo exclusivo web e igualdade integral de core/database/first-use e gatilhos
com ee1d93d;sintaxe JS do smoke e git diff --check aprovados. Aceitação YAML,
Node24,permissões e demo completo serão comprovados pelo novo CI,sem atribuir
antecipadamente os resultados históricos ao SHA novo.

Timeout do job web20min,timeout demo120s/Auth90s,worker único,retries,skips,
política de privacidade e Actions fixadas por SHA não mudaram. First-use ficou
byte a byte igual. Nenhum produto,dependência,lockfile,writer ou migration foi
alterado;54migrations/42incorporadas e64capturas preservadas. Não houve reset,
nova integral SQL/API local,banco hospedado,deploy,merge,auto-merge ou M4.
O pull local apenas adicionou a imagem ao cache Docker;não iniciou a stack
Financeiro nem alterou seu volume. Resultados finais do único CI novo,parecer
Codex e gate de merge ficam registrados no cabeçalho atualizado do PR21,com
SHA/run exatos,sem criar commit documental posterior que invalide essa revisão.
