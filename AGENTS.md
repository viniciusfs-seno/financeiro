# AGENTS.md — Financeiro (instruções do projeto para agentes de desenvolvimento)

**Estado e limite vigente — 15/10/2026:** S1 incorporada pelo proprietário no
PR #9 (`2789bdc`), incluindo a revisão P2. Próximo trabalho: planejamento
consolidado da S2 em `docs/S2_PLANO_IMPLEMENTACAO.md`, aprovado pelo proprietário
na conversa. Implementação iniciada em `feat/s2-cartoes`: calendário puro e testes.
Antes de implementar SQL financeiro, aprovar o complemento específico em
`docs/S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md`, reservado pelo plano D4 e pela
seção de compatibilidade S0. Etapas internas não exigem novos checkpoints por subdivisão quando
o escopo completo estiver autorizado. Continuam proibidos merge automático,
infraestrutura hospedada, deploy, serviços pagos e uso financeiro real.
O contrato S1-D aprovado cobre somente as quatro naturezas documentadas, não cartões.

Este repositório é a base de um app financeiro pessoal, acessível por PC e celular (web responsiva/PWA), com planejamento, importação de extratos e gamificação baseada em compromissos definidos pelo usuário. S0 e S1 foram incorporadas à `main`, S1 concluída pelo PR #9 (`2789bdc`). Nenhuma implantação ou projeto hospedado.

## Antes de qualquer tarefa

1. Leia `docs/ESTADO_ATUAL.md` e `docs/DECISOES_S0.md`.
2. Leia as seções relevantes de `docs/specs/01_PRD_v1.0.md`, `docs/specs/02_ARQUITETURA_E_REGRAS_v1.0.md` e `docs/specs/03_ROADMAP_E_CRITERIOS_v1.0.md`.
3. Para tarefas que dependam de integrações externas, valide documentação atual; não trate limites gratuitos/preços como invariáveis.
4. Verifique a implementação existente antes de propor alterações; diga o que é real e o que está apenas especificado.

## Prioridade operacional atual

- **Prioridade 1:** executar o plano S2 aprovado, preservando S0/S1. Calendário de uma versão fixa e parcelamento previstos no domínio; ainda sem SQL/UI S2. Ler `docs/RELATORIO_S2_EM_ANDAMENTO.md` para testes efetivos e pendência contratual. CI final S1 em `ed2325c`: quatro jobs aprovados, banco 51/51 e E2E Auth 54/54.
- **Autorização atual:** plano D1–D6 aprovado; complementar a aprovação específica de correções de cartões e guarda dos novos passivos antes de migrations. Nenhum novo checkpoint por subdivisão após fechar esses contratos. Sem projeto hospedado, serviços pagos, deploy ou merge automático.
- **Limite histórico da S1-A / demonstração atual:** dados fictícios identificados, sem persistência financeira ou API em `/demo/*`. Seu novo lançamento é uma simulação e não altera a amostra. A aplicação local conectada S1 em `/app/*` é uma jornada distinta.
- **Preservar S0:** manter sua regressão integral, assinaturas e decisões financeiras. Consultar `docs/RELATORIO_S0.md` e `docs/AMBIENTE_LOCAL_S0.md`. Onboarding usa vínculo explícito e contas técnicas protegidas; saldo é derivado do diário e transportado como texto. Não adotar legado automaticamente. Compensação segue exclusivamente o contrato S1-D aprovado: original imutável, inversão na data original e substituto opcional atômico.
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
