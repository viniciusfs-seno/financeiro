# Estado atual — fundação S0–S3 e M1–M5 incorporada

## Referência vigente — 30/11/2026

Main validada em `39af54baf5e1f69309a2ddd9a762b91415090ad7`, merge do
[PR #28](https://github.com/viniciusfs-seno/financeiro/pull/28).
O [CI pós-merge](https://github.com/viniciusfs-seno/financeiro/actions/runs/46351560970)
aprovou os quatro jobs: 226/226 domínio, 532/532 SQL/API, restore sintético 3/3,
199 componentes, 35 Demo/PWA com um skip histórico e 218/218 Auth em Chromium e WebKit.
O [PR #27](https://github.com/viniciusfs-seno/financeiro/pull/27) estabilizou as
fixtures da Central e acrescentou diagnóstico S3. O PR #28 manteve as ações da
ocorrência acima do lembrete e provou a abertura de C05 quando a leitura termina
durante o clique, nos dois navegadores. A causa específica dos incidentes
históricos no runner continua inconclusiva.

A validação anterior foi em `72b4f5b0c79324115e2ab04c4806bc2c9d074c52`, merge do
[PR24](https://github.com/viniciusfs-seno/financeiro/pull/24). A M5 foi incorporada
pelo [PR23](https://github.com/viniciusfs-seno/financeiro/pull/23), merge
`7fcbeeec019d744cb9042e729a22aebeacaa7188`. Inventário: **61 migrations**,
sendo 55 anteriores à M5 e seis M5. O PR24 modificou somente testes e diagnóstico.

**Gate A — APROVADO COM RESSALVAS**, limitado à fundação técnica avaliada.
**Gate B — implantação operacional: BLOQUEADO. Gate C — convites: BLOQUEADO.**
Esta conclusão não autoriza produção, beta, uso de dados reais ou contratação.
O próximo ciclo é de homologação operacional, com contratos e evidências antes
de novas aprovações; [matriz OP-01–OP-06 e sequência](S5_INFRA_PRIVACIDADE_E_DECISOES.md).

### Evidência histórica pós-merge do PR #24

[CI42989364694](https://github.com/viniciusfs-seno/financeiro/actions/runs/42989364694),
evento push, tentativa **1**, commit testado **72b4f5b**. A consulta encontrou
somente essa execução para o commit, sem rerun observado. Resultados de 11/11/2026;
horários abaixo em **America/Fortaleza (UTC−03)**, não durações das suítes.

|Job|Conclusão e testes efetivamente observados|Término|
|---|---|---|
|[core](https://github.com/viniciusfs-seno/financeiro/actions/runs/42989364694/job/130418166902)|SUCCESS; 226/226 domínio|05:45:30|
|[database](https://github.com/viniciusfs-seno/financeiro/actions/runs/42989364694/job/130418166955)|SUCCESS; 528/528 SQL/API; restore sintético adicional 3/3; lint aprovado|05:56:25|
|[web](https://github.com/viniciusfs-seno/financeiro/actions/runs/42989364694/job/130418166614)|SUCCESS; 199/199 componentes; 35 Demo/PWA aprovados e um skip histórico|05:49:16|
|[first-use](https://github.com/viniciusfs-seno/financeiro/actions/runs/42989364694/job/130418166791)|SUCCESS; 214/214 Auth Chromium/WebKit|06:12:18|

As duas jornadas C06 e os cenários positivo/negativo de fatura passaram em ambos
os navegadores. Não houve nova falha C06 observada nem warning relevante identificado
na leitura dos logs. O skip histórico é de captura canônica duplicada WebKit,
não da jornada financeira. Advisors: 160 achados classificados pelo harness;
o sucesso desse controle não é parecer especializado de segurança.
Os três testes de restore incluem duas recuperações sintéticas e uma recusa
esperada por revogação sem alvo; não são três recuperações operacionais concluídas.
Não houve repetição local das suítes nesta consolidação documental.

### Funcionalidades incorporadas e alcance da comprovação

|Módulo|Implementado na main|Referência de provas locais e limites|
|---|---|---|
|S0|Posição financeira por data de corte, saldos derivados|[Relatório S0](RELATORIO_S0.md)|
|S1|Contas, lançamentos, categorias, transferências e correções auditáveis|[Relatório S1](RELATORIO_S1.md)|
|S2|Cartões, compras/parcelamentos, faturas, pagamentos e estornos|[Relatório S2](RELATORIO_S2.md)|
|S3|Importação OFX/CSV, reconciliação, regras pessoais e desfazer|[Relatório S3](RELATORIO_S3.md)|
|M1 / S4-A|Infraestrutura e motor de recorrências C01–C14/Q01–Q06|[Relatório M1](S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md)|
|M2|Interface de recorrências e Central de vencimentos|[Relatório M2](S4A_M2_RELATORIO_INTERFACE.md)|
|Central posterior|Avulsas independentes, evidências exclusivas com M1 e lembretes internos|[Relatório Central](CENTRAL_CONTAS_RELATORIO.md)|
|M3 / projeção S4-B|Planejamento, metas, reservas virtuais, simulações e projetos|[Relatório M3](S4_M3_RELATORIO_IMPLEMENTACAO.md)|
|M4|Mobile, PWA/cache público, atualização conservadora e preferências próprias|[Relatório M4](S4_M4_RELATORIO_IMPLEMENTACAO.md)|
|M5|Exportação privada, exclusão simulada, identidade/convites locais, backup e recuperação sintética, controles operacionais locais|[Relatório M5](S5_RELATORIO_IMPLEMENTACAO.md), [auditoria](S5_AUDITORIA_INDEPENDENTE.md) e [runbook](S5_RUNBOOK_LOCAL.md)|

Todos têm implementação incorporada e evidências locais nas versões indicadas
pelos respectivos relatórios. As provas remotas acima identificam os SHAs testados.
Isso não atribui testes históricos a versões novas nem comprova todas as combinações.
**Homologação operacional e disponibilização para usuários reais não estão
aprovadas em nenhum desses módulos.** A PWA não oferece dados financeiros offline;
projeção/reserva/sugestão não são dinheiro realizado, nem comandos automáticos.

### Pendências separadas

- **Técnicas:** [issue25 aberta](https://github.com/viniciusfs-seno/financeiro/issues/25),
  C06/WebKit de causa inconclusiva e classificação proposta P3 de confiabilidade;
  nova evidência pode mudar a classificação. A correção temporal da fixture foi
  demonstrada, mas a instrumentação não corrige causalmente C06. Ver
  [diagnóstico pós-M5](POST_M5_WEBKIT_DIAGNOSTICO.md). Preservar também instabilidades
  WebKit anteriores, limites AT-01/AT-06 e escala/histórico/cache P3.
- **Operacionais:** OP-01–06, revisão jurídica e especializada de segurança,
  retenção, eliminação real, infraestrutura, suporte, recuperação externa e
  homologação física. Code Review não substitui parecer especializado, que não
  possui conclusão separada confirmada.
- **Futuras:** orçamento geral por categoria/rollover (prioridade explícita),
  B13/B14/B15, Web Push, recursos nativos e recuperação durável de pedidos incertos.
  Não são implementações desta etapa nem todos bloqueios obrigatórios do piloto.

Os 87 critérios históricos S4-A, aceites M3 e limites de acessibilidade não
recebem homologação integral pela contagem de testes. UUID/payload incertos
continuam em memória; fechamento forçado não cancela COMMIT nem garante recuperação.
Eliminação permanece somente simulada. Restore sem condição de reaplicar uma
revogação deve recusar; isso é proteção, não recuperação operacional concluída.

## Histórico de checkpoints — preservar datas e escopos originais

Os registros abaixo descrevem a situação de cada rodada. Expressões como
“local”, “Draft”, “ainda não incorporada” e proibições dessas rodadas não
substituem a referência vigente acima nem autorizam operações posteriores.

## Auditoria M5 exclusivamente local — fechamento

Branch feat/s5-beta-local,runtime49d243e. Ler
[auditoria independente](S5_AUDITORIA_INDEPENDENTE.md):7P2 e1P3 corrigidos,
61migrations (55incorporadas e3M5originais intactas). Novas provas528SQL/API,
226domínio,199componentes,212Auth,35Demo/PWA+skip histórico,38dirigidos/upgrade
55→61 e restore61/68/18Auth aprovados;check/build/bundle/lint aprovados,advisors158.
Exportação v2 preserva JSON exato;legado recusado sem reescrever protocolo.
Restore preserva DB owner/ACL,catalogo,diário e identidades,sem reativar sessões.
Resultados não aprovam beta,retenção jurídica,eliminação real,AT universal ou
homologação física. Sem push/PR/merge/deploy,remoto,pagos,terceiros ou dados reais.
Stack parada pelo harness,volume e64capturas preservados. Pronta à decisão de
Draft com ressalvas;publicação ainda não autorizada.


## M5 local controlada —08/11/2026

PR22/M4 incorporado em519f43a84fe167f5b1d477d74854f30ecb069640;
CI42481570087 success nos quatro jobs. Branch feat/s5-beta-local,
runtime integrado d89d05d. Ler [relatório M5](S5_RELATORIO_IMPLEMENTACAO.md),
[contrato](S5_CONTRATO_BETA_LOCAL.md),[critérios](S5_CRITERIOS_E_HOMOLOGACAO.md)
e [runbook](S5_RUNBOOK_LOCAL.md).58migrations,55anteriores intactas.
Exportação/simulação,backup/restore sintético,convites locais/revogação e
controles privados implementados.521SQL/API,224domínio,197componentes e
build/tipagem/bundle e Auth210/210 aprovados no runtime d89d05d.
Demo35+1skip histórico;advisors160 classificados;restore isolado58migrations/
68tabelas e upgrade55→58populado aprovados.64capturas por hash e volume
preservados;stack parada. fb79f73 acrescenta somente a prova de upgrade.
Estado final da validação/gates deve ser consultado no relatório.
Sem publicação ou beta autorizado. Eliminação irreversível,infraestrutura,
convites reais e homologação física exigem decisões independentes. Históricos
abaixo preservam a cronologia e não representam o estado atual do mergeM4.

## M4 em revisão Draft —PR22,07/11/2026

[PR22](https://github.com/viniciusfs-seno/financeiro/pull/22),base1235ac5,primeiro
SHA ebe9934,publicação posteriormente autorizada. Primeira revisão Codex apontou
P2 no submenu Mais áreas;primeiro CI web encontrou bootstrap Auth no precache
do build demo sem env. Reproduções e correções mínimas na auditoria M4.
193componentes,35Demo/PWA+skip histórico e10Auth M4 dirigidos aprovados após
correção;55migrations e writers intactos. HEAD,CI e revisão finais ficam no
PR22. Ainda Draft,sem merge/auto-merge/deploy ou M5. Resultados abaixo são
históricos locais e não equivalem ao CI do novo SHA.

## Auditoria adversarial M4 —07/11/2026

Mesmo branch `feat/s4-m4-mobile-pwa`,entrada `e78206e`,correção `efe487b`.
AM4-01/P2:corpo inesperado em caminho público era persistido no precache;
reproduzido no Chromium e corrigido por identidade SHA-256 dos arquivos finais,
recusa de redirects/erros e validação das entradas lidas. AM4-02/P3:aviso de
falha assíncrona de instalação,sem confundir worker aposentado com falha.
55 migrations preservadas,nenhuma migration ou writer alterado nesta rodada.
Provas novas,limites e gates em
[S4_M4_AUDITORIA_INDEPENDENTE.md](S4_M4_AUDITORIA_INDEPENDENTE.md).
Fechamento:SQL/API487/487 mais3 provas PG adicionais separadas,domínio215/215,
componentes190/190 eAuth204/204(102 por motor,18,5min);Demo/PWA35+1 skip histórico.
Check/tipagens/build/bundle/lint aprovados,advisors154 sem bloqueantes conforme
classificação revisada. Runtime/fixturesAuth efe487b;f047a48 acrescenta somente
regressão unitária de leitura tardia. Stack parada,volume e64capturas preservados.
Auditoria recomenda deliberação futura de Draft,com ressalvas de memória/quota,
retenção e homologação física. Não é aprovação universal de AT/aceites históricos.
Publicação não autorizada;nada remoto executado. Os resultados abaixo continuam
históricos da implementação e não substituem as validações da auditoria.

## M4 aprovada e implementada localmente —06/11/2026

Base main `1235ac5692158217c80e9c30d6b07b8222f5e27d`, merge do PR21/M3.
CI pós-merge42305502731 confirmado success em core/database/web/first-use.
Branch única local `feat/s4-m4-mobile-pwa`; detalhes, critérios e gates em
[S4_M4_RELATORIO_IMPLEMENTACAO.md](S4_M4_RELATORIO_IMPLEMENTACAO.md).

Recorte aprovado M4-01A/02A/03A/04/05B/06/07/08: manifest/ícones/atalhos,
mobile/teclado, cache somente público, indisponibilidade offline genérica,
worker sem ativação/reload forçado e preferências próprias versionadas no servidor.
Apoio visual ao progresso é opcional e não altera fatos financeiros.
55 migrations locais (54 da base intactas +1 de metadados privados); nenhum
writer financeiro foi modificado. IM4-01 de consulta ao fechar conflito e
IM4-02 de reflow de título foram reproduzidos e corrigidos com regressões.

Fechamento local em07/11/2026: SQL/API487/487, domínio215/215, componentes178/178
e Auth integral202/202(101 por navegador,17,2min), código final `b0ac7b4`.
Build/tipagens/bundle/SQL lint aprovados;advisors154,nenhum bloqueante.
Resultados dirigidos e falhas intermediárias constam do relatório, sem atribuição
a execuções históricas. Não é homologação física nem autorização de publicação.

Sem push/PR/merge/deploy, banco hospedado ou serviço pago. Web Push real,
permissão de notificações, nativo/overlay, P4-09/check-ins, B14/XP e M5 fora.
Homologação física Android/iOS e leitor de tela continua pendente. Memória de
pedidos não sobrevive garantidamente a fechamento forçado/reload/logout.
Escala P3/AT-01/AT-06 e aceites M3/S4-A não recebem aprovação universal.
Os checkpoints abaixo preservam sua cronologia e não reabrem bloqueios M3 já
deliberados pelo proprietário nem proíbem este recorte M4 posteriormente aprovado.

## Revisão remota M3 — PR21,05/11/2026

Draft21 publicado inicialmente em6aedcbc. Dois P2 Codex reproduzidos e corrigidos
por migration aditiva12M3,total54: realização posterior a H e capacidade/identidade
de destinações no projeto.0/4 antes,4/4 depois;quinta regressão de ordinal removido.
Regressões ampliadas/CI/revisão do SHA corretivo em andamento;sem alegar merge apto
antes desses resultados. Nenhum writer/SQL incorporado/ACL/frontend alterado.
Instabilidade histórica WebKit segue inconclusiva,sem correção causal.

## Encerramento controlado Auth M3 —05/11/2026

Única integral:194/194 Chromium/WebKit,18,2min,código funcional820dbe6 com
coletor temporário sanitizado.20contextos observados passaram,nenhum bloqueio
capturado. Causa histórica inconclusiva,sem correção causal. Instrumentação
removida,fontes restauradas;tipagem/build/bundle aprovados,64capturas e volume
preservados.53migrations/seis P2 intactos;467SQL/API e215/149 anteriores mantêm
suas datas/SHAs. Exceção explícita do proprietário permite um único Draft com
ressalvas após esta integral. CI/Codex precisam do SHA publicado;merge depende
de deliberação posterior. Detalhes na auditoria M3.20aceites M3/87S4-A seguem NE.

## Coleta dirigida Auth/WebKit —04–05/11/2026

Código66783ad preservado. Fixture por página, transições e captura antes do
teardown validadas. Caso1/1 e contexto14/14 com única repetição14/14 passaram;
nenhuma ocorrência real bloqueada capturada. Controles: read72–76ms, proteção
505–513ms e saída após busy=false/dismiss=true. Causa segue inconclusiva;
sem correção especulativa, nova integral Auth ou publicação. Pacote local
ignorado test-results/webkit-diagnostic separa calibrações de controles reais.
Produto restaurado; build/tipagem/bundle aprovados,53migrations/seis P2 intactos,
64capturas e volume preservados, stack parada. Ver auditoria independente M3.

## Retomada dirigida Auth/WebKit —04/11/2026

Base786a40f/mainac82ffc. Falha do botão após recibo novamente reproduzida na
correção de compra S2 WebKit:13aprovados,1falho,83não executados. Causa não
demonstrada; observador não capturou estados nesse erro e foi corrigido por
arquivo. Lotes seguintes14/14 e16/16 passaram; não é correção causal. Componentes
dirigidos de recibo/replay13/13, build/tipagem/bundle aprovados. Nenhum produto,
SQL ou contrato alterado;467SQL/API e215/149 anteriores continuam históricos.
Gate Auth/publicação bloqueado; não houve push/PR/CI/revisão Codex. Testes e64
capturas restaurados, stack parada com volume preservado. Detalhes e próximo
passo mínimo na seção Retomada de S4_M3_AUDITORIA_INDEPENDENTE.md.

## Auditoria/publicação M3 —04/11/2026

Checkpoint da regressão após53migrations:467/467 SQL/API,770,79s, sem falhas/skips;
60M3 incluídos. Lint aprovado; advisors152, nenhum bloqueante. Upgrades
36→53 e50→53 populados aprovados;42migrations incorporadas intactas.
Auth final **BLOQUEADO**: primeira192/194, segunda interrompida após novo
timeout WebKit legado. Dirigidos8/8 e diagnóstico6/6 não comprovam correção
causal. Código377226b; nenhum push/PR por gate de regressão não satisfeito.
Demo17+1skip histórico,149componentes,215domínio e builds/bundle aprovados.
Gates e próximo diagnóstico limitado na auditoria; sem merge/M4/banco remoto.


Autorização posterior permite um Draft integrado após auditoria e regressão,
sem merge/deploy/M4 ou banco hospedado. Base main permanece `ac82ffc`.
Revisão inicial `d290f84`; AM3-01–06/P2 reproduzidos e corrigidos em migrations
aditivas9–11 e confirmação visual. Backend `4c9ba81`, UI `9b9e555`,
teste legado sincronizado `bf20912`. Total53migrations;42incorporadas preservadas.
Ver [auditoria](S4_M3_AUDITORIA_INDEPENDENTE.md) para reproduções, upgrades,
validações finais e gates, separados das provas históricas abaixo.

## Estado vigente — M3 integrada validada localmente,04/11/2026

D01-A–D11-A e os cinco esclarecimentos foram aprovados funcionalmente pelo
proprietário; implementação local autorizada numa branch única
`feat/s4-m3-planejamento-integrado`. Base main `ac82ffc` e pacote documental
`35fb6f8`. Projeções S4-B, metas/reservas, simulações e projetos com UI existem
localmente. Ler [relatório](S4_M3_RELATORIO_IMPLEMENTACAO.md) para contagens,
SHAs e gates efetivos, sem transportar números históricos da Central/M1/M2.

50migrations locais (42incorporadas intactas +8M3),5tabelas novas,13RPCs,
30funções privadas, ACL/RLS/manifesto/guardas e replay. Sem escrita de dinheiro.
Correções `cd2434b`/`bbd31d8` impedem exceder recursos e propagam perda de cobertura
às metas/projetos; ler evidências e gates finais no relatório.
Código final `6fb9ddf`, teste final `15df7fa`:215domínio,456SQL/API,145componentes,
Auth integral192/192 em `bbd31d8` e20E2E M3 finais (2novos/18repetidos),
demo17+1skip histórico. Check/tipagens/build/bundle/lint aprovados; advisors151
sem bloqueantes. Ajuste final de rótulo foi validado proporcionalmente, sem
alegar nova integral194/194. Stack parada, volume e64capturas preservados.
Reserva na mesma conta é permitida; sugestão estimada não é reserva executável;
prova auxiliar não soma ao progresso. Consumo integral não é deduzido além das
parcelas no caixa. Liberação hipotética não altera reserva persistida.

Limites explícitos de completude/custo permanecem, inclusive fatos card futuros
em relação ao corte e500séries/12meses. Homologação física/humana e risco P3 de
escala continuam abertos.20aceites M3 e87históricos S4-A não são aprovados
automaticamente. Orçamento mensal geral/rollover seguem no roadmap, fora desta
M3. Nenhum push/PR/merge/deploy/banco remoto/serviço pago/M4 autorizado ou feito.
Os checkpoints abaixo permanecem históricos e não revogam esta autorização.

## Estado vigente — Central incorporada e M3 em especificação,03/11/2026

PR20 MERGED: main `ac82ffc7424518571d348832ed0d54248520924e`, head incorporado
`1cb9e81a5adc48c09e8f8f3bb0e0494d7cb0cd68`. Merge em04/11 01:11:53UTC
(03/11 22:11:53−03). Main local avançada só por fast-forward; branch Central
preservada. Inventário Git42 migrations, sem alteração/execução nesta preparação.
Docker operacional sem containers; volume `supabase_db_financeiro-s0-test` preservado.

Preparação local em `docs/s4-m3-pacote-aprovacao`: [pacote M3](S4_M3_PACOTE_APROVACAO.md),
[decisões D01–D11](S4_M3_MATRIZ_DECISOES.md),
[arquitetura/fluxos](S4_M3_ARQUITETURA_PROPOSTA.md) e
[exemplos/aceites](S4_M3_CRITERIOS_E_EXEMPLOS.md). Recomendações A para deliberação
única, nenhuma decisão nova aprovada. Projeção permanece S4-B; recorrências S4-A.
Sem código M3, schema, RPCs ou migrations novas, publicação, deploy ou M4.
Os testes históricos da Central mantêm SHAs/datas próprios; não houve nova suíte
de produto nem reset por causa de documentação. Os87 aceites S4-A permanecem NE;
nova matriz M3 também NE. Próximo passo é aprovação funcional do pacote, não
implementação presumida. Registros abaixo preservam os checkpoints históricos.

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
[CENTRAL_CONTAS_RELATORIO.md](CENTRAL_CONTAS_RELATORIO.md).

Os checkpoints em curso/pendentes abaixo são históricos e preservam seus SHAs.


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

Main local sincronizada, nova branch feat/s4a-central-contas.36 migrations no Git,
Docker29.9.2 responde, nenhum container; volume financeiro-s0-test preservado.
Contrato de avulsas/identidades/lembretes preparado para deliberação; ainda sem
implementação. Ver [contrato proposto](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md)
e [relatório atual](CENTRAL_CONTAS_RELATORIO.md).20 decisões abertas preservadas.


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


## M2 integrada após merge M1 —02/11/2026

PR18 incorporado: base remota **3cd5a4f9686fab524399b63a52c02abf82cbbebb**, contém
M1 definitiva4238c5d e correções C04/C13. Nova branch
`feat/s4a-m2-interface-recorrencias-integrada` criada diretamente de origin/main;
originais M2b89ba0c/15 commits e M14238c5d preservadas. Transportados apenas os15
commits M2 com -x, sem reaplicar migrations ou commits M1. Conflitos documentais
em AGENTS/estado/índice conciliados; relatório C13 e SQL36 idênticos à main.

Código1d5215f: E2E real C13 com duas compras/refunds, C11 parcial com resposta
perdida/replay e invalidação automática Q03/Q04/UI; história/recibo preservados,
sem chamadas financeiras pela UI. A jornada revelou contraste4,36:1 no aviso,
corrigido localmente pelo token --action (6,53:1 claro);2/2 dirigidos passaram.
Não houve alteração de regra financeira, backend, T1, timeout ou ACL/RLS.

Regressão integral em execução; resultados antigos180/118/359/150 abaixo são
históricos. Cobertura e gates atuais ficam no relatório/auditoria M2. Permanece
necessária homologação humana;87 aceites integrais NE e20 decisões abertas.
Publicação Draft autorizada somente após validação; nenhum merge/deploy/M3/M4.

## Preparação de integração M1/M2 —02/11/2026

[Plano consolidado](S4A_M1_M2_PLANO_INTEGRACAO.md) criado sem transportar branches.
PR18 permanece Draft/não incorporado em c69b744, main4b665826; consulta atual não
encontrou run novo. Os quatro jobs da41242608484 continuam failure sem runner ou
etapas; annotations de cobrança/limite. Regularização atual não comprovada, sem
rerun: requer comprovação e nova autorização do usuário. Nenhum erro de testes
foi inferido desses jobs.

M2 recebida limpa em dc22c6d,14 commits exclusivos desde a1227ee; dois commits
M1 posteriores são apenas documentais. Código1fbd660 preservado,24/24 testes
dirigidos reexecutados nesta rodada; integral180/118/359/150 continua evidência
anterior, sem nova execução SQL/E2E. Este fechamento acrescenta um commit documental
aos14. Lista, conflitos AGENTS/estado, preservação do relatório M1 e procedimento
de reconstrução futura estão no plano. Sem novas regras ou funcionalidades.

Gates: M1 para merge bloqueada; M2 aprovada com ressalvas; estratégia aprovada;
publicação M2 recomendável após M1, reconstrução/revalidação e nova autorização.
Reload/metadata1000/homologação humana e avulsas continuam limites explícitos.
Feedback/20 decisões abertas,87 aceites integrais NE e limites AT-01/AT-06 preservados.

## Auditoria integrada M1/M2 — 02/11/2026

[PR18 M1](https://github.com/viniciusfs-seno/financeiro/pull/18) continua
Draft/não incorporado, head c69b744. A execução41242608484 falhou nos quatro
jobs sem runner/etapas; annotations de cobrança/limite, não erros de testes.
Liberação atual não comprovada: não houve rerun, gasto autorizado por inferência,
alteração da M1 ou tentativa de corrigir YAML por hipótese. Merge M1 não
recomendado antes de regularização, CI efetivo e revisão/autorização próprias.

M2 permaneceu na mesma branch/base a1227ee. Auditoria reproduziu e corrigiu
incerteza perdida após erro de outra tentativa, seleção invisível após falha de
página, corrida na consulta de recibo e count inválido como prova de ausência.
Código final em1fbd660 inclui retorno de foco ao acionador no WebKit, após
reprodução nos quatro tamanhos; ce929f1 sincroniza a fixture de histórico.
O pedido anterior permanece incerto até prova contratual suficiente; nenhum
novo UUID automático. Reload não recupera payload/UUID; histórico não é replay.
Metadata F08 limitada a1000 continua com erro explícito de incompletude e pode
impedir seleção C10/C12. Não houve nova função financeira para contornar limites.

Revisão visual e jornadas adicionais verificam Central sem soma dupla com fatura,
D desconhecido, temas/teclado/Radix e320/390/768/1440px. Homologação humana,
leitor de tela real, zoom nativo e dispositivos físicos permanecem pendentes.
Resultados finais, gates e lista exata para transporte futuro estão na
[auditoria M2](S4A_M2_AUDITORIA_FINAL.md). Preservar os resultados datados abaixo:
não são CI remoto nem execução no novo código. Os87 aceites integrais e20
decisões abertas continuam preservados. Sem publicação/transporte ou merge.

Novas provas: domínio180/180, componentes118/118, SQL/API359/359, Auth150/150
(75 Chromium+75 WebKit), check/tipagens/build/bundle/SQL S0/lint aprovados;
advisors97 sem bloqueantes. Código/testes1fbd660, fechamento documental posterior.
SQL/harness permanecem idênticos aos executados nessa rodada. Primeira integral
144/148 expôs retorno de foco WebKit: corrigido e revalidado, sem aumentar timeout.
Gates: CI M1 bloqueado; contratos M2/UX com ressalvas; regressões aprovadas;
integração não recomendada agora, até CI/revisão e merge M1 autorizado.
Stack encerrada pelo harness, volume e64 capturas preservados;49 regravações
desta rodada restauradas. Nenhum reset, SQL novo ou transporte executado.

## S4A-M2 — interface local,31/10/2026

Branch `feat/s4a-m2-interface-recorrencias`, base M1 explícita a1227ee; original
M1 preservada em c69b744, sem operação remota para atualizar/publicar referências.
Interface conectada para C01–C14/Q01–Q06, listagem, condições prospectivas,
calendário, obrigação/evidências, histórico/recibos, Central, lembretes internos
e ação rápida mobile. Avulsas/alertas externos/PWA/projeção não implementados.

Código local final **dacd4545676a6e1b18c5b19a4c8169bdd351a923**. Check e domínio
180/180, componentes109/109 (63 anteriores), SQL S0 e SQL/API359/359 (355
anteriores+4 leituras HTTP M2), lint SQL e advisors97 sem bloqueantes aprovados.
Build autenticado/bundle aprovados. Auth integral Chromium/WebKit **136/136**
em dacd454 (68 por navegador;120 anteriores+16 execuções M2),12,1min, sem
falhas/skips. Nenhum reset ou SQL novo. Stack encerrada pelo harness, volume
preservado e64 capturas históricas intactas;52 regravações E2E restauradas aos
bytes recebidos. Apta para revisão local com ressalvas de escala/metadata;
publicação/transporte remoto continuam não autorizados nesta rodada.

Prévia, confirmação explícita e replay integral conservam UUID/payload em memória
entre rotas; logout/reload não persistem pedido. Posição financeira pertence ao
backend. Leitura F08 usa owner_read existente, count exato e revisão textual;
se ausência não puder ser comprovada, falha explicitamente. Limite conservador
de1000 registros dessa metadata e demais riscos no
[relatório M2](S4A_M2_RELATORIO_INTERFACE.md). Os87 aceites integrais continuam NE;
AT-01/AT-06 não se tornam garantias universais pela existência da interface.
Sem push/PR/merge/deploy, modificação M1/ledger/35 migrations, banco remoto
ou início M3/M4. Feedback e20 decisões abertas preservados.

## Correção P2 C13 do PR18 —02/11/2026

[Relatório da correção](S4A_M1_CORRECAO_C13_PR18.md): comentário Codex4440263901
reproduzido em PG17.11. C11 parcial mantinha closed_by_refund incorretamente;
baseline7/10, três falhas reais após liberação/correção/replay. Código1d581c6
acrescenta somente a comparação exata dos conjuntos histórico/atual em função
privada, por migration aditiva20261102091247. São36 migrations;35 antigas intactas,
sem writers S0–S3, T1, RLS/ACL ou significado de LF-02 alterados.

Após instalação limpa,12/12 específicos e367/367 SQL/API aprovados,180 domínio,
63 componentes, tipagem/build/bundle/SQL lint aprovados; advisors97 sem bloqueantes.
Auth120/120 Chromium/WebKit aprovado. Limites finais constam no relatório. M2b89ba0c/15 commits
preservada, sem transporte.87 aceites integrais NE e20 decisões abertas mantidos.

Run41242608484 attempt2 passou nos quatro jobs em c69b744; bloqueio de billing
anterior não impediu essa tentativa. Novo SHA corrigido depende de seu próprio
CI e da revisão solicitada no mesmo PR18. Não autoriza merge ou auto-merge.

## Publicação Draft e revisão remota M1 —31/10/2026

[PR #18](https://github.com/viniciusfs-seno/financeiro/pull/18) aberto em Draft,
base main4b665826, branch feat/s4a-m1-motor-operacional. SHA inicial a1227ee,
dez commits/32 arquivos/nove migrations M1. Auto-merge desabilitado e nenhuma
outra branch publicada. A autorização posterior inclui publicação e correções
CI comprovadas na M1; não inclui merge, deploy, banco hospedado ou M2/M3/M4.

Conferência remota:32/32 patches iguais aos locais,26 migrations incorporadas e64
capturas preservadas; nenhuma mudança de código após04c6941 na publicação inicial.
Nova revisão estática dirigida sem outro P1/P2 demonstrado; IA-M1-02/P3 de escala
permanece aberto. Resultados dos quatro jobs, limites e gate de merge estão no
[checkpoint remoto do relatório](S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md#publicação-draft-e-revisão-remota-integrada-31102026).
Provas AT-01/AT-06 continuam delimitadas,87 aceites integrais NE, interface S4 e
homologação pendentes. Feedback/roadmap seguem propostas sem implementação.

**Bloqueio posterior:** #116/#117 em a1227ee passaram nos quatro jobs; a publicação
documental97c99ca disparou #118/#119, ambos failure em todos os jobs **sem steps**.
Annotations indicam falha de pagamentos recentes ou limite de gastos GitHub,
sem causa de produto demonstrada. Resolver Billing & plans é intervenção externa
do proprietário, não autorização de gasto ao agente. CI do HEAD **BLOQUEADO** e
merge **NÃO RECOMENDÁVEL** até nova execução integral dos quatro jobs no SHA
vigente. Não elevar limites, alterar CI ou solicitar reruns para contornar a conta.

## Recuperação, C04 e regressão M1 —31/10/2026

Checkpoint posterior à revisão abaixo. Docker Desktop fechado recuperado por uma
inicialização normal oficial, sem restart, exclusão de volume ou mudança de rede.
Stack local protegida `financeiro-s0-test`, host127.0.0.1, portas15420–15423.
Reset autorizado somente após confirmar fixture descartável e ausência de sessões
a preservar. PostgreSQL17.11 instalou35 migrations, incluindo a nona corretiva
`20261031192559_s4a_m1_cancel_segment_cut.sql`, rastreada em ef09da8.

IA-M1-01/P2 foi reproduzido antes da instalação (1/3, duas falhas23514 no COMMIT)
e validado depois:22/22 testes C04 com cortes, UUIDs controlados nas duas ordens,
protegidas, replay, duas conexões e rollback integral das13 estruturas. Código
validado: **04c694124a2841afcfad71e2c3792163498466bd**. Nova integral SQL/API
**355/355**, incluindo63 T2 e22 C04;38 provas concorrentes operacionais incluídas.
Domínio180/180, componentes63/63, check/tipagens/build/bundle/SQL S0/lint
aprovados. Advisors97 achados, nenhum bloqueante. **Auth Chromium/WebKit120/120**
em nova execução31/10, encerrada17:22−03, sem falhas/skips ou retries novos.

Os35 SQL recebidos, writers/contratos S0–S3 e roadmap da stakeholder permanecem
inalterados. Sem novo defeito de produção reproduzido além do C04 já corrigido;
a falha inicial de uma fixture ampliada foi corrigida no oráculo do teste.
IA-M1-02/P3 permanece risco de escala; AT-01/AT-06 delimitados às provas reais,
sem garantia universal. Os87 critérios integrais continuam NE, sem interface S4
ou homologação. Gates Docker/C04/regressões **APROVADOS**; segurança/integridade
**APROVADAS COM RESSALVAS** AT/escala; publicação Draft **RECOMENDÁVEL**,
dependente de autorização específica. Stack encerrada pelo harness, volume e64
capturas preservados;46 imagens regravadas pelo E2E foram restauradas aos bytes
recebidos. Encerramento e minuta do PR estão no
[relatório M1](S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md#recuperação-c04-e-fechamento-integral-31102026)
e na [auditoria](S4A_M1_AUDITORIA_INDEPENDENTE.md#recuperação-e-reprodução-postgresql-31102026).
Nenhum push, PR, merge, deploy ou funcionalidade futura foi executado.

## Histórico da revisão independente M1 —31/10/2026

[Auditoria atual](S4A_M1_AUDITORIA_INDEPENDENTE.md) revisou bad2cf0 contra
origin/main4b665826 após fetch. IA-M1-01/P2: o construtor de C04 reutilizava
corte/ordinal de segmento futuro conforme ordem dos UUIDs. Contraexemplo
estático demonstrado; nenhuma reprodução SQL nesta rodada, Docker indisponível.
Correção local ef09da8 em nona migration aditiva e três regressões PostgreSQL
preparadas, não instaladas/executadas. Oito migrations M1 anteriores e S0–S3/T2
intactas. Check/domínio180/180, tipagem web e componentes63/63 aprovados agora;
333 SQL/API/36 corridas/120 Auth continuam resultados29/10, antes da correção.

Gates atuais: integridade transacional para liberação e catálogo bloqueados até
prova C04; segurança apta no recorte revisado; compatibilidade com ressalvas;
publicação Draft não recomendável agora. Sem P1 novo identificado estaticamente,
sem novas garantias universais AT-01/AT-06. Os87 critérios integrais continuam NE.
Não houve novo reset, banco remoto, mudança de Windows, push/PR/merge/deploy
ou implementação de funcionalidades futuras. Os checkpoints abaixo são históricos.

## Descoberta e macroentregas futuras —31/10/2026

[Feedback](FEEDBACK_STAKEHOLDER_20261028.md): objetivos ponderados, viabilidade
de gasto, projetos/eventos, experiência sem pressão, acesso rápido mobile e Central
de Contas/lembretes. São propostas, sem contratos novos aprovados ou código.
[Plano pós-M1](PLANO_MACROENTREGAS_POS_M1.md) propõe M2 operacional/Central,
M3 projeção/planejamento e M4 mobile/engajamento; conforto é transversal desde M2.
D01–D20 ainda exigem validação; avulsas/lembretes precisam de modelos/serviços que
a M1 não oferece. Projeção/metas não podem duplicar saldo, obrigação ou reserva.
P4-01/08/09 e políticas detalhadas pertinentes seguem pendentes. O plano preliminar
e contratos S4-A/S4-B são preservados; nenhuma M2/M3/M4/S4-B foi iniciada.

## S4A-M1 — backend operacional entregue localmente —31/10/2026

PR17/T2 incorporado na main `4b6658263e8c97a15622bd3b7fa9f83380283bf1`.
Backend integrado em `feat/s4a-m1-motor-operacional`:14 comandos, seis consultas,
adaptadores somente leitura S0–S3, oito migrations aditivas e44 funções privadas.
As13 tabelas T2 são reutilizadas; não há ledger S4, DML cliente ou writer antigo
alterado. Código6454f55 validado em29/10:180/180 domínio,333/333 SQL/API (63 T2
e100 resultados M1 incluídos),63/63 componentes,120/120 Auth; SQL S0,
check/tipagens/build/bundle/lint/advisors aprovados.98 achados advisor não bloqueantes.
[Relatório M1](S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md) e
[matriz A01–A87](S4A_M1_MATRIZ_COBERTURA.md) registram provas, correções,
limitações e gates: A/D aprovados; B/C/E aprovados com ressalvas.
AT-01/AT-06 foram exercitados com operações reais, sem alegar comprovação universal.
Escala P3, meia-noite real, interface S4 e homologação permanecem pendentes/limitadas.
Fechamento documental31/10 não redata os testes29/10. Na retomada o Docker Engine
estava indisponível: sem nova execução PostgreSQL, reset ou db:stop alegado;
nenhum volume removido. As64 capturas históricas permanecem preservadas.
Os checkpoints T1/T2 abaixo permanecem históricos, inclusive suas proibições
de iniciar as etapas seguintes naquela autorização. Os87 aceites integrais
continuam NE. Próximo checkpoint: revisão independente e eventual autorização
para Draft PR; não iniciado frontend S4 ou S4-B. Nenhuma publicação, merge,
deploy ou banco remoto.

## S4A-T2 — reconstrução pós-PR16 —29/10/2026

PR16 incorporado na main35ce91e. Nova branch `feat/s4a-t2-integridade-pr`,
sem publicar, criada diretamente dessa base; original T2 permanece em6163fae.
Transporte por patch do diff direto das árvores finais, nove arquivos T2,
sem rebase/merge ou reaplicação de commits da manutenção. Commit c4baf9a tem
árvore idêntica à original; SQL/testes/AF-01–03 preservados. Somente quatro docs
recebem novos checkpoints, sem alterar os relatos históricos abaixo.

Reinstalação local e regressões repetidas:180/180 domínio,233/233 SQL/API
(63 T2),63/63 componentes e120/120 Auth, lint/tipagens/build/bundle/advisors
aprovados. Gate reconstrução APROVADO, integridade/regressões APROVADO COM
RESSALVAS históricas e publicação Draft RECOMENDÁVEL mediante autorização.
Stack encerrada, volume e64 capturas preservados. Resultados e limites nos
complementos do [relatório](S4A_T2_RELATORIO_INTEGRIDADE.md) e da
[auditoria](S4A_T2_AUDITORIA_FINAL.md). Os87 critérios integrais continuam NE,
AT-01/AT-06 parciais; sem comandos S4, publicação ou início de T3.

## S4A-T2 — auditoria adversarial final local —29/10/2026

Auditoria do HEAD8ce9a75, com três defeitos P2 reproduzidos e corrigidos em
cb84381: primeira materialização fora da versão vigente, meio incompatível com
evidências correntes e prova nova de refund sobre alocação liberada. F05 mantém
PK/modelo; UPDATE planejado, partição multi-linha, histórico e protegidas testados.
SQL/API233/233 (63 T2), domínio180/180, componentes63/63, lint/tipagens/build/
bundle e advisors aprovados. [Auditoria final](S4A_T2_AUDITORIA_FINAL.md) registra
reproduções, evidências, resultado Auth final, gates e riscos residuais.
Auth final120/120 no cb84381, após todas as correções. Gates: físico APTO,
segurança APTO no recorte T2 fechado, compatibilidade APTO COM RESSALVAS e PR
RECOMENDÁVEL mediante autorização posterior. Stack encerrada, volume e64
capturas históricas preservados; nenhum temporário rastreado.

Escrita S4 continua fechada para clientes, sem RPCs de negócio ou frontend S4.
Os87 aceites integrais permanecem NE; AT-01/AT-06 têm comprovação parcial e
dependências T3/T5. Preparação para PR não autoriza publicação ou início de T3.
As seções abaixo preservam resultados históricos, inclusive contagens anteriores.

## S4A-T2 — retomada física local —29/10/2026

Manutenção de portas transportada com autorização expressa e cherry-pick -x,
sem conflitos; portas15420–15423 e verificações estritas preservadas. Duas
migrations S4 instaladas em PostgreSQL17.11,13 tabelas com RLS, DML cliente
negado, manifesto privado e guardas por linha/diferida. Lacunas estruturais
reproduzidas foram corrigidas sem alterar writers/contratos S0–S3.
Resultados e gates efetivos no [complemento T2](S4A_T2_RELATORIO_INTEGRIDADE.md#retomada-autorizada-e-evidências-físicas-29102026).
Nenhuma RPC de negócio/consulta S4, frontend S4 ou fatia T3 iniciada.
Final local:180/180 domínio,63/63 componentes,224/224 SQL/API (54 T2),
Auth120/120, lint/advisors/build aprovados. Infraestrutura apta para revisão;
recomendável solicitar autorização T3 após essa revisão, sem início automático.
Stack encerrada, volume preservado. Provas financeiras de comandos ainda pendentes.
Os87 critérios integrais continuam NE; provas AT-01/AT-06 são parciais e não
substituem as transações futuras T3/T5. As intermitências de browser da manutenção
permanecem documentadas, sem alegação de correção. Publicação não autorizada.

## Histórico S4A-T2 — checkpoint local incompleto — 28/10/2026

T1 incorporada pelo PR #15, merge `f60a03eccecd332cf1f1266c95d5d8a2ff790215`.
Main sincronizada por fast-forward e branch nova `feat/s4a-t2-integridade`.
Infraestrutura T2 autorizada separadamente; duas migrations aditivas com13
tabelas/ACL/guardas escritas, **nenhuma instalada ou validada em PostgreSQL**.
O Windows reservou55355–55454 e impediu Docker de publicar55422; stack parada,
sem reset, volume preservado. Não se alteraram portas ou proteções do harness.

Typecheck, lint, check e domínio180/180 aprovados.17 testes físicos tentados,
17 falhas na preparação da conexão; nenhum SQL executado. SQL S0–S3, catálogo,
RLS/COMMIT/concorrência e instalação continuam pendentes. Os87 critérios
integrais permanecem NE. [Relatório T2](S4A_T2_RELATORIO_INTEGRIDADE.md) distingue
pendências da própria T2 de T3/T5. Gate: infraestrutura incompleta; não recomendar
T3. Sem comandos/consultas S4, alterações de writers S0–S3, push/PR/merge/deploy.
Históricos abaixo preservam o estado das respectivas entregas.

## S4A-T1 — domínio puro local — 28/10/2026

PR #14 incorporado à main por `384dc4b1c39dd14f4a6ac84c0c270af4fe09a2f2`.
Branch `feat/s4a-t1-dominio`, criada após fast-forward da main sincronizada,
árvore inicialmente limpa. Autorização expressa limitada a TypeScript puro,
testes e commits locais; não aprova SQL, modelo físico ou infraestrutura.

Implementados calendário civil semanal/mensal/anual, K estável, versões e
protegidas, DF-01, pausas/cancelamento, reagendamento, V/D/E, capacidade N→1,
dispensa/abatimento/reabertura, prova LF-02 e reavaliação explícita de evidências.
Sem escrita financeira, relógio global, browser ou banco. Interfaces, cobertura,
resultados e dependências no [relatório T1](S4A_T1_RELATORIO_DOMINIO.md).

Os87 critérios integrais continuam NE; somente recortes de domínio foram testados.
S4-A não concluída, sem API/frontend/persistência. AT-01/06 e PG01–PG16 continuam
pendências empíricas. T2 exige revisão técnica e autorização específica; sem
push/PR/merge automático. Os checkpoints documentais abaixo são históricos,
inclusive suas restrições de implementação, sucedidas somente no alcance T1.

## Encerramento S3 e checkpoint documental S4 — 27/10/2026

S0–S3 concluídas na `main`. [PR #13](https://github.com/viniciusfs-seno/financeiro/pull/13)
encerrado por merge `5631ee30479f39ba15363b5a22b1998b75082126`; head final da entrega
`d12b30bfa599d8bdc229f9591cb60b305cf122f1`. Cinco migrations S3 incorporadas,
listadas no [fechamento do relatório](RELATORIO_S3.md#encerramento-pos-merge-s3).
Importação OFX/CSV, revisão, reconciliação, identidades, regras pessoais, recibos
e desfazer auditável fazem parte da base atual, com D1–D7 preservadas.

Validação automatizada final já registrada: domínio **106/106**, componentes
**61/61**, SQL/API **167/167**, Auth E2E **120/120**, mais quatro diferenciais do
Panorama e controles HTTP de 500 e histórico até 2.000. O
[CI remoto #102](https://github.com/viniciusfs-seno/financeiro/actions/runs/40573950866)
aprovou `core`, `database`, `web` e `first-use` no head final. A
[revisão final de código](https://github.com/viniciusfs-seno/financeiro/pull/13#issuecomment-6452694523)
não encontrou novos problemas relevantes. Não são novas execuções da tarefa
documental, nem certificação de segurança ou homologação humana.

**Homologação humana S0–S3 pendente:** todos os itens do
[checklist](CHECKLIST_VALIDACAO_MANUAL.md) continuam não executados. Persistem os
limites de dados fictícios, formatos homologados por subset, carga testada e
as ocorrências históricas inconclusivas específicas de undo/WebKit. Sem deploy,
projeto Supabase hospedado ou autorização de uso com dados financeiros reais.

**Checkpoint documental S4-A:** o proprietário confirmou diretrizes preliminares
P4-02/03/04/05/06/07/10/11/12, com alcance no
[registro de decisões](S4_REGISTRO_DECISOES.md). Incluem múltiplos pagamentos
parciais de uma ocorrência; P4-01/08/09 continuam pendentes. O pedido atual chama
A de recorrências/ocorrências/vínculos e B de projeção, diferindo do plano histórico.
[Contrato A](S4_A_CONTRATO_RECORRENCIAS.md) agora consolida A-DC01–A-DC10 e
AJ-01–AJ-04 aprovadas funcionalmente pelo proprietário nesta conversa. As quatro
ambiguidades foram resolvidas: segmentação estrutural, D atual no corte recomposto,
devolução ambígua podendo permanecer pendente e calendário pela data ajustada.
[Critérios A](S4_A_CRITERIOS_ACEITE.md):87 cenários NE, preservados os79 anteriores;
nenhum teste S4 executado. PF-A01/PF-A02 aprovadas funcionalmente: recursos
arquivados preservam história e tornam configuração futura pendente; V=null,
V=0, D positivo e dispensa explícita são distintos. O
[desenho técnico](S4_A_DESENHO_TECNICO_PROPOSTO.md) é proposta aguardando revisão,
sem autorização de schema, RPC, migration ou implementação. PF-P01 aprovada
funcionalmente em28/10/2026: dispensa integral sem E positivo, abatimento por
revisão de D após pagamento, excesso sem crédito automático e reabertura explícita.
LF-01 aprovada: reabertura com D desconhecido, mesma identidade/histórico, sem
quitação antes de nova confirmação. LF-02 aprovada: encerramento por estorno
integral comprovado/aplicável, preservando bruto/líquido, distinto de dispensa,
pagamento e fatura; prova corrigida reavalia a conclusão.
A [auditoria adversarial](S4_A_AUDITORIA_TECNICA.md) registra8 achados de projeto
(2 P1/6 P2), sem bugs de produto reproduzidos. Seção10 e
[protocolos](S4_A_PROTOCOLOS_INTEGRIDADE.md) sucedem o gate B histórico:
**GATE A — apto para submeter desenho técnico à aprovação**. AT-01/06 possuem
protocolos propostos, aguardando validação; P2 têm encaminhamento concreto.
Provas de locks, guardas, cursores e carga não foram executadas; implementação
e detalhes físicos continuam sem autorização.
Plano/análise históricos preservados.

**Tradução física documental — 28/10/2026, base `b197b774`:**
[modelo físico proposto](S4_A_MODELO_FISICO_PROPOSTO.md) descreve 13 tabelas novas,
PK/FK/índices/guardas e papéis; [contratos de operações](S4_A_CONTRATOS_OPERACOES_PROPOSTOS.md)
propõem 14 comandos e seis consultas. Usam a unicidade de linhas já acrescentada
em S1-C, sem alterar S0–S3. Manifesto privado mantido após comparação de alternativas;
guardas por linha exigem plano atual e guarda diferida confere a operação completa.
Pareceres: especificação completa para revisão técnica; recomendável solicitar
autorização somente após aceite expresso das propostas, com testes obrigatórios
durante desenvolvimento. Gate A anterior é histórico, não autorização atual.
79 critérios/16 grupos PostgreSQL continuam não executados. Sem banco, benchmark
ou teste de produto; comportamento de locks/ACLs/desempenho continua não provado.
Retirada manual de encerramento LF-02 válido por nova exigência do fornecedor
permanece fora do catálogo inicial até deliberação própria, sem reutilizar LF-01.

**Fechamento do planejamento S4-A — 28/10/2026, base `0de4770`:** DF-01 aprovada
expressamente pelo proprietário e integrada ao contrato funcional: direction
income/expense imutável na série; nature recurring_bill/subscription alterável
nos dois sentidos, prospectivamente por C02, apenas em livres. F03/F05 versionam;
F06 mantém natureza das protegidas; C14 não altera os dois campos. Mesma série,
segmento/K, sem efeito em D/E/ledger e sem novas regras financeiras por classificação.
Nova direção exige série nova, sem migração automática de vínculos/pagamentos.

Contrato funcional consolidado,20 decisões,13 tabelas/14 comandos/seis consultas
propostos e87 cenários NE (79 preservados+8 DF-01). Especificação pronta para
apreciação técnica final; revisão dirigida não identificou outra decisão funcional
necessária ao escopo inicial. Aprovação técnica e autorização de implementação
ainda não concedidas. AT-01/06, concorrência, RLS, guardas/COMMIT, replay e carga
continuam pendências empíricas nos16 grupos PostgreSQL futuros. Protocolos
mantidos sem alteração; nenhum teste de produto, banco ou benchmark executado.
Para iniciar S4A-T1, primeiro aceitar o desenho e autorizar a fatia expressamente;
definir então branch/base e implementar domínio puro, sem antecipar migrations
ou frontend. Push/PR/merge da documentação exigem autorização própria.

**Próxima etapa:** revisar/aceitar ou ajustar os protocolos e contratos técnicos antes de autorizar
execução; divisão global [S4-A–F](S4_PLANO_PRELIMINAR.md) ainda não integralmente aprovada. Recorrências,
projeção geral, orçamentos, metas/projetos e hábitos ainda não implementados;
a projeção de compromissos de cartões S2 já existe. Aceite funcional não aprova
detalhes técnicos nem autoriza mudar banco ou frontend. Esta tarefa
autoriza somente documentação/commits locais, sem operações de banco.

## Histórico das revisões S3 anteriores ao merge

Os registros abaixo conservam os estados e resultados de cada rodada. Referências
a PR aberto, branch própria, CI pendente ou bloqueio pertencem à data indicada;
o encerramento atual é o registro acima, sem reescrever as execuções antigas.

**Estabilização SQL — conclusão de 27/10/2026, base `62009c9`:** os cancelamentos
de prévia/confirmação foram reproduzidos com estatísticas internas e isolados em
consultas que repetiam trabalho antes de resolver o cabeçalho por UUID. Nova
migration aditiva `20261027130000_s3_import_lookup_bounds.sql` estabiliza candidatos
S3 e a busca da guarda de classificação S1, preservando integralmente seus demais
predicados, assinaturas, ACL e contratos. Nenhuma migration existente foi editada.
As primeiras 501 verificações de classificação caíram de 3.112 ms para 13 ms;
seis buscas de candidatos concluídas, de 8.293 ms para 272 ms. O mesmo prefixo
antes falhava 73/74 e passou 74/74 após a correção.

Validação final sem instrumentação: domínio **106/106**, componentes **61/61**,
SQL/API **167/167**, diagnóstico HTTP até 2.000 anteriores aprovado, demo
**17 + 1 captura duplicada historicamente ignorada**, Auth **120/120** nos dois
motores. Instalação, lint/tipagens/builds, SQL S0, quatro diferenciais do Panorama,
concorrência/RLS/COMMIT, SQL lint/advisors e bundle aprovados; npm completa e
produção sem vulnerabilidades. Timeout SQL permanece em **8 segundos**.

**Pronto para nova revisão remota**, sem push/merge/deploy automático. A causa
específica do timeout antigo de undo não foi reproduzida; não confundir sua
pendência histórica com o cancelamento de prévia/confirmação agora corrigido.
A intermitência WebKit histórica também não é declarada resolvida pela execução
verde atual. A migration do Panorama permanece intacta e equivalente. Capturas
históricas preservadas, stack encerrada. Resultados e limites no último complemento
do [relatório](RELATORIO_S3.md) e da [auditoria](AUDITORIA_PREVENTIVA_S3.md).

**Histórico — primeira investigação SQL de 27/10/2026, base `62009c9`:** preservados os quatro
commits locais anteriores. O timeout histórico do undo não foi reproduzido em
histórico progressivo e em ciclos HTTP com milhares de registros, antes/depois
de ANALYZE; sua causa continua inconclusiva. A integral revelou cancelamentos
adicionais na prévia/confirmação, localizados em `import_candidates` e depois
`guard_classification`. O protótipo de ordem de avaliação não resolveu a sequência
sensível ao estado e foi retirado. Nenhum SQL de produção ou migration foi alterado.
A consulta do Panorama passou na comparação
com o SELECT S1 original e um oráculo BigInt, incluindo S1/S2, correções, cortes,
RLS e concorrência. Cobertura e ressalvas no novo complemento da
[auditoria](AUDITORIA_PREVENTIVA_S3.md#investigação-final-do-desfazer-e-revisão-sql-do-panorama--27102026)
e do [relatório S3](RELATORIO_S3.md). Final: domínio 106/106, componentes 61/61,
SQL/API **160/161** (novo histórico falha por 57014), Auth 120/120 na repetição
final, com falha intermitente WebKit anterior preservada; demais builds,
SQL/lint/advisors/auditorias aprovados. **Merge não recomendado** enquanto a causa
dos cancelamentos no histórico não for isolada. Nenhum commit novo; testes/docs
locais para revisão, stack encerrada e capturas históricas preservadas.
Resultados abaixo continuam históricos.

**Whitespace OFX — rodada sobre `6d9a146`, 26/10/2026:** limite de campo agora
se aplica a escalares, sem somar indentação de agregadores/ROOT. Texto estrutural
inesperado, filhos em escalar XML desconhecido e prefixo não reconhecido são
recusados; layout de fechamento escalar SGML omitido é separado com limites
preservados. Cinco defeitos do parser comprovados. O novo fluxo de 500 linhas
também revelou timeout na leitura do Panorama após desfazer: consulta de
correções correlacionada em migration S3 aditiva, sem mudar D1–D7, RLS ou cálculos.
Matriz metamórfica nos quatro perfis e fluxo worker/HTTP de 500 linhas no
[relatório S3](RELATORIO_S3.md) e na
[auditoria](AUDITORIA_PREVENTIVA_S3.md#complemento-de-invariância-estrutural-ofx).
As contagens das seções anteriores de revisão abaixo são históricas.
Rodada final: domínio **106/106**, componentes **61/61**, SQL/API **155/155**,
Auth **120/120** (60 por motor); demo 17 + uma captura histórica duplicada
ignorada. Builds, lint/advisors, auditorias npm e bundle aprovados; stack encerrada
e capturas preservadas. Ressalva: timeout isolado no undo em banco acumulado dos
diagnósticos continua sem causa isolada; não declarar resolvido pela integral
limpa nem encerrar o PR antes de investigar essa escala. Sem push/merge/deploy.

**Decodificação OFX — rodada sobre `2b53b6a`, 26/10/2026:** corrigidos o P2 de
dupla interpretação de entidades e cinco defeitos relacionados comprovados
(espaços codificados, estrutura textual, Unicode/referências, finais XML e
TRNAMT ambíguo). FITID/fonte preservam conteúdo lógico e distinções legítimas;
exclusão explícita de linhas problemáticas continua sem conteúdo bruto no banco.
Worker/UI, claims e reconciliações S1/S2 têm regressões próprias; nenhuma
migration, RPC, contrato D1–D7 ou dependência foi alterado. Resultados e limites
desta rodada no complemento do [relatório S3](RELATORIO_S3.md) e na
[auditoria preventiva](AUDITORIA_PREVENTIVA_S3.md#complemento-de-decodificação-ofx).
Rodada final: domínio 82/82, componentes 61/61, banco 155/155, demo 17 + uma
captura duplicada ignorada e Auth 114/114 (57 por motor). Auditorias npm zeradas,
bundle sem chave administrativa, stack encerrada e capturas preservadas. CI e
revisão remotos dependem de publicação autorizada; checklist humano pendente.
Os números e a ocorrência WebKit da seção seguinte são históricos.

**Claim ativo após correção — rodada sobre `4d60211`, 26/10/2026:** três P2
comprovados: reconciliação de claim ativo corrigido e timeout no desfazer de 500
criações via HTTP, além de ordem instável de identidades no snapshot entre planos
SQL. Correções na mesma branch S3. Uma reconciliação
explícita ao descendente compatível agora cria evento imutável de metadados,
desativa só a projeção ativa anterior e estabelece o único claim ativo no alvo
escolhido. Índices únicos originais preservados; nenhum lançamento financeiro
adicional, alteração de original/correção ou migração automática de alvo.
Histórico/recibo registram origem; undo atua só no vínculo, respeita dependentes
e não libera identidade de fato ainda efetivo. Prévia e UI identificam correção
e exigem escolha explícita; detalhes no [relatório S3](RELATORIO_S3.md) e na
[auditoria preventiva](AUDITORIA_PREVENTIVA_S3.md).

Primeira migration S3 ajustada com `import_claim_reconciliations`, RLS/grants
mínimos e guardas diferidas. Reset protegido do banco local descartável necessário
para a versão anterior. Arquivos S0–S2, regras S3, cache de datas, assinaturas,
locks e D1–D7 preservados. Rodada final: domínio 54/54, componentes 61/61, banco
151/151, demo 17 + uma captura duplicada ignorada; Auth 104/104 nos dois motores.
Auditorias npm completa/produção zeradas; builds, SQL e advisors sem bloqueante,
bundle sem chave administrativa, stack encerrada e capturas históricas preservadas.
Uma ocorrência anterior de timeout WebKit permanece registrada no relatório,
sem causa conclusiva e sem alteração de prazos/testes; isolados e integrais
posteriores passaram. Não foi classificada como outro defeito corrigido.
Avaliação humana e CI remoto não são
presumidos. Sem push, merge, deploy, banco remoto, dados reais ou avanço funcional.

**Auditoria preventiva S3 — 26/10/2026:** revisão do PR #13 sobre `87b77ad`,
na mesma branch `feat/s3-importacao-extratos`. Seis defeitos confirmados:
exclusão de datas futuras sem usar relógio/snapshot antigo do navegador;
identidade histórica após substituição efetiva; resumo bruto ambíguo;
fronteiras de mapping RPC; conferência incompleta do recibo; lote máximo de
500 linhas que excedia o limite HTTP existente. Diagnóstico, reproduções
anteriores às correções e suspeitas não confirmadas estão na
[auditoria preventiva](AUDITORIA_PREVENTIVA_S3.md) e no
[relatório S3](RELATORIO_S3.md). Retenção da prévia não foi comprovada como
bypass; comparação de snapshots no servidor e replay integral foram preservados.

Migration S3 ainda não incorporada ajustada, com nova migration técnica privada
de prova de fuso por transação. Esta otimiza o helper temporal S1 em runtime,
sob verificação do contrato original, mantendo dono/dia/fuso revalidados e sem
aumentar timeouts. Arquivos de migrations S0–S2, contratos D1–D7, constraints
financeiras, RLS/grants públicos, assinaturas, compensações e lockfile preservados.
Quem já aplicou a S3 anterior precisa de reset **somente do banco local
descartável protegido**. Nenhuma migração remota ou infraestrutura hospedada.

Validação desta rodada em Node 24.22.1 / undici 7.30.1: domínio 54/54,
componentes 59/59, banco 121/121; demo 17 aprovados e uma captura duplicada
intencionalmente ignorada; Auth 98/98 em Chromium e WebKit. Builds, lint/tipagem,
SQL, advisors sem bloqueante e bundle sem chave administrativa aprovados.
Auditorias npm completa/produção com zero vulnerabilidades. Stack encerrada e
capturas históricas preservadas; resultados e falhas intermediárias no relatório.
Sem push, merge, deploy, dados reais ou avanço funcional. Avaliação humana e
novo CI remoto no SHA publicado permanecem pendentes.

**Revisão P2 — identificadores externos, 25/10/2026:** apontamento de `532bd73`
corrigido na mesma branch S3. CSV/OFX marcam IDs acima de 300 pontos de código
Unicode como problema, sem truncar nem enfraquecer a identidade; exclusão exige
motivo e envia/persiste somente ordinal, decisão e motivo. NUL CSV e motivos
JSON não textuais também têm regressões. Duas falhas WebKit na primeira integral
levaram à correção do foco inicial de navegação, antes da pintura, com dois
testes de componente que reproduziam o defeito. Diagnóstico e falhas intermediárias
preservados no [relatório S3](RELATORIO_S3.md).
Validação própria final: domínio 52/52, componentes 51/51, banco 99/99, Auth 86/86;
demo 17 aprovados e uma captura duplicada intencionalmente ignorada. Lint/tipagem,
SQL, builds, bundle sem chave administrativa, advisors sem bloqueante e auditorias
npm com zero vulnerabilidades. Node 24.22.1/undici 7.30.1. Stack encerrada e
capturas históricas preservadas. Só duas guardas de tipo do motivo na migration
S3 ainda não incorporada foram ajustadas; reset local descartável necessário para
bancos já inicializados. D1–D7 e garantias financeiras/migrations S0–S2 preservados.
Sem push, merge, deploy ou aprovação humana/CI remoto presumidos.

**Revisão adicional — abertura e datas próximas, 25/10/2026:** P2 apontados em
`f143f68` corrigidos na branch S3. Abertura efetiva pode ser vinculada pela
partida bancária exata, sem criar receita nem compensação ao desfazer o vínculo.
Candidatos ±3 dias exigem confirmação distinta para criar, por linha/conta/valor
assinado; link/duplicate mantêm data exata. A interface aplica a mesma janela e
explica datas divergentes. Diagnóstico e execução própria no novo complemento do
[relatório S3](RELATORIO_S3.md); números dos complementos anteriores são históricos.
Migration S3 ainda não incorporada ajustada: banco descartável anteriormente
inicializado precisa de reset local protegido. D1–D7 e migrations S0–S2 preservados.
Validação própria: SQL/API 95/95, domínio 41/41, componentes 49/49, Auth 82/82;
demo 17 aprovados e uma captura duplicada ignorada. SQL, lint, advisors, builds e
auditorias npm aprovados. Stack encerrada e capturas históricas preservadas;
sem push, merge ou aprovação humana presumida. Detalhes e falhas intermediárias
no relatório, sem usar resultados anteriores como validação desta revisão.

**Complemento de revisão — 25/10/2026:** novo P2 do PR #13 em `d18c5df` corrigido
no parser OFX: origem única do extrato selecionado e `ACCTTYPE` explícito restrito
a CHECKING/SAVINGS/MONEYMRKT. CREDITLINE/CD/outros tipos e tipo ausente são
recusados antes da revisão, sem presumir natureza pela conta de destino.
Política detalhada no [guia S3](GUIA_USO_LOCAL_S3.md); regressões e resultados desta
revisão no complemento de 25/10 do [relatório S3](RELATORIO_S3.md). Contrato D1–D7,
migrations e correções P2 anteriores preservados. Os números de 24/10 abaixo são
históricos e não substituem a nova validação.
Validação desta revisão: domínio 41/41, componentes 49/49, SQL/API integral
90/90 e E2E autenticado 78/78. Os quatro conjuntos CI foram reproduzidos
localmente; builds, SQL, lint e advisors aprovados. Stack encerrada, capturas
históricas preservadas; sem publicação automática nem aprovação humana presumida.

**Atualização S3 — 24/10/2026:** manutenção incorporada pelo PR #12, merge
`90af98efccb27c520a8ec6bddf3a3a6753f7c9d0`, confirmado na main após fetch/ff-only.
S3 completa autorizada em `feat/s3-importacao-extratos`; preparação documental
concluída, com [plano](S3_PLANO_IMPLEMENTACAO.md),
[contrato D1–D7 aprovado](S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md),
[matriz de aceite](S3_CRITERIOS_ACEITE.md) e [relatório](RELATORIO_S3.md).
Decisões D1–D7 aprovadas pela resposta “Aprovo” ao checkpoint `e196e03`.
S3 implementada na branch própria: parsing em worker, revisão, confirmação atômica,
vínculos, recibos, histórico, regras pessoais e desfazer conservador. Novas migrations
aditivas 20261024061811/20261024062126. Guia em [GUIA_USO_LOCAL_S3.md](GUIA_USO_LOCAL_S3.md).
Resultados próprios no relatório S3; medições abaixo são históricas S0–S2/manutenção.
Validação inicial S3: domínio 29/29, componentes 49/49, SQL/API 87/87, Auth 70/70 e
demo 17 aprovados + uma captura duplicada ignorada; lint/advisors/builds aprovados.
Auditorias npm sem achados; bundle sem chave administrativa; stack encerrada.
PR #13 aberto em `3e397b6`; as correções locais dos dois P2 da revisão automática
registram diagnóstico, regressões novas e resultados próprios no complemento do
relatório S3. Para banco descartável que aplicou a migration S3 anterior, é
necessário reset local protegido; S0–S2 e contrato D1–D7 permanecem preservados.
Validação final dos P2: domínio 29/29, web 49/49, banco 90/90 e Auth integral
76/76; SQL, lint, advisors e builds aprovados. Stack encerrada e capturas
históricas preservadas. Falhas intermediárias estão registradas no relatório.
Revisão humana e CI dos novos commits dependem da publicação autorizada;
sem push/merge automático.

**Referência: 24/10/2026.** S0 aprovada e incorporada pelo PR #1; planejamento
e S1-A/B incorporados pelos PRs #2–#5; contratos S1-C, C1 e C2 incorporados pelos
PRs #6/#7/#8. S1 concluída e incorporada pelo proprietário no PR #9,
merge `2789bdc`, incluindo a revisão P2. O contrato detalhado S1-D foi aprovado
explicitamente e implementado. Plano S2 D1–D6 aprovado pelo proprietário na
conversa; complemento de correções/integração S0 aprovado explicitamente em
16/10/2026. S2 concluída e incorporada pelo PR #11, merge
`38845f13ce72e23061e93c88095efa846e09ccf8`. Workflow #80 aprovado nos quatro jobs
em `6fcde07`, incluindo a correção Windows CRLF/LF. Manutenção técnica em
`chore/s2-seguranca-ci-docs`, com resultados próprios no relatório pós-S2.
Não há implantação, projeto Supabase hospedado ou dados reais.

## Implementado na main

- S0 preservada: domínio `bigint`, datas civis, parcelas exatas, diário balanceado
  e imutável, idempotência, RLS por proprietário e saldo por corte. Nenhuma
  migration antiga ou assinatura S0 foi substituída.
- `/demo/*` continua uma amostra identificada, sem API ou persistência financeira.
- S1-B/C2 incorporadas: Auth local por senha, sessão por aba, onboarding atômico,
  contas técnicas protegidas, abertura e conta manual adicional com revisão,
  recibo e recuperação por replay com comparação integral do payload.
- `/app/novo-lancamento`: receita, despesa à vista e transferência próprias,
  revisão antes de gravar, categoria opcional, limite monetário exato, data civil
  até a referência do banco. UUID estável e bloqueio contra submissão simultânea.
- `/app/movimentacoes`: filtros de período, natureza, conta, categoria,
  não classificados e descrição literal; paginação por cursor ligado a espaço
  e filtros. Detalhe com todas as partidas e metadados autorizados.
- Ajustes → Categorias: criação e arquivamento, catálogo opcional sem seed;
  classificação com motivo, revisão otimista e trilha append-only. Categoria
  não duplica saldo nem movimenta dinheiro; arquivamento preserva referências.
- Correção auditável aprovada: original preservado, inversão exata na data
  original e substituto opcional na mesma transação. Abertura, receita, despesa
  e transferência de formato suportado; não corrige compensação nem cartões.
  Unicidade por original, replay, cadeia de substitutos e guarda diferida.
- Panorama: saldo atual separado de saldo antes/até o período, receitas e
  despesas à vista líquidas de correções, últimos registros. Valores agregados
  são calculados no banco e transportados como texto; nenhuma projeção fictícia.
- Estados de consulta, vazio, erro, conflito, resultado incerto e leitura após
  gravação; modo discreto e temas reutilizados. Nenhum rascunho ou dado financeiro
  persistido pelo cliente. Somente Auth usa `sessionStorage` por aba.
- Migrations aditivas 400/500/510/520/530: leituras invoker com RLS, correção
  transacional definer restrita e resumo exato. Tabelas novas sem DML direto.
- Revisão P2 do PR #9: a guarda privada da correção confere todas as partidas
  do substituto, inclusive soma zero, sinais, conta técnica e destino canônicos.
  Sem mudança de contratos ou frontend; evidências no complemento do relatório S1.

## Validação e evidências

Consulte [RELATORIO_S1.md](RELATORIO_S1.md) para resultados e avaliação de aceite.
Revisão P2: banco **51/51** local, domínio 11/11, SQL S0, lint e advisors aprovados,
sem ampliar exceções. As três regressões novas cobrem partidas e contrapartidas
do substituto e rollback real no COMMIT.
Entrega inicial: domínio 11/11, banco 48/48, componentes 40/40, novas jornadas Auth 14/14,
demo 17 aprovados e uma captura duplicada intencionalmente pulada; SQL, lint,
advisors e builds aprovados. CI da implementação `68c8d1d`: quatro jobs aprovados,
incluindo Auth completo 54/54. O
[CI final `ed2325c`](https://github.com/viniciusfs-seno/financeiro/actions/runs/38801868889)
também aprovou os quatro jobs, com banco 51/51 e Auth 54/54, antes do merge do PR #9.
O CI conserva `core`, `database`, `web` e `first-use`, incluindo as novas suítes.
Capturas controladas usam somente fixtures fictícias; não anexar Auth traces,
vídeos, storageState, credenciais ou logs de requisições.

Relatórios anteriores permanecem históricos: [S0](RELATORIO_S0.md),
[S1-A](RELATORIO_S1_A.md), [S1-B](RELATORIO_S1_B.md),
[C1](RELATORIO_S1_C1.md) e [C2](RELATORIO_S1_C2.md). A intermitência local WebKit
registrada em C2 não é apagada por esta entrega; seu CI final passou antes do merge.

## Reprodução

[Guia de uso S1](GUIA_USO_LOCAL_S1.md), [ambiente local](AMBIENTE_LOCAL_S1_B.md),
[contratos S1-C](S1_C_CONTRATOS_FINANCEIROS.md) e
[contrato S1-D aprovado](S1_D_CONTRATO_COMPENSACAO.md).

## S2 implementada na main

- `cardCycleForDate`: janela civil semiaberta, fechamento/vencimento preferidos,
  meses curtos, vencimento estritamente posterior e nenhum ajuste automático por feriado.
- `planCardInstallments`: prévia exata, meses ancorados no dia preferido, 1–120
  parcelas e falha se qualquer limite civil/monetário for ultrapassado.
- Essas funções de domínio são puras para uma versão fixa. Seleção de vigência,
  persistência e reconciliação pertencem às novas RPCs transacionais.
- `npm run check` local: lint/tipagem aprovados, 19/19 testes de domínio, incluindo
  as 11 regressões anteriores. Detalhes em [RELATORIO_S2.md](RELATORIO_S2.md).
- SQL aditivo S2: passivos gerenciados, versões de ciclo, faturas, compras/parcelas,
  pagamentos, estornos, correções e créditos com recibos imutáveis; RLS em nove tabelas.
  Operações antigas preservadas para contas antigas; postagens sem agenda nos novos
  passivos gerenciados são recusadas no COMMIT.
- Prévia transacional usa o mesmo contrato, valida constraints e desfaz integralmente
  seus efeitos antes de retornar. Nenhum rascunho ou recibo da prévia persiste.
- Leituras por corte, consumo/fluxo de caixa, projeção conservadora e histórico de
  cartão com cursor; valores agregados textuais. Interface conectada de cartões
  e calendário implementada, reutilizando revisão, temas e modo discreto.
- Regressão local PostgreSQL/API **66/66**, sem skips (114,24 s), incluindo os 51
  testes anteriores e 15 novos, após recriação local do schema; SQL S0 aprovado.
  `db:lint` aprovado. Splinter oficial: 36 achados, sem bloqueante; 11 WARN de
  definers intencionais (oito antigos e três S2), 25 INFO de índices.
- Cache privado de prova por transação/cartão evita repetir a guarda completa
  por parcela; não armazena saldos e qualquer inserção invalida a prova. Testes
  de bypass/COMMIT preservados; 120 parcelas passaram em 0,93 s na regressão final.
- Web: tipagem/build local e verificação de bundle aprovados; 46/46 testes de
  componentes/contratos. E2E Auth local S2/S1 compartilhado **20/20** em Chromium/WebKit;
  demonstração 17 aprovados e uma captura duplicada pulada. Onze capturas S2,
  [relatório](RELATORIO_S2.md) e [guia local](GUIA_USO_LOCAL_S2.md) disponíveis.
  Concorrência ampliada por UUIDs distintos validada separadamente após a suíte completa.
  Esses números são da entrega original. O CI final #80 confirmou banco 73/73 e
  Auth integral 60/60; o proprietário incorporou o PR #11.

## Não implementado / limites atuais

- Recorrências, planejamento geral, orçamentos, metas/projetos, hábitos,
  gamificação e Open Finance. Importação S3 já incorporada à main; sem PDF,
  Excel ou bancos reais homologados. S4 está somente em planejamento preliminar.
- Google OAuth real, cadastro público, recuperação por e-mail, PWA offline e
  sincronização operacional entre dispositivos.
- Exportação/exclusão, backup/restauração operacional, privacidade e beta.
- Projeto hospedado, serviços pagos, deploy, uso financeiro real e merge automático.

**S0–S3 locais não equivalem a beta seguro.** Leitor de tela humano e aparelhos
físicos continuam sem validação registrada.

## Manutenção e próximo trabalho

A correção Windows CRLF/LF foi concluída, validada e incorporada no PR #11;
[diagnóstico histórico](DIAGNOSTICO_WINDOWS_S2.md). A manutenção autorizada trata
undici, Actions e documentação, preservando os contratos financeiros e migrations.
Resultados efetivos e limites em [RELATORIO_MANUTENCAO_POS_S2.md](RELATORIO_MANUTENCAO_POS_S2.md).
O pacote npm undici foi corrigido para 7.30.1. O complemento de 24/10 atualiza
também o runtime canônico para Node 24.22.1 LTS (undici embutido 7.30.1), após
autorização explícita. A reprodução anterior do defeito no Node 24.14.0 permanece
histórica; os testes no novo runtime são registrados separadamente no relatório.
Validação de 24/10 no Node 24.22.1: domínio 19/19, componentes 46/46, banco 73/73,
Auth integral 60/60 e matriz SRI 8/8, sem mudança dos contratos financeiros.
A pendência identificada no runtime anterior está encerrada no runtime canônico.

O [checklist manual](CHECKLIST_VALIDACAO_MANUAL.md) está preparado para avaliação
humana, sem itens presumidos aprovados. A manutenção já foi incorporada pelo PR #12;
o proprietário informou seus quatro jobs aprovados. O workflow #80 é evidência
histórica da S2. S3 foi incorporada pelo PR #13; implementação e CI aprovados não
substituem a homologação humana. Próximo trabalho: discutir o plano S4 e suas
decisões pendentes. Na tarefa documental vigente, nenhum banco local/remoto deve
ser alterado; nenhuma implementação, publicação ou merge automático autorizado.

## Complemento operacional — portas locais,28/10/2026

Manutenção autorizada em branch própria da main f60a03e: shadow15420, API15421,
PostgreSQL15422 e Studio15423, mantendo identificação e destino estritos.
A reserva global do Windows não foi alterada. Evidências e limites em
[RELATORIO_PORTAS_LOCAIS.md](RELATORIO_PORTAS_LOCAIS.md).
A manutenção não implementa S4 nem conclui as provas PostgreSQL da T2.
Validação dirigida da correção remota12:65/65 M3,215/215 domínio,check/lint SQL
aprovados,advisors152 sem bloqueantes.54migrations locais após upgrade53→54.
CI integral e revisão Codex do SHA corretivo pendentes;merge não autorizado.
