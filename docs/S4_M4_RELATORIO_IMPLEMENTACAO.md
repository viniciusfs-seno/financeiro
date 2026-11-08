# M4 — experiência mobile, PWA e preferências

## Escopo aprovado e base

Em06/11/2026 o proprietário aprovou M4-01A/02A/03A/04,05B,06 sem pontuação,
07 somente estudo e08 testes sintéticos locais. Base main pós-PR21:
`1235ac5692158217c80e9c30d6b07b8222f5e27d`,head M3 `276f918` preservado.
CI pós-merge42305502731 concluiu core/database/web/first-use success.
Execução de entrada: [Actions42305502731](https://github.com/viniciusfs-seno/financeiro/actions/runs/42305502731).
Não se transportaram restrições históricas de “M4 não autorizada” contra esta
autorização posterior. Branch única local `feat/s4-m4-mobile-pwa`.

**Implementação local concluída; fechamento em07/11/2026.** As provas desta
rodada estão separadas dos checkpoints intermediários abaixo. Sem push/PR/merge/deploy,banco hospedado,
serviços pagos,Web Push real,nativo,M5 ou alteração de writers/54migrations base.

## Contratos efetivamente adotados

- M4-01:PWA com manifest e ícones192/512/maskable,atalhos estáticos protegidos
  para Vencimentos,Novo lançamento,Panorama ePlanejamento. Atalho abre jornada;
  não confirma operação. Navegação mobile prioriza essas áreas e mantém Mais.
- M4-02:cache público por versão de conteúdo,lista explícita de assets gerados,
  ícones,manifest eoffline.html. Bootstrap Auth que contém configuração da API
  ou token literal fica fora do precache,mesmo se a chave é pública. Respostas
  autenticadas/RPC,recibos,IDs/payloads e tokens de sessão nunca entram em cache.
  SDK usa cache:no-store;requisições offline não viram fila. Erros não são listas
  vazias e dados antigos em memória não são anunciados como saldo atualizado.
- M4-03:nenhum skipWaiting,clients.claim ou reload automático. Worker novo espera
  todas as abas antigas fecharem pelo ciclo normal do navegador;UI informa isso
  e recomenda concluir/recuperar pedidos antes. Sinalização global contém apenas
  booleanos e proteção beforeunload best-effort. Fechamento forçado/logout ainda
  podem perder UUID/payload em memória;não cancelam COMMIT. Reconexão não reenvia.
- M4-04:preferências por auth.uid no servidor,sem browser storage compartilhado.
  Tema sistema/claro/escuro,discreto,movimento sistema/reduzido,densidade e ordem
  de sete atalhos,apoio visual opcional. Edição é prévia em memória;Salvar é
  explícito,reversível e versionado. Cabeçalho também é prévia até salvar em
  Ajustes. Defaults preservam tema/valores da experiência anterior(sistema e
  valores visíveis somente após Auth/leitura das próprias preferências),densidade
  confortável,movimento do sistema e apoio motivacional desligado. Não se
  renderizam preferências antigas enquanto outra identidade carrega.
- M4-05B:somente lembretes internos atuais. Nenhum pedido de permissão,
  inscrição VAPID,serviço de entrega ou agendador externo.
- M4-06:apoio visual opcional para reserva/alvo e consumo líquido/orçamento,
  sem somar aporte à reserva ou declarar quitação/conclusão. Valores,avisos e
  revisões independem do apoio visual;discreto também oculta proporções.
  Sem XP,níveis,recompensas,check-ins persistentes ou P4-09 presumida.
- M4-07/08:sem código nativo ou homologação física alegada. Estudo/plano adiante.

## Persistência e privacidade

Migration aditiva `20261106230551_m4_user_experience_preferences.sql` gerada
pelo CLI2.121.0,sem upgrade da ferramenta.55migrations instaladas limpas em
PostgreSQL17.11. Duas tabelas privadas com RLS/default deny e ACL fechadas:
`user_experience_preferences` e`user_experience_preference_receipts`.
Defaults são derivados em leitura,sem INSERT implícito. Perfil atual ocupa uma
linha por usuário. Recibo guarda apenas pedido/revisão/preferências não financeiras,
sem saldos,descrições bancárias ou payload de operação financeira. Ambos seguem
o ciclo de exclusão da identidade com FK CASCADE,sem alterar fatos financeiros.
Sem expurgo automático de lembretes ou histórico financeiro. Retenção/exportação
dos novos metadados precisa integrar B17 antes de beta real.
Modo discreto é uma preferência de apresentação,não criptografia nem substituto
da autorização da sessão.Dados já autorizados podem continuar na memória React;
logout limpa a identidade e seus componentes,sem colocá-los no cache público.

RPCs autenticadas `get_personal_experience_preferences()` e
`set_personal_experience_preferences(p_input jsonb)`:JSON fechado e tipos originais,
sem user_id/space_id livre;contexto pessoal autorizado,lock transacional por
usuário em namespace próprio,comparação de revisão depois da espera,replay por
mesmo UUID/payload antes da revisão mutável e gravação atômica perfil+recibo.
Não usam manifesto financeiro nem escritores antigos porque não escrevem dinheiro.
SECURITY DEFINER/search_path vazio,owner técnico e revogações são verificados
nos testes. Limite SQL8s preservado. Dois avisos de definer são classificados
somente pelas assinaturas exatas após provas SQL/HTTP,sem isenção genérica.

Contrato de transporte,sem identificador de autor/espaço no input:

| RPC | Input / resultado |
|---|---|
| get_personal_experience_preferences() | Sem argumentos;version1,user_id próprio,revision textual epreferences;revision0 é default derivado,sem INSERT |
| set_personal_experience_preferences(p_input jsonb) | Objeto fechado request_id(UUID canônico),expected_revision(texto natural),preferences(seis chaves);recibo com version,user_id próprio,request_id,revision textual,preferences e replayed |

Preferences admite somente theme(system/light/dark),discreet(boolean),
motion(system/reduced),density(comfortable/compact),motivation(boolean),shortcuts
(permutação exata dos sete IDs;ordem significativa). Tipos JSON não são coagidos.
Objeto JSONB canoniza a ordem de chaves,sem remover a ordem dos atalhos.
Erros de entrada22023,autorização42501,conflitos PT409/HTTP409.Replay antigo
continua devolvendo o recibo original;a UI consulta o perfil atual separadamente.
Falha de leitura depois de salvar não é apresentada como falha da gravação.

## Ambiente e primeiras provas

Docker Desktop estava fechado;uma inicialização oficial normal recuperou o
Engine. Sem restart forçado,prune,rede ou exclusão de volume. Harness confirmou
financeiro-s0-test/127.0.0.1:15422/labels/volume existente. Antes do reset:
54migrations,1120usuários de fixtures,nenhum e-mail não sintético,3376sessões
de testes preservadas do checkpoint anterior,nenhum cliente SQL ativo ou servidor
web4173/5173. Banco descartável de testes,sem sessão humana/dado a preservar;
reset protegido instalou55 e manteve o volume.

Primeiras provas:17/17 componentes PWA/cache/teclado e9/9 preferências/progresso;
tipagem aprovada. PostgreSQL11/11 incluindo A/B/anônimo,JSON,replay antigo após
nova revisão,divergência,rollback e4disputas reais. A primeira fixture teve7/11:
papel authenticated não enxergava metadados de espera de outra sessão em
pg_stat_activity. Corrigido somente o observador para uma conexão técnica separada;
comandos continuam authenticated e o teste espera Lock real,sem pressupor bloqueio
por um sleep. Rodada corrigida em Node24.22.1:11/11,2014ms.

Regressões completas,HTTP,E2E,cache real e fechamento ainda serão registrados.
Resultados históricos M3 não são novas execuções desta branch. Instabilidades
WebKit históricas continuam inconclusivas,sem correção causal;AT-01/AT-06,
20aceites M3/87históricos S4-A e risco P3 de escala não viram homologação integral.

## Web Push futuro: contrato ainda não autorizado

M4 não chama Notification.requestPermission,PushManager,inscrições,VAPID ou
serviço de entrega. Uma entrega futura deverá aprovar conjuntamente:

- Consentimento separado por identidade e dispositivo,revogável na aplicação e
  no navegador,sem condicionar uso financeiro à aceitação.
- Mensagem discreta por padrão,sem valor,descrição financeira ou recibo na tela
  bloqueada;abrir aplicação autenticada para detalhes,sem executar comandos.
- Tipos,cadência,horário civil/fuso,silêncio e prevenção de repetição;visto ou
  entrega nunca comprovam atendimento de obrigação.
- Retenção mínima de endpoint/chaves,exclusão ao revogar/logout conforme política
  aprovada,tratamento de endpoint expirado e isolamento A/B.
- Infraestrutura de agendamento/entrega,observabilidade sanitizada,ameaças,
  custo/limites e autorização de hospedagem. B17 deve incluir exportação/remoção.

Nenhum desses padrões propostos constitui aprovação de implementação.

## Viabilidade nativa e homologação física pendente

PWA instalada e atalhos abrem rotas web.Não fornecem por si só um widget nativo
ou bolha sobre aplicativos. Widget Android exigiria projeto/pacote e ciclo de
atualização próprios;WidgetKit usa extensão do aplicativo Apple.Avaliar custo
de desenvolvimento,distribuição,manutenção por plataforma,credenciais e dados
na tela inicial antes de escolher integração.Sugestão conservadora para estudo:
atalho sem dados sensíveis e abertura autenticada,sem escrita em segundo plano.
Sem aplicativo nativo/overlay implementado ou custo externo contratado.

Plano de homologação,não execução:

1. Com autorização específica de HTTPS e dispositivos,registrar aparelho,SO,
   navegador/versão e origem autorizada com dados sintéticos.Não afrouxar o harness
   127.0.0.1 para expor o Supabase local em rede.
2. Android/Chrome e iOS/Safari:instalar pelo mecanismo disponível,abrir pelo ícone,
   verificar nome/máscara/safe areas/orientação/teclado virtual e navegação fallback.
3. Testar texto ampliado/zoom,teclado externo,TalkBack/VoiceOver,contraste e
   movimento reduzido;confirmar que ações rápidas não confirmam movimentação.
4. Cortar e restaurar rede:indisponibilidade genérica em nova navegação,avisos
   sobre memória antiga,nenhuma fila automática;perda de resposta e replay com
   mesma intenção,sem novo UUID automático.
5. Atualizar versão com pedido incerto em duas abas:worker aguarda;nenhum reload;
   concluir/recuperar antes de fechar.Verificar troca A/B/logout/cache público e
   que fechamento forçado não recebe falsa promessa de recuperação.
6. Registrar limites do SO(suspensão/expurgo de cache/instalação não suportada)
   e decidir beta humano.Nenhuma execução Playwright substitui essas provas.

Referências técnicas consultadas em06/11/2026:
[ciclo do service worker](https://web.dev/articles/service-worker-lifecycle),
[instalação PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable),
[widgets Android](https://developer.android.com/develop/ui/views/appwidgets/overview),
[WidgetKit](https://developer.apple.com/documentation/widgetkit/creating-a-widget-extension).
O lifecycle padrão aguarda clientes antigos;M4 deliberadamente não usa skipWaiting.

## Limites de produto preservados

P4-09 e B14 continuam pendentes;sem compromissos/check-ins persistentes,XP,
níveis ou recompensa financeira.Orçamento mensal geral por categoria e rollover
permanecem no roadmap futuro,sem transferência para M4.Sem M5 iniciada.

## Matriz técnica M4 e limites de prova

| Critério | Invariante / evidência | Limite |
|---|---|---|
| M401 Instalação e identidade | Manifest,PNG192/512/maskable,atalhos de navegação;testes públicos nos dois motores | Instalação real no SO pendente |
| M402 Cache permitido | VM do worker + CacheStorage real:lista explícita,credentials omit,sem Auth bootstrap/JWT,HTML/API/POST/Auth/query/cross-origin não cacheados | Cache pode ser expurgado pelo navegador |
| M403 Offline conservador | Navegação offline genérica,reconexão sem comando;RPC offline não vira lista vazia | Não fornece leitura financeira offline |
| M404 Atualização | Worker real waiting com C01 já commitado e resposta perdida,nenhum reload,mesmo hash de payload no replay,um único efeito | Fechamento forçado pode perder memória |
| M405 Preferências privadas | SQL/HTTP JWT A/B/anônimo,JSON original,ACL/RLS,sem DML direto,sem user_id livre;A→B→A e reload real | Continuidade depende de conexão/Auth |
| M406 Revisão e replay | Duas ordens de lock real,CAS após espera,replay simultâneo/antigo,divergência,rollback perfil+recibo | Não é protocolo de escrita financeira |
| M407 Preview e recuperação | Unitários de incerteza persistente após recusa,recibo confirmado com leitura posterior indisponível,resposta antiga e identidade incompatível | Sem payload financeiro persistido no browser |
| M408 Mobile e acessibilidade | 320/390/768/1440,teclado/Radix/Escape/foco,Axe,temas,movimento reduzido;reflow equivalente1280px/200%=640px | Leitor de tela/aparelho físico/zoom do SO pendentes |
| M409 Apoio opcional | Unitários sobre valores já autorizados,BigInt,discreto/revisão/indeterminado;DL financeiro permanece | Sem prova de sucesso inferido de acesso |
| M410 Não automação | Saldo100000 preservado nas jornadas;nenhum comando ao reconectar/atalho/worker | Não equivale a prova universal de todo ambiente |
| M411 Regressões | Fechamento:487 SQL/API,215 domínio,178 componentes e202 Auth;SHAs e limites abaixo | Históricos não são reatribuídos |
| M412 Escopo futuro | Push/nativo/P4-09/B14/M5 não implementados;plano físico e contrato de descoberta acima | Exigem autorizações próprias |

## Riscos residuais

- P3:recibos de preferências crescem por decisão explícita,sem expurgo automático;
  retenção/exportação/metadados de conta devem integrar B17 antes do beta.
- P3:caches públicos de versões em espera podem ocupar espaço até a próxima
  ativação normal;quota/expurgo/modo privado podem impedir offline/instalação.
  A UI informa indisponibilidade,sem prometer durabilidade ou dados financeiros.
- P3:beforeunload é best-effort e não é barreira contra fechamento forçado pelo
  sistema;nenhuma promessa de persistência/replay após reload/logout.
- Escala e instabilidades WebKit herdadas não têm nova garantia universal.
  Testes sintéticos/Axe não são homologação humana ou física.

## Defeitos e ajustes encontrados durante a implementação

1. Primeira prova HTTP expôs que o conflito de revisão retornava HTTP500 com
   SQLSTATE55000.A nova API de metadados foi corrigida para PT409/HTTP409 antes
   do commit942f5bc;não houve alteração de API financeira incorporada.Novo teste
   mantém conflito divergente/revisão obsoleta e rejeição de tipos originais.
2. Advisors apontaram duas tabelas privadas novas com RLS sem política explícita.
   ACL já negava clientes;incluídas duas políticas restritivas false/false para
   anon/authenticated,a instalação limpa e o teste de catálogo verificam ambas.
   Nenhuma permissão foi aberta nem categoria inteira de advisor dispensada.
3. Primeira fixture de espera PG usou observador authenticated,sem visibilidade
   da atividade de outra conexão.A prova foi corrigida com observador técnico
   separado,sem elevar os privilégios dos comandos sob teste(7/11→11/11).
4. No WebKit,o service worker contornou page.route:sonda privada recebeu HTML,
   RPC sintética404 e o teste C01 não descartou a resposta pretendida.Sondas
   públicas agora usam arquivos sintéticos no dist ignorado,restaurados em finally.
   A perda após COMMIT usa transporte browser que descarta uma resposta real
   bem-sucedida e expõe só hashes unidirecionais para comparar o replay.
   Isso não modifica o produto nem simula um COMMIT inexistente(8/8 dirigidos).
5. A suíte Auth legada usa page.route para falhas de rede;agora declara workers
   block para preservar essas fixtures,conforme
   [Playwright](https://playwright.dev/docs/network#missing-network-events-and-service-workers).
   O arquivo M4 declara allow e prova o worker real nos dois motores,sem reduzir
   asserts,browsers,timeout90s ou adicionar retry.O teste público usa worker real.
6. O novo controle de instalação precede o skip-link no DOM;a jornada de teclado
   passou a comprovar ambos na sequência,sem remover foco/Radix/privacidade.
   A faixa PWA ganhou margem alinhada à sidebar,evitando aviso coberto no desktop.
7. Primeiro seletor E2E getByLabel exato não resolveu o label que envolve select
   e options;getByRole(combobox,name) usa a mesma árvore acessível do usuário.
   Sem mudança de regra ou sincronização por sleep.
8. Tentativa de zoom CSS2 em viewport780 manteve breakpoints de sidebar desktop
   e não representou o reflow do zoom real do navegador.O teste passou a usar
   viewport640,equivalente ao desktop1280 com200%,como a prova demo preexistente.
   As verificações de overflow e acionador visível foram preservadas;isso não
   comprova zoom do SO ou dispositivo físico.Nenhum CSS foi alterado para
   esconder esse resultado artificial.
9. Primeira Auth integral parou no primeiro teste de Contas390px:fixture procurava
   Contas diretamente na barra mobile antiga.A jornada agora percorre Mais áreas
   pelo helper de navegação visível,sem URL direta e sem remover assert financeiro.
   Ajustados também Cartões,Importações e primeiro uso;tema usa o novo select
   de prévia,sem salvar implicitamente.16/16 dirigidos passaram nos dois motores.
   O teste histórico de reload incerto agora aceita explicitamente o aviso
   beforeunload quando oferecido,simulando escolha forçada do usuário e mantendo
   todos os asserts de um único efeito e recibo histórico.A proteção não foi
   desativada para a suíte.

Nenhum achado financeiro P1/P2 novo foi demonstrado nesta implementação.
As instabilidades históricas de WebKit não são declaradas causalmente corrigidas.

### IM4-01 — P2 de integração, consulta ao fechar cadastro em conflito

A segunda tentativa integral passou3/202 e parou no teste C2 de payload positivo
divergente,Chromium.A conta vencedora existia no banco,mas não aparecia após
Fechar e conferir contas.Causa:callback fazia navigate+refresh de contexto na
mesma interação;useOperationProtection ainda mantinha o diálogo incerto
registrado até o cleanup de layout.O novo guard global recusava esse refresh,
preservando indevidamente o snapshot antigo.Dispensar o guard abriria risco de
perder outro pedido incerto minimizado,não sendo solução aceitável.

Correção localizada:NewAccount consulta refreshAccounts(não desmonta contexto)
antes de sair explicitamente;enquanto espera,bloqueia repetição;falha mantém a
tela/pedido e informa indisponibilidade com retry somente de leitura.Caller
apenas navega após leitura bem-sucedida,sem refresh do contexto.Nenhum escritor,
UUID/recibo financeiro,contrato ou migration foi alterado.Unitário novo prova
falha→retry pendente→leitura concluída,callback só no fim e submit chamado uma vez.
Dirigidos de componente8/8,tipagem/build/bundle aprovados;E2E correlato e nova
integral serão registrados no fechamento,sem omitir a tentativa falha.

### IM4-02 — P2 de acessibilidade, título com texto ampliado

A terceira tentativa integral passou86 testes e falhou em Central320px com
font-size200%.Coleta sanitizada de geometria(nenhum texto/ID financeiro) mostrou
viewport320/documento330 e h1 com318px de largura mínima e57,6px de fonte.
A regra mobile nova em rem evidenciou o mínimo intrínseco do título no flex.
Correção:contêiner com min-width0/max-width100% e h1 com overflow-wrap:anywhere.
O tamanho do texto foi preservado;sem overflow:hidden,relaxamento de assert ou
redução de fonte para esconder o problema.O mesmo teste com geometria passou
no primeiro controle Chromium320px;matriz8 e integral pós-correção adiante.

O novo helper de login M4 também segue o setter de senha já usado no primeiro
uso,para evitar que a senha sintética apareça em call logs de fill caso haja erro.
Sem trace/video/screenshot Auth novos ou armazenamento de credenciais.

## Commits locais e inventário da entrega

| Commit | Responsabilidade |
|---|---|
| 942f5bc | Persistência privada, revisão/replay, SQL/HTTP, catálogo e classificação restrita de advisors |
| f00fe36 | PWA, cache/offline, mobile, preferências e apoio visual opcional |
| 09de127 | Provas reais de worker, offline, identidade e recuperação |
| 343177a | Faixa PWA visível e sequência de teclado |
| 6791fe0 | Reflow do navegador por viewport efetivo |
| 110fd9b | Jornadas legadas pelo menu mobile e reload forçado explícito |
| a500ccf | IM4-01, leitura antes de fechar cadastro incerto e regressão |
| b0ac7b4 | IM4-02, título ampliado sem corte, diagnóstico estrutural e login de teste sanitizado |

Código/fixtures finais: `b0ac7b421f4caeac655802138d23eb8bf8a46227`.
O fechamento documental posterior não muda esse código. Branch original M3 e
main preservadas; nenhum histórico reescrito, force-push ou publicação M4.

Inventário funcional do diff:

- Uma migration nova, duas tabelas privadas, duas funções públicas e dois
  auxiliares privados (defaults e validação). Nenhuma das 54 migrations base reescrita.
- `apps/web/public/`: manifest, offline genérico e três ícones PNG; plugin
  `pwa-build.ts` e `src/pwa/` para build, worker, status, proteção booleana e CSS.
- `src/features/experience/`: contrato tipado, preferências autenticadas,
  apoio visual opcional e testes; integrações em Auth/PersonalSpace/Preferences.
- Navegação/QuickActions/Planning e sinais de proteção em hosts/contas/importação;
  nenhum writer financeiro nem módulo de domínio alterado.
- Dois arquivos SQL/HTTP novos de testes, três suítes unitárias novas, regressão
  NewAccount, dois arquivos E2E novos e helper de navegação; ajustes de fixture
  nas jornadas antigas preservam asserts financeiros, autenticação e privacidade.
- Relatório, AGENTS, estado, índice e roadmap. Nenhuma dependência/lockfile,
  workflow, `.supabase/`, dist, trace, log ou captura temporária integra o diff.

## Fechamento local — 07/11/2026

Código e fixtures validados: **b0ac7b421f4caeac655802138d23eb8bf8a46227**,
branch `feat/s4-m4-mobile-pwa`, base **1235ac5692158217c80e9c30d6b07b8222f5e27d**.
Node canônico **24.22.1**, PostgreSQL **17.11**. O commit documental posterior
não altera implementação, migrations ou testes. Não houve publicação M4.

| Validação executada nesta rodada | Resultado observado |
|---|---|
| Instalação limpa protegida | 55 migrations, sem duplicação; 54 anteriores inalteradas |
| SQL S0 | Aprovado; transação da prova revertida |
| SQL/API integral | **487/487**, sem falhas/skips,574,279s;474 anteriores+13 M4 |
| SQL/HTTP M4 dirigido | **13/13**(11 SQL+2 HTTP),3,796s;incluídos na integral |
| Concorrência M4 | Quatro cenários reais:duas ordens de revisão,replay simultâneo e titular abortado;incluídos nos13 |
| Lint/check/tipagem de domínio | Aprovados;domínio **215/215**,última execução4,179s |
| Componentes web integrais | **178/178**,30 arquivos;última execução46,56s |
| Tipagem web/build autenticado/bundle | Aprovados;2095 módulos;sem chave administrativa no bundle |
| Demo/PWA integral Chromium/WebKit | **23 aprovados+1 skip histórico**,1,2min;17 anteriores+6 PWA;nenhum skip novo |
| Auth integral Chromium/WebKit | **202/202**,101 por motor,17,2min;194 anteriores+8 M4;sem falhas/skips |
| SQL lint | Aprovado |
| Advisors após integral financeira | **154**,nenhum bloqueante;78 unindexed_foreign_keys,13 unused_index,63 notices de definer |
| Integridade final | SQL novo UTF-8/LF/sem BOM;diff check aprovado;sem segredo reconhecível/artefato indevido no diff |

A integral SQL/API foi iniciada na árvore09de127 e concluída em343177a. As
fontes SQL/migrations/testes PostgreSQL são idênticas em b0ac7b4;as correções
posteriores foram exclusivamente frontend/CSS/fixtures. Não se atribuem testes
históricos M3 à M4 nem se repetem as provas financeiras por mudança visual.
Auth202 e as verificações leves finais correspondem ao código/fixtures b0ac7b4.

As oito jornadas M4 executam com service worker real habilitado. As194 legadas
mantêm o worker bloqueado na fixture para preservar page.route;isso não é prova
de todas194 com worker ativo. O contrato de bypass/cache é exercitado por12
testes VM e seis testes públicos nos motores reais,mais os oito Auth M4. Essas
camadas não devem ser somadas como garantias independentes ou universais.

Delta de advisors em relação ao baseline documentado M3(152:78/13/61):somente
os dois notices das RPCs próprias de apresentação;nenhuma FK nova sem índice.
Os índices não usados dependem das estatísticas da rodada(64 no banco limpo,
13 após a integral),não são achados financeiros novos. Os dois avisos iniciais
de RLS sem política foram eliminados por políticas de negação,sem ampliar ACL.
Catálogo final:quatro funções M4 de owner postgres,rolsuper=false,
rolbypassrls=true;search_path vazio e8s nos dois wrappers. BYPASSRLS não é
tratado como autorização de cliente:auth.uid/contexto próprio,ACL e JSON fechado
continuam obrigatórios e foram exercitados por SQL/HTTP.

IM4-01:antes,conta vencedora ausente após fechar conflito;depois,6/6 E2E
correlatos,unitário de leitura falha/pendente/retry e integral202 aprovados.
IM4-02:antes,documento330px em viewport320 com texto200%;depois,8/8 dirigidos
e integral202 aprovados nos dois motores,sem cortar texto ou reduzir fonte.
Nenhum P1/P2 demonstrado permanece aberto no recorte executado. Isso não
substitui auditoria independente nem homologação humana.

As62 capturas regravadas na execução final foram restauradas;as64 históricas
correspondem aos hashes da base. Um controle anterior já havia restaurado10
após demo;essas contagens se sobrepõem,não representam arquivos adicionais.
Volume `supabase_db_financeiro-s0-test` preservado. Antes do encerramento:
745 usuários sintéticos,nenhum não sintético,nenhum outro cliente SQL ativo;
sem dados reais ou banco remoto utilizados. Stack parada somente pelo harness
Financeiro,sem no-backup/prune/alteração de rede ou remoção de volume.

### Gates de saída locais

| Gate | Parecer |
|---|---|
| Entrada M3/main e CI pós-merge | **APROVADO**:1235ac5 e quatro jobs success em42305502731 |
| Integridade Git/migrations | **APROVADO**:54 preservadas,uma aditiva,sem writer/dependência alterado |
| Contratos/privacidade/RLS/ACL/revisão/replay | **APROVADO nos cenários executados**,com limites de memória e retenção explicitados |
| Mobile/PWA/offline/atualização/acessibilidade | **APROVADO COM RESSALVAS**:sintético,sem aparelho/leitor real ou garantia universal de instalação |
| Regressões locais | **APROVADO**:487/215/178/202 e demo23+skip histórico,sem nova redução de cobertura |
| Auditoria independente | **RECOMENDÁVEL**;ainda não executada como etapa separada |
| Publicação/PR Draft M4 | **PENDENTE DE AUTORIZAÇÃO ESPECÍFICA**,nenhum push/PR efetuado |

Próximo passo recomendado:auditoria independente deste delta único e posterior
deliberação de publicação Draft. Não iniciar M5 ou ampliar para notificações,
nativo,XP/check-ins,orçamento mensal ou rollover. Critérios históricos S4-A/M3
continuam sem homologação integral;AT-01/AT-06 e escala retêm seus limites.
Instabilidade histórica WebKit continua inconclusiva,sem falsa correção causal.

## Auditoria independente posterior —07/11/2026

O fechamento b0ac7b4/e78206e acima é histórico. A auditoria local posterior está
em [S4_M4_AUDITORIA_INDEPENDENTE.md](S4_M4_AUDITORIA_INDEPENDENTE.md),com entrada
e78206e e correção `efe487b096f31be7f64a6d3e1d02d2186da4bb9e`.

AM4-01/P2 demonstrou que cache.addAll aceitava corpo inesperado em caminho
público. Agora somente bytes SHA-256 do build final são persistidos/servidos;
redirects,erros,conteúdo divergente e cache adulterado são recusados. O worker
continua sem cache financeiro,skipWaiting,clients.claim,reload ou fila automática.
AM4-02/P3 acrescenta aviso de instalação assíncrona recusada. Nenhuma das55
migrations ou writer financeiro foi alterado;não houve nova funcionalidade.

Provas novas de cache real,servidor HTTP local,duas abas,upgrade populado,
JSON excessivo e conta em conflito com outro pedido incerto preservado estão
discriminadas no relatório da auditoria. A matriz M402/M403/M404/M405/M407/M408
ganha essas evidências sem promover homologação física ou critérios históricos.
As contagens e gates novos constam daquele fechamento,sem reciclar os valores
de implementação. Publicação continua sujeita à autorização futura do proprietário.
Resultado efetivo da auditoria:215domínio,190componentes,SQL/API487/487 mais3
provas PG adicionais em execução separada,Auth204/204 em18,5min eDemo/PWA35+1
skip histórico. Check/tipagem/build/bundle/SQL lint aprovados;advisors154 revisados.
Runtime/fixtures Auth efe487b;f047a48 só adiciona unitário de conta tardia.
55migrations e64capturas intactas,stack parada evolume preservado. Prontidão de
Draft recomendável com ressalvas,não publicada;sem homologação física ou financeira
integral inferida dessas contagens.

## Publicação Draft e correção da primeira revisão —07/11/2026

Após autorização específica,publicado
[PR22](https://github.com/viniciusfs-seno/financeiro/pull/22),Draft em
feat/s4-m4-mobile-pwa,base1235ac5,primeiro SHA ebe9934. O primeiro CI web expôs
diferença do build demo sem env Auth;Codex identificou P2 no submenu Mais áreas.
Ambos foram reproduzidos antes da correção e mantêm os asserts existentes.
Detalhes,antes/depois e validações novas na seção Publicação da
[auditoria](S4_M4_AUDITORIA_INDEPENDENTE.md).

Correção:uma coluna no submenu e exclusão de módulos Auth/SDK do precache
independente do ambiente.193 componentes,Demo/PWA35+1skip e10 Auth M4 dirigidos
aprovados nas fontes corretivas;builds demo/autenticado,tipagem e bundle aprovados.
Nenhuma das55 migrations ou writer foi alterado. Resultados remotos finais e
SHA correspondente são mantidos no PR,sem reescrever as execuções locais antigas.
Sem merge,auto-merge,deploy,banco hospedado,pagos,Web Push real ou M5.
