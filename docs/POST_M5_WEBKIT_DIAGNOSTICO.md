# Pós-M5 — diagnóstico dirigido do Auth/WebKit

## Procedência e limites

Base: `7fcbeeec019d744cb9042e729a22aebeacaa7188`, merge do PR23.
Branch local: `fix/post-m5-webkit-auth`. Sem autorização de publicação.
Origem: CI42723079385, job first-use129521664214, 210/212 Auth.
Core226, SQL/API528+restore3 e web199+35Demo/PWA/1skip desse CI passaram.
Essas provas remotas não são execuções locais desta correção.

## Fatura ausente: defeito temporal da fixture, reproduzido

A jornada da Central criava uma compra na data financeira corrente usando
fechamento10/vencimento17 e exigia sempre uma fatura visível. O contrato S2
coloca compras na data do fechamento no ciclo seguinte. A consulta padrão
`get_personal_cards` usa horizonte de um mês a partir do corte. `InvoiceLane`
filtra por vencimento dentro desse horizonte, sem antecipar a saída de caixa.

Em 10/11/2026 UTC, o PostgreSQL real retornou:

| Campo | Valor |
|---|---|
| Data financeira/corte | 2026-11-10 |
| Horizonte padrão | 2026-12-10 |
| Fechamento da fatura da compra | 2026-12-10 |
| Vencimento | 2026-12-17 |
| Pertence ao horizonte | Não |

O DOM local mostrou consulta concluída e nenhuma fatura no horizonte, sem
estado de erro. A expectativa de um item estava errada. O caso original falhou
no WebKit e, na comparação instrumentada, em ambos os navegadores. Não houve
erro de parser, de renderização ou de semântica financeira demonstrado.
O teste remoto ocorreu em 10/11 UTC, embora em Fortaleza ainda fosse 09/11.

Correção exclusiva da fixture positiva: antes do dia16 usar fechamento16 e
vencimento23; a partir do dia16 usar fechamento1 e vencimento8. Assim o próximo
vencimento está dentro de um mês, inclusive em meses curtos. A própria RPC
precisa comprovar uma única fatura e seu pertencimento ao horizonte antes da
verificação visual. No commit b9c5ba7, uma virada de data também podia causar
falha por igualdade de metadados de relógio; a revisão abaixo corrige isso.

Nova regressão negativa: fechamento e vencimento no dia corrente levam a
fatura posterior ao horizonte. Exige prova na RPC, consulta concluída no DOM,
zero itens, saldo bancário inalterado e resposta financeira idêntica após a
leitura. Não altera horizonte, faturas, filtro ou dinheiro para obter aprovação.

## C06: causa histórica ainda inconclusiva

O CI aguardou o campo de D após clicar em Confirmar devido. Não capturou estado
do diálogo ou do host. Os coletores existentes não abrangiam esta jornada.
Não há evidência de RPC falha, revisão obsoleta, draft anterior ou erro React.

`OccurrenceForm` renderiza o campo para C06 sem depender das consultas de
opções. `SessionDecisionHost.open` preserva um draft anterior por segurança;
isso não foi demonstrado como causa. `openFirst` faz navegação completa antes
do primeiro C06, portanto não se deve presumir que o draft C01 anterior tenha
sobrevivido a essa navegação. O timeout observado não atravessou meia-noite.

A jornada agora instala o coletor sanitizado existente antes das operações e
separa a etapa C06: ausência de diálogo anterior, diálogo com título correto,
foco no título, campo visível e preenchimento dentro desse diálogo. Nenhuma
espera arbitrária, retry, timeout maior ou mudança de produto foi introduzida.
O coletor captura antes do teardown em falha, sem tokens, valores, IDs de
negócio ou corpos de resposta. Uma navegação completa posterior reinicia a
coleta do documento: snapshots verdes ao final não provam o estado do C06
anterior. Esses resultados não constituem uma correção causal do timeout.

## Validação e escopo

- Original WebKit: 1 aprovado/1 falho, 30,8s; a falha foi a fatura.
- Comparação anterior à correção da fixture: 2 aprovados/2 falhos, 49,0s;
  C06 passou nos dois navegadores; a fatura falhou nos dois com datas acima.
- Após correção: 6/6 dirigidos Chromium/WebKit, 45,5s, incluindo a regressão
  negativa de horizonte. Sem skips novos.
- Host de operações e formulários: 22/22 componentes, 48,21s.
- Arquivo completo de recorrências no WebKit: 17/17, 2,2min, incluindo replay,
  revisão obsoleta, evidências invalidadas, C13/C11, calendário e mobile.
- Tipagem web, lint do arquivo alterado, build local e verificação de bundle
  aprovados. Nenhuma chave administrativa no bundle.

O relatório local `.supabase/POST_M5_DIAGNOSTICO_WEBKIT.md` registra a execução
correlata final, commits, hashes e decisão sobre a integral Auth.

Não foi executada integral Auth: não há mudança de produto e uma integral
verde não demonstraria a causa do timeout ainda inconclusivo. O recorte
financeiro relacionado foi executado uma vez em sequência, sem reruns cegos.

Nenhum arquivo de produto, migration, writer, domínio, configuração de CI,
timeout ou política de artefatos Auth foi modificado. As 61 migrations,
invariantes V/D/E, faturas S2, exclusão simulada, restore que falha fechado,
piloto desligado e SMTP local permanecem preservados.

GateA continua PENDENTE: uma falha possui causa/correção de teste comprovadas;
a outra permanece sob diagnóstico. Não declarar o CI remoto aprovado nem
homologação universal. Publicação do PR corretivo depende de autorização nova.
GatesB operacional e C de convites continuam bloqueados/não autorizados.

## Revisão independente pré-PR de b9c5ba7

O commit original contém somente este documento e `recurrences.spec.ts`.
Os arquivos `.supabase/POST_M5_DIAGNOSTICO_WEBKIT.md` e
`.supabase/post-m5-collect.mjs` são ignorados e não são importados pelo teste.
O coletor importado é `e2e-auth/c05-diagnostic.ts`, já versionado na main.
Não há caminhos absolutos Windows nessas dependências de execução.

### Calendário e achado de manutenção P3

Matriz local pequena: 11 datas × duas fixtures = 22 verificações usando
`private.card_cycle` real. As configurações são extraídas do teste sob revisão;
não foi escrito outro calendário como oráculo. Cards/identidade sintéticos
foram criados por RPC em transação, constraints conferidas e tudo revertido.
Saldo inalterado e identidade ausente após rollback foram verificados.

| Data civil | Vencimento positivo | Horizonte | Vencimento negativo |
|---|---|---|---|
| 2026-11-10 | 2026-11-23 | 2026-12-10 | 2027-01-10 |
| 2026-12-31 | 2027-01-08 | 2027-01-31 | 2027-02-28 |
| 2027-01-31 | 2027-02-08 | 2027-02-28 | 2027-03-31 |
| 2027-02-28 | 2027-03-08 | 2027-03-28 | 2027-04-28 |
| 2028-01-01 | 2028-01-23 | 2028-02-01 | 2028-03-01 |
| 2028-01-30 | 2028-02-08 | 2028-02-29 | 2028-03-30 |
| 2028-02-15 | 2028-02-23 | 2028-03-15 | 2028-04-15 |
| 2028-02-16 | 2028-03-08 | 2028-03-16 | 2028-04-16 |
| 2028-02-29 | 2028-03-08 | 2028-03-29 | 2028-04-29 |
| 2028-03-15 | 2028-03-23 | 2028-04-15 | 2028-05-15 |
| 2028-03-16 | 2028-04-08 | 2028-04-16 | 2028-05-16 |

As mesmas verificações de inclusão/exclusão passaram com o horizonte do dia
seguinte, incluindo mudanças de mês/ano. São provas do calendário/filtro para
os casos listados, não simulação do relógio do navegador nem escrita financeira
futura. A fixture de onboarding usa UTC; `snapshot.as_of` é uma data civil
servida pelo banco, não a data local do processo Windows ou um timestamp JS.

Fragilidade P3 identificada no patch: `today` não é a data-base financeira.
O banco aceita `p_as_of` anterior e retorna separadamente `as_of` e `today`.
Uma leitura real com corte ontem confirmou essa distinção. Na calibração de
envelopes com apenas o relógio avançado, as duas igualdades antigas falham
apesar de a posição financeira permanecer idêntica. Isso não é uma reprodução
da causa C06 nem uma afirmação de que houve virada de data durante o teste.

Correção mínima: leituras de verificação usam `p_as_of:f.day` e exigem esse
`as_of`. A comparação antes/depois continua exata para horizonte, saldo,
transações e todos os demais campos, excetuando somente `today`, que precisa
ser não decrescente. A UI mantém sua consulta normal e seu filtro inalterado.

### Instrumentação C06 e CI limpo

As verificações do diálogo usam nome acessível exato e campo restrito ao
diálogo correto; falham na etapa correspondente com o timeout de assert já
existente. Foco no título corresponde ao contrato explícito do host/Radix,
não é usado como autoridade financeira. Não houve mudança na sequência de
cliques/confirmações, nos dados de intenção ou no UUID/replay.

Calibração sem Auth em Chromium/WebKit: clique sem montagem do diálogo e
RPC sintética com HTTP503 foram observados antes do fechamento da página.
O relatório preservou flags do DOM, método/status/duração e navegação, sem
corpo, credencial, URL completa, texto financeiro ou mensagem de erro crua.
Essa calibração não prova a causa do timeout real nem testa internals React;
no HTML sintético o coletor informou corretamente `supported:false`.

Limites P3: navegação completa reinicia eventos do documento; internals React
são best-effort e podem ficar indisponíveis; contagem de navegações não informa
qual rota estava aberta. A próxima melhoria opcional é classificar somente
rotas permitidas em enums, sem URL/query/IDs. Não foi acrescentada nesta revisão,
pois o patch já identifica ausência/título incorreto e falha/pendência de RPC;
causalidade de navegação ainda depende de evidência real.

O workflow `pull_request` executa `first-use` com Auth integral nos dois
navegadores e inclui automaticamente os testes deste arquivo. A branch não
dispara uma segunda execução por push. Não existe dependência dos auxiliares
locais. JSON Auth fica excluído de upload; em falha o coletor imprime apenas
JSON sanitizado nos logs normais do job. Trace/video/screenshot permanecem off.
A retenção dos logs continua a política vigente do GitHub Actions; não foi
alterada nem foi criado arquivo público de Auth. Se a página/runner morrer,
a coleta ainda pode ficar indisponível e não deve ser interpretada como sucesso.

O CI remoto poderá confirmar a fixture e os fluxos, além de fornecer uma nova
ocorrência sanitizada do C06 se houver falha. Uma aprovação verde não resolve
automaticamente a instabilidade histórica. Não houve novo P1/P2 financeiro
demonstrado. Parecer: PR corretivo com ressalvas, publicação ainda não autorizada.

### Provas desta revisão

- Matriz PostgreSQL: 22/22 configurações de calendário, com verificações para
  horizonte original e dia seguinte; rollback e saldo preservados. Inclui
  calibração da distinção `as_of`/`today` descrita acima.
- Calibração do coletor: 2/2 navegadores, sem autenticação, falha controlada
  capturada antes do fechamento; não são falhas do produto ou da suíte Auth.
- Commit b9c5ba7 sem ajuste adicional: 6/6 dirigidos, 53,1s.
- Fonte corretiva final: 6/6 dirigidos, 43,2s, Chromium/WebKit. Tipagem web e
  lint dos testes/coletor aprovados. Sem mudança de componente: não houve nova
  execução de componentes, build, Core, Database integral ou Auth integral.

Comando dirigido, usando Node24.22.1 canônico:

```text
node node_modules/@playwright/test/cli.js test --config=apps/web/playwright.auth.config.ts --project=chromium --project=webkit --grep "revisão prospectiva, pausa/retomada|Central separa consumo e fatura|Central não antecipa fatura"
node node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.json
node node_modules/eslint/bin/eslint.js apps/web/e2e-auth/recurrences.spec.ts apps/web/e2e-auth/c05-diagnostic.ts
```

Auxiliares locais opcionais `.supabase/post-m5-prepr-matrix.mjs` e
`.supabase/post-m5-prepr-collector.mts` guardam os procedimentos da matriz e
calibração; resultados em JSON igualmente ignorados. Não fazem parte do PR nem
são necessários para executar os testes versionados. O SHA do commit adicional
e o estado final ficam no relatório local e no histórico Git desta branch.

## PR24 publicado — ampliação diagnóstica autorizada

PR24 permanece Draft: https://github.com/viniciusfs-seno/financeiro/pull/24.
O primeiro CI do PR,42923083880 no HEADdd46db7,concluiu core226,SQL/API528 e
restore3,web199 e35Demo/PWA/1skip histórico com sucesso. Auth213/214 falhou
no WebKit na jornada de correção financeira,antiga linha52,antes do lançamento
bancário e da correção financeira. Callerlinha53/helperactionlinha19 esperou
o campo C06 por90s. As faturas positiva/negativa e o C06 da revisão prospectiva
passaram nos dois navegadores. Não houve rerun ou alteração de produto.

Esse cenário não tinha coletor; não foi obtida causa comum com o timeout
histórico da antiga linha128. O estado real do diálogo nessa falha é desconhecido.
A ampliação atual registra evidências, não corrige uma causa financeira/React.

### Checkpoints compartilhados e privacidade

`confirmDue` é usado pelas duas jornadas afetadas, mantendo clique, D, motivo,
prévia, confirmação e asserts financeiros. Antes do clique verifica rota por
booleano (sem imprimir URL), botão visível e ausência de diálogo anterior.
Depois verifica diálogo pelo nome acessível, foco, campo visível/habilitado e
preenchimento dentro dele. Não usa internals React para aprovar operações.

O coletor existente recebe checkpoints `before-c06`, `after-c06` e
`c06-open-failed`. A captura em catch ocorre após a falha do assert do passo,
antes de repropagar o mesmo erro; `afterEach` permanece como segunda tentativa.
Falhas do diagnóstico são absorvidas sem substituir o erro original. Não há
timeout novo, sleep, retry, skip, reenvio ou mudança de resultado financeiro.

Snapshots anteriores sobrevivem em memória no processo de teste mesmo após
navegação: no máximo oito checkpoints. Rota vira enum fixo; navegações e cargas
de documento são contadas, sem URL/query/IDs. Eventos do documento atual e
internals React continuam best-effort; uma página/runner irrecuperável ainda
pode impedir captura. A observação acrescenta leituras/IO, portanto um verde
instrumentado não prova ausência de corrida nem correção causal.

O campo é localizado por label/control nativo dentro do diálogo; o diagnóstico
verifica associação real e disabled efetivo, inclusive fieldset. Registra
formulário, campo, visibilidade, foco categorizado, recuperação visível, flags
do host e eventos de clique. Não grava DOM/textos financeiros/valores/UUIDs,
tokens/cookies/Auth, corpos de RPC ou erro bruto. Métodos/status/durações de RPC
continuam sanitizados. JSON permanece no diretório Auth excluído dos uploads;
console apenas em falha. Trace/video/screenshot e retenção não mudaram.

### Evidência local no DOM real

A jornada que falhou remotamente passou isolada no WebKit,1/1 em21,6s.
Antes do clique:calendar,zero diálogos,sem recuperação visível;host opcional
suportado,draft/request/prepared/busy/pending false. Depois:mesma contagem de
documentos,clique capturado e propagado,diálogoC06,formulário presente,campo
visível/habilitado,label associado,foco no título;draftvisibleC06 sem request
prévio. Chromium observou o mesmo. Isso descreve essas execuções,não a falha CI.

Calibração local real,4/4 em32,0s (dois cenários × dois navegadores):

- Clique C06 sintético interceptado antes do handler React:coletor observou
  clique recebido,nenhum diálogo e captura antecipada após o assert falhar.
  Nenhum produto foi alterado; a falha foi provocada apenas pela fixture.
- C01 com COMMIT/resposta perdida,minimizado e navegação SPA:ao clicar C06,
  host preservou corretamente a prévia do pedido original. A coleta distinguiu
  recuperação visível,draft/request/prepared existentes e título preview,sem
  formulárioC06. Replay manteve o payload original e não duplicou o pedido.

Portanto `open(next)` preservar draft é comportamento legítimo e observável.
Não foi demonstrado como causa histórica. Na navegação completa das jornadas
normais,as observações locais mostraram host novo/sem draft anterior; não
inferir que isso ocorreu no runner que falhou. Nenhuma correção de host autorizada
ou aplicada.

Os auxiliares de calibração ficam ignorados em `.supabase/`; CI limpo usa só
o coletor e testes versionados. Novos resultados locais/remotos e SHA publicado
ficam no relatório local do PR. GateA continua dependente de evidência remota
e deliberação humana; GatesB/C continuam bloqueados.

Validação desta ampliação:WebKit isolado1/1 (21,6s),Chromium4/4 (31,4s),
WebKit relacionado3/3 (29,4s):oito pares jornada/navegador,sem reruns cegos.
Inclui as duas jornadas C06,C05 bissexto e recuperação/replay após resposta
perdida. Calibração real4/4 é evidência separada,com falhas deliberadamente
provocadas e tratadas pela fixture,não falhas da aplicação. Tipagem web e lint
dos dois arquivos aprovados. Sem integral local ou nova prova SQL desnecessária.
Nenhum P1/P2 de produto foi demonstrado para corrigir nesta etapa.
