# S1-C / C2 — Conta manual adicional

Referência: **15/10/2026**, branch `feat/s1-c2-conta-adicional`, criada da main
`0d0df52` após o proprietário incorporar C1 no PR #7 e autorizar exclusivamente
C2. C3–C5, S1-D e S1-E não fazem parte desta entrega.

## Implementação

- Contas oferece “Adicionar conta manual” em `/app/contas/nova`.
- Nome, saldo inicial zero por padrão e data civil no fuso do espaço; data inicial
  e limite vêm de `snapshot.as_of` consultado no servidor, sem depender do relógio
  do PC. Dinheiro
  usa `parseBRL`/bigint e texto de centavos, sem conversão monetária para Number.
- Formulário em diálogo acessível no desktop e tela inteira no celular, com URL
  direta, cancelamento, revisão e confirmação. Campos inválidos recebem foco e
  associação com o erro. Foco volta à ação de adicionar ao fechar.
- Revisão explica abertura patrimonial e diferença de transferência. Não cria
  novo espaço, altera bootstrap ou acrescenta contas técnicas. Nomes iguais são
  permitidos; cada cartão pode mostrar seu UUID para distinguir contas.
- Usa `create_personal_asset_account` C1 e `get_personal_operation_receipt`.
  Nenhuma migration, contrato SQL ou dependência foi alterada. `get_personal_account_snapshot`
  S1-B permanece autoridade de contas/saldos por corte, incluindo arquivadas.
- Comprovante mostra conta, pedido e lançamento de abertura quando existir. Zero
  não produz abertura. O saldo só muda na UI após leitura validada do banco.
- Temas e tokens existentes; privacidade disponível também dentro do formulário,
  mascarando campo monetário, revisão e confirmação. Sem persistir preferências,
  valores ou pedidos em storage/URL. `/demo/*` permanece sem API ou persistência.

O frontend valida versão, operação, espaço, UUID do pedido e forma do resultado,
inclusive abertura null para zero e UUID para positivo. Recibos incompatíveis
falham fechados. O banco continua autorizando e validando a operação; a validação
do DTO não substitui RLS ou o contrato financeiro.

## Envio e recuperação

O UUID é gerado na revisão e fica somente na memória do componente. Clique duplo
tem guarda síncrona; confirmação permanece visível por pelo menos 500 ms antes
de poder ser dispensada. Cada chamada C2 tem prazo de 15 segundos no cliente.

1. Consultar recibo antes de postar. IDs e formato válidos não comprovam igualdade
   de nome, data ou valor. Enviar sempre o pedido completo à RPC C1, com o mesmo
   UUID: se já concluído, o servidor compara o payload e devolve o replay sem
   criar outra conta/abertura; divergência produz conflito.
2. Em falha de transporte/SQL, consultar novamente o recibo. Se encontrado,
   executar no máximo um replay adicional com exatamente o mesmo pedido e
   somente confirmar após resposta validada da RPC. Se a comparação também
   ficar indisponível, conservar o resultado incerto, mesmo havendo recibo.
3. Resultado incerto ou falha na leitura do recibo conserva exatamente o pedido e
   bloqueia edição com outro UUID. “Verificar e tentar novamente” reconcilia antes
   de repetir. Não há retry automático com UUID novo.
4. Somente `22023 / INVALID_INPUT`, recibo ausente e contexto `ready` do mesmo
   espaço permitem voltar aos campos para nova revisão. Conflitos e erros de
   autorização não são tratados como simples erro de formulário.
   `23505 / IDEMPOTENCY_CONFLICT` bloqueia reenvio e nova revisão: um recibo
   existente não comprova que o conteúdo conflitante foi aceito. A saída
   “Fechar e conferir contas” recarrega contexto e saldos autorizados.
5. Após confirmação, consultar snapshot e conferir a presença da conta. Se essa
   leitura falha, a interface mantém “Sua conta está criada” e oferece somente
   “Atualizar contas”, sem repetir a escrita.

Se o formulário ficar aberto durante a virada de dia, o limite conserva a data
consultada; fechar, atualizar saldos e reabrir obtém a referência nova. O banco
sempre revalida a data atual do espaço. Não houve mudança de contrato financeiro.

O prazo de 15s vale **por chamada**, não para a soma da reconciliação. Abortar ou
sair não prova rollback no servidor. O texto explica que fechar/recarregar após
enviar exige conferir as contas antes de outro pedido. Reload descarta rascunho
e não reenvia. Novo UUID pode representar outra conta legítima; não há deduplicação
por nome, data ou valor.

Logout/expiração desmonta o formulário, aborta requisições e limpa o estado.
Respostas antigas não atualizam outra sessão. Há saída de sessão no próprio
diálogo, inclusive durante o envio. Não foram criados cache financeiro, storageState,
traces ou vídeos de Auth. A sessão Auth já existente continua por aba.

## Correção da revisão P2 — igualdade do payload

A [revisão P2 do PR #8](https://github.com/viniciusfs-seno/financeiro/pull/8#discussion_r4282062678)
identificou uma lacuna válida: a correção anterior tratava
apenas o conflito explicitamente recebido. Um recibo já encontrado na primeira
consulta, ou encontrado depois de uma falha de transporte que ocultasse o
conflito, ainda podia confirmar dados locais diferentes dos aceitos no banco.
IDs e abertura positiva não distinguem nome, data ou valores positivos distintos.

Dois testes novos reproduziram esse sucesso indevido **antes da correção**.
Agora ambas as consultas exigem comparação autorizada pela RPC com o pedido
completo e inalterado. O replay após erro é limitado a uma tentativa adicional;
se também falhar, permanece incerto. O banco mantém sua idempotência: chamadas
repetidas não significam contas ou aberturas adicionais. Nenhum SQL, contrato,
migration, dependência ou tela foi alterado nesta correção.

- Unitários web: **31/31 aprovados**, incluindo diferenças isoladas de nome,
  valor positivo e data, sucesso de replay zero/positivo e indisponibilidade
  durante a comparação. Os dois testes de regressão passaram após falhar antes.
- `web:typecheck` e `npm run check`: aprovados, incluindo **11/11** do domínio.
- Build integrado e inspeção do bundle: aprovados; nenhuma chave administrativa.
- E2E local focado: **6/6 aprovados** (1,2 min), Chromium/WebKit. Recibo divergente
  já existente antes da consulta e conflito 409 oculto pela rede bloqueiam o
  sucesso; somente a conta/abertura vencedora existem e o total é R$ 1.020,02.
  Resposta perdida de pedido correto exige duas chamadas com uma única criação.
- A suíte integrada contém agora 40 casos, incluindo 22 C2. Os resultados do CI
  desta correção são consultáveis nos checks do [PR #8](https://github.com/viniciusfs-seno/financeiro/pull/8).
  Os runs originais abaixo não validam a correção P2.
- SQL/HTTP/advisors e E2E demonstrativos não foram repetidos localmente nesta
  correção sem mudança de SQL/UI; os quatro jobs CI anteriores foram preservados.

## Validação da entrega original, antes da revisão P2

Somente stack local `financeiro-s0-test`, usuários `example.invalid` e dados
fictícios. Ferramentas fixadas e comandos de reprodução nos guias
[S0](AMBIENTE_LOCAL_S0.md) e [S1-B](AMBIENTE_LOCAL_S1_B.md).

| Verificação | Resultado |
| --- | --- |
| `db:start` / `db:reset` | Aprovados; stack descartável local e migrations existentes |
| `npm run check` | Lint, tipagem do domínio e 11/11 testes aprovados |
| `npm run test:sql` | SQL S0 aprovado, com ROLLBACK |
| `npm run test:db` | 36/36 aprovados, S0/S1-B/C1 preservadas |
| `npm run db:lint` | Aprovado, public/private com fail-on warning |
| `npm run db:advisors` | Aprovado: 16 achados (9 INFO de índices e 7 WARN definer já revisados em C1), nenhuma exceção nova |
| `npm run web:test` | 28/28 aprovados: 15 existentes + 13 C2; repetidos após correções com `--maxWorkers=1` |
| Tipagem / build integrado / inspeção de bundle | Aprovados; nenhuma chave administrativa no bundle |
| `npm run web:build` (demonstração sem configuração integrada) | Aprovado após a correção de conflito |
| `npm run web:e2e` (demonstração) | 17 aprovados e 1 skip previsto: capturas são geradas somente no Chromium; Chromium/WebKit, 7,4 min |
| E2E C2 focado Chromium | 8/8 aprovados; inspeção das capturas identificou e corrigiu cabeçalho comprimido |
| E2E C2 focado WebKit após correção de foco | 8/8 aprovados, sem alteração dos timeouts |
| Regressão integrada Auth local após correção de foco | 33/34 aprovados (16,8 min): 16/16 C2; timeout de 90s no primeiro uso S1-B desktop/WebKit |
| Conflito real de conteúdo após correção | 2/2 aprovados, Chromium/WebKit; primeira escrita concorrente aceita, conteúdo original recebe 409 e a UI não confirma o pedido rejeitado |
| Repetição isolada do primeiro uso S1-B desktop/WebKit | 1/1 aprovado em 24,7s, com o mesmo limite de 90s |
| Capturas finais | 8 PNGs C2 inspecionados, desktop 1440px e celular 390px |
| CI da implementação `26f89fd` | Quatro jobs aprovados: `core`, `database`, `web`, `first-use`; 36 cenários Auth incluindo 18 C2 |

`db:stop` concluiu com sucesso ao final, encerrando somente a stack local de
testes. `git diff --check origin/main` e 106 links locais da documentação foram
verificados. Nenhum projeto hospedado foi utilizado.

Casos C2 cobrem zero/positivo, nomes repetidos, clique duplo, ausência de receita
na abertura, bootstrap/contas técnicas preservados, recuperação de COMMIT perdido,
rejeição definitiva, rede indisponível antes do envio e falha na consulta de recibo,
conflito real entre conteúdos diferentes disputando o mesmo UUID,
escrita confirmada com snapshot indisponível, privacidade/storage, logout durante
pedido com resposta tardia A após login B, rota direta/reload sem reenvio e teclado.

Jornada: R$ 1.000 iniciais → nova conta zero conserva total → outra conta com
R$ 1.234,56 → total R$ 2.234,56, receita zero. Cenário de precisão: agregado
`9900000000000000` → conta de um centavo → `9900000000000001`, exibido como
**R$ 99.000.000.000.000,01**. Nenhuma soma autoritativa vem do formulário.

Revisão da skill `vercel:react-best-practices`: efeitos restritos ao ciclo de vida,
cancelamento e foco, estado derivado sem efeitos extras, refs para travas de envio,
DTO tipado/validado, nenhuma biblioteca/cache nova. Consultadas as documentações
primárias de [Dialog Radix](https://www.radix-ui.com/primitives/docs/components/dialog)
e o uso existente de cancelamento Supabase no repositório. Um erro de tipagem no
teste (`exact` do Playwright usado em Testing Library) foi corrigido antes do build.

A primeira execução integrada Auth local terminou em **23/34**, com duas falhas
de retorno de foco e nove falhas de espera/login. O fechamento do compositor foi
corrigido para usar um destino explícito de foco, sem competir com a navegação;
no WebKit, o clique no link não garantia que ele fosse o elemento ativo salvo.
Os oito testes C2 passaram depois da correção no WebKit isolado.

Havia cerca de 1,1 GB de RAM livre em 16 GB no PC durante a investigação, e parte
da primeira execução concorreu com Vitest. Isso é contexto de carga, não prova de
que toda falha fosse apenas ambiental. Não foram ampliados timeouts, removidos
testes ou alterados limites de Auth. A repetição completa é sequencial. O login
dos testes C2 aguarda a resposta Auth e a navegação real antes de validar a tela,
sem acessar ou anexar o corpo com credenciais. Os testes S1-B foram preservados.

A segunda rodada completa, sem Vitest concorrente, terminou em **33/34**:
todos os 16 casos C2 passaram e o primeiro uso S1-B em 1440px/WebKit excedeu
90 segundos. Portanto a regressão Auth local completa não é declarada verde.
O contexto final desse timeout estava no Panorama em tema escuro; isso não
identifica sozinho a causa. O teste continua obrigatório no CI.
Executado isoladamente depois, o mesmo caso passou em 24,7s, sem mudar o
teste nem seu timeout. A intermitência local permanece registrada.

## Capturas e CI

Capturas controladas da C2 em [evidencias/s1-c2/](evidencias/s1-c2/), sem campos
de credenciais. Formulário, revisão e confirmação usam o viewport visível;
Contas usa página completa. As oito capturas foram inspecionadas: cabeçalho
legível e nenhuma credencial exposta. Capturas
S1-A/B eventualmente regeneradas na regressão não fazem parte da mudança.

| Estado | Desktop 1440 px | Celular 390 px |
| --- | --- | --- |
| Formulário | [Desktop](evidencias/s1-c2/formulario-1440.png) | [Celular](evidencias/s1-c2/formulario-390.png) |
| Revisão | [Desktop](evidencias/s1-c2/revisao-1440.png) | [Celular](evidencias/s1-c2/revisao-390.png) |
| Confirmação | [Desktop](evidencias/s1-c2/confirmacao-1440.png) | [Celular](evidencias/s1-c2/confirmacao-390.png) |
| Contas | [Desktop](evidencias/s1-c2/contas-1440.png) | [Celular](evidencias/s1-c2/contas-390.png) |

Os testes `accounts.spec.ts` entram no comando `web:e2e:auth` e no job `first-use`
existentes. O workflow preserva `core`, `database`, `web`, `first-use` e acrescenta
somente o caminho das capturas C2 ao artefato controlado. Nada de Auth é anexado
além das imagens selecionadas. CI do PR #7 é histórico; não prova o CI desta branch.

Validação da implementação: [run 38720624897](https://github.com/viniciusfs-seno/financeiro/actions/runs/38720624897)
no commit `26f89fd`, com os quatro jobs aprovados. O commit posterior reúne
relatório e PNGs; os checks do HEAD são consultáveis no
[PR #8](https://github.com/viniciusfs-seno/financeiro/pull/8), sem merge automático.

## Aceite e pendências

| Critério C2 | Avaliação |
| --- | --- |
| Conta zero sem evento, positiva como patrimônio e bootstrap preservado | Atendido no E2E focado e na regressão SQL/HTTP |
| Replay/recibo, falhas antes/depois do COMMIT e nenhum saldo otimista | Atendido nos testes listados |
| Precisão monetária integral e saldos por corte | Atendido nos testes listados |
| Isolamento, descarte de resposta antiga e nenhuma persistência de rascunho | Atendido nos testes listados |
| Responsividade, a11y, teclado e capturas | Atendido nos E2E C2 Chromium/WebKit e nas oito capturas inspecionadas; limites de validação humana abaixo |
| Regressões anteriores e CI | Implementação aprovada nos quatro jobs; intermitência Auth local registrada, com repetição isolada aprovada. Conferir também os checks do HEAD no PR |

Não implementados: novos lançamentos, transferências na UI, histórico completo,
categorias na UI, arquivo/renomeação/exclusão de contas, compensação, resumos de
período, recursos pagos/hospedados ou uso real. Leitor de tela humano, aparelhos
físicos e teclado virtual real não foram validados. C2 não encerra S1-C inteira
nem autoriza C3. Revisão e merge pertencem ao proprietário.

Avaliação: C2 pode seguir para revisão e aceite do proprietário, preservadas as
ressalvas de validação local/humana acima. Nenhum aceite de C3–C5 é presumido.
