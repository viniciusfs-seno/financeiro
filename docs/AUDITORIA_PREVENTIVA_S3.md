# S3 — Auditoria preventiva do PR #13, 26/10/2026

Complemento mais recente, 27/10/2026: [desfazer e revisão SQL do Panorama](#investigação-final-do-desfazer-e-revisão-sql-do-panorama--27102026).
Anterior: [invariância estrutural OFX](#complemento-de-invariância-estrutural-ofx).
As rodadas anteriores permanecem abaixo como evidência histórica.

Base inspecionada: `87b77adcc5573531093e6a4527873ffef264453d`, branch
`feat/s3-importacao-extratos`, árvore inicialmente limpa e igual ao remoto.
Somente fixtures sintéticas e Supabase local descartável `financeiro-s0-test`.
As contagens anteriores 52/51/99/86 são históricas. Resultados finais desta rodada
ficam no complemento de auditoria do [relatório S3](RELATORIO_S3.md).

## Resultado por suspeita

Seis defeitos confirmados; nenhuma mudança de D1–D7 foi necessária.
Severidade expressa o impacto observado, não a quantidade de linhas alteradas.

| Item | Evidência | Severidade | Decisão | Teste | Resultado |
| --- | --- | --- | --- | --- | --- |
| P2 datas futuras | CSV e OFX interpretam data civil válida sem contexto temporal; `preview_personal_import` rejeita também `ignore`; UI não oferece exclusão. E2E original falhou em CSV e OFX 102 | P2 | Corrigir recuperação, mantendo a recusa do banco | Grupos `auditoria datas` nos cinco parsers; `auditoria fuso`; componentes e E2E `S3 auditoria de datas futuras` | Reproduzido; grupos direcionados passaram após correção |
| Totais da interface | Duas saídas de 1000/9900 centavos; excluir a segunda mantém o resumo de 10900 sem indicar que é bruto. O resumo não distinguia a seleção de novas despesas | P3 | Nomear bruto e mostrar separadamente novas receitas/despesas selecionadas, ainda sujeitas à validação | Componente `resumo distingue bruto...`; E2E futuro verifica bruto 13400 e seleção 3500 | Reproduzido; regressões passaram |
| Prévia desatualizada após `edit` | RPC com snapshot contendo candidata, seguida de exclusão dessa linha, recusa confirmação por `IMPORT_REVIEW_CONFLICT`. Na UI original, uma inválida devolvida de exclude a review bloqueia preparar confirmação; outras decisões permanecem | Sem defeito financeiro reproduzido | Preservar comparação no servidor e decisões; erro temporal conhecido ou nova prévia válida invalida a revisão; falha de leitura não descarta replay incerto | SQL `auditoria prévia`; componentes `prévia mantida...` e `consulta indisponível...` | Guardas já funcionavam; não atribuir bug corrigido à mera retenção de candidatos |
| Identidade histórica após substituição | CSV → OFX observado → desfazer observação → corrigir original com substituto efetivo → mesmo FITID com distinct cria outra despesa. Reproduzido também com pagamento S2 substituído | P1 | Proteger identidade enquanto houver descendente efetivo; aceitar somente vínculo explicitamente escolhido e exato | SQL `auditoria identidade histórica` S1/S2; E2E `S3 auditoria identidade histórica` | Ambos SQL falharam por ausência da rejeição; após correção, rejeição e vínculo legítimo passaram |
| Mapping RPC | `delimiter/decimal/dateFormat/encoding:null`, coluna 64 (base zero) e header 10000 eram aceitos apesar do contrato do parser | P3 | Validar tipos dos enums e fronteiras dos índices fornecidos; não inventar campos obrigatórios nem atestar o arquivo pelo mapping | SQL `auditoria mapping` | Falhou antes por aceitar entrada inválida; passou depois |
| Recibo incompleto na UI | Mesmo UUID/conta/linhas com parser diferente ou motivo divergente era aceito por `readImportReceipt` | P2 | Conferir parser e motivo canônico integral, incluindo null nas decisões financeiras | Dois novos testes em `contracts.test.ts` | Ambos falharam antes por ausência da recusa; passaram depois |
| Lote máximo no HTTP | SQL de 500 passava, mas API cancelou duas confirmações em ~8 s com 57014; lote/recibo ausentes e saldo zero. Perfil: 502 chamadas ao validador de data consumiram 12,3 s | P2 | Prova privada de existência do nome de fuso, só na transação; proprietário/fuso atual/dia continuam revalidados. Sem elevar timeout | `imports-http-limit.test.mjs` e `imports-date-cache.test.mjs` | HTTP falhou antes; após cache, 500 + COMMIT em ~1,3–2,3 s, replay e seis testes direcionados aprovados |

O teste inicial do componente de prévia usava consulta singular para dois alertas
(problema da linha e erro do formulário); a preparação foi corrigida para exigir
a mensagem específica. O build intermediário também detectou `exact` usado no
matcher Testing Library, opção exclusiva do Playwright; removida essa opção dos
testes, mantendo correspondência textual exata por padrão. Não são defeitos do
produto nem motivos para aumentar timeout ou reduzir cobertura.

## Datas: autoridade, atualização e privacidade

`snapshot.timezone/as_of` representa a leitura anterior de contas. Pode ficar
antigo depois de uma virada de dia ou alteração do fuso; não o usamos para decidir
se uma linha pode ser contabilizada. O parser/worker continua interpretando a data
civil do extrato sem deslocá-la por UTC e sem inventar contexto do espaço.

A regra temporal S1 permanece idêntica; o helper recebeu o fast path técnico
descrito abaixo, sem cachear proprietário ou dia. Na prévia
S3, sua recusa continua sendo EXCEPTION/SQLSTATE 22023 e `INVALID_INPUT`;
somente o erro de data futura recebe um HINT JSON fechado, versão 1, com código
`IMPORT_FUTURE_ROWS`, espaço/conta autorizados, fuso, dia financeiro calculado com
`statement_timestamp()` no servidor e ordinais futuros. Nenhuma linha bruta,
descrição ou identificador bancário integra o hint. Conta alheia falha antes disso.

A UI valida o contexto/ordinais do hint e marca essas linhas como problemáticas:
somente review/exclude, motivo obrigatório, nenhuma opção de criar/vincular/ignorar.
Decisões financeiras anteriores dessas linhas são retiradas; decisões das outras
linhas permanecem. `exclude` continua enviando somente ordinal/decisão/motivo.
Uma linha excluída mantém o problema até ser devolvida conscientemente a review
e validada numa nova consulta; um sucesso que nem enviou sua data não a declara válida.

Confirmar chama a prévia novamente sob os locks existentes. Mudança de fuso/dia
que torne uma linha futura retorna a mesma rejeição; a UI invalida a confirmação,
nunca afirma sucesso e oferece revisão/exclusão. Avanço do dia exige nova consulta
para liberar a linha na UI. Repetição de pedido já concluído continua acontecendo
antes da validação temporal mutável e devolve o recibo original, sem novo fato.
Erro de rede sem recibo confiável mantém o mesmo UUID/payload para replay.

Cobertura temporal: dia financeiro atual aceito; seguinte recusado em review,
ignore, income, expense, link e duplicate; exclude com/sem motivo; vários válidos
e um futuro; lote só de excluídas; sinal, saldo e receita; fake relógio do cliente
em 2099 e snapshot velho; alteração do dia no RPC do componente; fronteiras reais
do servidor entre Etc/GMT+12 e Pacific/Kiritimati; E2E em America/Adak com espaço
Pacific/Kiritimati, nos cinco formatos. Não alteramos relógio do sistema/banco nem
substituímos a função temporal S1 para simular testes.

## Identidade: fato substituído continua protegido

O predicado anterior só considerava o original efetivo. Uma correção pode
neutralizar esse original e manter o mesmo fato num substituto, inclusive após
outras correções. Desfazer apenas a observação não deve liberar o FITID para
outra contabilização enquanto essa cadeia tiver um fato efetivo.

O helper privado `import_identity_entries` percorre referências imutáveis de
substituição S1-D e S2 no mesmo espaço. `UNION` evita revisitar o mesmo evento;
o resultado contém somente eventos efetivos pelo predicado já existente.
Não há seleção automática de substituto nem alteração do diário, das regras S1-D
ou dos cartões. A confirmação mantém a comparação do conteúdo bancário canônico.
Identidade ativa conserva a restrição ao registro original observado. Identidade
inativa ainda associada a um fato efetivo bloqueia criação, mesmo com distinct.
Um vínculo a descendente requer escolha explícita do usuário, pertencimento à
cadeia e validações independentes de conta/data/valor/sinal/efetividade.

Os testes preservam o saldo ao recusar a segunda despesa e ao aceitar esse vínculo;
cobrem duas substituições sucessivas S1-D e substituição de pagamento S2.
Depois de desativar observações e neutralizar realmente toda a cadeia, a
reimportação explicitamente autorizada volta a criar uma geração legítima.
Sem fonte/ID forte, a semelhança continua sugestão: dois Pix legítimos podem ser
criados conscientemente. Nenhum hash fraco passou a ser uma chave de fato.

## Matriz de fronteiras entre camadas

### Prova privada de fuso para o limite HTTP

A migration aditiva `20261026010000_s3_date_validation_cache.sql` guarda somente
`transaction_id` xid8, `space_id` e nome de fuso em tabela privada unlogged com
RLS e sem grants de API. A confirmação S3 prepara a prova após validar o lote,
snapshot e arquivo, somente quando haverá criação financeira. A prévia não a grava.
O nome exato lido do espaço autorizado é verificado no catálogo antes de inserir.

O helper S1 mantém assinatura, STABLE, search_path, ACL e as comparações aprovadas:
proprietário atual, formato/nome do fuso e data <= dia financeiro do servidor.
O fast path só evita reenumerar `pg_timezone_names` se houver prova privada para
esta transação/espaço/nome. Fuso diferente exige nova consulta ao catálogo;
datas futuras e dono diferente continuam recusados mesmo com cache. Sem prova,
chamadas S1 isoladas seguem a validação original. GUCs e objetos temporários do
cliente não forjam essa prova. Limpeza usa SKIP LOCKED; perda do cache só exige
revalidação. A prova não contém data financeira, valores, arquivo ou linha bancária.

Antes de substituir o helper em runtime, a migration exige o contrato S1 original
por assinatura/metadados e fingerprint do corpo normalizado CRLF/LF. Definição,
volatilidade ou security definer inesperados abortam a otimização. Testes próprios
com LF/CRLF, forja via API, dia futuro, dono/fuso alterados e limpeza concorrente
passaram. A primeira preparação de teste tinha alias SQL `day` inválido; foi
corrigido para `financial_day`, sem mudar código de produto ou timeout.

O teste HTTP usa o mesmo prazo cliente de 15 s e o limite vigente do servidor
(cancelamento observado em ~8 s antes da correção), sem configuração ampliada.
Confere 500 eventos/1000 partidas, saldo textual exato, replay e payload divergente.
Assim, uma prova SQL por conexão direta já não substitui a prova do caminho HTTP.

### Valores imediatamente adjacentes

Valores são normalizados antes de contar, conforme o campo. Pontos de código
Unicode não equivalem a grafemas nem unidades UTF-16. Limites independentes se
acumulam: aceitar bytes no decoder não garante que a estrutura do arquivo seja válida.

| Campo / camada | Imediatamente abaixo | No limite | Imediatamente acima / inválido | Evidência / política |
| --- | --- | --- | --- | --- |
| Bytes arquivo, decoder/UI | 2097151 | 2097152 | 2097153 recusado | Novo domínio; UI usa size antes de ler; worker mantém validação própria |
| Bytes JSONB RPC | 2097151 | 2097152 | 2097153 recusado | SQL mede `octet_length(jsonb::text)`; exclude não contorna limite global |
| Movimentações/lote | 499 | 500 | 501 recusado | Domínio e SQL/API; máximo também confirmado no HTTP com o timeout vigente |
| Registros CSV | 9999 | 10000 | 10001 recusado | `readCsv`, sem truncamento |
| Colunas CSV | 63 | 64 | 65 recusado | `readCsv`; índices zero-based 62/63 aceitos, 64 recusado no RPC |
| Header zero-based | 9998 | 9999 | 10000 recusado | Domínio limita registros; RPC agora alinha índice fornecido |
| Campo CSV estrutural | 4095 unidades UTF-16 | 4096 | 4097 recusado | Guarda conservadora; limite financeiro textual de 300 aplica-se separadamente |
| ID externo | 299 pontos de código | 300 | 301 problemático; servidor recusa se não exclude | ASCII/emoji/acentos combinantes, CSV e quatro OFX; null/ausente mantém identidade fraca |
| Descrição | 299 pontos de código | 300 | 301 problemática; null/número recusados pelo RPC | Vazia é permitida; NUL CSV é problema; não enviar bruto excluído |
| Motivo | 299 pontos de código | 300 após btrim | 301, vazio/null/número/objeto/array recusados | Novo controle de recibo compara texto canônico; input UTF-16 é subconjunto conservador |
| Valor absoluto em centavos | 899999999999999 | 900000000000000 | 900000000000001 recusado | BigInt/texto; zero, float JSON e formatos ambíguos recusados; agregado SQL numeric não vira Number |
| Ordinal | 9999 | 10000 | 10001/zero/string/duplicado recusado | Domínio conserva ocorrência física; RPC exige inteiro e unicidade no lote |
| Data civil | Dia financeiro anterior | Dia financeiro atual | Seguinte requer exclusão | Parser valida 1900–9999; servidor decide não futuro no fuso financeiro |
| JSON / nulidade | Campos opcionais previstos | Formato fechado | Chave desconhecida, rows null, linha null recusados | SQL novo; não confiar em TypeScript; mapping parcial/null continua opcional, não prova de origem |

Datas impossíveis ou UUIDs malformados também podem falhar no cast SQL em vez de
produzir `INVALID_INPUT`; isso continua sendo recusa transacional, nunca sucesso.
Não se mudou o contrato S0 de btrim ASCII para normalização Unicode arbitrária.
UTF-8 inválido, XML/SGML truncado, DTD/entidades e limites estruturais continuam
recusando o arquivo; não se tenta inventar linhas para uma estrutura ilegível.

## Segurança e integridade: evidências sem atribuir bugs não reproduzidos

| Recorte | Cenário efetivamente examinado | Decisão / evidência |
| --- | --- | --- |
| RLS / A, B, anônimo | Lotes, linhas, claims, regras e histórico alheios; hint futuro em conta alheia; chamada de helper privado | Recusa/isolamento preservados; novo teste de hint/helper e regressão A/B/anon |
| Definers / grants | Assinaturas estreitas, autorização inicial, search_path vazio, helper novo invoker sem EXECUTE API | Nenhum novo endpoint/definer público; catálogo e advisors reexecutados |
| Imutabilidade | DML direto, histórico de correção e claims; inserção privilegiada sintética sem claim correspondente | Recusas e guardas diferidas da regressão original preservadas |
| COMMIT / atomicidade | Última linha inválida e trigger sintético diferido de falha no COMMIT | Rollback de lote/claims/diário/recibos, sem reduzir asserções |
| Concorrência em ordens opostas | Correção manual antes/depois da confirmação; categoria antes/depois da confirmação | Quatro novos casos esperam locks reais por pg_stat_activity; mudança anterior exige revisão, posterior mantém trilha; nenhum deadlock reproduzido |
| Arquivamento / saldo concorrente | Confirmação bloqueada pela conta arquivada, movimentos manuais concorrentes, snapshot de candidatos alterado | Regressão existente; não inventar limite de saldo não negativo ou conflito por todo movimento independente |
| Identidade forte/fraca | FITID divergente, CSV sem fonte → OFX, nomes/bytes diferentes, vários Pix iguais, inactive/original efetivo, substituições e desfazer | Somente a cadeia histórica efetiva tinha bypass confirmado; corrigido com aceitação dos casos legítimos |
| Reconciliação | Abertura efetiva/corrigida, manual/substituto, duas partidas de transferência, pagamento S2, datas ±0..4, conta/sinal/espaço | Testes SQL/API originais e novos; nada é convertido automaticamente em receita/despesa |
| Replay / resposta perdida | Mesmo UUID/payload, payload divergente, conta arquivada, fuso alterado após conclusão; HTTP perdido no fluxo futuro | IDs/recibo estáveis; novo pedido divergente falha; UI não presume sucesso por lookup |
| Desfazer / dependências | Dependentes observando claim, correção/reclassificação posterior de criados; undo de vínculo somente metadata | Criados dependentes bloqueiam todo undo; vínculos manuais não geram compensação |
| Privacidade / worker | Leitura/hash local; `statement.source:null` antes de responder; cancelamento e geração de worker; sem raw em exclude/hint | Revisão só em memória; nenhuma persistência/telemetria nova; E2E anteriores continuam cobrindo storage e separação demo/Auth |
| Bundle / artefatos | Config pública local, chave administrativa ausente, Auth sem traces/vídeos/storageState; capturas históricas protegidas | Verificação existente executada; somente textos/código/testes entram nos commits |

Não é uma prova de todas as interleavings possíveis. Permanecem limites de
homologação: combinações concorrentes não representadas pelos cenários, bancos/
arquivos reais não homologados e avaliação humana de acessibilidade/usabilidade.
Sem ID forte compartilhado, deduplicação perfeita de movimentos manuais/CSV
indistinguíveis é impossível no contrato atual; não é bug novo corrigido.
Conflitos de ID forte com conteúdo divergente e originais neutralizados não
elegíveis para link são recusas intencionais; não foram contornados para obter verde.

## Arquivos e consequências operacionais

Alterações de produto: `Imports.tsx`, `imports/contracts.ts`, a migration S3
`20261024061811_s3_imports.sql` e a aditiva de prova de fuso
`20261026010000_s3_date_validation_cache.sql`. Novos/estendidos testes: domínio/imports,
componentes Imports/contratos, SQL/API/imports, cache de data, HTTP máximo e E2E Auth/imports. Documentação:
este documento, relatório, critérios, contratos RPC, guia S3 e estado atual.

A migration S3 ainda exclusiva do PR aberto foi ajustada para reprodução em banco
vazio. Quem já aplicou sua versão anterior deve refazer **somente o reset local
descartável protegido**. S0–S2, segunda migration S3, constraints do diário,
RLS/grants públicos, compensações, assinaturas e D1–D7 não são reescritos.
O helper S1 é otimizado em runtime pela nova migration, sob o contrato verificado
acima; seu arquivo histórico S1 não é editado. Novos helpers/tabela privada têm
revogação explícita da API, sem ampliar permissões públicas.

A repetição integral após o cache revelou um achado dos advisors:
`rls_enabled_no_policy` nessa tabela privada. A política restritiva explícita
de negação para anon/authenticated complementa os privilégios revogados. O
filtro dos advisors foi preservado; a validação foi repetida após esse ajuste.

Referências técnicas consultadas: [PostgreSQL 17: EXCEPTION/DETAIL/HINT](https://www.postgresql.org/docs/17/plpgsql-errors-and-messages.html)
e [CTEs recursivas e deduplicação por UNION](https://www.postgresql.org/docs/17/queries-with.html).
Changelog Supabase consultado; nenhuma atualização de SDK/CLI ou recurso hospedado
foi necessária. Versões fixadas, lockfile e workflow permanecem preservados.

## Rodada sobre `4d60211`: claim ativo e cadeia financeira

Esta rodada não substitui os seis achados históricos acima. **Três P2
confirmados**: reconciliação de claim ativo corrigido e desfazer de 500 criações
que excedia o deadline HTTP, além de snapshot cuja ordem dependia do plano SQL.
No primeiro, a RPC
exigia `duplicate` contra o original, que deixou de ser efetivo. A lacuna da
matriz anterior era testar o descendente após desfazer a observação, sem combinar
claim ainda ativo e original corrigido. O novo arquivo `imports-chain.test.mjs`
usa transações independentes com COMMIT real em cada fase, sem compartilhar o
helper anterior que verifica constraints e termina em rollback.

| Hipótese | Evidência / resultado anterior | Gravidade | Solução / decisão | Resultado posterior | Risco residual |
| --- | --- | --- | --- | --- | --- |
| Claim ativo impede reconciliar substituto | Importar FITID → corrigir → link: `55000/IMPORT_IDENTITY_CONFLICT`; criar com distinct também recusado | P2 confirmado | Transição imutável entre linhas/claims, novo link explícito e única projeção ativa | Teste positivo com COMMIT; despesa, receita, abertura, transferência e pagamento S2 | Exige reset da S3 local anterior |
| Liberar apenas a decisão resolve | Prova local transacional: permitir link causa `23505` em `import_claims_identity_idx` | Não é solução válida | Preservar os dois índices únicos existentes | Claim anterior fica histórico; novo claim único no alvo | Sem relaxar constraints |
| Suprimir claim do link resolve | Prova local: RPC retorna, mas COMMIT falha `23514/IMPORT_INTEGRITY_ERROR` | Não é solução válida | Cada link continua com claim próprio | Guardas novas conferem transição e projeção completa | Sem tornar duplicate equivalente a link |
| Claim inativo libera dinheiro | CSV → OFX → undo, com/sem correção: tentativa de criar recusada | Nenhum novo bypass reproduzido | Manter proteção histórica, aceitar somente link compatível | COMMIT positivo e negativo nos estados ativo/inativo | Identidade fraca continua sugestão |
| Cadeia com 2–3 substituições perde identidade | Reconciliações sucessivas, duplicatas, fonte divergente e alvo arbitrário | Nenhum defeito adicional confirmado | IDs/canon bancário preservados; origem → descendente comprovado | Link exato aceito; arbitrary/duplicate de alvo novo recusados | Matriz finita, não produto cartesiano irrestrito |
| Conta/data/valor/sinal divergentes podem vincular | Alterar cada dimensão pela S1-D, depois tentar link | Recusa intencional | Não mudar D2; nova correção compatível pode ser vinculada | Quatro negativos e quatro recuperações legítimas no COMMIT | Descrição manual pode mudar; conteúdo bancário divergente segue recusado |
| Undo apaga correção ou libera identidade | Desfazer vínculos em ordem inversa, originais criados corrigidos e observações repetidas | Nenhum efeito financeiro indevido reproduzido | Dependências incluem transições; UPDATE somente em claims ativos | Só metadados desativados; original corrigido continua bloqueando undo financeiro | Não reativar claims antigos; histórico protege fato efetivo |
| Projeção incompleta passa no COMMIT | Inserções privilegiadas sintéticas com claim ausente ou fonte errada | Guarda necessária à nova estrutura | Trigger diferido em claims/transições | COMMIT recusa e reverte lote, transição e desativação antiga | Não é alegação de acesso DML da API |
| Fonte/conta diferentes colidem indevidamente | Mesmo FITID em duas fontes; duas partidas de transferência em contas diferentes | Comportamento intencional | Preservar namespaces e unicidade por partida/fonte | Casos legítimos aceitos; outro FITID na mesma partida/fonte recusado | Sem deduplicação universal entre fontes independentes |
| Corrida deixa link obsoleto ou deadlock | Correção, classificação, undo, arquivo e outro link, nas duas ordens | Nenhum defeito adicional reproduzido | Mesmos locks/ordem; snapshot revalidado | Dez cenários com espera real em pg_stat_activity e COMMIT | Não prova todas as intercalações possíveis |
| Cadeia/recibo confundem a UI | Prévia antiga só trazia identidade do original; estado corrigido sem ação válida | Parte do mesmo P2 | `corrected`, `effective_entry_ids`, origem no recibo e história; escolha explícita | Componentes e seis E2E próprios nos dois motores | Leitor de tela/usabilidade humanos pendentes |
| Recursão/cache regressam limite HTTP | 500 criações, 500 primeiras observações fortes e 500 sobrepostas | Nenhuma regressão reproduzida | Cache de datas e deadlines intactos | Três COMMITs HTTP, replay e saldo exato; tempos finais no relatório | CI remoto precisa medir o novo SHA |
| Desfazer financeiro de 500 excede deadline | Após desfazer as duas observações, undo das 500 criações falhou duas vezes, HTTP 500/57014; segunda medida 8009 ms, saldo/diário integralmente preservados | P2 adicional confirmado | Preparar a prova transacional já existente também no undo financeiro, depois dos locks/dependências; helper e migration de cache intactos | Regressão HTTP exige 500 inversões, COMMIT, saldo zero, replay e recibo original recuperável | Sem elevar os limites temporais |
| Plano SQL muda snapshot sem mudar dados | Duas conexões, mesmos objetos financeiros; identidades sem ORDER BY nas permutações [3,1,4,0,2] e [0,1,2,3,4]; confirmação devolve falso IMPORT_REVIEW_CONFLICT. Definição exata de 4d60211 em funções temporárias também reproduziu | P2 adicional confirmado | ORDER BY external_id,row_id na agregação, preservando comparação integral do snapshot | Teste próprio falhou antes; depois, snapshots iguais e confirmação com COMMIT aceita, sem dinheiro novo | Não alterar outros comportamentos por mera suspeita |

### Modelo mínimo e integridade

`import_claim_reconciliations` é um evento imutável de metadados: espaço, linha
nova, linha/claim anterior, autor e instante. FKs compostas provam mesmo espaço;
RLS e SELECT de proprietário; nenhum DML da API. A nova linha preserva a decisão
`link` e o alvo explicitamente escolhido. O claim anterior só muda `active` de
true para false sob evidência válida; IDs, fonte, FITID, partida e autoria
histórica permanecem. Nunca reatribuir ou reativar um claim antigo.

O novo claim possui a mesma identidade e aponta à partida do descendente. Os
índices `import_claims_identity_idx` e `import_claims_line_idx` ficam literalmente
iguais. A unicidade extra `(space_id,row_id)` só suporta a FK composta. A guarda
de UPDATE continua unidirecional e exige undo ou transição válida. Guardas
diferidas validam claim/linha/lote, fonte, identidade, estado e a cadeia auditável;
não basta a RPC retornar. O conteúdo bancário canônico é comparado antes da
transição, mesmo se a descrição manual do substituto for diferente.

`import_entry_lineage` enumera a cadeia comprovada S1-D/S2; UNION remove
repetições e termina defensivamente em ciclos. `import_identity_entries` filtra
somente os efetivos. RPCs S1-D/S2, unicidade por original/substituto e imutabilidade
impedem ramificações/ciclos via API. O servidor verifica efetividade, mesma conta,
data e valor sob locks; guards históricas usam pertencimento à cadeia, sem
invalidar retroativamente vínculos após correções legítimas posteriores.

A revisão posterior à primeira integral detectou uma lacuna intermediária da
nova modelagem: a dependência de uma observação feita antes da correção não pode
desaparecer quando o predecessor fica inativo por transição. Teste próprio falhou
com ausência da recusa após desfazer o vínculo ao substituto. A consulta de
dependências agora inclui o claim histórico, independentemente de `active`;
desfazer a observação antiga libera o predecessor. Sem efeito financeiro ou
liberação de FITID. Essa regressão da implementação foi corrigida antes da entrega,
sem ser contada como outro defeito da base `4d60211`.

Nenhum lock novo foi introduzido: transições passam pelo lock S3 do espaço,
depois pelos mesmos locks ordenados de S2/categorias/regras/contas/originais/linhas.
FKs apenas referenciam linhas imutáveis; correções S1/S2 não atualizam claims.
Os cenários em ordens opostas verificam os pontos compartilhados com conexões
reais. A limpeza concorrente do cache de datas continua com SKIP LOCKED.

O teste HTTP foi estendido até desfazer financeiramente as 500 criações. Isso
comprovou uma omissão pré-existente: o undo chamava S1 500 vezes sem preparar a
prova privada do nome de fuso. O cache da confirmação pertence a outra transação
e não o autoriza. A nova chamada prepara a prova **somente no undo financeiro
efetivo**, depois de validar dependências, sem alterar helper/cache/deadlines.
Cada correção S1 continua verificando dono e dia financeiro. Prévia de undo e
undo só de metadados não preparam prova; um teste confere que a prévia não grava.

O snapshot de identidades agora tem ordem explícita. A prova não confundiu
mudança financeira com plano: os conjuntos completos eram iguais e somente a
ordem diferia. A comparação de snapshots continua estrita, sem remover campos,
aceitar revisão obsoleta ou escolher outro alvo. O teste permanente confirma
entre dois planos e executa COMMIT real.

Depois de desfazer o link, nenhum dinheiro é neutralizado. O claim novo é
desativado; o predecessor não é reativado. O histórico impede repostagem enquanto
qualquer descendente for efetivo. Dependentes devem ser desfeitos antes do lote
anterior. Recibos antigos preservam alvo/origem, mesmo após nova correção; replay
com payload igual devolve o recibo, divergência continua conflito.

### Segurança, escopo e limitações

Nova tabela/histórico só do proprietário, helpers sem EXECUTE da API, mesmo
search_path vazio. Identificadores financeiros de resposta pertencem ao espaço
autorizado; mensagens não ecoam FITID/fonte/arquivo. Nenhum storage, log,
telemetria ou artefato Auth novo. UI usa somente memória, valida recibo e mantém
o UUID/payload em resposta perdida; E2E confirma COMMIT seguido de abort HTTP e
replay sem segundo evento. Futuras, exclusão D6, colisões e snapshots antigos
continuam cobertos pelas regressões anteriores.

Somente a primeira migration S3 ainda não incorporada foi ajustada. Migrations
S0–S2, a migration S3 de regras, a de cache de datas e D1–D7 ficam intactos.
Reset local descartável obrigatório para quem aplicou a versão anterior; nunca
reset remoto. Assinaturas RPC e modelo contábil permanecem iguais. Não se
introduziu nova funcionalidade financeira nem foi necessária nova decisão D1–D7.
Avaliação humana e novo CI remoto continuam pendentes; nenhuma hipótese sem
reprodução foi declarada outro bug corrigido. Resultados finais no relatório.

Uma ocorrência de timeout em navegação/resize do primeiro uso WebKit foi
registrada na segunda integral (103 aprovados/1 falha). Causa inconclusiva;
mesmo teste passou três vezes isoladamente sem alterações e foi incluído na
repetição integral. Não se alterou timeout, seletor, layout ou assertiva para
obter verde. O relatório conserva essa falha e a execução final separadamente.

Referência: [PostgreSQL 17 — triggers e validação diferida](https://www.postgresql.org/docs/17/sql-createtrigger.html).

## Complemento de decodificação OFX

26/10/2026. Base desta rodada: `2b53b6a15d2a61f22b1f26a8d80516cd6abcb5c8`, árvore limpa,
branch `feat/s3-importacao-extratos`. Comentário completo
[P2 da revisão](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4379554055)
lido antes das alterações. Inspeção de parser, fixtures, worker, UI, normalização
SQL, claims, reconciliações e testes existentes; nenhuma alteração especulativa
no modelo financeiro. **Seis defeitos confirmados: o P2 e cinco adicionais**,
contando moeda/tipo/status/fonte como efeitos da mesma dupla decodificação.

| Item | Reprodução anterior | Severidade | Correção | Regressão | Risco residual |
| --- | --- | --- | --- | --- | --- |
| Entidades OFX em duas passagens | `1`, `&#49;`, `&amp;#49;` e `&amp;#x31;` colapsam em `1`; duas linhas legítimas viram repetição | P2 | Uma substituição no texto original do tokenizer; `field` não decodifica novamente | Quatro perfis no domínio; integração 203/230 com COMMIT; worker real nos dois motores | Claims antigos não são reinterpretados automaticamente |
| Moeda/tipo/status codificados e fonte | Parser completo aceita `&amp;#66;RL`, `&amp;#67;HECKING`, `&amp;#48;`; BANKID/ACCTID literais distintos produzem mesma fonte | Mesmo P2, não contado novamente | Mesma correção central; comparação das allowlists sobre conteúdo lógico | Casos positivos numéricos, negativos escapados; worker não chama prévia/confirmação nos recusados; digests equivalentes/distintos | Apenas o subset documentado é homologado |
| Espaços codificados em FITID/fonte | ` 001 ` produz `001`, mas `&#32;001&#32;` conserva espaços e gera outra identidade/fonte | P2 adicional | Aplicar o trim periférico preexistente depois da interpretação, sem nova normalização de caixa, zeros ou NFC | Quatro perfis, FITID/BANKID/BRANCHID/ACCTID; entidades aninhadas literais continuam distintas | Bancos com identidades antigas defeituosas exigem revisão explícita |
| Estrutura dentro de campo textual | `<FITID>1<X>2</X></FITID>` vira `1`; CURDEF `BRL<X>USD</X>` é aceito | P2 adicional | Recusar filhos em campo textual consumido; não reparar estrutura | Probes no parser anterior; negativos em FITID/fonte/moeda/status/MEMO; recusa no worker | Não se implementou validador de todos os message sets OFX |
| Unicode/referências inválidas | XML aceita `&#1;`, `&#xFFFE;`, controle literal e surrogate isolado; SGML aceita referência numérica malformada como texto | P2 adicional | Validar escalares, gramática numérica e intervalo XML; SGML mantém ampersand literal e entidades nomeadas desconhecidas como texto | Fronteiras Unicode válidas, emoji, zero, surrogates, >U+10FFFF, desconhecidas/incompletas XML, campo não consumido | Erro estrutural recusa o arquivo inteiro; não inventa linhas financeiras a partir dele |
| Fins de linha XML | FITID, MEMO, BANKID e ACCTID com CRLF/CR literal diferem dos equivalentes LF | P2 adicional | Normalizar finais XML antes das referências; preservar CR gerado por `&#13;` e o comportamento SGML | XML 203/230 positivo/negativo; SGML conserva CRLF | Não normalizar indiscriminadamente espaços internos ou Unicode |
| Valor OFX lido com regra CSV | `TRNAMT=-1,234` é aceito como −123400 centavos; aceita também agrupamento e símbolo monetário | P2 adicional | Guarda lexical do subset OFX com ponto e até duas casas; linha problemática pode ser excluída | Quatro perfis, negativos e valores legítimos exatos; worker exclui valor ambíguo e ID longo antes de confirmar restante | Vírgula decimal OFX não foi adicionada como funcionalidade |
| Limites após decodificação | Limites de 300 pontos de código já funcionavam; referência para emoji não equivale a duas posições PostgreSQL | Sem novo defeito de comprimento | Preservar validações; contador estrutural mantém limite bruto antes da interpretação | 299/300/301, 4095/4096/4097, NAME+MEMO, misto válido/inválido, 499/500/501 | Exclusão continua explícita e motivada, sem dado bruto persistido |

### Evidência anterior e posterior

As novas regressões foram executadas contra o código do SHA base em cópia isolada
sob `.supabase`, trocando somente os caminhos de imports/fixture para conseguir
carregá-lo. Nenhuma substituição temporária da árvore Git ou migration foi usada.
No parser anterior, os 28 testes novos produzem **23 falhas e 5 aprovações**;
o grupo inicial de três testes de integração produz **2 falhas e 1 aprovação**. As falhas de
integração ocorrem antes de postar dinheiro: a linha legítima é marcada como
repetição pelo parser. Probes independentes confirmam todos os campos de controle,
os caracteres inválidos e as tags internas, inclusive onde uma assertiva anterior
de um grupo já interrompia aquele teste. Depois: 28/28 no domínio e 3/3 no grupo
inicial de integração. A ampliação final passou 4/4: também usa representações
escapadas equivalentes após correções S1-D e substituição de pagamento S2, com
claim ativo, evento em `import_claim_reconciliations`, desfazer só o vínculo,
histórico inativo ainda protetor, recusa de `distinct` e recibo antigo preservado.
Resultados da integral e falhas intermediárias permanecem no relatório, separados
destas reproduções.

### Fronteiras revisadas e hipóteses descartadas

- A expansão de menos de 300 caracteres originais para mais de 300 pontos de código
  é impossível com estas referências: cada substituição emite no máximo um escalar
  e consome mais caracteres. NAME+MEMO pode exceder 300 pela concatenação/separador,
  e já era tratado como problema da linha. Não foi atribuído outro bug a esse caso.
- Limites anteriores de ID longo, FITID ausente, descrição Unicode, CSV com NUL,
  aspas/multiline, datas civis e centavos continuam valendo. Não há truncamento de ID,
  conversão forte→fraca ou descarte silencioso. CSV não passa a interpretar entidades.
- SGML não foi convertido em XML: `A & B &unknown;`, omissão de tags escalares e CRLF
  seguem o comportamento homologado. XML continua recusando DTD, entidades externas,
  CDATA, XInclude e sintaxe não suportada. Não há acesso à rede pelo parser.
- Case, zeros e Unicode composto/decomposto permanecem identidades distintas.
  Apenas regras de classificação, não identidades, usam NFC/caixa normalizada.
- O worker calcula SHA-256 de `[conta, fonte interpretada]`, elimina a fonte bruta
  da resposta e não decodifica de novo. UI/RPC transportam FITID como string; JSON
  não resolve entidades XML. Claims mantêm a identidade exata recebida, autorização,
  unicidade e comparação do conteúdo canônico. As guardas não foram afrouxadas.
- Replay, claims ativos/inativos, CSV→OFX, fontes/contas diferentes, correções S1-D,
  substituições de pagamento S2 e `import_claim_reconciliations` são exercitados pela
  regressão financeira existente junto dos casos novos. Nenhum novo defeito dessa
  cadeia foi demonstrado nesta rodada; não confundir isso com prova formal de ausência.
- Banco não atesta que o cliente realmente leu um arquivo OFX: valida payload
  autorizado e canônico, com tipos/limites/locks/snapshot. Reanalisar entidades na RPC
  criaria a mesma colisão novamente. Não se alterou esse limite de confiança.

### Decisões e impacto

Uma função central interpreta cada token textual uma vez. O contador do campo
continua medindo o texto original, sem relaxar 4096/depth/bytes/tokens/linhas.
O ROOT exige whitespace bruto, evitando aceitar referência como texto fora da raiz.
`field` só valida cardinalidade/estrutura e remove espaços periféricos já previstos.
Identidade forte ocupada continua impedindo segunda postagem, mesmo com `distinct`.
Dados excluídos continuam limitados a ordinal, decisão e motivo, com COMMIT real.

**Nenhuma migration S0–S3, índice, trigger, RPC, contrato D1–D7, lockfile ou timeout
foi alterado.** O reset protegido serve para a regressão limpa; não há migração de
schema nova. Claims sintéticos já interpretados incorretamente em um banco anterior
não devem ser remapeados automaticamente. Não há infraestrutura hospedada nem dados
financeiros reais. A documentação dos formatos está no complemento do
[contrato RPC](S3_CONTRATOS_RPC.md).

Referências técnicas primárias: [XML 1.0 — caracteres, referências e fins de linha](https://www.w3.org/TR/xml/),
[OFX Banking 2.3](https://financialdataexchange.org/wp-content/uploads/2025/12/OFX-Banking-Specification-v2.3.pdf),
seções de elementos textuais, espaços, caracteres especiais e valores.

## Complemento de invariância estrutural OFX

26/10/2026, base `6d9a14692103df712f8ae939fc5516abb1fd9328`, mesma branch S3,
árvore inicialmente limpa e sincronizada. Thread completa
[P2 whitespace](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4382610399)
lida antes da alteração. Auditoria focada no tokenizer/Tag, sem reescrever o parser.

**Cinco defeitos do parser reproduzidos e corrigidos**, sendo o P2 e quatro
achados relacionados. Um sexto defeito, de leitura após o desfazer de 500 fatos,
foi encontrado na integração financeira e é detalhado ao final deste complemento.

| Item | Entrada/evidência anterior | Gravidade | Menor correção | Regressão/resultados | Risco residual |
| --- | --- | --- | --- | --- | --- |
| Limite de campo aplicado a agregadores/ROOT | 500 STMTTRN únicos compactos passam; inserir LF + dez espaços antes de cada um acumula 5500 posições em BANKTRANLIST e falha; whitespace final da raiz também falha | P2 | Agregadores/ROOT validam whitespace estrutural literal e não o acumulam em value/rawLength | Quatro perfis; comparação integral de linhas/origem em 30 combinações por perfil e variantes adicionais; fronteira real de 2 MiB | Arquivos ainda precisam respeitar todos os limites globais |
| Texto inesperado em agregadores | `BANKTRANLIST>CONTEUDO-INESPERADO` e texto equivalente nos demais agregadores são ignorados; referências/espaços Unicode não estruturais também somem | P3 | Recusar qualquer conteúdo fora de espaço, tab, LF e CR literais, antes de ignorar formatação | Positivos vazio/whitespace e negativos em oito agregadores; worker recusa antes de RPC financeira | Subset fechado, não validador genérico de todos os message sets |
| Filhos em escalar XML desconhecido | `<EXTRA>texto<X>oculto</X>resto</EXTRA>` é ignorado porque field só validava nós consumidos | P3 | Abertura de filho exige pai agregado/ROOT; escalar XML nunca ganha filhos | XML 203/230, com e sem texto misto; worker não produz lote | Não se homologaram novos agregadores ou extensões |
| Sufixo de formatação em SGML omitido | MEMO curto sem fechamento próprio, seguido por newline + 5000 espaços antes do agregado seguinte, falha como campo longo | P2 | Separar somente sufixo literal de newline/indentação quando o fechamento escalar é implícito | 102/160; positivos e negativos de espaço interno, escalar explicitamente fechado, entidade de newline e fragmentos após PI | Espaços reais/leading/internal continuam no limite; entidades não delimitam campos |
| Conteúdo antes da raiz ignorado | `TEXTO-INESPERADO`, outra tag ou referência antes do cabeçalho/OFX são descartados pelo slice do prefixo | P3 | Prefixo admite apenas linhas das chaves SGML conhecidas ou PIs XML já suportadas e whitespace apropriado | Quatro perfis; sufixos/fechamentos/truncamento também recusados | Não se afirma validação de todos os atributos de cabeçalho XML |

O grupo inicial de 24 testes novos executado sobre o parser anterior teve
**20 falhas e 4 aprovações**. Os quatro aprovados são as guardas escalares que já
funcionavam. A mesma matriz corrigida integra a suíte de domínio. O probe anterior
e posterior registra cada representação obrigatória, sem imprimir identificação
bancária ou arquivos brutos. Resultado efetivo:

| Representação de 500 linhas | 102 antes | 160 antes | 203 antes | 230 antes | Depois, quatro perfis |
| --- | --- | --- | --- | --- | --- |
| Compacta | 500 | 500 | 500 | 500 | 500, equivalência integral |
| LF + dez espaços só antes de STMTTRN | Campo longo | Campo longo | Campo longo | Campo longo | 500, equivalência integral |
| Quatro espaços em vários níveis | Campo longo | Campo longo | Campo longo | Campo longo | 500, equivalência integral |
| CRLF com dez espaços | Campo longo | Campo longo | Campo longo | Campo longo | 500, equivalência integral |
| Tabs em vários níveis | 500 | 500 | 500 | 500 | 500, equivalência integral |

Não se afirma que qualquer indentação falhava: a variante de tabs já passava.
Os arquivos desta fixture vão de 93.720 bytes (compacto SGML) a cerca de 190 KB
nas cinco representações obrigatórias; todos estão abaixo de 2 MiB. A matriz
mais ampla inclui 2/4/10/20 espaços, tab, LF/CRLF/CR no corpo, níveis variáveis,
linhas em branco, entorno da raiz e whitespace estrutural acima de 4096.

### Precisão da distinção entre estrutura e valor

`aggregates` permanece o conjunto explícito já homologado. A árvore de filhos
não muda. Agregadores e ROOT verificam o texto bruto com a regra de whitespace
estrutural; não executam decodificação para transformar referências em indentação.
Texto inesperado recusa o arquivo inteiro, sem ocultá-lo nem perder uma linha.

Escalares mantêm contagem bruta em unidades UTF-16, decodificação por token em
passagem única e limite 4096. XML e SGML com fechamento escalar explícito contam
inclusive seu whitespace interno/final. No SGML omitido, `layoutLength` acompanha
somente um sufixo literal iniciado por CR/LF e seguido exclusivamente de espaços,
tabs/CR/LF. Esse sufixo é formatação apenas quando a próxima tag fecha o escalar
implicitamente. Se vier conteúdo significativo posterior, o sufixo volta a contar
como parte interna; se vier seu fechamento explícito, o comprimento bruto completo
é validado. O trim periférico preexistente já removia esse sufixo do valor bancário.

Espaços sem newline não recebem exceção; `&#10;` não vira separador estrutural.
Whitespace legítimo no meio do valor, caracteres suplementares, escapes e FITID
opaco continuam preservados. Nenhum agregado pode ser fechado implicitamente.
O armazenamento temporário continua limitado pelo arquivo de 2 MiB; não existe
buffer sem limite nem aumento de tokens/profundidade para contornar a falha.

### Hipóteses descartadas e fronteiras mantidas

- Truncamento financeiro por indentação não foi encontrado: o defeito original
  recusava o arquivo inteiro. Não foi declarado dinheiro perdido ou duplicado por ele.
- Os limites de escalar 4095/4096/4097, 200000 tokens, profundidade 32 e 499/500/501
  movimentos continuam protegidos. Muitas folhas curtas não formam um campo único.
  Campo escalar longo com espaços reais/Unicode/entidades ou fragmentado por PI
  continua recusado. Não se elevou nenhum limite.
- ROOT aceita arquivo exatamente no limite real de bytes com whitespace final;
  acima de 2 MiB a recusa ocorre antes de interpretar. A complexidade é testada
  com muitos filhos pequenos, permanecendo abaixo desse limite de bytes.
- Agregado financeiro obrigatório vazio/sem movimentos é recusado. Agregado opcional
  de saldo vazio ou com whitespace não produz abertura nem outro fato financeiro.
- Ausência de data/valor continua sendo problema revisável da linha; FITID/descrição
  opcionais não viram campos obrigatórios inventados. Ausência de moeda/tipo de conta,
  passivo/moeda estrangeira, transação fora da lista e estrutura truncada continuam
  recusados. Não se aceitou estrutura malformada como omissão escalar SGML.
- Múltiplos extratos mantêm seleção explícita; comparação integral do selecionado,
  incluindo origem, impede confusão entre contas por formatação.
- As políticas prévias de entidades/Unicode/finais XML não foram substituídas.
  Mudanças significativas de FITID ou texto continuam distinguíveis. CSV não mudou.
- CR isolado foi variado no corpo dos quatro perfis; não se homologou outro formato
  de cabeçalho SGML por consequência dessa matriz.
- Tags autofechadas, atributos de elementos, CDATA e outros message sets continuam
  fora do subset anterior; não foram introduzidos como nova funcionalidade de parsing.

Fixture e gerador permanentes em
[`ofx-formatting.ts`](../packages/domain/tests/fixtures/ofx-formatting.ts), sem
aleatoriedade. Regressões em [`ofx-structure.test.ts`](../packages/domain/tests/ofx-structure.test.ts).
O worker real é exercitado em `imports.spec.ts`: seleção de arquivo pela UI;
comparação das 500 linhas com a fixture; decisões explícitas do harness conforme
a fixture conhecida; prévia/confirmação autenticadas por HTTP; claims/saldos;
replay; prévia do compacto equivalente; desfazer e replay do desfazer. Não se
marca revisão humana de 500 linhas como executada. O observador de mensagens
existe somente no teste e não muda o worker de produção nem usa browser storage.

### Achado financeiro adicional e hipóteses de plano

| Item | Evidência anterior | Gravidade | Correção/decisão | Regressão | Risco residual |
| --- | --- | --- | --- | --- | --- |
| Leitura do Panorama depois de desfazer 500 fatos | HTTP 500/57014 aos 8 s; EXPLAIN dentro de função mostra estimativa de uma linha e junções externas de correções/originais reassociadas, repetindo varreduras por espaço | P2 | Migration aditiva correlaciona a busca do original por partida de estorno com LATERAL/OFFSET 0; filtros, cardinalidade, invoker/RLS/ACL preservados | HTTP de 500 com COMMIT falha na definição anterior; passa após reset com a correção; E2E de lote misto verifica receitas/despesas zeradas | Sensibilidade a estatísticas exige observar escala entre vários espaços/lotes |
| JIT ou materialização simples como causa/solução suficiente | Protótipos isolados não resolveram a leitura via HTTP | Não confirmado | Descartados; nenhuma configuração JIT incorporada | Diagnósticos por HTTP e conexão real | Não atribuir causalidade a uma repetição rápida |
| Espera de lock nessa leitura | pg_stat_activity durante a falha mostra execução ativa sem wait_event de lock | Não defeito reproduzido | Nenhum lock removido | Observação durante o cancelamento | Não prova ausência de qualquer outro conflito concorrente |
| Timeout separado no desfazer em banco acumulado | Uma execução diagnóstica do HTTP 500 cancelou na guarda de dependências do undo, antes da leitura; rollback financeiro confirmado pela própria regressão | Pendência de desempenho | Não declarar corrigido pela mudança do Panorama | Execuções finais e acompanhamento de escala, sem elevar timeout | Causa ainda não isolada; afeta parecer de prontidão |

Seis defeitos corrigidos: cinco no parser e um na consulta de leitura. A migration
nova é `20261026224642_s3_period_summary_correction_lookup.sql`; migrations
existentes S0–S3, índices, triggers, RLS e D1–D7 permanecem idênticos. Nenhum
remapeamento automático de lotes históricos. Reset apenas na stack descartável
protegida. Resultados completos e falhas intermediárias no
[relatório S3](RELATORIO_S3.md).

Validação final da rodada estrutural: instalação, lint/tipagens/builds aprovados;
domínio **106/106**, componentes **61/61**, SQL S0 aprovado, SQL/API **155/155**,
demo 17 + uma captura duplicada histórica ignorada, Auth **120/120** (60 por
motor). Lint/advisors sem novo bloqueante; npm completa/produção zeradas; bundle
sem chave administrativa. Capturas históricas preservadas e stack encerrada.
Esses resultados não resolvem a ocorrência isolada no undo acumulado: o P2 está
apto a nova revisão, mas a prontidão para encerrar o PR depende dessa investigação.

## Investigação final do desfazer e revisão SQL do Panorama — 27/10/2026

Base `62009c9`, branch `feat/s3-importacao-extratos`, árvore inicialmente limpa,
preservados `ccce619`, `1146ee4`, `3223a07` e `62009c9`. Parser e todas as migrations,
inclusive a do Panorama, preservados. Um protótipo de consulta foi descartado após
os controles descritos ao final. Os registros anteriores são históricos.

### Ocorrência original e limite da reconstrução

A falha anterior foi HTTP 500 / SQLSTATE **57014**, cerca de **8005 ms**, em
`undo_personal_import`, linha 19 do corpo PL/pgSQL: IF de observações posteriores
de claims, antes da compensação. O teste criava 500 receitas CSV sem fonte forte,
de 900000000000000 centavos cada, adicionava duas observações OFX 102 de 500 linhas,
desfazia as observações e então tentava desfazer o criador. O saldo integral e os
500 eventos permaneceram após a falha; nenhuma compensação parcial foi aceita.
O banco acumulava diagnósticos anteriores. Seu volume, estatísticas e estado de
cache exatos naquele instante **não foram registrados**. Portanto não se afirma
reconstituição byte a byte ou identificação da causa com a matriz abaixo.

### Experimentos e classificação

| Hipótese/cenário | Evidência efetiva | Classificação/decisão | Cobertura e risco residual |
| --- | --- | --- | --- |
| Timeout no banco limpo | Primeiro ciclo HTTP 500: confirmação, observações, desfazer, replay e Panorama aprovados; desfazer 1137 ms | Não reproduzido; não alterar SQL | Mesma regressão de limite, COMMIT real, timeout original |
| Crescimento entre espaços | Seis ciclos sem reset: antes do último, 7500 linhas, 5000 claims, 2500 correções e 15 undos; seis desfazeres de 500 em 1107–1137 ms | Não reproduzido | Amostragem de chamadas com mais de 1 s não encontrou espera longa; não prova ausência de locks breves |
| Histórico ativo/inativo no mesmo espaço | Matriz determinística com 0/100/500/1000 movimentos anteriores; cada estágio cria/observa/desfaz 500 novos; inclui correções duplas e reconciliações ativas/desfeitas | Não reproduzido; 1251/1042/987/1001 ms | Quatro lotes de 500 com COMMIT; dependências bloqueiam e manuais permanecem |
| Estatísticas desatualizadas como causa suficiente | ANALYZE somente local seguido de três ciclos HTTP de 500; desfazer em 1244/1237/1253 ms | Inconclusivo; ANALYZE não foi adotado como correção | Não mudou planner, timeout, índice ou função; não reproduziu antes nem depois |
| RLS, JIT ou cache como causa | Sem reprodução causal nesta rodada; guardas de undo são definer e autorizam o espaço antes da consulta | Não atribuir causa, não otimizar por suposição | Perfil posterior não representa o plano perdido da ocorrência original |
| Rollback após cancelamento e resposta perdida | Teste separado segura o último advisory lock S1-D; observa espera, recebe 57014 no limite de 8 s e confere saldo/diário/claims/undos intactos; libera e repete o mesmo UUID, com replay sem duplicação | Garantia verificada; timeout deliberadamente injetado | Não é reprodução nem explicação do timeout histórico na guarda |
| Equivalência do Panorama | Quatro testes diferenciais/oráculo e revisão de cardinalidade abaixo | Nenhuma divergência encontrada; migration preservada | Cobertura finita, não prova desempenho ilimitado |

O perfil isolado foi feito num banco com **20740 import_rows, 10640 claims,
40 reconciliações, 5582 correções e 55 undos**, todos fictícios. Planos com
`EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)` e limite de 8 s; sem habilitar log de
payload ou dados bancários. O papel de conexão do perfil corresponde ao owner
da função definer; a verificação financeira decisiva foi por HTTP com JWT comum.

| Operação isolada para lote de 500 | Tempo ms | Custo estimado raiz | Buffers hit/read | Evidência |
| --- | --- | --- | --- | --- |
| Dependências de reconciliação | 0,364 | 24,97 | 519/0 | 500 owners reais estimados como 1; busca indexada por previous_row_id, nenhum dependente no espaço novo |
| Observações posteriores/undos | 0,125 | 36,07 | 15/0 | Sem observação posterior no lote perfil; anti-join e índices, sem varredura financeira omitida |
| Efetividade e correções por evento | 7,159 | 8,57 | 3351/0 | 500 eventos avaliados; nenhum original já corrigido |
| Outras linhas posteriores | 3,114 | 20,42 | 1986/0 | 500 linhas do lote; consultas de undos, sem dependência ativa |
| Reclassificação | 126,485 | 186,52 | 83980/0 | 1000 probes de line_category_events; maior componente isolado, mas não o IF da ocorrência original |
| Advisory locks de originais | 0,446 | 8,32 | 474/0 | 500 locks na ordem existente, liberados ao rollback do perfil |
| Advisory locks de partidas | 1,854 | 20,26 | 1983/0 | 1000 locks, sem mudança de ordem |

O HTTP de desfazer desse lote terminou em **1142 ms**, com 500 compensações
persistidas após COMMIT. Há subestimação real de cardinalidade e trabalho por
linha mensurável, mas **não há demonstração de que isso causou o 57014 original**.
A consulta de categorias merece observação em volumes maiores; não recebeu
índice/filtro especulativo. Triggers diferidos não foram removidos: respostas
HTTP, recibos e contagens posteriores verificam o COMMIT, e os testes completos
incluem falha de integridade e concorrência. Não se alegou tempo individual de
trigger a partir da latência agregada.

### Revisão independente da migration do Panorama

`20261026224642_s3_period_summary_correction_lookup.sql` permanece idêntica ao
commit `3223a07`. A comparação de corpos garante que somente as duas junções
externas de correções/originais foram substituídas pela consulta correlacionada.
Todos os filtros, somas numeric, sinais, cortes, JSON, assinatura e validações
permanecem literais iguais ao SQL S1 original. O índice/constraint único
`(space_id,reversal_entry_id)` limita a correção a zero/uma linha; o original
também é único por espaço/id. A ausência de correção produz uma linha estendida
com NULL nos dois planos; nenhum ramo multiplica ou elimina partidas. Mesmo
uma ausência de original visível resulta em kind NULL, conservando as somas.
`OFFSET 0` não limita quantidade e não decide efetividade financeira.

`period-summary-equivalence.test.mjs` compara o JSON inteiro da RPC atual com o
SELECT imutável da migration S1 e com um oráculo independente que soma as linhas
autorizadas em BigInt e usa as arestas de correção. **Somente a referência antiga**
usa PREPARE com plano genérico para separar equivalência semântica do plano custom
ruim já demonstrado na rodada anterior. A chamada atual e os HTTPs mantêm suas
configurações normais; não se apresenta esse controle da referência como melhoria
de desempenho da consulta antiga nem como resolução do timeout do undo.

Cobertura: espaço sem eventos/abertura zero; abertura não é receita; 1/100/500
movimentos importados/manuais; 200 neutralizações sem substituto; três correções
encadeadas com mudança de data/valor; cortes antes/durante/depois; transferência
e sua inversão; pagamento S2 substituído e neutralizado; abertura neutralizada.
RLS A/B/anônimo e ACL invoker foram conferidos. A leitura concorrente, sob snapshot
repetível, preserva o estado anterior mesmo após o COMMIT da escrita; a transação
seguinte vê a compensação integral. Não houve diferença financeira entre os
resultados comparados. ACL autenticada/anon, dois defaults date, JSONB, STABLE e
search_path vazio foram verificados no catálogo após instalação limpa.

### Limitações e decisão

O timeout histórico do undo continua **não reproduzido, causa inconclusiva**,
e não “corrigido por repetir”. Cobertura acima de milhares de
registros não prova latência constante em qualquer histórico. A matriz finita,
os casos de recusa e a recuperação após cancelamento são regressões permanentes
propostas, não uma funcionalidade nova. Resultados integrais e ocorrências de
preparação estão no novo complemento do [relatório](RELATORIO_S3.md).

### Cancelamentos adicionais e protótipo de candidatos descartado

As duas primeiras regressões SQL/API integrais, na definição anterior, tiveram
**160/161** aprovados. O histórico que passara isolado revelou 57014 por HTTP:
na primeira integral, dentro da confirmação do lote alvo de 500 após 100 fatos
anteriores; na segunda, já na prévia dos primeiros 100 fatos históricos após
desfazer o alvo inicial. Nesta segunda execução, o log identificou
`SQL function import_candidates statement 1`, chamada por
`preview_personal_import` linha 34. Não era o IF de undo do caso antigo.

Uma confirmação diagnóstica no estado preservado passou em 2484 ms, com novo
UUID e conteúdo fictício diferente; não foi replay exato nem justificou encerramento.
Os cancelamentos nas integrais e o plano foram tratados como evidência conjunta,
sem atribuir a causa a RLS/JIT/cache. A etapa problemática era a busca de
compatibilidade com eventos neutralizados acumulados. No estado de 1002 eventos,
sem qualquer correspondência para as 100 linhas bancárias, o plano anterior
aplicava `import_entry_effective` a 1002 eventos antes do filtro bancário: removia
1000, retinha dois e só então concluía que nenhum valor/data correspondia.

| Comparação no mesmo estado preservado, sem mutação | Antes | Depois |
| --- | --- | --- |
| Resultado de candidatos | `[]` | `[]` |
| Execução isolada ms | 14,062 | 0,508 |
| Custo estimado raiz | 853,07 | 578,47 |
| Buffers hit | 6936 | 64 |
| Entradas no filtro de efetividade | 1002 | 0 |

Esses milissegundos são do EXPLAIN isolado, **não** uma medição inventada do plano
interrompido aos 8 s. Comprovam o trabalho desnecessário que foi removido; o teste
HTTP integrado anterior é a regressão do cancelamento real. Não se afirma ter
recuperado o plano exato perdido da primeira falha.

No protótipo local, a seleção de mesma
conta/espaço, valor assinado e janela ±3 ocorre numa subconsulta com OFFSET 0,
antes de chamar a mesma função de efetividade. Mantida execução incremental:
não se materializa todo o histórico, não se trunca antes da efetividade e o
sentinel **1001 permanece depois** dela. Limites, metadados, revisão de categoria,
claimed, ordenação por ID e ACL privada permanecem. O helper não decide link ou
distinct e não cria fatos; confirmação mantém locks e revalidação de snapshot.

O diferencial temporário do protótipo comparou o JSON completo com a função da
migration S3 original: ativos, originais neutralizados, substitutos, dois Pix,
linhas repetidas, sinal oposto, ±3/4 dias, outra conta, nulidade e exatamente
1001 candidatos. A regressão anterior de recusa acima de 1000 continua obrigatória.
Nenhuma migration existente, inclusive a do Panorama, foi reescrita. O protótipo
não foi apresentado como solução da ocorrência histórica de undo.

Controle adicional com a **mesma sequência completa de 162 testes**, alternando
somente a definição do helper após reset: antiga **162/162 em 172,5 s**, nova
**162/162 em 171,2 s**. Portanto essa comparação não demonstra que a definição
antiga falha sempre, nem que a alteração é explicação única dos 57014. A fixture
adicional do diferencial produz/neutraliza dados e faz rollback, ao contrário da
sequência inicial de 161; o controle dessa sequência é registrado no relatório.
O ganho demonstrado é a eliminação de trabalho não pertinente no plano, com
equivalência financeira. Não se atribuiu a variação restante a cache, estatísticas
ou saturação sem uma reprodução causal. A ocorrência de cancelamento deve
continuar visível na avaliação de prontidão, mesmo quando a integral passa.

O controle da sequência inicial de **161**, com o protótipo, falhou novamente:
**160/161**, desta vez dentro de `private.guard_classification` linha 4, durante
`post_personal_movement`/`confirm_personal_import`. A consulta de guardas S1 é
distinta da função de candidatos e do IF de undo histórico. O perfil mostrou
execução sem espera de lock nessa ocorrência. Logo, a otimização de candidatos
não demonstrou resolver a cadeia problemática e foi **retirada**. A migration
provisória e o teste específico da proposta não permanecem no repositório; o
SQL entregue é exatamente o de `62009c9`, após reset protegido de restauração.
Nenhum dos 155 testes anteriores ou seis novos de auditoria foi removido.
O contexto identifica onde o timeout global da RPC interrompeu a execução; não
mede sozinho a duração daquela instrução. Sem o plano em execução na falha,
não se declarou causa-raiz da guarda S1. Amostras sem wait_event de lock não
descartam pausas de escalonamento, cache, pressão transitória ou esperas breves.
Nenhuma dessas hipóteses ambientais foi registrada como fato.

| Classificação final | Resultado |
| --- | --- |
| Timeout de undo original | Não reproduzido; causa inconclusiva |
| Cancelamentos em candidates e classificação S1 | Sintomas confirmados; causa global de variação entre sequências ainda não isolada |
| Ganho de filtrar antes de efetividade | Mensurado em plano isolado; melhoria não essencial/proposta, insuficiente como solução demonstrada; não implementada |
| Semântica do Panorama | Nenhuma diferença encontrada; migration mantida intacta |
| Implementação nesta rodada | Apenas testes e documentação; nenhum commit de correção sem prova causal suficiente |

### Fechamento da execução

No estado final original da branch, a integral repetiu **160/161 SQL/API**, com
57014 em `guard_classification` durante a confirmação de 500 depois do histórico
de 100. Não foi aprovada integralmente. Os 155 casos anteriores passaram;
o novo histórico expõe uma lacuna operacional real. Panorama **4/4**, domínio
**106/106**, componentes **61/61**, tipagens/builds/SQL S0/lint aprovados. Advisors:
44 achados sem bloqueante (15 FK, 13 unused, 16 definer allowlisted). Demo
17 + uma captura histórica duplicada ignorada; Auth final **120/120**, 60 por
motor; npm completa/produção zeradas, bundle sem chave administrativa.

A primeira Auth teve **119/120**, com timeout WebKit 90 s em cards.spec.ts:101;
três diagnósticos direcionados passaram, mas não identificaram sua causa.
O snapshot posterior mostrava o botão novamente habilitado; não foi declarada
trava permanente nem corrigida uma guarda de UI por suposição. A ocorrência
histórica de first-use também permanece distinta e inconclusiva.

Perfil adicional após a integral: desfazer HTTP 500 em 1084 ms, com COMMIT e
500 compensações. O SELECT da classificação variou de 0,390 ms/713 buffers no
plano custom a 0,075 ms/14 buffers no genérico. Isso confirma sensibilidade do
plano, mas não explica o orçamento inteiro de 8 s. Nenhum modo de planejamento
foi fixado na aplicação. Consulte [PostgreSQL 17](https://www.postgresql.org/docs/17/runtime-config-query.html#GUC-PLAN-CACHE-MODE)
para o mecanismo; a documentação não substitui a reprodução causal.

Todos os protótipos foram retirados e os corpos reais conferidos contra os
arquivos. Nenhum SQL/migration/permissão/contrato/timeout/lockfile mudou. Sete
arquivos de regressão/documentação ficam locais, HEAD `62009c9` e os quatro commits
preservados, sem novo commit/push/merge. Capturas históricas preservadas, stack
encerrada. **Não recomendar merge** enquanto o cancelamento no histórico não
tiver causa isolada e correção demonstrada; detalhes e resultados individuais no
[relatório](RELATORIO_S3.md).

## Continuação: causa dos cancelamentos SQL demonstrada — 27/10/2026

Esta seção sucede o fechamento anterior de 160/161; seus resultados históricos
não foram apagados. O controle normal em banco vazio repetiu **160/161**, com
57014 durante a confirmação, em `guard_classification`. O estado antes do reset
confirmou ausência de lote/postagens parciais e saldo esperado de -4.827 centavos.
Reiniciar a stack permitiu confirmar o mesmo conteúdo em 3.094 ms: o volume
sozinho não explicava a variação.

O controle de menor interferência, somente com estatísticas, repetiu **73/74**:
após desfazer 500, a prévia do histórico de 100 falhou em
`import_entry_effective`, chamada pela prévia. Foram 787.125 chamadas no prefixo;
256.993/4.927 ms em uma janela parcial da requisição cancelada. Os planos internos
retidos mostram a busca de cabeçalhos do espaço repetida antes de concluir a
junção pelo ID: 502 loops, média de 252 cabeçalhos e 125.751 linhas removidas pela
junção. Um plano levou 2.429 ms/646.695 buffers hit/zero leituras físicas.

O primeiro SELECT da classificação também apresentou custo real: 501 chamadas,
3.112 ms e seis planos, sem replanejamento por linha. Não foi recuperado o plano
da exata execução lenta desse SELECT; sua contribuição é demonstrada pelos
contadores e pelo controle após a mudança localizada. Não se atribuiu a causa
a RLS, JIT, Node, falta de índice ou saturação do host.

| Hipótese/item | Evidência e resultado anterior | Decisão e solução | Resultado posterior / limite |
| --- | --- | --- | --- |
| Correspondências antes do UUID e da efetividade | Planos com cardinalidade subestimada e multiplicação de chamadas; prévia 57014 | Gargalo confirmado; resolver cabeçalho por ID e filtrar correspondências antes da efetividade | Mesmas seis buscas concluídas: 8.293 → 272 ms; mesmo prefixo 73/74 → 74/74 |
| Busca da classificação S1 | Primeiro SELECT: 501 chamadas / 3.112 ms, seis planos | Gargalo confirmado; limitar também a resolução do cabeçalho por UUID, sem retirar nenhuma guarda | Primeiras 501: 13 ms, seis planos; corpo S1 restante comparado integralmente |
| Replanejamento por lançamento | Apenas seis planos para 501 consultas da guarda; cerca de 2 ms de planejamento | Descartado como explicação do custo medido dessa consulta | Não há `plan_cache_mode` fixado na aplicação |
| Locks no cancelamento normal | Amostras da falha sem espera por lock | Não demonstrados como causa; locks financeiros mantidos | Testes de concorrência, dependência, deadlocks e COMMIT aprovados |
| ANALYZE como solução | Controles antes/depois verdes, sem mesma falha isolada | Não adotado como correção operacional | Estatísticas e autovacuum permanecem nos defaults anteriores |
| Suspender autovacuum/analyze | Controle em 11 tabelas falhou 73/74 em `account_balances_as_of`, não no mesmo ponto | Experimento separado, opções restauradas; nenhuma alteração S0 por suposição | Não prova a causa do cenário normal; risco de estatísticas artificialmente suspensas permanece fora da homologação |
| Profiler PL/pgSQL | Controle 74/74, 46 funções, sem reproduzir o cancelamento | Usado para separar custos, não como evidência de correção | Sem tracer/argumentos; extensão temporária removida e parâmetros restaurados |
| Guarda de dependências do undo original | Continua sem reprodução causal própria | Nenhuma otimização especulativa em undo | Até 2.000 fatos anteriores e múltiplos ciclos HTTP 500 aprovados; não declarar a ocorrência antiga resolvida |
| Panorama | Antigo/novo/oráculo BigInt, quatro testes | Migration anterior mantida intacta | 4/4 novamente, com S1/S2, correções, cortes, RLS e concorrência |

A correção adotada está exclusivamente na nova migration
[`20261027130000_s3_import_lookup_bounds.sql`](../supabase/migrations/20261027130000_s3_import_lookup_bounds.sql).
Usa subconsulta lateral com `OFFSET 0` para resolver o cabeçalho antes dos demais
predicados e uma barreira adicional antes da efetividade. O limite de 1.001
candidatas continua **depois** da efetividade. Conta/espaço, sinal, data, tipos,
correções, versões, categoria, autoria e lock continuam obrigatórios.
Não há mudança de diário, RLS, RPC pública, claims, recibos, desfazer ou D1–D7.

A migration verifica os corpos aprovados anteriores, com LF/CRLF normalizados,
e metadados/permissões. Testes demonstram que corpo, segurança ou ACL inesperados
recusam a aplicação antes de substituir qualquer função. Os seis testes novos
também comparam os candidatos antigos/novos e verificam 1.001 recusados e 1.000
aceitos após neutralização, sem ocultar correspondências. Migrations S0–S3
existentes e a cache de datas permanecem inalteradas; instalação vazia com as
24 migrations aprovada.

Falhas de implementação foram registradas, corrigidas e não omitidas: primeiro
rascunho de trim da impressão digital, disparo prematuro com schema ainda em
reset e savepoint de teste com nome reservado. Nenhuma motivou remover validação,
relaxar asserção ou aumentar timeout; a rodada pronta dos testes novos foi 6/6.

Validação final: **106/106 domínio, 61/61 componentes, 167/167 SQL/API**, diagnóstico
adicional de 2.000 aprovado, demo **17 + 1 captura duplicada histórica ignorada**,
Auth **120/120**, 60 por motor. Instalação, lint/tipagens/builds, SQL S0, RLS,
concorrência, falhas diferidas, HTTP 500 com observações/replay/undo, lint SQL e
bundle aprovados. Advisors: 41 achados sem bloqueante (15 FK e 10 unused
informativos; 16 definer allowlisted). Auditorias npm completa/produção: zero.

No controle final de 2.000, undo 500 variou de 1.578 a 1.977 ms; na integral,
máximo de 3.887 ms. Os 8 s SQL foram preservados. Nenhum timeout WebKit ocorreu
na rodada final, sem declarar a intermitência histórica resolvida. A stack foi
encerrada e 48 capturas regeneradas foram restauradas às versões históricas.
Logs, planos, profiler e scripts diagnósticos ficam ignorados em `.supabase/`.

**Pronto para nova revisão remota**, com as ressalvas históricas explícitas e
sem homologar volumes além da matriz. CI remoto e revisão humana ainda pendentes;
nenhum push, merge, deploy ou operação em banco remoto. Medições detalhadas e
resultado individual de cada comando no último complemento do
[relatório](RELATORIO_S3.md).
