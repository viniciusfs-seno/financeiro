# S2 — Cartões e calendário locais

Somente ambiente descartável e dados fictícios. Não cadastrar número de cartão,
CVV, senha bancária, extrato real ou dado de terceiros. Nenhuma ação executa
pagamento bancário. Supabase hospedado, deploy e serviços pagos não são usados.

## Preparar e abrir

No Windows, `.gitattributes` mantém os SQL em LF mesmo com `core.autocrlf=true`.
A migration 160 também aceita o corpo original armazenado com CRLF, validando
seu conteúdo completo antes de otimizar. Diagnóstico e regressão em
[DIAGNOSTICO_WINDOWS_S2.md](DIAGNOSTICO_WINDOWS_S2.md). Use os scripts abaixo;
não remova guardas nem pule migrations se a inicialização falhar.

Reutilize as versões fixadas e os scripts dos guias [S0](AMBIENTE_LOCAL_S0.md) e
[S1](AMBIENTE_LOCAL_S1_B.md). Na raiz:

```sh
npm ci --ignore-scripts
npm run db:start
npm run db:reset
npm run local:user -- pessoa@example.invalid
npm run web:local
```

**`db:reset` apaga o banco local descartável validado pelos scripts.** Não executar
durante testes ou uso da interface. O usuário de teste e sua senha são locais;
a senha é solicitada interativamente e nunca deve ser versionada ou anexada.
Abra `/entrar`, conclua o onboarding com conta fictícia e saldo R$ 1.000,00.
`/demo/*` permanece independente e não usa API; os fluxos deste guia são `/app/*`.

## Jornada principal

1. **Cartões → Adicionar cartão:** nome fictício, fechamento 10, vencimento 17,
   limite informativo opcional e conta preferida. O cartão começa sem dívida
   inicial, com um passivo exclusivo; não adota contas antigas ou faturas reais.
2. **Abrir cartão → Nova compra:** R$ 600,00 em três parcelas. A revisão consulta
   a simulação no banco e mostra valores/datas reais da agenda proposta antes de
   confirmar. As parcelas somam exatamente o total; os centavos excedentes ficam
   nas primeiras parcelas. O consumo integral e o passivo são reconhecidos uma vez.
3. **Pagar fatura:** informe conta, data realizada e pagamento parcial/total. Pagar
   R$ 150,00 de uma parcela/fatura de R$ 200,00 deixa R$ 50,00 a pagar. Caixa cai
   R$ 150,00, passivo cai R$ 150,00, consumo da compra continua R$ 600,00.
4. **Registrar estorno** no histórico da compra representa devolução real na data
   do crédito. É diferente de corrigir um erro de cadastro. Não entra dinheiro
   no banco: reduz consumo/passivo e pode produzir crédito do cartão.
5. **Corrigir registro** preserva o original e cria inversão na data original,
   com cancelamento ou substituto atômico. Exige motivo e mostra os efeitos sobre
   faturas e créditos antes de gravar. Pode recalcular saldos históricos.

Depois de cada escrita, a confirmação depende do recibo do banco. A leitura pode
ser tentada novamente sem gravar outra operação. Consulte as partidas pelo histórico.
O limite cadastrado é informativo; não impede registrar uma compra efetivamente
realizada. Saldo bancário negativo continua permitido conforme as decisões S0.

## Calendário

- Janela `[fechamento anterior, fechamento atual)`: compra no próprio dia do
  fechamento entra na fatura seguinte. Fechamento 10, vencimento 17: compra em
  09/10 vence 17/10; compra em 10/10 vence 17/11.
- Dia preferido inexistente usa o último dia do mês, sem mudar o dia dos meses
  seguintes. Vencimento é a primeira ocorrência do dia preferido estritamente
  posterior ao fechamento. Não há deslocamento automático por feriados/fins de semana.
- **Alterar calendário** exige vigência em um fechamento futuro da configuração
  anterior. A primeira janela nova começa exatamente nessa fronteira. Parcelas
  existentes conservam a configuração, faturas e vencimentos já registrados.
- Pagamento parcial continua na mesma fatura, inclusive após vencer. Não calcular
  ou inventar juros, IOF, rotativo, renegociação ou transporte de dívida.
- Arquivar cartão preserva histórico e permite quitar dívida, registrar estorno
  e corrigir registros; bloqueia novas compras e mudanças de ciclo.

## Créditos e correções

Compra de R$ 300,00, pagamento real de R$ 150,00 e correção da compra para R$ 100,00:
caixa permanece reduzido em R$ 150,00, consumo líquido vira R$ 100,00 e o cartão
tem crédito de R$ 50,00. Não transformar esse crédito em renda ou entrada bancária.
Ele pode abater ciclos seguintes uma única vez, com origem/aplicação rastreável.

Cancelar o pagamento cadastrado errado restaura seu caixa e passivo por compensação;
não cancela uma transferência bancária real. Estornos vinculados limitam correções
da compra: a compra corrigida não pode ficar menor que o total líquido estornado,
nem posterior ao estorno válido. Corrigir um estorno digitado errado é uma operação
auditável própria. Nunca apagar uma devolução real só para liberar uma edição.

Correção de compra mantém cartão; correção de pagamento mantém cartão/fatura;
correção de estorno mantém compra de origem. Substitutos podem ser corrigidos
posteriormente, mas não a própria inversão. Não há cascata silenciosa sobre pagamentos.

## Leituras e previsão

O Panorama diferencia consumo e fluxo de caixa; saldo inicial e transferência
interna não se tornam receita. Consumo no crédito não diminui caixa e pagamento
não duplica consumo. Registros S0 antigos continuam legíveis, sem agenda inventada.
Categorias de compras são consultadas/alteradas em Cartões; arquivamento preserva
o vínculo. Os filtros por categoria e não classificados da lista Movimentações
permanecem voltados a receitas/despesas à vista, com indicação explícita na tela.

“Caixa após compromissos” é saldo realizado menos cartões gerenciados conhecidos
até a data escolhida, incluindo vencidos e créditos aplicados uma vez. Outras
obrigações, recorrências e receitas estimadas ainda não estão modeladas. O número
não é dinheiro livre garantido, nem promessa de renda. Consultas SQL/API por corte
não usam pagamentos/estornos posteriores ao corte para diminuir a dívida histórica.

## Falhas e recuperação

- **Prévia indisponível:** não há confirmação liberada. Confira campos, vínculos,
  datas e conexão; se o cartão mudou em outra aba, feche e atualize antes de revisar.
- **Resultado incerto:** mantenha o pedido. O retry repete o UUID e o payload completo;
  não gere outro lançamento para contornar o erro. Consulte o histórico se fechar.
- **UUID divergente:** o banco recusa conteúdo diferente para o mesmo pedido.
- **Revisão desatualizada:** nada é aplicado parcialmente; atualize e revise os efeitos.
- **Leitura falhou após confirmação:** repita somente a consulta. Não grave novamente.

Prévia usa uma subtransação obrigatoriamente desfeita, inclusive recibos e alocações.
Formulários ficam apenas na memória; atualização de saldo não deve apagar uma
edição aberta nem atualizar sua revisão silenciosamente. Sair descarta o estado
da sessão na interface. O modo discreto oculta valores também na revisão.

## Verificação e limites

Domínio, SQL/API e E2E usam fixtures fictícias. Os comandos são os mesmos da S1,
com novas suítes descobertas automaticamente pelo CI:

```sh
npm run check
npm run test:sql
npm run test:db
npm run db:lint
npm run db:advisors
npm run web:test
npm run web:local:build
npm run web:e2e:auth
```

Não executar E2E pesado junto da regressão de concorrência no Windows. Rodar o
build demonstrativo e `web:e2e` separadamente; os dois E2E usam a porta 4173.
Ao terminar, `npm run db:stop` encerra somente a stack local validada.

Consulte [estado atual](ESTADO_ATUAL.md), [plano aprovado](S2_PLANO_IMPLEMENTACAO.md)
e [contrato aprovado](S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md). S2 local não autoriza
beta ou dados reais: ainda faltam exportação/exclusão, privacidade operacional,
backup/restauração e validação humana de acessibilidade/dispositivos físicos.
