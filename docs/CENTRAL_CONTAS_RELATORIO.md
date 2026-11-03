# Central de Contas — relatório da macroentrega local

<!-- central-independent-local:start -->
## Auditoria independente e preparação Draft —03/11/2026

Autorização desta rodada inclui push exclusivo da Central, um PR Draft e revisão/CI;
sem merge/auto-merge, deploy, banco remoto, writers S0–S3 ou M3/M4.
Base PR19/main c8f6b59; branch feat/s4a-central-contas. Três P2 novos reproduzidos
e corrigidos aditivamente: AC-01 backfill durante C10 concorrente; AC-02 cobrança
de slot livre pausado; AC-03 D da prévia diferente da imagem confirmada.
Código SQL/produção validado **05ef8d203d0570b59f2bc5c10040b965d6d870c7**; jornadas Auth ampliadas no
**1988e2164cfaa4f36a79da7742605e553081d243**, que só acrescenta testes E2E ao mesmo código de produção.
Os commits documentais posteriores não são reatribuídos como novas execuções.

Instalação limpa42 migrations,36 incorporadas intactas+6 Central (3 iniciais+3
corretivas), PostgreSQL17.11. Upgrade populado/concorrente1/1 separado, SQL/API
**407/407** (371 anteriores+36 Central), domínio195/195, componentes132/132,
Auth Chromium/WebKit174/174; check/tipagens/build/bundle/SQL S0/lint aprovados.
Demo17 aprovados+1 skip histórico de captura canônica WebKit, sem skip novo.
38 provas operacionais M1+7 Central contidas na integral, sem soma adicional.
Advisors133, nenhum bloqueante: delta/classificação individual na auditoria.

Preparação local aprovada para Draft; gates financeiros/segurança/UX com ressalvas.
CI e revisão remotos ainda não executados neste checkpoint; não são substituídos
pelas provas locais. Ler [auditoria](CENTRAL_CONTAS_AUDITORIA_INDEPENDENTE.md)
e o checkpoint de publicação posterior para os resultados remotos reais.
Limites: orçamento500 inclusive histórico ativo pertinente; manifesto200 imagens;
recuperação de pedidos só em memória; homologação física/humana pendente;
AT-01/AT-06 limitados aos cenários executados;87 aceites históricos S4-A NE.
Decisões futuras da stakeholder preservadas. Nenhum pagamento automático.

<!-- central-independent-local:end -->

## Gate final —03/11/2026

Código efetivamente validado: **c13fdc116a232d42cffe8ab9b14f923d944d1bba**. Frontend idêntico ao
b986e02, build/bundle repetidos após o ajuste visual; backend e teste de conjuntos
foram revalidados no c13fdc1. As36 migrations incorporadas, contratos/writers S0–S3,
dependências, config de portas e capturas históricas não integram alterações.
Os relatos abaixo preservam resultados anteriores e não os atribuem a este HEAD.

| Verificação final local | Resultado |
|---|---|
| Instalação limpa PostgreSQL17.11 |39/39 migrations;11 tabelas novas com RLS|
| SQL S0 | Aprovado, transação de teste revertida |
| SQL/API S0–S3/T2/M1/Central | **400/400**, zero falhas/skips;371 anteriores+29 Central |
| Concorrência |38 provas operacionais M1+5 Central incluídas, conexões reais; sem generalização universal|
| Domínio/check | **195/195**, lint e typecheck aprovados |
| Web/componentes | **128/128**, tipagem aprovada |
| Build autenticado/bundle | Aprovados; configuração pública local, segredo administrativo ausente |
| Auth Chromium/WebKit | **166/166**, zero falhas/skips, após a última correção SQL |
| Demo Chromium/WebKit |17 aprovados+1 skip preexistente apenas da duplicação de capturas|
| SQL lint | Aprovado |
| Advisors oficiais |132 achados, nenhum bloqueante; não equivalem a ausência de risco |
| Proteção Git/artefatos | Base c8f6b59 ancestral, branches históricas preservadas, UTF8/LF SQL, busca de padrões de segredo e links locais sem ocorrências indevidas |
| Encerramento | Stack Financeiro parada pelo harness, volume preservado e64 capturas restauradas/verificadas por SHA256 |

Últimas medições pequenas: Central1/100/500 avulsas, primeira página31/75/468ms;
setup real150/12732/53276ms entre os marcos. Cinco páginas,500 IDs distintos;501
candidatos recusados explicitamente. Calendário M1 em500 séries:287ms/90dias e
995ms/12meses. Não é benchmark universal; limite SQL8s não foi aumentado.

| Gate | Parecer |
|---|---|
| Contrato e preservação Git | APROVADO: pacote deliberado, base e históricos preservados |
| Backend/integridade/segurança | APROVADO COM RESSALVAS: cenários executados, limites AT-01/AT-06/escala explícitos |
| UX/acessibilidade | APROVADO COM RESSALVAS: axe, teclado, foco, zoom e viewports; homologação física/humana pendente |
| Regressões locais | APROVADO, com o skip histórico de captura explicitamente qualificado |
| Preparação de Draft | RECOMENDÁVEL para revisão técnica, mediante nova autorização de publicação |

Nenhum P1 reproduzido. P2 de contraste/semântica e P2 de ordem de liberações
corrigidos com regressões antes/depois; risco P3 de custo/histórico e orçamento500
permanece. Os87 critérios integrais S4-A continuam NE, sem homologação presumida.
Não há CI remoto desta branch, push, PR, merge, deploy ou migration remota.
M3/M4 e as demais decisões não deliberadas continuam fora do escopo.

Commits de implementação:16f8ef9 domínio;70f479a banco/testes;514a910 interface;
b986e02 acessibilidade; c13fdc1 conjuntos de liberações. Preparação a0f2eac/5c7c015
preservada. O commit documental final registra a conclusão e não reescreve testes
históricos como se tivessem ocorrido em outro SHA. Próximo checkpoint: revisão
funcional/técnica do contrato e da entrega local; publicação somente se autorizada.


## Continuidade autorizada — pacote aprovado e implementação local

O proprietário respondeu **“Aprovar o pacote recomendado descrito no contrato”**
à deliberação consolidada. D17-A, D18-A e D19/D13-A (somente alertas internos)
estão aprovadas; os checkpoints abaixo preservam o estado anterior à resposta.
Nenhuma alternativa B/C/D, projeção M3, PWA M4 ou canal externo foi aprovada.

Trabalho em `feat/s4a-central-contas`, base pós-PR19 c8f6b59. Acrescentados
domínio puro de avulsas/identidades/lembretes; três migrations aditivas
`20261103004630_central_payables_foundation.sql`,
`20261103005851_central_payables_operations.sql` e
`20261103011611_central_payables_queries.sql`. As36 migrations incorporadas
e os writers financeiros permanecem intactos. O banco local protegido instalou
39 migrations; uma instalação limpa final das últimas revisões ainda é necessária.

Modelo:9 tabelas públicas (obrigação, alocação, liberação, prova de refund,
evento, recibo, preferências, decisões de lembrete e revisão por espaço),
2 privadas (manifesto e ocupação canônica global). Nenhum E/saldo/pagamento
é persistido como autoridade financeira. RLS por proprietário e ACL sem DML
cliente. Guardas imediatas com imagens exatas, plano privado transacional,
conferência diferida de efeitos/recibo/autor/contexto e rollback no COMMIT.

Exclusividade avulsa×M1: índice privado compartilhado por origem canônica,
backfill dos vínculos M1 existentes, atualização derivada de vínculos/liberações,
unicidade e conferência diferida. Extensão aditiva do decisor privado M1 recusa
origem ocupada por avulsa já na prévia. Nenhum writer S0–S3 é chamado/modificado.
Metadata de candidatos é consultada por IDs exatos autorizados (até30 por lote),
com completude explícita; não depende de varredura global truncada em1000 origens.

Frontend React/Vite existente: formulários e lista/detalhe de avulsas, V/D/E
qualificados, decisões, evidências, história/recibos, Central separada por fonte,
preferências e visto/adiamento. Host de confirmação extraído do fluxo M2 e
compartilhado com recorrências: um pedido incerto não é substituído por outro,
UUID/payload permanecem em memória durante navegação. Reload/logout continuam
sem recuperação persistente; nenhum payload financeiro é salvo no navegador.

RPCs novas: `preview_personal_central_command`, `mutate_personal_payable`,
`set_personal_reminder_preferences`, `set_personal_reminder_state`,
`get_personal_central_context`, `get_personal_payable`,
`get_personal_central_reminder`, `get_personal_central_receipt`,
`get_personal_payables`, `get_personal_central_history`,
`get_personal_central_reminders`, `get_personal_central_origins`.
Mutação tem catálogo fechado de15 ações; não aceita SQL ou identidade de autor/
espaço do cliente. Prévia não grava; recibo confirma a decisão, não o estado atual.

Provas dirigidas já executadas nesta implementação:195/195 domínio (180
anteriores+15),127/127 componentes (120 anteriores+7), tipagem web e build/
bundle aprovados;9 comandos/lembretes SQL,4 provas financeiras LF-02/origens,
5 concorrentes com conexões reais e1 HTTP aprovadas. Os4 testes físicos da
fundação também passaram antes do ajuste do inventário para11 tabelas.
Contagens são subconjuntos dirigidos, não uma regressão integral concluída.
E2E novo e regressão completa ainda em execução/preparação neste checkpoint.

Defeitos de desenvolvimento corrigidos sem relaxar garantias: precedência de
operadores JSON, ambiguidade de alias `target`, tratamento de imagens das colunas
geradas antes/depois de triggers e tipagem de prévia React. PostgreSQL calcula
colunas geradas depois dos BEFORE triggers; a guarda imediata calcula a imagem
determinística e a diferida confere a imagem realmente armazenada.
[Referência PostgreSQL17](https://www.postgresql.org/docs/17/ddl-generated-columns.html).

Gates de entrega **ainda em validação**, não aprovados por esses subconjuntos.
Pendências: instalação final, regressão integral/HTTP/concorrência/UX/Auth,
lint/advisors, revisão adversarial e fechamento. Os87 aceites integrais continuam
NE. Leitor de tela físico, dispositivos reais e homologação humana não executados.
Sem push/PR/merge/deploy, banco remoto ou alteração de reservas/serviços Windows.

## Revisão adversarial e falhas de desenvolvimento

Foram inspecionadas as funções de normalização, autorização, replay, descoberta
C0/C1, plano/construtor, executor, guardas imediatas/diferidas, ocupação global,
LF02, consultas e adapters React. O código usa catálogo fechado; não há SQL
arbitrário recebido do cliente nem identidade de autor/espaço livre.

Provas negativas reais incluem DML sem manifesto, adulteração/omissão de plano,
COMMIT recusado e rollback, edição de trilha, acesso A/B/anônimo, função privada,
referência estrangeira, replay divergente, capacidade/ocupação e correção posterior
de evidência. Os cenários privilegiados são fault injection local; não demonstram
um caminho público de autorização e não concedem permissões novas para o teste.

A primeira regressão integral desta implementação teve393/394 aprovados:
o único teste falho foi a enumeração exata do catálogo S0, ainda sem as nove
tabelas públicas novas. A enumeração foi ampliada pelos nomes exatos, preservando
os asserts de RLS/search_path/ACL e todos os cenários financeiros. Reexecução
dirigida do catálogo passou. Não foi regressão de writer nem instalação inválida.

Uma fixture nova de rebind escolhia `descendants[0]`, embora a linhagem também
contenha o original e a ordem UUID não expresse ancestralidade. O servidor recusou
corretamente o original com CENTRAL_EVIDENCE_INVALID. O teste foi corrigido para
escolher o `replacement_entry_id` do recibo S1 real e conferir sua efetividade;
6/6 testes financeiros novos passaram depois. Nenhuma regra foi relaxada.

O lint SQL identificou casts implícitos de literais em declarações, variáveis
não lidas e uma promessa de volatilidade incompatível. Foram explicitados os
tipos JSONB/arrays e removidas variáveis mortas. `central_key` é STABLE, não
IMMUTABLE; a prévia usa o contexto STABLE do snapshot de leitura. O executor e
o COMMIT continuam usando contexto atual relido após esperas. Isso respeita as
[categorias de volatilidade do PostgreSQL17](https://www.postgresql.org/docs/17/xfunc-volatility.html)
e não acrescenta DML à prévia. O lint passou após reinstalação.

Os advisors apontaram duas tabelas privadas com RLS sem política. Foram incluídas
políticas explícitas `using(false) with check(false)`, mantendo todos os grants
negados. As12 assinaturas públicas foram incluídas no classificador exato de
avisos SECURITY DEFINER do harness somente após provas de autorização/ACL/HTTP;
nenhuma outra categoria ou overload foi liberada. Isso não altera privilégios.

Na UI, o leitor de origens é estável entre renders do formulário, evitando
reconsultas em cascata após falhas. O recibo é conferido por pedido, comando,
espaço, revisões, proposta, contexto e target tipado. Resposta incompatível não
exibe sucesso; incerteza anterior sobrevive a recusa posterior. Preferências são
carregadas do servidor antes da edição, sem apresentar defaults como configuração
persistida. Esses caminhos têm regressões de componente.

Nenhum P1 do legado foi reproduzido. A conclusão depende das execuções finais
abaixo; inspeção estática não constitui prova universal de ausência de defeitos.
As extensões M1 não mudam LF02, direção, saldo ou writers S0–S3.

## Execução integral PostgreSQL e inventário instalado

Backend em `70f479a`, domínio em `16f8ef9`; frontend inicial em
`514a9101b2a59af62f325550c0d8c855d3f4bb1a`. Instalação limpa final confirmou
**39/39 migrations em PostgreSQL17.11**, no container/volume
`supabase_db_financeiro-s0-test`. Antes de cada reset foram conferidos destino
protegido, ausência de usuários não fictícios e ausência de outras sessões ativas.
Nenhum reset de Git, volume removido ou banco remoto foi utilizado.

SQL S0 aprovado; regressão integral **399/399**, sem falhas/skips (371 anteriores
+28 testes Central), duração451336ms. Inclui C04, C13,63 físicos T2,38 provas
operacionais concorrentes M1 e cinco provas novas Central, sem somar esses
subconjuntos novamente ao total. Novos testes agrupam assertions de múltiplos
estados; contagem de testes não equivale à de jornadas homologadas.

Inventário real das onze tabelas novas: **75 constraints,25 índices e13 triggers
não internos sobre essas tabelas**, além do trigger aditivo de sincronização em
F08/M1.26 funções privadas com prefixo central_ (inclui o corpo M1 renomeado para
wrapper de exclusividade) e12 wrappers públicos. As onze tabelas têm RLS; owner
postgres com rolsuper=false e rolbypassrls=true. ACL privada e doze assinaturas
foram verificadas diretamente, incluindo PUBLIC/anon/authenticated/service_role.
Leitura pública é owner; DML cliente continua negado, private com políticas false.

`npm run db:lint` aprovado após a instalação final. Advisors oficiais:
**133 achados, nenhum bloqueante** nesta execução após os testes. São avisos
de catálogo/desempenho e definers intencionais classificados por assinatura,
não uma declaração de ausência de riscos ou benchmark. Os antigos97/98 e os
186 da execução preliminar continuam históricos; não são a contagem final.

Provas pequenas da Central: primeira página em35ms/69ms/456ms para1/100/500
avulsas, setup por comandos reais177ms/14119ms/52363ms entre os marcos. Cinco
páginas entregaram500 identidades distintas;501 candidatos foram recusados com
CENTRAL_COVERAGE_LIMIT, sem truncamento. Calendário M1 preservado:1/100/500 séries,
90dias em33/96/283ms e12meses em32/230/1017ms. Medidas locais, dependentes de
cache/máquina; não garantem escala universal, vazão, orçamento para múltiplos
usuários nem interleavings não executados. Risco P3 de custo dos planos/história
e a limitação explícita de500 candidatos avaliados permanecem documentados.

Domínio195/195, componentes128/128, check/tipagem/build/bundle aprovados antes
da correção visual descrita a seguir. SQL permanece inalterado nessa correção;
os testes web afetados devem ser repetidos e não herdam aprovação automaticamente.

## Ajuste de acessibilidade identificado pelo Auth integral

A primeira rodada Auth integral detectou contraste insuficiente dos parágrafos
de lembrete dentro de painéis M2: a cor muted herdada tinha contraste inadequado
sobre action-soft. Havia também substituição da lista acessível anterior e classe
recurrences duplicada pela seção de avulsas. Não foi falha financeira ou de rede.

Correção localizada: lista semântica de mensagens preserva o nome acessível
“Lembretes internos”; texto usa o token text sobre action-soft em ambos os temas;
o container de avulsas tem identidade de classe própria com o mesmo layout.
O assert da fatura passa a contar os filhos diretos de card-invoices, sem contar
as mensagens internas, e verifica a criação de avulsa agora aprovada. Continuam
intactas as verificações de uma só fatura, ausência de soma fictícia, D desconhecido,
ledger e trilha sem novas escritas. Nenhum skip, timeout ou retry foi acrescentado.
Essa rodada inicial continua registrada como falha, não aprovação do gate.

Check/domínio195, tipagem, componentes128, build e bundle passaram após o ajuste.
Reprodução dirigida dos14 cenários falhos: **14/14 aprovados** em Chromium/WebKit,
incluindo320/390/768/1440px, zoom200%, claro/escuro, foco e fatos financeiros.
Correção em `b986e02cd405ab373e2093a3e281ca2d2de29b55`. A primeira rodada integral
ficou em152/166 aprovados e14 falhos, documentados acima. Depois da correção,
**166/166 Auth Chromium/WebKit** passaram em15,5min, sem falhas/skips. Demo:
17 aprovados e1 skip preexistente, exclusivamente a duplicação WebKit do conjunto
canônico de capturas Chromium; nenhum skip foi criado ou usado para esconder falha.
Essas provas são do b986e02, anteriores ao ajuste adicional abaixo.

## P2 adicional — igualdade do conjunto de liberações,03/11/2026

A revisão complementar encontrou comparação ordenada entre release_ids do recibo
(ordem do construtor por origem) e IDs agregados pela guarda (ordem UUID). Uma
decisão legítima de revisar duas magnitudes podia ser recusada no COMMIT embora
o conjunto exato de liberações fosse igual. Classificação P2 de disponibilidade;
não houve aceite indevido, perda de dinheiro ou falha P1 do legado.

`central-allocation-sets.test.mjs` cria vinte origens legítimas em lote limitado,
estabelece explicitamente uma inversão dos IDs de liberação, seleciona duas e
confere a ordem adversa antes de executar. O teste não pode passar com uma ordem
favorável acidental. Antes:0/1, erro23514 CENTRAL_RECEIPT_EFFECTS_MISMATCH no
COMMIT; os asserts confirmaram E20000, as mesmas vinte associações e zero
liberações após rollback, antes de propagar a falha. Depois:1/1, E19000, vinte
associações correntes, duas magnitudes revisadas e nenhuma nova movimentação.

Correção `c13fdc1`: cardinalidade igual **e contenção mútua dos IDs completos**,
independente da ordem. Contagens isoladas não substituem igualdade de conjuntos;
IDs extras, faltantes ou duplicados continuam recusados. Não houve mudança de
contrato, writer ou regra LF02. O ajuste é na migration nova ainda não publicada
da Central; as36 incorporadas permanecem intactas e a instalação continua em39.

Reinstalação limpa e prova dirigida passaram. A regressão passa a400 testes
(371 anteriores+29 Central). Sua execução integral e a rodada Auth após esse
último ajuste ainda estão pendentes neste checkpoint; não herdam aprovação do
b986e02 automaticamente.

## Riscos e fronteiras de aceite

- Código novo não cria dinheiro nem substitui S0–S3. Faturas continuam passivo/
  desembolso; compras/recorrências/avulsas acompanham consumo/obrigações em fontes
  distintas. Nenhum total geral heterogêneo e nenhuma deduplicação por texto/valor.
- Orçamento de500 avulsas avaliadas: acima disso há erro explícito. Uma concentração
  maior no mesmo intervalo pode impedir a listagem até reduzir o universo pertinente;
  não se afirma completude nem ausência de itens. Não foi aprovada escala ilimitada.
- Plano de escrita, manifesto, cursores e histórico ainda têm risco P3 de crescimento
  de custo. As medidas pequenas não substituem benchmark de uso prolongado.
- AT-01/AT-06 têm provas controladas reais neste recorte e na regressão M1. Não são
  garantia universal contra toda combinação de writers, dados, tempos ou falhas.
- Pedidos pendentes sobrevivem à navegação da sessão, mas reload/logout podem perder
  UUID/payload em memória. Nenhum dado financeiro é persistido no browser para isso.
- Lembretes são internos e reavaliados no uso da aplicação. Sem job, entrega em
  background, e-mail, WhatsApp, push, pagamento automático ou expurgo automático.
  Política geral de privacidade/exclusão/exportação ainda depende de decisão futura.
- Testes axe/teclado/foco/viewport não substituem leitor de tela real, aparelho físico
  ou homologação humana. Os87 critérios integrais S4-A continuam NE.
- M3/projeção/metas/compras/eventos e M4/PWA/widgets continuam fora do escopo;
  D13 foi deliberada apenas no recorte interno. Demais decisões da stakeholder
  e os registros históricos foram preservados, sem aprovação por inferência.

## Preparação de um único PR Draft — não publicado

Título preparado: **feat(central): completa contas avulsas e lembretes internos persistentes**.

Descrição preparada: Central baseada na main pós-PR19 c8f6b59, com obrigações
expense independentes, V/D/E separados,13 decisões de obrigação, preferências e
visto/adiamento persistentes. Inclui três migrations aditivas, domínio puro,
12 RPCs com prévia/replay/revisão, manifesto e guardas no COMMIT, ocupação exclusiva
avulsa×M1, integração somente leitura S0–S3 e UI React/Vite acessível sobre o mesmo
host de confirmação. Central separa as fontes e não soma consumo com pagamento de
fatura. Sem movimentações automáticas, canais externos, dependências novas ou
alteração das36 migrations incorporadas. Provas locais e limitações constam neste
relatório e na matriz CC01–CC09; contagens locais não constituem CI remoto.

Publicação exige autorização específica posterior. Não houve push, PR, merge,
auto-merge, deploy ou migration em banco remoto nesta macroentrega. Uma aprovação
local com ressalvas não autoriza homologação integral, merge nem início da M3.

## Checkpoint pós-PR19 —02/11/2026

PR19 confirmado MERGED em22:31:16Z, merge
`c8f6b5963740dc03e910ba8ca270da38dd5f4132`; head M2 incorporado
`f108c74ea07e8e5c936a48c10271e230d67208b8`. Main local atualizada somente por
fast-forward. Nova branch `feat/s4a-central-contas` criada diretamente dessa
main; M1, M2 original e M2 integrada preservadas, sem rebase ou reescrita.

Inventário Git:36 migrations SQL, nenhuma nova ou modificada. Docker Engine
29.9.2 respondeu; nenhum container listado em docker ps -a; volume
`supabase_db_financeiro-s0-test` presente. Isso confirma presença do volume,
não inspeção/conteúdo de um banco ativo. Sem db:start/reset/migration/consulta
financeira nesta preparação. Portas operacionais15420–15423 preservadas.

Resultados remotos históricos do head M2 f108c74: CI pull_request41513149967
concluído com success; core/database/web/first-use aprovados.371 SQL/API,
120 componentes e152 Auth foram registrados no fechamento do PR19; não são
novas execuções desta branch. Codex concluiu sem novos achados naquele head.
Não atribuir esses testes ao merge c8f6b59 nem às funcionalidades futuras.

## Histórico — situação funcional na preparação

Contrato para deliberação:
[CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md).
Revisadas fontes FB-F06, roadmap pós-M1, relatórios/auditoria M2 e decisões
D17–D19, além de D13 no recorte de alertas. Os registros originais D01–D20
permanecem intactos/abertos. Escopo atual autoriza preparação e desenvolvimento
local, mas exige deliberação de regras financeiras/persistência indispensáveis.

Pacote proposto: D17-A avulsa independente expense/V/D/evidências; D18-A
identidades por fonte e visões separadas sem total heterogêneo; D19/D13-A
preferências persistentes, antecedência3dias, visto/adiamento/silêncio e retenção
mínima sem expurgo automático. Alternativas estão no contrato; não aprovadas
por inferência nem pelo merge da M2. Uma deliberação consolidada permite seguir
o desenvolvimento sem novos gates artificiais por função.

Fronteira técnica real: F08/F09 têm FKs para ocorrências M1. Uma segunda tabela
de origens isolada não comprova exclusividade global. Desenho aditivo deve
fechar concorrência avulsa×M1 sem mudar writers S0–S3 nem usar recorrência falsa.
Esta é dependência do novo desenho, não vulnerabilidade reproduzida da T2.

## Histórico — implementação e provas na preparação

Nenhuma funcionalidade nova, tabela, RPC, migração ou frontend foi implementado
neste checkpoint. Contrato novo, modelo físico, comandos/consultas, RLS/ACL,
replay, provas concorrentes e UX aguardarão a decisão funcional dependente.
CC01–CC09 são matriz de testes propostos, todos NE; não elevam os87 aceites
integrais S4-A a aprovados. Persistência financeira no navegador segue proibida.

Novas execuções desta preparação no código-base c8f6b59, sem alteração de código:
`npm run check` aprovado (lint, typecheck:domain e180/180 domínio),
`npm run web:typecheck` aprovado e `npm run web:test`120/120 em25 arquivos,
sem falhas/skips. Logs locais ignorados central-prep-check/typecheck/components.
UTF-8, referências locais e git diff --check conferidos antes dos commits.
Esses testes são regressão da base, não prova de avulsas/lembretes ainda inexistentes.

Sem execução nova de SQL/API, Auth, build autenticado ou advisors nesta preparação;
sem db:start/reset só para verificar documentação. O novo run41537965399 do merge
c8f6b59 estava in_progress na consulta; não foi tratado como aprovado. Os resultados
f108c74 citados acima continuam históricos e separados. Homologação humana,
aparelhos e leitores de tela reais continuam pendentes.

## Histórico — gates da preparação

| Gate | Estado |
|---|---|
| Merge/base/branch | Confirmados em c8f6b59; originais preservadas |
| Contrato funcional novo | Aguardando deliberação D17/D18/D19/D13 |
| Infraestrutura/funcionalidades novas | Não implementadas; parte dependente suspensa |
| Regressões da macroentrega | Não executadas; ainda não há implementação |
| Preparação/publicação Draft | Não recomendável antes de contrato e provas; sem autorização de publicação |

Próximo checkpoint: deliberação do pacote funcional; depois domínio e desenho
aditivo compartilhado, backend, Central/lembretes, provas integradas e revisão,
na mesma branch. Sem projeção, metas, projetos/eventos, PWA ou canais externos.
Não publicar, criar PR, fazer merge/deploy ou usar banco hospedado.
