# AGENTS.md — Financeiro (instruções do projeto para agentes de desenvolvimento)

**Autorização vigente — S3, 24/10/2026:** proprietário autorizou S3 completa
(B09/B10), domínio, migrations aditivas, backend, interface, regressões e commits
locais em `feat/s3-importacao-extratos`, após PR #12 incorporado (`90af98e`).
Ler `docs/S3_PLANO_IMPLEMENTACAO.md`, `docs/S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md`,
`docs/S3_CRITERIOS_ACEITE.md` e `docs/RELATORIO_S3.md`. D1–D7 aprovadas explicitamente
pela resposta “Aprovo” ao checkpoint `e196e03`, registrada em `d990f59`.
Implementação financeira autorizada; executar S3 inteira
sem checkpoints por subdivisão. Preservar S0–S2 e migrations anteriores; sem
push/merge automático, infraestrutura hospedada, deploy, dados reais ou S4.
As proibições de iniciar S3 no contexto anterior abaixo são históricas e foram
substituídas por esta tarefa. Não inferir aprovação financeira do escopo geral.

**Contexto anterior de manutenção — 24/10/2026:** S0, S1 e S2 concluídas e incorporadas à
`main`. S1: PR #9 (`2789bdc`); S2: PR #11, merge
`38845f13ce72e23061e93c88095efa846e09ccf8`, workflow #80 aprovado nos quatro jobs.
A correção Windows CRLF/LF e suas regressões também foram incorporadas.
Node canônico atualizado para **24.22.1 LTS** em `.nvmrc`, incluindo undici
embutido 7.30.1. Complemento de segurança autorizado na mesma branch de manutenção,
preservando os quatro commits anteriores, com validação real no novo runtime.
Manutenção técnica autorizada em `chore/s2-seguranca-ci-docs`: dependências,
GitHub Actions, documentação pós-merge e checklist manual, com regressão completa
e commits locais. Sem checkpoints adicionais dentro desse escopo. Não modificar
migrations financeiras, RPCs, RLS ou contratos aprovados. Não iniciar S3.
Continuam proibidos push/merge sem autorização, infraestrutura hospedada, deploy,
serviços pagos e uso financeiro real. O contrato S1-D cobre quatro naturezas;
cartões seguem o complemento S2, ambos preservados.

Este repositório contém um app financeiro pessoal web responsivo, com contas, movimentações, histórico, Panorama, cartões, faturas e calendário locais. S3 implementa importação OFX/CSV, reconciliação, regras pessoais e desfazer auditável na branch própria; conferir resultados efetivos no relatório S3. Planejamento avançado e gamificação permanecem futuros. S0–S2 e manutenção estão na `main`; nenhuma implantação, projeto hospedado ou dado financeiro real.

## Antes de qualquer tarefa

1. Leia `docs/ESTADO_ATUAL.md` e `docs/DECISOES_S0.md`.
2. Leia as seções relevantes de `docs/specs/01_PRD_v1.0.md`, `docs/specs/02_ARQUITETURA_E_REGRAS_v1.0.md` e `docs/specs/03_ROADMAP_E_CRITERIOS_v1.0.md`.
3. Para tarefas que dependam de integrações externas, valide documentação atual; não trate limites gratuitos/preços como invariáveis.
4. Verifique a implementação existente antes de propor alterações; diga o que é real e o que está apenas especificado.

## Prioridade operacional atual

- **Prioridade 1:** revisar a S3 no PR #13, branch `feat/s3-importacao-extratos`, preservando S0–S2. Validação inicial: domínio 29/29, web 49/49, banco 87/87 e Auth 70/70; esses números são históricos. Correções dos dois P2 apontados em `3e397b6` têm cenários e resultados próprios no complemento de `docs/RELATORIO_S3.md`; conferir o CI do SHA efetivamente publicado. PR #12 incorporado em `90af98e`. Não fazer push/merge nem avançar S4 automaticamente.
- **Autorização atual:** S3 completa com contrato D1–D7 aprovado. Checklist humano em `docs/CHECKLIST_VALIDACAO_MANUAL.md` permanece não executado até avaliação humana efetiva. Sem projeto hospedado, serviços pagos, deploy, push/merge automático ou S4.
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
