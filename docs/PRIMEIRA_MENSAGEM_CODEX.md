# Primeira mensagem para o Codex

Copie a mensagem abaixo para o Codex **com a pasta raiz `financeiro/` aberta no VS Code**.

---

Estou continuando o projeto **Financeiro**, com S0 e S1-A incorporadas à main
e S1-B exclusivamente local incorporada à main pelos PRs #4/#5, sem infraestrutura paga.
Consulte `docs/RELATORIO_S0.md`, `docs/RELATORIO_S1_A.md` e
`docs/RELATORIO_S1_B.md` para validação efetiva e limites.

**Antes de implementar qualquer coisa:**
1. Leia `AGENTS.md`, `README.md`, `docs/ESTADO_ATUAL.md`, `docs/DECISOES_S0.md` e os três documentos `docs/specs/`.
2. Inspecione `packages/domain`, as migrations e os testes SQL existentes. Diferencie código implementado de funcionalidades apenas planejadas.
3. Execute os testes que puder no ambiente local e relate resultados exatos.
4. Inspecione as migrations original e incremental e todas as suítes de `supabase/tests/`, priorizando RLS, ownership, RPC, idempotência, concorrência e integridade.
5. Use `docs/AMBIENTE_LOCAL_S0.md` e `npm run verify:s0` para reproduzir a validação exclusivamente local. O reset apaga somente o banco descartável do projeto; não execute testes durante a inicialização/reset.
6. Leia os contratos/planos S1-B e S1-C, `docs/AMBIENTE_LOCAL_S1_B.md` e os relatórios C1/C2. O PR #7 incorporou C1; exclusivamente C2 (conta manual adicional com RPCs existentes) foi autorizada. Não avançar para C3–C5 nem implementar movimentações/categorias/compensações na UI sem nova autorização.
7. Não execute E2E pesado em paralelo com concorrência no Windows nem reinicie banco em uso. Não acesse Supabase hospedado, produção ou serviços pagos. Não faça merge automático nem avance para compensação, importadores ou gamificação sem nova instrução.

Quero mudanças pequenas e verificáveis, com testes, documentação e commits organizados.
Não trate resultados históricos como execução atual; reproduza o que a tarefa exigir.
O workflow implementado não deve ser descrito como aprovado no GitHub sem evidência.

---
