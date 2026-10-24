# Decisões técnicas executadas em S0 — 14/10/2026

**Complemento de estado em 15/10/2026:** S1 incorporada pelo PR #9 (`2789bdc`),
incluindo a correção P2. Contrato de compensação aprovado em
[S1_D_CONTRATO_COMPENSACAO.md](S1_D_CONTRATO_COMPENSACAO.md). A implementação é
aditiva, mantém as seis naturezas e assinaturas das RPCs S0 e introduz somente
a natureza reservada `reversal` pelo orquestrador de correção. As descrições de
pendência de compensação abaixo registram o estado histórico da S0/C2.
O plano [S2_PLANO_IMPLEMENTACAO.md](S2_PLANO_IMPLEMENTACAO.md) e seu complemento
financeiro foram aprovados. A branch `feat/s2-cartoes`, PR #11, implementa cartões,
faturas e calendário; resultados em [RELATORIO_S2.md](RELATORIO_S2.md).
A entrega foi incorporada à main pelo PR #11, merge `38845f1`. As decisões S0 abaixo são preservadas;
suas descrições de pendências retratam o checkpoint histórico da fundação.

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
8. **Infraestrutura somente local**: há Supabase descartável `financeiro-s0-test`,
   sem projeto remoto vinculado, login de produto ou frontend. Somente usuários de
   teste sintéticos; testes de Auth/API não constituem implementação da S1.

## Limites intencionais da S0

- `card_purchase` representa consumo + dívida total no cartão; ainda **não** distribui
  parcelas por fatura/vencimento — isso está previsto para S2.
- As entidades de importação, recorrência, XP e orçamento permanecem somente nas
  especificações; não há processamento bancário nem gamificação no código S0.
- O campo `effective_on` representa a data civil atribuída ao fato postado; futuros
  lançamentos previstos precisam de entidade própria, sem mover caixa real.
- SQL e integração executados no banco local; resultados em `docs/RELATORIO_S0.md`.
- O gatilho de imutabilidade impede remoção de lançamentos históricos mesmo via
  cascata comum; futura política de exclusão de usuário precisa de fluxo específico
  de eliminação segura e auditada, sem contornar a proteção inadvertidamente.

## Próximo checkpoint

1. S0 encerrada: CI aprovado e PR #1 incorporado à `main`, conforme evidências em
   `docs/RELATORIO_S0.md`. As decisões executadas de S0 permanecem preservadas.
2. Planejamento PR #2 e S1-A demonstrativa PR #3 incorporados à `main`. Nenhuma
   regra financeira S0 foi alterada por essas entregas.
3. S1-B incorporada pelos PRs #4/#5; planejamento S1-C do PR #6 incorporado
   (`2ee8175`). Proprietário autorizou exclusivamente C1, implementada em branch
   própria: tabelas/RPCs aditivas e testes locais, sem modificar assinaturas,
   fingerprints ou migrations S0/S1-B. Ver `RELATORIO_S1_C1.md` para evidências.
   C1 incorporada no PR #7 (`0d0df52`); C2 autorizada em branch própria,
   consumindo RPCs existentes, sem SQL novo. Ver `RELATORIO_S1_C2.md`.
   Compensação continua pendente de contrato aprovado em S1-D. O item 8 de
   “Implementado” acima retrata o limite histórico da S0, não a presença atual da S1-B.
4. Antes do beta: políticas de privacidade, exportação/exclusão e restauração de backup.

## Complemento S0 v0.2 — aprovado pelo proprietário

- TypeScript e ferramentas de validação antecipados de S1 para S0, fixados no lockfile.
- Migration inicial preservada; correções em migration incremental. Não houve mudança
  de convenção contábil, tipos de evento, titularidade ou assinatura da RPC de postagem.
- Chave e descrição usam o contrato SQL existente: remoção de espaços ASCII nas
  extremidades (`btrim`), preservando tabs e outros caracteres. Limites de texto em
  caracteres Unicode; datas financeiras e corte restritos a 1900–9999.
- Retry de operação concluída é autorizado e comparado antes de exigir contas ainda
  ativas. Operações novas exigem contas ativas e bloqueadas contra arquivamento
  concorrente. Conflitos de conteúdo continuam falhando, sem duplicar fatos.
- A conferência diferida usa função privada `SECURITY DEFINER`, `search_path` fixo
  e sem execução pública. Precisa ler todo o lançamento, inclusive quando a identidade
  da transação muda antes da conferência. Não concede acesso ao diário ao chamador.
- `account_balances` continua acumulada integral, incluindo eventos postados com
  data futura. Não deve ser rotulada como saldo de hoje.
- `account_balances_as_of(p_space_id uuid, p_as_of date)` retorna as mesmas colunas
  da view, respeita RLS e usa corte inclusivo em `effective_on`. Sem identidade falha;
  espaço alheio retorna zero linhas. Datas nulas/fora do contrato falham. Contas sem
  movimento retornam zero; arquivamento não elimina histórico. Não é projeção.
- Somas SQL usam `numeric` exato para evitar overflow de agregação. Ao consumir JSON
  na S1, preservar inteiros além de `Number.MAX_SAFE_INTEGER` com parsing sem perda;
  não converter saldos agregados para `Number`. O teste SQL cobre esse limite.
- Aviso oficial de RPC definer autenticada é intencional e restrito à assinatura
  existente; justificativa e demais limitações em `docs/AMBIENTE_LOCAL_S0.md`.
