# S3 — Importação, reconciliação e categorização

<a id="encerramento-pos-merge-s3"></a>

## Encerramento pós-merge — 27/10/2026

**Implementação S3 concluída e incorporada à `main`; homologação humana pendente.**
O [PR #13](https://github.com/viniciusfs-seno/financeiro/pull/13) foi encerrado por
merge [`5631ee30479f39ba15363b5a22b1998b75082126`](https://github.com/viniciusfs-seno/financeiro/commit/5631ee30479f39ba15363b5a22b1998b75082126).
O head final da entrega é `d12b30bfa599d8bdc229f9591cb60b305cf122f1`
(código, testes e documentação; a última correção SQL está em `a7538d9`).
A ancestralidade e a `main` sincronizada foram conferidas nesta tarefa documental.

O [workflow #102](https://github.com/viniciusfs-seno/financeiro/actions/runs/40573950866)
(`40573950866`), associado ao head final, terminou com sucesso nos quatro jobs:
`core`, `database`, `web` e `first-use`. A
[revisão final de código do Codex](https://github.com/viniciusfs-seno/financeiro/pull/13#issuecomment-6452694523),
no mesmo head, não encontrou novos problemas relevantes; o resumo registra
revisão concluída, sem achados ou apontamentos não resolvidos. Isso não equivale
a uma auditoria de segurança independente nem a uma avaliação humana do produto.

Validação final automatizada S3, anteriormente executada e registrada:

| Camada | Resultado final registrado |
| --- | --- |
| Domínio | 106/106 |
| Componentes | 61/61 |
| SQL/API, RLS, concorrência e COMMIT | 167/167 |
| E2E autenticado | 120/120, Chromium e WebKit |
| Complementos | Panorama 4/4; HTTP 500 e histórico até 2.000 aprovados; demo 17 + uma captura duplicada histórica ignorada |

**Nenhuma dessas suítes foi reexecutada para este encerramento documental.**
Os resultados locais detalhados, falhas intermediárias e controles por rodada
permanecem abaixo; o CI remoto foi consultado agora, sem disparar nova execução.

### Cinco migrations S3 incorporadas

| Migration | Finalidade |
| --- | --- |
| `20261024061811_s3_imports.sql` | Lotes, decisões, claims, reconciliação, confirmação, recibos e desfazer |
| `20261024062126_s3_rules.sql` | Regras pessoais de categorização versionadas |
| `20261026010000_s3_date_validation_cache.sql` | Cache privado de validação de data por transação |
| `20261026224642_s3_period_summary_correction_lookup.sql` | Busca de correções na leitura do Panorama |
| `20261027130000_s3_import_lookup_bounds.sql` | Buscas de candidatos e classificação sob histórico crescente |

São cinco migrations S3 entre as 24 da base consolidada. Migrations existentes
e contratos S0–S3 não são alterados por esta tarefa; nenhuma migration é executada.
O importador permanece limitado a contas bancárias de ativo, BRL, subsets OFX
102/160/203/230 e CSV homologados, 2 MiB e 500 movimentações por lote. Não há
PDF, Excel, Open Finance, criação automática de pagamentos/transferências ou
contabilização de previsões. O ledger realizado continua separado do planejamento.

### Limites e próximo checkpoint

- Homologação humana não executada: [checklist S0–S3](CHECKLIST_VALIDACAO_MANUAL.md),
  incluindo leitor de tela, dispositivos físicos e jornadas reais de usabilidade.
- Somente ambiente local e dados fictícios; nenhum banco real homologado, projeto
  Supabase hospedado ou implantação do produto. O merge não autoriza uso real/beta.
- A ocorrência antiga específica de timeout de dependências do undo e a
  intermitência WebKit continuam individualmente inconclusivas; a rodada final
  verde não apaga esse histórico. A correção demonstrada de candidatos/classificação
  e seus controles de escala estão descritos no último complemento técnico.
- Volumes além da matriz não homologados; limites de formato, isolamento,
  idempotência, snapshot e desfazer conservador permanecem obrigatórios.
- Planejamento S4 somente no [plano preliminar](S4_PLANO_PRELIMINAR.md), com
  decisões pendentes e aprovação explícita antes de banco/frontend. Sem código S4.

## Histórico de implementação e validação anterior ao merge

As descrições de branch própria, PR aberto/pronto para revisão, CI ainda não
publicado e bloqueios a seguir são registros históricos de suas respectivas
rodadas, não o estado atual. Nenhum resultado antigo foi convertido em resultado novo.

Rodada mais recente, sobre `62009c9`, em 27/10/2026, ao final: investigação de
histórico no desfazer, equivalência semântica do Panorama e cancelamentos SQL
dependentes de estado. Um protótipo foi descartado. O timeout histórico do undo não foi declarado
resolvido; os resultados e riscos são separados por operação.
Rodada anterior sobre `6d9a146`: whitespace estrutural OFX,
invariância de formatação e fluxo real de 500 linhas pelo worker/HTTP.
Rodada anterior sobre `2b53b6a`: decodificação OFX em passagem
única, identidade textual e auditoria de validação. Rodada anterior sobre
`4d60211`: claim ativo após correção, transição auditável de identidade e
matriz de cadeia financeira com COMMIT real.
Resultados das rodadas anteriores são históricos.

Complemento de **25/10/2026**, ao final: novo P2 sobre o tipo da conta de origem
OFX, política conservadora de ACCTTYPE e validação própria dos quatro conjuntos CI.
Complemento de 25/10 ao final: identificadores externos longos e fronteiras D6.
Revisão subsequente do SHA `f143f68`, também ao final: abertura efetiva e
confirmação distinta para candidatos em datas próximas, com execução própria.

24/10/2026. **Implementada e validada localmente; pronta para revisão.**
Complemento desta revisão: [dois P2 do PR #13](#revisão-p2-do-pr-13--24102026).
Os resultados da entrega inicial abaixo são históricos; os novos cenários têm
execução e evidências próprias no complemento.
Branch `feat/s3-importacao-extratos`, base main
`90af98efccb27c520a8ec6bddf3a3a6753f7c9d0` (PR #12 incorporado).
D1–D7 aprovadas pela resposta **“Aprovo”** ao checkpoint `e196e03`, registrada
em `d990f59`. [Histórico da preparação](RELATORIO_S3_PREPARACAO.md) preservado.
Não há aprovação inferida de especificação ou resultado anterior.

## Escopo implementado

- Parsing local em Web Worker de CSV e subset bancário OFX, sem upload do arquivo.
  CSV permite mapping de colunas/cabeçalho, decimal, encoding, sinal e crédito/débito.
- Revisão em `/app/importacoes`, acessível por Movimentações: conta explícita,
  datas/totais exatos, candidatos, identidades, filtros, paginação, seleção de linhas
  e ações em lote explícitas. Prévia/revisão não alteram saldo.
- Confirmação atômica, comparação integral do pedido, recibo e recuperação por
  replay. Linhas pendentes, ignoradas e excluídas não são apresentadas como criações.
- Receita/despesa criadas pelo contrato S1. Transferências e pagamentos S2 são
  vinculados a fatos existentes, sem nova receita, consumo ou patrimônio.
- Histórico com decisões por linha e vínculos ao diário. Desfazer conservador
  com prévia de efeitos, motivo, compensações S1-D e auditoria. Reimportação após
  desfazer explícita, preservando gerações e recibos anteriores.
- Regras pessoais em `/app/ajustes/regras`: criar/editar/ativar/desativar/remover
  logicamente, prioridade e explicação. Aceitação registra regra/versão imutável;
  edição concorrente exige nova revisão. Histórico conserva a condição original.
- Temas, modo discreto, valores exatos, autenticação e navegação S1/S2 reutilizados.
  Cinco destinos mobile preservados; `/demo/*` separado e sem fallback conectado.

Revisão, histórico e recibo foram consolidados na página de importações, em vez
das três subrotas inicialmente sugeridas. Reduz duplicação de estado em memória
sem mudar D1–D7. Nenhum formulário ou arquivo é salvo no armazenamento do navegador.

## Arquitetura e alterações

| Área | Arquivos e responsabilidade |
| --- | --- |
| Domínio | `packages/domain/src/imports.ts`, `tests/imports.test.ts`: parsing, normalização, limites e regras puras |
| Banco | Migrations `20261024061811_s3_imports.sql` e `20261024062126_s3_rules.sql`: modelo, guardas, RPCs e grants |
| Regressão DB | `imports.test.mjs`, `imports-http.test.mjs`; catálogo S0 ampliado para conferir também as cinco tabelas S3 |
| Interface | `apps/web/src/features/imports/`: Imports, Rules, contratos/recibos, worker e testes; integração em PersonalSpace e CSS |
| Navegador | `apps/web/e2e-auth/imports.spec.ts`: cinco jornadas em Chromium/WebKit, incluindo 390/1440 px |
| CI | Quatro jobs mantidos; PNGs fictícios S3 adicionados ao artefato controlado, sem traces Auth |
| Documentação | Plano, contrato aprovado, critérios, contratos RPC, relatório, guia e exemplos fictícios |

Sem dependências adicionadas/atualizadas. `.nvmrc`, package.json e lockfile
preservados. Runtime efetivo **Node 24.22.1**, undici nativo **7.30.1**, npm
**11.19.1**, selecionados pelo wrapper portátil local com guarda de versão.
Docker Engine local 29.9.2 acessível; somente `financeiro-s0-test` e guardas de
config/container/rótulo/porta 55422 utilizados.

As duas migrations foram geradas pela CLI fixada e reaplicadas desde banco
descartável junto de S0–S2. Arquivos SQL anteriores, assinaturas e semânticas
financeiras S0–S2 permanecem inalterados. O diário continua a única fonte de saldos.

## Contratos, integridade e privacidade

[Contrato aprovado](S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md) e
[contratos RPC efetivos](S3_CONTRATOS_RPC.md) detalham payloads, locks e erros.
Tabelas novas: `import_batches`, `import_rows`, `import_undos`, `import_claims`
e `classification_rule_versions`. Todas com RLS owner-only, FKs por espaço,
SELECT mínimo e sem DML direto. Claims não armazenam saldos; desativação exige
auditoria de desfazer. Guardas diferidas conferem lote completo e vínculo exato
com evento/partida/conta/data/sinal e recibo S1 para criações.

Cinco RPCs: `preview_personal_import(jsonb)`, `confirm_personal_import(uuid,jsonb)`,
`get_personal_import(uuid,uuid)`, `undo_personal_import(uuid,uuid,text,boolean)` e
`personal_import_rules(uuid,uuid,jsonb)`. Autorização pelo contexto pronto do
proprietário no servidor, search_path fixo, anon recusado e helpers privados sem
EXECUTE da API. Advisor aceita somente essas assinaturas exatas após provas SQL/HTTP,
sem exceção genérica. Recibo conferido na UI contra todas as linhas solicitadas.

Arquivo bruto, nome de arquivo, conta completa e saldos do extrato não são enviados.
Worker deriva digest contextual da origem e termina após leitura. Persistem dados
normalizados mínimos e decisões; excluída inválida conserva ordinal/motivo, não
conteúdo bruto. Digests continuam sensíveis sob RLS. Sem logs financeiros ou nova
telemetria. Categoria aceita referencia versão imutável da regra no mesmo espaço.

Identidade forte ocupada não admite “distinto”; divergência bloqueia confirmação.
Sem ID confiável, semelhança só sugere: dois Pix de R$ 50,00 no mesmo dia continuam
duas ocorrências. Mesmo arquivo ativo não aceita pedido novo, inclusive com mapping
alterado. Vínculo exige mesma conta, data, valor e sinal, sem reescrever o manual.
Original neutralizado não é candidato efetivo. Pagamento S2 não vira nova despesa.

Desfazer compensa somente receitas/despesas criadas, na data original e sem
substituto; manuais apenas vinculados ficam intactos. Correção, reclassificação ou
outro lote dependente bloqueia o desfazer inteiro. Sem cascata ou exclusão de
partidas. Reimportação exige referência explícita ao lote desfeito e ausência de
geração ativa conflitante; replay antigo continua recuperando o recibo antigo.

## Formatos e limites homologados com fixtures

| Perfil | Cobertura sintética |
| --- | --- |
| CSV | `;`, vírgula, tab; aspas/escapes/multiline e CRLF/LF; UTF-8/BOM e Windows-1252 explícito; datas BR/ISO; decimais BR/internacional; valor assinado ou crédito/débito |
| OFX SGML | 102/160, fechamento omitido de escalares; agregados e hierarquia bancária íntegros |
| OFX XML | 203/230, subset bancário; sem DTD, entidades externas ou XInclude |

Não homologa bancos reais nem todos os message sets dessas versões. FITID ausente
mantém identidade fraca. Pendentes/correções bancárias exigem resolução explícita;
saldo não vira abertura. Fora do recorte: cartão/passivo, investimento, empréstimo,
moeda estrangeira, arquivos mistos incompatíveis, PDF, OCR, Excel e Open Finance.

Fontes oficiais consultadas: [OFX Banking 2.3](https://financialdataexchange.org/wp-content/uploads/2025/12/OFX-Banking-Specification-v2.3.pdf),
seções de estrutura/datas/identificadores, [índice OFX/FDX](https://financialdataexchange.org/about-fdx/ofx-work-group/)
e [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180). Exemplos e fixtures são próprios,
inteiramente fictícios, sem extratos de terceiros.

Limites: 2 MiB de arquivo/payload, 10000 registros estruturais, 64 colunas,
campo 4096 caracteres, profundidade OFX 32 e 500 movimentações por lote. Acima
de 1000 candidatos a prévia é recusada, sem truncar correspondências. Use extrato
menor; não há confirmação por chunks ou sucesso parcial escondido.

## Resultados efetivos desta implementação

| Comando/verificação | Resultado |
| --- | --- |
| `npm ci --ignore-scripts` | Aprovado, 313 pacotes; lockfile inalterado |
| `npm run check` | Lint/tipagem aprovados; domínio **29/29** |
| `npm run web:typecheck` | Aprovado |
| `npm run web:test` | **49/49**, 12 arquivos |
| `npm run web:build` | Aprovado |
| `npm run db:start` | Aprovado, somente stack protegida local |
| `npm run db:reset` | Aprovado; S0–S2 e duas migrations S3 desde banco descartável |
| `npm run test:sql` | Aprovado; ROLLBACK final S0 |
| `npm run test:db` | **87/87**, sem falhas/skips; rodada final 54,20 s |
| `npm run db:lint` | Aprovado, sem erro/warning |
| `npm run db:advisors` | 44 achados, zero bloqueantes: 16 WARN de definers intencionais, 15 INFO FKs anteriores e 13 INFO de índices sem uso; nenhuma FK S3 sem índice |
| `npm run web:e2e` | **17 aprovados**, uma captura duplicada WebKit ignorada intencionalmente; rodada final 47,0 s |
| `npm run web:local:build` | Aprovado; configuração pública presente e chave administrativa ausente do bundle |
| `npm run web:e2e:auth` | **70/70**, sem falhas/skips, 5,8 min; Chromium e WebKit |
| Regressão S3 final, após ajustes de apresentação/recuperação | Build conectado/bundle aprovados e **10/10 E2E**, 39,5 s; sem nova alteração financeira |
| `npm audit --json` | Zero vulnerabilidades, código 0 |
| `npm audit --omit=dev --json` | Zero vulnerabilidades, código 0 |
| `npm run db:stop` | Aprovado; nenhum container ativo com rótulo `financeiro-s0-test` |
| Links, diff e finais de linha | 66 links locais em 11 Markdown conferidos; diff sem erro; duas migrations novas em LF |

Cobertura nova: dez testes de domínio, três web, quatorze SQL/API e dez execuções
E2E Auth. Base 19/46/73/60 preservada. Inclui rollback no último item e no COMMIT,
concorrência real de pedidos/arquivamento, transferência nas duas pontas, pagamento
S2, replay/resposta perdida, regra alterada/removida e agregados além do inteiro seguro.

## Falhas intermediárias e correções

- Lint capturou ref no render, imports de teste e casts JSONB implícitos novos.
  Corrigidos sem desativar regras ou adicionar exceções de lint.
- Chamadas HTTP de negação estavam sem argumentos/filtro: falhavam antes da
  autorização pretendida. Corrigidas para chamadas válidas que exigem negação real.
- Lista exata do catálogo S0 ampliada com as cinco tabelas S3, mantendo RLS/grants
  obrigatórios em todas. Teste S2 corrigido para período explícito de compra de 2020.
- Primeiro E2E S3: 6/8; select OFX não era localizado por label. Snapshot mostrou
  combobox acessível; seleção por papel/nome passou 2/2 isoladamente.
- Primeira Auth integral: 68/70; teste buscava “dependências”, mas a UI recusou
  corretamente com mensagem de alterações posteriores incompatíveis. Asserção
  ajustada à mensagem completa, sem mudar timeout ou suprimir exceção. A rodada
  integral seguinte passou 70/70; a regressão S3 final passou novamente 10/10.
- Revisão final distinguiu falha da escrita de falha de leitura posterior a um
  recibo válido. Importação, desfazer e regras agora conservam sucesso conhecido
  mesmo se atualizar lista/saldos falhar. Após a rodada integral 70/70, esse ajuste
  restrito à UI S3 foi validado por E2E 10/10 com HTTP 503 após COMMIT, novo teste
  de regra, web 49/49, lint/tipagem e build/bundle. Banco/RPCs não mudaram.
- Limite 500: inicialmente 35,9 s, com 1500 consultas repetidas ao catálogo de fusos.
  Prévia S3 agora verifica a maior data após validar cada data/formato/limite;
  S1 continua validando cada postagem. Rodada final: **13,21 s**, incluindo prévia,
  postagem e constraints, sem alterar helpers S0–S2 ou aumentar timeout.

## Evidências, uso e pendências

[Guia local](GUIA_USO_LOCAL_S3.md), [RPCs](S3_CONTRATOS_RPC.md),
[matriz](S3_CRITERIOS_ACEITE.md), [CSV](exemplos/s3-extrato-ficticio.csv) e
[OFX](../packages/domain/tests/fixtures/s3-extrato-ficticio.ofx). O OFX sintético
foi revisado e testado; há exceção gitignore somente para esse arquivo sob
`tests/fixtures/`, mantendo os demais extratos ignorados. Capturas em `docs/evidencias/s3/`.
Evidências históricas S1/S2 restauradas byte a byte após a última rodada, com
diff vazio; backup ignorado preparado antes das suítes. Nenhum trace, vídeo, storageState ou credencial Auth
é anexado aos artefatos.

Em máquina mais lenta, lote máximo pode aproximar-se do prazo da RPC; resultado
incerto exige replay, nunca confirmação presumida. Sem ID confiável, não há
garantia absoluta para arquivos distintos ou manuais indistinguíveis; revisão
consciente continua necessária. Limites e recorte conservador estão no guia.

Leitor de tela humano, aparelhos físicos e avaliação humana de zoom/usabilidade
permanecem pendentes. Axe/Playwright não equivalem a testes humanos; nenhum item
manual foi marcado aprovado. CI hospedado do SHA S3 depende de publicação
autorizada; quatro jobs preservados, sem inferir execução remota.
Sem dados reais, serviços pagos, Supabase hospedado, migration remota, deploy,
push, merge ou S4. PR ainda não aberto; commits locais organizados por assunto.

## Commits e avaliação de aceite

- `e196e03`: plano, contrato proposto e checkpoint consolidado.
- `d990f59`: aprovação explícita D1–D7 registrada.
- `da7c38e`: parsers, normalização, limites e motor puro com regressões.
- `a84823a`: modelo/RPCs/guardas S3 e SQL/HTTP, preservando S0–S2.
- `90770d5`: limite de candidatos, hierarquia OFX e origem versionada de categoria.
- `43143cf`: jornada conectada, worker, regras, recibos, E2E e seis capturas S3.
- `f91b9c2`: artefato controlado S3 no CI, quatro jobs/permissões preservados.
- `6df0b79`: cobertura explícita de BOM, tab e cabeçalho repetido.
- `3af14e0`: sucesso confirmado preservado após falha de releitura, com regressões.
- Documentação final: este relatório, guia prático, exemplos, contratos RPC,
  fotografia do estado e índice; consultar o SHA no histórico Git da branch.

Critérios financeiros críticos B09/B10 e regressões S0–S2 aprovados localmente:
sem dupla contabilização, diário íntegro, isolamento, atomicidade/replay, vínculos,
desfazer conservador e classificação explícita. Prévia/recibo/histórico e jornadas
desktop/mobile passaram nos dois motores, com checks Axe, foco por teclado e
modo discreto. O aceite humano e o CI remoto continuam explicitamente pendentes,
sem atribuir execução ou aprovação a eles. Stack encerrada, sem processos da suíte
ou publicação iniciada pelo agente.

## Revisão P2 do PR #13 — 24/10/2026

Estado inicial conferido: branch `feat/s3-importacao-extratos`, árvore limpa,
HEAD e head remoto do PR `3e397b60777672a276c21ca7046d21da8ed40d1f`.
PR #13 aberto, não incorporado; base `90af98e`. As duas threads completas foram
lidas pelo conector GitHub, sem publicar comentários nem alterar seu estado.
D1–D7 e testes existentes revisados antes da implementação.

### Identidade forte em decisões duplicate

[Thread 4367220932](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4367220932).
O fluxo inseria claims apenas para `income`/`expense`/`link`. Uma despesa CSV
com `source_digest:null`, posteriormente reconhecida como `duplicate` em OFX,
ficava sem claim da fonte/FITID recém-observados. As consultas de identidade
leem claims; o próximo OFX não reconhecia o FITID nem protegia seu conteúdo.
Regressão inicial falhou com **0 identidades, esperado 1**.

A primeira `duplicate` com identidade forte nova passa a registrar seu próprio
claim; as observações seguintes reutilizam o claim ativo, preservando ambas as
constraints únicas existentes. Fonte/FITID ocupados não permitem nova postagem
mesmo com `distinct:true`; data/valor/descrição divergentes e outro FITID na mesma
partida/fonte são recusados. Guarda diferida exige claim compatível também para
duplicatas fortes, inclusive contra inserção privilegiada sintética sem claim.

Desfazer o lote que introduziu o claim exige desfazer antes as observações fortes
dependentes. Observações posteriores não possuem claims redundantes; seu desfazer
não desativa o claim original. Desfazer depois o lote de origem desativa seu claim
com histórico intacto. Lotes somente de metadados não compensam dinheiro.
Reimportação explícita e replay antigo preservados. Duplicata sem FITID continua
permitida; a regra não torna semelhança uma chave financeira.

Regressões SQL incluem CSV sem fonte → OFX/FITID → OFX sobreposto, replay,
tentativa de segunda despesa, divergências, outra identidade para a partida,
observações repetidas, desfazer em ordem de dependência, geração após desfazer,
claim histórico inativo, duplicata sem ID e Pix fracos distintos em outro arquivo.
Revisão posterior acrescentou uma prova que inicialmente falhou: após desfazer
apenas o lote OFX, seu claim ficava inativo, mas o fato CSV continuava efetivo e
podia ser repostado. A confirmação agora considera também claims históricos com
evento ainda efetivo: só admite vínculo ao mesmo fato/conteúdo, nunca nova despesa
ou divergência. A prévia continua listando identidades ativas. O teste recusa tanto
OFX de bytes diferentes quanto reimportação explícita que tente criar de novo;
também prova que, depois da compensação real do original, uma nova geração
financeira por reimportação explícita volta a ser permitida.
Teste com duas conexões reais disputa a primeira observação forte: uma confirma,
a outra recebe conflito de revisão e, após nova prévia, reutiliza o mesmo claim.
E2E adicional lê arquivos CSV/OFX reais fictícios pelo worker e confirma três
lotes para uma única postagem; na sobreposição, a UI reconhece a identidade e
não oferece criação de despesa.

### Campos exclusivos ao trocar decisões

[Thread 4367220936](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4367220936).
`edit()` conservava `reason` e `distinct` ao trocar a decisão. O motivo antigo
chegava à confirmação e violava o CHECK que exige motivo somente em
`ignore`/`exclude`, revertendo todo o lote. A regressão de servidor inicialmente
falhou porque a prévia aceitava o motivo incompatível; os dois novos E2E Chromium
falharam também por conservar o checkbox de movimentação distinta.

Trocar a decisão agora limpa motivo, vínculo, categoria, origem da regra e
`distinct`, antes de aplicar os campos explicitamente informados pela nova ação
(inclusive motivo das ações em lote). Alterar categoria manualmente continua
limpando apenas a origem da sugestão. Servidor recusa motivo/vínculo/categoria/
`distinct` incompatíveis já na normalização compartilhada por prévia e confirmação;
o CHECK original permanece. `exclude` continua descartando campos brutos por D6.

Dois cenários E2E por motor exercitam criar → vincular → ignorar com motivo →
criar/vincular, revisam e confirmam de fato. Conferem campos enviados, recibo,
histórico e saldo. Também exercitam excluir → revisar → excluir em linha inválida,
exigindo motivo novo e confirmando a exclusão sem conteúdo financeiro persistido.

### Migrations, arquivos e segurança

Correção concentrada na migration S3 `20261024061811_s3_imports.sql`, ainda
exclusiva do PR aberto, sem mudança de tabelas ou assinaturas públicas. Um índice
adicional não único por espaço/conta/fonte/FITID atende a consulta histórica;
os dois índices únicos ativos permanecem intactos.
Editar essa migration antes do primeiro merge evita duplicar grandes definições
em uma migration corretiva permanente para um schema ainda não publicado.
Instalação vazia validada com `db:reset`, reaplicando as 21 migrations S0–S3;
banco descartável que já aplicou a versão anterior precisa desse reset protegido.
Não se trata de atualização em banco com dados reais ou hospedado.
Nenhuma migration S0–S2 ou a segunda migration S3 foi alterada; SQL conserva LF.

Outros arquivos: `imports.test.mjs` (três novos grupos SQL, incluindo concorrência),
`Imports.tsx` (limpeza da decisão), `e2e-auth/imports.spec.ts` (três novas jornadas,
seis execuções nos dois motores), contratos RPC efetivos e este relatório.
Guardas contábeis, RLS, grants, recibos/replay, compensação S1-D, regras S2 e D1–D7
preservados. Sem dependências, lockfile, workflow ou timeout alterados.

### Validação efetiva da correção

Windows 11, Docker/WSL2, Node **24.22.1**, undici nativo **7.30.1**;
wrapper portátil verifica o runtime antes de cada comando npm. Somente stack
`financeiro-s0-test`, container/rótulo conferidos e porta local **55422**.
Suítes que compartilham banco/porta executadas sequencialmente.

| Comando | Resultado desta revisão |
| --- | --- |
| `db:start` e `db:reset` | Aprovados; reaplicação integral do schema vazio, inclusive após ajuste final |
| `check` | Aprovado: lint, tipagem do domínio e 29/29 testes |
| `web:typecheck` | Aprovado |
| `web:test` | 49/49 aprovados |
| `web:build` | Aprovado |
| `test:sql` | Aprovado; integração S0 com rollback |
| `test:db` | **90/90**, sem skips, 44,70 s na rodada final após a proteção histórica; S0–S2 + S3, RLS, replay, concorrência e COMMIT; lote de 500 em 13,58 s |
| `db:lint` | Aprovado, sem warnings |
| `db:advisors` | 44 achados, sem bloqueante: 16 definers intencionais, 15 INFO de FKs antigas e 13 INFO de índices sem uso; nenhuma FK nova sem índice |
| `web:e2e` | 17 aprovados, uma captura WebKit duplicada intencionalmente ignorada, 47,1 s |
| `web:local:build` | Aprovado; verificação de bundle sem chave administrativa |
| Novos E2E de troca de decisão | 4/4 em Chromium/WebKit, 17,3 s, antes da rodada integral |
| `web:e2e:auth` integral | **76/76** em 6,3 min na rodada final após a proteção histórica, sem skips; inclui 16 execuções S3 e todas as 60 regressões S0–S2 anteriores |
| `npm audit` / `npm audit --omit=dev` | Ambos com zero vulnerabilidades |
| `db:stop` | Aprovado; stack local encerrada |

Falhas intermediárias registradas, sem omissão: além das reproduções vermelhas
acima, a primeira implementação SQL encontrou alias `u` ambíguo com a variável
PL/pgSQL de undo; alias corrigido e schema recriado. A primeira ampliação do E2E
consultava a prévia antes de excluir sua linha inválida: servidor recusou como
deveria. Rodada interrompida, preparação corrigida para resolver a linha antes da
consulta; rodada seguinte passou 4/4. Nenhuma asserção ou timeout reduzido/ampliado.

Capturas históricas protegidas por backup ignorado antes das suítes; somente
alterações geradas pelos testes foram restauradas, com diff vazio em
`docs/evidencias/` contra `3e397b6`. Conferência final de oito arquivos textuais e
29 links locais aprovada; nenhum literal de credencial detectado e SQL em LF.
Sem traces/vídeos/storageState
Auth nos artefatos. Revisão remota destas correções depende de push autorizado;
as threads permanecem abertas no GitHub até avaliação/publicação pelo proprietário.
Avaliação manual humana permanece pendente; não houve merge, deploy ou S4.

Commits locais por assunto: `b786ef3` (identidades, história, dependências e
regressões SQL/E2E), `c4289a0` (limpeza de decisões, validação de servidor e
regressões). Relatório e instruções de estado consolidados em commit documental
separado após terminar a validação. Nenhum commit contém artefatos Auth ou chaves.
Não houve teste manual humano nem execução remota das correções; ambos permanecem
pendentes e não substituem os resultados locais desta tabela.

## Revisão P2 — tipo da conta de origem OFX, 25/10/2026

Base desta revisão: `d18c5df0eebe5dc51e20495fc8f26b0cda9d180b`, branch
`feat/s3-importacao-extratos`, inicialmente limpa e sincronizada com a referência
remota local. Os commits `b786ef3`, `c4289a0` e `d18c5df` foram preservados.
[Thread completa 4372137299](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4372137299)
lida antes da correção; PR aberto, sem merge, head confirmado em `d18c5df`.
As duas threads anteriores constavam resolvidas pelo proprietário; o novo P2
permanecia aberto. Nenhum comentário ou estado do PR foi alterado pelo agente.

### Causa, política e implementação

`parseOfx` recusava contêineres de cartão/investimento, mas apenas incluía
`ACCTTYPE` na identidade da fonte. `BANKACCTFROM` com `CREDITLINE` era aceito
como origem bancária de ativo, contrariando D1. O fato de estar em `STMTRS` não
prova que a conta é de ativo: a [especificação OFX Banking 2.3, §11.3.1.1](https://financialdataexchange.org/wp-content/uploads/2025/12/OFX-Banking-Specification-v2.3.pdf#page=206)
inclui `CREDITLINE` entre os tipos bancários. A seleção de uma conta de ativo na
UI não resolve a natureza da origem.

Política explícita do subset S3: somente `CHECKING`, `SAVINGS` e `MONEYMRKT`, com
grafia OFX exata, em extrato bancário BRL. `CD` é um tipo previsto pela especificação,
mas não homologado neste subset; permanece recusado, assim como `CREDITLINE`,
outros tipos de crédito/empréstimo/investimento e tipos desconhecidos. Não há
normalização para inventar tipo ou aceitar nome semelhante. `ACCTTYPE` ausente,
vazio, repetido ou com conteúdo estrutural ambíguo impede interpretar o arquivo.
`MONEYMRKT` bancário não habilita contêiner `INVSTMTRS`, que continua recusado.

A origem deve ser um único `BANKACCTFROM` diretamente no `STMTRS` selecionado.
Origem ausente, repetida ou deslocada/aninhada é recusada. Em múltiplos extratos,
validar somente a origem do índice efetivamente selecionado, sem usar a primeira
conta válida de outro extrato como fallback. O parser lança erro antes de retornar
linhas; o worker entrega apenas a recusa e a UI não oferece revisão/confirmação.
A mensagem explica os tipos aceitos sem interpolar banco, agência, conta ou FITID.

Identidade, centavos, parser/versionamento e regras de correção mantidos para
arquivos válidos. D1–D7, migrations S0–S3, RPCs, RLS, compensações, dependências,
lockfile, workflow e timeouts não foram alterados. Esta é uma correção do subset
já aprovado, sem importação de crédito, cartão, empréstimo ou investimento.

### Arquivos e regressões próprias

- `packages/domain/src/imports.ts`: guarda da origem/tipo no extrato selecionado.
- `packages/domain/tests/imports.test.ts`: 12 grupos novos, três por perfil
  102/160/203/230, além das regressões anteriores. Aceita os três tipos homologados;
  recusa CREDITLINE/CD/CMA/CREDITCARD/LOAN/INVESTMENT/desconhecido/minúsculo/vazio/
  ausente; verifica múltiplos extratos nas duas ordens, origem única e campos
  ambíguos. Confere centavos e identidade canônica dos aceitos.
- `apps/web/e2e-auth/imports.spec.ts`: nova jornada nos dois motores. Usa uma conta
  de ativo escolhida explicitamente e arquivos recusados nos quatro perfis. Prova
  ausência de RPCs de prévia/confirmação/desfazer, controles de confirmação e
  alterações em lotes, linhas de importação, claims, eventos, partidas, recibos e
  saldo, consultando a Data API real antes/depois. Também seleciona o extrato
  SAVINGS válido após recusar o CREDITLINE do mesmo arquivo, sem postagem.
- Fixtures OFX inline antigas agora declaram CHECKING explicitamente; asserções
  antigas preservadas, inclusive as correções P2 de identidade e troca de decisão.
  `tests/fixtures/s3-extrato-ficticio.ofx` já tinha CHECKING e permanece intacta.
- Guia local e matriz de aceite: tipos, política de ausência e critério P13.
  Estado atual e este relatório distinguem esta execução das evidências anteriores.

Reprodução vermelha no código original: **4 grupos passaram e 8 falharam** entre
os 12 novos, por falta da exceção esperada para CREDITLINE e seleção do extrato de
passivo. Após a guarda, **22/22** testes do importador passaram na rodada focada.
Os números das rodadas integrais são registrados separadamente abaixo.

### Validação desta revisão

Windows 11, Node portátil canônico 24.22.1/undici 7.30.1, Docker Desktop/WSL2.
Somente stack descartável `financeiro-s0-test`, guardas de projeto/container/rótulo
e porta local 55422 mantidas. Suítes com banco/porta compartilhados sequenciais.
Reprodução local dos quatro conjuntos do CI: core, database, web e first-use;
execução GitHub do novo commit depende de publicação autorizada.

Falhas de preparação, sem omissão: primeira tentativa `db:start` e primeiro build
conectado falharam porque o daemon Docker estava parado. Docker Desktop localizado
na instalação por usuário e iniciado; daemon 29.9.2 e stack disponíveis em seguida.
Uma tentativa de reset ocorreu antes do término do `npm ci`; falhou na resolução
do pacote pg durante a reinstalação. A instalação terminou e o reset repetido
passou, sem alterar scripts, dependências ou lockfile para contornar o problema.

| Conjunto / comando | Resultado desta revisão |
| --- | --- |
| Instalação `npm ci --ignore-scripts` | Aprovada: 313 pacotes; auditoria automática sem vulnerabilidades |
| Focado: testes do importador | 22/22 aprovados |
| Focado: SQL/API S3 | 17/17 aprovados, 27,73 s; P2 anteriores incluídos |
| Focado: E2E D1 | 2/2 aprovados em Chromium/WebKit, 22,2 s |
| core: `check` | Lint e tipagem aprovados; domínio integral 41/41 |
| database: `db:start` / `db:reset` | Aprovados após resolver o ambiente; schema vazio S0–S3 reaplicado |
| database: `test:sql` | Aprovado; rollback integral |
| database: `test:db` | 90/90, sem skips, 56,09 s; RLS, replay, concorrência, desfazer e guardas S0–S3 |
| database: `db:lint` | Aprovado, sem warnings |
| database: `db:advisors` | 44 achados conhecidos, sem bloqueante: 16 definers intencionais, 15 INFO de FKs antigas e 13 INFO de índices sem uso |
| web: `web:typecheck` | Aprovado |
| web: `web:test` | 49/49 aprovados, 8,50 s na rodada integral |
| web: `web:build` | Aprovado |
| web: `web:e2e` | 17 aprovados, uma captura WebKit duplicada intencionalmente ignorada; 1,2 min |
| first-use: `web:local:build` | Aprovado após novo reset; bundle sem chave administrativa |
| first-use: `web:e2e:auth` | **78/78 aprovados**, sem skips, 7,7 min; 18 execuções S3 e 60 regressões anteriores; sem traces/vídeos/storageState |
| Limpeza `db:stop` | Aprovada; nenhum container ativo do projeto após encerrar |

Os quatro conjuntos passaram localmente, sem relaxar asserções, suprimir exceções
ou alterar timeouts. A única captura ignorada é a duplicação WebKit já prevista
no E2E demonstrativo, sem mudança nesta tarefa.

Capturas históricas protegidas por backup ignorado antes das suítes; somente os
artefatos regenerados pelos testes foram restaurados. Diff vazio em
`docs/evidencias/` contra `d18c5df`. Conferência final de sete arquivos textuais e
38 links locais aprovada; nenhum literal de credencial detectado. Nenhuma
migration, teste SQL, contrato D1–D7, dependência, lockfile, workflow ou correção
anterior em `Imports.tsx` mudou em relação ao commit revisado.

Correção organizada em um commit local específico, sem push, merge ou deploy.
Nenhum teste manual humano ou CI remoto do novo SHA foi presumido; permanecem
pendentes a publicação autorizada e sua revisão. A política não homologa bancos
reais nem habilita os tipos de conta excluídos do subset. Sem S4, serviços pagos,
infraestrutura hospedada ou dados financeiros reais. Stack local encerrada.

## Revisão P2 — abertura efetiva e candidatos próximos, 25/10/2026

Base `f143f6851b2164c67f97e7ee03d928270483b803`, branch
`feat/s3-importacao-extratos` inicialmente limpa e sincronizada. As duas novas
threads completas foram lidas antes de implementar:
[abertura 4372332691](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4372332691)
e [datas próximas 4372332700](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4372332700).
Os resultados anteriores 41/49/90/78 são históricos; validação própria abaixo.

### Diagnóstico e alterações pontuais

`private.import_entry_effective` excluía `opening` do conjunto elegível. Como a
descoberta e a confirmação de vínculo usam essa função, a abertura não aparecia
e nem o vínculo explícito era aceito. Adicionado somente `opening` ao conjunto;
continuam excluídos originais corrigidos e eventos neutralizados, inclusive os
estornos S2. A partida só pode ser usada na conta de ativo do lote, no mesmo
espaço/data/valor/sinal, pelas validações já existentes. Compensações continuam
fora do conjunto. Não há mudança em RPCs S0/S1 ou autorização de correção.

Consumidores conferidos: descoberta de candidatos; confirmação de link/duplicate;
claims históricos com fato ainda efetivo; e prévia/desfazer de criações S3.
O histórico de recibos continua imutável. Um vínculo de abertura é `link`, não
`income`/`expense`, portanto desfazer desativa o claim sem entrar no laço de
compensações. A abertura efetiva continua protegida por sua identidade histórica
após desfazer o vínculo; não pode virar nova receita usando o mesmo FITID.

A descoberta já usava ±3 dias, mas a guarda de criação comparava apenas data
exata. A confirmação agora filtra o snapshot completo por valor assinado e janela
da linha atual, depois da revalidação sob os locks existentes, exigindo
`distinct:true` para qualquer candidato relevante. A conta já é fixada pelo lote
e pelo servidor ao construir esse snapshot. Não foram adicionados truncamentos,
queries repetidas por linha ou índices: reutiliza-se o array já validado.

Na UI, um único filtro por valor e ±3 dias civis alimenta lista de candidatos,
filtro de possíveis correspondências e revisão. Datas são comparadas a meia-noite
UTC, sem deslocamento pelo timezone do navegador; dinheiro continua textual/bigint.
A UI mostra as datas divergentes, mantém as opções incompatíveis desabilitadas e
explica corrigir pelo fluxo aprovado/revisar novamente ou declarar fato distinto.
A criação não chega ao resumo final sem essa confirmação consciente. A validação
obrigatória no banco permanece, inclusive se o cliente contornar a UI.

### Provas antes e depois

Cinco grupos SQL novos: ciclo completo da abertura com saldo/receitas/diário
inalterados, replay, sobreposição, claim histórico e desfazer; recusas por conta,
espaço, valor, sinal e data e abertura corrigida; matriz −4..+4 para receitas e
despesas; lote com várias linhas/sinais/contas sem contaminação; candidato corrigido
após a prévia exige nova revisão. A matriz aceita conscientemente as duas
ocorrências legítimas, recusa link/duplicate com data diferente e desfaz só a criada.

Na versão revisada original, a primeira rodada SQL teve **3 falhas e 2 aprovados**:
nenhuma candidata de abertura (esperado uma); abertura incompatível recusada pela
exclusão de natureza antes da validação específica; e ausência da rejeição para
criação próxima sem distinct. Os novos E2E Chromium falharam nos dois pontos:
opção de abertura ausente e uma linha distante presente no filtro de correspondências.
Após a correção, os cinco grupos SQL passaram e os novos E2E passaram **4/4** nos
dois motores, com confirmação real, saldos e indicador de receitas conferidos.

Falha intermediária registrada: primeira rodada E2E pós-correção 2/4. O matcher
`toBeDisabled` retargetava a opção dentro do label para o select habilitado;
o DOM já tinha `option disabled`. Conferido no `coreBundle.js` do Playwright
instalado (`retarget`/`elementState`). A prova passou a exigir atributo disabled,
propriedade nativa `disabled=true` e texto de data divergente, sem remover a
recusa SQL nem alterar timeout. Para a opção de abertura válida, propriedade
`disabled=false` e seleção/confirmação efetiva também são exigidas.

### Histórico de migrations e escopo

Alterada a própria `20261024061811_s3_imports.sql`, exclusiva do PR #13 ainda não
incorporado: uma inclusão de natureza e uma guarda por janela. Instalação vazia
reproduzida por reset do banco descartável protegido `financeiro-s0-test`.
Quem já aplicou a versão anterior nesse ambiente deve refazer esse reset local;
editar o arquivo não reaplica funções a um banco já inicializado. Nenhuma
migration S0–S2 ou a segunda migration S3 foi alterada; SQL permanece LF.

Outros arquivos: `supabase/tests/imports.test.mjs`, `Imports.tsx`,
`e2e-auth/imports.spec.ts`, contratos RPC efetivos, guia, matriz de aceite,
estado atual e este relatório. Assinaturas, grants/RLS, constraints, idempotência,
lock order, compensação S1-D, cartões S2 e todas as correções P2 anteriores
preservados. D1–D7 não foram redefinidos. Sem dependências, lockfile, workflow,
timeouts, merge, push, deploy, migração remota, dados reais ou S4.

### Validação desta correção

Windows 11, Node canônico portátil 24.22.1/undici 7.30.1; apenas stack local com
guardas de projeto/container/rótulo/porta 55422. Testes que compartilham banco/porta
sequenciais. A primeira integral SQL passou 95/95; depois a matriz foi ampliada
para receitas e despesas e a integral foi repetida, com os resultados abaixo.

| Comando / cobertura | Resultado desta revisão |
| --- | --- |
| Novos SQL isolados | 5/5 aprovados após reset |
| Novos E2E isolados | 4/4 Chromium/WebKit, 20,8 s |
| `db:start` / `db:reset` | Aprovados; migrations S0–S3 reaplicadas desde schema vazio |
| `test:sql` | Aprovado; rollback integral S0 |
| `test:db` integral final | **95/95**, sem skips, 79,91 s; matriz final com receitas/despesas; lote máximo de 500 em 17,61 s incluindo prévia/postagem/constraints |
| `db:lint` | Aprovado, sem warnings |
| `db:advisors` | 43 achados, sem bloqueante: 16 definers intencionais, 15 INFO de FKs antigas e 12 INFO de índices sem uso; variação de uso, sem alteração de índices |
| `check` | Lint/tipagem aprovados; domínio **41/41** |
| `web:typecheck` | Aprovado |
| `web:test` | **49/49**, 9,36 s |
| `web:build` | Aprovado |
| `web:e2e` | 17 aprovados e uma captura duplicada WebKit intencionalmente ignorada, 1,2 min |
| `web:local:build` | Aprovado após novo reset; bundle sem chave administrativa |
| `web:e2e:auth` | **82/82**, sem skips, 7,9 min; 22 execuções S3 e 60 regressões anteriores |
| `npm audit` / `npm audit --omit=dev` | Ambos com zero vulnerabilidades |
| `db:stop` | Aprovado; nenhum container do projeto permanece ativo |

Commits específicos de código: `d3688b1` (abertura) e `de33cf2` (janela por linha).
Este complemento e o estado atual consolidados em commit documental após terminar
a validação. Capturas históricas protegidas por backup ignorado; somente artefatos
regenerados pelos testes restaurados, com diff vazio em `docs/evidencias/` contra
`f143f68`. Conferência final: nove arquivos textuais, 39 links locais válidos e
nenhum literal de credencial detectado. Comparação exata da migration comprovou
somente os dois trechos de guarda previstos, com LF; migrations S0–S2, domínio,
contrato D1–D7, dependências, lockfile e workflow inalterados. Sem publicação automática.

Não foi identificado novo risco financeiro nos cenários executados. Uma prévia
pendente que passe a reconhecer abertura pode exigir nova revisão pelo snapshot,
conforme o contrato. Correspondência fraca continua sem provar duplicidade;
não há deduplicação automática nem migração de datas. Revisão humana, novo CI
remoto e publicação autorizada continuam pendentes.

## Revisão P2 — identificadores externos longos e fronteiras D6, 25/10/2026

### Diagnóstico e reprodução

Revisão de `532bd73a8f06d91e959f843c7c7e720fe3acdf84`, árvore inicialmente limpa,
branch `feat/s3-importacao-extratos`, igual ao remoto. Lido o
[comentário completo do P2](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4372576303),
AGENTS, contrato D1–D7/D6, contratos RPC, critérios e testes relacionados.

CSV mapeado e FITID OFX retornavam `problem:null` para identificadores maiores
que 300 caracteres. O banco corretamente recusava essas linhas inclusive em
`ignore`, enquanto a interface só oferecia `exclude` para linhas problemáticas.
No OFX, dois IDs longos iguais com conteúdo divergente ainda causavam falha geral
na análise de colisões, antes da revisão individual. Assim, o usuário não podia
excluir conscientemente a linha e confirmar o restante do arquivo.

Os novos testes de domínio reproduziram **10 falhas e um aprovado** no código
original: IDs longos não eram problemáticos e NUL CSV também passava. Depois,
colocando primeiro o caso de repetição divergente, os quatro perfis OFX falharam
com a exceção geral de colisão. Uma preparação inicial de fixture substituía
`001` também dentro da data; foi corrigida para substituir a tag FITID inteira
antes de registrar a reprodução válida acima. Após a correção, os 11 grupos
novos passaram, cobrindo inclusive 300 emojis (600 unidades UTF-16), ASCII e
acentos combinantes, arquivos isolados/mistos e IDs ausentes.

### Correção e privacidade

Os dois parsers validam o identificador normalizado com contagem de pontos de
código (`[...value].length`), compatível com `char_length` do PostgreSQL UTF-8.
Acima de 300 gera `problem` genérico, sem copiar o ID para mensagem. O valor
original normalizado continua só na revisão em memória, sem truncamento, descarte
automático ou conversão em identidade fraca. Data, valor e descrição já analisados
são preservados. No OFX, apenas identificadores inválidos deixam de participar
do mapa de colisões; IDs válidos divergentes continuam recusados, inclusive
quando outro campo da linha é problemático. Os perfis 102/160/203/230 são cobertos.

O fluxo existente da UI restringe linhas problemáticas a revisão/exclusão e exige
motivo. A serialização de `exclude` agora envia **apenas ordinal, decisão e motivo**,
antes do transporte JSON, além da canonicalização obrigatória existente no banco.
Assim, nenhum ID inválido ou conteúdo bruto da excluída chega ao payload canônico,
recibo, metadados ou fatos financeiros. Prévia permanece sem mutação e a confirmação
das válidas continua atômica. ID de 300 caracteres continua utilizável; em CSV sem
fonte confiável, a identidade continua fraca conforme o contrato.

A revisão preventiva comprovou dois problemas diretamente relacionados:

- CSV com U+0000 em descrição/ID também parecia válido, mas PostgreSQL text/jsonb
  não representa esse caractere. Agora gera problema revisável; envio mínimo da
  excluída evita falhar na decodificação JSONB antes da canonicalização. OFX
  estruturalmente inválido continua recusado integralmente, sem relaxar sua análise.
- `->>` convertia motivos JSON numéricos/objetos/booleanos/arrays em texto. Dois
  grupos SQL novos falharam no código anterior por ausência da rejeição esperada.
  `import_normalize` agora exige `jsonb_typeof(reason)='string'` para ignore/exclude,
  mantendo `btrim` e 1–300 caracteres; 300 emojis são aceitos. Não se alterou a
  validação de identificador externo nem se passou a aceitar IDs longos.

### Revisão dirigida das fronteiras

| Campo | Parser / interface | RPC / persistência e resultado |
| --- | --- | --- |
| Identificador externo | Opcional; trim; 1–300 pontos de código; acima/NUL gera problema, sem truncar | String não vazia até 300 ou null; exclusão remove todo conteúdo; regressões 300/301 e deduplicação |
| Descrição | Trim CSV; composição NAME/MEMO OFX; 0–300 pontos de código; NUL CSV inválido | String obrigatória até 300, vazia permitida; inválidas só excluídas; regressões Unicode, null/número e vazio |
| Data | BR/ISO/OFX estritos, data civil válida, ano 1900–9999 | String ISO, mesma faixa e regra adicional de não futuro na zona financeira; regra temporal de negócio continua no servidor |
| Valor | BigInt em centavos, formato explícito, não zero, módulo até 900000000000000 | Texto inteiro assinado não zero, mesmo teto; números JSON recusados; regressões limite/zero/overflow |
| Motivo | Exigido para ignore/exclude; input maxLength 300 em unidades UTF-16 é subconjunto conservador, sem ampliar limite | String JSON obrigatória, btrim 1–300 pontos de código; sem coerção; outras decisões não carregam motivo |
| Ordinal | Inteiro 1–10000; CSV conserva linha física e OFX enumera transações | Número JSON inteiro no mesmo intervalo, único no lote; string/zero/10001 recusados |

Guardas de recursos continuam: 2 MiB, até 500 linhas de movimentação e 10000
registros físicos; limite de campo 4096 unidades UTF-16 é conservador e anterior
às validações financeiras. Não foi introduzida funcionalidade ou alterada a
semântica financeira para acomodar entradas inválidas. Além dos defeitos acima,
não foi comprovada outra incompatibilidade nesse recorte.

### Regressões e migrations

Novos grupos: 11 no domínio, quatro SQL/API e dois E2E executados em Chromium e
WebKit (quatro execuções). Os E2E leem CSV/OFX pelo worker, detectam problemas,
comprovam que só há revisão/exclusão e que exclusão sem motivo bloqueia a prévia,
excluem com motivo e confirmam uma única despesa válida. Saldo, recibo, histórico
e `request_payload` persistido são conferidos com as credenciais do proprietário
fictício sob RLS; reimportar não duplica. CSV ainda exercita NUL; OFX exercita dois
FITIDs longos iguais com conteúdo divergente, sem falha geral.

A primeira integral Auth terminou **84/86**, com duas falhas WebKit: CSV sem
aviso de ID longo e regra sem abrir confirmação. Os snapshots mostraram a coluna
de ID não aplicada e o texto da regra vazio; o parser não tinha recebido o mapping
esperado. A navegação de `PersonalSpace` focava o título em efeito passivo, podendo
interromper a primeira edição após a pintura. Dois novos testes de componente,
nas rotas de importação e regras, reproduziram deterministicamente o foco roubado
para `page-title`. A mudança para `useLayoutEffect` antecipa somente esse foco,
mantendo os mesmos destinos e condições; ambos passaram. E2E agora também exige
explicitamente os valores preenchidos antes de prosseguir, sem retry automático,
sleep ou timeout maior. A suíte de componentes passa a 51 casos. A execução
integral posterior e seus resultados são registrados abaixo.

SQL/API testa também tentativa direta de prévia/confirmação sem exclusão, nenhum
lote/efeito prévio, ausência de conteúdo bruto na excluída, replay, nova sobreposição
forte válida e recusa de postagem duplicada. `char_length` do banco é comparado
explicitamente com IDs Unicode de 300/301 caracteres.

A única alteração SQL são as duas guardas do tipo do motivo na migration S3
`20261024061811_s3_imports.sql`, ainda exclusiva do PR #13 não incorporado.
É necessário reset **somente do banco descartável local protegido** para quem
já aplicou a versão anterior. Reaplicação integral desde schema vazio foi executada.
Migrations S0–S2, segunda migration S3, contrato aprovado D1–D7, assinaturas RPC,
RLS/grants, constraints financeiras, locks, claims, compensações e idempotência
não foram alterados. As correções P2 anteriores permanecem na regressão integral.

Arquivos desta correção:

- `packages/domain/src/imports.ts` e `packages/domain/tests/imports.test.ts`:
  validação por linha, tratamento seguro de colisões e regressões de fronteira.
- `apps/web/src/features/imports/Imports.tsx` e `apps/web/e2e-auth/imports.spec.ts`:
  envio mínimo de excluídas e comprovação do fluxo completo nos dois motores.
- `apps/web/src/auth/PersonalSpace.tsx` e `apps/web/src/auth/PersonalSpace.test.tsx`:
  foco inicial antes da pintura, com regressão das duas rotas afetadas.
- `supabase/migrations/20261024061811_s3_imports.sql` e
  `supabase/tests/imports.test.mjs`: motivo textual obrigatório e proteção RPC/
  persistência/deduplicação, sem ampliar limite de identificador.
- `docs/GUIA_USO_LOCAL_S3.md`, `docs/S3_CONTRATOS_RPC.md`,
  `docs/S3_CRITERIOS_ACEITE.md`, `docs/ESTADO_ATUAL.md` e este relatório:
  política, matriz de fronteiras, evidências e estado efetivo desta revisão.

### Resultados desta execução

Resultados finais registrados após concluir a regressão completa, sem substituir
as evidências históricas dos complementos anteriores.

Falha operacional intermediária: uma tentativa de `check` foi iniciada enquanto
`npm ci` ainda reinstalava ferramentas e terminou com ESLint não encontrado.
A instalação terminou normalmente (313 pacotes, 49 s, zero vulnerabilidades);
depois `check` completo passou e foi repetido após reforçar as asserções de
colisão válida, novamente 52/52. Nenhum timeout, exceção, assert ou teste foi
relaxado para resolver essa falha de coordenação.

Windows 11, Node portátil canônico **24.22.1**, undici embutido **7.30.1**.
Somente `financeiro-s0-test`, com config/container/rótulo/porta 55422 conferidos
pelas guardas existentes; testes com banco/porta compartilhados sequenciais.

| Comando / cobertura | Resultado desta revisão |
| --- | --- |
| `npm ci --ignore-scripts` | Aprovado; lockfile inalterado, zero vulnerabilidades |
| Novos grupos de domínio isolados | 11/11 após correção |
| Novos SQL/API isolados | 4/4 após reset protegido |
| Novos E2E isolados | 4/4 inicialmente; após corrigir foco, seis casos afetados 6/6, 29,7 s |
| `check` | Lint e tipagem aprovados; domínio **52/52**, inclusive após as últimas alterações |
| `web:typecheck` | Aprovado |
| `web:test` final | **51/51**, 13 arquivos, 8,68 s; inclui os dois testes de foco que falhavam antes |
| `web:build` | Aprovado após correção de foco |
| `db:start` / `db:reset` | Aprovados; migrations S0–S3 aplicadas desde schema vazio; reset adicional antes de Auth |
| `test:sql` | Aprovado, rollback integral da integração S0 |
| `test:db` integral | **99/99**, sem skips, 70,96 s; lote de 500 em 18,27 s incluindo prévia/postagem/constraints |
| `db:lint` | Aprovado, sem warnings |
| `db:advisors` | 43 achados sem bloqueante: 16 definers intencionais, 15 INFO de FKs antigas, 12 INFO de índices sem uso |
| `web:e2e` final | 17 aprovados e uma captura duplicada intencionalmente ignorada, 1,1 min |
| `web:local:build` | Aprovado após novo reset; configuração pública presente e chave administrativa ausente |
| `web:e2e:auth` final | **86/86**, sem skips, 8,1 min; primeira integral 84/86 preservada no diagnóstico e corrigida com regressão própria |
| `npm audit` / `npm audit --omit=dev` | Ambos com zero vulnerabilidades |
| `db:stop` | Aprovado; nenhum container do projeto permanece ativo |

Os quatro conjuntos CI foram reproduzidos **localmente** (`core`, `database`,
`web`, `first-use`). CI remoto deste novo código não foi executado: não houve push.
Capturas históricas protegidas por backup ignorado; 46 PNGs regenerados foram
conferidos e restaurados, com diff vazio contra `532bd73` em `docs/evidencias`.
Revisão React aplicada aos dois componentes alterados: dependências primitivas
do efeito, foco sem busca/atualização de estado no layout e envio mínimo sem nova
persistência ou requisição. Sem pacotes, lockfile, workflow ou timeouts alterados.

Pendências: avaliação humana de usabilidade/acessibilidade e novo CI remoto após
publicação autorizada. Os 43 advisors são informativos/definers revisados já
existentes, não vulnerabilidades npm; não foram removidos ou ignorados testes
para aprovar. Regras contextuais de conta/data/categoria continuam sob autoridade
do servidor. Quem aplicou a migration S3 anterior precisa do reset descartável
local descrito acima; nenhum procedimento remoto foi executado. Sem merge,
deploy, dados financeiros reais ou avanço funcional.

Organização local: `c4ae2ce` isola o reparo de foco e sua regressão; o commit
seguinte reúne a correção de IDs/exclusões, a guarda de motivo, os testes próprios
e esta documentação. Todos os commits anteriores foram preservados. Branch
`feat/s3-importacao-extratos`, sem push/merge; stack encerrada. Conferência final
dos 13 arquivos: 40 links locais válidos, nenhum literal de credencial detectado;
comparação exata da migration confirma somente as duas guardas do tipo do motivo,
com LF, e os demais contratos/configurações protegidos permanecem inalterados.

## Auditoria preventiva e P2 de datas futuras — 26/10/2026

Base `87b77adcc5573531093e6a4527873ffef264453d`, branch S3 igual ao remoto e
árvore inicialmente limpa. Lida a [thread completa](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4373454499),
AGENTS, D1–D7, contratos RPC, critérios e implementação das camadas. O relatório
[AUDITORIA_PREVENTIVA_S3.md](AUDITORIA_PREVENTIVA_S3.md) contém a tabela de cada
suspeita, cenários, severidade, decisões, matriz abaixo/no/acima dos limites e
evidências de segurança/concorrência. Não usar números históricos como resultado novo.

### Defeitos confirmados e recusas intencionais

Seis defeitos reais encontrados: fluxo de exclusão de datas futuras (P2),
ambiguidade entre bruto e novas postagens nos totais (P3), validação de mapping
RPC incompatível com o parser (P3), conferência incompleta de parser/motivo no
recibo (P2), identidade histórica que não protegia um substituto efetivo (P1) e
lote de 500 inviável no timeout vigente da Data API (P2).

| Item | Evidência | Severidade | Decisão | Teste | Resultado |
| --- | --- | --- | --- | --- | --- |
| Datas futuras | CSV e OFX 102 no navegador recusados pelo servidor sem oferecer exclusão; seis grupos SQL sem contexto recuperável | P2 | Manter erro, acrescentar hint autorizado e tornar a linha revisável/excluível | SQL datas/fuso, componente, cinco formatos E2E em dois motores | Falhou antes; direcionados aprovados após correção |
| Totais | Excluir 9900 de duas saídas 1000/9900 mantém 10900 sem indicar bruto | P3 | Separar bruto de receitas/despesas selecionadas; links não criam valores | Componente e E2E com bruto 13400 e seleção 3500 | Reprodução do resumo antigo; regressões aprovadas |
| Prévia mantida | Snapshot com candidata excluída é recusado no banco; review bloqueia preparação na UI | Sem bug financeiro reproduzido | Preservar candidatos, replay incerto e comparação server-side; invalidar após prévia válida ou recusa temporal conhecida | SQL e componentes próprios | Guardas já funcionavam; não contar como bug corrigido |
| Mapping | Cópia temporária exata de `import_normalize` do SHA original aceitou 11 mappings inválidos: quatro enums null, seis índices 64 e header 10000 | P3 | Alinhar tipos/fronteiras de campos fornecidos | SQL mapping, controles válidos nos limites | Falhou antes e passou depois; probe isolado terminou em rollback |
| Recibo | Parser e motivo divergentes não provocavam rejeição na UI | P2 | Conferir conteúdo canônico aprovado, sem presumir sucesso | Dois grupos novos de contrato | Falharam antes e passaram depois |
| Identidade histórica | Observação desfeita + correção com substituto vivo permitia postar o FITID outra vez, também no pagamento S2 | P1 | Proteger descendentes efetivos; permitir só vínculo explícito compatível | SQL S1/S2, duas substituições, neutralização/reimportação; E2E próprio | Duas reproduções falharam por ausência de rejeição; recusas e casos legítimos passaram após correção |
| Limite HTTP de 500 | SQL direto passava, mas duas chamadas HTTP foram canceladas em ~8 s com 57014 e nenhuma gravação. Perfil: 502 validações temporais consumindo ~12,3 s | P2 | Prova privada transacional do nome do fuso; preservar validação de dono/dia a cada operação, sem elevar timeout | HTTP máximo/replay/ledger; cache LF/CRLF, permissões, fuso/dono/dia e concorrência | Falhou antes; após correção, 500 + COMMIT em ~1,3–2,3 s nos testes direcionados |

Não reproduzidos como defeitos: igualdade estrita para link, distinct obrigatório
na janela ±3, recusa de ±4 como candidato, Pix legítimos repetidos, conflito de ID
forte divergente, abertura neutralizada inelegível, RLS A/B/anon, rollback no COMMIT,
replay e dependências de undo. Esses comportamentos continuam na regressão integral.

### Solução e invariantes

`snapshot.as_of/timezone` pode estar antigo. A data civil não é convertida nem
comparada ao relógio do computador para autorizar dinheiro. O servidor continua
chamando a função temporal S1 com o mesmo contrato e um fast path privado de
existência do nome do fuso descrito abaixo; uma recusa futura mantém SQLSTATE 22023
e `INVALID_INPUT` e acrescenta apenas versão/código, espaço/conta autorizados,
fuso/dia financeiro e ordinais em hint fechado. Conta alheia não recebe hint.
Nenhum identificador/descrição bruta entra nessa resposta. A UI restringe essas
linhas a review/exclude e exige motivo; somente ordinal/decisão/motivo é enviado
e persistido na excluída. Nova consulta revalida a linha devolvida explicitamente
a review, sem apagar decisões de outras linhas. Confirmar revalida sob os locks;
erro temporal invalida a revisão, sem sucesso presumido. Replay concluído continua
antes de exigir estado temporal atual. CSV E2E também perde a resposta após COMMIT
e recupera o mesmo pedido sem segunda postagem.

O helper novo privado invoker `import_identity_entries` consulta descendentes
S1-D/S2 no mesmo espaço. Não escolhe automaticamente um substituto, não altera
RPCs financeiras, não converte pagamento em despesa e não segue cadeia para
trocar a decisão recebida. A criação com FITID associado a fato ainda efetivo
é recusada mesmo com distinct. Link a descendente requer seleção explícita e
continua exigindo conta/data/sinal/valor exatos e conteúdo bancário compatível.
Neutralizar toda a cadeia e desativar observações permite reimportação legítima
como previsto por D5. Identidade fraca e Pix distintos não recebem chave única nova.

A suspeita de snapshot foi testada diretamente no banco e na UI. Manter candidatos
após escolher natureza/categoria não é autorização financeira; o snapshot é
revalidado. Excluir uma candidata por chamada direta muda o snapshot e falha sem
nova consulta. Uma inválida devolvida a review não passa pela preparação da UI.
Falha de leitura conserva o pedido eventualmente incerto para replay integral;
somente uma nova prévia válida ou recusa temporal conhecida invalida a revisão.

### Reproduções e falhas intermediárias

Primeira rodada dos nove grupos SQL de auditoria: sete falhas (seis por ausência
do novo contexto temporal e uma por mapping aceito) e dois aprovados (snapshot e
fronteiras JSON/2 MiB). CSV e OFX 102 falharam em E2E original pela ausência do
fluxo de exclusão; parsers continuavam exibindo a linha como válida. Testes de
recibo também falharam por aceitar divergência. As duas reproduções financeiras
falharam antes da mudança da guarda por não recusar segunda contabilização.
Após corrigir e ampliar casos legítimos, os 16 grupos SQL isolados passaram.
E2E direcionado futuro: 10/10, 37 s; identidade histórica: 2/2, 14,1 s.

Preparação de testes corrigida: matcher singular de alertas na UI apontava dois
alertas e o teste usava a opção Playwright `exact` numa chamada Testing Library;
a tipagem detectou quatro ocorrências. Consultas ficaram específicas e o matcher
usa correspondência textual exata padrão. Nenhuma exceção, assert ou timeout foi
suprimido. O changelog Markdown não abriu no leitor web por Content-Type; a
consulta oficial foi concluída via fetch HTTP 200, sem atualizar dependências.

Um teste preventivo adicional detectou uma regressão intermediária da própria
implementação: descartar revisão/pedido no início da consulta perdia o UUID de
replay quando confirmação e consulta tinham falhas de rede sucessivas. A mudança
foi retirada. O teste exige reenviar exatamente o mesmo pedido integral; falhou
antes dessa retirada e passou depois. Não é um defeito adicional do SHA original.

### Limite de 500: prova pelo HTTP, não somente por conexão SQL

Mesmo depois de uma integral verde 54/59/115/98, a investigação do limite máximo
pelo HTTP encontrou uma falha real adicional. Dois pedidos integrais idênticos
foram cancelados pelo servidor em 8012/8022 ms, status 500/código 57014. Não houve
lote/recibo nem saldo parcial. A regressão permanente também falhou antes da
correção. Perfil transacional: `validate_operation_date`, 502 chamadas, 12323,99 ms
de tempo próprio; o custo era enumerar o catálogo de fusos repetidamente.

Nova migration aditiva `20261026010000_s3_date_validation_cache.sql`: prova
privada unlogged por xid8/espaço/nome de fuso, preparada somente na confirmação
S3 que criará dinheiro, depois da revisão e dos locks. O helper S1 é otimizado
em runtime, mantendo assinatura, STABLE, search_path, ACL e as regras de dono,
fuso e data atual do servidor. A prova só evita repetir a validação do nome no
catálogo. Não guarda proprietário, dia, data da linha, valores ou arquivo; GUCs
e objetos temporários não a forjam. Sem prova, S1 segue a consulta original.
Trocar fuso/dono ou pedir data futura continua revalidado; prévia não grava prova.
Limpeza com SKIP LOCKED não remove nem aguarda provas de transações ativas.

O contrato original S1 é verificado por metadados e fingerprint do corpo
normalizado LF/CRLF antes da otimização. Definição, volatilidade ou definer
inesperados abortam a migration. Arquivos históricos S0–S2 não são editados.
O limite do servidor observado (~8 s) e o prazo cliente de 15 s não mudaram.
Testes direcionados após correção: seis aprovados; HTTP 500 + COMMIT em
2341 ms e 1268 ms, replay, 500 eventos/1000 partidas e saldo textual exato.
Uma preparação SQL de teste usava alias reservado `day`; corrigida para
`financial_day`, sem mudança de produto ou timeout. A integral é repetida após
essa otimização; resultados abaixo são os efetivamente medidos na rodada final.

A primeira repetição integral passou 121/121 testes de banco, mas parou nos
advisors: a nova tabela privada tinha RLS sem política explícita
(`rls_enabled_no_policy`). Embora os privilégios dos clientes já estivessem
revogados, o verificador exige tratar o achado. Foi acrescentada política
restritiva `FOR ALL` de negação para anon/authenticated, sem ampliar acesso nem
alterar o filtro dos advisors. A rodada integral foi reiniciada após a correção.

Quatro cenários novos de concorrência usam duas conexões e espera observada em
`pg_stat_activity`, não sleeps para pressupor ordenação: correção/categoria antes
da importação causam conflito de revisão; importação antes preserva o vínculo e
a operação posterior mantém trilha. Desfazer esse vínculo só desativa metadata.
Nenhum deadlock ou alteração financeira adicional foi reproduzido nessas ordens.

Inspeção local de logs: `log_statement=ddl`, parâmetros de erro com comprimento
0, `pgaudit.log=none` e `pgaudit.log_parameter=off`. Código novo não adiciona logs,
storage financeiro ou artefatos Auth. Isso não é uma garantia sobre toda possível
configuração externa; nenhuma infraestrutura hospedada foi consultada.

### Migrations, contratos e limitações

Uma migration S3 ainda exclusiva do PR foi ajustada: hint de recusa temporal,
tipos/limites do mapping, helper privado de identidade histórica e sua guarda/
revogação explícita, além da chamada à preparação da prova privada. A migration
aditiva de cache acima completa a otimização; ambas precisam estar aplicadas.
Necessário reset protegido do banco descartável para quem
aplicou a versão antiga. Instalação desde schema vazio integra a validação abaixo.
Constraints/tabelas financeiras, RLS/grants públicos, assinaturas RPC, compensações,
locks e arquivos de migrations S0–S2 permanecem preservados; D1–D7 não mudou.
O helper temporal S1 recebe apenas a otimização contratualmente equivalente em
runtime pela migration nova. Domínio/parser e
worker de produção não foram modificados: classificação temporal depende do RPC.
Os testes de domínio ganharam a matriz de fronteiras, sem introduzir relógio local.

Limites: testes não provam todas as ordens concorrentes imagináveis. Virada de dia
foi coberta por contextos sucessivos na UI e pelas datas reais do servidor entre
fusos financeiros opostos, sem alterar relógio do sistema ou funções S1. Sem
identidade forte não há garantia de deduplicação perfeita de CSV/manual indistinguível.
Avaliação humana, formatos bancários não homologados e novo CI remoto continuam
pendentes. Não registrar essas limitações como bugs corrigidos.

### Validação integral desta rodada

Node portátil canônico 24.22.1 / undici 7.30.1; somente stack descartável protegida,
com projeto/container/rótulo e porta 55422 verificados pelos scripts. Execução
sequencial das suítes que compartilham banco/portas; capturas históricas em backup.

| Comando / conjunto | Resultado efetivo |
| --- | --- |
| `npm ci --ignore-scripts` | Aprovado, 313 pacotes; lockfile inalterado |
| `check` | Lint/tipagem aprovados; domínio **54/54** |
| `web:typecheck` | Aprovado |
| `web:test` | **59/59**, 14 arquivos, 7,08 s |
| `web:build` | Aprovado |
| `db:start` / `db:reset` | Aprovados; S0–S3 reaplicadas desde schema vazio |
| `test:sql` | Aprovado, rollback da integração S0 |
| `test:db` | **121/121**, sem skips, 68,16 s; HTTP de 500 + COMMIT em 5342 ms |
| `db:lint` | Aprovado, sem warnings |
| `db:advisors` | Aprovado: 44 achados sem bloqueante, detalhados abaixo |
| `web:e2e` | **17 aprovados**, 50,6 s; uma captura duplicada intencionalmente ignorada |
| `web:local:build` / bundle | Aprovado; configuração pública presente e chave administrativa ausente |
| `web:e2e:auth` | **98/98**, 7,8 min; Chromium 49/49 e WebKit 49/49, sem skips |
| Auditorias npm completa/produção | Ambas aprovadas, **zero vulnerabilidades** |
| Comparação de migrations/contratos | Aprovada; arquivos S0–S2, D1–D7, dependências, workflow, parser e worker de produção preservados |
| `db:stop` | Aprovado; nenhum container ativo do projeto descartável |

Advisors: 16 WARN de execução autenticada dos definers públicos explicitamente
revisados pelo filtro existente, 15 INFO de FKs sem índice e 13 INFO de índices
não utilizados na amostra. Todos os índices indicados já existiam; não há novo
achado da tabela privada. A contagem de uso varia com a amostra/estatísticas;
não foram removidos índices nem ampliadas exceções para aprovar esta rodada.

Capturas históricas preservadas: somente PNGs regeneradas pelas suítes foram
restauradas ao SHA inicial, conferindo diff vazio em `docs/evidencias`. Código,
testes e documentos desta rodada permanecem no diff; nenhum artefato Auth ou
credencial integra os commits. Verificação final de texto: 18 arquivos, links
locais resolvidos e nenhum literal de chave administrativa/JWT novo.

### Encaminhamento do PR #13

Recomendado para nova revisão técnica após publicar estes commits com autorização
e executar o CI no novo SHA. Os quatro conjuntos locais correspondentes ao CI
foram executados sequencialmente; isso não é aprovação do workflow remoto ainda
não executado. Nenhum push, merge, deploy ou operação remota de banco realizado.
Riscos residuais limitados à cobertura finita descrita acima; nenhuma hipótese
de dinheiro/isolamento sem reprodução foi declarada corrigida. Checklist humano
permanece pendente. Branch de implementação mantida, com commits locais separados
por backend/regressões, interface/E2E e documentação.

## P2 de claim ativo e auditoria da cadeia — 26/10/2026

Base `4d60211c6ab7301de7ec4f81d61e9f85f8582a91`, branch
`feat/s3-importacao-extratos`, árvore inicialmente limpa e sincronizada. PR #13
consultado: aberto, não incorporado, head igual à base acima, main `90af98e`.
Thread não resolvida `PRRT_kwDOVJ8_Gc6wQ-aP`, comentário
[4377399524](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4377399524),
“Allow explicit reconciliation to a corrected strong-identity entry”. Nenhuma
thread foi respondida/resolvida automaticamente e nenhuma operação remota de banco.

### Causa e reprodução anterior à correção

Três P2 confirmados: reconciliação de claim ativo corrigido, timeout de undo
com 500 criações e snapshot de identidades dependente do plano de consulta. As outras
hipóteses não comprovaram defeito independente nesta rodada.
A matriz anterior exercitava claim inativo depois de desfazer a observação OFX.
Faltava combinar claim **ativo** de uma despesa importada com original corrigido.
As três barreiras foram reproduzidas, não inferidas apenas do código:

1. Novo `imports-chain.test.mjs`: abertura 100000 centavos; importar despesa
   5000 com fonte/FITID; COMMIT; corrigir com substituto compatível; COMMIT;
   criar outra despesa com distinct recusado; link explícito ao substituto falha
   `55000/IMPORT_IDENTITY_CONFLICT`. O teste positivo falhou na base original.
2. Prova transacional isolada: retirar apenas a condição de decisão permite
   avançar, mas falha `23505` em `import_claims_identity_idx` ao criar o claim.
3. Prova isolada sem inserir claim do link: RPC retorna, porém o **COMMIT** falha
   `23514/IMPORT_INTEGRITY_ERROR`. As definições temporárias foram revertidas e
   conferidas iguais à original após rollback; nenhum índice/trigger foi removido.

Não basta permitir link nem transformar link em duplicate. O modelo precisa
representar a nova reconciliação explicitamente e preservar sua projeção única.

### Solução, autoria e unicidade

Na primeira migration S3, adicionar `import_claim_reconciliations`: evento
imutável contendo espaço, linha nova, linha/claim anterior, autor e instante.
FKs compostas impedem referências entre espaços; índices cobrem as novas FKs;
RLS e SELECT somente do proprietário, nenhum DML da API. `import_rows` continua
imutável e mantém a decisão `link` e o alvo explicitamente selecionado.

Confirmar exige que o alvo seja descendente comprovado S1-D/S2, efetivo, com
mesma conta/data/valor assinado; conteúdo bancário canônico deve continuar igual.
Original/lançamentos/correções/autoria não são reescritos. O claim anterior
preserva todos os campos históricos e só muda `active` de true para false sob
evidência da reconciliação. O novo link possui seu próprio claim ativo. Os índices
únicos originais por identidade e por partida/fonte ficam literalmente iguais;
uma nova UNIQUE `(space_id,row_id)` apenas suporta a FK composta do evento.

`guard_import_claim` continua unidirecional e agora aceita essa evidência além
do undo. `require_import_integrity` reconhece a projeção histórica supersedida.
Novos triggers diferidos `claim_integrity` e `reconciliation_integrity` conferem
claim/linha/lote/fonte/canon bancário/estado e relação de descendência no COMMIT.
Testes com claim ausente e fonte adulterada falham no COMMIT e revertem lote,
evento e desativação anterior. Não há bypass por GUC ou flag de cliente.

O helper de cadeia foi dividido: `import_entry_lineage` mantém as mesmas arestas
S1-D/S2 e UNION defensivo, enquanto `import_identity_entries` filtra efetivos.
`import_entry_effective` e `import_candidates` não mudaram. Não seguir cadeia na
confirmação: `entry_id` recebido deve ser um alvo elegível escolhido na revisão.
Descendente distinto exige `link`; duplicate só observa o alvo atual já efetivo.
Repetições reutilizam claim e não criam transições redundantes.

Prévia acrescenta `corrected` e `effective_entry_ids` por identidade ativa,
sempre no espaço autorizado. UI apresenta original/cadeia, filtra os candidatos
compatíveis e explica falta de alvo. Não oferece criar/duplicate para substituir
um original corrigido. Uma escolha tornada inválida não prepara confirmação;
mudança concorrente de cadeia/snapshot é revalidada sob os locks existentes.
Recibo/histórico acrescentam `reconciled_from_entry_id` nullable; frontend valida
origem e destino e permite consultar o histórico. Nenhuma assinatura RPC mudou.

### Desfazer, replay e matriz independente

Desfazer a reconciliação desativa só o claim que o lote criou. Não reativa o
anterior, compensa o substituto ou cancela a correção. Histórico inativo continua
protegendo fatos efetivos contra nova postagem. Dependentes incluem transições
e observações posteriores; desfazer em ordem inversa. O UPDATE de undo alcança
somente claims ativos, preservando a guarda que recusa desativação redundante.
Importação criadora posteriormente corrigida continua impedida de undo financeiro.
Replays preservam UUID, payload integral, alvo e origem mesmo após novas mudanças.

O arquivo novo usa COMMIT real por fase. Matriz: claim ativo/inativo; original
efetivo/corrigido/neutralizado; três substituições; despesa/receita/abertura/
transferência (duas contas)/pagamento S2; alvo arbitrário, conteúdo divergente,
conta/data/valor/sinal incompatíveis e correção posterior compatível; fontes
distintas; repetições; undo inverso; reimportação explícita; recibo antigo;
RLS A/B/anon, helpers privados, imutabilidade e rollback no COMMIT.

Dez cenários novos de concorrência: correção, reclassificação, undo, arquivo e
outro link, antes/depois da reconciliação. Duas conexões, espera de lock observada
em pg_stat_activity, COMMIT e conflito/aceitação apropriados, sem deadlock
reproduzido. Os locks e sua ordem não foram alterados. Ciclos/ramificações não são
estados criáveis pelas RPCs aprovadas: IDs de substitutos novos, originais únicos
e histórico imutável; UNION também termina defensivamente em repetição.

Seis E2E próprios passaram nos dois motores: despesa importada, transferência e
pagamento S2, escolha explícita, origem no recibo, histórico e undo sem dinheiro.
O caso despesa aborta HTTP depois do COMMIT e recupera o mesmo pedido por replay.
O HTTP de 500 linhas conserva o caso CSV original e agora verifica também 500
primeiras observações fortes e 500 sobrepostas, sem novos eventos financeiros.

Falhas intermediárias registradas: alias SQL `u` introduzido no undo colidia com
variável PL/pgSQL e foi renomeado; um teste enviava distinct em decisões que não
o aceitam e passou a construir os payloads corretamente, mantendo a recusa do
servidor. A primeira integral teve 146/147: somente a lista fechada de tabelas do
catálogo precisava incluir a nova tabela. Foi adicionada mantendo a igualdade
exata e todas as assertivas de RLS/search_path/grants. Nenhuma exceção, teste ou
timeout foi suprimido. Primeira matriz direcionada: 29/29, incluindo o HTTP; E2E
direcionado 6/6, 29,6 s. São evidências próprias, não resultados do CI anterior.

A revisão do modelo após a primeira integral verde (149/149 e Auth 104/104)
encontrou uma lacuna intermediária: observação anterior à correção permanecia
ativa, mas a dependência era filtrada por `claim.active`, agora falso por
supersessão. Novo teste falhou por ausência da recusa após desfazer o link ao
substituto. A consulta de dependências passou a considerar o claim histórico,
sem exigir flag ativa. O teste então passou; desfazer primeiro a observação antiga
libera o predecessor sem afetar o descendente. Não é outro defeito da base antiga.

### Achado adicional: desfazer financeiro de 500 pelo HTTP

Não bastou medir confirmação e observações. O teste HTTP agora desfaz os dois
lotes de observações em ordem inversa e depois as 500 criações. O último pedido
falhou duas vezes com status 500/código 57014; a segunda medida foi **8009 ms**.
As assertivas confirmaram rollback: saldo 450000000000000000 e 500 eventos,
sem inversões parciais. A exigência de status 200 continuou falhando.

O caminho já existia em `4d60211`: undo chama `correct_personal_movement` por
criação, que valida data/fuso, mas só confirm preparava a prova transacional de
nome de fuso. A prova de outra transação não pode ser reutilizada. A correção
mínima prepara a mesma prova no undo financeiro, após validar locks/dependências.
Nenhum helper temporal, migration de cache, regra financeira ou timeout mudou.
Prévia e undo de metadados não preparam prova. O teste exige COMMIT das 500
inversões, saldo zero, replay de undo sem inversão nova e replay da confirmação
original com recibo antigo/undone true. A integral foi repetida após os dois ajustes.
Matriz direcionada ampliada: **30/30**, incluindo a dependência histórica e o
desfazer máximo. Undo de 500 após correção: status 200, 1181 ms no direcionado;
as duas falhas anteriores e o rollback não foram omitidos.

Na segunda integral, banco 150/150 e demo 17 passaram, mas Auth terminou em
**103 aprovados / 1 falha**, 10,8 min. Caso antigo WebKit
`first-use.spec.ts:186`, “leitura integral e navegação nos viewports restantes”:
timeout global de 90000 ms em locator.click do link Ajustes da navegação principal,
esperando visível/habilitado/estável. O DOM reconhecia o link. Não foi uma recusa
RPC de importação; a causa do timeout não foi estabelecida. CSS/breakpoint e o
teste não mudaram nesta tarefa. O mesmo caso havia passado em 10,3 s na primeira
integral; três execuções isoladas posteriores passaram em 13,0/12,8/12,0 s.
Nenhum force, timeout maior, exceção suprimida ou mudança especulativa de layout
foi aplicado. Reset protegido e build autenticado foram repetidos para nova
execução integral de ambos os motores. A falha permanece registrada como risco
de execução não reproduzido nos direcionados, não como bug corrigido.

### Validação integral final e limites

Node efetivo 24.22.1, undici embutido 7.30.1. Scripts conferiram projeto/container/
rótulo `financeiro-s0-test` e porta 55422 antes dos resets locais. Execução
sequencial dos recursos compartilhados; capturas históricas protegidas em backup.

| Comando / conjunto | Resultado desta rodada |
| --- | --- |
| `npm ci --ignore-scripts` | Aprovado, 313 pacotes, cerca de 1 min; lockfile intacto |
| `npm run check` | Lint/tipagem aprovados; domínio 54/54 |
| `web:typecheck` | Aprovado |
| `web:test` | 61/61, 14 arquivos, 12,22 s |
| `web:build` | Aprovado |
| `db:start` e `db:reset` | Aprovados; S0–S3 desde banco vazio |
| `test:sql` | Aprovado, integração SQL S0 |
| `test:db` | 151/151, 135,02 s, sem skips; RLS, API, snapshots entre planos e concorrência incluídos |
| HTTP real de 500 + COMMIT | Criação 3847 ms; primeira observação forte 5168 ms; sobreposição 5685 ms; undo financeiro 5335 ms; limites inalterados |
| `db:lint` | Aprovado, sem warnings |
| `db:advisors` | 43 achados, nenhum bloqueante: 16 WARN de definers intencionais, 15 INFO de FKs históricas e 12 INFO de índices sem uso na amostra |
| `web:e2e` | 17 aprovados, 1,4 min; uma captura duplicada historicamente ignorada |
| `web:local:build` / bundle | Aprovado; configuração pública presente, chave administrativa ausente |
| `web:e2e:auth` | Final 104/104, 9,7 min, Chromium 52/52 e WebKit 52/52; anteriores 103/104, diagnóstico 3/3 e repetição 104/104 preservados |
| Auditorias npm completa/produção | Repetidas após todos os ajustes: ambas com zero vulnerabilidades |
| Diff de migrations/contratos | S0–S2, regras S3, cache de datas, D1–D7 e assinaturas preservados |
| Capturas / `db:stop` | Capturas históricas preservadas, diff vazio; stack encerrada e nenhum container ativo do projeto |

Os 15 achados de FK não são da tabela nova: todas as novas FKs têm índices.
O filtro dos advisors ficou intacto; contagem de índices sem uso depende das
estatísticas do banco descartável e não justificou remoção de índices.
O INFO novo `import_claim_reconciliations_author_idx` indica ausência de uso na
amostra, não erro de integridade: ele cobre a FK de autoria e foi preservado.
As latências máximas variaram entre rodadas; a criação de 500 chegou a 7985 ms
na segunda integral, com status 200 e COMMIT, sem alterar deadlines. O novo CI
precisa executar o mesmo limite no SHA publicado; não se promete margem temporal
idêntica em qualquer carga/hardware nem se classifica variação isolada como bug.

Arquivos de produção: primeira migration S3, `Imports.tsx` e `imports/contracts.ts`.
Testes: novo `imports-chain.test.mjs`, catálogo de `foundation.test.mjs`, HTTP de
limite, componentes/contratos e E2E de imports. Documentação: este relatório,
auditoria, critérios, contratos RPC, guia S3, índice e estado atual.

Migration de cache de datas foi comparada e permanece intacta. Suas guardas de
contrato, LF/CRLF, privacidade, revalidação S1/S2 e limpeza concorrente voltaram a
passar. Nenhum helper temporal foi alterado nesta rodada. Somente a primeira
migration S3 ainda exclusiva do PR foi ajustada: reset protegido obrigatório
para bancos locais com versão anterior. Nenhuma migration/garantia S0–S2 ou
decisão D1–D7 foi reescrita.

Limites: cenários concorrentes finitos não provam toda intercalação imaginável.
Neutralização sem substituto não é um fato efetivo elegível para D2; claim ainda
ativo não autoriza repostagem. Reabrir uma correção sem descendente por um fluxo
novo exigiria decisão financeira separada; não foi implementado. Ausência de
identidade forte não permite deduplicação universal. Avaliação humana e CI remoto
no SHA publicado permanecem pendentes; não foram declarados aprovados por esta
execução local. Hipóteses descartadas e evidências na nova seção da auditoria.

### Achado adicional: snapshot dependia da ordem do plano SQL

A verificação final entre duas conexões variou somente os planos locais de leitura
(índice versus sequencial), mantendo o mesmo espaço, payload e dados. A coleção
de identidades saiu nas permutações de ordinais `[3,1,4,0,2]` e `[0,1,2,3,4]`.
Depois de ordenar apenas para comparação, os snapshots eram integralmente iguais;
sem ordenar, a confirmação rejeitou a observação legítima com
`55000/IMPORT_REVIEW_CONFLICT`. Nenhum candidato/claim/valor havia mudado.

A causa é `jsonb_agg` de identidades sem ORDER BY. A definição exata da prévia
do SHA `4d60211` foi exercitada em funções temporárias isoladas, nas duas
conexões: reproduziu as mesmas permutações. Nenhuma função pública foi substituída
por essa prova. Regressão permanente `S3 snapshot: planos de consulta distintos...`
falhou antes da correção por snapshots diferentes e passou após acrescentar
`ORDER BY c.external_id,c.row_id` à agregação. A confirmação cruzando os planos
também executou COMMIT, sem dinheiro adicional. O teste usa o mesmo teto local
de 8 s, sem mudar configuração persistente do servidor ou índices.

Correção restrita à ordenação dessa coleção de metadados. A comparação integral
de snapshots não foi retirada; mudanças financeiras reais continuam exigindo
revisão. Nenhum campo/ID foi normalizado ou descartado e não há query truncada.
A integral foi repetida após esse último ajuste; contagens finais na tabela acima.
O teste de navegação WebKit anteriormente falho passou em 12,0 s nessa última
integral. A ocorrência isolada de timeout continua documentada com causa
inconclusiva; não foi contada como bug corrigido nem ocultada pelo resultado final.

Comparação final: 16 arquivos de texto diretamente afetados; nenhum literal novo
de credencial/JWT, links locais válidos e diff de whitespace limpo. PNGs geradas
pelas suítes foram restauradas ao SHA inicial, mantendo diff vazio em evidências.
Nenhum trace/vídeo/storageState Auth integra os commits.

Parecer: pronto para nova revisão técnica após publicação autorizada e novo CI
remoto sobre estes commits. Os quatro conjuntos locais correspondentes ao CI
passaram; isso não substitui o workflow remoto nem o checklist humano. Alterações
organizadas em commits locais de backend/regressões, interface/E2E, determinismo
do snapshot e documentação.
Branch mantida, sem push, merge, deploy ou operação em banco remoto.

## Revisão de decodificação OFX e auditoria de parsing — 26/10/2026

Base `2b53b6a15d2a61f22b1f26a8d80516cd6abcb5c8`, branch
`feat/s3-importacao-extratos`, inicialmente limpa e sincronizada. Histórico
preservado; somente commits locais novos. Node efetivo 24.22.1 / undici integrado
7.30.1. O [comentário P2](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4379554055)
foi lido integralmente antes de editar. D1–D7, parser/fixtures, worker/UI,
normalização SQL e a cadeia de claims/reconciliações foram inspecionados.

### Causa, reprodução e solução

`field()` substituía entidades nomeadas e depois referências numéricas. Assim,
`1` e `&#49;` corretamente representavam `1`, mas `&amp;#49;` e `&amp;#x31;`
eram indevidamente reinterpretados como o mesmo `1`, em vez dos literais
`&#49;` e `&#x31;`. Isso marcava duas movimentações legítimas como repetição.
O parser completo também aceitava falso BRL/CHECKING/status zero e gerava fontes
iguais a partir de BANKID/ACCTID distintos. São efeitos do mesmo P2, não três
defeitos independentes adicionais.

A substituição central agora ocorre **uma vez por token textual original**,
com uma expressão que reúne as cinco entidades nomeadas e referências decimais/
hexadecimais. O texto resultante nunca volta ao decodificador; `field()` só
verifica estrutura/cardinalidade e aplica o trim existente. Caracteres gerados
por `&lt;` não viram tags; não há DTD, acesso externo ou interpretador XML genérico.

Foram comprovados e corrigidos **cinco P2 adicionais**, totalizando seis:

1. Espaços codificados eram removidos diferentemente dos literais, alterando
   FITID/fonte: a regra periférica existente agora opera após a interpretação.
2. Tags dentro de campos textuais eram silenciosamente ignoradas: são recusadas.
3. Caracteres proibidos pelo XML e referências numéricas SGML malformadas eram
   aceitos: validação de Unicode/gramática sem banir escalares XML válidos.
4. Fins de linha XML equivalentes produziam conteúdos distintos: CRLF/CR bruto
   vira LF antes das referências; `&#13;` interno e o comportamento SGML permanecem.
5. `TRNAMT` reutilizava sintaxe CSV: `-1,234` virava −123400 centavos e símbolos/
   milhares eram aceitos. A guarda lexical OFX recusa a linha para exclusão,
   preservando centavos/sinais dos valores homologados. Não se adicionou vírgula
   decimal OFX nem se mudou o parser CSV.

A [matriz de auditoria](AUDITORIA_PREVENTIVA_S3.md#complemento-de-decodificação-ofx)
registra evidência, severidade, solução, regressão e risco de cada hipótese.
Os [formatos e as fronteiras](S3_CONTRATOS_RPC.md) foram detalhados sem mudar D1–D7.

### Prova anterior e novos cenários completos

Cópia isolada do parser do SHA base, carregada com os mesmos testes novos:
**28 testes de domínio: 23 falhas/5 aprovações; integração: 2 falhas/1 aprovação**.
As duas falhas de integração são o bloqueio da segunda linha legítima pelo parser,
antes de qualquer nova postagem. Probes separados confirmaram a aceitação indevida
de todos os campos de controle e dos campos com tags/Unicode inválido.
No código corrigido, os 28 testes novos e o grupo inicial de três integrações
passaram. A ampliação final passou 4/4, incluindo identidade escapada na cadeia
S1-D e em pagamento S2 substituído, com claim ativo, reconciliação auditável,
desfazer só do vínculo e proteção histórica inativa contra `distinct:true`.

Integração XML 203/230: interpretar dois FITIDs distintos, confirmar duas despesas
legítimas, COMMIT, conferir claims `1`/`&#49;` separados, saldo 90000 a partir de
100000, sobreposição com representações equivalentes sem novo dinheiro, colisão
de conteúdo recusada, replay, desfazer observação, desfazer criações, histórico
preservado, saldo 100000, reimportação explícita e nova geração válida. A terceira
integração comprova exclusão mínima e recusa server-side de ID longo sem exclusão.

Cinco novos cenários E2E executam o worker real em Chromium/WebKit: dois perfis
com identidade/equivalência/fontes e desfazer; recusa de campos de controle,
Unicode e estrutura antes de qualquer RPC financeira; dois perfis com ID longo
decodificado e valor ambíguo, exclusão motivada e confirmação somente do restante.
Prévia não grava; payload/recibo das excluídas não contêm o conteúdo bruto.

### Falhas intermediárias preservadas

- Primeiro `db:start` falhou porque o Docker Desktop estava fechado. Destino
  conferido pelos scripts; iniciado Docker Desktop local, `db:start` e reset
  protegido passaram. Nenhuma chamada a banco remoto.
- Primeira execução de lint recusou regex com caracteres de controle. O código
  passou a conferir pontos de código explicitamente; nenhuma regra ESLint foi
  desativada. A integral posterior inclui lint/tipagem aprovados.
- Primeiro E2E novo: 8/10; dois casos aguardaram “Confirmar desfazer” após a guarda
  correta recusar dependência. O teste assumia erroneamente ordem cronológica em
  uma lista ordenada por UUID e selecionava o lote original antes da observação.
  Corrigida a identificação por ID/decisão, reforçando a asserção de duplicatas.
  Não é falha da guarda financeira nem o timeout de navegação WebKit histórico.
  Rodada direcionada seguinte: 10/10 em 41,2 s, sem mudar timeout/assertivas do
  produto. O teste final também verifica fontes equivalentes e distintas no worker.

### Hipóteses descartadas e limites

Uma referência suportada não expande menos de 300 caracteres em mais de 300
pontos de código; cada referência produz um escalar. O comprimento combinado de
NAME/MEMO e o limite pós-decodificação já eram validados. Mantidos FITID ausente,
Unicode não normalizado, IDs com caixa/zeros distintos e a separação de SGML/XML.
CSV não passa a interpretar entidades. Nenhum novo defeito de SQL/RLS/claims,
reconciliação, correção ou desfazer foi demonstrado nesta auditoria; a regressão
integral conserva seus casos, inclusive COMMIT/concorrência e limites HTTP.

Nenhuma migration S0–S3, constraint, índice, trigger, assinatura RPC, contrato
financeiro, dependência, lockfile ou timeout foi alterado. O reset descartável
foi usado para testar instalação limpa, não por uma nova exigência de schema.
Não há remapeamento retroativo de claims de um parser defeituoso; bancos locais
anteriores com esses casos fictícios exigem revisão explícita. Sem dado real,
push, merge, deploy, projeto hospedado ou S4.

### Resultados efetivos desta rodada

Suítes que compartilham banco/portas executadas sequencialmente. Os quatro
conjuntos locais correspondentes ao CI foram exercitados; **não houve CI remoto**.
A primeira integral teve 154 testes de banco; após ampliar a composição parser +
correção S1/S2, a suíte SQL/API completa foi repetida com 155, sem mudar produção.

| Comando/verificação | Resultado atual |
| --- | --- |
| `npm ci --ignore-scripts` | Aprovado, 313 pacotes instalados; lockfile inalterado |
| `npm run check` | Aprovado: ESLint, tipagem de domínio e **82/82** testes, sendo 28 novos |
| `npm run lint` após ampliação da integração | Aprovado, sem supressão de regras |
| `npm run web:typecheck` | Aprovado |
| `npm run web:test` | **61/61**, 14 arquivos |
| `npm run web:build` | Aprovado |
| `npm run db:start` / `npm run db:reset` | Aprovados após iniciar Docker Desktop; destino validado `financeiro-s0-test`, porta 55422; migrations S0–S3 reaplicadas integralmente |
| `npm run test:sql` | S0 original aprovado com `ON_ERROR_STOP`; rollback previsto da fixture |
| Integração OFX nova isolada, após ampliação | **4/4**, COMMIT real, incluindo S1-D/S2 e histórico inativo |
| `npm run test:db` final | **155/155**, zero falhas/skip; inclui SQL/API, RLS, concorrência, cache de datas, cadeia de claims, constraints diferidas e CRLF/LF S2 |
| `npm run db:lint` | Aprovado |
| `npm run db:advisors` | 43 achados conhecidos, nenhum bloqueante: 15 FKs sem índice, 12 índices sem uso e 16 funções definer estreitas autorizadas pela allowlist existente; nenhum achado novo/schema alterado |
| `npm run web:e2e` | **17 aprovados**, uma captura duplicada intencionalmente ignorada; nenhum teste novo desativado |
| `npm run web:local:build` | Aprovado; configuração pública presente e **chave administrativa ausente** no bundle |
| `npm run web:e2e:auth` | **114/114**, 57 Chromium + 57 WebKit, em 10,1 min; sem retries ou mudanças de timeout |
| `npm audit` / `npm audit --omit=dev` | **Zero vulnerabilidades** em ambas |
| Comparação de migrations/contratos/configuração | Diff vazio em todas as migrations S0–S3, D1–D7, lockfile, package.json, .nvmrc e workflow; sem literais novos de credenciais/JWT |
| Evidências e limpeza | 48 PNGs regeneradas restauradas ao SHA base, preservando capturas históricas; nenhuma evidência Auth sensível no Git; `npm run db:stop` aprovado e nenhum container ativo do projeto |

O teste HTTP real de 500 inclui criação, primeira observação forte, sobreposição,
COMMIT, replay, desfazer das observações e compensação financeira dos 500 criados.
Latências abaixo são **HTTP fim a fim**, não medições isoladas do tempo SQL:

| Execução | Criar 500 | Primeira observação | Sobreposição | Desfazer 500 criações |
| --- | ---: | ---: | ---: | ---: |
| Primeira integral (154) | 7851 ms | 4401 ms | 4780 ms | 1275 ms |
| Integral ampliada (155) | 8815 ms | 5276 ms | 5428 ms | 1452 ms |
| Verificação isolada 1 | 1822 ms | 1889 ms | 3060 ms | 1494 ms |
| Verificação isolada 2 | 3093 ms | 2300 ms | 2954 ms | 1601 ms |

Todas concluíram com HTTP 200 no limite existente de cada requisição, sem alterar
o `AbortSignal` de 15 s ou configurações SQL. As duas verificações adicionais
foram motivadas pela latência da primeira integral e ocorreram após encerrar o
E2E, em sequência. Não foi reproduzido timeout; a variação de latência não tem
causa isolada demonstrada e não é apresentada como outro defeito corrigido.
Continuar observando esse custo no CI; passar nestas amostras não garante prazo
em toda máquina/carga.

O timeout histórico de navegação WebKit não reapareceu: seu cenário em
`first-use.spec.ts:186` passou em 12,2 s (Chromium 8,3 s). A causa daquela
ocorrência anterior permanece inconclusiva; não foi declarada resolvida.

### Arquivos, commits e parecer

- `packages/domain/src/imports.ts`: única alteração em código de produção;
  decodificador central, estrutura/Unicode/finais de linha e guarda lexical OFX.
- `packages/domain/tests/ofx-decoding.test.ts`: 28 testes nos quatro perfis,
  fronteiras, equivalência/distinção, encoding e formato monetário.
- `supabase/tests/imports-ofx-decoding.test.mjs`: quatro integrações reais,
  identidade, replay/desfazer, exclusão e cadeias S1/S2 auditáveis.
- `apps/web/e2e-auth/imports.spec.ts`: cinco cenários novos por motor, worker
  verdadeiro e conferência de saldo/claims/canonicalização no banco local.
- `docs/RELATORIO_S3.md`, `docs/AUDITORIA_PREVENTIVA_S3.md`,
  `docs/S3_CRITERIOS_ACEITE.md`, `docs/S3_CONTRATOS_RPC.md` e
  `docs/ESTADO_ATUAL.md`: diagnóstico, matriz, formatos e resultados atuais,
  preservando as evidências históricas.

Commits locais separados por parser/domínio, regressões integradas/E2E e documentação.
Nenhum script temporário ou log entrou no Git. A branch permanece a mesma.

**Parecer:** pronto para publicar os commits quando autorizado e solicitar nova
revisão técnica do PR #13, executando CI remoto no novo SHA. Sem permissão para
push/merge, nenhuma publicação foi feita. Pendências: revisão remota, checklist
humano, observação da variação de latência e investigação futura do timeout
WebKit histórico se voltar a ocorrer. Nenhuma dessas hipóteses foi contabilizada
como bug corrigido nem usada para relaxar uma garantia financeira.

## Revisão de whitespace e invariância estrutural OFX — 26/10/2026

Base `6d9a14692103df712f8ae939fc5516abb1fd9328`, branch
`feat/s3-importacao-extratos`, árvore inicialmente limpa e sincronizada.
Thread completa [P2](https://github.com/viniciusfs-seno/financeiro/pull/13#discussion_r4382610399)
lida; parser, fixtures, worker, interface, contratos D1–D7 e critérios/relatórios
anteriores examinados. As contagens 82/61/155/114 da rodada anterior são históricas.

### Diagnóstico e reprodução

`ofxTree` somava texto em `Tag.rawLength` em qualquer nó, inclusive ROOT e
agregadores como BANKTRANLIST. Em 500 transações, LF e dez espaços antes de
cada STMTTRN somam 5500 posições, excedendo indevidamente o limite individual
4096. O compacto passa; as representações logicamente iguais com espaços em
múltiplos níveis e CRLF falham nos perfis 102/160/203/230. Tabs em vários níveis
já passavam nessa fixture, portanto não foram declaradas outra falha.

Os 24 testes novos tiveram **20 falhas/4 aprovações** no parser do SHA base;
os quatro grupos de limite escalar já passavam. Depois, os mesmos grupos passaram
na regressão integral. A [matriz de evidências](AUDITORIA_PREVENTIVA_S3.md#complemento-de-invariância-estrutural-ofx)
detalha cada entrada, gravidade, resultado e risco. Foram corrigidos **cinco defeitos
do parser**, além do problema de leitura financeira descrito abaixo:

1. **P2:** contagem de whitespace de agregado/ROOT como campo escalar.
2. **P3:** texto não branco inesperado de agregadores era descartado.
3. **P3:** escalar XML desconhecido podia ocultar filhos/conteúdo misto.
4. **P2:** newline/indentação final de escalar SGML sem fechamento próprio podia
   exceder o limite embora seu valor lógico fosse curto.
5. **P3:** texto/tags não reconhecidos antes da raiz eram ignorados como prefixo.

Não foi demonstrada duplicação ou perda de dinheiro pelo P2 original: ele recusava
o arquivo antes da revisão. Os achados de aceitação de estrutura não homologada
também não foram inflados para falhas financeiras/isolamento sem reprodução.

### Correção e testes metamórficos

O conjunto explícito de agregadores permanece o mesmo. Agregadores/ROOT validam
somente espaço/tab/CR/LF literais entre filhos e não os armazenam nem somam como
um campo. Conteúdo inesperado causa erro; referências não viram indentação.
Pai escalar XML não aceita filhos, inclusive quando o campo não seria consumido.
O prefixo admite apenas cabeçalhos reconhecidos do subset.

Escalares continuam limitados a 4096 unidades UTF-16 brutas, com as proteções de
Unicode/entidades em passagem única. Só no fechamento **implícito SGML** é separado
um sufixo literal iniciado por newline, seguido apenas de whitespace estrutural.
O trim existente já o removia do valor final. Espaço interno, texto posterior,
newline codificado e fechamento escalar explícito não escapam do limite. Nenhum
agregado é reparado por omissão; não há truncamento de dados financeiros.

O gerador determinístico permanente cria 500 FITIDs únicos, com entradas e saídas
em centavos, NAME/MEMO e origem fictícia. Para cada perfil, compara as linhas e
origem **integrais** em 30 combinações: três fins de linha no corpo × cinco
indentações × dois esquemas de nível. Acrescenta compacto, linhas em branco,
entorno da raiz e o caso exato de LF + dez espaços só antes de STMTTRN.
Valores, ordinais, sinais, datas, descrições e FITIDs não mudam; fileDigest muda
pelos bytes e sourceDigest lógico permanece.

Nas cinco representações obrigatórias, os quatro perfis agora interpretam as
500 linhas com igualdade integral. Os compactos têm 93.720/93.736 bytes
(SGML/XML); o caso exato LF + dez espaços tem 99.220/99.236; as demais variantes
obrigatórias também ficam abaixo de 2 MiB. Mantidos 499/500/501 movimentos,
2 MiB −1/0/+1, 4095/4096/4097 em escalares, 200000 tokens e profundidade 32.
Seleção de múltiplos extratos continua explícita e compara a origem correta.

Hipóteses descartadas: limites de escalar/tokens/profundidade já protegiam o parser;
não havia truncamento de linhas pelo P2; tabs não falhavam nesse probe. Variações
significativas de dados continuam diferentes. Campos obrigatórios ausentes,
transações fora da lista, passivo/moeda estrangeira, fechamentos incorretos e
estruturas truncadas continuam recusados ou marcados como problema da linha,
conforme seu contrato anterior. Não se homologou outro formato de cabeçalho SGML
por testar CR isolado no corpo; CSV e os demais P2 permanecem preservados.

### Fluxo financeiro de 500 linhas

Dois novos cenários, SGML 160 com fechamento escalar omitido e XML 230, usam a
seleção de arquivo na UI e seu worker real, nos dois motores. Um observador de
mensagens **somente no teste** permite comparar todas as linhas com a fixture.
O harness revisa decisões explícitas conforme a fixture e chama as RPCs reais
autenticadas por HTTP, sem modificar o worker ou banco e sem fingir revisão humana.

Antes da confirmação: nenhum lote e saldo 100000. Depois: 500 lançamentos únicos,
500 claims ativos, 62500 centavos de receitas e 62750 de despesas; saldo 99750.
Replay do mesmo UUID/payload conserva o recibo e os IDs. O compacto equivalente
produz o mesmo sourceDigest e reconhece 500 identidades/candidatos sem postar.
Desfazer: 500 compensações próprias, saldo 100000, receitas/despesas realizadas
zeradas e claims históricos inativos; replay do desfazer não compensa novamente.
O diário contém exatamente 1001 eventos com a abertura, conferidos por contagem
HTTP exata, sem depender de uma página truncada. Recibo original mantém suas linhas.

Um terceiro cenário por motor prova que texto agregado, prefixo desconhecido e
escalar XML misto recusam o arquivo no worker antes de qualquer RPC de importação,
sem produzir lote ou alterar saldo. Cadeias S1/S2, reconciliações auditáveis,
claims ativos/inativos, concorrência, RLS e COMMIT permanecem na integral SQL/API.

### Falhas intermediárias e consequências

- O primeiro build autenticado foi tentado sem stack pronta e a guarda local
  recusou o destino. Depois de `db:start`, validar o projeto/porta e reset protegido,
  o build passou. Nenhuma guarda foi contornada.
- Uma primeira execução nova de domínio aguardava outra classe de mensagem para
  estrutura SGML malformada. A asserção foi ajustada para o erro estrutural específico,
  preservando a rejeição; todos os 24 grupos posteriores passaram.
- Primeira rodada E2E nova: **2/6 aprovados, 4 falhas**; o seletor de linha 1
  também selecionava 10–19. Corrigido para distinguir o ordinal, sem usar first/force.
- Rodada seguinte: dois timeouts Chromium ao selecionar o segundo arquivo, pois
  a revisão anterior mantinha corretamente o input oculto; um caso negativo passou
  e os casos WebKit restantes foram interrompidos para corrigir a preparação.
  Incluída a ação “Cancelar e limpar arquivo” antes da nova seleção. Rodada
  direcionada posterior **6/6 em 51,6 s**, sem aumentar timeout ou suprimir falhas.
  Esses timeouts não são a ocorrência histórica de navegação WebKit.

### Achado adicional: Panorama após desfazer 500 lançamentos

A primeira regressão integral teve **119/120 E2E autenticados** aprovados. O novo
caso SGML 160/WebKit confirmou, recuperou recibo e desfez 500 lançamentos, mas a
leitura posterior `get_personal_period_summary` retornou HTTP 500 / SQLSTATE
57014 aos 8 segundos. O saldo já estava restaurado. A repetição diagnóstica também
reproduziu em Chromium; não é um defeito demonstrado do motor WebKit.

Conexões reais e logs locais identificaram a seleção agregada da RPC S1, não
espera de lock. Consultas diretas em espaços antigos eram rápidas. EXPLAIN
executado dentro de uma cópia diagnóstica da função mostrou o caso decisivo:
espaço novo estimado em uma linha, nested loops que reassociavam as duas junções
externas de correções e originais, aplicando `original.id=pc.original_entry_id`
e `pc.reversal_entry_id=e.id` como filtros após varreduras por espaço. Com 1001
eventos e 500 correções, repetia trabalho em ordens de grandeza desnecessárias.

Desabilitar JIT e materializar leituras por espaço **não resolveram** por HTTP;
esses protótipos locais foram descartados, restaurados e não entraram no Git.
A correção mantém as mesmas tabelas, soma em numeric, filtros contábeis, datas,
JSON, assinatura, `STABLE`, `SECURITY INVOKER`, search_path vazio e ACL existente.
Só a busca do tipo original é correlacionada à partida de estorno por `LATERAL`
com `OFFSET 0`, impedindo a reassociação custosa. Não há limite de linhas: zero
é deslocamento, sem truncamento. A unicidade de correção por estorno mantém a
mesma cardinalidade; não se altera autorização nem qualquer lançamento.

Migration aditiva
[`20261026224642_s3_period_summary_correction_lookup.sql`](../supabase/migrations/20261026224642_s3_period_summary_correction_lookup.sql).
Nenhuma migration existente, inclusive S0–S2 e cache de datas S3, foi reescrita.
O teste HTTP de limite passou a verificar receitas/despesas antes e após desfazer.
Executado com a função anterior, falhou especificamente após o COMMIT do desfazer,
com 57014; com a correção e reset protegido, passou com 500 criações/observações,
replays e receitas/despesas/saldo zerados. O diagnóstico de lote misto também
passou: a leitura pós-desfazer foi 32 ms por HTTP e 21–22 ms por conexão real,
contra cancelamento anterior aos 8 segundos, sem elevar timeout.

Uma execução intermediária, em banco acumulado dos diagnósticos, falhou antes
no próprio `undo_personal_import` (57014, guarda de dependências). Não foi
atribuída à consulta do Panorama nem escondida pelo resultado após reset; fica
registrada para a análise das execuções finais e de escala entre vários lotes.

Nenhuma regra contábil, RLS, índice, trigger, contrato D1–D7, assinatura, lockfile
ou timeout foi alterado. A única redefinição de RPC é a forma da consulta de
leitura acima. Não há remapeamento automático de lotes/claims anteriores. Reset
somente na stack descartável protegida, reproduzindo todas as migrations.
Fixtures e buffers são fictícios e voláteis; nenhum script temporário, log ou
credencial integra os commits.

### Validação final desta rodada

Executada sequencialmente com **Node 24.22.1 / undici integrado 7.30.1**, sempre
na stack local `financeiro-s0-test`. Destino validado pelos scripts: projeto e
container exatos, PostgreSQL local na porta 55422 e API 55421. O reset final
aplicou todas as migrations, inclusive a nova leitura; nenhum protótipo local de
diagnóstico permaneceu no banco reconstruído.

| Comando/verificação | Resultado efetivo final |
| --- | --- |
| `npm ci --ignore-scripts` | Aprovado; 313 pacotes instalados; lockfile inalterado |
| `npm run check` | Lint, tipagem de domínio e **106/106** testes aprovados; 24 novos grupos estruturais |
| `npm run web:typecheck` | Aprovado |
| `npm run web:test` | **61/61**, 14 arquivos |
| `npm run web:build` | Aprovado; worker gerado com a correção |
| `npm run db:start` | Stack local protegida inicializada |
| `npm run db:reset` | Aprovado, duas vezes na integral para separar SQL/API e E2E autenticado |
| `npm run test:sql` | SQL original S0 aprovado |
| `npm run test:db` | **155/155**; S0–S3, RLS A/B/anônimo, idempotência, replay, concorrência real, constraints/COMMIT, correções/reconciliação auditável e desfazer |
| HTTP 500 dentro de `test:db` | Confirmação/COMMIT **4029 ms**; primeira observação forte **5379 ms**, sobreposta **5867 ms**; desfazer financeiro **2413 ms**; novo Panorama pós-desfazer aprovado, totais zerados |
| `npm run db:lint` | Aprovado |
| `npm run db:advisors` | Sem bloqueante novo; 43 achados conhecidos: 15 FK INFO, 12 índices não usados INFO e 16 definer endpoints da allowlist |
| `npm run web:e2e` | **17 aprovados**, uma captura WebKit duplicada intencionalmente ignorada pela configuração histórica |
| `npm run web:local:build` | Aprovado; configuração pública presente, chave administrativa ausente do bundle |
| `npm run web:e2e:auth` | **120/120**, 60 Chromium + 60 WebKit, 11,3 min; nenhum ignorado/retry |
| Novos fluxos worker/HTTP 500 | SGML 160/XML 230: Chromium **11,9/8,5 s**, WebKit **12,4/9,6 s**; quantidade, claims, recibos, saldo, totais, replay e desfazer aprovados |
| `npm audit` | Zero vulnerabilidades |
| `npm audit --omit=dev` | Zero vulnerabilidades |
| Comparação final | Migrations existentes S0–S3, D1–D7, contratos anteriores, lockfile, CI e runtime canônico preservados; novo corpo SQL difere do S1 somente na busca correlacionada do tipo original |
| `npm run db:stop` | Aprovado no finally da validação; stack encerrada |
| Capturas/privacidade | 48 PNGs regeneradas restauradas às versões históricas; sem logs, scripts temporários, segredos ou extratos reais nos commits |

As contagens históricas não foram reutilizadas como validação. A primeira integral
119/120, as falhas de preparação dos novos E2E e os diagnósticos que falharam estão
registrados acima. A repetição diagnóstica anterior, interrompida após confirmar
a falha do Panorama, teve seis casos financeiros falhando e três negativos
aprovados; não é confundida com a integral final completa de 120/120.

**Pendências e parecer:** o P2 de whitespace e os cinco outros defeitos corrigidos
têm evidência antes/depois e estão aptos a nova revisão técnica. Entretanto, não
recomendo encerrar o PR enquanto o timeout isolado da guarda de dependências do
desfazer, observado no banco acumulado, não tiver causa e cobertura de escala
isoladas. A integral limpa aprovada não demonstra a resolução dessa ocorrência.
Não foi ampliado o modelo financeiro para contorná-la. O timeout histórico de
navegação WebKit não reapareceu: o cenário first-use correspondente passou em
13,6 s, mas sua causa anterior continua inconclusiva. Checklist humano, CI no novo
SHA e revisão remota permanecem pendentes; nada foi publicado sem autorização.

Arquivos da rodada (11):

- `packages/domain/src/imports.ts`: distinção de agregadores/escalares e guardas estruturais.
- `packages/domain/tests/fixtures/ofx-formatting.ts`: gerador lógico e variantes determinísticas.
- `packages/domain/tests/ofx-structure.test.ts`: 24 grupos de regressão estrutural/limites.
- `apps/web/e2e-auth/imports.spec.ts`: worker real, HTTP 500, recusa antes de mutação e código de erro sem corpo sensível.
- `supabase/tests/imports-http-limit.test.mjs`: Panorama antes/após desfazer 500 com COMMIT.
- `supabase/migrations/20261026224642_s3_period_summary_correction_lookup.sql`: consulta de leitura correlacionada, sem mudança de regra.
- `docs/RELATORIO_S3.md`: reprodução, falhas e resultados desta rodada.
- `docs/AUDITORIA_PREVENTIVA_S3.md`: matriz de evidência, hipóteses descartadas e ressalvas.
- `docs/S3_CRITERIOS_ACEITE.md`: P02g–P02l e execução efetiva.
- `docs/S3_CONTRATOS_RPC.md`: política estrutural e preservação do contrato de leitura.
- `docs/ESTADO_ATUAL.md`: estado atual, com contagens anteriores preservadas como históricas.

Commits locais: `ccce619` (parser/domínio), `1146ee4` (worker/HTTP 500), `3223a07`
(consulta e regressão do Panorama), mais o commit documental desta rodada.
Sem push/merge/deploy.

## Investigação final do desfazer e revisão semântica SQL — 27/10/2026

Base `62009c9897d21dd3330c3a912e7801d4e6068253`, mesma branch
`feat/s3-importacao-extratos`, árvore inicialmente limpa. Preservados os quatro
commits locais de parser, worker/HTTP 500, Panorama e documentação. Esta seção
documenta nova execução; as contagens e conclusões anteriores permanecem históricas.

### Desfazer: ocorrência anterior versus reprodução atual

O cancelamento anterior foi HTTP 500 / **57014**, após **8005 ms**, no IF de
observações posteriores de claims da `undo_personal_import` (linha 19 PL/pgSQL),
antes das compensações. O teste CSV de 500 receitas sem fonte forte criava duas
observações OFX 102 sobrepostas, desfazia as observações e tentava desfazer o
criador. O teste verificou saldo de 450000000000000000 centavos e 500 eventos
após falhar, comprovando ausência de efeito financeiro parcial. O banco continha
histórico de diagnósticos, mas as cardinalidades e estatísticas exatas daquele
instante não foram capturadas. Não é possível prometer reconstrução exata desse
estado a partir do log; a cadeia testada foi reconstruída por HTTP, com JWT comum.

| Experimento desta rodada | Resultado efetivo |
| --- | --- |
| Banco limpo, primeiro ciclo CSV/OFX de 500 | Confirmar, consultar, observar, desfazer e replay aprovados; desfazer 1137 ms |
| Seis ciclos em espaços novos sem reset | Antes do sexto: 7500 import_rows, 5000 claims, 2500 correções, 15 undos; seis desfazeres de 500 em 1107–1137 ms, sem 57014 |
| Mesmo espaço, histórico anterior 0/100/500/1000 | Quatro novos lotes de 500 com observações sobrepostas, correções encadeadas e reconciliações ativas/desfeitas; desfazer 1251/1042/987/1001 ms |
| Estatísticas locais atualizadas, três ciclos adicionais | Desfazer de 500 em 1244/1237/1253 ms; não houve falha antes ou depois, portanto ANALYZE não foi declarado correção |
| Perfil de componentes em banco acumulado | 20740 linhas de importação, 10640 claims, 40 reconciliações, 5582 correções, 55 undos; HTTP financeiro de 500 concluiu em 1142 ms |
| Timeout deliberado por advisory lock | Espera observada; 57014 no limite vigente; saldo/diário/claims/undos intactos. Retry do mesmo UUID após liberar lock e replay aprovados; A/B/anônimo preservados |

O histórico determinístico mistura lotes anteriores ativos, duas substituições
de dez fatos em cada estágio, observações fortes posteriores, vínculos desfeitos
e ativos. Uma recusa por dependência é conferida por **55000 /
IMPORT_DEPENDENCY_CONFLICT**, não apenas pelo HTTP 500: esse status também é usado
pelo PostgREST para a exceção de negócio e não significa timeout. Cada recusa
compara saldo, diário, claims ativos/históricos e reconciliações antes/depois.
Quando a observação não é dona de claim com dependentes, desfazê-la é legítimo,
com efeitos vazios e dinheiro preservado. Não se inventou bloqueio para esse caso.

O teste de lock é uma injeção controlada separada: segura o último lock S1-D do
lote, amostra a espera até a resposta no timeout original, verifica rollback e
então libera para retry. **Não reproduz o IF lento anterior**. O log do teste
aponta PERFORM de advisory lock, distinto do IF histórico. Não foi usado para
atribuir a causa anterior a contenção.

EXPLAIN/BUFFERS isolou as duas guardas, undos, efetividade/correções, vínculos
posteriores, categoria e locks. A [matriz com planos e cardinalidades](AUDITORIA_PREVENTIVA_S3.md#investigação-final-do-desfazer-e-revisão-sql-do-panorama--27102026)
registra números sem identificadores bancários. Guardas de reconciliação e
observações levaram 0,364/0,125 ms no perfil; reclassificação foi o maior componente
isolado (126,485 ms, 83980 buffers hit e zero leitura física). Existem estimativas
de uma linha frente a 500 reais; isso não comprova a causa do timeout perdido.
Nenhuma consulta foi removida, nenhum índice adicionado, nenhum lock reordenado
e nenhuma configuração de JIT/RLS/timeout foi alterada.

### Panorama: equivalência independente

Migration revisada e **inalterada**:
`20261026224642_s3_period_summary_correction_lookup.sql`. Os corpos antigo e
novo diferem somente nas duas junções de correções/originais substituídas pela
consulta correlacionada. A unicidade por espaço/estorno e por espaço/original
preserva a cardinalidade zero/um e a extensão NULL das junções externas.
Não muda a definição de efetividade, receita, despesa, caixa ou correção.
`OFFSET 0` não limita registros. Nenhum outro filtro ou cálculo foi modificado.

Quatro testes comparam o JSON integral da RPC atual com o SELECT da migration S1
imutável e um oráculo independente de linhas/arestas de correção em BigInt:

- Sem eventos, abertura zero, abertura normal e 1/100/500 movimentos.
- Importados/manuais, 200 neutralizações e cadeia de três substitutos com mudança
  de valor/data; cortes antes, durante e depois das operações.
- Transferência e compensação; pagamento S2, substituto e neutralização; abertura
  neutralizada. Nenhuma abertura/pagamento/transferência virou nova receita/despesa.
- A/B/anônimo, assinatura date/date, dois defaults, JSONB, STABLE, invoker,
  search_path vazio e ACL; leitura concorrente à correção com COMMIT e snapshots.

Somente o SQL antigo usado como referência semântica emprega plano genérico
PREPARE, mantendo seu SELECT original, para não confundir equivalência com o
plano custom ruim já reproduzido na rodada anterior. A configuração é local à
referência e restaurada; a RPC atual e os HTTPs usam suas configurações normais.
Isso não é apresentado como correção ou comparação de latência do SQL antigo.
Nenhuma diferença financeira foi encontrada; limites temporais não foram elevados.

### Preparação e falhas intermediárias

- Uma primeira contagem esperava HTTP 200 para resposta parcial com contagem
  exata; corrigida para 200/206 na leitura paginada, mantendo valor exato de count.
- A expectativa inicial de HTTP 400 para dependência foi confrontada com o
  contrato efetivo: 55000 retorna HTTP 500; a asserção agora exige código e detalhe
  exatos, distinguindo-o de 57014. Nenhuma exceção foi suprimida no produto.
- Uma expectativa indevida de bloqueio de observação sem claim dependente foi
  descartada: o modelo permite desfazer só o metadado. Acrescentada aceitação com
  efeitos vazios e comparação financeira integral, além das recusas legítimas.
- O fixture de comparação importava valor igual a um manual próximo; a guarda
  recusou corretamente como possível duplicata. Valores da fixture foram separados
  para testar 500 fatos distintos, sem remover a guarda ou alterar distinct.
- A primeira observação do lock durava só cerca de um segundo e podia terminar
  antes da RPC chegar ao lock. O observador passou a acompanhar a chamada inteira
  dentro de seu timeout existente, sem aumentar o timeout HTTP ou do banco.
- A primeira integral parou no lint: setInterval/clearInterval precisavam de
  import explícito de node:timers conforme a configuração ESLint existente.
  Corrigido no teste; não houve mudança de configuração. Auditorias zeradas e
  db:stop executados mesmo nessa parada. A integral posterior está registrada abaixo.

### Decisão de implementação e versionamento

O timeout original do undo permanece não reproduzido e com causa inconclusiva.
A integral revelou cancelamentos adicionais reais, mas a causa não foi isolada
suficientemente para uma correção segura. O protótipo de ordem de avaliação foi
retirado depois do controle descrito abaixo. **Nenhum SQL de produção, migration,
política, grant, índice, trigger, parser, lockfile, workflow ou D1–D7 foi alterado.**
Não foi criado commit artificial: o HEAD permanece `62009c9`, preservando os quatro
commits anteriores. Testes novos e documentação ficam locais para revisão. Sem
push/merge/deploy ou banco remoto.

### Cancelamentos novos e protótipo descartado

Primeira integral ampliada: **160/161 SQL/API**, falha de confirmação HTTP 500 /
57014 no alvo de 500 após histórico de 100. Estado preservado, diário com 1142
eventos, 1710 linhas de importação e 610 claims; uma nova confirmação diagnóstica
de 500 com JWT normal passou em 2484 ms, com novo UUID e conteúdo fictício
diferente. Não foi replay exato do pedido cancelado nem prova de resolução.
Segunda integral na definição antiga: **160/161**, desta vez cancelamento já na
prévia dos primeiros 100 históricos, depois de desfazer o alvo inicial de 500.
O log capturado antes de encerrar a stack aponta `import_candidates`, statement 1,
dentro de `preview_personal_import` linha 34. Portanto não é reprodução da guarda
de dependências de undo; é uma falha adicional de desempenho com crescimento do
histórico, exercitada pelo teste novo. O contexto SQL da primeira confirmação
não foi preservado antes do stop; não se afirma que ambas falharam na mesma instrução.

O plano anterior avaliava efetividade em 1002 eventos, embora nenhuma das 100
linhas bancárias tivesse valor/data correspondente. A subconsulta bancária agora
é avaliada antes da mesma função de efetividade, com uma barreira de planejamento
OFFSET 0. Não é LIMIT nem materialização de todo o histórico: o sentinel 1001
continua **após a efetividade**, preservando a recusa de excesso e a seleção de
todos os candidatos aceitos. Metadados e ordenação são idênticos. O helper não
escolhe destino, não muda identidade, não posta, não enfraquece distinct ou datas
exatas e não substitui a revalidação sob locks.

No mesmo estado preservado, o EXPLAIN isolado retornou `[]` nas duas versões:
**14,062 → 0,508 ms**, custo **853,07 → 578,47**, buffers hit **6936 → 64**,
entradas no filtro de efetividade **1002 → 0**. Esses tempos não são confundidos
com o plano HTTP que foi interrompido aos 8 segundos. A matriz detalhada está na
[auditoria](AUDITORIA_PREVENTIVA_S3.md#falha-adicional-confirmada-avaliação-de-candidatos-no-histórico).

Protótipo local de migration `s3_candidate_match_order`, depois retirado. Teste diferencial
compara a função anterior em sessão temporária e a atual, incluindo mesmo
valor/data, repetição, sinal oposto, ±3/4 dias, neutralização/substituto, outra
conta e 1001 candidatos. O protótipo HTTP completo de histórico passou nos quatro
estágios, desfazendo 500 em 1160/1200/993/933 ms. A validação definitiva é a
instalação limpa e a integral, não somente essa repetição isolada.

O controle A/B posterior, com a mesma suíte completa de 162 e reset antes de cada
definição, aprovou **ambas**: antiga 172,5 s, nova 171,2 s. Isso não autoriza dizer
que o SQL anterior falhava invariavelmente nem que todos os 57014 foram explicados.
O trabalho desnecessário no plano foi comprovado e eliminado; a latência intermitente
depende de estado ainda não completamente isolado. A sequência de 161 sem a
fixture adicional também foi exercitada como diagnóstico, sem alterar a suíte
normal ou ocultar as duas falhas anteriores. Com o protótipo, essa sequência
de 161 **também falhou (160/161)**, na confirmação do alvo de 500. O contexto
capturado apontou **private.guard_classification, linha 4**, na seleção de
`journal_lines`/`journal_entries`/`accounts`/`financial_spaces`, chamada pela
postagem S1, dentro de `confirm_personal_import` linha 69. Não houve espera de
lock nessa falha; a amostragem registrou execução ativa. O timeout de advisory
lock posterior era o caso injetado esperado e foi identificado separadamente.

Isso refuta a suficiência do protótipo para estabilizar o lote. O ganho isolado
de 14 ms não é prova da causa completa dos cancelamentos de 8 s. A migration e o
teste diferencial específicos do protótipo **não integram a entrega**; não se
removeu teste financeiro existente nem se reduziu uma asserção para obter verde.
Todos os 155 casos anteriores e os seis casos novos de auditoria permanecem.
O reset protegido posterior, já sem a migration provisória, restaurou o SQL
original da branch. Nenhuma alteração de cache, JIT, planner ou estatísticas
foi adotada como solução.

### WebKit e perfis finais: o que não foi declarado resolvido

Uma integral com o protótipo teve **119/120 Auth**: WebKit,
`cards.spec.ts:101`, ultrapassou os 90 segundos ao aguardar “Conferir registros”
depois de confirmar a primeira correção de compra paga. O log de ação observou
o botão desabilitado; o snapshot posterior já o mostrava habilitado. Portanto
não há prova de botão permanentemente travado. O componente o mantém bloqueado
durante leitura posterior e durante a proteção de 500 ms; isso não foi removido.
Não há telemetria completa da requisição no instante da falha para atribuir causa
a SQL, rede ou agendamento do WebKit.

Três execuções direcionadas de uma cópia temporária instrumentada do mesmo caso
passaram em **37,0 s**, com RPCs observadas retornando 200 e timings sem payload.
O diagnóstico registrou apenas nomes de métodos, status, duração e booleanos;
sem headers, tokens, corpos, traces ou storageState. A repetição não foi chamada
de correção. A integral final no código original passou **120/120**, preservando
o resultado anterior como falha intermitente ainda sem causa. O timeout histórico
de first-use também permanece inconclusivo, embora seu cenário tenha passado
em 6,1 s Chromium e 9,1 s WebKit nesta última rodada.

Depois dessa integral, um lote HTTP adicional de 500 em espaço novo foi criado
e desfeito no mesmo banco acumulado, sem reset: desfazer **1084 ms**, 500 reversões.
O perfil registrou 2632 linhas de importação, 2592 claims, oito reconciliações,
2028 correções e 26 undos antes dessa compensação. A consulta de classificação,
isolada com os mesmos parâmetros, mostrou:

| Planejamento apenas no diagnóstico | Tempo ms | Buffers hit | Evidência |
| --- | --- | --- | --- |
| Custom | 0,390 | 713 | Índices por espaço; estimativa de uma linha e 332 entradas reais no ramo do diário |
| Generic | 0,075 | 14 | Busca por espaço/id; uma entrada real no diário |

Nenhuma dessas medidas isoladas explica os oito segundos da RPC inteira ou
reconstitui o plano do backend que foi interrompido. Os SETs eram locais à
transação diagnóstica e foram revertidos. Não se fixou plan_cache_mode no app,
funções, papéis ou configuração. Referências do mecanismo, sem usá-las como prova
de causa: [planos preparados](https://www.postgresql.org/docs/17/runtime-config-query.html#GUC-PLAN-CACHE-MODE)
e [cache de planos PL/pgSQL](https://www.postgresql.org/docs/17/plpgsql-implementation.html#PLPGSQL-PLAN-CACHING).

### Resultado completo no estado final entregue

Executado novamente, sequencialmente, com Node **24.22.1 / undici 7.30.1**, sem
o protótipo e com as migrations originais da branch. O runner continuou apenas
etapas independentes após falha, sem transformar seu exit global em sucesso.
Houve reset protegido antes do SQL e antes do E2E Auth. Nenhuma suíte solicitada
foi omitida. O resultado global desta rodada é **falha**, por SQL/API.

| Comando/verificação | Resultado efetivo final |
| --- | --- |
| `npm ci --ignore-scripts` | Aprovado; 313 pacotes, lockfile inalterado |
| `npm run check` | Lint e tipagem de domínio aprovados; **106/106** |
| `npm run web:typecheck` | Aprovado |
| `npm run web:test` | **61/61**, 14 arquivos |
| `npm run web:build` | Aprovado |
| `npm run db:start` / `npm run db:reset` | Destino `financeiro-s0-test`/portas 55421 e 55422 validado; instalação integral limpa aprovada |
| `npm run test:sql` | SQL original S0 aprovado |
| `npm run test:db` | **160/161** em 140,0 s; todos os 155 anteriores passaram; cinco dos seis novos passaram |
| Falha nova SQL/API | Histórico progressivo: estágio de 100 anteriores, confirmação do alvo de 500; HTTP 500/57014; contexto em `private.guard_classification` linha 4, por `post_personal_movement`/`confirm_personal_import` |
| HTTP original de 500 | Confirmação/COMMIT 5572 ms, primeira observação 1723 ms, sobreposição 2256 ms, desfazer 1079 ms; replay e Panorama pós-desfazer aprovados |
| Recuperação após timeout injetado | Aprovada: espera de lock demonstrada, rollback integral, retry/replay único e A/B/anônimo |
| Panorama diferencial | **4/4**; JSON integral antigo/atual e oráculo BigInt, S1/S2, cortes, RLS, concorrência e COMMIT |
| `npm run db:lint` | Aprovado |
| `npm run db:advisors` | 44 achados, sem bloqueante: 15 FK INFO, 13 índices não usados INFO e 16 endpoints definer da allowlist; variação de índice não usado depende das estatísticas, não de criação de schema |
| `npm run web:e2e` | **17 aprovados**, uma captura duplicada WebKit ignorada pela configuração histórica, inalterada |
| `npm run web:local:build` | Aprovado; configuração pública presente, chave administrativa ausente do bundle |
| `npm run web:e2e:auth` | **120/120**, 60 por motor, 9,2 min; sem retry configurado/novo skip |
| `npm audit` / `npm audit --omit=dev` | Zero vulnerabilidades em ambas |
| Comparação Git e catálogo local | Todas as migrations S0–S3 e D1–D7 intactas; corpos reais de candidates/Panorama conferidos contra arquivos; última migration `20261026224642`; nenhum protótipo/configuração retido |
| `npm run db:stop` | Aprovado após a integral e após o perfil adicional; stack encerrada |

O contexto de cancelamento marca a instrução interrompida pelo orçamento global,
não sua duração isolada. As amostras não mostraram espera de lock nessa falha;
isso não prova uma causa única de CPU, cache ou estatísticas. Os outros testes
continuaram demonstrando RLS, idempotência, replay, concorrência, integridade
diferida, dependências bloqueantes e compensações exatas. Nenhuma validação foi
enfraquecida para aceitar o caso de histórico que falhou.

### Entrega local e parecer de merge

Arquivos alterados: três regressões novas em
`supabase/tests/imports-history-http.test.mjs`,
`supabase/tests/imports-undo-timeout-http.test.mjs` e
`supabase/tests/period-summary-equivalence.test.mjs`; quatro documentos:
este relatório, `AUDITORIA_PREVENTIVA_S3.md`, `S3_CRITERIOS_ACEITE.md` e
`ESTADO_ATUAL.md`. Nenhum SQL, frontend, configuração ou dependência de produção
foi alterado. Não foram criados commits artificiais: HEAD `62009c9` e os quatro
commits anteriores estão preservados; o diff de testes/documentação fica local
para revisão. Scripts, perfis, logs e artefatos diagnósticos não entram no Git.
As capturas históricas são preservadas, sem substituir evidência anterior.

**Não recomendo merge neste estado.** A migration do Panorama não apresentou
divergência financeira e não exige alteração. A ocorrência antiga de undo não
foi reproduzida, mas existe um bloqueador real de usabilidade no histórico de
500: cancelamentos de prévia/confirmação em sequência completa, com causas ainda
não isoladas. É preciso medir o custo acumulado por instrução/linha na RPC real,
mantendo a sequência que falha e distinguindo a escolha de plano das demais
fontes de tempo. A intermitência WebKit também deve permanecer registrada, sem
ser tratada como resolvida pela repetição. Não há proposta de mudar D1–D7; não
se deve remover guardas ou ampliar timeouts para contornar esses bloqueadores.

## Continuação: isolamento de SQLSTATE 57014 — 27/10/2026

Esta rodada parte de `62009c9` e preserva `ccce619`, `1146ee4`, `3223a07` e
`62009c9`, os três testes e os quatro documentos da investigação anterior.
O resultado histórico de **160/161** continua válido para aquela execução;
nenhum resultado verde posterior identifica retroativamente sua causa.

### Preservação e referência

Antes do primeiro reset, foram guardados os sete arquivos, diff, hashes e
inventário dos artefatos ignorados em `.supabase/s3-57014-initial/`. O catálogo
mostrou 23 migrations, terminando em `20261026224642`. Os corpos reais de
`import_candidates`, `guard_classification` e Panorama correspondiam aos arquivos;
não havia protótipo SQL instalado. O caminho
`20261027035220_s3_candidate_match_order.sql` **não existe** na árvore, no Git
nem no catálogo: o experimento anterior foi descartado, não é uma migration
adotada. Nenhum artefato de `.supabase/` integra os commits.

A base preservada começou com 5.423 entradas, 10.846 partidas, 2.528 correções,
2.668 classificações, 77 lotes, 2.632 linhas de importação, 2.592 claims,
8 reconciliações e 27 desfazimentos. A execução original nessa base passou
**161/161** em 168,4 s. Uma segunda integral, com estatísticas internas
temporariamente habilitadas, também passou **161/161**. Isso não reproduziu
os cancelamentos naturais anteriores.

### Histórico dentro do espaço e em outros espaços

O controle diagnóstico ampliado avança por 0/100/500/1.000/1.500/2.000 fatos
históricos, em lotes de até 500. Cada estágio inclui observações sobrepostas,
duas correções sucessivas de dez fatos, reconciliações explícitas, metadados
ativos/inativos, dependências recusadas, confirmação/desfazer/replay de mais
500 movimentos, recibo histórico e Panorama zerado após desfazer. Movimentos
manuais permanecem preservados. Todas as operações financeiras usam HTTP com
JWT normal, limite SQL de 8 s e COMMIT efetivo.

Contagens **do próprio espaço**, antes do lote-alvo de cada estágio na medição
instrumentada (não confundir com total global nem com fatos históricos efetivos):

| Histórico | Entradas | Partidas | Correções | Classificações | Lotes | Linhas importadas | Claims | Reconciliações | Undos |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 2 | 4 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| 100 | 1.142 | 2.284 | 520 | 621 | 15 | 1.710 | 610 | 10 | 8 |
| 500 | 2.582 | 5.164 | 1.040 | 1.541 | 30 | 4.020 | 1.520 | 20 | 17 |
| 1.000 | 4.122 | 8.244 | 1.560 | 2.561 | 45 | 6.530 | 2.530 | 30 | 25 |
| 1.500 | 5.662 | 11.324 | 2.080 | 3.581 | 60 | 9.040 | 3.540 | 40 | 33 |
| 2.000 | 7.202 | 14.404 | 2.600 | 4.601 | 75 | 11.550 | 4.550 | 50 | 41 |

Essa execução passou em 291,6 s. Os seis desfazimentos de 500 demoraram
1.851/1.810/2.108/1.606/1.576/1.826 ms, respectivamente. Antes do reset, o
conjunto global chegou a 33.233 entradas/66.466 partidas em **272 espaços**,
14.250 correções, 18.533 classificações, 473 lotes, 38.382 linhas importadas,
19.304 claims, 174 reconciliações e 211 undos. O crescimento global, portanto,
foi medido separadamente do histórico do usuário; não foi demonstrado um volume
mínimo que provoque 57014. Comparações entre espaços diferentes não constituem
um benchmark de cardinalidade idêntica.

### Instruções internas, planejamento e sobrecarga

O PostgreSQL local é 17.11. `auto_explain` já estava pré-carregado, mas o limiar
era 10 s e as instruções aninhadas não eram registradas: essa configuração
não fornecia os planos necessários antes do cancelamento obrigatório aos 8 s.
Isso explica a ausência de planos anteriores, **não a causa do cancelamento**.

Foram usados `pg_stat_statements.track=all`, planejamento e captura temporária
das instruções internas das duas funções investigadas. A captura desabilitou
parâmetros e detalhes que exporiam valores, usou JSON, buffers e contagens reais,
com temporização por nó desligada. Uma sentinela fictícia verificou previamente
que identificador/descrição não apareciam nos planos. Foram preservados 5.242
planos sanitizados de um controle HTTP com lotes 1/100/500. Configurações de
papel/função e a permissão temporária de SET foram restauradas; proprietário,
corpo, autorização e timeout das funções não foram alterados.

| Instrução interna no controle | Chamadas | Execução acumulada | Planejamento | Mediana/máximo por plano | Buffers hit |
| --- | --- | --- | --- | --- | --- |
| `import_candidates` | 15 | 1.286,24 ms | 10,63 ms | 20,658/382,429 ms | 62.335 |
| Primeiro SELECT de `guard_classification` | 601 | 10,65 ms | 3,30 ms | 0,015/0,164 ms | 8.070 |

A guarda é `BEFORE INSERT FOR EACH ROW` de `line_category_events`: 601 movimentos
produziram 601 verificações de partida/autor, contagem de partida classificável,
lock e revisão anterior. As verificações de categoria, versão, pertencimento e
integridade foram mantidas. Não foi demonstrado comportamento quadrático dessa
primeira consulta nem espera por lock no controle; as 44 amostras de atividade
correspondiam a execução, sem espera registrada.

Uma amostra interna do histórico mostrou estimativa de uma linha versus
500 candidatas, 4.622 buscas de cabeçalhos e agregação de revisão por candidata
com merge join, 500 loops e cerca de 2.015 classificações lidas por loop.
Foram observados 390.686 buffers hit e zero leituras físicas nesse plano,
350,186 ms. Existe trabalho repetido mensurável, mas ele **não demonstrou**
a causa dos 8 s. O protótipo anterior já havia falhado em resolver a integral;
nenhuma reordenação, índice ou simplificação foi adotada nesta rodada.

Os deltas iniciais de estatísticas agregados apenas por queryid foram descartados:
o identificador correto inclui usuário e nível top/nested. A tabela acima usa
somente deltas verificados dessa chave completa. A amostra detalhada do histórico
foi lida durante a execução; seu arquivo de planos foi posteriormente perdido
ao tentar reextraí-lo depois do reset. O arquivo sanitizado do controle com
5.242 planos e suas métricas permaneceu preservado. Não se afirma ter um plano
capturado do cancelamento histórico.

### Experimentos controlados

| Cenário | Histórico/escopo | Operação HTTP | Tempo medido | Plano/espera | Resultado |
| --- | --- | --- | --- | --- | --- |
| Referência preservada | 5.423 entradas globais iniciais, sequência original | Integral SQL/API | 168,4 s no total | Sem alteração SQL | 161/161 |
| Histórico crescente | Até 2.000 fatos anteriores no mesmo espaço | Undo 500 + COMMIT | 1,576–2,108 s | Sem cancelamento natural | Aprovado nos seis estágios |
| Controle auto | Base acumulada; lote 500 | Confirmar / desfazer | 2,148 / 1,937 s | Planos internos capturados | HTTP 200 |
| Controle genérico forçado | Base acumulada; lote 500 | Confirmar / desfazer | 3,349 / 1,568 s | Somente diagnóstico, restaurado | HTTP 200 |
| Controle personalizado forçado | Base acumulada; lote 500 | Confirmar / desfazer | 5,184 / 4,383 s | Somente diagnóstico, restaurado | HTTP 200 |
| Após ANALYZE | Nove tabelas analisadas; lote 500 | Confirmar / desfazer | 2,302 / 1,915 s | Auto, sem mudança permanente | HTTP 200 |
| Falha histórica | Integral anterior, estágio de 100 fatos anteriores | Prévia ou confirmação | Cancelamento aos 8 s | Stack em candidates/classificação, sem plano interno da falha | 57014, causa ainda inconclusiva |

Os controles não são uma comparação A/B sobre o mesmo snapshot físico: usam
novos espaços fictícios e modificam o histórico global. Não demonstram causalidade
nem ganho consistente de uma correção. Três prévias repetidas após o lote de 500
ficaram em aproximadamente 0,98–1,03 s nesses controles; as prévias SQL diretas
sob o mesmo usuário/role/JWT retornaram snapshots integralmente iguais aos HTTP
para 1/100/500 linhas. Não foram fixados planos genéricos ou personalizados na
aplicação. ANALYZE não corrigiu um erro reproduzido e não é apresentado como solução.

O cgroup não registrou throttling de CPU nem quota imposta no período observado.
Isso não exclui saturação do host/WSL em outro momento. Estatísticas, cache, JIT,
RLS e ambiente continuam sem atribuição causal suficiente. A instrumentação tem
sobrecarga e seus tempos não substituem os controles sem instrumentação; ver
[auto_explain](https://www.postgresql.org/docs/17/auto-explain.html) e a chave de
[pg_stat_statements](https://www.postgresql.org/docs/17/pgstatstatements.html).

### Regressão e parecer desta continuação

Até esse ponto da investigação, os controles verdes ainda não demonstravam a
correção dos cancelamentos. A captura de menor interferência abaixo reproduziu
a falha e permitiu adotar uma correção, seguida de nova regressão integral.
O teste de lock deliberado verifica 57014, rollback, retry e replay, mas não
reproduz a causa do cancelamento natural. A regressão ampliada confere também
partidas, correções, classificações, lotes, linhas, undos, recibos e claims antes
e depois de uma prévia ou confirmação cancelada; não oculta uma falha com retry.

Nenhuma otimização dos controles exploratórios foi mantida sem essa prova.
A migration do Panorama continua intacta; seus quatro testes diferenciais
permanecem obrigatórios. A regressão principal de histórico foi preservada
byte a byte em relação ao início da tarefa: 0/100/500/1.000 fatos anteriores.
O diagnóstico de 2.000, com contagens e verificações adicionais, foi executado
separadamente, sem substituir ou aquecer o cenário que reproduzia a falha.

### Causa demonstrada e correção adotada

O controle normal com banco vazio, SQL S0 e a mesma ordem/caminho dos testes
repetiu **160/161**: confirmação cancelada aos 8 s no estágio de 100 anteriores,
stack em `guard_classification`, chamada por `post_personal_movement`. Antes de
novo reset, foram conferidas as nove contagens do espaço: 1.142 entradas,
2.284 partidas, 520 correções, 621 classificações, 15 lotes, 1.710 linhas,
610 claims, 10 reconciliações e 8 undos. O lote-alvo não existia; saldo **-4.827
centavos**, exatamente o esperado. Não houve postagem parcial. Após reiniciar
a stack, confirmar o mesmo conteúdo levou 3.094 ms, com replay e desfazer
aprovados. Portanto, o volume físico sozinho não explicava a ocorrência.

Um novo controle habilitou **somente estatísticas**, sem profiler, auto_explain
ou alteração dos corpos/configurações das funções. Reproduziu **73/74** no
prefixo original: depois de desfazer os primeiros 500, a prévia do histórico
de 100 foi cancelada dentro de `import_entry_effective`, chamada pela prévia.
Foram registradas **787.125 chamadas** de efetividade no prefixo; uma janela
parcial da requisição que falhou contabilizou 256.993 chamadas e 4.927 ms.
Não havia espera por lock nas amostras. A primeira consulta da classificação
consumiu **3.112,17 ms em 501 chamadas**, com apenas seis planos e cerca de 2 ms
de planejamento: replanejamento por linha não explica esse custo.

Os planos internos preservados em outro controle mostram o mecanismo da busca
de candidatas: estimativa de uma linha, mas bitmap scan de cabeçalhos do espaço
executado 502 vezes, em média 252 linhas por loop, 125.751 linhas removidas pela
junção. A efetividade podia ser avaliada antes de confirmar o ID correspondente.
O pior plano dessa captura levou **2.429,241 ms / 646.695 buffers hit / zero
leituras físicas**. A consulta de classificação tinha o mesmo risco de resolver
o espaço antes do cabeçalho individual; seus contadores isolam o custo real,
embora não tenha sido recuperado o plano daquela exata execução lenta.

A causa demonstrada é **trabalho multiplicado dentro das consultas**, favorecido
por planos com cardinalidade subestimada, e não uma regra financeira excessiva.
Não foi atribuída a causa ao RLS, JIT, Node, saturação do host ou ausência de um
índice. Tampouco foi adotado um modo global de planejamento.

A migration aditiva
[`20261027130000_s3_import_lookup_bounds.sql`](../supabase/migrations/20261027130000_s3_import_lookup_bounds.sql)
faz duas mudanças localizadas:

- Resolve o cabeçalho pelo UUID em uma subconsulta lateral, antes de verificar
  espaço e demais predicados. A consulta continua exigindo todas as mesmas
  correspondências; o otimizador permanece livre para escolher o acesso físico.
- Em candidatos, separa também as correspondências por conta, valor assinado e
  janela de datas da avaliação de efetividade, usando uma barreira `OFFSET 0`.
  O limite de **1.001 fica depois da efetividade**, sem ocultar candidatas.

Em `guard_classification`, **somente a junção do cabeçalho mudou**. Um teste
compara o restante do corpo integral com o S1 aprovado. Contagem de partidas,
tipo/estado da categoria, pertencimento, autoria, lock e versão continuam iguais.
A migration verifica os corpos completos anteriores, normalizando apenas CRLF/LF
e whitespace nas extremidades, além de linguagem, retorno, volatilidade,
definer/invoker, search_path e permissões. Definição inesperada interrompe a
aplicação antes de substituir qualquer função. Não altera proprietário ou ACL.

As migrations existentes **S0–S3 não foram editadas**, incluindo a do Panorama
e a de cache de datas. A nova migration é a 24ª, aplicada depois delas; não há
reescrita de histórico, mudança de RPC pública, tabela, índice, RLS, recibo,
claim, compensação, calendário ou contrato D1–D7. A aplicação sobre definições
existentes foi comparada em transação revertida; a instalação vazia foi repetida
com `db:reset` protegido. Não exige banco remoto nem intervenção em dados reais.

### Comparação antes/depois e regressões

Os controles usaram a mesma ordem do prefixo, banco recriado e os mesmos
parâmetros de diagnóstico por papel; nenhuma função foi instrumentada ou
modificada fora da migration adotada. Os IDs fictícios e o estado físico não
são idênticos entre instalações; os resultados financeiros e a sequência são
comparados pelas asserções. Os tempos não são uma garantia universal de latência.
O controle que moveu a cópia do histórico para `.supabase/` mudou sua ordem de
execução e não foi usado como prova do prefixo original. As reproduções decisivas
mantiveram o mesmo caminho. Os novos testes de lookup executam depois do histórico
e do HTTP 500, evitando que sua fixture aqueça esses reprodutores.

| Medição comparável | Antes | Depois |
| --- | --- | --- |
| Prefixo com estatísticas, mesmo cenário HTTP | 73/74, 57014 na prévia | **74/74**, sem cancelamento |
| Seis buscas de candidatas concluídas | 8.292,62 ms acumulados | **271,61 ms** |
| Primeiras 501 consultas de classificação | 3.112,17 ms / seis planos | **12,98 ms / seis planos** |
| Efetividade, prefixos completos de tamanhos diferentes | 787.125 chamadas até a falha | 44.540 chamadas até completar os quatro estágios; não calcular razão entre volumes diferentes |
| A/B isolado sobre o mesmo estado, candidatos sem correspondência | 18,279 ms / 8.050 buffers hit | 1,495 ms / 3.038 buffers hit |

O A/B isolado também devolveu exatamente os mesmos candidatos para movimento
manual, abertura e evento neutralizado. Os seis testes permanentes adicionais
em [`imports-lookup-bounds.test.mjs`](../supabase/tests/imports-lookup-bounds.test.mjs)
cobrem metadados/ACL e corpo S1, LF/CRLF, cinco alterações indevidas recusadas,
equivalência de candidatos com sinal, ±3/4 dias, transferência, conta/espaço,
categoria versionada, claim e substituto corrigido. Com 1.001 candidatas, a prévia
continua recusando conservadoramente; neutralizar uma reduz a 1.000 e a prévia
passa. Não houve truncamento, alteração de asserções ou aumento de timeout.

Falhas intermediárias desta implementação, sem omissão:

- O primeiro rascunho da impressão digital recusou LF porque `btrim` sem segundo
  argumento não remove newline. Foi corrigido explicitamente e testado em LF/CRLF,
  sem retirar a verificação integral; o A/B foi revertido, sem alteração persistida.
- Um disparo antecipado durante `db:reset` falhou nos seis casos por schema ainda
  ausente. Não valida o produto; foi repetido após a conclusão confirmada do reset.
- A primeira execução pronta passou 5/6 e revelou o nome reservado `limit` em um
  savepoint do teste. Renomeado para `candidate_limit`; depois **6/6**.
- O experimento que suspendeu autovacuum/analyze em 11 tabelas falhou **73/74**
  em uma leitura de saldo após crescer o histórico, com stack
  `account_balances_as_of` → `get_personal_account_snapshot`. É uma condição
  experimental diferente; as opções foram restauradas e nenhuma mudança S0
  foi adotada para contorná-la. Não prova a causa do cancelamento normal.

O profiler PL/pgSQL disponível localmente também foi utilizado, sem tracer ou
argumentos. Seu controle passou 74/74 e mostrou custos por instrução, mas não
reproduziu a falha: não substitui o controle de estatísticas que falhou.
A extensão temporária e os parâmetros de diagnóstico foram removidos/restaurados.

### Validação final sem instrumentação temporária

Node efetivo **24.22.1 / undici 7.30.1**. Execução sequencial, somente na stack
`financeiro-s0-test`; logs ignorados com prefixo `s3-57014-fixed-final`.

| Verificação | Resultado desta rodada |
| --- | --- |
| `npm ci --ignore-scripts` | Aprovado, sem alteração do lockfile |
| `npm run check` | Lint e tipagem de domínio aprovados; **106/106** |
| `web:typecheck` | Aprovado |
| `web:test` | **61/61**, 14 arquivos |
| `web:build` | Aprovado |
| `db:start` e `db:reset` | Aprovados; instalação vazia com as 24 migrations |
| `test:sql` | S0 aprovado, transação revertida |
| `test:db` | **167/167**, zero testes ignorados/cancelados; 241,2 s |
| Histórico adicional até 2.000 | **1/1**, 296,9 s; nove contagens, saldo, dependências, COMMIT, recibos e replay |
| HTTP 500 dedicado | Confirmar 3.336 ms; primeira observação 2.558 ms; sobreposição 2.982 ms; desfazer 1.341 ms, COMMIT e replay aprovados |
| RLS, concorrência e falhas diferidas | Aprovados na integral, incluindo cancelamento de lock deliberado e rollback/retry |
| Panorama antigo/novo/oráculo BigInt | **4/4**, com S1/S2, cortes, correções, neutralização, RLS e concorrência |
| `db:lint` | Aprovado |
| `db:advisors` | 41 achados sem bloqueante: 15 FK informativos, 10 unused informativos e 16 definer da allowlist existente |
| `web:e2e` | **17 aprovados + 1 captura duplicada historicamente ignorada**, sem skip adicional |
| `web:local:build` | Aprovado; configuração pública presente, chave administrativa ausente |
| `web:e2e:auth` | **120/120**, 60 Chromium + 60 WebKit; 11,1 min, sem timeout nesta rodada |
| `npm audit` / `npm audit --omit=dev` | **Zero vulnerabilidades em ambas** |
| Preservação e encerramento | Migrations antigas, contratos e capturas preservados; `db:stop` aprovado |

No diagnóstico de 2.000 anteriores, desfazer 500 levou
1.632/1.977/1.782/1.579/1.578/1.581 ms nos seis estágios. A regressão permanente
teve 3.887/1.361/1.239/1.323 ms; todos abaixo dos 8 s. Não foram removidas as
recusas por dependência para obter esses resultados. O teste de timeout deliberado
continua produzindo 57014 de lock e verificando rollback integral, retry e replay;
esse cancelamento esperado não é uma falha da suíte nem reprodução do undo antigo.

**Parecer: pronto para nova revisão remota do PR #13**, com a nova regressão e
os quatro conjuntos locais correspondentes ao CI aprovados. Não foi executado CI
remoto nem feito push/merge/deploy. O timeout antigo específico da dependência de
undo permanece sem reprodução causal; não é declarado corrigido pela otimização
de outras consultas. O timeout WebKit histórico também não é declarado resolvido
pela rodada verde. Volumes além dos controles descritos e validação humana seguem
pendentes. Nenhuma mudança de contrato financeiro foi necessária.

Organização local: `a7538d9` contém a migration e os seis testes novos;
`67750b4` preserva os três testes recebidos nesta retomada (histórico, timeout
controlado e equivalência do Panorama), conferidos byte a byte contra a cópia
inicial. A documentação recebe commit separado. `ccce619`, `1146ee4`, `3223a07`
e `62009c9` permanecem ancestrais. Os nove arquivos da entrega são a migration,
quatro arquivos de testes e `RELATORIO_S3`, `AUDITORIA_PREVENTIVA_S3`,
`S3_CRITERIOS_ACEITE` e `ESTADO_ATUAL`. Nenhum log, script temporário, banco,
segredo ou artefato de diagnóstico foi incluído.

A conferência final, após o último ciclo autenticado, verificou as 24 migrations,
os corpos ativos de candidatos/classificação e o Panorama original, timeout 8 s,
opções de tabelas e papéis restauradas, ausência da permissão temporária de SET
e ausência do helper de teste. A stack foi novamente encerrada pelo script
protegido; nenhum container do projeto permaneceu em execução.
