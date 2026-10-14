# Primeira mensagem para o Codex

Copie a mensagem abaixo para o Codex **com a pasta raiz `financeiro/` aberta no VS Code**.

---

Estou continuando o projeto **Financeiro** a partir da S0 v0.2, sem infraestrutura paga.
Consulte `docs/RELATORIO_S0.md` para a validação local e seus limites.

**Antes de implementar qualquer coisa:**
1. Leia `AGENTS.md`, `README.md`, `docs/ESTADO_ATUAL.md`, `docs/DECISOES_S0.md` e os três documentos `docs/specs/`.
2. Inspecione `packages/domain`, as migrations e os testes SQL existentes. Diferencie código implementado de funcionalidades apenas planejadas.
3. Execute os testes que puder no ambiente local e relate resultados exatos.
4. Inspecione as migrations original e incremental e todas as suítes de `supabase/tests/`, priorizando RLS, ownership, RPC, idempotência, concorrência e integridade.
5. Use `docs/AMBIENTE_LOCAL_S0.md` e `npm run verify:s0` para reproduzir a validação exclusivamente local. O reset apaga somente o banco descartável do projeto; não execute testes durante a inicialização/reset.
6. Não acesse Supabase hospedado, produção ou serviços pagos. Não comece S1, Open Finance, importadores ou gamificação sem nova instrução.

Quero mudanças pequenas e verificáveis, com testes, documentação e commits organizados.
Não trate resultados históricos como execução atual; reproduza o que a tarefa exigir.
O workflow implementado não deve ser descrito como aprovado no GitHub sem evidência.

---
