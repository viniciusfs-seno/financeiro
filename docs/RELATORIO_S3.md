# S3 — Importação, reconciliação e categorização

24/10/2026. **Implementada e validada localmente; pronta para revisão.**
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
