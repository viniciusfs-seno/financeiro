# Pós-M5 — investigação dirigida do input de regras S3

## Referência e conclusão

Investigação local de 13/11/2026, branch `fix/s3-rules-webkit-input`, derivada
da main `72b4f5b0c79324115e2ab04c4806bc2c9d074c52`. Esse é o código de produto
exercitado; este registro posterior não modifica esse código.

**Causa inconclusiva. Nenhuma correção de produto ou sincronização aplicada.**
Não foi reproduzida a perda de texto observada no WebKit remoto. Os controles
não demonstraram que aguardar categorias ou regras seja necessário para digitar.
Acrescentar essa espera ao teste original seria, neste momento, especulativo.

Origem: [CI 43291363363](https://github.com/viniciusfs-seno/financeiro/actions/runs/43291363363),
PR [#27](https://github.com/viniciusfs-seno/financeiro/pull/27), HEAD
`c9e0999843d18283e7e859337792849731e57adc`.
O log remoto confirma 215/216 Auth: em `imports.spec.ts`, a jornada
`S3: regra explícita sugere categoria sem alterar dinheiro` passou em Chromium
e falhou em WebKit após `fill()`, aguardando o valor do campo por cinco segundos.
O locator encontrou o input com valor vazio. A falha precedeu a confirmação da
regra e a importação. Não há coleta histórica de eventos ou identidade do input
que permita distinguir evento ausente, perda posterior de estado ou remontagem.

O PR #27 altera somente testes da Central e seu diagnóstico; não altera S3,
React, regras ou navegação. O PR documental #26 e o PR #27 foram consultados
sem mutações, permanecendo Draft nos HEADs de referência `1df3445` e `c9e0999`.
Main local/remota confirmadas em `72b4f5b`. Nenhum rerun remoto foi solicitado.

## Leitura do ciclo de vida

- `ImportRules` mantém `pattern` em estado controlado. A leitura inicial de
  `personal_import_rules` atualiza `rules`; não limpa `pattern`.
- A leitura de categorias por `usePage` atualiza o catálogo e o loading. Não
  substitui, por contrato do componente, o estado local do formulário.
- A limpeza explícita do texto ocorre após gravação conhecida ou cancelamento
  de edição; esses passos ainda não tinham ocorrido na falha remota.
- O formulário aparece enquanto o catálogo carrega. A revisão fica desabilitada
  durante esse loading; o input permite digitação. Portanto, disponibilidade da
  categoria para selecionar e disponibilidade do input para digitar são condições
  diferentes.
- `PersonalSpace` move o foco para o título em `useLayoutEffect` durante a
  navegação. Mudar foco não demonstra perda de estado. `SessionSpace` mantém a
  chave por usuário e o callback RPC estável na navegação SPA; não foi encontrada
  atualização de sessão causada por esse clique que necessariamente remonte a tela.
- `navigateArea()` aguarda o clique, não o commit React. Locators de interação
  ainda executam sua própria espera de presença/visibilidade/habilitação. Isso
  merece observação dirigida, mas não demonstra defeito sistêmico do harness.

## Experimentos sintéticos

Node canônico 24.22.1; Playwright 1.64.1; build conectado de produção; servidor
Vite preview local; banco e Auth do harness protegido. Um worker, timeout e
política de artefatos originais, sem retry, sleep, segundo fill ou tecla auxiliar.
Nenhum reset. O Docker Desktop estava parado e foi iniciado normalmente; o
harness reutilizou o volume existente.

Uma cópia temporária do teste usou os helpers originais e preservou toda a
jornada financeira. Foi gerada localmente, não constitui uma alteração final
de `imports.spec.ts` e não será dependência do CI.

| Experimento válido | Chromium | WebKit | Evidência |
| --- | --- | --- | --- |
| Jornada original sem coletor | Não repetida | 1/1 | Regra, sugestão, importação e saldos originais aprovados |
| Jornada original com coletor | 1/1 | 1/1 | Evento input, texto esperado, mesma instância até a revisão; jornada completa aprovada |
| Inicialização concluída antes de digitar | 1/1 | 1/1 | Texto preservado e elemento conectado |
| Categorias retidas até depois da digitação | 1/1 | 1/1 | Liberação explícita da resposta real não apagou texto |
| Regras retidas até depois da digitação | 1/1 | 1/1 | Liberação explícita da resposta real não apagou texto |

Nos controles, `page.route()` reteve a resposta HTTP real de apenas uma leitura
por vez, usando uma Promise liberada explicitamente depois de verificar o texto.
Não foram fabricadas respostas nem alterados eventos de entrada. Após a liberação,
o teste verificou a categoria disponível, a revisão habilitada, o texto e a
conexão do elemento original. Saldo continuou em 100000 centavos e nenhuma regra
foi gravada nesses controles. A jornada original completa conservou os asserts
de categoria e dos saldos 100000 antes / 90000 depois da importação explícita.

Em todos os seis controles finais: um evento `input` observado com valor esperado;
um evento `change` observado ao sair do campo; foco no input depois do fill e da
conclusão das leituras; elemento 1 permaneceu conectado e com o texto esperado;
nenhum `pageerror`. O foco inicial no título não impediu a digitação.

Na jornada instrumentada, o checkpoint logo após o clique ainda encontrou a rota
de regras sem o input. A autoespera normal do fill encontrou o elemento assim que
montado, entregou o evento e conservou o texto. Isso comprova uma transição de
montagem observável no controle bem-sucedido, não a causa da falha histórica.

A calibração saiu e retornou por links SPA: a coleta distinguiu ausência do input,
desconexão do elemento 1 e novo elemento 2 vazio. Esse reset é esperado após
desmontagem deliberada e não reproduz perda durante a digitação.

### Falhas do experimento, separadas da aplicação

As execuções preliminares também são registradas; não contam como aprovações:

1. Primeira execução instrumentada: 2 jornadas completas passaram; os 6 controles
   falharam somente na calibração final, que inspecionava `isConnected` imediatamente
   após clicar para sair, antes do commit da navegação. Os asserts anteriores de
   digitação, leitura tardia e saldo já tinham passado. A calibração foi corrigida
   para aguardar a ausência real do campo, sem temporizador.
2. Segunda execução dos controles: 5 passaram; 1 WebKit terminou com callback de
   interceptação ainda em voo no teardown após o retorno SPA. Não foi perda de texto.
   As rotas passaram a ser encerradas com `unrouteAll({behavior:'wait'})` antes da
   calibração de saída, e erros de interceptação passaram a ser sanitizados.
3. Nessa falha de teardown, o erro automático de `route.fetch()` imprimiu cabeçalhos
   de uma sessão exclusivamente sintética local na saída da ferramenta. Eles não
   integram este registro, a coleta JSON ou qualquer commit. Essa limitação do
   interceptador temporário impede tratá-lo como coletor publicável sem revisão
   adicional. Não foram produzidos traces, vídeos ou screenshots Auth.
4. Execução final dos controles: **6/6**, em 18,2 segundos. Não houve nova série de
   repetições depois disso.

## Comandos e validações

Comandos executados via `rtk proxy`, usando o Node em
`.supabase/tools/node-v24.22.1-win-x64/node.exe`:

- `scripts/local-db.mjs start`: inicialização sem reset.
- `scripts/local-web.mjs build`: aprovado; código da main de referência.
- Runner Playwright com `--config apps/web/playwright.auth.config.ts`, arquivo
  `apps/web/e2e-auth/imports.spec.ts`, `--project webkit` e grep da jornada:
  **1/1**, 13,1 segundos de execução total.
- Cópia local `s3-investigation.local.spec.ts`: jornada completa instrumentada
  **2/2**, mais as rodadas de calibração descritas acima; controles finais **6/6**.
- Vitest, a partir de `apps/web`, `src/features/imports/Rules.test.tsx`: **2/2**,
  38,45 segundos. A primeira invocação a partir da raiz não descobriu arquivos;
  foi corrigido o diretório de execução, sem alterar testes/configuração.
- `tsc --noEmit -p apps/web/tsconfig.json`: aprovado após remover a cópia temporária.
- ESLint dirigido de `imports.spec.ts`, `navigation.ts`, `Rules.tsx` e
  `Rules.test.tsx`: aprovado, sem alterações nesses arquivos.
- `scripts/check-local-bundle.mjs`: aprovado.
- Hashes das 61 migrations contra a main de referência: intactos. As 64 capturas
  históricas também permaneceram intactas, sem restauração necessária.

Os auxiliares e JSON sanitizados ficam em `.supabase/s3-*`, ignorados. A cópia
temporária foi arquivada ali e removida do diretório E2E; os testes versionados
não dependem desses arquivos. Nenhuma suíte integral Auth/Core/Database/Demo
foi repetida. Estes resultados são locais e não alteram o resultado do CI #27.

## Limites e encaminhamento

Não há reprodução causal nem teste antes/depois de uma correção: nenhuma correção
foi inventada. Os controles enfraquecem a hipótese simples de que uma resposta
tardia de categorias/regras limpa o input, sem excluir outras ordens de eventos,
carga do runner, atualização de sessão ou falha de integração WebKit/React.
Não foi demonstrado P1/P2 financeiro ou de autorização; a confiabilidade S3 continua
inconclusiva. Não é possível aceitar unilateralmente esse risco como resolvido.

A fixture temporal da Central tem causa comprovada e patch separado no PR #27.
C06 permanece inconclusivo e rastreado na issue #25. Não há prova de causa comum
com este input S3. Não é recomendada uma refatoração geral dos testes.

Próxima evidência recomendada, sujeita a autorização de publicação: observador
passivo e sanitizado somente nessa jornada, instalado antes da navegação, com
sequência monotônica, presença/identidade local do campo, eventos input/change,
foco por categoria, valor esperado como booleano, rotas como enums, contador de
documentos e estados HTTP por método permitido. Capturar no catch da asserção,
antes do teardown, preservando o erro original; fallback de afterEach sem lançar
erro de coleta. Sem interceptação de rede no CI, sem internals React obrigatórios,
sem corpos, URLs completas, IDs de negócio ou artefatos Auth. O observador não
deve adicionar uma espera de prontidão ainda não justificada nem corrigir o valor.

**Não recomendar PR corretivo de sincronização neste estado.** Uma proposta futura
de PR exclusivamente diagnóstico pode ser revisada separadamente. Nenhum push,
PR, merge, rerun remoto ou alteração dos PRs #26/#27 nesta investigação.
Gate A preservado com ressalvas somente para a base anteriormente validada;
Gates B e C continuam bloqueados. Sem beta, operação externa ou dados reais.

## Etapa posterior — observabilidade passiva autorizada, 13/11/2026

Entrada confirmada em `90963c33f0d3b3e18fa45faf570fbeb973e34150`, árvore limpa,
mesma main e mesmos HEADs remotos dos PRs #26/#27, ambos ainda Draft. A autorização
desta etapa permite somente instrumentação e validação local; não publicação.
As conclusões e limitações anteriores permanecem válidas.

### Implementação restrita à jornada

`observeRuleInput` fica no próprio `imports.spec.ts`, sem auxiliar versionado ou
dependência em `.supabase/`. Apenas a jornada afetada o instala, depois do setup e
antes dos cliques SPA para regras. O fill e o assert originais foram preservados,
assim como toda a sequência de regra, sugestão, importação, categoria e saldos.

- Listeners nativos passivos, em captura, filtram exclusivamente o input associado
  ao label conhecido. Observam `input`, `change`, `blur` e `focusin`; não alteram
  foco, valor, setter, eventos, React ou propagação.
- Um `MutationObserver` observa apenas `childList` dos filhos diretos de
  `#main-content`; outro observa somente a pequena seção de regras enquanto ela
  existe. Não há observação global/subtree da aplicação, polling, timer ou interceptação.
- Identidade efêmera numérica por nó em `WeakMap`, presença, conexão, retângulos de
  layout/atributo hidden, habilitação, categoria de foco, comprimento, vazio e
  correspondência booleana ao texto esperado. O indicador de retângulos não é
  homologação de visibilidade sob todas as combinações de CSS/oclusão.
- Até 32 eventos DOM e 8 eventos técnicos, total máximo 40. Cada buffer tem sua
  própria sequência e tempo monotônico relativo; os dois relógios têm origens
  distintas e não devem ser comparados como timestamps causalmente exatos.
- Node observa navegação do frame principal, carregamento de documento, ocorrência
  de erro JavaScript sem mensagem e status HTTP apenas dos dois métodos conhecidos.
  Status de resposta não comprova término do parse nem atualização do estado React.
  Não são lidos headers, cookies, corpos, mensagens de erro ou payloads.
- Rotas saem somente como `rules`/`other`/`unknown`. Nada de URL completa, identidade,
  dados financeiros, texto bruto do input ou DOM. Os checkpoints aceitam apenas
  categorias fixas. Nenhum dado é persistido no navegador.
- Uma recarga inesperada incrementa o contador de documentos e perde o buffer DOM,
  que será reportado indisponível; não reinstala o coletor nem recupera a operação.
  A captura não é garantida se o navegador/contexto já tiver sido destruído.

São quatro checkpoints explícitos, sem esperar qualquer condição nova do produto:
antes/depois do fill, após o assert e após selecionar categoria. A coleta termina
antes de revisar a regra; `stopped` distingue esse histórico de uma captura ativa
caso uma etapa posterior falhe. Cleanup também ocorre em `finally`.

Somente o catch da jornada emite uma linha `S3_INPUT_DIAGNOSTIC` com o JSON permitido,
capturando um snapshot fresco `failure` antes de relançar o mesmo erro. Esse
snapshot é necessário porque mudanças de propriedade `value` podem não gerar
eventos ou mutações observáveis. Ele não reativa os observers após cleanup.
Erro de leitura, observer, serialização ou emissão
não substitui a falha original. Sucesso não emite resumo nem cria artefatos.
Trace, vídeo, screenshot e política do workflow permanecem intactos.
O coletor não copia a mensagem do erro; o reporter continua tratando o assert
original como já fazia, sem enfraquecê-lo para omitir sua evidência funcional.

### Provas desta etapa

Mesma configuração Auth/código de produto da main; build conectado já existente,
sem alterações no bundle. Execuções pelo Node canônico e runner local com PATH
canônico, sem suíte integral ou loops para buscar o sintoma raro:

| Prova | Resultado |
| --- | --- |
| Jornada original instrumentada no coletor final | Chromium 1/1 (2,4s), WebKit 1/1 (4,4s) |
| Calibração isolada e página seguinte, nos dois browsers | 4/4 no coletor final |
| Tipagem web, incluindo a calibração temporária corrigida | Aprovada |
| ESLint de `imports.spec.ts` | Aprovado |

Rodada conjunta final: **6/6 em 16,1s**. Antes disso, jornada e calibrações passaram
6/6 em 17,2s; o metadado `stopped` foi validado por 4/4 calibrações em 8,2s. A revisão
posterior identificou a necessidade do snapshot fresco no catch; essa mudança
justificou a rodada final de seis casos, incluindo assert de evento `failure` na
captura. Não foram tentativas de reproduzir cegamente a intermitência. Contagens
são etapas, não casos únicos.

A calibração usou o DOM real da tela e um texto sentinela sintético diferente do
esperado: houve `input`, `change`, `blur`, montagem e identidade 1. O resumo não
continha a sentinela bruta. Uma asserção intencionalmente falsa foi capturada:
o mesmo objeto de erro foi relançado, inclusive quando o emissor também lançou
erro. Antes da falha, nada foi emitido. Checkpoints excedendo a capacidade deixaram
o total final em 37/39 eventos, dentro de 40. Cleanup devolveu os listeners Node ao estado
inicial e desativou os observers; a página seguinte não possuía o coletor.

Falhas intermediárias, não de produto: a primeira calibração contou incorretamente
o comprimento da sentinela (25); foi substituído por seu comprimento calculado.
As jornadas funcionais passaram nessa rodada. A primeira tipagem da prova local
também recusou `listenerCount`, disponível no runtime mas ausente no tipo `Page`;
a inspeção exclusivamente local recebeu tipo explícito e a tipagem passou. Essas
correções não alteraram regras, produto ou asserts financeiros.

Calibração/gerador e JSON ficam ignorados em `.supabase/s3-passive-*`; a cópia
temporária não integra os testes finais nem será necessária no CI. Não houve
interceptação, header Auth na saída desta coleta, segundo fill, ação de recuperação,
timeout ampliado, retry, sleep ou skip.

### Impacto e parecer

O controle anterior instrumentado registrava 2,4s/4,6s para a jornada nos dois
browsers; a rodada final desta etapa registrou 2,4s/4,4s. São observações descritivas, não benchmark
controlado nem prova de impacto nulo. Avaliações por protocolo, callbacks de
observer e leitura de geometria têm custo e podem alterar a ordem/timing de uma
corrida. Não há espera artificial de prontidão, mas esse efeito permanece possível.

**Causa remota continua inconclusiva.** Não foi comprovada remontagem histórica,
perda de evento ou relação com C06. Nenhum defeito financeiro/de segurança novo
demonstrado; risco de confiabilidade e de influência da própria observação permanece.

Parecer: coleta suficientemente restrita para uma futura execução de CI, com as
limitações acima. Recomenda-se **publicar no PR #27 somente após autorização
específica**, evitando um PR concorrente para o mesmo bloqueio de validação. Esta
recomendação não autoriza merge, rerun, aceitação do risco ou encerramento do Gate A.
Nenhuma publicação nesta etapa; Gates B/C continuam bloqueados.
