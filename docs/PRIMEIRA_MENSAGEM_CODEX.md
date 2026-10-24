# Primeira mensagem para o Codex

Copie a mensagem abaixo para o Codex **com a pasta raiz `financeiro/` aberta no VS Code**.

---

Estou continuando o projeto **Financeiro**, com S0, S1 e S2 incorporadas à main.
S1: PR #9; S2: PR #11, merge `38845f13ce72e23061e93c88095efa846e09ccf8`,
incluindo a correção Windows CRLF/LF. Workflow #80 aprovado nos quatro jobs.
Consulte `docs/RELATORIO_S2.md` e `docs/RELATORIO_MANUTENCAO_POS_S2.md` para
validações e limites. Confirme branch, árvore e origem antes de implementar;
preserve alterações locais. Não implemente diretamente na main.

**Antes de implementar qualquer coisa:**
1. Leia `AGENTS.md`, `README.md`, `docs/ESTADO_ATUAL.md`, `docs/DECISOES_S0.md` e os três documentos `docs/specs/`.
2. Inspecione `packages/domain`, as migrations e os testes SQL existentes. Diferencie código implementado de funcionalidades apenas planejadas.
3. Execute os testes que puder no ambiente local e relate resultados exatos.
4. Inspecione as migrations original e incremental e todas as suítes de `supabase/tests/`, priorizando RLS, ownership, RPC, idempotência, concorrência e integridade.
5. Use `docs/AMBIENTE_LOCAL_S0.md` e `npm run verify:s0` para reproduzir a validação exclusivamente local. O reset apaga somente o banco descartável do projeto; não execute testes durante a inicialização/reset.
6. Leia os contratos S1-B/C/D, `docs/S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md`, `docs/RELATORIO_S2.md` e `docs/GUIA_USO_LOCAL_S2.md`. Preserve migrations financeiras, RPCs, RLS, original imutável, inversão na data original, precisão e comparação integral de payload no replay. Diferencie correção de erro de estorno real.
7. Não execute E2E pesado em paralelo com concorrência no Windows nem reinicie banco em uso. Não acesse Supabase hospedado, produção ou serviços pagos. Sem push/merge automático ou avanço para S3, importadores ou gamificação sem nova instrução. Ao terminar, `npm run db:stop`.

Quero mudanças pequenas e verificáveis, com testes, documentação e commits organizados.
Não trate resultados históricos como execução atual; reproduza o que a tarefa exigir.
O workflow implementado não deve ser descrito como aprovado no GitHub sem evidência.

---
