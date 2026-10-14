# S1 — Primeira experiência funcional: plano de implementação v0.1

**Data:** 14/10/2026 · **Status:** proposta técnica para revisão, não implementação · **Dependência:** S0 aprovada no PR #1.
**Fontes canônicas:** `docs/specs/01_PRD_v1.0.md`, `02_ARQUITETURA_E_REGRAS_v1.0.md`, `03_ROADMAP_E_CRITERIOS_v1.0.md` e `docs/DECISOES_S0.md`.
**UX:** `docs/S1_UX_E_DESIGN_SYSTEM.md`. Em caso de divergência, prevalecem as especificações e uma decisão explícita documentada.

## 1. Meta e primeira jornada comprovável

Uma pessoa autenticada, usando apenas dados fictícios no Supabase local, deve conseguir:
1. entrar; criar seu espaço pessoal e uma conta bancária com saldo inicial e data de referência;
2. enxergar saldo correto na data atual, sem tratar abertura como receita;
3. lançar despesa à vista ou receita, conferir o histórico e ver saldo atualizado;
4. transferir dinheiro entre duas contas próprias, sem alterar o consolidado e sem criar receita/despesa;
5. entender o status de erro, ausência de rede, carregamento e conta vazia; usar as telas no celular e no desktop;
6. corrigir um erro de lançamento por compensação auditável, sem editar/excluir fatos postados.

**Cenário demonstrativo:** abrir com R$ 1.000,00; despesa de R$ 35,00 → R$ 965,00; transferir R$ 100,00 entre contas → soma dos ativos permanece R$ 965,00; abertura não aparece em receitas. Não persistir exemplos como dados reais nem gravar saldos calculados pelo cliente.

## 2. Escopo — entra / não entra

### S1 entra
- React + TypeScript + Vite em `apps/web`; Tailwind CSS e componentes acessíveis (shadcn/ui onde fizer sentido); organização por feature; lint, tipos, build e testes no CI.
- Autenticação Supabase, sessão persistida/expirada com estados claros e proteção de rotas; teste local por e-mail e senha com usuários fictícios. **Google OAuth é objetivo do produto**, mas configuração real do provedor depende de aprovação de credenciais/ambiente e não bloqueia o protótipo local.
- Onboarding de espaço pessoal, conta(s) de ativo e contas técnicas ocultas da interface; mecanismo idempotente/atômico ou retomável para evitar bootstrap parcial.
- Entrada de saldo inicial por lançamento `opening` (não receita), com data civil explícita; valores `bigint`/centavos em domínio, nunca `Number` em cálculo financeiro.
- Receitas, despesas à vista, transferências e histórico; agrupamento por data, filtros básicos, origem e tipos coerentes; RPC `post_financial_event` é a única via de postagem.
- Consulta `account_balances_as_of` com data de corte (inclusive); total de caixa é soma de contas `asset`, excluindo `expense`, `income`, `equity`, `liability` do caixa.
- Tratamento de duplicação/idempotência no cliente e no banco; nenhuma duplicação por clique duplo/retry.
- Correção: proposta de compensação vinculada ao evento original, com trilha e autorização. **Antes de implementar, desenhar e testar um contrato SQL aditivo específico; não permitir update/delete direto no diário.**
- Base de layout responsivo, estados de vazio/carregamento/erro/offline e ocultação de valores; acessibilidade teclado/contraste.
- E2E no navegador com dados falsos, testes de banco/RLS novos para qualquer migração e regressão S0.

### Não entra na S1
Cartões/faturas/parcelas por competência, obrigações futuras, saldo livre projetado, assinaturas, orçamento, metas, gamificação/XP, importação OFX/CSV/XLS/PDF, OCR, Open Finance, espaços compartilhados, PWA offline completo e lançamento futuro. Esses itens continuam em S2–M5 conforme roadmap.

**Conceitos na tela:** `saldo atual` = saldo dos ativos realizado até **hoje na zona do espaço**. A view `account_balances` é acumulada integral, inclui eventos com data futura e **não** deve alimentar diretamente um cartão rotulado “hoje”. `account_balances_as_of(..., hoje)` deve ser preferida. Sem programação de obrigações, **não** inventar valor de “comprometido” nem “livre projetado”.

## 3. Decisões de modelagem que o Codex precisa apresentar antes de alterar SQL

**D1: onboarding e contas técnicas.** `accounts.kind` representa tanto ativos reais (`asset`) quanto contas técnicas contábeis. Proposta: o usuário cadastra somente ativos visíveis (conta corrente, poupança, dinheiro, carteira); o sistema provê `equity`, `income` e `expense` internos necessários à RPC. Evitar um bootstrap que deixe espaço sem contas internas, ou que duplique contas em retry. Codex deve comparar RPC transacional controlada versus passos retomáveis protegidos antes de escolher.

**D2: categorias.** PRD requer categorias e o banco S0 não tem tabela de categorias; não simular categorias que não serão persistidas. Recomendar desenho de associação de categorias a movimentações (e possível categorização por linhas de despesa) sem criar segundo saldo autoritativo. Uma classificação “não classificado” é aceitável até a migração de categorias ser validada. Propor migração/testes específicos antes de adicionar filtros ou gráficos por categoria.

**D3: correção/estorno.** O diário é imutável e a RPC S0 aceita apenas seis tipos de eventos; `journal_entries` não tem `reversed_entry_id`. Codex deve elaborar proposta aditiva e idempotente de compensação com vínculo ao original, autorização, valores corretos, impossibilidade de estorno duplicado e teste de concorrência. Sem essa proposta aprovada, nenhuma tela deve prometer “editar lançamento”.

**D4: moeda e datas.** BRL inicialmente; valores inteiros como string no JSON e `bigint`/parse exato no domínio. `effective_on` é data civil; não inferir hoje via `new Date().toISOString().slice(0,10)` (UTC pode diferir da zona do espaço).

**D5: login local vs OAuth.** Usuários falsos via Supabase Auth local são suficientes para S1 pré-deploy. Para Google OAuth hospedado, solicitar aprovação/ambiente separado; nunca expor segredos OAuth. Não enviar emails reais nem ativar cadastro público em ambiente hospedado sem autorização.

## 4. Fases e critérios de aceite (um PR pequeno por fatia)

| Fase | Entrega | Critério objetivo |
|---|---|---|
| S1-A — UX e bootstrap web | Projeto Vite/React inicial; rotas esqueleto; tokens de tema, componentes e estados; testes e CI | App local abre; desktop/mobile 360 px sem overflow; lint, tipos, build e domínio S0 verdes; sem banco remoto |
| S1-B — autenticação e primeiro uso | Supabase Auth local; fluxo entrar/sair/retomar; criar espaço, contas internas, conta real e saldo inicial | RLS A/B/anon aprovado; conta com R$ 1.000 aparece como R$ 1.000, receita do período R$ 0; reentrada não duplica abertura |
| S1-C — movimentações | Formulário rápido para receita/despesa/transferência, listagem, filtros; RPC existente com chave estável | R$ 35 reduz caixa; 100 transferidos conservam consolidado; duplicação de clique/retry não cria novo fato; erros acessíveis |
| S1-D — correções auditáveis | Contrato aditivo de compensação autorizado previamente, SQL + UI de correção e histórico | Original preservado; compensação rastreável, atômica, idempotente; RLS e concorrência verdes |
| S1-E — panorama e endurecimento UX | Dashboard por data de corte, cartões, testes E2E desktop/mobile, estados de rede, revisão de a11y | Nenhuma projeção falsa; valores exatos; S0 + S1 passam no CI; guia de uso e decisão sobre próximo marco |

**Sequência preferida:** revisar/assinar brief UX → S1-A → S1-B → S1-C → S1-D → S1-E. Reavaliar tamanho dos PRs se alguma fatia crescer demais. Não atualizar `main` diretamente; um PR por entrega. Não iniciar a fase seguinte sem os critérios da anterior.

## 5. Contratos técnicos e orientações de implementação

- Preservar `supabase/migrations/20261014190000_s0_foundation.sql` e `20261014200000_s0_integrity.sql`; qualquer DDL novo entra em migrations incrementais e testes.
- Invocar `post_financial_event` com assinatura atual; não conceder INSERT/UPDATE/DELETE direto em diário. Separar RPCs de negócio da camada React.
- `@supabase/supabase-js` com URL/chave publicável **local** para S1-A/B; admin/service role e senha Postgres jamais entram no bundle. Variáveis `VITE_*` são públicas, inclusive em builds.
- Não transformar `bigint` ou `numeric` monetário em float; inserir limites seguros na camada de apresentação, usar formatação pt-BR que preserve precisão e strings monetárias de API.
- Estado de servidor e invalidação pontual via TanStack Query; formulário com React Hook Form + Zod se adotados no lockfile. Bibliotecas sugeridas, não introduzir sem avaliação de versão/tamanho.
- Testar `accounts` pertencentes a espaços diferentes, conta arquivada, sessão expirada, conexão interrompida, reenvio de operação e múltiplas submissões.
- Qualquer teste automatizado de browser usa dados sintéticos e ambiente Supabase local isolado; nunca apontar E2E ou `db:reset` para infraestrutura externa.
- Proibir logs que contenham valores privados, senha, tokens e nomes de movimentos reais.
- Atualizar `docs/ESTADO_ATUAL.md`, `AGENTS.md`, `README.md` conforme os marcos avançarem; eles ainda falam da fotografia S0.

## 6. Matriz mínima de verificação

1. Sem sessão, rota privada redireciona; usuário B não acessa espaço nem lançamentos de A, inclusive por URL/RPC.
2. Usuário cria espaço e conta uma vez; abandono no onboarding e retomada não criam contas internas duplicadas.
3. Abertura de R$ 1.000 → R$ 1.000 em saldo real na data indicada e zero em receitas.
4. R$ 35 de despesa → R$ 965 e uma despesa; transferência de R$ 100 entre contas → R$ 965 consolidado.
5. Clique duplo e resposta HTTP perdida com retry → uma única operação.
6. Data de corte anterior exclui fato posterior; operação com data futura não contamina cartão “saldo hoje”.
7. Contas internas não aparecem como bancos/ativos; contas arquivadas preservam histórico.
8. Compensação corrige sem mutação do original; após aprovação da proposta D3.
9. Páginas/diálogos utilizáveis via teclado e leitor de tela; 360–1440 px, celular e desktop.
10. `npm run check` e testes SQL/RLS S0 continuam aprovados; CI inclui build web e E2E conforme fase.

## 7. Limitações, decisões e checkpoints

- Só ambiente local é autorizado. Qualquer Supabase hospedado, Google OAuth real, deploy Cloudflare e beta com terceiros requerem aprovação específica.
- Ainda abertos: nome/marca/paleta definitivos, categorias iniciais, contrato de compensação, mecanismo de onboarding, fornecedores de autenticação de produção.
- **Primeira entrega do Codex para S1:** auditar este plano e `S1_UX_E_DESIGN_SYSTEM.md`, apresentar propostas técnicas D1–D5, protótipo de fluxos e cronograma em PRs. Aguardar aprovação para implementar SQL de negócio ou avançar etapas.
- S1 concluída **não equivale** a beta seguro com amigos. Exportação, exclusão, privacidade, backup e restauração são requisitos obrigatórios de beta.
