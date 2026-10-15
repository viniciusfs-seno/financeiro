# Primeira mensagem para o Codex

Copie a mensagem abaixo para o Codex **com a pasta raiz `financeiro/` aberta no VS Code**.

---

Estou continuando o projeto **Financeiro**, com S0 e S1 até C2 incorporadas à main
pelos PRs #1–#8, sem infraestrutura paga. A conclusão consolidada da S1 está no
PR #9, branch `feat/s1-conclusao`; confirme seu estado antes de trabalhar.
Consulte `docs/RELATORIO_S0.md`, `docs/RELATORIO_S1_A.md` e
`docs/RELATORIO_S1_B.md` para validação efetiva e limites.

**Antes de implementar qualquer coisa:**
1. Leia `AGENTS.md`, `README.md`, `docs/ESTADO_ATUAL.md`, `docs/DECISOES_S0.md` e os três documentos `docs/specs/`.
2. Inspecione `packages/domain`, as migrations e os testes SQL existentes. Diferencie código implementado de funcionalidades apenas planejadas.
3. Execute os testes que puder no ambiente local e relate resultados exatos.
4. Inspecione as migrations original e incremental e todas as suítes de `supabase/tests/`, priorizando RLS, ownership, RPC, idempotência, concorrência e integridade.
5. Use `docs/AMBIENTE_LOCAL_S0.md` e `npm run verify:s0` para reproduzir a validação exclusivamente local. O reset apaga somente o banco descartável do projeto; não execute testes durante a inicialização/reset.
6. Leia os contratos/planos S1-B/C, `docs/S1_D_CONTRATO_COMPENSACAO.md`, `docs/RELATORIO_S1.md` e `docs/GUIA_USO_LOCAL_S1.md`. A conclusão contínua da S1 e o contrato detalhado de compensação foram aprovados explicitamente. Preserve original imutável, inversão na data original, precisão e comparação integral de payload no replay.
7. Não execute E2E pesado em paralelo com concorrência no Windows nem reinicie banco em uso. Não acesse Supabase hospedado, produção ou serviços pagos. Não faça merge automático nem avance para S2, importadores ou gamificação sem nova instrução.

Quero mudanças pequenas e verificáveis, com testes, documentação e commits organizados.
Não trate resultados históricos como execução atual; reproduza o que a tarefa exigir.
O workflow implementado não deve ser descrito como aprovado no GitHub sem evidência.

---
