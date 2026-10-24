# S2 — reinstalação Windows e migration 160

Referência: 23/10/2026. Branch `feat/s2-cartoes`, PR #11. Somente Docker
Desktop/WSL 2 e Supabase descartável `financeiro-s0-test`; dados fictícios.

## Causa comprovada antes da edição

**Atualização pós-merge:** correção incorporada à main pelo PR #11, merge
`38845f13ce72e23061e93c88095efa846e09ccf8`; CI final #80 aprovado nos quatro jobs.
A auditoria e as medições abaixo são históricas da correção Windows. A resolução
da pendência undici e a nova validação estão no
[relatório de manutenção](RELATORIO_MANUTENCAO_POS_S2.md).

- Árvore inicial limpa e branch sincronizada com `origin/feat/s2-cartoes`,
  HEAD `d1f8ebe`. `core.autocrlf=true` vem da configuração de sistema do Git.
- `git ls-files --eol supabase/migrations` mostrou `i/lf w/crlf`: o repositório
  armazenava LF, mas o checkout Windows convertia todos os SQL para CRLF.
- `db:start` original falhou repetidamente ao aplicar
  `20261016016000_s2_validation_cache.sql`, depois das migrations 100–150.
- Uma consulta pelo `psql` do container durante o bootstrap, após conferir nome
  e rótulo `com.supabase.cli.project=financeiro-s0-test`, inspecionou
  `pg_get_functiondef('private.require_card_integrity()'::regprocedure)`:

  | Medida | Resultado |
  | --- | --- |
  | Posição do marcador ` select * into strict c from public.credit_cards where id=card;` | 1583 |
  | Posição de ` return null;\nend` | 0 (ausente) |
  | Posição de ` return null;\r\nend` | 16265 |
  | Quantidade de caracteres CR na definição | 170 |

O corpo dollar-quoted de PL/pgSQL preserva CRLF. A migration construía seu
marcador final com `E' return null;\nend'`, que contém LF literal, independentemente
do final de linha do arquivo 160. O cabeçalho reconstruído pelo PostgreSQL não
era a causa. Uma sondagem complementar pela conexão protegida do projeto também
confirmou 170 CRLF e ausência do marcador LF (índices JavaScript 1582/16264,
equivalentes às posições PostgreSQL 1583/16265).

A [documentação PostgreSQL](https://www.postgresql.org/docs/17/functions-info.html)
define `pg_get_functiondef` como reconstrução da declaração; não há contrato de
igualdade de formatação com o arquivo original. O diagnóstico usa a observação
real do PostgreSQL 17.11 local, além da documentação. A consulta ao changelog
Supabase não identificou mudança pertinente a esse processamento SQL local.

## Correção e preservação do histórico

- `.gitattributes`: `*.sql text eol=lf`, inclusive migrations e testes SQL,
  prevalecendo sobre `core.autocrlf=true`. Os SQL existentes foram normalizados
  no checkout; seus blobs históricos permanecem idênticos, exceto a edição 160.
- Migration 160: normaliza somente CRLF para LF na definição e em `pg_proc.prosrc`;
  não elimina espaços arbitrários nem altera expressões para aceitar definições
  diferentes. Mantém os dois pontos explícitos de inserção e exige ocorrência
  única de cada um.
- Antes de aplicar o patch, confere SHA-256 do corpo inteiro revisado da 120:
  `09bcb7002e8ec80c15f355ed4eea1da7ea3d2fd09cf29ea9744de4bae40fd67c`.
  Mudança fora dos marcadores também exige revisão. O hash cobre o corpo, não o
  cabeçalho formatado pelo deparser. Qualquer mudança futura da 120 exige revisão
  explícita da otimização, sem recalcular o hash automaticamente.
- A edição da 160 é necessária para instalações vazias: uma migration posterior
  nunca seria alcançada quando a 160 falha. Na data da correção, ela pertencia à S2
  ainda não incorporada à main (agora incorporada no PR #11).
  Nenhuma migration S0/S1, nem a função original da 120, foi reescrita.
  Bancos descartáveis que já aplicaram a 160 devem ser recriados pelos scripts
  locais; não há instrução de reparo de histórico remoto.
- Contrato contábil, RLS, RPCs, compensação, idempotência, cache por transação e
  invalidação BEFORE INSERT permanecem preservados. Não há dependência nova.

## Regressão

`supabase/tests/validation-cache-migration.test.mjs` integra automaticamente
`npm run test:db` e o job database existente. Executa o SQL real da 120 e da 160
nas quatro combinações de corpo LF/CRLF e migration LF/CRLF. Confere o comportamento
do marcador antigo, restauração exata do corpo após retirar somente as inserções
do cache, metadados de segurança/assinatura/privilégios e os onze triggers.
Três casos negativos cobrem corpo alterado com marcadores intactos, marcador
ausente e duplicado. Cada cenário termina em ROLLBACK no destino local protegido,
restaurando função, tabela, política, funções auxiliares e triggers instalados.
Não depende do sistema operacional do CI para exercitar CRLF.

## Validação desta reinstalação

Node 24.20.0, npm 11.15.0, PostgreSQL 17.11, ferramentas do lockfile existente.
A versão canônica naquela execução era Node 24.14.0 em `.nvmrc`; não foi alterada
na correção Windows. O complemento de 24/10 atualiza a versão atual para 24.22.1;
os resultados novos estão no relatório de manutenção, sem reescrever esta medição.
O erro foi reproduzido e corrigido no mesmo Node 24.20.0. A comparação de strings
que falhava ocorre no PostgreSQL, com os bytes CRLF do checkout. Não há evidência
de contribuição da diferença de Node para essa falha. Isso não equivale a uma
execução comparativa completa com Node 24.14.0, reservada ao CI configurado.

| Comando/verificação | Resultado desta execução |
| --- | --- |
| `npm run db:start` original | Falhou na 160, reproduzindo o impedimento relatado |
| `npm run db:start` corrigido | Aprovado no Windows 11/Docker Desktop/WSL 2 |
| `npm run db:reset` | Aprovado; 19 migrations S0/S1/S2 registradas, até `20261016017000` |
| `npm run check` | Lint e tipagem aprovados; domínio 19/19 |
| `npm run test:sql` | S0 aprovada, ROLLBACK final |
| `npm run test:db` | 73/73, zero falhas/skips, 33,14 s; 66 anteriores e sete regressões novas |
| `npm run db:lint` | Aprovado, sem warnings/erros |
| `npm run db:advisors` | Aprovado: 36 achados, nenhum bloqueante; 11 WARN definer já revisados, 15 INFO de FKs e dez INFO de índices sem uso |
| Checkout isolado com `core.autocrlf=true` | Originais 120 e 160 materializados em LF com `.gitattributes` |
| Política privada após regressão | `cache_no_client_access`, RESTRICTIVE, `false`, preservada |
| `npm run db:stop` | Aprovado; stack local encerrada ao final |

Nenhum teste funcional executado falhou após a correção. Os três casos negativos
da nova suíte recusaram as definições inesperadas com o erro exigido (`P0001`).
Não houve aumento de timeout nem relaxamento de asserções. As suítes web/E2E não
foram reexecutadas nesta mudança restrita à instalação SQL; continuam pendentes
no CI integral do novo SHA. Lockfile e versões de dependências preservados.

## Auditoria npm — assunto separado

`npm audit --json` retornou código 1: uma dependência com severidade agregada alta,
`undici@7.30.0`. `npm explain undici` identifica a cadeia de desenvolvimento
`@financeiro/web -> jsdom@29.0.1 -> undici (^7.24.5)`, também usada por Vitest.
Os três avisos são:

- [GHSA-xjj6-f33q-929c](https://github.com/advisories/GHSA-xjj6-f33q-929c): alto,
  DoS por erro não tratado com excesso de content-encodings.
- [GHSA-4qv8-2p9j-2685](https://github.com/advisories/GHSA-4qv8-2p9j-2685): moderado,
  memória ilimitada no parser EventSource.
- [GHSA-f72v-6w45-q472](https://github.com/advisories/GHSA-f72v-6w45-q472): moderado,
  bypass de Subresource Integrity com tokens de algoritmo sem normalização.

Os avisos indicam correção na série 7 a partir de 7.30.1.
`npm audit --omit=dev --json` retornou código 0, sem vulnerabilidades reportadas.
Isso restringe a descoberta à árvore de desenvolvimento auditada; não é uma
garantia geral de ausência de vulnerabilidades. Nenhum `audit fix`, atualização,
override ou alteração de lockfile foi executado. Não há relação causal com a
aplicação das migrations pelo PostgreSQL.

Proposta separada: revisar e atualizar somente a resolução transitiva de undici
para uma versão corrigida compatível com jsdom, em commit/PR próprio após aprovação;
conferir o diff do lockfile, repetir audit e regressão web/build/E2E. Atualizar Node
não modifica essa resolução npm por si só.

## Encerramento posterior do PR #11

O proprietário incorporou a correção com a S2 após o workflow #80, incluindo web
e first-use, passar. As medições locais acima permanecem históricas; a manutenção
pós-S2 registra suas próprias execuções. Sem deploy ou S3.
