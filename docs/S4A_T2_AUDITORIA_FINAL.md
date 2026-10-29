# S4A-T2 — auditoria adversarial final local

**Checkpoint atual:** reconstrução pós-PR16 ao final. A auditoria histórica
e seus SHAs abaixo continuam preservados, sem atribuição retroativa à nova base.

Data: 29/10/2026. Auditoria de infraestrutura, não aceite integral da S4-A nem
autorização de T3. Branch `feat/s4a-t2-integridade`; base/main
`f60a03eccecd332cf1f1266c95d5d8a2ff790215`; HEAD inicial revisado
`8ce9a7533f1af7ba7367fe31ea414efa2005ad77`. Resultados finais e commit de código
constam na seção de validações abaixo. Os 87 critérios integrais continuam NE.

## Escopo e método

Leitura das duas migrations T2, dos 54 testes físicos anteriores e do diff
contra main, confrontando contrato funcional, DF-01, modelo físico, operações,
protocolos AT-01/AT-06, auditoria e critérios vigentes. Referências do desenho
são propostas; somente o comportamento observado é tratado como implementado.
Contraexemplos foram executados antes das correções, com fixtures privilegiadas
fictícias e COMMIT real. Não foi instalado dispatcher, RPC pública, comando C01–C14
ou consulta Q01–Q06. Não houve alteração de contrato ou escritor S0–S3.

Alvo comprovado pelo `connect()` de [local-db](../scripts/local-db.mjs):
`127.0.0.1:15422`, container `supabase_db_financeiro-s0-test`, label/projeto
`financeiro-s0-test`, PostgreSQL 17.11. API em15421 e configuração shadow/Studio
em15420/15423; serviços não necessários permanecem excluídos pelo script.
Antes do reset protegido: nenhuma outra sessão cliente ativa;208 usuários de
fixtures, sem e-mail fora dos domínios fictícios verificados; volume local
identificado e preservado. Não se consultou banco remoto ou dados reais.

## Achados e reproduções

| ID | Classe | Estado inicial e caminho de falha observado | Invariante / impacto | Correção e prova |
| --- | --- | --- | --- | --- |
| AF-01 | P2, integridade física | F05 `[0,1)` v1 e `[1,∞)` v2; nova F06 no ordinal1 gravou v1 e COMMIT aceitou. FKs só asseguravam mesma série; a imutabilidade congelava condições erradas | Primeira materialização precisa fixar a versão da faixa corrente; protegidas anteriores conservam a sua | Guarda diferida verifica faixa/versão para INSERT F06 identificado pelo before=null do plano; rejeita `RECURRENCE_APPLIED_VERSION_INVALID`, rollback sem ocorrência/manifesto/recibo novo. Não revalida protegidas contra a versão corrente |
| AF-02 | P2, integridade física | Origem bancária + condições `medium=card` passou; também passou C14 privilegiada mudando o meio de ocorrência já alocada. O teste antigo de mistura só cobria duas origens de tipos diferentes | Meio efetivo deve ser compatível com origens correntes, incluindo evidências anteriores à revisão | Guarda de conjunto compara F03+overrides com tipos das origens ocupadas; rejeita `RECURRENCE_MEDIUM_INVALID` nos dois caminhos, sem recibo parcial. Não impõe igualdade automática com conta/cartão sugeridos |
| AF-03 | P2, integridade física | Compra, refund e ocorrência com FKs coerentes, mas a alocação havia sido liberada na mesma transação; prova nova e encerramento passaram no COMMIT | Nova prova não pode encerrar acompanhamento com vínculo já desassociado | Para F11 nova, exige `current_allocation_id` igual à alocação comprovada; rejeita `RECURRENCE_REFUND_INVALID`. Não apaga nem invalida fisicamente provas históricas por liberações/correções posteriores |
| AF-04 | P3, risco de escala | Plano array é percorrido pelo manifesto, por triggers de linha e no COMMIT; série afetada é revisitada. Crescimento potencialmente quadrático, sem carga de comandos reais | Limite SQL8s e viabilidade de footprints futuros | Medições pequenas registradas abaixo; nenhum índice/timeout alterado por hipótese. Footprint máximo e carga T3/T5/PG16 ainda exigem prova |

Os três defeitos foram aceitos pelo banco anterior via fixtures de owner; os
testes falharam por **ausência da recusa esperada**, não por conexão/infraestrutura.
Não são explorações públicas demonstradas: clientes continuam sem DML/EXECUTE.
Ainda assim eram lacunas da defesa de conjunto de T2, corrigidas antes de expor
comandos. Não houve P0/P1 novo reproduzido, nem promessa de ausência de falhas.

Implementação localizada em
[guards](../supabase/migrations/20261028215426_s4a_recurrence_guards.sql), símbolo
`private.require_recurrence_integrity`; regressões em
[recurrence-infrastructure.test.mjs](../supabase/tests/recurrence-infrastructure.test.mjs).
As duas migrations T2 permanecem aditivas em relação a S0–S3; a definição T2 ainda
local foi corrigida e reinstalada desde banco limpo. Nenhuma migration histórica
S0–S3 foi reescrita.

## F05 — resultado específico

PK real: `(space_id,segment_id,from_ordinal)`, em
[infrastructure](../supabase/migrations/20261028215315_s4a_recurrence_infrastructure.sql),
`public.recurrence_version_ranges`. Cada faixa referencia F03 por FK composta
`(space_id,series_id,version_id)`. F06 referencia F03 diretamente, não F05.
Assim F05 é a projeção corrente das condições dos livres; não é o arquivo
histórico imutável das condições aplicadas. F03 e F07 são imutáveis; F06 protege
`applied_version_id`, K e nominal por trigger de UPDATE.

Prova positiva nova: UPDATE da linha `(space,segment,0)` de `[0,∞)` para `[0,1)`
e INSERT de `[1,∞)` com nova natureza/versão. É uma partição por ordinal, não
prova da escolha de data futura por C02 (as datas da fixture são históricas).
COMMIT aceita; uma segunda conexão
vê a faixa antiga antes do COMMIT e as duas novas depois; a F06 protegida é
idêntica byte a byte como JSON; F07 contém before/after das duas faixas.
Nenhum estado intermediário é exposto a outra transação em READ COMMITTED.

Provas negativas novas: DELETE que deixa buraco é recusado no COMMIT e restaura
a faixa/recibo anterior; DELETE/INSERT não pode simular um UPDATE de mesma PK
em plano de imagem única — o primeiro DELETE é `RECURRENCE_WRITE_NOT_PLANNED`.
Uma PK não tem duas entradas no manifesto; duplicação de plano já era recusada.
F03 referenciada não pode ser apagada/alterada, independentemente de F05 atual.
AF-01 fecha a lacuna de primeira materialização; protegidas anteriores continuam
compatíveis com uma faixa corrente que já aponta para outra versão.

Classificação **B: lacuna localizada resolvida na T2, sem redesenho de F05**.
A PK/projeção e o uso de UPDATE são corretos no recorte comprovado. Não se
aprovou novo modelo físico. Seleção de vigência prospectiva, proteção contra
revisão retroativa do usuário e construtores dos cortes continuam T3: não há
comando público que os execute agora. Concorrência física de revisão foi
observada no teste de mutex/CAS; a corrida completa C02/C03 continua futura.

## Manifestos, efeitos exatos e COMMIT

`private.guard_recurrence_manifest`: verifica XID atual, autor do JWT e ownership,
READ COMMITTED, plano fechado/sem PK repetida/imagens tipadas; serializa por mutex
advisory do espaço S4 e relê cada PK com `recurrence_image(...,true)` VOLATILE
depois da espera. Antes obsoleto produz40001. Acesso dinâmico usa whitelist,
identificadores qualificados e predicados de PK tipados.

`private.guard_recurrence_row`: compara OLD/NEW exatos com before/after do plano,
operação, autor, instante e revisão; trilhas imutáveis não admitem UPDATE/DELETE;
TRUNCATE recusado. F05 tem DELETE planejado, sujeito à partição final. Repetir
INSERT encontra PK/guarda; repetir UPDATE não encontra mais o before original.

`private.require_recurrence_integrity`: percorre cada efeito e compara a imagem
final real com after, confere recibo/payload/resultado/autor/instante, um evento
coerente com comando/escopo, mapas completos before/after e ponteiros/revisões.
Confere séries, segmentos, faixas, condições, ocupação, capacidade nominal e
provas de cartão. Não basta encontrar um manifesto. Os testes de omissão de
recibo/escrita, recibo divergente e mapas adulterados verificam zero resíduos
nas13 tabelas após COMMIT recusado. Há casos multi-tabela e múltiplas origens.
SET CONSTRAINTS antecipado não autoriza escrita extra posterior.

Limite importante: `financial_dependencies` ainda não prova efetividade, conjunto
completo de locks financeiros ou revisão de fatos S0–S3. `expected_receipt` tem
igualdade com o plano, mas seu schema semântico/IDs e replay de negócio serão
construídos por RPCs fechadas T3. O owner de fixtures pode produzir plano genérico
coerente; isto não é prova de autorização de C01–C14. Clientes não podem fazê-lo.
T2 compara os instantes entre manifesto, linhas e recibo; a captura obrigatória
do instante no servidor, sem permitir escolha pelo cliente, pertence ao
construtor T3. Uma fixture de owner pode escolher o instante do próprio manifesto;
essa igualdade não prova sua origem em um comando autorizado.
Não há grant ou caminho público provisório. Fixtures não substituem as provas
de E0 para dispensa, LF-02 integral, reabertura com evidências e cortes financeiros.

## RLS, ownership e privilégios

Owner real de13 tabelas e9 funções: `postgres`, `rolsuper=false`,
`rolbypassrls=true`. RLS habilitada, não FORCE. O owner técnico precisa ler
o conjunto integral nas guardas, mesmo se JWT/role cliente mudar antes do COMMIT;
isso foi testado. RLS sozinha não contém um owner/BYPASSRLS. ACL e fronteira de
funções privadas fazem parte obrigatória da segurança, não garantias opcionais.

| Papel / objeto | Resultado observado |
| --- | --- |
| authenticated /12 tabelas públicas S4 | SELECT próprio por política owner; A/B isolados nos dois sentidos com linhas positivas. INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER negados |
| anon / dados S4 | Sem SELECT ou DML |
| service_role / dados S4 | BYPASSRLS não concede ACL: SELECT/DML privados e públicos negados; não usado no browser |
| PUBLIC / funções recurrence privadas | Sem EXECUTE, inclusive via ACL efetiva, não apenas nome do papel |
| F13 | Sem grant cliente; política false mantém invisibilidade para authenticated mesmo sob grant SELECT experimental revertido; não contém um papel BYPASSRLS se um administrador lhe conceder ACL |
| Funções privadas | Owner técnico, search_path vazio, objetos qualificados, EXECUTE negado a anon/authenticated/service_role. Helpers trigger SECURITY DEFINER têm visão integral; helpers puros não expõem uma API |
| Identidade ausente/JWT de B / manifesto de A | Recusado pela guarda mesmo executando como owner técnico |
| Sequences novas | Nenhuma; IDs UUID e revisões explícitas |

Os testes de catálogo verificam ACLs reais. Grants experimentais existem apenas
em transações locais com rollback; não foram incluídos nas migrations.
Não se assume que o nome postgres garante visibilidade em outra instalação:
ownership/atributos/execução integral precisam ser revalidados no alvo futuro.
Um administrador capaz de desabilitar triggers ou regrantar funções permanece
fronteira administrativa confiável, não um cliente contido por estas guardas.

## Integridade financeira e limites de capacidade

F08 tem índices únicos parciais por origem bancária/compra; a origem tem identidade
imutável. Ponteiro F08 e conjunto de F09 sem F10 devem concordar:0 ou1 ocupação
por origem; várias origens podem atender um slot, sem distribuir capacidade
remanescente para outro. Atribuições/liberações são imutáveis. Capacidade nominal
é comparada em numeric/bigint ao fato de origem, incluindo sinal/direção; nunca
se soma/posta uma despesa por causa da associação. Testes negativos reproduzem
alias de origem, órfão, excesso e cross-space; positivos preservam diário/somas.

AF-02 inclui o meio efetivo e evidências anteriores. AF-03 inclui ocupação atual
na criação da prova. F11 já exige compra/refund reais S2 do mesmo cartão/root,
evento/ocorrência apropriados. Isto **não prova** estorno integral efetivo, ausência
de ambiguidade ou inexigibilidade da obrigação. T3/T5 precisam avaliar essas
condições e invalidar conclusões derivadas quando fatos forem corrigidos.
Não há flag E/pago/saldo persistida; closure_event_id é referência de intenção/
prova histórica e não pode ser usado isoladamente como autoridade de atendimento.

## Locks e compatibilidade com escritores antigos

| Escritor existente / símbolo | Ordem relevante comprovada por leitura | Fronteira T2 |
| --- | --- | --- |
| S1-D `correct_personal_movement`, [s1d_corrections](../supabase/migrations/20261015050000_s1d_corrections.sql) | request → categoria/contas SHARE → advisory original, linhas78–116 | Não adquire mutex S4; compensação e substituto não mudam identidade física da origem |
| S1-C `classify_personal_movement`, [s1c_personal_operations](../supabase/migrations/20261015031000_s1c_personal_operations.sql) | request → categoria SHARE → classificação/linha, comentário inicial e linhas227–238 | Adaptador futuro precisa incluir classificação pertinente; FK não prova categoria efetiva |
| S2 `mutate_personal_card`, [s2_card_operations](../supabase/migrations/20261016011000_s2_card_operations.sql) | request → advisory cartão; ações usam contas/categorias SHARE, linhas140–178/226 | FKs S4 referenciam identidades, não travam efetividade futura de compra/refund |
| S3 `confirm_personal_import`, [s3_imports](../supabase/migrations/20261024061811_s3_imports.sql) | request → espaço S3 → cartões → categorias/regras/contas → originais → classificações, linhas348–365 | Não conhece controles S4; não deve receber bloqueio novo da T2 |
| S3 `undo_personal_import`, mesma migration | undo/request → espaço S3 → contas → originais → classificações, linhas460–482 | Desfazer observação e neutralizar fato continuam distintos |
| S4 `guard_recurrence_manifest` / `recurrence_image` | mutex espaço S4 → PKs planejadas em ordem tabela/chave → locks implícitos de FK | Relê PKs após espera; não adquire advisory financeiro antigo dentro da guarda tardia |

Dois testes reais de duas conexões: espera advisory observada em pg_stat_activity,
COMMIT de T1 e recusa40001 de T2 por imagem antiga; e disputa da mesma origem
por dois planos, resultando em uma origem/uma alocação, sem ocupação duplicada.
O segundo é prova do mutex/CAS físico, não implementação de vínculo C10.

Não se observou necessidade de alterar escritor S0–S3 neste recorte. Correções
posteriores não atualizam status S4: a validade precisa ser derivada nas leituras/
comandos futuros. `private.import_entry_effective`/`import_entry_lineage` da S3
e o contrato de correções S1-D são dependências, não lógica duplicada na T2.
Testes atuais não fecham AT-01 com escritores antigos, deadlocks de todos os
interleavings ou snapshot financeiro depois de espera. T3/T5 devem implementar
pedido → contexto → cartões → originais → classificações → controles S4 com
releitura completa de evidências antigas e novas. Não inverter essa ordem em
guards tardias nem usar snapshot persistido como verdade financeira.

## Desempenho e revisão estática

`recurrence_image` consulta PK tipada; não usa `to_jsonb(t) @> key` varrendo toda
a tabela. Esse filtro genérico aparece somente no writer de fixtures privilegiadas
dos testes. Partição usa prefixo espaço/série/segmento e índices existentes;
ocupação usa `(space_id,origin_id,...)`, ponteiros e chave de release. Afetados são
restritos antes dos joins financeiros. Não se alterou índice por microbenchmark.

Persistem scans de versões/slots de toda a série afetada, join entre segmentos,
lookup do plano array por escrita e construção incremental de mapas JSON no
COMMIT. Janela90dias não limita essas despesas nem vencidos acumulados. Uma
guarda diferida não remove write skew sozinha: o mutex comum é essencial.
Medições abaixo foram sequenciais, após a regressão SQL/API e antes de Auth,
com fixtures privilegiadas de uma série dividida em faixas contíguas. Tempo de
construção da fixture não integra as colunas; cada coluna inclui roundtrip local.
Não se instrumentou o tempo interno isolado de cada trigger.

| Faixas / linhas no plano | Bytes do plano | INSERT manifesto ms | Escritas ms | COMMIT ms | Leitura pontual ms |
| --- | --- | --- | --- | --- | --- |
|10 /16 |16972 |10,61 |25,57 |23,60 |0,018 |
|50 /56 |62132 |18,07 |56,39 |21,38 |0,020 |
|150 /156 |175382 |51,59 |158,45 |42,80 |0,046 |

EXPLAIN ANALYZE/BUFFERS da consulta por espaço/segmento/from_ordinal: Seq Scan
nos conjuntos pequenos; Index Scan em `recurrence_ranges_version_idx` na amostra
de150 faixas, uma linha retornada. Não se forçou uso da PK nem se afirmou que
um índice específico sempre será escolhido. É o predicado tipado equivalente
ao lookup, não profiling interno do PL/pgSQL ou benchmark do calendário.
Nenhuma instrução atingiu8s. As três amostras não provam complexidade assintótica,
latência de grandes cargas ou ausência de deadlock. Limite SQL8s preservado.

## Cobertura e pendências

PG06/PG12/PG13 são rótulos sobrepostos, não contagens somáveis. A tabela de
validações registra casos físicos distintos. Testes antigos foram preservados;
novos casos cobrem F05 multi-linha/leitura concorrente, versão aplicada inválida,
meio incompatível novo/anterior, prova liberada, DELETE inválido, disputa de
origem, BYPASSRLS/ACL/identidade ausente e limites monetários textuais.

| Garantia | Situação |
| --- | --- |
| FKs compostas, catálogo, ACL, RLS A/B/anon, imutabilidade, conjunto exato/rollback | Recortes físicos executados com asserts positivos/negativos e COMMIT real |
| Revisão após espera S4 e disputa de origem | Duas conexões, espera observada, resultado físico verificado |
| Replay HTTP S4, schemas fechados, normalização/UUID e autoria do comando | T3; não existe RPC pública S4 |
| Capacidade efetiva após correção/undo e cadeia de substitutos | T3/T5; capacidade nominal física não substitui efetividade |
| Dispensa E0, abatimento/reabertura com fatos, LF-02 inequívoco e invalidação posterior | Domínio T1 e recortes físicos; integração financeira ainda pendente |
| AT-01 | Comprovação parcial; faltam escritores financeiros concorrentes e renovação do snapshot financeiro |
| AT-06 | ACL/visão integral/plano/COMMIT físicos comprovados nos casos testados; construtores autorizados e closure financeira pendentes T3/T5 |
| Carga, arrays grandes, milhares de slots/vencidos e histórico acumulado | PG16/T3/T5; amostra pequena não encerra risco |

## Validações finais

Código corrigido e testes adicionais: commit
`cb84381b792c1c203fb141ac9275084fe8a0c309`. As execuções anteriores à criação
desse commit usaram a mesma árvore SQL/testes final; nenhuma alteração posterior
de código foi feita. Node canônico24.22.1, PostgreSQL17.11, somente alvo local.

| Verificação | Resultado efetivamente observado |
| --- | --- |
| Reprodução anterior às correções |55/58; três recusas ausentes (AF-01 e dois caminhos AF-02). AF-03 isolado0/1 pela mesma ausência de recusa |
| Reinstalação limpa protegida | Aprovada, incluindo as duas migrations S4;13 estruturas preservadas no modelo, sem mudança de PK |
| Físicos após correções, primeira rodada |61/61; testes adicionais de ACL e dinheiro depois incluídos na integral |
| SQL S0 | Aprovado, termina em ROLLBACK |
| SQL/API integral |233/233 em211,46s;170 anteriores/destino +63 T2; zero falhas/skips |
| PG06/PG12/PG13 aplicáveis |63 casos distintos:7 rótulos PG06,56 PG12,6 PG13, com sobreposição; não somar os rótulos |
| Check | Aprovado: lint, tipagem de domínio e180/180 testes, zero falhas/skips; lint repetido após os últimos testes novos |
| Web typecheck e componentes | Aprovados;63/63 componentes,14 arquivos |
| Build autenticado / bundle | Aprovados; chave administrativa ausente, mesma aplicação ConnectedApp-CNY-eiEX.js |
| SQL lint / advisors | Aprovados;81 achados do Splinter, nenhum bloqueante pelo verificador vigente, sem exceção/timeout novo |
| Auth integral no commit de código final |120/120 em10,1min; Chromium60/60 e WebKit60/60, zero falhas/skips/retries |
| Catálogo final real |13 tabelas,129 constraints,39 índices,27 triggers não internos,9 funções privadas,13 políticas; anon3s/authenticated8s preservados |
| Encerramento | db:stop aprovado; nenhum container ativo, volume Financeiro preservado;64 capturas históricas restauradas e sem diff |

O ajuste monetário R12 anterior está somente em `private.require_recurrence_terms`
e na guarda de overrides de F06. Referências ao helper existem apenas no laço de
F03/F06 de `require_recurrence_integrity`; nenhum escritor S0–S3 o invoca.
SQL bigint é normalizado como número na imagem; override monetário persiste texto
canônico, dentro de0..900000000000000. Os testes novos verificam esse teto e
rejeitam `01`, `1.0`, `1e2`, negativo e valor acima do teto, com COMMIT recusado e
rollback sem ocorrência. Os testes anteriores preservam V=null, V=0 e rejeição
de Number em override. Não mudou formato/erro monetário público S0–S3.

Auth foi iniciada às08:28 de29/10/2026 (America/Fortaleza), concluída às08:38,
depois de todas as correções SQL, da reinstalação e do commit cb84381. Sem concorrência com SQL
intensivo, trace/vídeo/screenshot Auth desabilitados, workers1/timeout90s e sem
retries. Capturas de evidência explicitamente geradas pelos testes foram
restauradas dos blobs Git, preservando as64 capturas históricas. O cenário
WebKit de correção sucessiva passou em6,8s. Não houve ERR_NO_BUFFER_SPACE ou
timeout nessa rodada; as ocorrências históricas continuam de causa inconclusiva,
não foram apagadas nem declaradas corrigidas por uma execução verde.

Verificações documentais finais: UTF-8 estrito,77 referências locais existentes,
IDs/NE87 preservados, diff --check, nenhuma alteração de migration histórica,
domínio T1, dependências, CI ou contrato financeiro. Comparação de árvores com
40830db mostra somente T2 e documentação de estado; comparada com main, a branch
ainda inclui a manutenção de portas e seus testes pertinentes. Nenhum temporário
de `.supabase` está rastreado. Os quatro helpers de auditoria desta rodada foram
removidos após validação; logs sanitizados ficam ignorados e não integram o PR.

## Parecer e publicação

| Gate | Parecer | Fundamentação / limite |
| --- | --- | --- |
| A — Integridade física T2 | **APTO** | Instalação limpa, conjunto exato, F05/ocupação/referências/histórico e rollback testados; três P2 corrigidos. Não inclui semântica dos comandos inexistentes |
| B — Segurança RLS/ACL/guardas | **APTO no recorte T2 fechado** | ACL/RLS reais, visão integral do owner, autoria e guardas aplicáveis comprovadas; sem escrita pública. AT-06 completo depende de construtores/closure financeira T3/T5 |
| C — Compatibilidade S0–S3/T1 | **APTO COM RESSALVAS** |233 SQL/API,180 domínio,63 componentes e120 Auth aprovados após as correções. Ressalvas históricas de browser/Windows permanecem inconclusivas; nenhuma regressão financeira observada |
| D — Prontidão para publicação de PR | **RECOMENDÁVEL** | Entrega local consistente para revisão, com escopo e limites explícitos. Publicar exige nova autorização; não é prontidão automática para T3 |

Não há decisão funcional nova necessária para estas correções nem bloqueio físico
novo aberto no recorte T2. AF-04 e AT-01/AT-06 permanecem rastreados como riscos/
provas pendentes; não alegar segurança completa, ausência de deadlocks ou escala
validada. Nenhum dos87 critérios integrais foi promovido por esta auditoria.
Antes de T3: autorização específica, construtores/schema/replay fechados,
instantes/autor capturados no servidor, protocolos financeiros de locks/releitura,
adaptadores de efetividade e LF-02 sem ambiguidade, limites de footprint e testes
transacionais T3/T5. Não iniciar essa fatia por consequência do gate de PR.

Recomendação de composição futura: primeiro PR independente da manutenção de
portas (`fix/local-supabase-ports`,40830db), com suas ressalvas históricas; depois
PR T2 sobre main contendo essa manutenção. Os quatro cherry-picks têm rastreio
-x, mas não a mesma ancestralidade dos commits originais. Um diff de duas árvores
pode excluir portas idênticas enquanto o diff de PR por base comum ainda as inclui.
Após a futura incorporação da manutenção, recomendar autorização específica para
integrar a main real à T2 por merge normal e revisar a base comum/diff do PR.
Alternativa: branch de revisão nova sobre essa main, transportando só commits T2
pertinentes e resolvendo documentação explicitamente. Nenhuma alternativa foi
executada; esta rodada não faz merge, rebase, nova branch ou publicação.

## Checkpoint de reconstrução pós-PR16 —29/10/2026

Este complemento sucede somente a estratégia operacional de branch/publicação
acima. A auditoria em8ce9a75/cb84381 e seus resultados não mudam de base histórica.

Main pós-PR16: `35ce91eacc959f7b27c329b970d7e1fc9ff9b54c`.
Original `feat/s4a-t2-integridade` preservada em6163fae. Nova branch
`feat/s4a-t2-integridade-pr`, commit de transporte c4baf9a, parte diretamente
da main atual, sem duplicar os quatro cherry-picks da manutenção.

Foram comparadas diretamente as árvores finais main/original, não seu ancestral
comum antigo. O delta líquido de nove arquivos foi aplicado e a árvore completa
do commit c4baf9a conferida idêntica a6163fae. Os SQLs são byte a byte os mesmos,
em LF; os testes têm os mesmos blobs Git. Assim AF-01 (versão aplicada), AF-02
(meio das evidências), AF-03 (prova sobre alocação liberada), F05 e os63 casos
físicos não foram reimplementados nem enfraquecidos.

Diferenças adicionais intencionais contra a original limitam-se a quatro docs:
AGENTS, estado, relatório T2 e este complemento. Atualizam base, branch e novas
execuções, sem sobrescrever evidências antigas ou orientações válidas da main.
O [relatório T2](S4A_T2_RELATORIO_INTEGRIDADE.md) lista os nove arquivos e os12
commits exclusivos da branch antiga, incluindo os quatro de manutenção excluídos.
Nada mudou em portas/harness, writers S0–S3, dependências, contratos ou capturas.

Verificações antes dos testes: diff --check, UTF-8 e LF dos SQL, pesquisa de padrões
reconhecíveis de segredo sem correspondências, nenhuma referência local ausente,
nenhum temporário rastreado e ancestral35ce91e confirmado. Sem aprovação funcional
nova. AT-01/AT-06 permanecem parciais; os87 aceites integrais continuam NE.

Reinstalação limpa, domínio180/180, SQL/API233/233 (63 físicos T2), componentes
63/63, lint, tipagens, build/bundle, SQL lint e advisors81/nenhum bloqueante
foram repetidos e aprovados no commit de transporte c4baf9a, com somente Markdown
de checkpoint em edição. Não são resultados atribuídos ao HEAD antigo.
Auth integral executada às11:45–11:56 de29/10 (America/Fortaleza), depois das
demais suítes:120/120 em11,4min, Chromium60/60 e WebKit60/60. Sem falhas, skips,
retries ou alteração de timeout; cenário WebKit de correção sucessiva7,0s.
Os eventos históricos de browser continuam inconclusivos, não declarados corrigidos.

Catálogo final real:26 migrations, ambas S4 presentes,13 tabelas/129 constraints/
39 índices/27 triggers não internos/9 funções privadas/13 políticas. Owner
postgres não-superuser e BYPASSRLS preservado; ACL/RLS/visão integral e COMMIT
retestados nos63 casos, sem inferir autorização de negócios T3. Timeouts8s/3s
inalterados. Nenhuma falha de integridade ou regressão financeira observada;
nenhuma correção de código/SQL foi necessária na reconstrução.

| Gate pós-PR16 | Parecer |
| --- | --- |
| A — Reconstrução da branch | **APROVADO**: base35ce91e e delta líquido comprovados, original6163fae intacta |
| B — Integridade/regressões T2 | **APROVADO COM RESSALVAS**: provas aplicáveis aprovadas, limitações históricas/AT-01/AT-06/T3/T5 preservadas |
| C — PR Draft T2 | **RECOMENDÁVEL**: branch pronta para solicitar autorização de publicação, sem publicar nesta rodada |

Os gates A–D da auditoria anterior continuam históricos, não foram reescritos.
Agora não é necessário integrar main por merge/rebase: a nova branch já parte
do PR16. Comparações de dois/três pontos na base nova mostram os mesmos nove
caminhos T2, sem portas/harness/frontend. Contra a original, só os quatro docs
de checkpoint divergem; SQL e testes são os mesmos. Original, volume e64 capturas
preservados, stack encerrada, quatro helpers temporários removidos e nenhum
diagnóstico rastreado. Sem push/PR/merge/deploy ou T3. Os87 aceites continuam NE.
