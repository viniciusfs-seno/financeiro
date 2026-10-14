# Estado atual — S0 encerrada; S1 em preparação documental

**Referência: 14/10/2026.** S0 v0.2 aprovada, validada em Supabase local descartável
e no CI do GitHub Actions e incorporada à `main` pelo PR #1. Não implantada, sem
interface utilizável e sem dados reais. S1-A autorizada condicionalmente ao merge
do PR #2; nesta etapa há somente atualização de documentação.

## Implementado

- Domínio TypeScript com dinheiro `bigint`, datas civis, parcelas exatas e eventos
  balanceados. Normalização alinhada à RPC e limites de calendário verificados.
- Migration original preservada e migration incremental de integridade: conferência
  diferida também nas linhas, bloqueio transacional do cabeçalho, retry idempotente
  após arquivamento e validação explícita de parâmetros.
- Cinco tabelas com RLS e grants mínimos. Diário sem escrita direta pelos clientes;
  RPC verifica proprietário. Funções privadas sem acesso pelos papéis da API.
- View `account_balances` acumulada preservada; RPC aditiva `account_balances_as_of`
  com corte civil inclusivo, `SECURITY INVOKER`, valores exatos e isolamento RLS.
- Ferramentas fixadas, configuração Supabase local, scripts protegidos por destino
  e workflow para domínio, SQL, RLS/RPC, concorrência, HTTP e checks oficiais.

## Evidências e reprodução

Consulte [RELATORIO_S0.md](RELATORIO_S0.md) para resultados efetivamente executados,
critérios de aceite e limitações; [AMBIENTE_LOCAL_S0.md](AMBIENTE_LOCAL_S0.md) para
versões, comandos, cache dos checks e cuidados com a stack local.

O [workflow, execução #3](https://github.com/viniciusfs-seno/financeiro/actions/runs/38628525965)
do [PR #1](https://github.com/viniciusfs-seno/financeiro/pull/1) foi aprovado em
14/10/2026, com jobs `core` e `database` em **success**. O relatório registra os
11 testes de domínio, 12 cenários de integração e checks oficiais aprovados nos
ambientes validados. Essa evidência não equivale a teste de produção ou uso real.

## Checkpoint S1 — planejamento aprovado, aplicação ainda não implementada

- PR #2, branch `docs/s1-planejamento-ux`: registrar as decisões aprovadas e os
  limites de autorização, sem alterar código, configurações executáveis ou banco.
- Após revisão e merge do PR #2 pelo proprietário: criar branch própria da S1-A
  a partir da `main` atualizada. Não implementar nesta branch documental.
- S1-A — Fundação Visual e Navegação: Vite/React, tokens, temas claro/escuro,
  Panorama, Movimentações, Contas, Ajustes e novo lançamento demonstrativo;
  acessibilidade, testes, build/CI e capturas desktop/mobile.
- Dados fictícios explicitamente identificados e sem persistência financeira;
  nenhum Auth, API, migration, categoria persistida ou compensação nessa fase.
- S1-B–E permanecem planejadas, sem autorização de execução automática. Contrato
  SQL de onboarding requer revisão; compensação exige aprovação específica em S1-D.

Fontes do planejamento: [S1_PLANO_IMPLEMENTACAO.md](S1_PLANO_IMPLEMENTACAO.md) e
[S1_UX_E_DESIGN_SYSTEM.md](S1_UX_E_DESIGN_SYSTEM.md). Aprovação de direção visual ou
arquitetural não significa funcionalidade entregue.

## Não implementado / não autorizado

- Nenhum projeto Supabase hospedado criado, acessado, alterado ou vinculado.
- Sem frontend, Google OAuth, onboarding, dashboard, PWA ou sincronização.
- Sem importadores, faturas/calendário completos, recorrências, planejamento ou XP.
- Sem compensação/estorno, exportação/exclusão ou backup/restauração operacional.
- Sem uso real, publicação, beta ou merge automático na `main`.

**S0 não equivale ao M0 completo nem autoriza beta com dados reais.** O checkpoint
atual é a revisão/merge do PR #2. Não fazer merge automático nem avançar para S1-B.
