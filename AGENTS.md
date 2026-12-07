# AGENTS.md — Financeiro (instruções do projeto para agentes de desenvolvimento)

## Integração Muse (WhatsApp) — publicada no piloto, 06/12/2026

O proprietário autorizou construir localmente, na branch `feat/muse-api-local` (a partir do
PR #29), a API para o Muse: chave revogável por pessoa, Edge Function `muse-api`, tela em
Ajustes, testes e documentação. Leitura de lançamentos fica desligada por padrão e só liga
com aceite explícito versionado. Contrato,
limites e pendências em [INTEGRACAO_MUSE](docs/INTEGRACAO_MUSE.md). Writers intactos.
Em 06/12/2026 o proprietário autorizou publicar ("fazer o que precisar para publicar"):
migration aplicada no projeto hospedado `financeiro-homologacao`, função `muse-api` ativa
e frontend `piloto` no Pages, com PR Draft contra a branch do PR #29. Isso não autoriza
merge, nem gerar ou entregar chaves por conta própria; revisão de privacidade, limite de
taxa e OP-02 seguem pendentes no documento.

Decisões do proprietário na mesma data: categorias podem ser renomeadas e reativadas (com
registro em `private.category_events`); contas novas começam com categorias sugeridas e as
antigas têm o botão "Adicionar sugeridas"; lançamento parecido (mesmo tipo, valor e conta,
data a ±1 dia) pede confirmação no app e no Muse; o Muse ganha duas permissões por chave,
desligadas por padrão: criar categorias e corrigir ou desfazer só o que ele mesmo lançou.
Gamificação e a revisão de termos e visual ficam em relatório, para o proprietário escolher.
Escolhas posteriores no mesmo dia (relatório `docs/REVISAO_EXPERIENCIA_20261206.md`): menu
de sete áreas, termos simples, lançamento rápido no Início com conta sugerida pelo último
lançamento (lida do banco, nada no navegador), vírgula automática nos valores, emoji por
categoria, áreas do menu escolhidas nas preferências e gamificação leve só com o apoio
visual ligado (padrão ligado), sem pontos nem punição.
Em 07/12/2026: integração com bancos só por arquivo (Open Finance depois). Importação
assistida da conta reconhece Nubank CSV/OFX e pré-preenche decisões na prévia; semelhança
continua manual. Fatura de cartão aprovada e feita: `import_personal_card_statement` posta
só pelo writer S2 com request id derivado da linha; parcela vira compra da fatura e o que o
pagamento não cobre vira "Compras anteriores ao app" (relatório, seções 7–8). Open Finance
(MeuPluggy) só avaliado. Arquivos reais do proprietário nunca entram no repositório.

## Referência vigente pós-M5 — 30/11/2026

PR #27 incorporado em `ae98843` e PR #28 em `39af54b`. O CI pós-merge
[46351560970](https://github.com/viniciusfs-seno/financeiro/actions/runs/46351560970)
passou nos quatro jobs com 218/218 Auth. A regressão C05 passou em Chromium e
WebKit. As causas específicas das falhas históricas S3/C05/C06 no CI continuam
inconclusivas. O resultado de 11/11 abaixo é o checkpoint do PR #24.

M5 incorporada pelo PR23/main7fcbeee; PR24 incorporado/main
`72b4f5b0c79324115e2ab04c4806bc2c9d074c52`. CI pós-merge42989364694,
tentativa1,push:core/database/web/first-use success;226domínio,528SQL/API,
restore3/3,199componentes,35Demo/PWA+1skip histórico e214Auth Chromium/WebKit.
61migrations. Gate A **APROVADO COM RESSALVAS**, somente fundação técnica.
C06 continua inconclusivo na [issue25 aberta](https://github.com/viniciusfs-seno/financeiro/issues/25);
verde não é correção causal nem homologação operacional. Gates B/C bloqueados.

Consolidação preparada em commit local603d0ed na branch
`docs/post-m5-consolidacao-operacional`. Em11/11/2026,o proprietário autorizou
pontualmente revisar/corrigir documentação,publicar somente essa branch como
um único PR Draft contra main e acompanhar/analisar seu CI. Não é permissão
permanente de publicação,merge ou deploy. Sem auto-merge,produto,testes,SQL,
workflows,implementação de OPs,serviços hospedados,pagos,e-mail,convites,dados
reais ou eliminação; Gates B/C exigem aprovações humanas independentes.
Preservar61migrations,64capturas e volume. Referências atuais em
[estado](docs/ESTADO_ATUAL.md),[OP-01–06 e gates](docs/S5_INFRA_PRIVACIDADE_E_DECISOES.md)
e [homologação](docs/S5_CRITERIOS_E_HOMOLOGACAO.md). Contratos aprovados continuam
válidos; textos abaixo são checkpoints históricos, não o estado remoto atual.
Sem aprovação especializada de segurança confirmada; eliminação só simulada,
restore falha fechado quando não consegue reaplicar revogação. Não contornar
essa recusa. Homologação física/jurídica,AT-01/AT-06 e escala continuam limitadas.

## Publicação Draft M5 autorizada —09/11/2026

CI42555900501 em23b4a2a:core/database/web success,528SQL+restore3/3;
Auth211/212 falhouWebKit no campoC06/LF-02. Sem causa causal demonstrada.
Uma reprodução original1/1 e4/4C05/C06 dirigidos passaram. Somente coletor
sanitizado e asserts de diálogo ampliados,sem produto/SQL/timeout/retry.
PróximoCI deve capturar estado real se houver falha;sem reruns cegos.
CodeReview23b4a2a sem novos achados;security_review separado não confirmado.

PR23 Draft publicado em f0c83c4,base519f43a. Codex apontou2P2 de restore:
convites revogados ressurgiam e participante ausente descartava revogação.
Reproduzidos com tokens/gate reais no sandbox;correção em scripts,sem SQL:
overlayv2 inclui convites;restore recusa REVOCATION_TARGET_MISSING quando
identidade existe,mas adesão é posterior ao backup.3/3restore-live passaram,
69.336s. Ler auditoria/runbook;novo CI/revisão precisam concluir no SHA corretivo.
Não ignorar recusa nem inventar tombstone/convite. Sem merge/deploy/beta.

Proprietário autorizou push exclusivo feat/s5-beta-local,um Draft,CI e revisão
Codex;sem Ready/merge/auto-merge/deploy,banco hospedado,pagos,eliminação real,
e-mail externo,terceiros ou beta. Base519f43a,entrada2ddcdd3,runtime49d243e.
Preflight confirmou61migrations,55históricas intactas e nenhum concorrente remoto.
CI database passa a executar restore sintético explícito com timeout próprio3min,
container sem rede/portas,1GiB/2CPU/256PIDs/tmpfs512MiB e cleanup restrito ao runner.
Ensaio local desses limites passou61/68/18Auth em25.228s;nenhum writer/SQL mudou.
Resultados remotos e SHA revisado devem ser consultados no PR,sem inferir de
226domínio/528SQL/199componentes/212Auth locais. Ressalvas da auditoria preservadas.

## Auditoria M5 exclusivamente local — fechamento

Branch feat/s5-beta-local,runtime49d243e. Ler
[auditoria independente](docs/S5_AUDITORIA_INDEPENDENTE.md):7P2 e1P3 corrigidos,
61migrations (55incorporadas e3M5originais intactas). Novas provas528SQL/API,
226domínio,199componentes,212Auth,35Demo/PWA+skip histórico,38dirigidos/upgrade
55→61 e restore61/68/18Auth aprovados;check/build/bundle/lint aprovados,advisors158.
Exportação v2 preserva JSON exato;legado recusado sem reescrever protocolo.
Restore preserva DB owner/ACL,catalogo,diário e identidades,sem reativar sessões.
Resultados não aprovam beta,retenção jurídica,eliminação real,AT universal ou
homologação física. Sem push/PR/merge/deploy,remoto,pagos,terceiros ou dados reais.
Stack parada pelo harness,volume e64capturas preservados. Pronta à decisão de
Draft com ressalvas;publicação ainda não autorizada.


## M5 aprovada exclusivamente local —08/11/2026

PR22 incorporado/main519f43a,CI42481570087 confirmado4/4success. Aprovação
M5-01–08 permite implementar/testar/commitar somente na branch feat/s5-beta-local.
Ler docs/S5_CONTRATO_BETA_LOCAL.md e S5_RELATORIO_IMPLEMENTACAO.md: exportação
privada com reautenticação/snapshot,exclusão apenas simulada,backup cifrado e
restore isolado,convites/recuperação em SMTP loopback,gate PostgREST contra JWT
revogado e controles privados de incidente/retenção.58migrations,55incorporadas
intactas. Runtime d89d05d; resultados finais no relatório,não inferir de históricos.
SQL/API521/521,domínio224/224,componentes197/197,Auth210/210,Demo35+1skip
histórico;check/tipagem/build/bundle/lint aprovados,advisors160 classificados.
Restore58migrations/68tabelas,zero sessões,saldos/catálogo/replay e overlay de
revogação aprovados;upgrade55→58populado1/1emfb79f73. Stack parada pelo harness,
volume e64capturas preservados. Não reatribuir estes testes a runtime posterior.
Canal de direitos pós-revogação exige sessão nova/reautenticada e não reativa
finanças. Piloto disabled preserva fixtures; nunca é configuração para terceiros.
Sem push/PR/merge/deploy,remoto,pagos,e-mail real,terceiros,dados reais,beta,
eliminação irreversível,B13/B14/B15 ou M6. Infra/convites e eliminação exigem
gates próprios; retenção jurídica/homologação física/AT/escala não aprovados.
As proibições históricas de M5 abaixo não restringem esta autorização posterior.

## Publicação M4 autorizada —PR22,07/11/2026

Proprietário autorizou push exclusivo da M4,Draft,CI e correções comprovadas no
mesmo PR22;sem merge/auto-merge/deploy,banco hospedado,pagos,Web Push real/M5.
Base1235ac5,primeiro HEAD ebe9934. Ler seção Publicação da auditoria M4:Codex
CR-M4-01/P2 do submenu reproduzido(5colunas em320px) e corrigido com uma coluna;
CI web revelou bootstrap Auth no cache do build demo sem env,agora excluído por
proveniência de módulos.193componentes,35demo/PWA+skip histórico,10Auth M4
dirigidos e3PG adicionais passaram nas fontes corretivas.55migrations intactas.
Resultados remotos/HEAD final/discussões devem ser consultados no PR22,não
inferidos dos históricos abaixo. Nenhum aceite físico ou financeiro universal.

## Auditoria M4 exclusivamente local —07/11/2026

Retomada em e78206e,mesma branch feat/s4-m4-mobile-pwa. Ler
docs/S4_M4_AUDITORIA_INDEPENDENTE.md: AM4-01/P2 reproduzido em Cache Storage
real e corrigido em efe487b com hashes dos bytes finais,redirect:error,
recusa/limpeza de instalação incompleta e verificação na leitura do cache.
AM4-02/P3 informa falha assíncrona sem confundir aposentadoria normal do worker.
55 migrations intactas,sem writer/domínio/harness financeiro alterado nesta
auditoria. Novas provas HTTP/SW real,duas abas,cache corrompido,quota e
conta em conflito preservando outro pedido incerto. Resultados/gates finais
no relatório:487SQL/API+3PG adicionais separados,215domínio,190componentes,
Auth204/204 em18,5min,demo35+1skip histórico,checks/build/lint/bundle aprovados,
advisors154 classificados. Runtime efe487b,unitário adicional f047a48;sem
reatribuir b0ac7b4 ao novo runtime. Stack parada,volume e64capturas preservados.
Autorização ainda
local:nenhum push/PR/merge/deploy,banco hospedado,pagos,Web Push/nativo/M5.
Memória/AT/escala/retenção e homologação física continuam limitadas;nenhum teste
aprova automaticamente critérios históricos nem instalação em aparelho real.

## M4 local aprovada —06/11/2026

M3 incorporada pelo PR21/main `1235ac5692158217c80e9c30d6b07b8222f5e27d`;
CI pós-merge42305502731 confirmado success nos quatro jobs. Autorização posterior
permite implementar/testar/commitar M4 somente em `feat/s4-m4-mobile-pwa`.
Ler `docs/S4_M4_RELATORIO_IMPLEMENTACAO.md`: M4-01A/02A/03A/04/05B/06/07/08,
PWA/cache público/offline conservador, mobile, preferências próprias e apoio
visual opcional.55migrations locais,54incorporadas intactas;sem writer alterado.
Nenhum cache Auth/RPC/recibo/payload financeiro, fila financeira, skipWaiting,
clients.claim ou reload automático. UUID/payload continuam apenas em memória.
Defaults e dados próprios só aparecem depois da leitura autorizada;sem storage
compartilhado de preferências. Metadados têm revisão/replay/ACL/RLS e testes reais.
IM4-01 de leitura ao fechar conflito e IM4-02 de texto ampliado foram reproduzidos
e corrigidos,sem reabrir auditoria financeira. Conferir resultados finais/gates
no relatório;fechamento07/11:código `b0ac7b4`,Auth202/202,SQL/API487/487,
215domínio/178componentes,build/tipagem/bundle/lint aprovados,advisors154 sem
bloqueantes. Testes históricos não
viram homologação, nem comprovam instalação física/VoiceOver/TalkBack/AT universal.
Sem push/PR/merge/deploy,banco hospedado,pagos,Web Push real,permissão de
notificação,nativo/overlay,P4-09/check-ins,B14/XP ou M5. Orçamento mensal/rollover
continuam futuros. As proibições M4 nos checkpoints abaixo são históricas e
foram sucedidas pelo recorte explícito aprovado,não autorizam ampliar esse recorte.

## Diagnóstico C05 do PR21 —05/11/2026

Base09852ae;PR21 Draft,CI first-use193/194 aguarda diagnóstico do campo C05
ausente após Reagendar. Ler a nova seção da auditoria M3. Sem correção causal:
produto/migrations/writers intactos. Jornada legível e coletor sanitizado por
página/afterEach;calibração local validou captura antes do teardown. C05 WebKit
1/1 sem coletor,dois controles1/1 com coleta,arquivo16/16 e Chromium1/1 passaram;
host/forms22/22,tipagem/lint/build/bundle aprovados. Não repetir para acumular
verdes. Ramo draft anterior não ocorreu nos controles;é proteção necessária
de pedido incerto,com regressão de replay.54migrations e64capturas preservadas.
Sem nova Auth integral nesta rodada;merge segue bloqueado. Diagnóstico depende
de ocorrência real/coleta,sem habilitação antecipada,timeout/retry maior ou M4.

## Coleta Auth/WebKit —04–05/11/2026

Base66783ad; coletor por fixture/página e transições validado em quatro estados
controlados e captura antes do teardown. Caso real1/1, contexto14/14 e única
repetição14/14 não falharam; isso não resolve o histórico causalmente.13testes
dirigidos de componentes passaram. Produto restaurado,53migrations/seis P2 e64
capturas preservados; stack parada. Artefatos ignorados em
test-results/webkit-diagnostic; ler seção Coleta instrumentada da auditoria.
Causa/Auth/publicação seguem bloqueados. Sem nova integral para buscar verde,
correção especulativa, push/merge/deploy/banco remoto ou M4.

## Retomada Auth/WebKit —04/11/2026

Base786a40f, mainac82ffc. Causa ainda inconclusiva; não publicar por verde
isolado. Nova reprodução: WebKit13aprovados/1falho/83não executados, botão
Conferir registros desabilitado após recibo na correção de compra S2. Coletor
temporário corrigido por arquivo depois de falha de registro via módulo em cache;
não capturou busy/dismiss no erro real. Dirigidos4/4,30/30,14/14,16/16 e13
componentes passaram, sem provar correção causal. Ler a seção Retomada da
auditoria M3. Limite de repetições atingido; nenhum novo integral194 executado.
Sem alteração de produto/SQL/writers/migrations/timeouts; seis P2 preservados.
Testes restaurados,64capturas por hash preservadas, stack parada e volume mantido.
Somente documentação commitada; Draft/CI/Codex continuam pendentes e gate
Auth bloqueado. Próxima prova: estado sanitizado na própria falha, sem especular
ou antecipar habilitação. Sem push/merge/deploy/banco remoto/M4.

## Auditoria e publicação Draft M3 autorizadas —04/11/2026

Checkpoint da regressão após53migrations:467/467 SQL/API,770,79s, sem falhas/skips;
60M3 incluídos. Lint aprovado; advisors152, nenhum bloqueante. Upgrades
36→53 e50→53 populados aprovados;42migrations incorporadas intactas.
Auth final **BLOQUEADO**: primeira192/194, segunda interrompida após novo
timeout WebKit legado. Dirigidos8/8 e diagnóstico6/6 não comprovam correção
causal. Código377226b; nenhum push/PR por gate de regressão não satisfeito.
Ler auditoria para limites, próximos diagnósticos e gates; sem novas tentativas
indefinidas, relaxamento de proteções ou alteração financeira para obter verde.


Autorização posterior permite auditar/corrigir a M3 na branch única
`feat/s4-m3-planejamento-integrado`, validar, publicar somente essa branch e
um PR Draft, acompanhar CI e solicitar revisão Codex. Não permite merge,
auto-merge, deploy, banco hospedado, serviços pagos, writers antigos ou M4.
Ler `docs/S4_M3_AUDITORIA_INDEPENDENTE.md`: AM3-01–06/P2 reproduzidos, correções
em `f062c24`/`9778469`/`9b9e555`/`4c9ba81`, total53migrations/42incorporadas intactas.
`bf20912` corrige somente a sincronização comprovada de um teste legado C03.
Provas novas finais e estado remoto devem ser consultados no relatório; as
contagens do checkpoint anterior abaixo são históricas. Critérios M3/S4-A e
homologação humana não são aprovados automaticamente; AT/escala limitados.

## Checkpoint M3 integrada local —04/11/2026

Branch `feat/s4-m3-planejamento-integrado`, base main `ac82ffc` e pacote
`35fb6f8`. Aprovação D01-A–D11-A/esclarecimentos em `a0b8c68`; domínio `f6fe82f`,
backend `276b1c8`, UI `3afc8d0`, correções `cd2434b`/`bbd31d8`. Ler `docs/S4_M3_RELATORIO_IMPLEMENTACAO.md` e
`docs/S4_M3_CONTRATO_TECNICO.md` antes de retomar; resultados finais/gates e
limites estão no relatório, não deduzir aprovação a partir deste cabeçalho.
50migrations locais/42incorporadas intactas,13RPCs,5tabelas novas fechadas para
DML cliente. Usar somente harness127.0.0.1:15422/projeto financeiro-s0-test.
M3 não escreve dinheiro, não altera writers antigos, não usa fatura como custo
duplicado nem sugere reserva executável apoiada em renda futura. Reservas podem
coexistir na mesma conta; prova auxiliar não aumenta reserva/progresso. Curva
libera cobertura hipoteticamente sem alterar persistência. Incompletude/custo
falham explicitamente, inclusive certas referências futuras S2 e500séries/12meses.
Payload/UUID pendentes só em memória; não inventar persistência após reload.
20aceites M3 e87históricos S4-A continuam sem homologação integral. Sem push,
PR, merge, deploy, banco hospedado, serviço pago ou M4. Regras históricas de
“somente preparação M3” abaixo são sucedidas pela aprovação funcional posterior.
Fechamento local: runtime `6fb9ddf`, teste `15df7fa`;215domínio,456SQL/API,
145componentes, Auth integral192/192 no backend `bbd31d8` +20M3 finais após
ajuste de rótulo (2novos/18repetidos), demo17+1skip histórico. Não afirmar
uma integral194/194 no último ajuste visual. Build/check/lint/advisors passaram.
Stack parada pelo harness; volume e64capturas restauradas por hash. Gates aptos
à revisão local com ressalvas de cobertura/escala/AT/homologação, sem publicação.

## Autorização vigente — M3 integrada local,04/11/2026

D01-A–D11-A aprovadas com os cinco esclarecimentos em
docs/S4_M3_PACOTE_APROVACAO.md. Implementar localmente projeção S4-B, metas/reservas,
compras simuladas e projetos em uma única branch feat/s4-m3-planejamento-integrado,
com migrations aditivas, testes determinísticos/PG/HTTP/concorrência/E2E e commits.
Planejamento estimado pode sugerir condicionalmente, mas reserva executável exige
cobertura conservadora revalidada. Reserva na mesma conta não exige transferência;
aporte é prova auxiliar; custo integral/parcelas não duplicam caixa; reserva não
é baixada por cenário. Orçamento mensal/rollover permanecem futuros. Sem alterar
writers/migrations incorporadas, push/PR/merge/deploy, banco remoto, pagos ou M4.
Checkpoints documentais anteriores são históricos e não impedem este escopo novo.

## Checkpoint vigente — pós-PR20 e proposta M3,03/11/2026

PR20 incorporado na main ac82ffc7424518571d348832ed0d54248520924e,
head Central1cb9e81 preservado. Main local atualizada por fast-forward;
branch exclusivamente documental `docs/s4-m3-pacote-aprovacao`, com42 migrations
incorporadas intactas. Ler `docs/S4_M3_PACOTE_APROVACAO.md` e documentos vinculados.
D01–D11 da stakeholder têm recomendações conjuntas A, ainda PENDENTES.
S4-A=recorrências/S4-B=projeção; M3 é macroentrega de produto, sem renomear contratos.
Autorização desta rodada: especificação e exemplos documentais; sem implementação
M3, migrations novas, frontend/RPC/schema, M4, push/PR/merge/deploy ou banco remoto.
Nenhum reset/teste de produto novo nesta preparação; Docker sem containers e
volume Financeiro preservado. Não reatribuir os testes históricos da Central ao
HEAD documental. Feedback/decisões históricas preservados;87 aceites S4-A NE.
Os checkpoints abaixo são históricos; não reabrem etapas já incorporadas.

<!-- central-independent-local:start -->
## Auditoria/publicação autorizada da Central —03/11/2026

Branch feat/s4a-central-contas, base c8f6b59. Código05ef8d2 e testes Auth1988e21:
42 migrations (36 incorporadas intactas+6 Central); upgrade concorrente populado1/1,
SQL/API407/407, domínio195/195, componentes132/132, Auth174/174; check/tipagens/
build/bundle/SQL S0/lint aprovados. Demo17+1 skip histórico, nenhum novo;
advisors133 sem bloqueantes, delta classificado. AC-01/02/03 P2 corrigidos com
provas antes/depois. Ler docs/CENTRAL_CONTAS_AUDITORIA_INDEPENDENTE.md e relatório
para SHAs, gates, limites e estado remoto efetivo. Publicação Draft autorizada
nesta rodada; CI/revisão precisam de evidências próprias antes de recomendar merge.
Sem merge/auto-merge/deploy, banco remoto, writers/migrations incorporados alterados,
M3/M4 ou notificações externas. Memória de pedidos sem garantia após reload/logout;
500 candidatos/200 imagens e escala P3, homologação física/humana pendente;
87 aceites históricos S4-A NE, AT-01/AT-06 sem generalização universal.
Checkpoints abaixo preservam sua cronologia e não restringem a autorização nova.

<!-- central-independent-local:end -->

## Fechamento local da Central —03/11/2026

Pacote D17-A/D18-A/D19/D13-A aprovado expressamente e implementado em
`feat/s4a-central-contas`, base PR19 `c8f6b59`. Código final validado
`c13fdc116a232d42cffe8ab9b14f923d944d1bba`; commits documentais posteriores não alteram esse código.
39 migrations instaladas (36 incorporadas intactas +3 novas), PostgreSQL17.11.
Domínio195/195, SQL/API400/400 (371 anteriores+29 Central), componentes128/128,
Auth Chromium/WebKit166/166, check/tipagem/build/bundle/lint aprovados. Demo17
aprovados e1 skip histórico da captura WebKit duplicada; nenhum skip novo.
Advisors132, nenhum bloqueante. Falhas anteriores e correções de contraste/
semântica e conjunto exato de liberações estão documentadas no relatório.
Stack Financeiro parada pelo harness; volume e64 capturas preservados por hashes.
Branches M1/M2 históricas intactas. Sem push/PR/merge/deploy, banco remoto,
writers S0–S3, novas dependências, configuração global Windows ou M3/M4.

Gate local: apta para revisão técnica, com ressalvas de escala/AT e homologação.
Leitura de avulsas tem orçamento explícito de500 candidatos; não trunca resultados.
Pedidos incertos ficam somente em memória; reload/logout podem perder recuperação.
Lembretes são internos/persistentes no servidor, sem job/canal externo/pagamento.
87 aceites integrais NE. Contrato, interfaces, matriz CC01–CC09 e evidências em
[CENTRAL_CONTAS_RELATORIO.md](docs/CENTRAL_CONTAS_RELATORIO.md).

Os checkpoints em curso/pendentes abaixo são históricos e preservam seus SHAs.


## Central de Contas — aprovação funcional e implementação local

Resposta expressa do proprietário: **“Aprovar o pacote recomendado descrito no contrato”**.
D17-A/D18-A e D19/D13-A (alertas internos somente) aprovadas conforme
[contrato](docs/CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md). Alternativas e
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

Autorização vigente: continuidade local da Central em **feat/s4a-central-contas**,
diretamente da main c8f6b59 por fast-forward, originais M1/M2 preservadas. Ler
docs/CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md e docs/CENTRAL_CONTAS_RELATORIO.md.
D17/D18/D19/D13 ainda exigem deliberação funcional antes de schema/fluxos dependentes;
não inferir aprovação de defaults, retenção ou regras novas. Nenhuma avulsa/lembrete
persistente implementado neste checkpoint. Depois de aprovado o pacote, checkpoints
internos seguem autonomamente na mesma branch. Sem push/PR/merge/deploy, banco remoto,
writers/migrations incorporadas alterados, projeção M3 ou PWA/canais externos M4.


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


**Fechamento M2 integrada —02/11/2026:** código f83a6d1 validado sobre main3cd5a4f:
180 domínio,118 componentes,371 SQL/API e152 Auth Chromium/WebKit aprovados;
check/tipagens/build/bundle/SQL lint aprovados, advisors97 sem bloqueantes.
Demo17 aprovados e1 skip preexistente de captura canônica, sem skip novo.
36 migrations inalteradas; originais preservadas.15 picks -x e dois ajustes
de integração (contraste/fixture) documentados no relatório M2. Gates locais
aprovados com ressalvas de memória/1000/homologação/AT; CI e revisão do Draft
dependem de evidência remota nova. Sem merge/deploy/M3/M4;87 aceites NE.
Os checkpoints de execução em andamento abaixo são históricos desta rodada.


**Checkpoint vigente — M2 integrada pós-PR18,02/11/2026:** nova autorização permite
transportar os15 commits M2 para `feat/s4a-m2-interface-recorrencias-integrada`,
validar e publicar um único Draft nessa branch. Base origin/main **3cd5a4f**, merge
M1 confirmado incluindo4238c5d e C13/36 migrations. Originais M1 **4238c5d** e
M2 **b89ba0c** preservadas. Transporte por15 cherry-picks -x, conflitos somente
em AGENTS/estado/índice, conciliados sem perder registros M1 ou o relatório C13.
Código1d5215f acrescenta E2E C13→C11 parcial/replay e corrige contraste do aviso
M2 com token existente; sem novo backend/SQL/domínio/writer/dependência. Dirigidos
Chromium/WebKit2/2 passaram; regressão integral ainda em execução. Ler checkpoint
atual de `docs/S4A_M2_RELATORIO_INTERFACE.md` e plano de integração. Sem merge,
auto-merge, deploy, banco remoto, M3/M4, avulsas ou notificações externas novas.
Seções abaixo preservam autorizações/resultados históricos; não são validação
desta integração nem proibição contra o novo escopo expressamente autorizado.

**Preparação de integração —02/11/2026:** ler
`docs/S4A_M1_M2_PLANO_INTEGRACAO.md`. M1 c69b744/PR18 continua Draft e main4b665826;
nenhum run novo, quatro jobs sem etapas com annotation de cobrança/limite. Não
executar rerun sem regularização comprovada **e nova autorização**. M2 recebida
em dc22c6d (14 commits exclusivos), código1fbd660 preservado;24 testes dirigidos
aprovados nesta preparação. O novo commit é somente documental, adicional aos14.
Transporte futuro condicionado a merge M1 autorizado, conciliação documental e
revalidação; não executado. Sem push/PR/merge/rebase, billing, SQL ou M3/M4 nesta rodada.

**Checkpoint vigente — auditoria integrada M1/M2,02/11/2026:** trabalho local
na branch `feat/s4a-m2-interface-recorrencias`, base a1227ee; M1 original c69b744
preservada. Ler `docs/S4A_M2_AUDITORIA_FINAL.md` para achados, novas provas e
gates, distinguindo-os dos resultados históricos abaixo. PR18 continua Draft;
core/database/web/first-use falharam antes do runner por mensagem de cobrança
ou limite de gastos. Sem comprovação de liberação, rerun não executado. Não
alterar orçamento, workflow ou produto para contornar essa falha de infraestrutura.
Correções M2 reproduzidas preservam incerteza após nova recusa antes do replay,
limpam seleção invisível de evidências, descartam respostas antigas de recibos
e restauram foco explícito ao acionador, inclusive no WebKit (1fbd660);
metadata incompleta falha explicitamente. Nenhum backend/35 migrations, writer,
dependência ou contrato financeiro alterado. Reload/logout continuam perdendo
UUID/payload em memória; o limite1000 de F08 pode impedir seleção C10/C12.
Transporte futuro somente após merge M1 autorizado: commits exclusivos M2,
preservando os dois commits documentais M1 ausentes desta ancestralidade.
Sem merge/rebase/push/PR/deploy/transporte executado nesta rodada, banco remoto,
M3/M4, avulsas/alertas externos ou aprovação dos87 aceites integrais NE.
As prioridades antigas abaixo são históricas; C04 já foi validado no fechamento
M1. O bloqueio remoto atual é CI/billing, sem nova falha financeira atribuída.
Código1fbd660: novas provas180 domínio,118 componentes,359 SQL/API,150 Auth
(75/navegador), check/tipagens/build/bundle/SQL S0/lint aprovados; advisors97 sem
bloqueantes. SQL/harness intactos. Primeira integral144/148 revelou foco WebKit,
corrigido e revalidado por5 dirigidos e integral150; históricos não apagados.
Contratos/UX com ressalvas, regressões aprovadas; não integrar/publicar antes de
CI/revisão e merge M1 autorizado.87 aceites integrais NE; testes não são homologação.
Stack parada pelo harness, volume e64 capturas preservados (49 regravações
restauradas nesta auditoria). Sem reset ou nova migration; fechamento final documental.

**Checkpoint anterior — S4A-M2 local,31/10/2026:** autorização posterior permite
frontend integrado aos C01–C14/Q01–Q06 existentes, testes locais, documentação
e commits na única branch `feat/s4a-m2-interface-recorrencias`. Base explícita
a1227ee; M1 original permanece em c69b744, sem rebase/alteração. Ler
`docs/S4A_M2_RELATORIO_INTERFACE.md` para estado e limites efetivos; proibições
históricas de frontend S4 abaixo não restringem essa autorização nova.
Sem operações remotas, push/PR/merge/deploy, banco hospedado, migrations novas,
writers antigos, M3/M4 ou avulsas improvisadas. Pedidos/replay apenas em memória
da sessão; nenhuma persistência financeira no navegador. Backend/35 migrations,
stakeholder/20 decisões e87 aceites integrais NE preservados. Código dacd454:
180 domínio,109 componentes,359 SQL/API (355 anteriores+4 HTTP M2),136 Auth
Chromium/WebKit aprovados; check/tipagens/build/bundle/lint aprovados, advisors97
sem bloqueantes. Nenhum reset/migration nova. Stack parada pelo harness, volume
e64 capturas preservados (52 regravadas pelo E2E restauradas). Entrega local apta
para revisão com ressalva de metadata F08 limitada/completude explícita; não
autoriza publicação. Transporte futuro somente do delta M2 após merge da M1.

**Checkpoint vigente — correção P2 C13/PR18,02/11/2026:** autorização específica
permite migration aditiva, regressões locais, commit/push só da M1 existente,
atualização do PR18 e pedido de nova revisão Codex; sem merge/auto-merge/deploy,
banco remoto, writers antigos ou M2/M3. Ler `docs/S4A_M1_CORRECAO_C13_PR18.md`.
Código1d581c6 compara o conjunto histórico completo de alocações comprovadas
ao atual por EXCEPT nos dois sentidos; nenhuma das35 migrations anteriores
foi editada. Instalação limpa36 migrations em PG17.11 e12 regressões novas;
M2b89ba0c/15 commits preservada. Run antiga41242608484 attempt2 passou em c69b744,
sem alteração de billing pelo agente; isso não valida o novo SHA. Conferir CI e
revisão da correção publicada antes de deliberar merge.87 aceites integrais NE.
Validação local da correção:367 SQL/API (355+12),180 domínio,63 componentes e120
Auth aprovados; check/tipagens/build/bundle/SQL lint aprovados, advisors97 sem
bloqueantes. Não confundir essas provas com CI do novo SHA. M2 permanece intocada.

**Histórico — publicação/revisão M1,31/10/2026:** proprietário autorizou
push exclusivo da M1, Draft PR, CI e correções comprovadas dentro da M1. PR18
aberto em `feat/s4a-m1-motor-operacional` contra main4b665826, SHA inicial
a1227ee; Draft e auto-merge desabilitado confirmados. Resultados remotos e gates
estão no novo checkpoint do relatório M1; resultados locais anteriores não são CI.
#116/#117 de a1227ee passaram, mas #118/#119 de97c99ca foram recusados antes
das etapas por cobrança/limite da conta GitHub. CI do HEAD e merge BLOQUEADOS
até intervenção do proprietário em Billing & plans e nova execução dos quatro
jobs no SHA vigente. Não alterar cobrança/limites ou repetir reruns sem liberação.
Sem merge/auto-merge/deploy, banco hospedado, writers/contratos S0–S3 alterados
ou M2/M3/M4/S4-B. Feedback e20 decisões futuras permanecem propostas.

**Histórico local — recuperação Docker e C04,31/10/2026:** Desktop estava
fechado; uma inicialização oficial normal recuperou o Engine, sem restart,
remoção de volumes ou alteração de rede. Harness local15420–15423 preservado.
35 migrations instaladas em PostgreSQL17.11, incluindo nona M1 de ef09da8.
IA-M1-01 foi reproduzido antes (1/3, duas recusas23514 no COMMIT) e corrigido
empiricamente depois:22/22 cancelamento, inclusive UUIDs fixos inversos,
protegidas, replay, concorrência nas duas ordens e rollback das13 estruturas.
Código/testes04c6941:355/355 SQL/API (63 T2 e22 C04 incluídos),38 corridas
operacionais,180 domínio,63 componentes, check/tipagens/build/bundle/lint aprovados;
advisors97 sem bloqueantes. Auth integral Chromium/WebKit120/120, sem falhas
ou skips, encerrada17:22−03 após a correção. Stack parada pelo harness, volume
e64 capturas preservados. Gates Docker/C04/regressões aprovados; segurança e
integridade aprovadas com ressalvas AT/escala; Draft recomendável mediante
autorização específica, não executada nesta rodada.
Ler o fechamento no relatório/auditoria M1 antes de usar contagens históricas.
IA-M1-02/P3 e limites AT-01/AT-06 permanecem;87 aceites integrais NE.
Esta autorização é local: sem push/PR/merge/deploy, banco remoto, writers antigos,
migrations incorporadas ou funcionalidades futuras. Feedbacks/20 decisões abertas
preservados, sem M2/M3/M4/S4-B. Preparar Draft não autoriza publicá-lo.

**Histórico — revisão independente M1 e descoberta,31/10/2026:**
auditar o delta local, corrigir defeitos comprovados restritos à M1, acrescentar
regressões e formalizar feedback/roadmap propostos. Sem implementar novas
funcionalidades, M2/M3/M4/S4-B, push/PR/merge/deploy ou banco remoto.
Ler `docs/S4A_M1_AUDITORIA_INDEPENDENTE.md`: IA-M1-01/P2 no cancelamento de
vários segmentos foi demonstrado por fluxo estático. Correção ef09da8 em nona
migration aditiva e três testes SQL, ainda não instalados/executados: Docker
Engine indisponível. Não editar as26 migrations incorporadas ou oito M1
anteriores, nem writers/contratos S0–S3. Publicação não recomendável até prova PG.
Novas execuções31/10:check/domínio180 e componentes63/tipagem web aprovados;
SQL/API333 e Auth120 de29/10 continuam históricos, não validam a correção nova.
Os87 aceites integrais permanecem NE; AT-01/AT-06 não recebem garantia universal.

**Descoberta pós-M1,31/10/2026:** seis necessidades em
`docs/FEEDBACK_STAKEHOLDER_20261028.md` e organização proposta em
`docs/PLANO_MACROENTREGAS_POS_M1.md`: M2 interface/Central/avulsas/lembretes,
M3 projeção/metas/compra/projetos/orçamentos, M4 PWA/mobile/engajamento opcional.
Experiência confortável é transversal desde M2. D01–D20 permanecem abertas;
feedback não aprova contratos nem implementação. Não usar série artificial para
avulsa, PWA como overlay, reserva como despesa ou proposta de aporte como dinheiro.
Preservar nomenclaturas históricas e não ampliar S4-B por inferência.

**Histórico da autorização — S4A-M1,29/10/2026:** após PR17/main
`4b6658263e8c97a15622bd3b7fa9f83380283bf1`, proprietário autorizou uma
macroentrega local integrada em `feat/s4a-m1-motor-operacional`: C01–C14,
Q01–Q06, adaptadores financeiros somente leitura, migrations aditivas, provas
SQL/HTTP/concorrência/COMMIT, regressões, documentação e commits locais.
Continuar autonomamente entre checkpoints internos. Os limites históricos de
T2 abaixo não proíbem esse escopo novo. Não modificar escritores/contratos
S0–S3 nem migrations incorporadas T2; sem frontend S4, S4-B, banco remoto,
push/PR/merge/rebase/deploy. Ler o estado efetivo no
`docs/S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md`; não confundir autorização com
conclusão ou com os87 aceites integrais, que continuam NE.

**Encerramento local M1 —31/10/2026:** backend C01–C14/Q01–Q06 implementado
em oito migrations aditivas; código final validado em6454f55. Execuções reais
de29/10:180 domínio,333 SQL/API (63 físicos T2 e100 resultados M1 incluídos),
63 componentes e120 Auth; check/tipagens/build/bundle/lint/advisors aprovados.
Ler relatório M1 e matriz individual A01–A87. AT-01/AT-06 têm provas operacionais
nos cenários documentados, não prova universal; escala P3/meia-noite e UI S4
permanecem limitadas/pendentes. Gates A/D aprovados; B/C/E com ressalvas.
Docker Engine indisponível na retomada31/10: sem nova execução de banco ou
db:stop alegado, sem remoção de volumes. Capturas históricas preservadas.
Próximo checkpoint é revisão independente e autorização para Draft PR; sem
publicação automática, interface S4, S4-B ou nova fatia iniciada.

**Checkpoint histórico — reconstrução pós-PR16,29/10/2026:** branch nova
`feat/s4a-t2-integridade-pr`, baseada na main35ce91e. Original T2 preservada
em6163fae. Transportado somente o delta líquido de nove arquivos por comparação
direta das árvores; código e testes em c4baf9a idênticos à original, sem reaplicar
manutenção de portas. Ler os checkpoints finais de
`docs/S4A_T2_RELATORIO_INTEGRIDADE.md` e `docs/S4A_T2_AUDITORIA_FINAL.md` para os
resultados desta execução. Relatos/contagens abaixo são históricos e preservam
seus SHAs. Autorização atual somente reorganização/validação/documentação/commits
locais; sem push/PR/merge/deploy ou início de T3. Os87 aceites integrais continuam
NE; AT-01/AT-06 parciais, sem comandos C01–C14.
Validação repetida em c4baf9a:180 domínio,233 SQL/API (63 T2),63 componentes,
120 Auth; lint/tipagens/build/bundle/advisors aprovados. Stack parada, volume e
64 capturas preservados. Reconstrução aprovada e Draft recomendável mediante
nova autorização; ressalvas históricas de browser e provas T3/T5 continuam abertas.

**Auditoria final local T2 —29/10/2026:** ler
`docs/S4A_T2_AUDITORIA_FINAL.md`. Três lacunas físicas P2 reproduzidas e
corrigidas em cb84381: versão aplicada na primeira materialização, meio das
evidências correntes e prova de refund com alocação liberada. F05 preservada,
sem redesenho. SQL/API233/233 (63 T2 distintos), domínio180/180 e componentes63/63
aprovados; testes físicos não encerram AT-01/AT-06 nem os87 critérios integrais.
Auth final120/120 no cb84381, após todas as correções; stack parada, volume e
64 capturas preservados. Gates físico/segurança T2 aptos, compatibilidade com
ressalvas históricas e PR recomendável mediante nova autorização.
Preparar revisão de PR não autoriza publicar ou iniciar T3; continuam proibidos
push/PR/merge/deploy, banco remoto e alterações em escritores S0–S3.

**Histórico da autorização — retomada S4A-T2,29/10/2026:** proprietário aceitou
expressamente as ressalvas da manutenção de portas e autorizou seu transporte
local por cherry-pick -x e validação/correções físicas T2. Portas15420–15423;
connect continua restrito a127.0.0.1:15422, projeto/container/label exatos.
Ler `docs/S4A_T2_RELATORIO_INTEGRIDADE.md`, complemento de29/10: duas migrations
instaladas em PostgreSQL17.11,13 tabelas novas fechadas para DML cliente e
guardas privadas. Conferir ali as contagens/gates efetivos, não resultados WIP.
Final local:180 domínio,63 componentes,224 SQL/API (54 T2) e120 Auth aprovados;
lint/advisors/build aprovados, stack parada e volume preservado. Infraestrutura
apta para revisão; próximo checkpoint é solicitar autorização T3, não executá-la.
Sem C01–C14/Q01–Q06, frontend S4, escritores/migrations históricos S0–S3,
banco remoto, push/PR/merge/deploy ou início de T3. Os87 aceites integrais
continuam NE; AT-01/AT-06 têm provas parciais, não comprovação completa.
Timeout WebKit histórico e ERR_NO_BUFFER_SPACE continuam inconclusivos e
aceitos como ressalvas operacionais; não declarar correção causal.

**Histórico WIP — S4A-T2, 28/10/2026:** infraestrutura física aditiva,
RLS/privilégios, helpers/guardas privados e testes PostgreSQL locais, na branch
`feat/s4a-t2-integridade`, base main/PR15 `f60a03eccecd332cf1f1266c95d5d8a2ff790215`.
Ler `docs/S4A_T2_RELATORIO_INTEGRIDADE.md`: checkpoint INCOMPLETO. Duas migrations
novas escritas, nenhuma instalada;17 testes novos falharam no connect. Windows
reservou55355–55454, incluindo55422; não contornar guardas nem alterar reservas
ou portas silenciosamente. Stack parada, sem reset. Retomar T2 e validar no banco
antes de recomendar T3.180/180 domínio, typecheck/lint/check aprovados;87 aceites
integrais NE. Sem C01–C14/Q01–Q06, frontend, escritores S0–S3, banco remoto,
dependências novas, push/PR/merge/deploy ou início de fatia posterior.
Commits locais de checkpoint autorizados; AT-01/AT-06 não comprovados.

**Histórico — S4A-T1, 28/10/2026:** proprietário autorizou exclusivamente
domínio puro TypeScript e testes locais em `feat/s4a-t1-dominio`, a partir da main
sincronizada `384dc4b1c39dd14f4a6ac84c0c270af4fe09a2f2` (merge PR #14).
Ler `docs/S4A_T1_RELATORIO_DOMINIO.md` e os contratos S4-A. Calendário, versões,
DF-01, evidências e atendimento puros; sem relógio implícito, IO ou postagem.
Commits locais autorizados; sem push/PR/merge, T2, frontend, API, dependências
novas ou banco. Não executar stack/reset/SQL/E2E nesta fatia. Executar
typecheck:domain, npm test, lint e check. Desenho físico, RPCs, locks, RLS e
guardas continuam propostas pendentes; testes puros não provam essas garantias.
Os87 cenários integrais continuam NE; cobertura parcial no relatório T1.

**Histórico — fechamento documental S4-A, 28/10/2026:** somente consolidar
DF-01 aprovada e encerrar o planejamento para apreciação técnica final, com commits locais na branch
`docs/s3-encerramento-s4-preliminar`, criada da `main` sincronizada. Nenhuma
implementação S4, alteração de banco local/remoto, frontend, contrato S0–S3,
push, merge ou deploy está autorizada nesta tarefa. Verificações proporcionais
à documentação; não iniciar/resetar a stack para validar alterações textuais.

**Base concluída:** S0–S3 incorporadas à `main`. S3: PR #13, merge
`5631ee30479f39ba15363b5a22b1998b75082126`, head final da entrega
`d12b30bfa599d8bdc229f9591cb60b305cf122f1`. CI remoto #102 aprovado nos quatro
jobs e revisão final de código sem novos achados. Validação final S3 documentada:
domínio 106/106, componentes 61/61, SQL/API 167/167, Auth E2E 120/120.
Esses resultados não são nova execução desta tarefa documental. Cinco migrations
S3 incorporadas; detalhes e riscos em `docs/RELATORIO_S3.md`.
Homologação humana continua pendente em `docs/CHECKLIST_VALIDACAO_MANUAL.md`.

**Checkpoint histórico S4 — planejamento:** ler `docs/S4_REGISTRO_DECISOES.md` para o alcance exato das
aprovações preliminares P4-02/03/04/05/06/07/10/11/12; P4-01/08/09 continuam
pendentes. P4-05 inclui múltiplos pagamentos parciais por ocorrência, sem criação
financeira S4. O pedido atual designa A = recorrências/ocorrências/vínculos e
B = projeção; o plano e a análise anteriores ficam históricos, sem revisão silenciosa.
Contrato `docs/S4_A_CONTRATO_RECORRENCIAS.md` consolida A-DC01–A-DC10 e
AJ-01–AJ-04 aprovadas funcionalmente pelo proprietário nesta conversa. Critérios
`docs/S4_A_CRITERIOS_ACEITE.md`:87 cenários, todos NE; os79 anteriores preservados. Restrições aceitas incluem
N→1, D explícito mesmo em série fixa, separação banco/cartão, devolução ambígua
em revisão e calendário90dias/12meses. PF-A01/PF-A02 aprovadas funcionalmente:
arquivamento preserva história e exige configuração futura explícita; V=null/zero,
D positivo e dispensa são distintos. `docs/S4_A_DESENHO_TECNICO_PROPOSTO.md`
aguarda revisão. PF-P01 aprovada: dispensa integral com E0, abatimento por revisão
de D após pagamento, excesso sem crédito automático e reabertura explícita.
LF-01 aprovada: reabertura com D desconhecido e confirmação posterior para integral.
LF-02 aprovada: encerramento por estorno integral comprovado, distinto de dispensa,
pagamento/fatura; preservar bruto/líquido e reavaliar se prova perde validade.
DF-01 aprovada funcionalmente: direction fixa na série; recurring_bill/subscription
somente classificação versionável prospectivamente em livres por C02/F03/F05;
F06 preserva natureza das protegidas, C14 não altera direction/nature. Outra
direção exige série nova sem migração automática.20 decisões funcionais;13 tabelas,
14 comandos/seis consultas ainda propostos, sem implementação ou prova empírica.
`docs/S4_A_PROTOCOLOS_INTEGRIDADE.md`: IN01–IN12, L00–L09, OP01–OP10 e PG01–PG16,
todos propostos, não implementados/testados. `docs/S4_A_AUDITORIA_TECNICA.md`
seção10: GATE A, apto a submeter desenho à aprovação, sem resolução empírica.
Oito achados e severidades originais preservados. Nenhum schema, RPC, migration
ou implementação aprovado. Próximo checkpoint: revisão técnica e autorização
expressa separada, sem iniciar execução.
Preservar integralmente S0–S3 e consultar os três documentos em `docs/specs/`.

**Histórico S3 — 24/10/2026:** B09/B10 foram autorizados e implementados em
`feat/s3-importacao-extratos`, após PR #12 (`90af98e`). D1–D7 foram aprovadas pela
resposta “Aprovo” ao checkpoint `e196e03`, registrada em `d990f59`. Plano, contrato,
critérios e relatório S3 preservam o histórico; essa autorização de execução já
concluída não autoriza iniciar a S4.

**Contexto anterior de manutenção — 24/10/2026:** S0, S1 e S2 concluídas e incorporadas à
`main`. S1: PR #9 (`2789bdc`); S2: PR #11, merge
`38845f13ce72e23061e93c88095efa846e09ccf8`, workflow #80 aprovado nos quatro jobs.
A correção Windows CRLF/LF e suas regressões também foram incorporadas.
Node canônico atualizado para **24.22.1 LTS** em `.nvmrc`, incluindo undici
embutido 7.30.1. Complemento de segurança autorizado na mesma branch de manutenção,
preservando os quatro commits anteriores, com validação real no novo runtime.
Manutenção técnica realizada em `chore/s2-seguranca-ci-docs`: dependências,
GitHub Actions, documentação pós-merge e checklist manual, incorporada pelo PR #12
(`90af98e`). As restrições de implementação daquela etapa são históricas.
Continuam proibidos push/merge sem autorização, infraestrutura hospedada, deploy,
serviços pagos e uso financeiro real. O contrato S1-D cobre quatro naturezas;
cartões seguem o complemento S2, ambos preservados.

Este repositório contém um app financeiro pessoal web responsivo. O inventário
vigente S0–M5 e suas limitações estão no início deste arquivo e em
`docs/ESTADO_ATUAL.md`; descrições anteriores retratam seus checkpoints.
Planejamento M3 existe; orçamento mensal geral, hábitos e gamificação continuam
futuros. Nenhuma implantação do produto, Supabase hospedado ou dado real autorizado.

## Antes de qualquer tarefa

1. Leia `docs/ESTADO_ATUAL.md` e `docs/DECISOES_S0.md`.
2. Leia as seções relevantes de `docs/specs/01_PRD_v1.0.md`, `docs/specs/02_ARQUITETURA_E_REGRAS_v1.0.md` e `docs/specs/03_ROADMAP_E_CRITERIOS_v1.0.md`.
3. Para tarefas que dependam de integrações externas, valide documentação atual; não trate limites gratuitos/preços como invariáveis.
4. Verifique a implementação existente antes de propor alterações; diga o que é real e o que está apenas especificado.

## Histórico — prioridade operacional no checkpoint do Draft PR18

Registro preservado para rastreabilidade. Não é a autorização vigente; M1/M2 já
foram incorporadas. Aplicar o checkpoint da Central no início deste arquivo.

- **Prioridade 1:** proprietário resolver impedimento Billing & plans do GitHub; depois executar os quatro checks do HEAD do Draft PR18 antes de deliberar merge. IA-M1-01 já foi validado em PostgreSQL; o bloqueio atual é externo e anterior à execução dos jobs, não SQL. Consultar o relatório M1 e checks atuais.
- **Autorização atual:** publicação e revisão M1, com correções comprovadas restritas ao escopo; nenhuma autorização de merge/auto-merge ou produto futuro. API M1 existe; frontend S4/projeção/metas/avulsas/lembretes/PWA continuam futuros. Os87 aceites integrais permanecem NE; sem projeto hospedado, serviços pagos ou deploy.
- **Limite histórico da S1-A / demonstração atual:** dados fictícios identificados, sem persistência financeira ou API em `/demo/*`. Seu novo lançamento é uma simulação e não altera a amostra. A aplicação local conectada S1 em `/app/*` é uma jornada distinta.
- **Preservar S0:** manter sua regressão integral, assinaturas e decisões financeiras. Consultar `docs/RELATORIO_S0.md` e `docs/AMBIENTE_LOCAL_S0.md`. Onboarding usa vínculo explícito e contas técnicas protegidas; saldo é derivado do diário e transportado como texto. Não adotar legado automaticamente. Compensação segue exclusivamente o contrato S1-D aprovado: original imutável, inversão na data original e substituto opcional atômico.
- **Separação:** `/demo/*` não chama API nem grava; `/app/*` não usa fixtures como fallback. Somente Auth usa sessionStorage por aba; nenhum dado financeiro/rascunho persistido no navegador. Nunca anexar traces/vídeos/storageState de Auth ou credenciais de fixtures.
- Não pular diretamente para gamificação, Open Finance ou PDF antes dos marcos previstos no roadmap.

## Convenções e segurança inegociáveis

- Valores em centavos inteiros (`bigint` no domínio); não usar float para cálculos monetários.
- Partidas contábeis balanceadas e operações atômicas; transferências não são receita, saldo inicial não é receita, pagamento de fatura não cria despesa de consumo novamente.
- Separar transações ocorridas, obrigações e previsões. Nunca afetar saldos realizados com previsões.
- Operações críticas idempotentes; proibir duplicação ao repetir requisições/importações.
- Usar RLS e autorização no banco para **todas** as tabelas acessíveis; testar isolamento entre duas pessoas e acesso anônimo. `service_role`/secret key nunca no frontend.
- Não incluir dados bancários reais, e-mails privados, tokens, senhas ou extratos no repo, fixtures ou logs. Usar dados fictícios/anonimizados.
- Não publicar em produção, modificar projetos Supabase externos, criar serviços pagos ou executar migrações remotas sem autorização explícita do proprietário.
- Não criar conexões bancárias por captura de senha; Open Finance só com provedores autorizados quando o projeto justificar.
- Gamificação: recompensar hábitos/compromissos personalizados, sem penalizar dificuldades financeiras; opt-out e modo discreto.
- Foco em uso responsivo e inclusivo, português do Brasil, moeda BRL e plataforma inicialmente gratuita.

## Fluxo de trabalho recomendado

1. Explique o objetivo, o escopo, as dependências e o critério de aceite.
2. Faça uma alteração pequena por vez, evitando reescritas grandes sem necessidade.
3. Execute `npm test` e, quando disponível, testes SQL/E2E e `npm run typecheck:domain`. Para frontend: `npm run web:typecheck`, `npm run web:test`, `npm run web:build` e `npm run web:e2e`. Para S1-B: `npm run web:local:build` e `npm run web:e2e:auth`, com a stack local pronta. Não executar E2E pesado junto da regressão de concorrência no Windows nem duas suítes na porta 4173.
4. Se um teste não rodar por falta de Supabase, banco ou ferramenta, registre explicitamente a limitação — nunca declare que passou.
5. Atualize docs relevantes e `docs/ESTADO_ATUAL.md` ao mudar o estado efetivo de uma funcionalidade.
6. Mostre os arquivos alterados, testes executados e pendências. Prefira commits organizados por etapa.

## Documentos canônicos

- `docs/specs/01_PRD_v1.0.md` — comportamento do produto
- `docs/specs/02_ARQUITETURA_E_REGRAS_v1.0.md` — regras financeiras e arquitetura
- `docs/specs/03_ROADMAP_E_CRITERIOS_v1.0.md` — marcos, backlog e testes de aceite
- `docs/DECISOES_S0.md` — convenções já implementadas
- `docs/ESTADO_ATUAL.md` — fotografia honesta do progresso

Em caso de conflito, não adivinhe: identifique a divergência ao proprietário e proponha uma resolução documentada; código e testes prevalecem para afirmar o estado **atual**, não para modificar silenciosamente os requisitos.

## Complemento operacional — manutenção local de portas,28/10/2026

Autorização específica posterior à T1: manutenção em `fix/local-supabase-ports`,
da main `f60a03e`, preservando o WIP T2 na branch própria. Portas locais passam
a shadow15420/API15421/DB15422/Studio15423, sem mudar reservas do Windows.
Projeto/container/label, host127.0.0.1, portas e API permanecem rígidos; sem
DATABASE_URL arbitrária ou fallback remoto/antigo. Ler
`docs/RELATORIO_PORTAS_LOCAIS.md`. Validar manutenção sobre S0–S3/T1 antes do
cherry-pick local autorizado para T2. Sem push/PR/merge/deploy ou início de T3.
Resultados de implantação e segurança T2 não decorrem da aprovação de portas.
**Checkpoint posterior — M3,05/11/2026:** única Auth integral194/194 em18,2min,
código funcional820dbe6,Node24.22.1,coletor temporário sanitizado disponível.
20contextos observados passaram;nenhum bloqueio capturado. Causa WebKit histórica
inconclusiva,sem correção causal. Instrumentação removida,fontes restauradas,
64capturas e volume preservados. Tipagem/build/bundle após restauração aprovados.
53migrations,seis P2 financeiros e writers preservados;467SQL/API,215domínio e
149componentes são evidências anteriores aplicáveis por igualdade de fontes.
Exceção expressa permite publicar somente esta branch M3 como único Draft após
integral verde,com ressalvas e CI/Codex adicionais;sem merge/auto-merge/deploy,
banco hospedado,serviços pagos ou M4. Ler encerramento da auditoria M3;20aceites
M3/87históricos NE e limites AT/escala/homologação permanecem. Registros abaixo
são históricos e não revogam esta autorização posterior.
**Posterior à publicação Draft21 —05/11/2026:** Codex encontrou dois P2 reais,
AM3-07/08,realização fora do horizonte e capacidade/identidade de destinações.
Reproduzidos0/4 antes,corrigidos por migration aditiva12M3,total54;53anteriores
intactas.65/65 M3 dirigidos,215domínio,check/lint SQL aprovados;advisors152 sem
bloqueantes. Frontend/Auth e writers intactos. CI integral e nova revisão do
SHA corretivo precisam concluir;resultados de6aedcbc não valem como CI novo.
Ver auditoria M3. Causa WebKit histórica permanece inconclusiva;sem merge,
auto-merge,deploy,banco hospedado ou M4. Autorização permite correção/push na
mesma branch e Draft21,não outros PRs.
