# M5 — implementação local controlada para preparação de beta

## Revisão remota PR23 — correções adicionais

CI42555900501 no23b4a2a:core/database/web success;226domínio,528SQL/API,
restore3/3,199componentes e35Demo/PWA+skip histórico. Auth211/212,timeout
WebKit no campo C06 da jornada LF-02;causa inconclusiva. Codex de código
sem novos achados nesse SHA;revisão especializada de segurança sem estado
separado confirmado. Diagnóstico local1/1original e4/4C05/C06com coletor
passaram,sem provar correção causal. Novo commit modifica só observabilidade
do teste/asserts e documentação;produto/migrations/writers intactos.

Draft https://github.com/viniciusfs-seno/financeiro/pull/23,primeiro SHA f0c83c4.
Codex identificou CR-M5-01/02,P2 de revogação de convites e participante ausente
após backup. Ambos foram reproduzidos em restore PostgreSQL real e corrigidos
somente em scripts:overlay v2 completo e recusa explícita se não é possível
reaplicar revogação. Não houve migration ou writer alterado.3/3restore-live
passaram em69.336s;detalhes antes/depois na auditoria e limite no runbook.
Sete P2 locais e dois remotos permanecem evidências distintas. CI e revisões
do SHA corretivo precisam concluir;Draft não autoriza merge ou implantação.

## Publicação Draft autorizada —09/11/2026

Preflight sobre2ddcdd3 confirmou main519f43a,árvore limpa e61migrations,55históricas
intactas,sem PR/branch M5 concorrente. Publicação exclusivamente Draft autorizada;
Ready,merge,deploy,beta e eliminação real permanecem proibidos.
O database ganha etapa explícita de restore sintético isolado e cleanup privado,
sem upload ou ampliação de timeouts existentes. Ensaio local dos limites de
recursos passou1/1 (25.228s),sem alteração SQL/writers. Resultados da auditoria
abaixo continuam históricos aplicáveis às fontes inalteradas;CI e revisão do
SHA publicado serão registrados com evidências próprias.

## Auditoria posterior — fechamento local

Histórico abaixo preservado. [Auditoria independente](S5_AUDITORIA_INDEPENDENTE.md)
registra sete P2 reproduzidos/corrigidos e um P3 SMTP:admissão concorrente,
backup não restaurável,verificação de pacote,histórico de convite por identidade,
UI após recusa terminal,JSON histórico sem perda e owner/ACL do banco restaurado.

Runtime final `49d243e0d31b1c5c942cff0a023d5bb05d3d8770`;61migrations,55incorporadas e3M5originais intactas.
Novas provas:528SQL/API,226domínio,199componentes,212Auth,35Demo/PWA+1skip
histórico;38dirigidos/upgrade55→61 e restore61/68/18Auth aprovados.
Check,tipagem,build,bundle,SQL S0 e lint aprovados;advisors158classificados.
Tempos,gates e limites estão na auditoria. Nenhuma publicação,beta ou eliminação
real autorizada;homologação física/jurídica e operação externa permanecem pendentes.

## Autoridade, base e estado

Base incorporada `519f43a84fe167f5b1d477d74854f30ecb069640` (PR22/M4).
CI pós-merge42481570087 consultado nesta implementação: core,database,web,
first-use success nesse SHA. Não é CI da M5. Branch única `feat/s5-beta-local`,
nenhum push/PR/merge/deploy ou serviço externo provisionado.

M5-01–08 foram aprovadas expressamente com restrições; [contrato local](S5_CONTRATO_BETA_LOCAL.md).
Eliminação irreversível,implantação e início de convites NÃO foram aprovados.
Runtime final integrado desta rodada: `d89d05d`; commits posteriores somente
de teste/documentação devem ser identificados sem reatribuir os testes a código
diferente. `fb79f73` amplia somente a prova de upgrade,executada separadamente
com sucesso; não muda o runtime aprovado pela integral.

## Entrega e checkpoints

|Checkpoint|Implementado localmente|Limite de conclusão|
|---|---|---|
|C0|Contratos,inventário59tabelas incorporadas,classificação de dados,gates e runbook|Não substitui revisão jurídica nem aprovação operacional|
|C1|Exportação pessoal/espaço próprio,snapshot único,JSONL/CSV,manifesto/hash,reauth,protocolo,replay,expiração/revogação,UI em Ajustes|Falha fechada por volume/schema; compartilhado recusado; sem arquivo original de importação|
|C2|Solicitação autenticada,contagens de dependências,estado simulado,protocolo e comprovação de ausência de exclusão|Executor destrutivo deliberadamente ausente; inventário não é auditoria conclusiva de eliminação|
|C3|Backup cifrado e restauração isolada real,saldos/catálogo/RLS,recibos e overlay de revogação|Sintético/local; chave e backup no mesmo host não são proteção operacional suficiente|
|C4|Convite de uso único,capacidade5,concorrência,identidade confirmada,SMTP loopback,recuperação Auth local,revogação efetiva na Data API|Sem entrega externa,terceiros,UI operacional de recuperação ou configuração definitiva de internet|
|C5|Contratos de logs,controles privados de incidente/retenção/suspensão,regressões SQL/domínio/componentes/browser|Homologação física,abuso operacional e auditoria independente permanecem gates posteriores|

## Arquitetura efetivamente implementada

Três migrations aditivas,total58,sem alteração das55incorporadas:

1. `20261108130830_m5_privacy_snapshot.sql`: catálogo fechado,protocolos e
   snapshots privados;3RPCs de privacidade com autorização e reautenticação.
2. `20261108132800_m5_local_admission.sql`: convites,participantes,controle
   local e gate transacional PostgREST;1RPC de aceitação e hook pre-request.
3. `20261108141943_m5_operational_controls.sql`: retenção configurável sem
   expurgo,incidentes e eventos imutáveis,recibos e suspensão revisada.

São68tabelas de aplicação no ensaio final. Catálogo de exportação classifica
explicitamente59tabelas incorporadas e7metadados novos:57datasets exportáveis
e9exclusões justificadas. As duas outras estruturas M5 são o próprio catálogo
e o armazenamento dos snapshots/protocolos; este último é projetado sem
exportar recursivamente corpos antigos. Identidade e admissão próprias são
projeções explícitas; sessions,tokens,senhas e hashes de convite não entram.

As funções administrativas ficam em private,sem EXECUTE para anon,
authenticated ou service_role. Não há chave administrativa no frontend.
Wrappers públicos possuem search_path vazio e limite8s; autorização por
identidade/escopo,sessão existente e prova AMR assinada pelo Auth quando sensível.
Owner técnico/BYPASSRLS não substitui essas verificações. DML cliente fechado,
RLS defensiva e grants explícitos. Não houve alteração de writers S0–S3.

## Exportação e canal de direitos

Uma avaliação STABLE usa um único snapshot PostgreSQL entre datasets. Catálogo
de colunas/tipos detecta drift. Limites10.000linhas/tabela,30.000totais/8MiB
recusam pacote inteiro,sem rotular truncamento como completo. Dinheiro e tipos
inteiros largos são strings exatas. CSV neutraliza fórmulas inclusive prefixos
de whitespace. Manifesto contém escopo,versão,fusos,contagens e hashes dos bytes
UTF-8; exportação não é backup nem assinatura digital.

UUID e payload de pedido incerto permanecem em memória,com replay explícito;
falha de download após recibo não gera pedido substituto. No-store na Data API,
download por Blob privado e testes SW real; nada persistido em localStorage,
sessionStorage ou URLs. Fechamento forçado pode perder recuperação de sessão.
Revogação do protocolo bloqueia novo download,mas não apaga cópia já baixada.

**IM5-01/P2 encontrado durante integração:** o gate de revogação inicialmente
impedia também os direitos do titular. Reproduzido por resposta403 ao pedido
próprio após revogar. Correção `7a9470d`: nova sessão posterior à revogação,
reautenticada,acessa exclusivamente request/get/revoke de privacidade; finanças
continuam403 e o JWT anterior permanece negado. UI apresenta canal de direitos
mesmo quando o contexto financeiro foi recusado. Provas HTTP e Auth nos dois
browsers; pacote pessoal sem espaço continua válido. Isso não reativa o piloto.

## Convites, revogação e operação

Token aleatório256bits armazenado por hash; e-mail de convite exclusivamente
example.invalid. Emissão/revogação são privadas. Capacidade reserva vagas para
convites pendentes e participantes ativos; sexta vaga recusada,até após espera.
Testes reais demonstram última vaga com COMMIT/rollback e aceitação concorrente
do mesmo token,sem duplicação. Gate compartilha lock por identidade com
revogação exclusiva e relê após espera nas duas ordens de COMMIT.

Modo piloto disabled por padrão preserva fixtures legadas. Não pode ser usado
assim num beta externo. Cadastro público está desabilitado no Auth local;
provider de senha permanece habilitado para o harness. Limites Auth locais
não são proteção operacional dimensionada contra abuso na internet. O gate
protege PostgREST;não se presume proteção de Storage,Realtime,outro backend
ou SQL administrativo. Esses canais precisam de gate antes de exposição.

SMTP de captura usa loopback/porta efêmera,memória,sem relay,logs ou persistência.
Exercício local usa Auth real,recuperação com token apropriado,senha nova e
recusa da antiga; JWTs antigos e novos não recuperam finanças após revogação.
Não equivale a prova humana de posse do e-mail,entregabilidade ou recuperação
operacional de terceiros.

## Backup e restauração

Capture exige alvo protegido e identidades sintéticas. Dump e evidências usam
repeatable-read/exported snapshot. AES-256-GCM,nonce aleatório,manifesto e hashes;
nenhum dump em claro gravado em disco. Chave em arquivo separado ignorado.
Restore rejeita corrupção antes de processar e usa imagem local por ID,sem
pull,rede none,sem portas,tmpfs,usuário postgres e sem montar o volume original.
Cleanup verifica nome/label/rede e remove somente o container temporário.

Ensaio final58migrations/68tabelas: saldos e hashes lógicos iguais,catalogação
de funções/owners/grants/policies/RLS/constraints igual,zero sessões revividas,
leitura de outro usuário vazia. Recibo financeiro real reaplicado devolve o
mesmo recibo sem novos entries/lines/receipts. Overlay cifrado,vinculado ao
backup,reaplica revogação posterior,idempotente,e gate nega acesso antes de
qualquer abertura. Resultado em15.050ms de restore (teste completo16.904ms).

Durante construção,erros de grantor PG17,bootstrap role,ACL default versus
explícita e ordenação de locale foram diagnosticados e corrigidos na ferramenta,
sem alterar o catálogo financeiro de origem. Teste de overlay recusou fixture
revogada sem timestamp; fixture corrigida e constraint impede esse estado.
Não se fez retry cego,nem se ocultou diferença de privilégios.

Não há arquivo de upload da aplicação para copiar nesta base; configuração,
segredos,objetos externos e custódia de chaves têm inventário separado. Sessões
transitórias/refresh/OTP não restauram acesso. Revogação de identidade não é
eliminação de dados. Eliminação física e reaplicação após eliminação real são
gate próprio não implementado. RPO24h/RTO48h continuam metas,sem SLA provado.

## Validação integrada

Fontes finais de código/teste: `d89d05d`,Node24.22.1,PostgreSQL17.11,
Supabase somente127.0.0.1:15422/financeiro-s0-test. Evidências ignoradas em
`.supabase/m5-*.log` e respectivos metadados não devem ser publicadas.

|Verificação|Resultado observado|
|---|---|
|Instalação limpa|58migrations,sem duplicações|
|Upgrade populado|Inicial C1→admissão1/1;ampliado emfb79f73 para55→58populado:1/1,hash financeiro e ACL preservados,rollback de toda reconstrução M5|
|SQL/API integral|521/521,sem falhas/skips,796.175s|
|Domínio/check|224/224;lint e tipagem de domínio aprovados|
|Componentes|197/197,32arquivos|
|Web typecheck/build/bundle|Aprovados;chave administrativa ausente do bundle|
|PostgreSQL M5 dirigido|26/26 antes de acrescentar2provas de fronteira acesso/revogação;2/2 adicionais;incluídos na integral final|
|SMTP de captura|2/2;0destinatários externos|
|Backup codec|3/3,incluídos na integral SQL/API como testes Node|
|Restore isolado live|1/1,15.050ms restore,revogação posterior reaplicada|
|Auth integral final|210/210,sem falhas/skips,1198.115s/19,9min;Chromium105 e WebKit105|
|Demo/PWA final|35aprovados e1skip histórico,65.484s;nenhum skip novo;build demo separado aprovado|
|SQL S0/lint|Aprovados;SQL S0 em transação revertida|
|Advisors finais|160:78FKs sem índice,14unused_index,68authenticated_definer;nenhum bloqueante sob classificação exata|
|Cadastro público Auth|422/signup_disabled;0usuários criados;controle nativo confirmado no servidor local|
|Recuperação de identidade local|2mensagens SMTP em memória;senha antiga recusada;JWT original e recuperado negados após revogação|

Resultados anteriores desta implementação (513SQL/API,223domínio e dirigidos
4/4 ou6/6Auth) são históricos intermediários. Não somar testes dirigidos à
integral como provas independentes,nem atribuir CI pós-mergeM4 ao runtimeM5.

Os68avisos de authenticated_definer incluem63funções anteriores e5assinaturas
M5 explícitas:request/get/revoke_personal_privacy_package,accept_local_beta_invitation
e m5_request_gate. Revisão do harness inclui somente essas assinaturas; não
libera categoria inteira ou overloads. As78FKs sem índice são baseline anterior.
Índices sem uso dependem da estatística do banco:foram mais numerosos após
reset,portanto a diferença de totais não mede sozinha introdução de riscos.
As funções novas têm grants/search_path/identidade testados por SQL e HTTP;
avisos não são considerados seguros apenas pela contagem aceita.

## Riscos, pendências e gates

Sem P1 financeiro demonstrado. IM5-01/P2 foi corrigido e coberto. Revisão
independente desta nova implementação ainda é recomendada antes de PR.
P3: crescimento de snapshots expirados sem executor de expurgo; orçamento de
exportação,memória de download e dump; chaves no mesmo host; schema Auth e
dependências futuras; alcance PostgREST do gate; limites de abuso e retenção.

Não foram executados homologação física/Android/iOS/leitores reais,HTTPS
externo,serviços pagos,convites de terceiros,dados reais,eliminações financeiras
ou abertura do beta. Instabilidade histórica WebKit de causa inconclusiva e
limites AT-01/AT-06/escala permanecem; nenhum teste os converte em garantia universal.

[Critérios e homologação](S5_CRITERIOS_E_HOMOLOGACAO.md),
[infraestrutura,privacidade e decisões](S5_INFRA_PRIVACIDADE_E_DECISOES.md),
[runbook](S5_RUNBOOK_LOCAL.md) registram os gates restantes. Aprovação técnica,
implantação e convites exigem três decisões independentes. Publicação Draft
ainda não autorizada.

## Fechamento local e gates

Stack Financeiro parada pelo harness `db:stop`,sem apagar volume. Antes da
parada:58migrations/PG17.11,zero identidades fora de example.invalid e nenhum
cliente SQL ativo além da verificação.64capturas históricas conferidas por
hash;62regravações desta validação foram restauradas,zero diferença restante.
As55migrations incorporadas foram comparadas byte a byte com main519f43a;
nenhuma diferença. Novas SQL UTF-8/LF/sem BOM. Sem temporários,chaves de backup,
logs Auth ou segredos versionados. Branches históricas e main preservadas.

|Gate local|Resultado|Ressalva|
|---|---|---|
|Git e migrations|APROVADO|58totais,55históricas intactas;sem publicação|
|Exportação,snapshot e direitos|APROVADO COM RESSALVAS|Limites explícitos,reauth e canal próprio;sem compartilhamento operacional|
|Exclusão|APROVADO COM RESSALVAS|Somente protocolo/simulação;executor irreversível BLOQUEADO por autorização/auditoria própria|
|Backup/restore|APROVADO COM RESSALVAS|Ensaio isolado e revogação comprovados;RPO/RTO,cópia externa e chaves operacionais pendentes|
|Convites/identidade|APROVADO COM RESSALVAS|Local sintético,JWT revogado negado;provedor,abuso e terceiros não homologados|
|RLS/ACL/concorrência|APROVADO COM RESSALVAS|Cenários reais executados;escopo PostgREST e operador técnico local|
|Regressão integrada|APROVADO|521SQL/API,224domínio,197componentes,210Auth,35Demo+skip histórico|
|Auditoria independente|RECOMENDÁVEL|Publicação Draft ainda requer autorização posterior|
|Implantação e convites reais|PENDENTE|Três decisões independentes preservadas;nenhum beta aberto|

Commits locais por responsabilidade:

- `6dd10f0`: contratos e escopo aprovado.
- `b1d11f1`: snapshot privado e simulação de exclusão.
- `aa08bc4`: backup cifrado e restore isolado.
- `b227245`: convites e gate de revogação.
- `69be20e`: logs sanitizados e decisões de retenção.
- `9279da7`: recuperação e catálogo restaurado.
- `0147a9c`: última vaga,COMMIT/rollback e contratos fechados.
- `7a9470d`: canal de direitos após revogação e provas de fronteira.
- `d0b082c`: overlay e revogação posterior ao backup.
- `d89d05d`: controles privados de incidente,retenção e suspensão;runtime validado.
- `fb79f73`: prova adicional de upgrade55→58populado,1/1;somente teste.

O commit de encerramento documental é posterior e não altera essas fontes.
Não repetir integrais pesadas por esse commit exclusivamente documental.
