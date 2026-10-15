# S1 — Primeira experiência funcional: plano de implementação v0.2

**Data:** 15/10/2026 · **Status vigente:** S0 e S1 até C2 incorporadas pelo proprietário (PR #8, `501d229`). O restante da S1 foi autorizado como uma entrega contínua em `feat/s1-conclusao`, com commits pequenos e revisão consolidada, sem merge automático ou S2. O [contrato detalhado S1-D](S1_D_CONTRATO_COMPENSACAO.md) foi aprovado explicitamente: inversão na data original, original imutável e substituto opcional atômico. Implementação e validação em [RELATORIO_S1.md](RELATORIO_S1.md). As restrições por fatia abaixo são o histórico das aprovações anteriores, superadas por esta autorização; regras financeiras e limites de infraestrutura permanecem.
**Dependência:** S0 aprovada, CI aprovado e incorporada à `main` pelo PR #1.
**Fontes canônicas:** `docs/specs/01_PRD_v1.0.md`, `02_ARQUITETURA_E_REGRAS_v1.0.md`, `03_ROADMAP_E_CRITERIOS_v1.0.md` e `docs/DECISOES_S0.md`.
**UX:** `docs/S1_UX_E_DESIGN_SYSTEM.md`. Em caso de divergência, prevalecem as especificações e uma decisão explícita documentada.

## 0. Aprovação, limites e ordem de trabalho

O proprietário aprovou React + TypeScript + Vite, Tailwind, componentes acessíveis,
direção visual neutra com azul-petróleo, temas claro/escuro e experiências próprias
para desktop e celular. A direção arquitetural da S1 foi aprovada; a autorização
de implementação abrange **exclusivamente S1-A**, respeitando o seguinte marco:

1. Atualizar somente documentação na branch `docs/s1-planejamento-ux`, no PR #2.
   Não alterar código, configuração executável, testes ou migrations da S0 nessa etapa.
2. Aguardar revisão e incorporação do PR #2 à `main`; não fazer merge automaticamente.
3. Confirmado o merge, criar branch própria da S1-A a partir da `main` atualizada.
   Não implementar a aplicação na branch documental nem na `main`.
4. Entregar S1-A em PR separado, com capturas desktop/mobile, decisões de design,
   testes efetivamente executados e pendências. Não avançar para S1-B automaticamente.

Autorização de direção não é aprovação de DDL ou de contratos financeiros futuros.
Onboarding transacional será revisto em S1-B; categorias pertencem à S1-C;
contrato detalhado e implementação de compensações exigem aprovação específica em
S1-D. Nenhuma dessas funcionalidades entra na S1-A.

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
- Onboarding transacional de espaço pessoal, conta(s) de ativo e contas técnicas ocultas da interface; direção aprovada, sujeita à revisão do contrato SQL em S1-B.
- Entrada de saldo inicial por lançamento `opening` (não receita), com data civil explícita; valores `bigint`/centavos em domínio, nunca `Number` em cálculo financeiro.
- Receitas, despesas à vista, transferências e histórico; agrupamento por data, filtros básicos, origem e tipos coerentes. `post_financial_event` mantém a assinatura e a postagem de eventos comuns; eventuais RPCs de orquestração e de compensação precisam de contratos aditivos revisados. Nunca escrever diretamente no diário pelo cliente.
- Categorias associadas às linhas contábeis de receita/despesa, planejadas para S1-C, sem saldos ou valores autoritativos próprios. Nenhuma categoria persistida ou filtro correspondente entra em S1-A.
- Consulta `account_balances_as_of` com data de corte (inclusive); total de caixa é soma de contas `asset`, excluindo `expense`, `income`, `equity`, `liability` do caixa.
- Tratamento de duplicação/idempotência no cliente e no banco; nenhuma duplicação por clique duplo/retry.
- Correção: proposta de compensação vinculada ao evento original, com trilha e autorização. **Antes de implementar, desenhar e testar um contrato SQL aditivo específico; não permitir update/delete direto no diário.**
- Base de layout responsivo, estados de vazio/carregamento/erro/offline e ocultação de valores; acessibilidade teclado/contraste.
- E2E no navegador com dados falsos, testes de banco/RLS novos para qualquer migração e regressão S0.

### Não entra na S1
Cartões/faturas/parcelas por competência, obrigações futuras, saldo livre projetado, assinaturas, orçamento, metas, gamificação/XP, importação OFX/CSV/XLS/PDF, OCR, Open Finance, espaços compartilhados, PWA offline completo e lançamento futuro. Esses itens continuam em S2–M5 conforme roadmap.

**Conceitos na tela:** `saldo atual` = saldo dos ativos realizado até **hoje na zona do espaço**. A view `account_balances` é acumulada integral, inclui eventos com data futura e **não** deve alimentar diretamente um cartão rotulado “hoje”. `account_balances_as_of(..., hoje)` deve ser preferida. Sem programação de obrigações, **não** inventar valor de “comprometido” nem “livre projetado”.

## 3. Decisões de modelagem que o Codex precisa apresentar antes de alterar SQL

**D1: onboarding e contas técnicas — contrato aprovado e implementado na S1-B.**
Contrato efetivo em [S1_B_CONTRATO_ONBOARDING.md](S1_B_CONTRATO_ONBOARDING.md);
o texto abaixo registra requisitos preservados. Conta adicional S1-C é proposta
separada, sem repetir o bootstrap.
`accounts.kind` representa ativos visíveis e contas contábeis internas. A confirmação
deve criar espaço, membership, contas técnicas `equity`/`income`/`expense`, primeira
conta de ativo e eventual abertura em uma transação. O formulário pode ser retomado
antes da confirmação, sem produzir bootstrap parcial no banco.

O contrato deverá prever chave estável, conflito de conteúdo, concorrência entre
dispositivos, identificação estável das contas técnicas e proteção contra sua
alteração/arquivamento indevido. A proposta de vínculo para um espaço pessoal não
deve impor unicidade global de proprietário em `financial_spaces`, que a S0 não
possui, nem escolher silenciosamente entre espaços legados ambíguos. Abertura zero
não cria linha de valor zero; a data de referência precisa ser preservada. O limite
S0 de abertura não negativa permanece até revisão específica. Nada disso autoriza
migration nesta etapa documental ou na S1-A.

**D2: categorias — direção aprovada para S1-C.** O banco S0 ainda não tem categorias.
Associar a classificação às linhas de receita/despesa, sem duplicar montantes ou
saldos do diário. Ausência de associação significa “Não classificado”; abertura e
transferência não exigem categoria. O desenho SQL deverá garantir o mesmo espaço,
histórico de reclassificação e preservação de referências ao arquivar uma categoria.
Catálogo inicial, schema e testes serão revistos na fase própria. Split e gráficos
por categoria não fazem parte da S1-A. Não mostrar categorias como recurso real
antes da respectiva persistência e validação.

**D3: correção/estorno — somente direção aprovada; contrato e implementação dependem
de aprovação específica em S1-D.** O diário é imutável, a RPC S0 aceita seis tipos
de evento e não gera partidas invertidas arbitrárias. A proposta detalhada deverá
cobrir compensação vinculada ao original e eventual substituto, motivo/autor/data,
atomicidade, idempotência, RLS, unicidade contra duplicação e testes de concorrência.

Continuam pendentes de aprovação: data efetiva da compensação e seu efeito sobre
relatórios históricos; representação do evento (tipo próprio ou natureza original
com vínculo separado); schema dos vínculos; correção de aberturas; classificações
da compensação; alcance de cancelamento/substituição e correções sucessivas. Usar
a data original foi uma recomendação, não uma regra financeira já incorporada.
Reembolso real posterior não deve ser confundido com correção de erro de registro.
Não alterar silenciosamente os seis tipos S0 ou sua semântica, nem oferecer “editar”,
“estornar” ou “corrigir” como ações financeiras na S1-A.

**D4: moeda e datas.** BRL inicialmente; valores inteiros como string no JSON e `bigint`/parse exato no domínio. `effective_on` é data civil; não inferir hoje via `new Date().toISOString().slice(0,10)` (UTC pode diferir da zona do espaço).

Precisão integral, inclusive para agregados, foi aprovada. Os futuros contratos de
leitura devem transportar dinheiro como texto antes do parsing JSON; um cast de
tipo TypeScript não recupera centavos já perdidos. Preservar a consulta numérica S0
e revisar contratos aditivos de apresentação na fase de integração. Separar o
limite por operação da formatação de saldos agregados, sem mudar o domínio S0 no
PR #2. A data civil atual será obtida no contexto de fuso validado do espaço;
na S1-A, usar referência explicitamente fictícia, sem simular contexto autenticado.

**D5: login local vs OAuth.** Usuários falsos via Supabase Auth local são suficientes para S1 pré-deploy. Para Google OAuth hospedado, solicitar aprovação/ambiente separado; nunca expor segredos OAuth. Não enviar emails reais nem ativar cadastro público em ambiente hospedado sem autorização.

O proprietário aprovou senha local para S1-B como ajuste explícito da sequência
de implementação prevista no roadmap. Google OAuth permanece requisito futuro;
não foi removido do produto. S1-A não instala integração Auth/API, não precisa de
credenciais Supabase e não implementa proteção de rotas ou login fictício.

## 4. Fases e critérios de aceite (execução final consolidada)

| Fase | Entrega | Critério objetivo |
|---|---|---|
| S1-A — Fundação Visual e Navegação | Vite/React; tokens; temas; Panorama, Movimentações, Contas e Ajustes; novo lançamento demonstrativo; estados; testes e build no CI | App abre sem banco/credenciais; demonstração identificada e sem persistência financeira; desktop/mobile 360 px sem overflow; a11y, lint, tipos, build e regressão S0 verdes; capturas entregues |
| S1-B — autenticação e primeiro uso | Supabase Auth local; fluxo entrar/sair/retomar; criar espaço, contas internas, conta real e saldo inicial | RLS A/B/anon aprovado; conta com R$ 1.000 aparece como R$ 1.000, receita do período R$ 0; reentrada não duplica abertura |
| S1-C — movimentações e categorias | Formulário de receita/despesa/transferência, histórico e filtros; RPC existente com chave estável; classificação após revisão do contrato | R$ 35 reduz caixa; 100 transferidos conservam consolidado; retry não duplica; categoria não altera saldo; erros acessíveis |
| S1-D — correções auditáveis | Contrato aditivo de compensação autorizado previamente, SQL + UI de correção e histórico | Original preservado; compensação rastreável, atômica, idempotente; RLS e concorrência verdes |
| S1-E — panorama e endurecimento UX | Dashboard por data de corte, cartões, testes E2E desktop/mobile, estados de rede, revisão de a11y | Nenhuma projeção falsa; valores exatos; S0 + S1 passam no CI; guia de uso e decisão sobre próximo marco |

**Sequência preferida:** revisar/assinar brief UX → S1-A → S1-B → S1-C → S1-D → S1-E. Reavaliar tamanho dos PRs se alguma fatia crescer demais. Não atualizar `main` diretamente; um PR por entrega. Não iniciar a fase seguinte sem os critérios da anterior.

### Execução autorizada da S1-A, somente após merge do PR #2

1. Criar branch própria a partir da `main` atualizada; manter os testes, contratos
   e decisões financeiras S0 integralmente preservados.
2. Configurar o workspace web e ferramentas com versões fixadas; começar por
   layout, tokens e componentes reutilizáveis, sem dependência de Supabase.
3. Construir as quatro telas, navegação e fluxo de revisão/confirmação demonstrativo,
   com fixtures estáticas e interações financeiras somente em memória. Não salvar
   lançamentos, valores ou rascunhos em banco, API, localStorage, sessionStorage,
   IndexedDB, cookies ou arquivos. Preferências exclusivamente visuais não são dados
   financeiros e não podem armazenar payloads de movimentos.
4. Cobrir carregamento, vazio, erro, confirmação e privacidade. Estados de rede,
   envio e sucesso são demonstrações explícitas, não chamadas reais nem promessa
   de sincronização. Ao confirmar: “Simulação concluída. Nenhum dado foi gravado.”
5. Testar componentes, teclado, navegação, temas e responsividade em 360/390/768/
   1280/1440 px e zoom de 200%; adicionar testes/build web ao CI sem retirar a suíte S0.
   A regressão SQL S0 existente continua usando apenas seu banco descartável de teste;
   a aplicação S1-A e seus testes visuais não dependem de banco.
6. Entregar capturas das telas principais em desktop/celular, resultados reais dos
   testes, decisões de design e pendências. Não fazer merge nem avançar para S1-B.

Dependências de Auth/estado de servidor entram apenas nas fases que delas precisam.
Onboarding, APIs, categorias persistidas, compensações, novas migrations, serviços
pagos, projetos hospedados e deploy ficam expressamente fora desta fatia.

## 5. Contratos técnicos e orientações de implementação

- Preservar `supabase/migrations/20261014190000_s0_foundation.sql` e `20261014200000_s0_integrity.sql`; qualquer DDL novo entra em migrations incrementais e testes.
- Invocar `post_financial_event` com assinatura atual; não conceder INSERT/UPDATE/DELETE direto em diário. Separar RPCs de negócio da camada React.
- `@supabase/supabase-js` com URL/chave publicável **local** somente a partir de S1-B; S1-A abre sem `.env` ou acesso à API. Admin/service role e senha Postgres jamais entram no bundle. Variáveis `VITE_*` são públicas, inclusive em builds.
- Não transformar `bigint` ou `numeric` monetário em float; inserir limites seguros na camada de apresentação, usar formatação pt-BR que preserve precisão e strings monetárias de API.
- Estado de servidor e invalidação pontual via TanStack Query; formulário com React Hook Form + Zod se adotados no lockfile. Bibliotecas sugeridas, não introduzir sem avaliação de versão/tamanho.
- Testar `accounts` pertencentes a espaços diferentes, conta arquivada, sessão expirada, conexão interrompida, reenvio de operação e múltiplas submissões.
- Qualquer teste automatizado de browser usa dados sintéticos e ambiente Supabase local isolado; nunca apontar E2E ou `db:reset` para infraestrutura externa.
- Proibir logs que contenham valores privados, senha, tokens e nomes de movimentos reais.
- Atualizar `docs/ESTADO_ATUAL.md`, `AGENTS.md` e `README.md` conforme os marcos avançarem, distinguindo aprovação de planejamento e implementação efetiva. O PR #2 registra S0 encerrada; não declara telas S1 prontas.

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
- Aprovados: stack web; direção neutra com azul-petróleo e temas claro/escuro;
  responsividade; onboarding transacional como direção para S1-B; categorias sem
  duplicar contabilidade em S1-C; compensação auditável como direção para S1-D;
  senha local em S1-B com Google no roadmap; precisão monetária inclusive agregados.
- Ainda abertos: identidade final, UI/leituras de histórico C3–C5 e contrato
  detalhado de compensação S1-D. Esquema/orquestrações C1 aprovados; onboarding
  e snapshot textual S1-B já possuem contratos implementados. Aprovar direção
  não autoriza executar novas estruturas sem revisão específica.
- **Checkpoint atual:** PRs #4/#5/#6/#7 incorporados; revisar C2 — conta adicional
  em branch própria da main. C3–C5 e S1-D/E permanecem fora da autorização.
- S1 concluída **não equivale** a beta seguro com amigos. Exportação, exclusão, privacidade, backup e restauração são requisitos obrigatórios de beta.
