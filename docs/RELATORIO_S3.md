# S3 — Importação, reconciliação e categorização

Complemento de **25/10/2026**, ao final: novo P2 sobre o tipo da conta de origem
OFX, política conservadora de ACCTTYPE e validação própria dos quatro conjuntos CI.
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
