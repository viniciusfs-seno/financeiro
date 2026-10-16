# S2 — Complemento contratual: correções e integridade

**Status:** aprovado explicitamente pelo proprietário em 16/10/2026 na conversa.
Implementação e validação em andamento em `feat/s2-cartoes`, no PR #11;
resultados efetivos em [RELATORIO_S2_EM_ANDAMENTO.md](RELATORIO_S2_EM_ANDAMENTO.md).
As decisões D1–D6 do [plano S2](S2_PLANO_IMPLEMENTACAO.md) foram aprovadas pelo
proprietário na conversa. Este complemento fecha os dois pontos reservados naquele
plano: correção de cartões e prevenção de diário sem agenda. Não muda contratos S1.

## 1. Operações antigas e passivos gerenciados

Criar cartão sempre cria um passivo novo, exclusivo e inicialmente zerado.
Não adotar uma conta antiga. A assinatura e o comportamento da RPC S0 para contas
antigas continuam preservados, inclusive replay de operações já concluídas.

Para o novo passivo gerenciado, qualquer postagem, inclusive via RPC S0, precisa
de vínculo S2 válido, agenda/alocação completa e recibo na mesma transação.
Uma guarda diferida no COMMIT recusa compra ou pagamento sem esses vínculos com
`CARD_OPERATION_INTEGRITY_ERROR`. Não usar variável de sessão, prefixo de UUID ou
nome de conta como autorização. A RPC genérica isolada não pode comprometer esse
passivo: o novo cliente deve usar a RPC S2. Esta é uma restrição nova **apenas**
para contas de cartões gerenciados S2 e é apresentada explicitamente para aprovação.
Reversões e estornos também exigem seu próprio vínculo e conferência integral.

Diário, compra, parcelas, pagamentos, créditos e recibos são auditáveis e não têm
DML financeiro direto do cliente. Guardas verificam conjunto completo de linhas,
contas, sinais, datas, valores e soma zero. Mutação administrativa fraudulenta de
um único lado não pode passar por uma conferência baseada só em totais positivos.

## 2. Correção de compra cadastrada errada

Não representa devolução do comerciante. Original imutável, inversão exata na
data original, motivo obrigatório, autor, instante e um único vínculo de correção.
Cancelamento ou substituto na mesma transação. O substituto mantém o mesmo cartão;
novo cartão exige cancelamento e uma nova compra explícita, sem mover pagamentos.
Valor, data, descrição, parcelas e categoria do substituto passam pelas regras de
uma compra nova, incluindo revisão do calendário e limite monetário.

A agenda original não é apagada: ajustes auditáveis neutralizam exatamente suas
parcelas nas mesmas faturas. O substituto cria sua própria agenda. Todas as consultas
aplicam essas compensações na data original; assim como S1-D, saldos históricos
podem ser recalculados, com indicação visível da correção registrada posteriormente.
Faturas fechadas conservam datas e itens originais, com ajustes identificados.

Pagamentos efetivamente registrados continuam vinculados às mesmas faturas, contas,
datas e valores. Corrigir uma compra não desfaz uma saída bancária. Se a correção
produzir crédito numa fatura já paga ou parcialmente paga, o excedente fica explícito
como crédito do cartão e pode abater ciclos seguintes uma única vez. Não criar receita,
entrada bancária, novo consumo ou pagamento fictício para regularizar esse crédito.

Exemplo: compra errada de R$ 300, pagamento real de R$ 150; substituir por R$ 100
na mesma fatura. Caixa continua reduzido em R$ 150, consumo líquido é R$ 100 e
passivo líquido é −R$ 50 (crédito). Cancelar integralmente gera crédito R$ 150.
Se o substituto for R$ 200, o restante a pagar é R$ 50. Nada é alterado silenciosamente.

## 3. Correção de pagamento cadastrado errado

Original preservado, inversão na data original e liberação auditável de sua
alocação. Cancelamento ou substituto atômico, mantendo o cartão e a fatura; conta
de pagamento, data e valor podem mudar mediante revisão. Um pagamento de outro
cartão/fatura deve ser uma operação explícita separada após o cancelamento.

Substituto deve ser positivo e caber na obrigação disponível após neutralizar o
original e recomputar os demais fatos/créditos, inclusive na data de pagamento.
Se não couber, recusar a transação inteira com `PAYMENT_EXCEEDS_OUTSTANDING`;
não truncar o valor ou apagar alocações de outros pagamentos. Cancelar restaura
o caixa da conta original e o passivo; substituir afeta as contas/datas especificadas.

Exemplo: fatura R$ 300 com pagamentos R$ 150 + R$ 150. Corrigir o primeiro para
R$ 100 restaura R$ 50 de caixa e deixa R$ 50 a pagar. Corrigir para R$ 200 excede
o restante disponível após reversão e falha sem gravar qualquer compensação.

## 4. Dependências e créditos: sem cascata oculta

Crédito carregado para outra fatura mantém origem e cada aplicação rastreável,
com data civil de aplicação; consulta histórica não usa aplicação posterior ao corte.
Se uma correção retirar crédito que já foi consumido, as aplicações dependentes
serão neutralizadas e recalculadas atomicamente, em ordem determinística de
vencimento/fechamento/identificador, sem alterar pagamentos reais. Pode reabrir
obrigações anteriormente cobertas; a revisão deve mostrar esse efeito antes de gravar.
Receitas previstas e caixa não participam dessa realocação de crédito.

Uma compra com estornos reais vinculados só pode ser substituída se o novo total
continuar maior ou igual à soma líquida estornada; cancelamento exige estornos
líquidos zero. Caso contrário, `REFUND_DEPENDENCY_CONFLICT`, sem efeito parcial.
Estornos errados também admitem correção auditável: inversão exata na data do
estorno, neutralização do crédito correspondente e substituto opcional com a mesma
compra original. O novo valor acumulado deve caber na compra líquida válida.
Uma devolução real não é anulada automaticamente ao corrigir cadastro de compra.

Para compra R$ 300, estorno real R$ 100 e pagamento R$ 150, corrigir compra para
R$ 200 deixa crédito R$ 50; para R$ 50 falha por dependência. Corrigir um estorno
erroneamente digitado exige motivo próprio; o usuário não deve anular um estorno
real apenas para liberar uma edição. Toda previsão de efeito é recalculada na
gravação: revisão desatualizada retorna conflito, não aplica novos efeitos sem aviso.

## 5. Contrato transacional e de leitura

- Operações exclusivas para cartão gerenciado, autenticadas pelo proprietário;
  referências, categorias, conta e vínculos sempre no mesmo espaço.
- UUID idempotente, payload completo normalizado e versão esperada do cartão.
  Replay integral antes de consultar arquivamento, dívida e versão mutáveis.
- Uma correção por original; substituir cria novo original corrigível posteriormente,
  sem permitir corrigir a inversão diretamente. Resultado inclui todos os vínculos.
- Ordem de locks única: requisição → cartão → recursos dependentes em ordem estável;
  serializar pagamentos, estornos, correções, aplicações de crédito e mudança de ciclo.
- Diário e agenda reconciliam por cartão e por corte, inclusive passivo negativo.
  Exibir dívida positiva e crédito positivo separadamente, sem ocultar crédito por
  um `max(0, saldo)` antes da reconciliação.
- Histórico append-only para ajustes e aplicações; totais derivados. Créditos
  aplicados apenas transferem obrigação entre faturas, sem nova partida contábil.
- Contratos SQL detalharão nomes de RPCs/erros e comprovantes; testes independentes
  de interface devem verificar autorização, replay, concorrência e rollback no COMMIT.

## 6. Evidências obrigatórias antes de declarar pronto

Reproduzir todos os exemplos acima em SQL/API e E2E; corrigir compra e pagamento
antes/depois do fechamento, com pagamento parcial/total e crédito já utilizado;
testar cadeia de substitutos, concorrência com pagamento/estorno, recibo divergente,
mudança de identidade, A/B/anon, extravio de resposta e tentativas de bypass S0.
Comparar saldo por corte antes/depois da correção e agenda com diário. Preservar
regressão S0/S1 e checks oficiais, sem usá-los como substitutos desses testes.

A aprovação deste complemento liberou migrations e execução local contínua da S2.
O domínio puro de calendário/parcelamento não grava nem autoriza operações no banco.
