# S2 — registro histórico da execução inicial

**Registro histórico da primeira alteração, em 15/10/2026.** O complemento
contratual foi aprovado em 16/10/2026 e a implementação avançou para SQL/interface.
Para o estado efetivo e a validação atual, consulte [RELATORIO_S2.md](RELATORIO_S2.md).
As pendências e contagens abaixo retratam aquele checkpoint, não a situação atual.

## Escopo e autorização

Plano [S2 D1–D6](S2_PLANO_IMPLEMENTACAO.md) aprovado pelo proprietário na conversa.
Branch `feat/s2-cartoes`, baseada no commit documental aprovado `cf5499d`.
O PR #10 documental ainda estava aberto na verificação inicial; nenhum merge foi
feito pelo agente. S0/S1 permanecem incorporadas à main em `2789bdc`.

A primeira alteração implementa o calendário puro autorizado por D1. O
[complemento contratual](S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md) concretiza os pontos
que o plano reservou para aprovação: correções de cartões já pagos, créditos,
estornos dependentes e proteção dos passivos gerenciados contra agenda incompleta.
SQL financeiro aguarda essa aprovação; não há outro checkpoint por subdivisão.

## Implementado

- `cardCycleForDate`: janela `[início, fechamento)`, compra no dia do fechamento
  no ciclo seguinte, vencimento no primeiro dia preferido estritamente posterior.
- `planCardInstallments`: distribuição em centavos inteiros pelo helper S0,
  primeira parcela no ciclo da compra e demais em ciclos consecutivos.
- Fevereiro comum/bissexto e dias 29–31 sem deriva: cada mês usa o dia preferido
  configurado, sem deslocamento implícito para dia útil.
- Rejeição de calendário incompleto nos limites 1900–9999; não truncar parcelas.
  Uma compra em janeiro/1900 cujo início de janela seria em 1899 é recusada.
- Contratos de domínio anteriores e suas 11 regressões preservados. Novos tipos
  e funções são aditivos em `packages/domain/src/index.ts`.

Isso calcula uma prévia para **uma versão fixa** da configuração. Não seleciona
vigência, cria faturas, posta dinheiro ou substitui validação futura no servidor.

## Verificação efetivamente executada

Node 24.14.0, ferramentas existentes no lockfile, sem dependências novas.
`npm run check` passou: lint, `typecheck:domain` e **19/19 testes de domínio**,
sem skips, sendo 11 anteriores e oito novos. Os testes novos incluem:

- exemplos R$ 600/3 e R$ 100/3, datas anterior/no/posterior ao fechamento;
- fevereiro comum/bissexto, fim de ano, dias de fechamento/vencimento iguais;
- 7.688 combinações de dias preferidos/meses/anos, verificando janelas contíguas;
- 100 totais determinísticos variados, limite monetário e até 120 parcelas;
- regras inválidas, centavos insuficientes e datas fora do contrato;
- subprocessos nos fusos São Paulo, Kiritimati e Los Angeles com resultado idêntico.

Nenhuma migration foi criada ou aplicada; banco local não iniciado/modificado.
Não houve frontend alterado, portanto não foram reexecutados componentes, build
web ou E2E. Testes SQL/API, isolamento RLS, concorrência e checks oficiais S2
**ainda não foram executados**; serão necessários quando existir implementação SQL.
Resultados de CI serão registrados no PR, sem confundi-los com esta execução local.

## Critério de conclusão

**S2 não concluída.** Faltam aprovação do complemento reservado e implementação
transacional de cartões/ciclos, agenda, pagamentos, estornos, correções, categorias,
leituras por corte, projeção, interface e regressão integral. Não há capturas S2,
pois não existe tela S2 nesta entrega. Infraestrutura hospedada, serviços pagos,
dados reais, merge automático e avanço para S3 continuam fora do escopo.
