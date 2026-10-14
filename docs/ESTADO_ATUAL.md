# Estado atual — S0 v0.2

**Referência: 14/10/2026.** Fundação financeira validada em Supabase exclusivamente
local e descartável. Não implantada, sem interface utilizável e sem dados reais.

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

O workflow está implementado. Sua execução no GitHub ainda não foi observada nesta
entrega; os resultados locais não são apresentados como aprovação do CI remoto.

## Não implementado / não autorizado

- Nenhum projeto Supabase hospedado criado, acessado, alterado ou vinculado.
- Sem frontend, Google OAuth, onboarding, dashboard, PWA ou sincronização.
- Sem importadores, faturas/calendário completos, recorrências, planejamento ou XP.
- Sem compensação/estorno, exportação/exclusão ou backup/restauração operacional.
- Sem uso real, publicação, beta ou merge automático na `main`.

**S0 não equivale ao M0 completo nem autoriza beta com dados reais.** A próxima
etapa depende de decisão do proprietário; não avançar automaticamente para S1.
