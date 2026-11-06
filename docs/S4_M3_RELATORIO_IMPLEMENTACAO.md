# M3 — planejamento financeiro integrado, entrega local

## Revisão remota posterior — PR21,05/11/2026

Publicado como [Draft21](https://github.com/viniciusfs-seno/financeiro/pull/21)
em6aedcbc. Codex identificou AM3-07/08: realização fora do horizonte apagava
pressão planejada e detalhe de projeto não revalidava capacidade/identidade de
destinações após revisão do item. Ambos reproduzidos:0/4 antes,4/4 depois.
Migration aditiva `20261105035846_s4b_m3_remote_review_read_models.sql`,12M3 e
54totais;53anteriores intactas. Corrige somente dois modelos privados de leitura;
sem alteração financeira automática,writer,frontend ou permissões. Quinta
regressão inclui ordinal removido. Ver auditoria para causa e validação atual.
194Auth anteriores continuam prova do SHA funcional820dbe6 com sonda temporária;
não são execução sobre a migration12. CI/revisão do novo SHA precisam concluir.

## Checkpoint posterior —05/11/2026

Única Auth integral autorizada sobre código funcional820dbe6:194/194,18,2min,
97Chromium/97WebKit,Node24.22.1,sem retries,novos skips ou timeout ampliado.
Coletor temporário sanitizado ativo:20contextos observados aprovados,nenhum
bloqueio capturado. Causa WebKit histórica inconclusiva;nenhuma correção causal.
Possível interferência de timing da sonda não foi excluída. Instrumentação
removida; fontes idênticas ao820dbe6 e64capturas preservadas por hash.
Tipagem/build autenticado/bundle aprovados após restauração; volume preservado.

Autorização explícita permite um único Draft após essa integral verde,mesmo
sem causa conclusiva,com ressalvas no PR. Não autoriza merge. CI/revisão Codex
serão evidências adicionais do SHA publicado.467SQL/API,215domínio,149componentes
e demais provas financeiras permanecem históricas/aplicáveis por igualdade de
fontes,não novas execuções.53migrations e seis P2 intactos. Ver encerramento na
[auditoria independente](S4_M3_AUDITORIA_INDEPENDENTE.md). Os checkpoints abaixo
mantêm seus resultados e restrições históricos;20aceites M3/87S4-A seguem NE.

Coleta dirigida04–05/11/2026 sobre66783ad: fixture por página, transições e
captura antes do teardown validadas em controles. Caso1/1, contexto14/14 e única
repetição14/14 não reproduziram o bloqueio. Sem causa demonstrada ou correção
de produto; Auth/publicação bloqueados. Artefatos para análise externa estão
somente locais/ignorados, com calibrações separadas. Fontes restauradas e build/
tipagem/bundle aprovados; SQL/seis P2 inalterados. Ver auditoria independente.

Retomada Auth/WebKit04/11/2026, base786a40f: bloqueio novamente reproduzido
em correção de compra S2. Não há causa demonstrada nem correção de produto;
lotes dirigidos verdes não liberam publicação. Coletor temporário corrigido
por arquivo, testes restaurados,13componentes recibo/replay aprovados. Nenhuma
alteração financeira/SQL; provas anteriores mantêm seus SHAs. A seção Retomada
da auditoria registra os resultados e o limite de novas repetições. Sem Draft,
push, CI remoto ou revisão Codex nesta rodada; Auth/publicação bloqueados.

## Checkpoint posterior — auditoria adversarial e Draft autorizado

04/11/2026. Autorização posterior permite publicar esta única branch como Draft
após regressão satisfatória, sem merge/deploy/M4. O fechamento abaixo permanece
histórico em `d290f84`; não atribuir aquelas contagens ao código corrigido.
Reproduções AM3-01–06/P2 e correções `f062c24`/`9778469`/`9b9e555`/`4c9ba81` estão na
[auditoria independente](S4_M3_AUDITORIA_INDEPENDENTE.md).
São agora11migrations M3/53totais, mantendo as42incorporadas intactas e13RPCs.
Instalação final limpa53/53 e upgrades36→53 e50→53 passaram. Integral SQL/API
467/467 (60M3 incluídos),215domínio,149componentes,lint/tipagens/build/bundle
aprovados; advisors152 sem bloqueantes; demo17+1skip histórico. Código377226b,
SQL idêntico ao bf20912 validado. Auth final **BLOQUEADO**:192/194 na primeira
rodada e segunda interrompida após nova falha do botão legado no WebKit.
Repetições8/8 e diagnóstico sanitizado6/6 não são prova de correção causal.
Instrumentação removida, sem alterar OperationDialog/writers ou timeout.
Publicação/CI/revisão Codex pendentes, nenhum push/PR. Gates finais A–I e
evidências completas na auditoria; não reatribuir194intermediários à migration11.

04/11/2026. Branch `feat/s4-m3-planejamento-integrado`, base incorporada
`ac82ffc7424518571d348832ed0d54248520924e` (PR20), pacote documental
`35fb6f845fec9ca08da91daa91638112f020d068`. D01-A–D11-A aprovadas expressamente
com cinco esclarecimentos em 04/11; registro `a0b8c68`. Domínio `f6fe82f`, backend
`276b1c8`, interface `3afc8d044c798d6f4b0fe31b443194255807321a`,
regressão histórica `0255e5f` e parser de sugestões `3cfeba9`.
Correções adicionais de segurança operacional: `cd2434b` e `bbd31d8`.
Runtime final `6fb9ddf845f29b004ed3453e0aa9de56c0dc10f9`; teste acessível final
`15df7fa13af83d159031295ae8342f453b9c8b66`. Commit documental de fechamento
posterior não altera runtime nem atribui execuções antigas a outro código.
Históricos M1/M2/Central preservados. Nenhuma publicação desta branch autorizada.

## 1. Implementação

[Contrato técnico efetivo](S4_M3_CONTRATO_TECNICO.md) descreve as 13 RPCs,
corpos fechados, locks, modelo físico e limites. O pacote funcional e suas
alternativas permanecem preservados, com a aprovação registrada no cabeçalho.

- Projeção S4-B recompõe caixa real por corte, obrigações M1/Central, agenda S2,
transferências, vencidos, rendas previstas qualificadas e reservas. Conservador
e estimado separados; desconhecido não é zero. Consulta não materializa nada.
- Metas: alvo, prazo, pesos inteiros, mínimos, máximos, pausa, distribuição exata
por maiores restos, residual e aceitação atômica com revisão conservadora.
- Reservas virtuais coexistem na mesma conta. Destinação não duplica a mesma
saída na curva; liberação hipotética não persiste. Liberação/consumo reais são
decisões auditadas; consumo requer evidência efetiva na conta e capacidade.
- Transferência própria é prova auxiliar exclusiva entre metas, nunca dinheiro
novo nem adição automática ao progresso. Correções invalidam a prova atual.
- Compras: custo integral separado de parcelas exatas, datas explícitas/custos
confirmados, simulação read-only e conversão exclusiva em meta. Nenhuma compra
real S2 é criada. Promoção usa referência tipada de obrigação/fato existente.
- Projetos: teto próprio, itens conhecidos/desconhecidos, cenários desligados
por padrão, metas financiadoras, custo computável exclusivo por raiz, tags
informativas e histórico. Consumo bruto/refund/líquido separado de caixa,
orçamento, reserva e necessidade de financiamento.
- UI React/Vite existente em `/app/planejamento`: quatro áreas, formulários,
prévia/confirmar/COMMIT/recibo, histórico, recuperação em memória, corte/horizonte,
explicação de origem/lacunas, viewport/temas/teclado e carregamento sob demanda.
Nada financeiro em URL ou storage. SessionDecisionHost permanece inalterado.

Não implementa orçamento mensal geral por categoria, rollover, rentabilidade,
pagamentos automáticos, M4 ou notificações externas. Categoria detalhada dos
itens/agregação visual ainda não compõem esta interface; planejamento por itens
identificados está disponível. Orçamentos mensais/rollover permanecem no roadmap.

## 2. Banco e segurança

Oito migrations criadas pelo CLI fixado 2.121.0, após as 42 incorporadas intactas:

1. `20261104043841_s4b_m3_planning_foundation.sql`
2. `20261104044113_s4b_m3_projection_read_model.sql`
3. `20261104044356_s4b_m3_operational_contracts.sql`
4. `20261104044625_s4b_m3_transactions_and_queries.sql`
5. `20261104045410_s4b_m3_atomic_reservations.sql`
6. `20261104045653_s4b_m3_planning_views.sql`
7. `20261104062457_s4b_m3_resource_capacity.sql`
8. `20261104062937_s4b_m3_reserve_coverage_review.sql`

Instalação limpa 50/50 em PostgreSQL 17.11 e upgrade sobre base M1 com origens
ocupadas/liberadas e COMMIT M1 em andamento passaram. Inventário M3 observado:
5 tabelas (4 públicas/1 privada),32 constraints,21 índices,6 triggers,30 funções privadas,
13 wrappers públicos. RLS nas 5 tabelas, owner postgres sem superuser e com
BYPASSRLS. ACL e autorização explícita complementam RLS; DML cliente fechado.
Portas/harness/projeto/container permanecem rígidos15420–15423/127.0.0.1.
Antes dos resets: ausência de cliente ativo e somente dados sintéticos comprovadas.

Manifesto privado por transação com plano/observado exatos. Guarda imediata
confere imagens e observação única; diferida confere imagens finais, eventos,
recibo, contexto financeiro e cobertura conservadora de reservas aumentadas.
Erro diferido testado com rollback de recursos/eventos/head/recibo/manifesto.
Fixture privilegiada de corrupção prova rollback; autorização é testada
separadamente por SQL/HTTP com A/B/anônimo/JWT inválido. Não há API de fixture.

C0/C1 ocorre em consultas separadas após espera real, sob READ COMMITTED.
Contexto FOR SHARE, mutexes S2 ordenados, contas FOR UPDATE, mutex S4 e M3;
writers antigos intactos. 15 casos no arquivo de concorrência, sendo 14 com espera
observada em duas conexões e 1 recusa sequencial de revisão obsoleta. Cobrem UUID
idêntico/distinto, reserva×reserva, reserva×despesa S1, correção S1/refund S2/undo S3
nas duas ordens, contexto e prova auxiliar disputada. Não equivalem a todas as
corridas possíveis. Virada real à meia-noite e deadlock específico M3 não foram
forçados; as provas anteriores M1 continuam com seus limites.

## 3. Defeitos e revisão adversarial

| ID | Evidência e causa | Correção / regressão |
| --- | --- | --- |
| M3-IA01/P2 | E2E inicial 12/14: Chromium e WebKit recusavam conversão de item; validador aceitava somente kind purchase | Conversão aceita item ou purchase autorizado com identidade estável/única; SQL dedicado e jornada posterior 2/2 passaram |
| M3-IA02/P2 | Regra de projeto reproduziu 1 falha: reserva da meta destinada a outra obrigação produzia funding_complete=true | Destinação divergente impede financiamento completo e retorna necessidade indeterminada/revisão; mesma reprodução passou após correção |
| M3-IA03/preventivo | Revisão mostrou que simulação trocava identidades plan por candidate e perdia cobertura existente | Mantém identidade da agenda deslocada; regressão preserva data demonstrada e reserva persistida. Sem execução anterior registrada desse caso |
| M3-IA04/preventivo | Recibo frontend inicialmente conferia poucos campos | Confere espaço/pedido/ação/corpo/imagens e IDs/revisões, lote completo; recibo incompatível não vira sucesso |
| M3-IA07/P3 | Opções de destinação com mesma fonte/data podiam apresentar rótulos iguais | Rótulo inclui natureza legível, nome disponível, valor e identidade canônica. Teste de duas obrigações coincidentes em 320px confirma a referência escolhida e ausência de movimentação |
| M3-IA05/P2 | Reprodução com estado válido no limite: comando gravou recurso1001 e a leitura posterior recusou54000; prévia de lote também aceitava cruzar o limite | Migration7 valida capacidade na prévia individual/lote e no trigger serializado de inserção. Duas conexões disputam a última vaga; edição/leitura/replay permanecem no teto. Fixture privada comprova rollback do lote que falha depois de uma linha válida |
| M3-IA06/P2 | Reprodução retornou meta sem revisão apesar de caixa insuficiente e projeto com funding_complete=true após excluir sua conta-fonte da liquidez | Migration8 deriva revisão pela cobertura atual, escopo líquido e validade do consumo. Não altera reserva/progresso persistido nem impede despesa antiga; necessidade de projeto fica indeterminada. Regressão SQL e jornada UI correspondentes |

Iteração inicial também corrigiu sintaxe PLpgSQL, variáveis ambíguas, casts JSONB,
volatilidade de helpers e tipagem de componentes/recibos. Esses erros ocorreram
no código M3 em desenvolvimento, antes da instalação limpa/final. Nenhuma
migration incorporada ou writer antigo foi editado. Nenhum P1 foi reproduzido.

Outras provas: prova de transferência exclusiva/não aditiva após correção S1;
custos entre projetos não duplicados, tags não somam; consumo de reserva por
pagamento de fatura não vira custo de projeto; realização e target são explícitos;
cursor forjado/obsoleto rejeitado; simulação/cobertura não posta dinheiro;
JSON HTTP original rejeita números monetários, datas impossíveis e campos extras.

## 4. Validações desta execução

Backend final em `bbd31d8`; as primeiras definições SQL do commit `276b1c8`
estavam na árvore durante a instalação limpa. A primeira integral executada
com Node 24.20.0 passou 451/451. Uma regressão extra de custo entre projetos foi
acrescentada depois de seu módulo ter sido carregado. Rodada canônica intermediária
Node 24.22.1 aprovou 453/453, incluindo os 46 casos M3 (15 concorrência,14 financeiros,
15 contratos/físicos,1 HTTP e 1 escala, já contidos na integral). Os 14 financeiros
incluem a prova de corte histórico acrescentada em `0255e5f` antes da carga do
seu módulo nessa rodada. Auth190/190 passou em 19,4min sobre as 48 migrations,
antes das correções IA05/IA06. Essas evidências não são atribuídas ao novo HEAD.
Após as duas migrations corretivas: instalação limpa 50/50, upgrade populado1/1
e reproduções direcionadas3/3 passaram. A primeira tentativa dos dois testes de
capacidade teve erro22P02 na fixture (array pg sem JSON.stringify); foi corrigida
antes da reprodução real do defeito. A reprodução válida anterior foi0/2capacidade
e 0/1cobertura; depois3/3. Nenhum timeout foi aumentado ou skip criado.

Fechamento: a integral sobre50 migrations em `bbd31d8` passou 456/456, incluindo
49 casos M3 e 407regressões anteriores, em 561,1 s; Auth integral192/192 passou em
16,3min nesse backend e bundle correspondente. O último ajuste de runtime,
`6fb9ddf`, é somente rótulo/desambiguação e largura do seletor de destinação.
Após esse ajuste:145componentes, tipagem/build/bundle/check e 20E2E M3 passaram.
O novo teste inicialmente falhou no localizador getByLabel exato do select;
a árvore de acessibilidade mostrou combobox correto, e o teste passou a usar
getByRole/combobox, leitura das options nativas e espera pela contagem exata.
Houve18/20 na primeira dirigida, duas tentativas diagnósticas0/2 e 2/2 após a
correção de localizador; a suíte M3 final20/20 passou em 2min no `15df7fa`.
Não houve relaxamento financeiro, skip/retry configurado ou timeout elevado.
As18jornadas M3 anteriores são repetidas nos20finais; não somar192+20 como
212 casos independentes. Há 194cenários Auth distintos exercitados, mas não uma
nova execução integral194/194 após o ajuste de rótulo. Validação final foi
proporcional ao delta visual; essa distinção permanece explícita.

| Verificação | Resultado final |
| --- | --- |
| Check/lint/typecheck domínio | Aprovado no Node 24.22.1 |
| Domínio | 215/215, incluindo 20 novos testes M3 e propriedades exaustivas pequenas |
| Instalação limpa/upgrade populado | 50/50 e 1/1 upgrade aprovados após IA05/IA06 |
| SQL S0 | Aprovado, transação revertida |
| SQL/API final canônica | 456/456;49 M3 incluídos, sem skips/falhas,561,1 s |
| Componentes | 145/145 no Node 24.22.1, incluindo 13 M3 |
| Tipagem/build autenticado/bundle | Aprovados no Node 24.22.1 |
| SQL lint | Aprovado |
| Advisors final | 151 achados;78 FK sem índice,12 índices não usados,61 wrappers SECURITY DEFINER; nenhum bloqueante |
| Demo | 17aprovados/1skip histórico de capturas WebKit,48,6 s; nenhum skip novo |
| Auth Chromium/WebKit |Integral192/192 após IA05/IA06; última UI M3 20/20, com 2 casos novos e 18repetidos |

Advisors variam com dados/uso de índices: não comparar 151com132 históricos como
se fosse diferença estrutural. M3 introduz 6 avisos de FKs técnicas sem índice
composto específico e 13 wrappers intencionais. Há 1 aviso de índice M3 não usado
no momento da coleta. Os wrappers têm classificação por assinatura exata no
harness após prova real de ACL; nenhuma isenção por prefixo ou grant permissivo.
FKs de autor/último pedido pertencem ao grafo fechado/imutável, com prefixo de
espaço já indexado; risco de custo segue aberto, não altera integridade. Índices
de unicidade não são removidos por falta de uso estatístico nesta amostra.

## 5. Medições e limites de generalização

Primeira integral, dados fictícios e SQL 8 s mantido:

| Séries pertinentes | 90 dias | 12 meses |
| --- | --- | --- |
| 1 | 100 ms/3 fluxos | 97 ms/13 fluxos |
| 100 | 233 ms/300 fluxos | 1816 ms/1300 fluxos |
| 500 | 2320 ms/1500 fluxos | Recusa explícita 54000/73 ms antes de expansão |

COMMIT de meta 371 ms em espaço separado; acesso paginado Limit,3 buffers compartilhados,
execução 0,043 ms. Rodada direcionada anterior mediu 3318 ms no caso 500/90 dias.
Não são benchmark universal; diferenças de carga/cache existem. Não houve índice
adicionado por microbenchmark. Limites publicados no contrato técnico evitam
truncamento, mas fingerprint histórico/arrays/guardas mantêm risco P3 superlinear.
Simulação extensa pode recusar54000 sem declarar ausência de compra viável.

Rodada canônica de453 casos, anterior a IA05/IA06:1 série 85/91 ms (90 dias/12 meses),100 séries 232/1834 ms,
500 séries 2574 ms em 90 dias e recusa 54000/65 ms em 12 meses; COMMIT de meta 326 ms,
acesso paginado 2 buffers/0,017 ms. A leitura não enumerou as 500 séries de outro
espaço quando consultou o usuário isolado. Não generalizar esses tempos para
500 séries semanais antigas, grandes históricos, muitas reservas ou prazos maiores.

Avaliação incompleta explícita: fatos S2 futuros em relação ao corte, intenção
de cartão sem agenda assumida, target com evidência futura, valores/desvios de
configuração/destinação desconhecidos. Não promete recomposição completa desses
casos ainda não representáveis, nem visão bitemporal. Não cria alternativas
financeiras para torná-los completos artificialmente.

O teto de1000 recursos inclui registros antigos/inativos e não expurga histórico.
A operação que ultrapassa o teto é recusada antes de confirmar; consultas,
edições e replay de decisões existentes continuam possíveis. Ampliar capacidade
ou contratar retenção/arquivamento exige medição e desenho próprios, sem apagar
trilha para contornar o orçamento. As fixtures de volume usam construtor privado
local com manifestos/guardas/COMMIT reais, sem desabilitar triggers; não são prova
de1000operações HTTP nem APIs públicas de carga.

Realização de intenção exige correspondência integral do valor com o fato
referenciado. Realização parcial/divergente exige revisão; não há rateio ou
substituição parcial presumidos. Custo do projeto sem vínculo ao item continua
independente, sem deduplicação por nome/valor. O usuário deve revisar a intenção
e sua referência antes de afirmar financiamento completo.

O conceito de cenário da arquitetura foi consolidado tecnicamente em política,
hipóteses explicitamente ativas e duas leituras conservadora/estimada. Não há
coleção de cenários financeiros nomeados com snapshots persistidos. Isso não
altera a separação financeira aprovada nem cria reserva ao explorar hipóteses.

## 6. Aceite, gates e encerramento

[Matriz M3](S4_M3_CRITERIOS_E_EXEMPLOS.md) separa domínio/SQL/HTTP/concorrência/UI/HH.
Os 20 aceites M3 e 87 históricos S4-A não recebem aprovação integral por testes
técnicos. Homologação humana, leitores de tela reais, aparelhos físicos e escala
em combinações não exercitadas continuam pendentes. AT-01/AT-06 têm provas
substanciais por cenário, não garantia universal.

| Gate local | Parecer | Limite |
| --- | --- | --- |
| A — Aprovação/contratos operacionais | APROVADO COM RESSALVAS | D01–D11 aprovadas e módulos integrados; representações parciais/fatos futuros e categorias detalhadas têm limites explícitos |
| B — Segurança/integridade | APROVADO COM RESSALVAS | Nenhum P1/P2 conhecido pendente; AT-01/AT-06 comprovados por cenário, não universais |
| C — Completude/escala | APROVADO COM RESSALVAS | Limites recusam excesso;500 séries/12 meses e cenários não representáveis não são demonstrados |
| D — Regressões técnicas | APROVADO | 456 SQL/API,215domínio,145componentes,192Auth e 20 M3 finais; diferença temporal visual documentada |
| E — UX/homologação | APROVADO COM RESSALVAS | Automação de teclado/temas/viewport/axe; leitor/aparelho físico e compreensão humana pendentes |
| F — Preparação de revisão local | APROVADO COM RESSALVAS | Diff consolidado e documentação; publicação depende de nova autorização e revisão das ressalvas |

Revisão final:42 migrations incorporadas byte a byte preservadas;8 novas em
UTF-8/LF e ordem única. Writers antigos, dependências/lockfile, contratos antigos
e 64 capturas não alterados no delta final. A busca de padrões reconhecíveis de
segredos não encontrou correspondências nos arquivos novos/alterados; não é
prova absoluta contra qualquer segredo possível. Não há diagnóstico temporário
rastreado. Histórico Central permanece em `1cb9e81`, main em `ac82ffc`.

Stack Financeiro parada pelo harness após as suítes; volume
`supabase_db_financeiro-s0-test` preservado e nenhum container do projeto ativo.
Os E2E regravaram55arquivos de evidência; foram restaurados exclusivamente esses
artefatos gerados, com hashes das 64 capturas iguais ao inventário inicial.
Os21helpers temporários criados nesta execução foram removidos. Foram verificados
8links locais nos novos relatórios/contratos/matriz e42arquivos do delta na busca
de segredos reconhecíveis, sem correspondências. A matriz histórica S4-A permanece
byte a byte inalterada e os20aceites integrais M3 continuam NE.
Nenhum push/PR/merge/deploy, banco hospedado, serviço pago ou M4 foi executado.
Próxima ação recomendada: revisão técnica independente e homologação das
ressalvas, seguida de deliberação específica sobre um único Draft integrado.
Validação posterior da migration12:65/65 M3 em142,45s,215/215 domínio,check e
lint SQL aprovados;advisors152 sem bloqueantes. Inclui5regressões remotas,
concorrência/HTTP/COMMIT e escala limitada500/90dias2068ms;500/12meses recusa54000.
CI integral e nova revisão Codex precisam corresponder ao SHA corretivo,sem
reutilizar resultados remotos de6aedcbc. Os53SQL anteriores não foram alterados.
