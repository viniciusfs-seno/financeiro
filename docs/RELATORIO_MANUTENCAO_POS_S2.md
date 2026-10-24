# Manutenção pós-S2 — segurança, CI e documentação

Referência: 23/10/2026. Trabalho exclusivamente local em
`chore/s2-seguranca-ci-docs`, sem push, merge, deploy, Supabase hospedado ou S3.
Somente fixtures fictícias e stack descartável `financeiro-s0-test`.

## Base e autorização

Árvore inicial limpa em `feat/s2-cartoes`, `6fcde07`, sincronizada com sua origem.
Após `git fetch origin`, a main local `6b49ea3` foi atualizada por fast-forward
para `38845f13ce72e23061e93c88095efa846e09ccf8`. A branch de manutenção não existia
e foi criada desse merge, antes de qualquer implementação. Nenhum trabalho local
foi descartado. A main permanece sem commits desta manutenção.

O conector GitHub confirmou [PR #11](https://github.com/viniciusfs-seno/financeiro/pull/11)
fechado e incorporado nesse commit. O
[workflow #80](https://github.com/viniciusfs-seno/financeiro/actions/runs/40050610657)
do head `6fcde07a1dc66ef920a1ae1e9e7b1996628bfe2e` concluiu com sucesso os quatro
jobs `core`, `database`, `web` e `first-use`. Essa evidência é histórica da S2,
não comprovação do novo workflow de manutenção em execução hospedada.

## Dependência corrigida

Antes: `npm audit --json` retornou código 1, com uma dependência de severidade
agregada alta, `undici@7.30.0`. `npm audit --omit=dev --json` retornou código 0,
sem achados. `npm explain undici` e o lockfile mostraram
`@financeiro/web -> jsdom@29.0.1 -> undici (^7.24.5)` na árvore de desenvolvimento,
também utilizada por Vitest 5.0.4.

Advisories oficiais consultados novamente nesta manutenção:

| Advisory | Severidade | Correção na série 7 |
| --- | --- | --- |
| [GHSA-xjj6-f33q-929c](https://github.com/nodejs/undici/security/advisories/GHSA-xjj6-f33q-929c) | Alta: DoS por erro não tratado em excesso de content-encodings | 7.30.1 |
| [GHSA-4qv8-2p9j-2685](https://github.com/nodejs/undici/security/advisories/GHSA-4qv8-2p9j-2685) | Moderada: retenção ilimitada de memória no EventSource | 7.30.1 |
| [GHSA-f72v-6w45-q472](https://github.com/nodejs/undici/security/advisories/GHSA-f72v-6w45-q472) | Moderada: bypass de SRI com algoritmo em caixa diferente | 7.30.1 |

O registro npm confirmou `7.30.1` como tag `seven`, engine `>=20.18.1` e
integridade do tarball. Embora `latest` seja da série 8, não foi necessária troca
de major. `npm update undici --package-lock-only --ignore-scripts` atualizou
somente três campos do lockfile: versão 7.30.0 → 7.30.1, URL do tarball e SHA-512.
A faixa do jsdom aceita essa versão; package.json, jsdom, Vitest, Supabase,
dependências financeiras e todas as demais resoluções permaneceram idênticos.
Nenhum override nem `npm audit fix` foi utilizado.

Depois de `npm ci --ignore-scripts`, `npm explain undici` confirmou 7.30.1.
As duas auditorias retornaram código 0 e zero vulnerabilidades conhecidas.
Isso descreve a base consultada nesta data, sem garantir ausência de falhas futuras
ou cobrir o undici embutido no próprio Node como se fosse essa resolução npm.

### Risco residual comprovado: undici do runtime Node

`process.versions.undici` retorna **7.21.0** no Node canônico 24.14.0 e 7.29.0 no
Node global 24.20.0. São componentes distintos de `node_modules/undici`; a alteração
do lockfile não substitui o `fetch` nativo do Node. A versão embutida do runtime
canônico se enquadra nos intervalos dos advisories consultados.

Uma sondagem adicional em Node 24.14.0 serviu somente texto sintético em HTTP
`127.0.0.1`, porta efêmera, com digest SHA-256 de outro texto. Resultados:

| Cliente / token SRI | Resultado |
| --- | --- |
| `fetch` nativo / `sha256` | Rejeitou resposta divergente, como esperado |
| `fetch` nativo / `SHA256` | **Aceitou resposta divergente: bypass reproduzido** |
| `fetch` de undici npm 7.30.1 / `SHA256` | Rejeitou resposta divergente, como esperado |

O endpoint foi encerrado na própria sondagem. Nenhum dado financeiro, serviço
externo ou indisponibilidade foi provocado. Busca no código do produto/scripts,
domínio e testes SQL/API não encontrou uso de `integrity:` ou `EventSource`;
essa observação não demonstra ausência de exposição por dependências ou outros
caminhos, nem elimina o defeito do runtime. Não foi realizado PoC de DoS.

**Proposta separada, não implementada:** revisar uma release de segurança Node
24.x que incorpore os patches dos advisories, verificar o componente embutido,
atualizar a versão canônica em tarefa própria e repetir a regressão integral.
Preservar `.nvmrc` foi requisito explícito desta manutenção. O Node 24.20.0
previamente instalado também embute versão abaixo de 7.30.1; simplesmente voltar
a ele não comprova correção. Até essa revisão, zero achados npm se refere à árvore
de pacotes auditada, **não ao runtime completo**.

## GitHub Actions

Releases estáveis e action.yml/README oficiais conferidos antes da atualização.
Os SHAs completos foram confirmados por `git ls-remote` dos repositórios oficiais.

| Action anterior | Release selecionada | SHA fixado |
| --- | --- | --- |
| checkout@v4 | [v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| setup-node@v4 | [v7.1.0](https://github.com/actions/setup-node/releases/tag/v7.1.0) | `949feb2413d6458794dcd2491c4babbbce0c15c1` |
| upload-artifact@v4 | [v7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |

Compatibilidade analisada:

- As Actions usam runtime Node 24 do runner; isso é distinto do Node 24.14.0 do
  projeto, ainda selecionado por `.nvmrc` nos quatro jobs. Requerem runner
  >=2.327.1, compatível com os runners hospedados `ubuntu-latest` existentes.
  O log consultado do job first-use no workflow #80 registra runner **2.338.0**
  e Ubuntu 24.04.5, acima do mínimo; não foi adotado runner self-hosted.
- [Checkout](https://github.com/actions/checkout/blob/v7.0.1/README.md): ESM,
  credenciais fora de `.git/config` e recusa de checkout inseguro de forks em
  `pull_request_target`/`workflow_run`. Aqui os eventos continuam `push` e
  `pull_request`; nenhuma opção para ignorar essa proteção foi habilitada.
  `persist-credentials: false` evita conservar token para os scripts de teste,
  que não precisam de operações Git autenticadas. Não há Docker container action
  executando Git autenticado, caso que exigiria runner >=2.329.0.
- [Setup Node](https://github.com/actions/setup-node/blob/v7.1.0/README.md): ESM e
  remoção do token fictício de registry. Não usamos `registry-url`, `always-auth`,
  Yarn Classic ou publicação npm. `cache: npm` preservado, com lockfile raiz
  explícito em `cache-dependency-path`; cache não substitui `npm ci`.
- [Upload Artifact](https://github.com/actions/upload-artifact/releases/tag/v7.0.0):
  ESM e upload sem zip opcional. O padrão `archive: true` foi preservado, adequado
  aos múltiplos arquivos. Nomes distintos por job e paths existentes mantidos.
  Arquivos ocultos seguem excluídos pelo padrão da Action; nenhuma ampliação de
  permissões. O projeto usa github.com, não GitHub Enterprise Server.

Todos os comandos e sua ordem por job foram comparados com origin/main.
Permanecem quatro jobs, `contents: read`, instalação pelo lockfile, domínio,
SQL/RLS/API, componentes, builds, Playwright e limpeza `if: always()` nos dois
jobs de banco. Artefatos Auth continuam somente PNGs fictícios aprovados;
traces/vídeos/screenshots automáticos/storageState autenticados permanecem
desativados na configuração. Foi acrescentada exclusão explícita de
`test-results/auth/**` ao upload demonstrativo. Nenhum teste/asserção/timeout
foi removido, pulado adicionalmente ou relaxado.

`actionlint` 1.7.12 portátil, obtido da release oficial e verificado por SHA-256,
aprovou o workflow. A comparação estática também passou; a primeira versão da
sondagem confundia o gatilho `push` com um job, corrigida para inspecionar somente
o bloco `jobs`, sem alteração adicional no workflow para contornar o diagnóstico.
Execução real das novas Actions no GitHub depende de publicação autorizada futura.

## Falha adicional investigada — navegação do helper E2E

A primeira suíte Auth integral terminou com **59 aprovados e uma falha** no
WebKit/S2 1440px (7,0 min). A jornada e suas asserções financeiras concluíram;
a guarda de `pageerror` recusou quatro mensagens de acesso de fetch referentes
às leituras iniciais do Panorama: movimentos, resumo, categorias e cartões.

Instrumentação temporária com nomes de fases (sem headers, tokens ou corpos)
e três execuções isoladas do cenário original produziram **duas aprovadas e uma
falha** (58,1 s). As quatro exceções ocorreram na fase
`hard-navigation-from-dashboard`, durante `page.goto('/app/cartoes')` do helper
de login, após o saldo inicial ficar visível, enquanto as leituras do Panorama
estavam iniciando. A instrumentação foi removida após o diagnóstico.

Não foi necessário alterar CORS, SDK, permissões, SQL ou código do produto.
O helper agora aciona o link real de Cartões na navegação responsiva da SPA,
confere a URL e exige que `performance.timeOrigin` permaneça idêntico. Isso
exercita a navegação do usuário sem criar uma troca artificial de documento no
meio das consultas. O reload explícito posterior continua exercitando acesso
direto/recriação de documento. A guarda integral de exceções, todas as asserções
financeiras e os timeouts permanecem; não há filtro de mensagens ou retry oculto.

Um [relato no repositório Playwright](https://github.com/microsoft/playwright/issues/42823)
descreve mensagens semelhantes durante hard navigation no WebKit/Windows; é
contexto, não prova de causa exclusiva no Playwright. A correção aqui se apoia
na fase observada e na navegação efetivamente implementada pelo app.

## Documentação e roteiro humano

AGENTS, README, estado atual, relatório S2 e índice agora refletem S0–S2 na main.
Os cabeçalhos de contexto dos planos/contratos S2 e de decisões S0 foram alinhados
ao merge, sem alterar regras aprovadas. O diagnóstico Windows continua histórico,
com atualização separada indicando o encerramento do PR #11 e desta pendência npm.

[CHECKLIST_VALIDACAO_MANUAL.md](CHECKLIST_VALIDACAO_MANUAL.md) contém 40 cenários
com passos, resultado esperado, estado NE e modelo de falha. Abrange jornadas
S0–S2, erros/recuperação, responsividade, temas, privacidade, teclado, foco,
contraste, leitor de tela, zoom e aparelhos físicos. Nenhum teste humano foi
marcado como aprovado. Documentos históricos continuam identificados como tais.

## Validação técnica desta manutenção

Windows 11/Docker Desktop com WSL 2. Para executar com a versão canônica sem
alterar a instalação global Node 24.20.0, foi utilizado Node 24.14.0 portátil,
npm 11.9.0, baixado de nodejs.org e conferido com SHASUMS256 oficial:
`313fa40c0d7b18575821de8cb17483031fe07d95de5994f6f435f3b345f85c66`.
Binários/sondagens locais ficam sob `.supabase/`, ignorados pelo Git; não são
dependências novas do projeto. Navegadores Chromium/WebKit da versão Playwright
fixada foram instalados. Testes de banco e E2E são executados sequencialmente,
sem duas suítes na porta 4173 e sem E2E junto à regressão de concorrência.

| Verificação | Resultado efetivo |
| --- | --- |
| `npm ci --ignore-scripts` | Aprovado com Node 24.14.0/npm 11.9.0; lockfile reproduzível |
| `npm run check` | Lint/tipagem aprovados; domínio 19/19, inclusive nova execução após alterar helper E2E |
| `npm run web:typecheck` | Aprovado |
| `npm run web:test` | 46/46 em dez arquivos |
| `npm run web:build` | Aprovado |
| `npm run db:start` | Aprovado, somente stack local |
| `npm run db:reset` | Aprovado; 19 migrations S0/S1/S2 reaplicadas |
| `npm run test:sql` | SQL S0 aprovado; ROLLBACK final |
| `npm run test:db` | 73/73, zero falhas/skips; 36,65 s |
| `npm run db:lint` | Aprovado, sem erro/warning |
| `npm run db:advisors` | Aprovado: 36 achados, nenhum bloqueante; 11 WARN definer intencionais, 15 INFO de FKs e dez INFO de índices sem uso; exceções intactas |
| `npm run web:e2e` | 17 aprovados, uma captura duplicada WebKit ignorada intencionalmente; 1,5 min |
| `npm run web:local:build` | Aprovado; configuração pública presente e chave administrativa ausente do bundle |
| `npm run web:e2e:auth` | Final: 60/60 aprovados, zero falhas/skips, 6,9 min; primeira execução 59/60 registrada na investigação acima |
| Repetição diagnóstica original, WebKit S2 1440px | 2 aprovados/uma falha na fase de hard navigation; instrumentação removida |
| Regressão isolada após correção, WebKit S2 1440px | 3/3 aprovadas, 57,7 s, sem suprimir exceções |
| `npm run db:stop` | Aprovado; stack local encerrada após a suíte integral |
| Auditoria npm completa e sem dev | Ambas aprovadas, zero achados após instalação |
| Sondagem SRI do runtime | Bypass nativo reproduzido; pacote npm corrigido rejeita; pendência separada de Node |
| actionlint 1.7.12 | Aprovado |
| Comparação estática de CI | Comandos/ordem/jobs/permissões/Node/limpeza preservados |
| Links Markdown locais | 65 destinos verificados em 13 documentos alterados/novos |

Capturas históricas versionadas foram copiadas antes dos E2E. As 45 capturas
fictícias que mudaram foram conservadas separadamente sob
`.supabase/maintenance-evidence/current/docs/evidencias/`; os 58 PNGs históricos
foram preservados/restaurados byte a byte, sem reescrever evidência antiga.
Nenhum teste técnico obrigatório foi omitido. A avaliação humana e o CI real do
novo workflow permanecem pendentes; este último exige publicação não autorizada
nesta tarefa. A falha inicial e a reprodução diagnóstica não foram apagadas ou
declaradas aprovadas retroativamente.

## Limites e pendências

Sem alterações de migrations, domínio financeiro, RPCs, RLS, saldos, contratos de
cartões, idempotência ou compensação. S3 não iniciada. Sem dados reais, serviços
pagos, projeto hospedado, migration remota ou deploy.

Pendentes: validação humana do checklist, publicação autorizada da branch e CI
integral do novo SHA, revisão/merge pelo proprietário. Permanecem os requisitos
futuros de beta (exportação/exclusão, privacidade, backup/restauração) e o ensaio
de carga prolongado já documentado, fora desta manutenção. Auditorias devem ser
repetidas quando a base de advisories ou as dependências mudarem.
Também fica pendente a atualização de segurança do runtime Node descrita acima;
esta entrega não deve ser apresentada como correção integral desse componente.

## Organização dos commits locais

- `5c5ab20`: atualização transitiva de undici; somente três campos do lockfile.
- `bc4615e`: Actions estáveis por SHA, credenciais Git não persistidas e proteção
  explícita dos artefatos Auth; comandos e cobertura preservados.
- `1cf9b2e`: helper E2E usa o link real para Cartões e verifica a preservação do
  documento; guarda de exceções, reload e asserções financeiras mantidos.
- Documentação e checklist em commit próprio, após concluir a validação integral.

A branch parte de `38845f1`. Nenhum push, PR ou merge é aberto automaticamente.
