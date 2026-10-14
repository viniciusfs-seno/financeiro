# AGENTS.md — Financeiro (instruções do projeto para agentes de desenvolvimento)

Este repositório é a base de um app financeiro pessoal, acessível por PC e celular (web responsiva/PWA), com planejamento, importação de extratos e gamificação baseada em compromissos definidos pelo usuário. Em outubro/2026 a **S0 v0.2 foi aprovada em CI e incorporada à `main` pelo PR #1**. O planejamento do PR #2 e a interface demonstrativa S1-A do PR #3 foram incorporados à `main`, sem implantação, Auth ou persistência financeira no frontend. O checkpoint atual é exclusivamente documental: contrato e plano detalhado S1-B para aprovação.

## Antes de qualquer tarefa

1. Leia `docs/ESTADO_ATUAL.md` e `docs/DECISOES_S0.md`.
2. Leia as seções relevantes de `docs/specs/01_PRD_v1.0.md`, `docs/specs/02_ARQUITETURA_E_REGRAS_v1.0.md` e `docs/specs/03_ROADMAP_E_CRITERIOS_v1.0.md`.
3. Para tarefas que dependam de integrações externas, valide documentação atual; não trate limites gratuitos/preços como invariáveis.
4. Verifique a implementação existente antes de propor alterações; diga o que é real e o que está apenas especificado.

## Prioridade operacional atual

- **Prioridade 1:** preparar e revisar contrato e plano S1-B na branch `docs/s1-b-contrato-onboarding`, criada da `main` após o merge do PR #3. Ler `docs/S1_B_CONTRATO_ONBOARDING.md` e `docs/S1_B_PLANO_IMPLEMENTACAO.md`, além dos documentos S1 existentes.
- **Autorização atual:** apenas documentação. Não implementar funcionalidades, instalar dependências, alterar configuração executável/CI/testes ou criar/aplicar migrations. Contrato e implementação S1-B exigem aprovação específica antes de programar.
- **Limite da S1-A:** dados fictícios identificados, sem persistência financeira, Auth/API, migrations, categorias persistidas ou compensações. O fluxo de novo lançamento é uma simulação e não altera a amostra.
- **Preservar S0:** manter sua regressão integral e as decisões financeiras. Consultar `docs/RELATORIO_S0.md` e `docs/AMBIENTE_LOCAL_S0.md`. Não fazer merge automático nem avançar para S1-B. Onboarding transacional é direção para S1-B, sujeita a revisão SQL; contrato/implementação de compensação dependem de aprovação específica em S1-D.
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
3. Execute `npm test` e, quando disponível, testes SQL/E2E e `npm run typecheck:domain`. Para frontend: `npm run web:typecheck`, `npm run web:test`, `npm run web:build` e `npm run web:e2e` (requer navegadores Playwright).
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
