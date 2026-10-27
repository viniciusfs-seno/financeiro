# S3 — Auditoria preventiva do PR #13, 26/10/2026

Complemento mais recente: [invariância estrutural OFX](#complemento-de-invariância-estrutural-ofx).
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
