# Primeira mensagem para o Codex

Copie a mensagem abaixo para o Codex **com a pasta raiz `financeiro/` aberta no VS Code**.

---

Estou continuando o projeto **Financeiro** a partir da S0 v0.1, sem infraestrutura paga. Este repositório contém todas as especificações e a base de código inicial.

**Antes de implementar qualquer coisa:**
1. Leia `AGENTS.md`, `README.md`, `docs/ESTADO_ATUAL.md`, `docs/DECISOES_S0.md` e os três documentos `docs/specs/`.
2. Inspecione `packages/domain`, as migrations e os testes SQL existentes. Diferencie código implementado de funcionalidades apenas planejadas.
3. Execute os testes que puder no ambiente local e relate resultados exatos.
4. Audite a migração `supabase/migrations/20261014190000_s0_foundation.sql` e `supabase/tests/01_s0_integration.sql`, priorizando RLS, ownership, autorização de RPC, idempotência, integridade e segurança dos lançamentos.
5. Proponha um **plano curto e ordenado** para concluir o checkpoint S0 usando Supabase/Postgres de desenvolvimento. Sem acessar produção nem contratar serviços. Se depender de configurações/credenciais indisponíveis, liste exatamente o que preciso configurar; nunca invente chaves.
6. Não comece S1, Open Finance, importadores ou gamificação antes de confirmarmos a fundação S0 e seus testes.

Quero mudanças pequenas e verificáveis, acompanhadas de testes, documentação atualizada e sugestões de commits. Não assuma que migrations ou RLS já foram testados: até agora **8 testes TypeScript passaram**, mas os cenários PostgreSQL ainda estão pendentes.

---
