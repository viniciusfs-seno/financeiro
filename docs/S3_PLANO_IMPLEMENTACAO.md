# S3 — Plano consolidado de importação rápida

24/10/2026. **Plano aprovado; implementação financeira autorizada por D1–D7.**
Branch `feat/s3-importacao-extratos`, base `90af98efccb27c520a8ec6bddf3a3a6753f7c9d0`.
Escopo B09/B10. [Contrato proposto](S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md) e
[aceite](S3_CRITERIOS_ACEITE.md) separam recomendações de funcionalidades prontas.

## Evidência da base inspecionada antes da implementação S3

| Área | Implementado e reutilizável | Ausente antes da S3 |
| --- | --- | --- |
| Domínio | `packages/domain/src/index.ts`: dinheiro bigint, datas 1900–9999, limite 900000000000000 centavos por operação, diário e cartões | Parsers, modelo importado, candidatos e regras |
| S1 | `20261015031000_s1c_personal_operations.sql`: postar receita/despesa/transferência, classificar e recibos integrais | Lotes e vínculo com extrato |
| Correção | `20261015050000_s1d_corrections.sql`: inversão exata, original único, motivo, replay | Desfazer lote e verificação de dependências S3 |
| S2 | `mutate_personal_card`, preview e leituras; guarda `require_card_integrity` | Importador não pode inferir agenda/fatura a partir de uma saída bancária |
| Acesso | `ConnectedApp.tsx`, `local-client.ts`: contexto pronto, RPC com abort, Auth por aba e destino local | Autorização específica de lote |
| UI | `PersonalSpace.tsx`, `History.tsx`, `Categories.tsx`, `OperationDialog.tsx`, `Money`, preferências e recibos | Revisão de arquivo, histórico de lotes e regras |
| Testes | SQL/API com A/B/anon, concorrência e COMMIT; domínio, componentes, Playwright Chromium/WebKit | Cobertura específica B09/B10 |

S0–S2 e o PR #12 estão na base Git atual. Números dos relatórios anteriores são
históricos, não testes desta branch. Nenhum importador ou tabela S3 existe hoje.
Roadmap menciona previstos; não existe modelo geral de previsões para reconciliar
na S3, e não será criada recorrência/S4 para satisfazer essa menção.

## S3-A — Parsing e domínio puro

Separar módulos em `packages/domain/src/imports/`: tipos, limites, encoding,
CSV, OFX, normalização, candidatos e regras. Adaptador `BankDataSourceAdapter`
recebe bytes/configuração e devolve resultado tipado, sem rede ou persistência.
Não adotar biblioteca sem verificar licença, manutenção, segurança e tamanho.

Modelo: ordinal e ID local da ocorrência, parser/versão, formato, data civil,
valor assinado bigint, descrição, referência externa opcional, origem opcional,
status e códigos de problema. Extração bruta separada da linha normalizada e da
decisão aprovada. JSON de RPC usa centavos textuais, nunca número JSON para dinheiro.
Totais bigint sem limite artificial de Number.MAX_SAFE_INTEGER para agregados.

### Perfis a implementar e homologar, ainda não suportados

OFX: subset bancário `BANKMSGSRSV1/STMTRS/BANKTRANLIST/STMTTRN`, em SGML
1.0.2 (`VERSION:102`) e 1.6 (`160`), XML 2.0.3 (`203`) e Banking 2.3 (`230`).
Aceitar somente versões cobertas por fixtures; não anunciar todos os message sets.
Uma seleção de conta por revisão; status de erro do extrato bloqueia leitura.
Ler TRNAMT, DTPOSTED, FITID opcional, NAME/MEMO e TRNTYPE; datas adicionais só
como contexto de revisão. Sem FITID continua válido como identidade fraca, com
aviso sobre a garantia reduzida. Ausência de data/valor bloqueia a linha.

Data OFX: validar os formatos homologados, inclusive hora/offset quando presentes,
preservando a data civil declarada, sem conversão UTC que mude o dia. Dinheiro
decimal com ponto é convertido por texto, sem arredondamento nem float. Rejeitar
fração além de dois dígitos. Não reverter sinal pelo nome do tipo. Pendentes não
são realizados: exibir e excluir explicitamente da confirmação, sem projetar saldo.
CORRECTFITID, identificadores repetidos divergentes e sinal/tipo contraditório
exigem resolução, sem compensação automática. LEDGERBAL/AVAILBAL nunca são abertura.

Tokenizer SGML limitado, reconhecendo fechamento omitido de campos escalares,
sem reparar arbitrariamente agregados truncados. XML bem formado, sem DTD,
ENTITY, XInclude ou rede; rejeitar qualquer declaração de entidade antes do parse.
Profundidade máxima 32, campo máximo 4096 caracteres, limites globais antes de
alocar estruturas. Não usar regex única para interpretar toda a árvore.

CSV: delimitador `;`, `,` ou tab; CRLF/LF; aspas duplas e escape `""`, inclusive
quebra de linha em campo. Autodetecção só sugere: prévia confirma delimitador,
linha de cabeçalho, data/descrição/valor ou crédito+débito, ID opcional, locale
decimal BR ou internacional e eventual inversão explícita de sinal. Não adivinhar
`1.234` nem datas ambíguas; mapping versionado e mostrado no resumo. Datas iniciais
`dd/mm/aaaa` e `aaaa-mm-dd` estritas, sem anos abreviados. Crédito/débito simultâneos
não zero na mesma linha são erro, não subtração silenciosa. Valores zero não postam.

UTF-8 com/sem BOM; fallback Windows-1252 somente com aviso e confirmação de encoding.
Não tratar substituição de byte inválido como sucesso. Cabeçalhos repetidos,
rodapés e saldos só descartados quando reconhecidos ou excluídos explicitamente;
preservar contagens/ordinais. Máximo 64 colunas, 10000 registros e 2 MiB;
até 500 movimentações por confirmação (D4), limites aplicados também no servidor
ao payload relevante. Fórmulas/HTML/URLs são texto não executável; sem render HTML.

Parsing no Web Worker, cancelável por troca de arquivo/sessão e limite atingido;
descartar resposta de geração antiga, encerrar worker e liberar buffers. Nenhum
saldo muda. Revisão paginada em memória e testes de limite/desempenho sintético.

Referências consultadas em 24/10: [especificações oficiais OFX/FDX](https://financialdataexchange.org/about-fdx/ofx-work-group/)
(índice distingue SGML 1.x e XML 2.x) e [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180)
(aspas/escapes CSV; `;` e tab são extensões explícitas do perfil). Antes de codificar
o parser OFX, conferir as seções de campos/datas nas especificações de cada versão
e derivar fixtures; a consulta ao índice não equivale à homologação desses perfis.

## S3-B — Persistência e orquestração após aprovação

Migrations novas, LF, sem editar migrations S0–S2. Nomes abaixo são propostas,
não APIs já publicadas:

| Entidade | Papel e integridade |
| --- | --- |
| `import_sources` | Fonte opaca por espaço/conta, sem número completo da conta |
| `import_batches` | Pedido, payload canônico, versão e recibo imutável da confirmação |
| `import_rows` | Ocorrências aprovadas e decisões, ordinal preservando multiplicidade |
| `reconciliation_decisions` | Vínculos e desativações append-only à partida de ativo |
| Identidades bancárias | Fonte/ID com exclusividade ativa e gerações auditadas após desfazer |
| `import_batch_events` | Confirmação/desfazer com motivo/autor, sem apagar histórico |
| `classification_rules` e versões | Configuração pessoal com revisão otimista e remoção lógica |

FKs compostas `(space_id,id)`, incluindo conta, partida, categoria, lote e vínculos;
RLS owner-only, grants SELECT mínimos e nenhum DML direto autenticado/anon.
Checks de formato, limites, imutabilidade e guardas diferidas de vínculo completo;
uma linha criada deve apontar à postagem exata e seu recibo, não apenas soma igual.
Índices por espaço/conta/data, identidade forte, lote/ordinal e dependências;
justificar com consultas/EXPLAIN sintéticos antes do aceite.

RPCs propostas: `preview_personal_import`, `confirm_personal_import`,
`list_personal_imports`, `get_personal_import`, `preview_personal_import_undo`,
`undo_personal_import` e gestão versionada de regras. Request/payload versionados
e um envelope de resultado com espaço, UUID, contagens, IDs, estado e replay.
Prévia/confirm usam o mesmo validador; confirmação revalida o snapshot. Leitura
pagina por cursor ligado a espaço/filtros. Erros de input, colisão forte, revisão
desatualizada, conflito idempotente e dependência são distinguíveis sem ecoar dados.
Assinaturas definitivas serão documentadas e testadas antes de publicar a migration.

Reutilizar autenticação `private.personal_operation_space()`, sem aceitar space
autorizador do cliente. Invoker para leituras sempre que viável; definer estreito
para orquestração, `search_path=''`, revogar PUBLIC/anon e helpers privados.
Exceção advisor só por assinatura exata após teste, nunca permissão genérica.

Locks: autenticar → UUID S3 → serialização S3 por espaço → recursos já usados
pelas RPCs S1 em ordem compatível (categorias ordenadas, contas ordenadas,
postagens/originais). IDs internos fixados pelo servidor; adquirir recursos comuns
de todas as linhas antes de começar o loop. Não chamar mutação S2 no lote D1;
vínculo a pagamento exige sincronizar com o lock de cartão existente antes dos
recursos compartilhados, em ordem única de cartões. Revisar o grafo concreto
contra S1-D/S2, com teste de deadlock e correção concorrente antes de finalizar DDL.
Lock S3 isolado não bloqueia RPC antiga: revalidar efetividade de candidatos sob os
locks originais correspondentes, nunca confiar em prévia ou em advisory não compartilhado.

## S3-C — Jornada conectada

Entrada “Importar extrato” em Movimentações e ação por conta. Rotas propostas:
`/app/importacoes`, `/app/importacoes/nova`, `/app/importacoes/:id` e
`/app/ajustes/regras`. Preservar as cinco entradas da navegação mobile; importação
é acessível por Movimentações, com subrota e foco de título corretos.

Etapas: conta → arquivo → mapping → prévia/totais → candidatos/sugestões → decisões
por linha → resumo integral → confirmação → recibo/histórico → prévia de desfazer.
Filtros de revisão por erro, ambiguidade e decisão; ações em lote só aplicam decisões
explícitas a linhas elegíveis. Bloqueio de pendências; nunca botão que aceite
ambiguidades escondidas. Permitir “distinto” somente para identidade fraca.
Contagens exatas de analisadas, não movimentações, excluídas, ignoradas, já observadas,
criadas e vinculadas. Todos os estados devem fechar o total de linhas do resumo.

Reutilizar `Money`, preferências, formulários, revisão e mensagens da S1/S2;
adaptar o diálogo de operação apenas se necessário, sem concentrar parsing no React.
Recuperar resultado incerto por replay integral estável; trocar de sessão descarta
rascunho e impede resposta antiga de preencher outra sessão. Nenhum localStorage,
IndexedDB, cache service worker ou sessionStorage financeiro. `/demo/*` separado.

Desktop com tabela acessível; mobile com cartões de linha e detalhes expansíveis.
Teclado, foco restaurado, alertas e status anunciados, rótulos visíveis, temas e
modo discreto cobrindo também totais e prévia. Não usar só cor para duplicatas.

## S3-D — Classificação, integração e consolidação

Motor puro determinístico D7, editor em Ajustes, sugestão com regra e condição
explicadas, aceitação/rejeição individual e em lote elegível. Sem regex ou IA paga.
Arquivar categoria e editar regra concorrentemente exigem revisão consistente.

Adicionar testes conforme [matriz](S3_CRITERIOS_ACEITE.md), fixtures sintéticas,
capturas em `docs/evidencias/s3/`, guia prático após fluxo realmente implementado
e relatório de resultados. Preservar PNGs e relatórios históricos. Quatro jobs CI
mantidos, Node por `.nvmrc`, lockfile e proteção de artefatos Auth preservados.

## Sequência de execução e critério de conclusão

1. Registrar aprovação D1–D7; implementar parsing/domínio com testes adversariais.
2. Implementar modelo/RPCs em migrations aditivas e provar rollback/isolamento.
3. Integrar revisão/confirmação/histórico/desfazer e regras; testes web/E2E.
4. Reproduzir banco vazio e suíte completa sequencial no Node 24.22.1.
5. Revisar diff financeiro, bundle, privacidade, capturas e docs; commits por assunto.
6. Encerrar stack com `npm run db:stop`; sem push/merge automático.

Sem prévia, confirmação, reconciliação, histórico, desfazer, regras e provas de
integridade/UX, S3 não está concluída. Dúvidas de representação SQL/locks se resolvem
tecnicamente; mudança de semântica D1–D7 exige retorno explícito ao proprietário.
