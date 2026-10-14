# Estado atual — S1-A incorporada; contrato S1-B em revisão documental

**Referência: 14/10/2026.** S0 v0.2 aprovada, validada em Supabase local descartável
e no CI do GitHub Actions e incorporada à `main` pelo PR #1. Não implantada, sem
dados reais. O planejamento do PR #2 e a S1-A do PR #3 foram incorporados à
`main` pelo proprietário. Há interface demonstrativa, sem Auth, API ou persistência
financeira. O checkpoint autorizado agora é somente preparar contrato e plano
detalhado S1-B, sem implementação ou migrations. Não houve implantação.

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

## Checkpoint S1 — fundação visual demonstrativa

- PR #2 e [PR #3](https://github.com/viniciusfs-seno/financeiro/pull/3) incorporados;
  S1-A demonstrativa presente na `main` (merge `2bf63d7`).
- S1-A — Fundação Visual e Navegação: React/TypeScript/Vite, Tailwind, tokens, temas claro/escuro,
  Panorama, Movimentações, Contas, Ajustes e novo lançamento demonstrativo;
  privacidade visual, diálogos acessíveis, filtros locais, estados simulados,
  testes, build/CI e capturas desktop/mobile. Ver [RELATORIO_S1_A.md](RELATORIO_S1_A.md)
  para resultados efetivamente executados e limitações.
- Dados fictícios explicitamente identificados e sem persistência financeira;
  nenhum Auth, API, migration, categoria persistida ou compensação nessa fase.
- S1-B–E permanecem planejadas, sem autorização de execução automática. Contrato
  SQL de onboarding requer revisão; compensação exige aprovação específica em S1-D.
- Propostas S1-B nesta branch `docs/s1-b-contrato-onboarding`:
  [contrato](S1_B_CONTRATO_ONBOARDING.md) e [plano detalhado](S1_B_PLANO_IMPLEMENTACAO.md).
  São propostas não implementadas: vínculos pessoais/contas técnicas, RPC atômica,
  concorrência, leitura textual, Auth local e critérios de aceite. Dependem de aprovação.

Fontes do planejamento: [S1_PLANO_IMPLEMENTACAO.md](S1_PLANO_IMPLEMENTACAO.md) e
[S1_UX_E_DESIGN_SYSTEM.md](S1_UX_E_DESIGN_SYSTEM.md). Aprovação de direção visual ou
arquitetural não significa funcionalidade financeira conectada entregue.

## Não implementado / não autorizado

- Nenhum projeto Supabase hospedado criado, acessado, alterado ou vinculado.
- Sem autenticação (inclusive Google OAuth), onboarding transacional, interface
  conectada, PWA instalável/offline ou sincronização.
- Sem importadores, faturas/calendário completos, recorrências, planejamento ou XP.
- Sem compensação/estorno, exportação/exclusão ou backup/restauração operacional.
- Sem uso real, publicação, beta ou merge automático na `main`.

**S0 não equivale ao M0 completo nem autoriza beta com dados reais.** O checkpoint
atual é a revisão documental do contrato S1-B. Não fazer merge automático nem
implementar S1-B antes da aprovação específica. Avaliação humana com leitor de tela
e aparelhos físicos da S1-A continua sem execução registrada; merge não prova esses testes.
