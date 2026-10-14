# Decisões técnicas executadas em S0 — 14/10/2026

## Implementado

1. **Convenção contábil**: débito positivo, crédito negativo; linhas somam zero.
   `asset` e `expense` exibem soma assinada; `liability`, `income`, `equity` exibem inverso.
   Transferências não geram receita, pagamento de fatura não cria despesa novamente.
2. **Dinheiro**: centavos com `bigint` (TypeScript e banco), limite explícito na RPC,
   formatação e parsing BRL sem `Number` de ponto flutuante.
3. **Calendário**: datas civis `YYYY-MM-DD`, com truncamento para o último dia de
   mês curto; ainda não foram definidas as regras definitivas de feriados/fechamento de cartão.
4. **Autorização**: somente proprietário do espaço pode acessar registros; membership
   `owner` criado automaticamente. Não há convites nem permissões compartilhadas na S0.
5. **Imutabilidade**: lançamentos contábeis postados não podem ser editados/deletados;
   correção por compensação, a ser implementada em S1/M2.
6. **Idempotência**: chave única por espaço; mesma requisição devolve o mesmo lançamento,
   mesmo identificador com valores divergentes falha.
7. **Saldos**: derivados de linhas do diário por `account_balances` com `security_invoker`.
8. **Sem infraestrutura ativada**: não há projeto remoto configurado, login ou frontend
   funcional neste pacote. Migração deve ser executada apenas em ambiente de desenvolvimento
   controlado e testada antes de produção.

## Limites intencionais da S0

- `card_purchase` representa consumo + dívida total no cartão; ainda **não** distribui
  parcelas por fatura/vencimento — isso está previsto para S2.
- As entidades de importação, recorrência, XP e orçamento permanecem somente nas
  especificações; não há processamento bancário nem gamificação no código S0.
- O campo `effective_on` representa a data civil atribuída ao fato postado; futuros
  lançamentos previstos precisam de entidade própria, sem mover caixa real.
- Sem teste SQL executado neste ambiente; os cenários T01, T03, T04, T10 e T11
  foram preparados em `supabase/tests/01_s0_integration.sql` para execução com Postgres.
- O gatilho de imutabilidade impede remoção de lançamentos históricos mesmo via
  cascata comum; futura política de exclusão de usuário precisa de fluxo específico
  de eliminação segura e auditada, sem contornar a proteção inadvertidamente.

## Próximo checkpoint

1. Disponibilizar Postgres/Supabase de desenvolvimento e rodar migração + teste SQL.
2. Corrigir qualquer incompatibilidade descoberta no banco real.
3. Implementar S1: autenticação, contas, operação real e primeiro dashboard.
4. Antes do beta: políticas de privacidade, exportação/exclusão e restauração de backup.
