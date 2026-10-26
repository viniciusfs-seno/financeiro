# S3 — Auditoria preventiva do PR #13, 26/10/2026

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
