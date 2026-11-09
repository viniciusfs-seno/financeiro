# M5 — auditoria adversarial local de B17/B18/B19

## Revisão remota do Draft23 —09/11/2026

### CI do SHA23b4a2a e diagnóstico pontual C06/WebKit

CI42555900501 aprovou core226/226,database528/528 e restore-live3/3 em48.488s,
web199componentes e35Demo/PWA+skip histórico. O runner comprovou61migrations,
68tabelas/18Auth,catálogo/saldos/replay/overlay e limpeza de9arquivos privados,
zero sandboxes remanescentes;advisors159 classificados. Revisão de código
Codex no23b4a2a concluiu sem novos achados relevantes. A solicitação específica
de segurança produziu outro recibo de Code Review;security_review permaneceu
sem estado separado. Não declarar auditoria de segurança especializada concluída.

First-use falhou211/212:WebKit,recurrences.spec.ts:57,LF-02,C06. Log mostra
locator.fill esperando Novo valor devido confirmado após clique em Confirmar
devido,timeout individual90s;sem causa de produto demonstrada. Artefato Auth
de erro não foi enviado por política de privacidade;log e SHA preservados em
.supabase/m5-ci-private ignorado. Coletor anterior era ativado somente no C05,
portanto não forneceu estado do host na falha C06. Não houve rerun desse job.

Uma reprodução local original WebKit passou1/1 (12.281s),sem instrumentação.
O coletor existente foi estendido por enumC05/C06,sem sleeps/mudança de estado,
com as mesmas listas sanitizadas e captura antes do teardown. A etapa C06
agora verifica ausência prévia de diálogo,título/foco/campo do diálogo correto
antes do preenchimento;todos os asserts financeiros LF-02 foram preservados.
Não foi alterado SessionDecisionHost,formulário ou regra de produto para
compensar uma causa desconhecida.4/4dirigidos C05/C06 Chromium/WebKit passaram
em31.633s;os quatro JSONs privados comprovaram host suportado,cliques nas duas
fases e comando/campo correto,sem pageerror. Tipagem e lint passaram.

Esta é melhoria de observabilidade/asserts,não correção causal da intermitência.
Novo SHA instrumentado requer CI próprio;se falhar,o diagnóstico sanitizado
deve orientar a próxima ação,sem ciclos de rerun para buscar verde.

PR https://github.com/viniciusfs-seno/financeiro/pull/23 publicado como Draft,
base519f43a,primeiro HEAD f0c83c4,CI42554808271. A revisão de código Codex nesse
SHA concluiu com dois P2 adicionais;isso não altera a procedência dos sete P2
locais anteriores nem constitui aprovação de uma revisão de segurança separada.

### CR-M5-01/P2 — convite revogado ressurgia no restore

Discussão4509131613. Overlay v1 continha somente participantes e exportações.
Convite pending no backup e revogado depois voltava a aceitar seu token. Nova
regressão antes falhou com M5_RESTORED_INVITATION_ACCEPTED em23.997s,por chamada
real ao gate e à RPC dentro do PostgreSQL isolado,sem imprimir token ou payload.

Correção somente no script:overlay v2 inclui IDs de convites revogados e de
credenciais vinculadas a participantes revogados,em snapshot repeatable-read
único. Aplicação fecha esses convites antes de acesso;idempotência compara
participantes,exportações e convites. Overlay v1 é recusado explicitamente,
sem conversão silenciosa;arquivo antigo não é apagado. Capturar overlay novo é
operação explícita local. Nenhum token em claro é acrescentado ao overlay.
Depois,a regressão passou com dois tokens antigos recusados,revogação direta
e reemissão,piloto habilitado no snapshot. Probes de negação são fixos,limitados
ao sandbox e não aceitam SQL arbitrário;transações de prova são revertidas.

### CR-M5-02/P2 — participante ausente descartava revogação

Discussão4509131617. Identidade já estava no backup,mas adesão e revogação
ocorreram depois. UPDATE não encontrava participante e o gate disabled do
harness voltava a permitir acesso. Antes,a regressão falhou em23.017s com
M5_RESTORED_ACCESS_REVIVED,com sessão nova no banco restaurado.

Correção mínima fail-closed:se a identidade existe no backup,mas não há o
participante necessário à revogação,o restore termina com
M5_RESTORE_REVOCATION_TARGET_MISSING. Não fabrica convite/tombstone,não muda
schema,não descarta o fato nem declara recuperação concluída. Sandbox sem
rede/portas é limpo no finally;nenhuma operação é feita no banco fonte.
Recuperar esse ordenamento com êxito exigirá procedimento administrativo
específico antes de uso operacional. Identidades posteriores ao backup não
são recriadas implicitamente. Verificação de gate também cobre participantes
já revogados no snapshot,não somente os anteriormente ativos.

Depois:3/3restore-live em69.336s,sem falhas/skips,incluindo a prova anterior
de catálogo/saldos/replay/overlay,os dois tokens e a recusa explícita. Lint e
diff-check aprovados. Nenhuma migration,writer,RPC ou componente foi alterado;
61migrations e55incorporadas intactas. Esses testes não são uma nova Auth/SQL
integral local. CI e revisão do novo SHA corretivo precisam de evidências próprias.

## Publicação autorizada — preflight de09/11/2026

A autorização posterior permite publicar somente feat/s5-beta-local como um
único Draft,acompanhar CI e solicitar Codex. Não permite Ready,merge,auto-merge,
deploy,serviços pagos,banco hospedado,eliminação real ou abertura do beta.
Entrada2ddcdd3 e main519f43a confirmadas;sem branch/PR M5 concorrente.
As61migrations estão no Git,55incorporadas e3originais M5 intactas por hashes;
diff e artefatos inspecionados,sem credenciais/backups/chaves/logs privados
rastreados. Commit2ddcdd3 é exclusivamente documental.

O workflow anterior NÃO executava scripts/tests/m5-restore-live.test.mjs:
test:db cobre apenas supabase/tests/*.test.mjs. Foi acrescentada uma etapa
explícita após SQL/API,no database,com teto próprio de3min e sem ampliar os
20min do job. Destino recebe limites1GiB/2CPU/256PIDs/tmpfs512MiB,sem rede,
portas ou volume fonte. Cleanup always recusa contexto fora de runner GitHub
hospedado Linux,confere workspace/nome/label/rede/mounts e remove somente os
containers temporários e arquivos UUID cifrados/chaves do diretório previsto.
Não há upload de artefatos no database. Descarte do runner é proteção adicional
em encerramento forçado,não uma promessa de apagamento físico absoluto.

Validação proporcional:lint/sintaxe dos scripts,diff-check e recusa do cleanup
na estação local aprovados;restore com os limites novos passou1/1 em25.228s
(18.782s restore),61migrations/68tabelas/18Auth,zero sessões,catálogo/saldos iguais,
replay e overlay de revogação aprovados. Stack parada,volume e64capturas
preservados. Não foi repetida a integral financeira porque nenhum writer,
RPC ou migration foi alterado nesta preparação. CI remoto e revisão precisam
de evidência própria no SHA publicado.

Consulta de plugins não expôs integração específica de revisão de segurança
conectada;isso não equivale a parecer favorável. A solicitação Codex terá foco
explícito em B17/B18/B19 e será registrada separadamente de uma eventual análise
de segurança especializada.

## Base, autoridade e método

Entrada `3a1d797e3174e89f506473761b2771662df0caf0`,branch
`feat/s5-beta-local`,main incorporada `519f43a84fe167f5b1d477d74854f30ecb069640`.
Árvore limpa na entrada;12commits originais preservados. Autorização posterior
permite auditar,corrigir defeitos demonstrados,testar/documentar/commitar somente
localmente. Não permite push/PR,merge,deploy,infra hospedada,pagos,e-mail real,
terceiros,dados financeiros reais,eliminação/expurgo irreversível ou beta.

Foram lidos contrato,relatório,inventário,runbook,critérios,documento operacional
e alterações contra main. Evidências de224domínio/521SQL/197componentes/210Auth
e35Demo+skip são históricas do runtime d89d05d,não aprovação desta auditoria.
fb79f73 ampliou só teste;3a1d797 só encerrou documentação. CI42481570087 é M4,
não CI M5. Não foi iniciada nova auditoria financeira S0–M4.

Prioridade:autorizações e caminhos HTTP alternativos,consistência/completude,
lock real do hook,recuperação de direitos,limites do codec e equivalência de
privilégios restaurados. Hipóteses foram testadas com dados sintéticos;nenhuma
correção financeira especulativa. Não há prova universal de ausência de defeitos.

## Achados reproduzidos e correções

### AM5-01 — P2: deadlock de aceitação pelo hook pre-request

O hook adquiria lock compartilhado por identidade e a RPC de aceitação
adquiria capacidade global,depois lock exclusivo da mesma identidade. Duas
sessões já no hook mantinham shared;uma esperava upgrade e a outra capacidade.
O teste anterior de concorrência pulava o hook e não reproduzia o caminho HTTP.

Nova regressão segura retém capacidade numa terceira conexão,inicia duas
transações com request.path de aceitação,executa hook e RPC e comprova ambas
esperando em pg_stat_activity antes de soltar o holder. Antes:1/1falhou,uma
aceitação e `40P01` na outra. Depois:1/1passou,uma aceitação e um replay.

Migration aditiva `20261109001455_m5_audit_admission_lock_order.sql` redefine
somente m5_request_gate:aceitação obtém capacidade e exclusive actor desde o
hook;demais chamadas mantêm shared. Não há upgrade shared→exclusive concorrente.
Grants,search_path vazio,limite8s e verificação pós-espera permanecem.

### AM5-02 — P2: captura retornava backup que o próprio restore recusava

openBackup recusava envelope acima100MiB,mas sealBackup não limitava a saída.
Reprodução em memória,sem gravar dados:58MiB de entrada geraram108.120.164bytes
e retorno de sucesso do seal;open recusou BACKUP_INTEGRITY_FAILURE. pg_dump
permitia até80MiB via maxBuffer,portanto o caminho era alcançável na ferramenta.

Correção em codec:até16arquivos,nomes até128caracteres e55MiB agregados antes
de codificar,cifragem existente AES-256-GCM preservada,limite final100MiB
verificado. Falha explícita BACKUP_RESOURCE_LIMIT,sem afirmar backup completo.
Capture cifra e valida limite antes de gravar chave/arquivo. Não aumenta limite
do restore nem diminui asserts. Nova regressão recusa58MiB antes de produzir
pacote;roundtrips,corrupção,chave errada e truncamento continuam cobertos.

O teto55MiB é orçamento técnico local conservador para expansão base64 dupla,
não limite operacional aprovado de um beta. Não resolve crescimento ilimitado.

### AM5-03 — P2 de validação: manifesto inconsistente era aceito

verifyExportPackage só conferia paths,conjunto de arquivos e hashes;não
conferia contagens,identidade versus source ou igualdade dos fatos CSV/JSONL.
Nova regressão antes falhou por aceitar descriptor.rows=999. Também cobre
actor diferente e CSV divergente com hash atualizado. Não houve demonstração
de exportação de B pela RPC nem de adulteração da resposta autenticada em rede.
O defeito era a falsa validação de consistência de um pacote recebido.

Correção:reconstrói independentemente o container esperado a partir dos JSONL
canônicos e source,validando escopo/identity/centavos/rows e comparando todo o
manifesto e CSV.7/7testes de exportação passaram. Hash continua sem autenticidade:
quem reescreve todos os fatos e manifesto de maneira coerente pode recalculá-lo.

### AM5-04 — P2 de privacidade: histórico aceito seguia e-mail reciclado

m5_security_metadata selecionava convites pelo e-mail atual de auth.users.
Reprodução:convite aceito por A;A troca endereço;B recebe endereço antigo.
Antes,B recebe id/estado/datas daquele convite e A perde seu histórico. Teste
falhou com convite alheio presente. Não houve acesso demonstrado às finanças de A.

Migration aditiva `20261109001942_m5_audit_invitation_identity.sql`:convite
aceito pertence a accepted_by;convite ainda sem identidade aceita continua
endereçado ao e-mail atual. A preserva histórico aceito,B não o recebe. Depois
1/1passou. Token/hash de convite continua ausente de exportação;ACL privada
explicitamente revogada,não houve novo endpoint.

### AM5-05 — P2 de recuperação: arquivo indisponível aprisionava a UI

Após recibo confirmado,get devolvendo42501/PRIVACY_PACKAGE_UNAVAILABLE
(expirado/revogado) era tratado como resultado incerto para sempre. Escopo
ficava bloqueado e o único caminho era replay de um arquivo irrecuperável.
Componente antes:4passaram/1falhou no assert de liberação do escopo.

Correção mínima em Privacy:apenas após recibo confirmado e o erro terminal
específico,preserva protocolo,informa indisponibilidade,limpa proteção e exige
nova escolha explícita. Não cria UUID/pedido automaticamente. Falha de rede,
reauth ou recusa posterior sem recibo continuam preservando pedido original.
Componente depois:5/5passaram. Browser adicional comprova expiração real por
SQL antes do get,teclado,ausência de novo pedido automático,320px e nova decisão.

## Revisão correlata e endurecimento

### AM5-07 — P2: histórico JSONB legítimo impedia exportação completa

Uma série criada pelo C01 público produz imagens históricas JSONB que contêm
campos monetários numéricos. O exportador convertia bigint/numeric apenas nas
colunas relacionais externas;os números internos chegavam ao navegador como
Number e o empacotador recusava INVALID_EXPORT_MONEY. Reproduzido tanto com
fixture existente,sem imprimir dados,quanto com série nova pelo writer legítimo.
Regressão antes:1/1falhou. Isso não foi falha de autorização nem escrita de
dinheiro;era incompletude funcional do transporte,antes oculta por exportar
fixtures sem histórico preenchido nesses módulos.

Migration `20261109005756_m5_audit_lossless_json_exports.sql` redefine somente
exportação/get e acrescenta helper privado sem grants cliente. Formato fonte
e container v2:colunas json/jsonb viram texto JSON PostgreSQL exato,com
dataset_schema contendo tipo e codificação por coluna. Não se usa JSON.parse
nos documentos internos,nem Number para os seus tokens monetários. JSONL e
CSV contêm os mesmos textos;centavos relacionais continuam strings canônicas.
SQLNULL continua null externo e JSONnull vira documento textual `null`.

O helper valida no PostgreSQL e recusa nomes de credenciais em documentos
aninhados antes de retornar texto;erro genérico,sem corpo sensível. Teste
com9007199254740993 conserva os dígitos exatos;campos access_token/refresh_token
aninhados são recusados. A validação monetária não é relaxada para dados;
somente os descritores de schema,_minor como nome de coluna,não são valores
monetários. O verificador v2 reconstrói CSV e manifesto a partir dos JSONL.

Snapshots v1 são preservados,mas get export devolve erro explícito
PRIVACY_PACKAGE_LEGACY_FORMAT. Não são reescritos,apagados ou recapturados no
mesmo UUID. Replay conserva o protocolo original;uma exportação v2 exige
nova escolha explícita e outra data-base. A UI trata esse resultado confirmado
como indisponibilidade terminal de formato,sem aprisionar pedido incerto.
Artefatos v1 locais permanecem guardados,não passam a ser v2 por declaração.

Após correção:14/14SQL de privacidade,8/8domínio de exportação e8/8Auth M5
dirigidos. A jornada de exportação em ambos browsers agora cria histórico C01
real antes de baixar e verificar114arquivos. A primeira Auth integral foi
interrompida após179testes aprovados quando o P2 foi descoberto;não conta como
integral aprovada. A nova integral será atribuída às fontes corretivas finais.

### AM5-08 — P2: restore não preservava owner/ACL do próprio banco

A comparação anterior omitia pg_database. A origem é de postgres,enquanto
initdb criava o banco sandbox como supabase_admin;dump/restore sem criação
do banco não restaurava esse vínculo nem a ACL. A nova comparação falhou
com diferença owner/acl do banco. pg_database_owner depende desse vínculo,
portanto igualdade de ACL de tabelas/funções não provava privilégios equivalentes.

Correção:pg_dump --create e pg_restore --create --clean pela conexão template1
somente no sandbox recém-criado,sem rede/portas/volume fonte. Roles continuam
restauradas antes do banco. Inventory v3 exige registro de segurança do banco;
v2 antigo é recusado antes de iniciar restore,não apagado ou sobrescrito.
As regras de cifra externas continuam versão1. Não houve operação destrutiva
no banco de origem ou recurso de produção.

Depois:restore61/68aprovado,owner/ACL/catálogo iguais,18tabelas Auth persistentes
também comparadas por hash,zero sessões,anônimo negado,replay sem duplicação e
overlay idempotente de revogação. O ensaio final com corpus financeiro completo
será registrado após a integral SQL. Há verificações adicionais de equilíbrio
por entrada e referências do diário;nenhum writer financeiro foi alterado.

### B17 e exclusão

Escopo por owner,negação de compartilhamento,catálogo de59tabelas base e
classificação explícita das novas. Snapshot STABLE único sob COMMIT concorrente,
centavos bigint/numeric convertidos em texto,limites de linhas/tamanho que
recusam o todo. Coluna/tabela nova desconhecida recusa. Datas civis permanecem
strings do PostgreSQL;captured_at é instante,financial_date_basis explica que
saldos são derivados e não acrescenta lançamento sintético.

Há57datasets,9exclusões justificadas,protocolos próprios sem snapshots
recursivos e projeção própria de identidade/admissão. Dataset técnico omitido
não autoriza omitir futuro schema automaticamente. Metadados de protocolos e
convites fora do orçamento principal podem crescer:riscoP3,sem truncamento
silencioso demonstrado nesta revisão.

HTTP negativo ampliado:JWT com sub adulterado e assinatura antiga401;B não
baixa protocolo de A;canal de direitos não libera outras RPCs;kind destrutivo
é recusado;arquivo expirado é negado no momento do get;no-store presente.
AMR vem de JWT verificado e sessão existente,sem parâmetro cliente de reauth.
Trocar metadados editáveis não é fonte de autoridade. SQL local com claims
configurados é fixture de teste,não modelo de confiança do navegador.

Simulação não tem parâmetro destrutivo,executor de exclusão,bypass ou DELETE
financeiro. Conta pessoal e espaço têm escopos distintos no protocolo. As
contagens ajudam a inspecionar dependências,mas NÃO provam um algoritmo de
eliminação referencial completa. Execução futura depende de auditoria própria
de autoria,compartilhamento,diário,concurrency,pedidos incertos e backups.

### B18 e privilégios indiretos

Cifragem autenticada,chave aleatória32bytes,nonce12bytes,AAD versionada e
tag16bytes;hashes internos de cada arquivo,nomes lógicos sem path traversal,
limite de abertura100MiB. Não há KDF de senha:não se aceita senha humana como
chave. Chave separada junto ao backup no mesmo host é somente custódia local;
ACL Windows/rotação/cópia externa/recuperação de chave continuam pendentes.

Restore usa imagem local por ID,sem pull,networknone,sem portas,sem volume
fonte,mount tmpfs,usuário postgres,cap-dropALL e no-new-privileges. Cleanup
confere label,nome e rede e remove somente o sandbox. Nenhuma configuração
de URL/host remoto é aceita. Dados claros permanecem em memória/tmpfs do
ensaio;isso não promete apagamento físico absoluto de RAM/swap/disco do SO.

Comparação anterior de ACL cobria tabelas/funções/policies/constraints,mas não
caminhos indiretos por schemas/roles. EndurecimentoP3 inclui ACL dos schemas,
atributos de roles,membership com admin/inherit/set options e triggers não
internos. Teste negativo concedendo schema USAGE ou authenticated→anon dentro
de transação revertida altera fingerprint nos dois casos. Não há relaxamento
de comparação efetiva ou wildcard de privilégios.

Primeiro ensaio ampliado recusou diferença na ACL public. Diagnóstico mostrou
mesmos grants em ordem diferente de collation;ordenação C explícita nos arrays
normaliza apenas a ordem,preserva grants e grantors adicionais. Restore voltou
a passar. Nenhum privilégio da origem foi alterado para satisfazer o teste.

Dump PostgreSQL não é backup automático de Storage,SMTP,configuração externa,
chaves ou fornecedor. Nesta base não há upload de arquivos de aplicação.
Sessões/transitórios Auth são excluídos;overlay cifrado ligado ao backup
reaplica revogações antes de abrir acesso. Ensaio não mede RPO operacional24h
nem comprova RTO48h de incidente real. Exclusão física permanece ausente.

### B19, controles e limites

Piloto disabled por padrão é compatibilidade do harness,não configuração de
terceiros. Auth local desabilita cadastro público;identidade válida não é
admissão. Convite exige email confirmado exato,token256bits,validade e sessão.
Capacidade/replay/revogação foram verificados com locks reais e rollback.
Mudança de e-mail não move participante financeiro:chave é user_id.

Limites nativos Auth e capacidade são controles no servidor. Não foi
demonstrada política completa de throttling de chamadas PostgREST por
participante/IP;tokens de alta entropia não substituem defesa operacional de
abuso. P3 e gate explícito antes de internet. Não é motivo para criar rate
limit especulativo ou alterar contratos nesta auditoria local.

Controles administrativos são invoker/private,sem EXECUTE/DML para clientes;
SQL parâmetros fechados e sem SQL dinâmico dirigido pelo cliente. Receipts
e eventos de incidentes imutáveis,estado/revisão/replay,hold obrigatório e
legal_review_approved=false. Não existe executor destrutivo de retenção.
Suspensão é decisão explícita e não presume cancelar COMMIT financeiro.

Privacidade jurídica continua proposta:fontes oficiais da ANPD foram
reconsultadas em08/11/2026. Registros formais não seguem janela14dias de logs;
aplicabilidade,prazos e responsáveis requerem revisão jurídica antes de dados
reais. Não se presume dispensa por beta entre amigos.

### AM5-06 — P3 corrigido: encerramento SMTP sem resposta

O cliente local tratava error/timeout mas não close sem erro. Um servidor de
loopback que encerra imediatamente cancela o timer TCP e deixava a Promise
pendente. Regressão nova atingiu seu limite de1s;processo diagnóstico foi
interrompido,sem iniciar repetição cega. Correção faz close rejeitar explicitamente
LOCAL_MAIL_CLOSED;3/3testes passaram,incluindo entrega normal e recusas.
Exercício completo de recuperação local foi reexecutado depois,com sucesso,
duas mensagens somente em memória,senha antiga negada e JWTs revogados negados.

### Observabilidade do novo teste de expiração

Primeira fixture interceptava get via page.route. Chromium passou;WebKit ficou
em busy após recibo e sem alerta. Consulta sanitizada do protocolo mostrou
validade86400segundos:expiração controlada não havia sido aplicada. A fixture
não demonstrou o cenário financeiro pretendido. Foi substituída por trigger
SQL temporário e limitado ao ator sintético de teste,antes do INSERT;SW e rede
reais preservados. O trigger é removido antes de nova decisão e no finally,
sem alterar writers/triggers históricos ou migrations.

Com a pré-condição corrigida,WebKit comprovou expiração,liberação do escopo e
acessibilidade,mas a segunda exportação legítima ultrapassou o assert novo de
5s. Prontidão mudou para o mesmo clique/download real da jornada já existente,
sem alterar timeout individual/global,sem sleep,retry ou reduzir asserts.
Medição sanitizada:437ms Chromium/5681ms WebKit até download;recorte2/2passou.
Isso explica a inadequação do limite novo,não identifica causa universal de
latência WebKit nem resolve a instabilidade histórica.

A primeira execução desse recorte foi iniciada junto ao ensaio de restore,
um desvio de sequenciamento da auditoria. O ensaio passou e a falha do recorte
foi inspecionada;as execuções posteriores foram sequenciais. Não usar a primeira
execução concorrente como evidência de performance isolada.

## Validação intermediária — anterior ao formato v2 e ao catálogo ampliado

Fontes corretivas:4ff7107 (SQL/identidade),1ebb65f (backup/catálogo),8871dc3
(verificação de pacote),aeb2da1 (UI),4a5e89f (SMTP),eacbd30 (catálogo/hook/anon)
e2d538e8 (fixture SQL/browser). Banco protegido PG17.11,Node24.22.1,somente
dados sintéticos. Não reatribuir uma integral iniciada antes de um endurecimento
isolado do script de ensaio sem registrar as provas adicionais.

- Instalação limpa60migrations aprovada;55históricas não editadas.
- Upgrade populado55→60,SQL/HTTP/concorrência/privacidade dirigidos:35/35.
- Restore60migrations/68tabelas:1/1,15.759s de restore,20.064s teste completo;
  catálogo/saldos iguais,incluindo roleconfig do hook,zero sessões,anônimo
  negado,isolamento e replay,overlay idempotente. Teste de sensibilidade ao
  grant indireto/configuração ampliado foi repetido separadamente1/1.
- Domínio225/225,componentes198/198;Privacy5/5 após novo caso UI.
- SQL/API525/525,sem falhas/skips,610.720s;SQL e testes financeiros congelados
  em8871dc3. Alterações posteriores foram UI,SMTP e endurecimento adicional
  do ensaio/catálogo,testados separadamente. Esse checkpoint foi posteriormente
  sucedido pela correção SQL AM5-07;writers financeiros permaneceram intactos.
- SQL S0,lint,build/bundle e recuperação local aprovados. Advisors159:
  78FKs sem índice,13unused_index,68authenticated_definer;mesmas5assinaturas
  M5 já classificadas,sem exceção nova ou relaxamento do harness.
- A primeira Auth integral212 foi interrompida após179 aprovações quando
  AM5-07 foi identificado. Não foi uma integral aprovada;as provas finais
  abaixo substituem esse checkpoint,sem apagar seu histórico.

Checkpoint final de regressão:runtime `49d243e0d31b1c5c942cff0a023d5bb05d3d8770`,
com `e1c380b` (formato v2),`c32c1be` (banco/identidade),`e3aa634` (EOF SQL) e
`49d243e` (verificação de diário). Instalação limpa61 e dirigidos38/38 passaram.
A integral final e as jornadas de navegador estão consolidadas abaixo. Fontes
de produto/teste estão congeladas;somente documentação durante as integrais.

Nenhum resultado local autoriza publicação,infraestrutura,eliminação ou convites.

## Fechamento final da auditoria local

Runtime/testes congelados em `49d243e0d31b1c5c942cff0a023d5bb05d3d8770`; commits posteriores deste fechamento
são exclusivamente documentais. Node24.22.1,PostgreSQL17.11,projeto protegido
financeiro-s0-test e identidades sintéticas. Resultados abaixo foram executados
nessas fontes; nenhuma integral histórica foi reatribuída.

|Verificação final|Resultado observado|
|---|---|
|Instalação limpa|61migrations;55incorporadas e3M5originais intactas por hashes|
|Upgrade populado e dirigidos M5|38/38;55→61|
|SQL/API integral|528/528,zero falhas/skips;809.775s de testes,812.288s do comando|
|Check/domínio|226/226;lint e tipagem de domínio aprovados|
|Componentes|199/199,32arquivos|
|Build autenticado/tipagem/bundle|Aprovados|
|SQL S0/lint|Aprovados|
|Advisors|158:78FKs sem índice,12índices sem uso observado,68definers autenticadas|
|Restore final populado|1/1;22.609s restore,28.131s teste;61migrations/68tabelas/18Auth persistentes|
|Auth integral Chromium/WebKit|212/212,sem skips|
|Demo/PWA Chromium/WebKit|35aprovados+1skip histórico;nenhum novo skip|
|SMTP loopback|3/3;recuperação de identidade sintética aprovada|
|Integridade|64capturas preservadas;nenhum writer histórico alterado|

Tempos dos comandos finais,em segundos:

- check: 41.876;exit0.
- web:test: 33.779;exit0.
- web:local:build: 35.497;exit0.
- test:db: 812.288;exit0.
- test:sql: 0.663;exit0.
- db:lint: 1.217;exit0.
- db:advisors: 0.788;exit0.
- web:e2e:auth: 1360.297;exit0.
- web:build: 38.162;exit0.
- web:e2e: 101.691;exit0.

Advisors variam com uso de índices nas fixtures;160da implementação,159do
checkpoint intermediário e158finais não são uma redução de superfície comprovada.
As68definers incluem5assinaturas M5 já revisadas:request/get/revoke de pacote,
aceitação e hook. Elas exigem identidade,escopo e estado no servidor;grants
privados continuam negados e search_path explícito. Nenhuma exceção genérica
foi adicionada. O harness apenas ganhou migration up --local e as cinco
assinaturas exatas;proteções de destino/portas/container permanecem.

Sete P2 e um P3 corrigidos,com reproduções e regressões acima;nenhum P1
demonstrado ou P1/P2 conhecido pendente nesta auditoria. Isso não prova ausência
universal de defeitos nem constitui homologação financeira de uso real.

|Gate|Estado|Fundamento/limite|
|---|---|---|
|A—Git e migrations|APROVADO|61totais,6M5aditivas,55históricas intactas,commits locais|
|B—Exportação|APROVADO COM RESSALVAS|v2,identidade/snapshot/completude;limites explícitos e legado recusado|
|C—Exclusão simulada|APROVADO|protocolo não destrutivo;executor irreversível ausente|
|D—Backup/restore|APROVADO COM RESSALVAS|ensaio sintético isolado;custódia externa e RPO/RTO pendentes|
|E—Identidade/convites|APROVADO COM RESSALVAS|loopback/revogação HTTP;operação externa e abuso exigem gate|
|F—Controles/privacidade|APROVADO COM RESSALVAS|sem expurgo;revisão jurídica e retenção operacional pendentes|
|G—Visual/PWA/acessibilidade|APROVADO COM RESSALVAS|SW real e automação;dispositivos/leitores físicos pendentes|
|H—Preservação financeira|APROVADO|writers e55migrations incorporadas intactos;regressões verdes|
|I—Regressão local|APROVADO|integrais finais e restore no runtime identificado|
|J—Prontidão Draft|APROVADO COM RESSALVAS|apta à decisão posterior do proprietário;publicação não autorizada|

Riscos P3:volume de snapshots/histórico sem expurgo,limites8MiB/30mil linhas/
10mil por dataset,backup55MiB/16arquivos,quota/memória,custódia de chave no
mesmo host e ACL Windows,rate limit operacional não homologado. Gate de
admissão cobre PostgREST,não substitui controles Storage/Realtime/adminSQL.
Piloto disabled preserva fixtures e nunca deve ser usado como modo para terceiros.
Pedidos sensíveis continuam em memória;fechamento forçado pode perder UUID/payload.
Instabilidade WebKit histórica permanece sem correção causal demonstrada.
AT-01/AT-06,escala e87critérios históricos S4-A não recebem homologação universal.

Eliminação real,infraestrutura/implantação e início dos convites exigem decisões
independentes. Revisão jurídica,homologação física,SMTP externo e proteção
offsite continuam pendentes. Nenhum push,PR,merge,deploy,serviço pago,dado real
ou convite a terceiro foi realizado. Stack parada ao final pelo harness,volume
preservado.
