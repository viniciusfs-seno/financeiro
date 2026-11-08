# M4 — auditoria adversarial local de segurança e PWA

## Escopo, autorização e proveniência — 07/11/2026

Branch `feat/s4-m4-mobile-pwa`. Recebida em
`e78206e9216edda727f9107a3fe791c7213085cc`, árvore limpa, nove commits locais,
base `1235ac5692158217c80e9c30d6b07b8222f5e27d`. Implementação anterior validada
em `b0ac7b4`; suas contagens são históricas e continuam no relatório original.
Esta rodada permite auditoria, correções, testes e commits **somente locais**.
Nenhum push, PR, merge, deploy, banco hospedado ou serviço pago foi utilizado.

Código corretivo e novas regressões:
`efe487b096f31be7f64a6d3e1d02d2186da4bb9e`.
Regressão adicional de componente em
`f047a484d86e8d893b8a5dd2602af14bfd90648e`,sem alteração de runtime ou fixtures
Auth. Fechamento documental posterior não altera o runtime. As 55 migrations são as
mesmas recebidas: 54 incorporadas e uma M4; nenhuma migration corretiva nova.

Fontes: AGENTS, relatório e aprovação M4-01A/02A/03A/04/05B/06/07/08, regras
de segurança/privacidade do PRD e arquitetura canônicos, roadmap e diff contra
a base. Revisão direta do worker/plugin, Auth, preferências, hosts de decisão,
cadastro de contas, navegação, CSS, testes e alteração do harness. A revisão
React usou os critérios de efeitos/cleanup, identidade, acessibilidade e estado
derivado; sem trocar framework, componentes ou mecanismo financeiro.

## Achados e provas antes/depois

### AM4-01 — P2, resposta inesperada persistida sob caminho público

**Antes:** o install usava `cache.addAll()` com credentials omit, mas aceitava
qualquer resposta 2xx do caminho permitido. Não conferia conteúdo nem recusava
redirects. A lista de URLs não demonstrava a natureza pública dos bytes recebidos.

Reprodução real em Chromium, antes da correção: substituir somente o arquivo
ignorado `dist/offline.html` por HTML com `synthetic-private-response`, abrir
o app e inspecionar Cache Storage. O worker instalou e persistiu o marcador.
O teste `resposta inesperada em URL pública` falhou corretamente: esperado
`leaked=false`, observado `true` (0/1). Arquivo restaurado em finally; nenhum
dado, token, usuário real ou resposta Auth foi usado nessa reprodução.

**Correção mínima:** hash SHA-256 dos arquivos finais do build, precache via
fetch com credentials omit/cache reload/redirect error, verificação de status,
tipo, URL e bytes antes de qualquer put. Respostas completas são verificadas
antes da persistência; falha/quota remove somente o cache da instalação.
O namespace inclui também a política do worker, evitando reutilizar o mesmo
cache quando só a política muda. Sem cache dinâmico.

O handler também verifica bytes ao ler o cache, elimina entrada adulterada e
recorre à rede para asset público. Offline ausente/corrompido/indisponível gera
503 genérico sem registros, sem afirmar saldo ou sucesso financeiro.

**Depois:** reprodução original aprovada nos dois motores; servidor HTTP local
real prova redirect 302, corpo inesperado e erro 503, todos recusados sem
persistência. O destino privado do redirect não é consultado. Cache Storage
adulterado é recusado em Chromium e WebKit. VM exercita URL divergente,
opaque, interrupção de rede, quota, armazenamento indisponível e rollback
do cache. Não há P1/P2 demonstrado remanescente neste recorte.

Durante o desenvolvimento desta correção, o teste legítimo de instalação
mostrou que `generateBundle` ainda contém bytes substituídos posteriormente
pelo Vite. O plugin passou a usar `writeBundle` e os arquivos efetivamente
gravados. Conferência final: dez recursos, todos os hashes iguais ao dist.
O recorte público intermediário foi interrompido enquanto aguardava instalação;
a conferência dos arquivos identificou três hashes divergentes antes desse ajuste.
Não se publicou a versão intermediária com hashes incompatíveis.

### AM4-02 — P3, falha assíncrona de instalação sem aviso

O catch de register não cobre uma instalação que vira redundant depois de
register resolver. A UI agora observa essa falha e informa indisponibilidade
offline; aposentadoria normal de worker já instalado não é tratada como erro.
Regressões de transição e remoção de listeners incluídas. Nenhuma ativação
forçada, mensagem de skipWaiting, clients.claim ou reload foi introduzida.

### Ajustes comprovados de fixtures, sem alteração financeira

- A primeira matriz pública pós-correção teve 13/14: Chromium recebeu HTTP200
  do worker na navegação apesar de `context.setOffline(true)` na página. O trace
  público registrou o fetch real do worker e falha posterior do chunk Auth,
  demonstrando que a origem não estava realmente inacessível para esse fetch.
  A prova offline agora desliga e religa um servidor HTTP local próprio que
  serve o build real. Nenhum retry, sleep ou timeout foi aumentado. Dois
  controles passaram, depois a integral pública passou. Não se declarou
  esse comportamento do transporte Playwright um defeito financeiro.
- Uma rodada de componentes teve 188/189: o teste A→B conferia tema dark logo
  após aparecer o formulário, antes de o efeito que escreve o tema no DOM.
  Agora espera esse efeito observável **antes** da troca. Os asserts imediatos
  de retirada dos dados de A ao mudar para B permanecem intactos. Integral
  corrigida 189/189, sem mudar o produto para acomodar esse teste.

## Cache, rede e múltiplas abas

Manifest/PNG/atalhos só navegam para jornadas existentes. Bootstrap com
configuração Auth/JWT literal continua fora do precache. Index/HTML da aplicação,
RPC, Auth, recibos, payloads, URLs externas, POST, Authorization e assets com
query não são persistidos pelo worker. HTML de navegação continua network-only;
a única resposta offline persistida é o arquivo público genérico verificado.

Os testes usam worker real e Cache Storage, não somente mocks. O servidor de
auditoria é local/sintético; não expõe Supabase nem utiliza servidor hospedado.
Uma resposta de rede fora do contrato não é aceita como novo conteúdo do cache.
Isso não promete proteger contra comprometimento do próprio build/worker ou XSS.
O escopo comprovado é Cache Storage e transporte SDK com no-store. O HTML Vite
é estático/público; não contém o estado autenticado. Cabeçalhos HTTP de uma
hospedagem futura e retenção pelo sistema operacional não foram homologados;
não se confunde essa prova local com uma implantação de produção.

Duas abas mantêm o worker novo waiting. Fechar uma não força atualização da
outra; após fechamento natural de todas, nova abertura ativa a versão e apaga
somente caches `financeiro-public-*` antigos. Cache `other-app-public` permanece.
Sem reload/reenvio financeiro por reconexão ou instalação. Offline de reabertura
é genérico, inclusive sem sessão, e não oferece acesso a dados financeiros.

## Pedidos incertos, contas e atualização

Revisados busy/pending, recibo, temporizador, cleanup e estado de incerteza em
SessionDecisionHost, OperationDialog, NewAccount, onboarding e importações.
Proteção global carrega apenas booleanos/symbols por instância JS; não contém
UUID, payload, usuário ou recibo. Cleanup retira o sinal. O refresh que desmonta
o contexto é recusado enquanto existe proteção; a consulta não desmontante de
contas permanece disponível no caminho explicitamente contratado.

Nova jornada com SW ativo nos dois motores: C01 realmente commitado e resposta
perdida; pedido minimizado; conflito real no cadastro de conta; consulta atual
mostra apenas a conta vencedora; outro pedido continua preservado; replay C01
usa o pedido original, um único efeito e saldo inalterado. Não há falso recibo,
segunda conta ou liberação indevida da proteção de outro host.

A jornada de atualização com COMMIT incerto também usa duas abas; fechar uma
mantém waiting e não navega a outra. UUID/payload comparados por hash em memória,
sem corpos/tokens em artefatos. O estado confirmado não é um saldo derivado
do frontend: o resultado é conferido pelas RPCs autorizadas.

IM4-01 e IM4-02 anteriores continuam preservados. A regressão de conta cobre
leitura falha→retry de leitura, resposta tardia/logout A→B e ausência de escrita
duplicada. As provas de reflow mantêm fonte e conteúdo, inclusive 320px/200%.
O unitário adicional desmonta a instância A durante a consulta de saída,
monta outra instância e resolve a Promise antiga: não navega a nova tela,
não submete outro pedido e o sinal global antigo já foi removido. É prova de
ciclo de vida do componente; o isolamento de identidades reais A/B é verificado
separadamente nos testes Auth e PostgreSQL, não inferido desse mock.

Beforeunload é best-effort: saída forçada, logout, expiração, encerramento do
processo e reload deliberado podem perder a memória; não cancelam COMMIT.
Não foi criada persistência offline nem uma garantia universal de recuperação
ao desmontar qualquer fluxo legado. O SW não introduz desmontagem automática.

## Preferências e PostgreSQL

Revisão integral da migration `20261106230551_m4_user_experience_preferences.sql`:
duas tabelas privadas, duas auxiliares sem EXECUTE cliente e dois wrappers
SECURITY DEFINER. Owner postgres: rolsuper=false/rolbypassrls=true. Esse papel
técnico pode ler linhas de outros usuários; **não é** o papel autorizado ao
cliente. Não se usa RLS isoladamente como defesa de um definer.

Wrappers verificam auth.uid e contexto pessoal; selects/inserts são sempre por
actor autenticado; sem SQL dinâmico, user_metadata, user_id/space_id livre ou
writer financeiro. search_path vazio, timeout8s, EXECUTE somente authenticated,
sem DML cliente nas tabelas. Políticas restritivas false/false são defesa adicional.
UUID/payload e revisão passam por validação fechada de tipos JSON originais.
Uma permutação exata de sete atalhos limita o tamanho do estado aceito; não há
sequência ou grant de sequence novo.

Lock transacional por usuário, releitura de revisão depois da espera e replay
autorizado antes de CAS mutável. Perfil e recibo são atômicos. Duas ordens de
concorrência, mesmo UUID simultâneo, titular abortado, divergência e rollback
continuam cobertos. HTTP409 de conflitos foi reexecutado. Identidade sem contexto
é recusada com 55000/CONTEXT_NOT_READY; ausente/anônimo não acessa dados.

Três novas provas PG: identidade inexistente/JSON excessivo sem gravação;
BYPASSRLS técnico versus wrapper B isolado e ACL anon/authenticated/service_role;
upgrade populado. Nesta última, fixture financeira é criada/commitada, o schema
pré-M4 é reconstruído **dentro de transação técnica**, a migration original é
aplicada sobre ela, defaults são lidos sem inserir e fatos/snapshot são iguais.
Rollback restaura o schema/dados de teste anteriores. É prova de DDL e leitura
em base populada; não se alega um upgrade remoto ou um ensaio operacional de
backup/restauração. A instalação limpa das 55 foi executada separadamente.

O delta de `scripts/local-db.mjs` classifica só as duas assinaturas M4 exatas
de definer autenticado. Não remove validação de host/porta/container/projeto,
hash dos advisors, bloqueio de erros nem categorias de segurança. Nenhum ajuste
adicional do harness foi necessário nesta auditoria.

Advisors: 154 = 78 FKs sem índice +13 índices não usados +63 avisos de definer
autenticado. Os dois novos são **WARN intencionais**, revisados pela autorização
explícita e privilégios mínimos, não aprovados por mera contagem. Os demais
retêm a classificação histórica/P3; estatística de uso não é prova de integridade.

## UX e limites de evidência

Navegação Mais áreas mantém acesso às rotas anteriores; teclado/Enter/Escape,
foco e Radix mantidos. Matriz Auth ampliada para320/360/390/768/1440, temas,
movimento reduzido e Axe. Reflow equivalente ao zoom e texto ampliado testados
sem reduzir fonte. Informação financeira/revisão permanece fora do apoio visual
opcional; modo discreto oculta também proporções. Atalhos só abrem ações.

Os 194 casos Auth legados continuam com serviceWorkers block para as fixtures
page.route; não são prova de194 com worker ativo. Dez casos M4 Auth (cinco por
motor) usam allow e worker real, incluindo conta/host compartilhado e replay.
A suíte pública também usa SW real e servidor HTTP controlado. Não se aceitou
desativar workers em toda a validação como substituto de integração real.

Sem homologação de aparelho Android/iOS, instalação nativa, TalkBack/VoiceOver,
zoom do SO, quota real por fornecedor ou comportamento universal em background.
As instabilidades históricas WebKit permanecem inconclusivas, sem correção causal.

## Recursos e riscos residuais

- Build atual: dez recursos permitidos,534357 bytes de payload público;worker
  4117 bytes. Não inclui overhead/quota do navegador nem é benchmark mobile.
  Revalidar SHA-256 custa leitura/hash dos assets; não há API/financeiro nessa
  agregação. Não se aumentou timeout para compensar esse custo.
- P3: versões em espera e instalações interrompidas podem ocupar espaço até
  próxima ativação; cleanup é limitado ao namespace próprio. Falha/quota é
  recusada e storage indisponível mantém rede/fallback seguro, sem durabilidade
  offline prometida. Expurgo/suspensão física ainda exigem homologação.
- P3: recibos privados de preferências crescem com saves explícitos. Retenção,
  exportação e exclusão/B17 continuam pré-requisitos do beta, sem expurgo novo.
- Memória de pedido não é backup; encerramento forçado pode perdê-la. Nenhuma
  escrita automática na reconexão, fila offline, segundo UUID ou pagamento.
- AT-01/AT-06, escala financeira,20 critérios M3 e87 históricos S4-A continuam
  com seus limites; testes técnicos não os promovem a homologação integral.
- Orçamento mensal/rollover continuam no roadmap; M5/Web Push/B14/nativo fora.

## Validações desta auditoria

Node24.22.1, PostgreSQL17.11, harness financeiro-s0-test/127.0.0.1:15422,
portas15420–15423. Docker Desktop inicialmente fechado: uma inicialização normal
recuperou o Engine. Sem restart/prune/exclusão de volume/rede global. Preflight:
55 migrations existentes,745 usuários sintéticos,nenhum e-mail não sintético,
nenhum cliente SQL ativo; reset autorizado e protegido reinstalou55.

| Prova nova | Resultado |
|---|---|
| Instalação limpa | 55; nenhuma das54 incorporadas alterada |
| SQL/API integral existente | 487/487,597,440s;sem falhas/skips |
| Auditoria PG adicional | 3/3,0,719s;upgrade transacional populado,identidade/payload/owner |
| SQL S0/lint | Aprovados |
| Advisors | 154;nenhum bloqueante pela política revisada acima |
| Check/domínio | Aprovado,215/215;3,157s na última rodada |
| Componentes finais | 190/190,30 arquivos,11,49s;inclui a regressão f047a48 |
| Tipagem/build/bundle | Aprovados;2095 módulos;sem chave administrativa |
| Demo/PWA final no commit efe487b | 35 aprovados+1 skip histórico,1,1min |
| Auth integral no runtime/fixtures efe487b | **204/204**,102 por motor,18,5min;sem falhas/skips |

487 e3 são execuções separadas: os três testes foram acrescentados depois que
a integral já iniciara. Não se afirma uma única execução integral490. Todas as
fontes SQL de produto são idênticas à entrada; os três adicionais também estão
no catálogo normal test:db para execuções futuras. Nenhuma contagem histórica
é atribuída ao novo código do worker. A Auth foi iniciada em efe487b;f047a48
acrescenta somente um unitário de contas,sem alterar runtime ou fixtures Auth.
190 componentes e tipagem foram conferidos com esse unitário final. O commit
de encerramento acrescenta somente documentação. Nenhum resultado pendente
contou como sucesso,nenhuma suíte integral foi repetida para tentar obter verde.

A integral SQL terminou antes das três provas adicionais e da integral Auth.
Um controle Auth dirigido de dois casos,com identidades sintéticas próprias,
ocorreu durante a integral SQL; não envolveu reset ou DDL. A Auth final é
sequencial após SQL,upgrade e advisors, e repete esses casos no conjunto204.
Não se atribui isolamento temporal absoluto a todas as execuções dirigidas.

## Fechamento e gates — 07/11/2026

AM4-01/P2 corrigido e revalidado;AM4-02/P3 corrigido com regressões. Nenhum
P1/P2 demonstrado permanece aberto nesta auditoria. Os riscos residuais acima
continuam explícitos,sem declaração de segurança universal ou homologação humana.

| Gate solicitado | Parecer e alcance |
|---|---|
| A — Git e migrations | **APROVADO**:base1235ac5,54 incorporadas e55 recebidas intactas;sem writer/dependência/workflow alterado nesta auditoria |
| B — Cache,privacidade e SW | **APROVADO COM RESSALVAS**:bytes/redirects/CacheStorage/duas abas comprovados;quota real,SO e hospedagem futura não homologados |
| C — Atualização,pedidos e replay | **APROVADO COM RESSALVAS**:waiting/replay/instância tardia/sinais removidos comprovados;memória não sobrevive garantidamente ao fechamento forçado |
| D — RLS,preferências e concorrência | **APROVADO COM RESSALVAS**:A/B/anon,owner,ACL,JSON,HTTP409,CAS/replay/rollback comprovados;retenção/B17 antes de beta |
| E — Mobile e acessibilidade | **APROVADO COM RESSALVAS**:320/360/390/768/1440,teclado/foco/Axe/texto ampliado;aparelho/leitor real pendentes |
| F — Preservação financeira | **APROVADO** nos cenários executados:SQL487+3 adicionais eAuth204,sem writer ou regra financeira alterados |
| G — Regressão local | **APROVADO**:215domínio,190componentes,SQL487+3,Auth204,demo35+skip histórico,build/tipagem/bundle/lint/advisors |
| H — Prontidão para PR Draft | **APROVADO COM RESSALVAS**:recomendável decisão posterior de publicação,não autorização de push/PR nem prontidão de deploy/uso real |

Após a integral,62 capturas regravadas foram restauradas;as64 históricas
coincidem com os hashes da base. O controle anterior restaurou10,com sobreposição,
não72 capturas diferentes. SQL M4 segue UTF-8/LF/sem BOM;scan de padrões
reconhecíveis de segredos e artefatos rastreados sem ocorrências indevidas.

Preflight final:PG17.11,55 migrations,605 usuários sintéticos,nenhum e-mail não
sintético,nenhum outro cliente SQL ativo. Stack Financeiro parada pelo harness;
nenhum container Financeiro em execução e volume `supabase_db_financeiro-s0-test`
preservado. Sem no-backup/prune/rede global ou dado real. Main local1235ac5 e
branches históricas preservadas. O estado da main remota deverá ser atualizado
no preflight de uma futura publicação autorizada;nenhum CI/PR M4 foi executado.

Commits desta auditoria:efe487b(correção PWA/provas) e f047a48(regressão de
leitura tardia),mais o fechamento documental posterior. Parecer: M4 pronta para
deliberação sobre um único Draft,com estes limites anexados e revisão remota
futura própria. Não iniciar M5,Web Push,nativo,XP ou orçamento mensal/rollover.

## Publicação autorizada e primeira revisão remota —07/11/2026

Autorização posterior do proprietário permite push exclusivo da M4,um único
Draft,CI e correções comprovadas no mesmo PR,sem merge/auto-merge/deploy.
Preflight confirmou árvore limpa em ebe9934,origin/main1235ac5,12 commits e56
arquivos;nenhuma branch/PR M4 concorrente. Publicado
[PR22](https://github.com/viniciusfs-seno/financeiro/pull/22),Draft contra main,
SHA inicial ebe99342ecc805fc865de7e9d7b6c24844bb01d9;auto-merge ausente.
Isso sucede a restrição histórica de publicação local acima,sem ampliar produto.

Primeira execução pull_request:
[42400391860](https://github.com/viniciusfs-seno/financeiro/actions/runs/42400391860).
Core success;web executou os dois browsers e falhou em duas verificações de
precache(33 aprovados,2 falhos,1 skip histórico). Não houve rerun dessa execução.
Os demais resultados dessa revisão inicial não validam o próximo SHA.

### CR-M4-01 — P2 Codex, submenu Mais áreas

[Discussão](https://github.com/viniciusfs-seno/financeiro/pull/22#discussion_r4503182053)
na revisão efetiva do SHA ebe9934. A regra global de cinco colunas para nav
também atingia o submenu. Antes da correção,regressão real Chromium320px:
esperada uma coluna,observadas cinco de49,8438px,0/1. Isso não era detectado
pelo simples teste de overflow do documento ou pelo menu fechado no Axe.

Correção mínima em mobile.css:submenu declara grid-template-columns:minmax(0,1fr).
Regressão ampliada mede seis links,uma coluna,ordem vertical sem sobreposição,
largura do texto dentro do link e limites horizontais em320/360/390px,com
Escape/foco preservados. Depois:10/10 jornadas M4 Auth nos dois motores,1,1min,
incluindo esse caminho. Nenhum texto removido,fonte reduzida ou assert enfraquecido.

### CI-M4-01 — fronteira do bootstrap Auth no build demo

Web falhou no assert noAuthBootstrap nos dois motores. Reproduzido localmente
com o mesmo comando web:build do runner:0/2. O build autenticado local anterior
excluía o chunk pela configuração presente;no build demo env vazio,a condição
não o excluía. Inspeção encontrou o chunk ConnectedApp com URL pública literal
de validação,não JWT de sessão ou dado financeiro. Não se alega vazamento de
credencial de usuário;era uma inconsistência comprovada da política network-only.

O filtro agora usa a proveniência dos módulos src/auth e node_modules/@supabase,
normalizando separadores Windows/Linux,além das verificações de configuração
e JWT já existentes. Não depende de nome minificado do chunk ou env preenchido.
Três unitários adicionais comprovam exclusão sem ambiente,nomes arbitrários,
SDK separado,configuração/JWT e hash dos bytes finais locais. O manifesto não
é calculado de respostas recebidas na instalação;esse contrato permanece intacto.

Validação pré-commit da correção:193/193 componentes(31 arquivos,11,10s),
web:build demo eDemo/PWA35+1skip histórico(1,1min),build autenticado/tipagem/bundle
eAuth M4 dirigido10/10(1,1min). Três provas PG adicionais3/3(0,655s),com inventário
real55/latest20261106230551 comparado à lista de migrations do Git e upgrade
populado transacional;essa conferência passa a aparecer no log do database.
Check final aprovado,domínio215/215 em2,934s. Nenhuma migration,writer,regra
financeira,timeout,retry,skip ou workflow foi alterado para essa correção.

Essas são novas validações dirigidas,sem reatribuir a integral local204 do
efe487b à correção nova. O CI do próximo SHA executará a integral novamente.
CI/revisão finais,HEAD publicado,discussões e parecer de merge ficam registrados
na descrição e conversa do próprio PR22,sem criar commits documentais que
reiniciem o CI apenas para transcrever seu resultado. As ressalvas desta
auditoria continuam obrigatórias;Draft não é autorização de merge ou uso beta.
