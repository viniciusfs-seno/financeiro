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

1. Consultar recibo antes de postar. Se já existe e é válido, recuperar os IDs,
   sem outra escrita.
2. Se ausente, enviar o pedido C1. Em falha de transporte/SQL, consultar novamente
   o recibo; se confirmado, tratar como sucesso.
3. Resultado incerto ou falha na leitura do recibo conserva exatamente o pedido e
   bloqueia edição com outro UUID. “Verificar e tentar novamente” reconcilia antes
   de repetir. Não há retry automático com UUID novo.
4. Somente `22023 / INVALID_INPUT`, recibo ausente e contexto `ready` do mesmo
   espaço permitem voltar aos campos para nova revisão. Conflitos e erros de
   autorização não são tratados como simples erro de formulário.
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

## Validação efetivamente executada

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
| `npm run web:test` | 25/25 aprovados: 15 existentes + 10 C2 |
| Tipagem / build integrado / inspeção de bundle | Aprovados; nenhuma chave administrativa no bundle |
| E2E C2 focado Chromium | 8/8 aprovados; inspeção das capturas identificou e corrigiu cabeçalho comprimido |
| Regressão completa de browsers / capturas finais / CI | Em verificação; atualizar com os resultados efetivos |

Casos C2 cobrem zero/positivo, nomes repetidos, clique duplo, ausência de receita
na abertura, bootstrap/contas técnicas preservados, recuperação de COMMIT perdido,
rejeição definitiva, rede indisponível antes do envio e falha na consulta de recibo,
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

## Capturas e CI

Capturas controladas da C2 em [evidencias/s1-c2/](evidencias/s1-c2/), sem campos
de credenciais. Formulário, revisão e confirmação usam o viewport visível;
Contas usa página completa. Confirmar a inspeção final antes de registrar aceite.
Capturas S1-A/B eventualmente regeneradas na regressão não fazem parte da mudança.

Os testes `accounts.spec.ts` entram no comando `web:e2e:auth` e no job `first-use`
existentes. O workflow preserva `core`, `database`, `web`, `first-use` e acrescenta
somente o caminho das capturas C2 ao artefato controlado. Nada de Auth é anexado
além das imagens selecionadas. CI do PR #7 é histórico; não prova o CI desta branch.

## Aceite e pendências

| Critério C2 | Avaliação |
| --- | --- |
| Conta zero sem evento, positiva como patrimônio e bootstrap preservado | Atendido no E2E focado e na regressão SQL/HTTP |
| Replay/recibo, falhas antes/depois do COMMIT e nenhum saldo otimista | Atendido nos testes listados |
| Precisão monetária integral e saldos por corte | Atendido nos testes listados |
| Isolamento, descarte de resposta antiga e nenhuma persistência de rascunho | Atendido nos testes listados |
| Responsividade, a11y, teclado e capturas | Foco Chromium aprovado; regressão completa e inspeção final pendentes |
| Regressões anteriores e CI do HEAD | Concluir verificação antes do aceite final |

Não implementados: novos lançamentos, transferências na UI, histórico completo,
categorias na UI, arquivo/renomeação/exclusão de contas, compensação, resumos de
período, recursos pagos/hospedados ou uso real. Leitor de tela humano, aparelhos
físicos e teclado virtual real não foram validados. C2 não encerra S1-C inteira
nem autoriza C3. Revisão e merge pertencem ao proprietário.
