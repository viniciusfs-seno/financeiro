# AGENTS.md — Financeiro (instruções do projeto para agentes de desenvolvimento)

**Autorização vigente — 15/10/2026:** após incorporar o PR #8 (`501d229`), o
proprietário autorizou concluir o restante da S1 continuamente, sem novas paradas
por C3/C4/C5/D/E. Branch `feat/s1-conclusao`, commits pequenos e uma entrega de
revisão consolidada. Os checkpoints abaixo exclusivos de C2 são históricos e
estão superados por esta autorização. Continuam proibidos merge automático,
infraestrutura hospedada, deploy, serviços pagos e uso financeiro real.
Semântica detalhada de compensação aprovada explicitamente na mesma sessão,
em `docs/S1_D_CONTRATO_COMPENSACAO.md`. Implementar e provar seus critérios.

Este repositório é a base de um app financeiro pessoal, acessível por PC e celular (web responsiva/PWA), com planejamento, importação de extratos e gamificação baseada em compromissos definidos pelo usuário. S0, S1-A, S1-B e C1 foram incorporadas à `main`; C1 pelo PR #7 (`0d0df52`). O proprietário autorizou exclusivamente C2 — conta manual adicional, em `feat/s1-c2-conta-adicional`. Leia `docs/RELATORIO_S1_C2.md`. Nenhuma implantação ou projeto hospedado.

## Antes de qualquer tarefa

1. Leia `docs/ESTADO_ATUAL.md` e `docs/DECISOES_S0.md`.
2. Leia as seções relevantes de `docs/specs/01_PRD_v1.0.md`, `docs/specs/02_ARQUITETURA_E_REGRAS_v1.0.md` e `docs/specs/03_ROADMAP_E_CRITERIOS_v1.0.md`.
3. Para tarefas que dependam de integrações externas, valide documentação atual; não trate limites gratuitos/preços como invariáveis.
4. Verifique a implementação existente antes de propor alterações; diga o que é real e o que está apenas especificado.

## Prioridade operacional atual

- **Prioridade 1:** revisar C2 conforme `docs/S1_C_CONTRATOS_FINANCEIROS.md`, `docs/S1_C_PLANO_IMPLEMENTACAO.md` e `docs/RELATORIO_S1_C2.md`.
- **Autorização atual:** exclusivamente C2 — formulário responsivo de conta manual adicional, revisão, recibo, atualização autorizada dos saldos e recuperação de falhas via RPCs existentes. Sem migrations novas ou alterações de contrato SQL. Não implementar C3–C5, lançamentos/histórico/categorias conectados, compensação S1-D ou resumos S1-E. Sem projeto hospedado, serviços pagos, deploy ou merge automático.
- **Limite da S1-A:** dados fictícios identificados, sem persistência financeira, Auth/API, migrations, categorias persistidas ou compensações. O fluxo de novo lançamento é uma simulação e não altera a amostra.
- **Preservar S0:** manter sua regressão integral, assinaturas e decisões financeiras. Consultar `docs/RELATORIO_S0.md` e `docs/AMBIENTE_LOCAL_S0.md`. Onboarding usa vínculo explícito e contas técnicas protegidas; saldo é derivado do diário e transportado como texto. Não adotar legado automaticamente. Contrato/implementação de compensação dependem de aprovação específica em S1-D.
- **Separação:** `/demo/*` não chama API nem grava; `/app/*` não usa fixtures como fallback. Somente Auth usa sessionStorage por aba; nenhum dado financeiro/rascunho persistido no navegador. Nunca anexar traces/vídeos/storageState de Auth ou credenciais de fixtures.
- Não pular diretamente para gamificação, Open Finance ou PDF antes dos marcos previstos no roadmap.

## Convenções e segurança inegociáveis

- Valores em centavos inteiros (`bigint` no domínio); não usar float para cálculos monetários.
- Partidas contábeis balanceadas e operações atômicas; transferências não são receita, saldo inicial não é receita, pagamento de fatura não cria despesa de consumo novamente.
- Separar transações ocorridas, obrigações e previsões. Nunca afetar saldos realizados com previsões.
- Operações críticas idempotentes; proibir duplicação ao repetir requisições/importações.
- Usar RLS e autorização no banco para **todas** as tabelas acessíveis; testar isolamento entre duas pessoas e acesso anônimo. `service_role`/secret key nunca no frontend.
- Não incluir dados bancários reais, e-mails privados, tokens, senhas ou extratos no repo, fixtures ou logs. Usar dados fictícios/anonimizados.
- Não publicar em produção, modificar projetos Supabase externos, criar serviços pagos ou executar migrações remotas sem autorização explícita do proprietário.
- Não criar conexões bancárias por captura de senha; Open Finance só com provedores autorizados quando o projeto justificar.
- Gamificação: recompensar hábitos/compromissos personalizados, sem penalizar dificuldades financeiras; opt-out e modo discreto.
- Foco em uso responsivo e inclusivo, português do Brasil, moeda BRL e plataforma inicialmente gratuita.

## Fluxo de trabalho recomendado

1. Explique o objetivo, o escopo, as dependências e o critério de aceite.
2. Faça uma alteração pequena por vez, evitando reescritas grandes sem necessidade.
3. Execute `npm test` e, quando disponível, testes SQL/E2E e `npm run typecheck:domain`. Para frontend: `npm run web:typecheck`, `npm run web:test`, `npm run web:build` e `npm run web:e2e`. Para S1-B: `npm run web:local:build` e `npm run web:e2e:auth`, com a stack local pronta. Não executar E2E pesado junto da regressão de concorrência no Windows nem duas suítes na porta 4173.
4. Se um teste não rodar por falta de Supabase, banco ou ferramenta, registre explicitamente a limitação — nunca declare que passou.
5. Atualize docs relevantes e `docs/ESTADO_ATUAL.md` ao mudar o estado efetivo de uma funcionalidade.
6. Mostre os arquivos alterados, testes executados e pendências. Prefira commits organizados por etapa.

## Documentos canônicos

- `docs/specs/01_PRD_v1.0.md` — comportamento do produto
- `docs/specs/02_ARQUITETURA_E_REGRAS_v1.0.md` — regras financeiras e arquitetura
- `docs/specs/03_ROADMAP_E_CRITERIOS_v1.0.md` — marcos, backlog e testes de aceite
- `docs/DECISOES_S0.md` — convenções já implementadas
- `docs/ESTADO_ATUAL.md` — fotografia honesta do progresso

Em caso de conflito, não adivinhe: identifique a divergência ao proprietário e proponha uma resolução documentada; código e testes prevalecem para afirmar o estado **atual**, não para modificar silenciosamente os requisitos.
