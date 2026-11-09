# M5 — runbook local e limites operacionais

## Overlay após revisão remota do PR23

Overlay v2 inclui participantes,exportações e convites encerrados,com leitura
consistente. Overlay v1 é preservado,mas recusado como incompleto;gere um novo
overlay explicitamente a partir do estado sintético de recuperação autorizado.
Nunca renomeie versão ou preencha uma lista vazia para contornar a validação.

Se o erro for M5_RESTORE_REVOCATION_TARGET_MISSING,uma identidade do backup
teve adesão/revogação posterior e não existe participante restaurado que possa
receber a marca. A ferramenta recusa a recuperação e remove o sandbox;ela NÃO
abriu acesso nem concluiu restore operacional. Não ignore o erro,não habilite
o piloto e não crie convite artificial para prosseguir. A recuperação desse
ordenamento exige procedimento administrativo e auditoria específicos.

Provas de tokens antigos e gate usam somente sessões temporárias no PostgreSQL
isolado e rollback. Não há envio de e-mail,admissão real ou execução financeira.

## Formatos após auditoria independente

Exportações novas usam snapshot/pacote v2. `dataset_schema` descreve cada coluna;
bigint/numeric usam strings decimais e JSON/JSONB usam texto JSON PostgreSQL
exato (`json-document-string`). Não converter esse texto por `JSON.parse` e
reescrever números sem um parser decimal sem perda. SQL NULL permanece null;
JSON null permanece a string `null`. JSONL é canônico; CSV é conveniência
protegida contra fórmulas. Hashes verificam consistência, não autenticidade.

Snapshots de exportação v1 permanecem históricos, mas seu download é recusado
explicitamente. O protocolo e recibo antigos não mudam; uma nova exportação
exige decisão explícita, novo pedido e nova data-base. Não existe migração
silenciosa do conteúdo nem novo UUID automático. Simulações não destrutivas
continuam no formato próprio v1.

Backup usa inventário v3: inclui owner/ACL do banco e hashes das 18 tabelas
Auth persistentes. Inventários v2 são preservados, mas recusados antes do
restore. O dump com `--create` restaura por template1 somente no sandbox novo,
rotulado e sem rede. O ensaio compara catálogo, privilégios, configuração do
hook, saldos, diário balanceado, referências, replay e overlay de revogação;
sessões transitórias não são reativadas. Não usar esses comandos fora do harness.

Arquivo cifrado e chave no mesmo host não constituem proteção externa suficiente.
Custódia separada, armazenamento externo, retenção e RPO/RTO operacionais exigem
deliberação e ensaio próprios. Remoção de temporários não promete apagamento
irrecuperável do dispositivo.

Somente banco protegido `financeiro-s0-test`,127.0.0.1:15422, dados sintéticos.
Nenhum comando aceita DATABASE_URL, host remoto ou destinatário real. Não executar
estes procedimentos em produção nem considerar esta documentação autorização.

## Banco e exportação

`npm run db:start` passa pelo harness. `npm run db:migrate` aplica exclusivamente
`migration up --local` após verificar container/projeto/porta, sem reset da base.
Reset exige comprovação independente do destino descartável e ausência de dados
a preservar. As55 migrations incorporadas não podem ser modificadas.

Em Ajustes, reautenticar com senha da identidade fictícia e preparar exportação.
A senha só vai para Auth local; não entra nas RPCs, pacote ou protocolo.
Snapshot único no PostgreSQL, catalogação explícita e limites10000por tabela,
30000linhas/8MiB na avaliação. Excesso ou schema não classificado recusa o pedido
inteiro. Uma limitação não equivale a ausência de dados. Pacote JSON contém arquivos
JSONL canônicos e CSVs auxiliares, manifesto e hashes dos bytes UTF-8.
Hashes não são assinatura nem proteção contra um editor que reescreva o manifesto.
O arquivo baixado fica sob custódia do usuário; revogá-lo no servidor não apaga cópias.

Solicitação com resultado desconhecido mantém UUID/escopo/kind em memória e exige
replay explícito. Reautenticação não deve desmontar hosts de operações financeiras.
Fechamento forçado/logout perde a recuperação em memória; não cancela COMMIT.
Simular exclusão lista contagens e auditorias necessárias; não apaga dinheiro,
identidade ou histórico e não habilita bypass de triggers.

## Backup e ensaio

Executar com Node canônico do repositório:

```
node scripts/m5-backup-local.mjs capture
node scripts/m5-backup-local.mjs overlay .supabase/m5-backups/ID.enc .supabase/m5-backups/ID.key
node scripts/m5-backup-local.mjs rehearse .supabase/m5-backups/ID.enc .supabase/m5-backups/ID.key
node --test scripts/tests/m5-restore-live.test.mjs
node --test scripts/tests/m5-mail-local.test.mjs
node scripts/m5-identity-local.mjs
```

Capture exige identidades sintéticas e ausência de outro cliente ativo. Usa
repeatable-read/exported snapshot para dump e evidências do mesmo corte.
O arquivo cifrado AES-256-GCM está fora do volume Docker; chave separada não é
incluída nele. **Mesma máquina e chave ao lado do arquivo são somente ensaio:**
ACL do SO, custódia independente, recuperação de chaves e cópia externa precisam
de auditoria/autorização. Não colocar esses arquivos no Git, e-mail ou artefatos CI.

Auditoria M5:codec limita a entrada agregada a55MiB,até16arquivos e nomes de
até128caracteres,antes da codificação. A expansão base64 dupla precisa caber no
limite100MiB de abertura;excesso falha explicitamente antes de gravar chave ou
pacote. Não apresentar essa recusa como backup concluído. A ferramenta continua
usando memória do processo;não é solução ilimitada de streaming ou quota.

Restore autentica/decripta antes de executar o dump. Reutiliza por ID a imagem
local,sem pull; container único,rede none,nenhuma porta publicada,tmpfs,sem volume
de origem. Recria roles e grants como o bootstrap supabase_admin da origem,
preservando o concedente PG17 e o par restrict/unrestrict na mesma sessão psql.
Cleanup só remove o container recém-criado depois de conferir nome/label/rede.
Nunca usar prune ou remover o volume Financeiro.

Verificações atuais: hashes lógicos das tabelas de aplicação,identidades,
inventário de migrations e ausência de sessões restauradas. auth.sessions,
refresh_tokens e one_time_tokens não devem reviver. A cobertura de dependências
de sessões precisa ser revista após MFA/novas funcionalidades Auth. O teste live
comprova catálogo/constraints/ACL/RLS,saldos e replay real do mesmo recibo sem
duplicação. Para reaplicar revogações posteriores,capturar overlay cifrado e
vinculado ao hash do backup e passar seu caminho como terceiro argumento de
rehearse. Verificação ocorre antes de abrir acesso; a segunda aplicação é
idempotente. Não há eliminação financeira executável nem prova de reconstituição
após eliminação real. Não há RPO/RTO operacional comprovado.

## Admissão e suspensão

Modo piloto é **desabilitado por padrão** em private.m5_pilot_control. Esse modo
preserva as fixtures legadas locais; não é configuração permitida para um beta
externo. Testes ativam o controle temporariamente só para identidades sintéticas
e o devolvem ao estado inicial. Ativar um piloto para terceiros não é autorizado.

Operador técnico local emite convites somente @example.invalid; cliente não
tem EXECUTE nos emissores/revogadores privados. Token é aleatório,hash no banco,
expiração,uso único e espaço reservado no limite de5participantes/convites válidos.
Aceitar exige identidade confirmada,sessão existente,token e e-mail correspondentes.
PostgREST executa public.m5_request_gate antes dos recursos: JWT antigo de
participante revogado é recusado mesmo que a sessão ainda exista. Lock compartilhado
do acesso e exclusivo da revogação preservam a fronteira transacional; não se
promete cancelar operações que já concluíram antes da revogação. Duas ordens
reais de espera foram testadas: acesso em curso termina antes de revogar;
acesso iniciado atrás da revogação relê e é negado após o COMMIT.

Direitos não reativam acesso financeiro. Participante revogado precisa iniciar
sessão posterior à revogação e apresentar reautenticação recente para somente
request/get/revoke_personal_privacy_package. Token da sessão anterior continua
negado. Se a carga financeira for recusada,Ajustes de privacidade permanece
disponível sem exigir contexto financeiro; pacote pessoal sem espaço é válido.

A proteção cobre a Data API, não é automaticamente uma política para Storage,
Realtime, outros backends ou conexão administrativa SQL. Esses serviços não estão
habilitados no harness. Qualquer exposição futura requer autorização e revisão.

SMTP de captura usa somente loopback,porta efêmera,memória,sem relay ou logs de
mensagens e recusa destinatário fora de example.invalid. Exercício de recuperação
usa credencial administrativa apenas no processo Node local e uma identidade
sintética confirmada; não equivale a e-mail externo entregue ou homologação humana.
Cadastro público já é desabilitado no harness Auth; os limites locais de Auth
não são dimensionamento de abuso para a internet. Recuperação é exercitada em
Node com Auth local real e entrega SMTP de captura; UI de recuperação,provedor
e política operacional permanecem dependências externas a esse ensaio. Não
alterar a proteção localhost para publicar.

## Incidente, retenção e critérios operacionais

Contrato de logs aceita somente enums,correlação técnica,timestamp e duração.
Não aceitar mensagens livres,email,documentos,valores,corposRPC ou tokens.
Registros formais de incidente e preservation hold nunca entram no varredor de
logs comuns. Janelas técnicas são configuráveis e não autorizam expurgo legal;
a política preliminar ainda tem legalReviewApproved=false e não executa exclusão.
Controles privados m5_set_retention,m5_record_incident e m5_set_suspension
exigem operador técnico SQL local,revisão esperada e UUID próprio. Não possuem
EXECUTE para anon,authenticated ou service_role; cliente não escolhe autoridade.
Receipts e eventos são imutáveis. Alterar suspensão não liga o piloto. Rotina
retention_plan informa candidatos expirados sem apagar snapshots ou incidentes.
Os parâmetros14dias/24horas são provisórios e configuráveis,sem validade jurídica.

P0: exposição A/B,credenciais,integridade financeira ou perda sem recuperação →
conter/suspender acesso,preservar evidência mínima,registrar conhecimento,acionar
responsável e avaliação jurídica,revogar credenciais conforme escopo,restaurar em
isolamento,verificar antes da retomada. Incidente operacional sem exposição exige
diagnóstico próprio; não vira automaticamente comunicação regulatória.

Referências consultadas08/11/2026:
- https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis
- https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-aprova-o-regulamento-de-comunicacao-de-incidente-de-seguranca
- https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
- https://supabase.com/docs/guides/auth/sessions
- https://supabase.com/docs/guides/platform/backups

Prazos/regras de comunicação,conservação de registros formais,base legal,
controlador/operadores,transferências internacionais e atendimento dependem de
revisão jurídica aplicável. Beta entre amigos não presume dispensa. RPO24h/RTO48h
são metas de engenharia propostas. Responsáveis,teto de custo,região,provedor,
implantação e convites continuam deliberações independentes.

Entrada futura: direitos implementados,restore/RLS/isolamento comprovados,
homologação física,apoio/suporte e orçamento autorizados,nenhum P1/P2 aberto.
Suspender por exposição,integridade,backup vencido,abuso ou gasto sem controle.
Expansão exige ciclo mensal,clareza financeira,incidentes tratados e decisão humana.
Nada neste runbook abre beta ou aprova B13/B14/B15,orçamento mensal/rollover ou nativo.
