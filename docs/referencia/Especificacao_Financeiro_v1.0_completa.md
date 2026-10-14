# PRD v1.0 — Plataforma de Finanças Pessoais

**Status:** especificação inicial para implementação  
**Data:** 14 de outubro de 2026  
**Codinome:** Financeiro (nome comercial a definir)  
**Público inicial:** uso pessoal e beta fechado com amigos, Brasil  
**Moeda/idioma inicial:** BRL e português do Brasil  
**Premissa de custo:** sem despesa fixa contratada na fase inicial, respeitados os limites e riscos de serviços gratuitos

> **Missão:** dar clareza sobre o dinheiro presente e futuro, reduzir o trabalho de controle financeiro e motivar hábitos definidos pelo próprio usuário, sem julgamento ou competição financeira.

## 1. Estado das decisões

**Acordado na conversa:** solução para computador e celular; experiência agradável e simples; controle de gastos, receitas, assinaturas, pagamentos, recorrências e planejamento; exatidão; início gratuito para um grupo pequeno; crescimento futuro; gamificação opcional alinhada a compromissos pessoais; importação de extratos; classificação rápida de movimentos ambíguos.

**Decisões técnicas recomendadas para validação na primeira implementação:** aplicação web React/TypeScript/Vite como PWA; Supabase/PostgreSQL/Auth/RLS; Cloudflare Pages; ambiente brasileiro/BRL; espaço financeiro pessoal por padrão; Google OAuth na fase inicial; OFX/CSV antes de XLS/XLSX e PDF; motor financeiro de partidas balanceadas. Essas são propostas consolidadas neste documento, não promessas de que já foram implantadas.

**Deliberadamente em aberto:** nome comercial e identidade visual final; bancos/PDFs homologados; provedor de domínio e e-mail; acesso colaborativo na primeira versão; modelo de receita; ligação Open Finance; data pública de lançamento e SLA.

## 2. Problema e proposta de valor

Pessoas registram dados financeiros em múltiplos lugares, esquecem lançamentos, confundem saldo bancário com dinheiro livre e abandonam ferramentas que exigem manutenção excessiva. O produto deve transformar registros em decisões claras: quanto tenho; quanto está comprometido; quanto ainda posso gastar; o que vence; quanto posso poupar; o que ocorrerá se eu assumir uma obrigação.

**Princípios de produto**

1. **Precisão acima de estética:** nunca apresentar saldo ou total sem definição clara e consistente.
2. **Pouco esforço:** lançar em poucos passos; importar e revisar em lote; lembrar decisões de classificação.
3. **Progressão sem punição:** evolução segundo compromissos escolhidos; metas renegociáveis; sem penalizar pobreza ou emergências.
4. **Transparência:** diferenciar confirmado, pendente, programado e projetado; exibir confiança das classificações.
5. **Privacidade por padrão:** dados separados, mínimo necessário e controle de exportação/exclusão.
6. **Modularidade:** avançar por entregas verticais, sem reconstruir a base ao crescer.

## 3. Usuários e necessidades

| Perfil ilustrativo | Necessidade predominante | Experiência esperada |
|---|---|---|
| Controle rápido | Registrar Pix, despesas e entradas com mínimo esforço | Ação rápida, sugestões e visão do saldo |
| Usuário de cartão | Entender parcelas, fechamento e pagamento de faturas | Calendário de faturas e previsão correta |
| Planejador | Projetar meses e compras futuras | Metas, orçamento, compromissos e simulações |
| Usuário de importação | Evitar redigitar extratos | Importação com revisão rápida e sem duplicatas |
| Usuário com rotina flexível | Melhorar hábitos sem usar o app todos os dias | Compromissos personalizados, progresso sem castigo |

O produto não assume renda fixa, renda estável ou conta em banco específica. Não fornece aconselhamento financeiro individualizado, promessa de rentabilidade ou execução de pagamentos.

## 4. Jornada do usuário

**Onboarding:** login → aceitar/consultar termos e privacidade → criar o espaço pessoal → registrar conta com saldo inicial e data de referência → escolher começar do zero, lançar manualmente ou importar arquivo → selecionar, opcionalmente, até dois compromissos → ver primeiro panorama.

**Rotina curta:** abrir o panorama → identificar saldo e próximos vencimentos → registrar uma movimentação ou revisar importações pendentes → consultar livre projetado.

**Importação:** escolher conta/cartão → carregar arquivo → identificar formato e período → pré-visualizar valores e datas → reconciliar com lançamentos anteriores → confirmar sugestões ou classificar dúvidas → confirmar lote → receber resumo e opção de desfazer.

**Planejamento:** definir limite ou objetivo → atribuir prazo/frequência → acompanhar projeção → revisar metas quando houver mudanças inesperadas.

**Gamificação:** escolher compromisso e frequência → realizar ação comprovável ou autodeclarada → receber feedback de progresso → manter histórico, inclusive quando ajustar a meta.

## 5. Módulos e requisitos funcionais

### RF-01. Acesso, perfil e espaço financeiro
- Uma identidade autenticada pode ter um espaço pessoal criado automaticamente; propriedade explícita no banco para preparar compartilhamento futuro.
- Definir moeda BRL, fuso de referência `America/Sao_Paulo` por padrão **configurável** e preferências de primeiro dia do período; data civil sempre na zona do usuário.
- Incluir tela de privacidade, exportação e solicitação de exclusão; opção de ocultar valores na interface.
- Beta por convite/lista autorizada, sem cadastro público irrestrito.

### RF-02. Contas e saldos
- Cadastrar conta corrente, poupança, dinheiro e carteira manual; saldo inicial com data e rastreabilidade.
- Visualizar saldo real por conta e consolidado, distinguindo ativos de obrigações.
- Transferências internas atômicas; não contam como receita ou despesa.
- Permitir arquivamento de contas sem apagar histórico.

### RF-03. Lançamentos
- Receita, despesa, transferência, ajuste, estorno e lançamento futuro; valor, descrição, categoria, conta, datas e status.
- Datas distintas quando aplicável: ocorrência, vencimento, liquidação; criação/atualização em UTC; datas civis sem coerção de fuso.
- Categorias padrão e personalizadas; categoria obrigatória apenas quando fizer sentido; classificação provisória `não classificado` permitida.
- Edição auditável; correções de lançamentos liquidados devem deixar trilha e preservar consistência de saldos.
- Suporte planejado a divisões por categoria (split), sem quebrar o valor total.

### RF-04. Cartões e faturas
- Cartão com dia de fechamento e vencimento, limite opcional e conta preferida de pagamento.
- Compra à vista e parcelada; valores exatos em centavos, arredondamento distribuído sem criar/sumir dinheiro.
- Parcelas relacionadas à compra original, competência e fatura associada; cálculo de fatura quando fecha/vira ciclo.
- Pagamento total/parcial e estorno sem dupla contagem de despesa; nunca tratar pagamento de fatura como novo consumo.
- Ajuste de dia de fechamento/vencimento exige regra explícita de vigência, sem alterar silenciosamente faturas passadas.

### RF-05. Recorrências e assinaturas
- Modelos mensais/semanais/anuais de contas e assinaturas: nome, valor estimado, frequência, próxima data, início/fim e situação.
- Instâncias futuras como previsões, nunca dinheiro já pago; instâncias confirmadas viram registros efetivos.
- Alterar ou cancelar recorrência sem modificar pagamentos históricos; preservar histórico de reajustes.
- Alertas no próprio app de próximas cobranças e vencimentos; notificações externas são opcionais/futuras.

### RF-06. Orçamentos, metas e projetos futuros
- Tetos por categoria e por período, acompanhando valores realizados e compromissos previstos separadamente.
- Objetivos com alvo, prazo e evolução; não presumir que alocação virtual equivale a movimentação bancária.
- Projetos futuros como compras, viagens ou compromissos com simulação de impacto sobre meses seguintes.
- Projeção explícita: saldo confirmado + entradas futuras estimadas − saídas futuras estimadas; indicar premissas e incertezas.

### RF-07. Dashboard e relatórios
- Exibir: saldo real hoje, compromissos ainda a liquidar, saldo livre projetado, despesas por categoria, resumo do período, próximos vencimentos.
- Distinguir visão de consumo (compra/competência) da visão de caixa (pagamentos/recebimentos).
- Gráficos jamais ocultam status de previsão ou estimativa; selecionar período e contas.
- Exportação CSV de movimentações e dados pessoais; sem relatórios pagos obrigatórios para validar números básicos.

### RF-08. Importação e reconciliação
- Suportar inicialmente OFX e CSV; XLS/XLSX em seguida; PDF textual por modelos homologados. OCR local é etapa futura.
- Nunca contabilizar apenas ao selecionar arquivo; exige revisão/confirmar; identificar formatos inválidos e linhas não importadas.
- Sugestões de categoria pessoais e transparentes; regras de correspondência aprendidas de correções explícitas.
- Deduplicar pelo ID da instituição quando disponível; caso contrário detectar candidatos por conta, valor, data, descrição e período, com revisão humana em ambiguidades.
- Associar movimentação importada a lançamento prévio, parcelamento, fatura ou recorrência sem gerar duplicatas; preservar vínculo de origem.
- Reimportar o mesmo extrato não altera saldos nem XP. Possibilitar desfazer lote de modo seguro, preservando lançamentos alterados posteriormente com confirmação diferenciada.

### RF-09. Compromissos e gamificação
- Compromissos de hábito, limite ou meta; usuário escolhe frequência, prazo, prioridade, métrica e tolerância.
- Progresso rastreável por período; XP, níveis e conquistas somente na beta, como camada opcional.
- XP por ação útil concluída, com limite por período e idempotência; nenhuma recompensa por fazer gastos ou criar lançamentos fictícios.
- Nenhuma perda de XP/nível por inadimplência, gastos fora do teto ou pausa; ajuste da meta com histórico; opção de ocultar/desligar.
- Nunca compartilhar valores financeiros em desafios sociais. Ranking patrimonial ou de economia fica fora do escopo.

## 6. Escopo por entrega

| Entrega | Inclui | Explicitamente não inclui |
|---|---|---|
| Alpha pessoal | Acesso, espaço individual, contas, saldos, receitas/despesas/transferências, categorias, cartão/parcelas fundamentais, visão resumida, OFX/CSV com revisão, compromissos básicos | Compartilhamento, Open Finance, OCR, IA paga, integração com pagamentos |
| Beta fechado | XLS/XLSX, PDFs textuais homologados, recorrências, assinaturas, orçamento, metas/projetos, XP/conquistas opcionais, PWA, exportação/exclusão, backup/restore verificado | Acesso bancário automático universal, app nativo de loja, pagamentos pelo app |
| Expansão | Refinamento de PDF, simulações complexas, espaços compartilhados sob controle, conectores autorizados, possíveis notificações | Recursos decididos por uso real e viabilidade financeira |

O detalhamento da Alpha poderá ser quebrado em entregas menores, mas **nenhum beta com dados reais** será aberto sem testes de isolamento, backup/restauração e correção dos fluxos financeiros fundamentais.

## 7. Regras de experiência

- Registrar despesa manual frequente com poucos campos; acesso às opções avançadas sem poluição.
- No celular, navegação inferior e ação principal à mão; no desktop, informação mais densa sem tornar a navegação complexa.
- Indicadores sempre com legenda compreensível, por exemplo: “Saldo em contas”, “A pagar até dia X”, “Livre após compromissos conhecidos”.
- Mostrar confirmação das ações, erros recuperáveis, estados vazios claros, tela de revisão antes de exclusões e importações.
- Design acessível: contraste, foco visível, teclado, leitores de tela e alternativas a cores; preferir `prefers-reduced-motion` para efeitos.
- Privacidade na tela: ocultar valores sem afetar os dados e sem expor quantias por push notification.

## 8. Métricas e critérios de sucesso — metas de hipótese

Métricas são instrumentos de aprendizado, não promessa de resultado; metas precisam ser calibradas na Alpha.

- **Confiabilidade:** 100% dos casos críticos da suíte financeira passando; nenhuma falha conhecida de isolamento entre usuários na beta.
- **Importação:** taxa de lançamentos reconciliados corretamente e taxa de correções posteriores; medir falsos positivos separadamente.
- **Esforço:** tempo mediano do lançamento rápido e da revisão de extratos; procurar redução entre iterações.
- **Utilidade:** percentual dos participantes que conseguem responder quanto têm e o que vence até o fim do mês sem sair do app.
- **Retenção saudável:** usuários que mantêm a frequência que escolheram (não logins diários forçados).
- **Custo:** acompanhar banco, egress, armazenamento e builds, com limites e alertas operacionais.

## 9. Riscos e exclusões

- PDFs arbitrários podem falhar; nunca prometer compatibilidade universal.
- Saldo divergente sem reconciliação e suporte ao usuário ameaça a confiança; testar antes de crescer.
- Serviços gratuitos podem limitar disponibilidade e backup; beta inclui comunicação transparente dessas limitações.
- Regras de saúde financeira são escolhidas pelo usuário; gamificação não faz juízo moral nem orientação de investimento.
- Integração Open Finance é futura e requer parceiro autorizado, consentimento e análise de custo e conformidade.

## 10. Critérios de pronto do produto

A primeira versão considerável como beta estará pronta quando: (a) um usuário conseguir iniciar e manter controle por um ciclo mensal, com cartão, contas e assinatura; (b) puder importar sem duplicar e corrigir categorias em lote; (c) souber distinguir saldo real, a pagar e previsão; (d) puder exportar/excluir seus dados; (e) RLS, testes críticos e restauração forem aprovados; (f) a gamificação incentivar compromissos sem alterar a matemática financeira.

## 11. Referências oficiais verificadas

- Supabase, planos e limites: https://supabase.com/pricing
- Supabase, segurança de linhas: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase, backups: https://supabase.com/docs/guides/platform/backups
- Cloudflare Pages, limites: https://developers.cloudflare.com/pages/platform/limits/
- ANPD, guia de segurança para pequenos agentes: https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-sobre-seguranca-da-informacao-para-agentes-de-tratamento-de-pequeno-porte
- Banco Central, participantes Open Finance: https://www.bcb.gov.br/meubc/faqs/p/os-bancos-e-instituicoes-que-participam-do-open-finance

**Controle de versão:** v1.0 fixa a direção inicial; alterações em semântica de saldos, contabilidade ou permissão exigirão decisão registrada antes da implementação.


\newpage


# Arquitetura técnica e regras de domínio — v1.0

**Data:** 14/10/2026  
**Objetivo:** servir de contrato técnico para um app de finanças pessoais correto, testável e operável em infraestrutura gratuita no começo.

## 1. Decisões de arquitetura (ADRs iniciais)

| ID | Escolha | Razão | Situação |
|---|---|---|---|
| ADR-001 | React + TypeScript + Vite + PWA, hospedagem estática Cloudflare Pages | Frontend responsivo, baixo custo e sem processo Node permanente | Proposta adotada para projeto inicial |
| ADR-002 | Supabase Auth + PostgreSQL, autorização via RLS | Identidade gerenciada, banco relacional e isolamento | Proposta adotada |
| ADR-003 | Lógica financeira crítica em transações SQL/funções de backend protegidas | Evita operação parcial e manipulação por cliente | Mandatório |
| ADR-004 | Valores em centavos inteiros (`bigint` SQL) | Evita erro de ponto flutuante | Mandatório |
| ADR-005 | Diário contábil interno de partidas balanceadas | Saldos verificáveis e suporte a transferências/cartões | Mandatório após prova de conceito |
| ADR-006 | Importação local primeiro, confirmação em lote | Privacidade, custo e reversibilidade | Mandatório |
| ADR-007 | Motor determinístico de classificação; sem LLM para regra financeira | Explicabilidade e custo zero | Mandatório no MVP |
| ADR-008 | Espaço financeiro com proprietário único inicialmente | Deixa caminho aberto para colaboração sem expor dados | Mandatório |

**Arquitetura lógica:** `PWA React` → `SDK Supabase com sessão autenticada` → `RLS para CRUD autorizado` → `RPCs transacionais para registrar, liquidar, estornar, transferir, importar e premiar`. Arquivos são interpretados localmente no navegador quando viável; apenas linhas aprovadas e metadados mínimos seguem ao banco. Componentes reutilizam contratos de domínio tipados (Zod/TypeScript); funções críticas possuem testes de banco independentes do frontend.

## 2. Componentes de software

```text
apps/web
  src/app             rotas, layouts, autenticação e estado de navegação
  src/features        accounts / transactions / cards / planning / imports / habits
  src/components      biblioteca acessível de interface
  src/lib             cliente de API, validações, dinheiro, datas, formatos
  src/workers         parsing local de arquivos pesados (quando oportuno)
packages/domain       tipos, invariantes, validações puras, modelos de apresentação
supabase/migrations   esquema, funções RPC, índices, RLS e grants versionados
supabase/tests        segurança por usuário, integridade de saldos e concorrência
scripts              backup/restauração, ambiente e dados de teste sintéticos
```

Não armazenar `service_role` no frontend; chave pública do Supabase **não** substitui políticas RLS. RPCs `SECURITY DEFINER` apenas quando estritamente necessário, com `search_path` fixo, verificação explícita do sujeito e revisão de privilégios. Prefira `SECURITY INVOKER` sempre que possível. Proteger extensões, visões e tabelas expostas; testar papéis anon/authenticated.

## 3. Modelo conceitual

```text
Auth User 1 ── N Membership N ── 1 FinancialSpace
FinancialSpace 1 ── N Account (ativos, passivos e categorias internas)
FinancialSpace 1 ── N JournalEntry 1 ── N JournalLine ── 1 Account
FinancialSpace 1 ── N TransactionDetail / Category / Budget / Goal
FinancialSpace 1 ── N CreditCard 1 ── N CardInvoice
CreditCard 1 ── N CardPurchase 1 ── N Installment
FinancialSpace 1 ── N RecurrenceRule 1 ── N ScheduledOccurrence
FinancialSpace 1 ── N Commitment 1 ── N CommitmentOccurrence
FinancialSpace 1 ── N ImportBatch 1 ── N ImportRow
ImportRow N ── 0..1 ReconciliationDecision ── 0..1 JournalEntry
FinancialSpace 1 ── N ClassificationRule / XpAward / Achievement / AuditEvent
```

**Entidades principais (esboço, não DDL final):**

| Entidade | Campos conceituais importantes |
|---|---|
| `financial_spaces` | `id`, `owner_user_id`, `name`, `currency`, `timezone`, `created_at` |
| `memberships` | `space_id`, `user_id`, `role`; só `owner` habilitado na v1 |
| `accounts` | `id`, `space_id`, `type`, `currency`, `name`, `archived_at` |
| `journal_entries` | `id`, `space_id`, `kind`, `effective_date`, `posted_at`, `status`, `origin`, `idempotency_key`, `reversed_entry_id` |
| `journal_lines` | `entry_id`, `account_id`, `amount_minor` assinado, `space_id` validado, código de natureza contábil |
| `transaction_details` | `entry_id`, `category_id`, `description`, `occurred_on`, `due_on`, `settled_on`, `source_record_id` |
| `credit_cards`, `card_invoices` | `space_id`, limite, ciclo, datas, status e total calculado a partir de itens |
| `card_purchases`, `installments` | total da compra, índice/total de parcelas, valor por parcela, vínculo de fatura |
| `recurrence_rules`, `scheduled_occurrences` | frequência, fuso/data local, alterações, cancelamento, status e evento confirmado vinculado |
| `goals`, `budgets` | valor-alvo/teto, período e critérios de mensuração |
| `commitments`, `commitment_occurrences` | tipo, regras, frequência, tolerância, evidência e resultado |
| `xp_awards`, `gamification_events` | `space_id`, `user_id`, `event_key` único, pontos, motivo, referência |
| `import_batches`, `import_rows` | origem, versão de parser, hash normalizado, status e correções |
| `reconciliation_decisions`, `classification_rules` | vínculo proposto/confirmado, regras pessoais, confiança e explicação |
| `audit_events` | ator, ação, entidade, metadados não sensíveis, data |

**Importante:** o desenho final deve decidir se gastos por categoria serão projeção do `journal_entries` ou tabela associada a linhas de despesa. Não duplicar a autoridade de saldos em agregações editáveis; views/sumários são derivados.

## 4. Invariantes financeiras — a fonte da verdade

1. **Toda operação postada tem soma zero:** `SUM(journal_lines.amount_minor) = 0` por lançamento; aplicabilidade e sinais dos tipos contábeis especificados na migração. Recusar lotes incompletos.
2. **Dinheiro exato:** armazenar inteiros, validar sinal, limites e soma; arredondar centavos de parcelas de forma determinística (por exemplo, R$ 100 em 3 parcelas = R$ 33,34 + R$ 33,33 + R$ 33,33).
3. **Saldo real:** deriva dos lançamentos postados da conta até a data de corte; não depende de soma de registros de interface. Saldo inicial é lançamento de abertura, não salário.
4. **Previsto não é realizado:** agenda, metas e parcelas futuras não alteram o saldo bancário até seu fato econômico/financeiro pertinente.
5. **Transferência:** desloca patrimônio entre duas contas próprias; não soma receitas/despesas.
6. **Compra no crédito:** reconhece despesa de consumo na data definida para relatório e aumento do passivo do cartão, sem reduzir banco; parcelas estabelecem quando a dívida vence.
7. **Pagamento de fatura:** reduz dinheiro e passivo; jamais reconhece a despesa de consumo novamente.
8. **Reembolso e estorno:** têm referência ao original; distinguem estorno de compra, recebimento de terceiros e devolução parcial.
9. **Operação cancelada/estornada:** gera compensação rastreável, preferencialmente sem apagar o fato originalmente postado.
10. **Mesma entrada repetida:** idempotência por operação, importação e evento de XP. Importar duas vezes não duplica saldo.
11. **Integridade por espaço:** todas as linhas e referências devem pertencer ao mesmo `space_id`, imposto por constraints/validação transacional.
12. **Datas:** `date` para competência/vencimento; `timestamptz` para ações; intervalos sem ambiguidades no fuso configurado.

### 4.1. Exemplos contábeis conceituais

| Evento | Visão do dinheiro | Visão do gasto/obrigação |
|---|---|---|
| Pix de R$ 35 para almoço | conta diminui R$ 35 | despesa de alimentação +R$ 35 |
| Salário recebido R$ 2.000 | conta aumenta R$ 2.000 | receita +R$ 2.000 |
| Transferência R$ 100 entre contas | uma conta −R$ 100; outra +R$ 100 | nenhuma receita/despesa |
| Compra R$ 600 em 3x no cartão | dinheiro bancário inalterado | consumo +R$ 600; passivo +R$ 600 distribuído em vencimentos |
| Pagamento parcial da fatura R$ 150 | conta −R$ 150 | passivo do cartão −R$ 150; despesa do período não se repete |
| Assinatura futura estimada R$ 40 | inalterado até registro/baixa correspondente | aparece somente em compromissos/projeção |

As equações de sinal/debito/crédito exatas serão descritas no DDL com testes de reconciliação. Não misturar indevidamente relatório de fluxo de caixa e de despesas por compra.

### 4.2. Projeção de caixa e compromisso

`caixa_projetado(data) = caixa_confirmado_hoje + receitas_previstas_ate(data) − saídas_previstas_ate(data)`; incluir vencimentos de cartões, recorrências e lançamentos futuros, deduplicando obrigações vinculadas. **Saldo livre** deve apresentar data-horizonte selecionada e premissas, com opção de cenário conservador sem receitas ainda não recebidas. Dinheiro de metas virtuais não sai da conta até transferência efetiva. Não chamar promessa de renda de saldo disponível.

### 4.3. Competência, fechamento e parcelamentos

Separar `occurred_on` (compra), `due_on` (parcela), `statement_cycle_id` (fatura) e `settled_on` (baixa). Ciclo de cartão definido por janelas `[fechamento_anterior, fechamento_atual)`, documentando regra para dias que não existem em meses curtos e possíveis fusos. Edição de parâmetros afeta ciclos futuros segundo data de vigência, nunca reprocessa histórico sem aprovação. Limite disponível do cartão é cálculo à parte de saldo bancário.

## 5. Importação de extratos

```text
Arquivo local
  -> detecção (formato, encoding, delimitador, conta, período)
  -> parser versionado (OFX / CSV / XLS[X] / PDF textual homologado)
  -> normalização segura (data, valor, sinal, descrição, ID)
  -> validação e pré-visualização
  -> classificação com regras pessoais + confiança
  -> possíveis correspondências e duplicatas
  -> revisão humana das ambiguidades
  -> confirmação transacional do lote
  -> trilha de origem, possibilidade de desfazer e recálculo de totais
```

**Prioridades:** OFX/CSV (Alpha), XLS/XLSX (Beta inicial), PDF textual por emissor e layout testado (Beta), OCR/offline avançado (futuro). Permitir mapping manual das colunas de CSV/XLS quando banco não for conhecido. Parse brasileiro: números com vírgula/ponto, sinal invertido, datas `dd/mm/aaaa`, linhas de saldo e cabeçalhos, lançamento pendente, estornos e transações com mesmo valor.

**Deduplicação:** chaves externas estáveis quando houver; valores + data + conta + descrição não são prova de igualdade, apenas sugestão. Múltiplos Pix iguais no mesmo dia podem ser legítimos. Recomendações devem mostrar justificativa e permitir “lançamento distinto”. Impedir `idempotency_key` repetida por espaço; deduplicação também na reimportação de lotes iguais.

**Privacidade:** ler arquivos no navegador sempre que tecnicamente apropriado; não enviar PDF/planilha original automaticamente; descartar buffers depois de importar; nunca registrar extrato em console/telemetria; armazenar apenas metadados necessários e registros aprovados. Rejeitar fórmulas/links externos na importação de planilhas; importar somente valores; sanitizar exportação CSV contra formula injection.

**Performance:** arquivos pesados em Web Worker, limite de tamanho configurável e processamento paginado. Importação é prévia sem mutação e a confirmação é atômica/por chunks idempotentes com relatório de falhas; não haver meia importação apresentada como sucesso.

**Open Finance:** expor no domínio um `BankDataSourceAdapter` independente. Implementar conexão de terceiros apenas depois de avaliar parceiro autorizado, consentimentos, revogação, custos e riscos. Não coletar senhas bancárias nem automatizar login bancário.

## 6. Motor de gamificação e compromissos

- Três tipos: `habit` (ação em período), `budget` (limite decidido pelo usuário), `goal` (objetivo com prazo e valor) — regras versionadas para não reescrever passado.
- `commitment_occurrence` representa uma ocorrência verificável por janela temporal, com estado `planned | completed | skipped | adjusted`; ajustes não são fracasso.
- Fontes de prova: ação realizada dentro do app (revisão, categorização); automação a partir de valores reais; autodeclaração consciente para hábitos externos. Evitar falsos positivos automáticos.
- Event key como `(space, commitment_occurrence, reward_kind)` com constraint única. XP limitado por período e sujeito a antiabuso; edições/reimportações não rendem pontos novamente.
- Desabilitar gamificação não desabilita controle financeiro; nenhum dado de conquista participa do cálculo de dinheiro.
- XP já conquistado não desaparece por dívida, despesa maior que esperado ou mudança de objetivos; ajustes podem gerar novo marco sem falsificar histórico.
- Notificações de hábito dependem de opt-in e cadência escolhida; não criar mecanismos de culpa ou pressão cotidiana.

## 7. Segurança, privacidade e operação

**RLS:** todas as tabelas expostas com grants mínimos; políticas por `space_id` e membership ativo, verificadas contra usuário autenticado; visões com `security_invoker`; funções transacionais autenticam proprietário. Testar leitura/escrita cruzada, criação falsificada de `space_id`, anexos privados e consultas filtradas.

**Privacidade:** consentimentos e avisos claros, direito de acesso/correção/exportação/exclusão; inventário de dados, base legal adequada definida antes da beta, retenção de logs limitada, somente telemetria agregada opt-in quando pertinente. Dados financeiros nunca aparecem em logs de erro nem analytics sem consentimento/base legal pertinente. Sem venda de dados pessoais.

**Criptografia e credenciais:** HTTPS, segredos somente em servidor/ambiente protegido, configurações revisadas de sessão/OAuth, validação no servidor, rate limiting e autenticação reforçada de ações sensíveis quando necessário.

**Backups:** Supabase Free não inclui cópia automática restaurável como no plano pago. Usar exportação segura periódica (`pg_dump`/CLI), armazenamento offsite criptografado com acesso restrito e teste real de restauração em ambiente isolado. O local e a periodicidade exatos são parte da checklist de produção; não publicar beta até executar o primeiro ensaio de restauração. A suspensão por inatividade do plano Free é risco de disponibilidade aceito apenas no piloto.

**Observabilidade:** logs estruturados sem dados bancários, contagem de erros por fluxo, falhas de parser, operações idempotentes recusadas, métricas de banco e custo. Não centralizar dados em serviços caros antes de precisar.

**Escalabilidade:** índices em `(space_id, date)` e FKs; paginação/cursor nas listas; views/sumários derivados medidos por carga. Escalabilidade não é argumento para introduzir microsserviços no MVP.

## 8. Suíte mínima de testes

| ID | Caso | Resultado obrigatório |
|---|---|---|
| T01 | Conta A transfere R$ 100 para conta B | Total consolidado inalterado |
| T02 | Compra R$ 100 em 3x | Parcelas R$ 33,34 + 33,33 + 33,33; soma exata |
| T03 | Compra no cartão + pagamento | Consumo computado uma vez; caixa apenas no pagamento |
| T04 | Pago R$ 150 de fatura R$ 300 | Restam R$ 150 em obrigação; sem nova despesa de consumo |
| T05 | Importar mesmo OFX duas vezes | Nenhuma movimentação duplicada |
| T06 | Dois Pix iguais no mesmo dia | Não deduplicar automaticamente sem chave externa |
| T07 | Importado corresponde a lançamento manual | Vincular, não duplicar |
| T08 | Recorrência futura adiada/cancelada | Passado mantido; projeção atualizada |
| T09 | Estorno parcial | Correção de consumo/passivo/caixa conforme estado |
| T10 | Usuário A tenta ler/editar dados de B | Negado por RLS/RPC |
| T11 | Tentar confirmar lote duas vezes | Operação idempotente |
| T12 | Alterar compromisso e relançar ação | Sem XP duplicado nem perda de histórico |
| T13 | Alteração de vencimento de cartão | Histórico fechado inalterado |
| T14 | Data no fim de fevereiro/fuso diferente | Ciclo/data civil consistente |
| T15 | Restaurar backup em ambiente limpo | Dados e integridade contábil consistentes |

## 9. Dependências e limites externos

- Cloudflare Pages Free: builds limitados e hospedagem estática gratuita; funções dinâmicas têm outra cota.
- Supabase Free: limites de banco/egress e possibilidade de pausa por inatividade; backups devem ser responsabilidade operacional própria.
- Google OAuth exige configuração de projeto/consent screen; no MVP não solicitar escopos de Gmail/Drive/contatos.
- Serviços bancários automáticos devem respeitar arranjo regulado e acordos comerciais aplicáveis.

**Fontes oficiais, consultadas em 14/10/2026:**
- https://supabase.com/pricing
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/free-project-pausing
- https://supabase.com/docs/guides/auth/social-login/auth-google
- https://developers.cloudflare.com/pages/platform/limits/
- https://developers.cloudflare.com/pages/functions/pricing/
- https://www.bcb.gov.br/meubc/faqs/p/os-bancos-e-instituicoes-que-participam-do-open-finance
- https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022

## 10. Checklist antes da primeira migração

- Aprovar convenção de débito/crédito, contas de patrimônio e passivos e mapeamento de categorias.
- Definir catálogo de erros transacionais e idempotência.
- Definir convenção de fechamento/vencimento e regularização de meses curtos.
- Validar regras de acesso para espaço pessoal e evolução futura a compartilhamento.
- Identificar primeiros formatos de extrato de teste **sintéticos ou anonimizados**, com permissão.
- Escrever invariantes como testes antes de componentes de interface.


\newpage


# Roadmap, backlog e critérios de aceite — v1.0

**Data:** 14/10/2026  
**Estratégia:** construir fatias verticais verificáveis, manter custo de infraestrutura fixo próximo de zero e somente convidar terceiros após segurança e restauração testadas.

## 1. Marcos do projeto

| Marco | Objetivo | Pronto quando |
|---|---|---|
| M0 — Fundação | Descrever UX, contratos, regras e ambiente | PRD/ADRs aprovados, protótipos, repo, CI, banco local e testes de segurança base |
| M1 — Primeira verdade financeira | Registrar dinheiro corretamente | Login, contas, abertura, receitas/despesas/transferências, dashboard, testes de invariantes |
| M2 — Obrigações | Representar dinheiro comprometido | Cartão, faturas, parcelas, vencimentos e projeção com testes de pagamentos |
| M3 — Menos trabalho | Importar sem duplicar | OFX/CSV, regras pessoais, reconciliação e desfazer lote |
| M4 — Planejamento e hábitos | Usabilidade recorrente | Recorrências, assinaturas, orçamento, metas/projetos, compromissos, UX responsiva |
| M5 — Beta fechado | Uso responsável por amigos | XLS/XLSX, PDFs homologados, gamificação opcional, PWA, LGPD, backup restaurado e suíte verde |
| M6 — Evolução | Aprender com uso real | Melhorias de importadores, fluxos, relatórios e plano comercial sem comprometer privacidade |

Os marcos são sequenciais por dependência, **sem estimativas de duração** até termos protótipos e definição do esforço real. A release pode sair incrementalmente ao longo dos marcos para o proprietário, mas beta de amigos somente após M5.

## 2. Backlog inicial com prioridade

| ID | Épico/entrega | Prioridade | Dependência | Critério de aceite principal |
|---|---|---|---|---|
| B01 | Projeto web, lint, testes, CI e deploy estático | P0 | — | Build reproduzível; secrets fora do bundle |
| B02 | Supabase local, migrations, owners, memberships e RLS | P0 | B01 | Suite de acesso A/B e anon passa |
| B03 | Biblioteca de dinheiro/datas e diário balanceado | P0 | B02 | T01, T02, T14 e soma zero em DB |
| B04 | Onboarding e contas com saldo inicial | P0 | B02, B03 | Saldo inicial não vira receita |
| B05 | Receitas, despesas, transferências e histórico | P0 | B03, B04 | Saldos verificáveis e edição auditável |
| B06 | Dashboard mínimo e filtro de período | P0 | B05 | Saldos e datas semanticamente corretos |
| B07 | Cartões, compras, parcelas e faturas | P0 | B03, B05 | T02, T03, T04 e T13 verdes |
| B08 | Ocorrências previstas e projeção conservadora | P0 | B07 | Nenhuma previsão altera caixa real |
| B09 | Pipeline OFX/CSV e mapping de colunas | P0 | B05 | Pré-visualização e parsing confiável |
| B10 | Reconciliação, classificação e reversão de importação | P0 | B09 | T05, T06, T07 e T11 verdes |
| B11 | Regras de recorrência e assinaturas | P1 | B08 | T08 verde; cancelamento não apaga passado |
| B12 | Orçamentos, metas e projetos futuros | P1 | B08 | Previsão informa premissas |
| B13 | Compromissos ajustáveis e histórico | P1 | B12 | Sem punição por ajustes |
| B14 | XP, níveis, conquistas e modo discreto | P1 | B13 | T12 verde; opt-out funcional |
| B15 | Excel e PDF textual homologado | P1 | B09, B10 | Compatibilidade testada por layout |
| B16 | PWA responsivo/acessível, estados offline limitados | P1 | B06 | UX celular/desktop e sem salvar sem rede |
| B17 | Exportação, exclusão, política de privacidade | P0 beta | B02–B16 | Direitos e fluxos revisados |
| B18 | Backup externo, ensaio de restauração e incidente | P0 beta | B02–B16 | T15 e runbook operacional concluídos |
| B19 | Teste fechado com participantes convidados | P0 beta | B01–B18 | Sem erros críticos conhecidos |
| B20 | Open Finance autorizado | Futuro | Dados de uso e orçamento | Parceiro, custos e conformidade validados |

**P0 beta** significa obrigatório para expor a usuários convidados, mesmo que não seja prioridade nas primeiras demonstrações locais.

## 3. Primeira fatia de desenvolvimento — ordem sugerida

**S0: contrato financeiro e segurança (antes de UI complexa)**
1. Repository, workspace TypeScript, testes, lint, migrations.
2. `financial_spaces`, proprietário e política RLS testada.
3. Plano de contas mínimo e linhas balanceadas; operações SQL/RPC com idempotência.
4. Casos T01–T04 e T10 sem frontend.

**S1: fluxo ponta a ponta no navegador**
1. Entrar com Google; criar um espaço e conta com saldo de abertura.
2. Criar um lançamento Pix de despesa; confirmar saldo atualizado.
3. Criar receita, transferência e correção auditada.
4. Dashboard com “saldo atual” e “saldo após obrigações” apenas quando houver agenda; sem números presumidos.
5. Testes E2E desktop/mobile com dados fictícios.

**S2: cartão e calendário**
1. Criar cartão e regras de ciclo.
2. Comprar no crédito; dividir em parcelas; alocar faturas.
3. Liquidar fatura parcialmente e totalmente.
4. Comparar consumo versus fluxo de caixa.

**S3: importação rápida**
1. Parse local OFX/CSV com exemplos anonimizados.
2. Match de lançamentos previstos ou já manuais.
3. UI de revisão por dúvidas, confirmação e desfazer.
4. Regra pessoal de categoria com explicação; não usar IA paga.

## 4. Definição de pronto por funcionalidade (DoD)

Uma tarefa só é concluída se atender a todos os itens aplicáveis:

- Requisito e estados de erro demonstráveis; sem regras de negócio escondidas na interface.
- Fluxo acessível no celular e computador; navegação por teclado e contraste suficiente.
- Dados isolados por usuário e espaço; RLS e RPC testados para negar acesso indevido.
- Validação no frontend e **novamente** no servidor/banco, com transação para operação crítica.
- Testes unitários, de banco e E2E relevantes passando no CI.
- Logs sem dados financeiros identificáveis; funções idempotentes quando houver retry.
- Documentação de comportamento, limites e tratamento de erro atualizada.
- Nenhum saldo muda indevidamente em estorno, duplicação ou reimportação.
- Exportação e exclusão cobrem os dados de produção correspondentes quando aplicável.

## 5. Matriz de cenários de aceitação do usuário

| Jornada | Dado de entrada | Esperado |
|---|---|---|
| Primeiro uso | Conta com R$ 1.000 inicial | Dashboard R$ 1.000, receita do mês zero |
| Pix | Almoço R$ 35 | Saldo R$ 965 e alimentação +R$ 35 |
| Transferir | R$ 100 entre próprias contas | Saldos individuais mudam; total não |
| Crédito | R$ 600/3x | Caixa intacto na compra, obrigação distribuída |
| Pagar fatura | R$ 200 | Caixa −R$ 200; passivo −R$ 200; consumo não duplica |
| Recorrência | Internet no próximo mês | Só previsão até confirmação |
| Orçamento | Teto alimentação R$ 400 | Gasto realizado, previsto e restante separados |
| Objetivo | Poupar R$ 200/mês | Acompanhamento sem lançar despesa fictícia |
| Importação | Dois extratos sobrepostos | Sem duplicação; ambiguidades marcadas |
| Classificação | “MP *ACADEMIA” classificado | Próximo movimento semelhante recebe sugestão, não confirmação cega |
| Adaptação de meta | Replanejar economia por emergência | XP histórico e integridade financeira preservados |
| Privacidade | Tentar acesso entre dois usuários | Acesso negado em todos os caminhos |

## 6. Critérios de entrada e saída do beta

**Entrada:** ambiente de beta isolado/configurado; convite controlado; termos e aviso de privacidade; exportação e exclusão; sistema de backup offsite com restauração testada; monitoramento de erros; checklist de incidente; suíte crítica passando; tratamento de bugs e canal de suporte identificados.

**Saída para expansão:** pelo menos um ciclo mensal completo de uso real por usuários de perfis diferentes; análise de erros de importação e abandono; validação de clareza de saldos; infraestrutura dentro dos limites; nenhuma vulnerabilidade grave não tratada; decisão formal sobre necessidade de camada paga.

## 7. Riscos, trade-offs e critérios de mudança

| Risco | Sinal de alerta | Resposta inicial |
|---|---|---|
| Plano grátis pausa/limita recursos | Erros, indisponibilidade, cotas próximas | Monitorar; reavaliar provedor/upgrade antes da expansão |
| Backup insuficiente | Exportações antigas/sem restore | Bloquear novo beta até corrigir |
| Importador erra sinal, data ou duplicata | Saldos divergentes, correções frequentes | Desativar parser/layout, conservar trilha, corrigir teste |
| Aumento de escopo | Muitas telas incompletas | Entregas verticais e critérios de aceite |
| Gamificação gera ansiedade/abuso | Login compulsivo, XP inflacionado | Limites, controle do usuário e opção de desligar |
| Cartões e estornos inconsistentes | Dupla contabilização | Fortalecer invariantes, congelar mudança de regras |
| Dados privados em analytics ou logs | PII aparecendo em incidentes | Sanitizar, limitar e revisar coleta |

## 8. Pendências controladas (não bloqueiam planejar ou iniciar S0)

- **P01:** nome comercial, logo, paleta e tipografia (antes do design system final).
- **P02:** escolher 2–3 bancos/extratos alvo para o piloto, com arquivos de teste desidentificados (antes do B15).
- **P03:** decidir quais tipos de contas/categorias iniciais serão oferecidos no onboarding (antes do B04).
- **P04:** confirmar política de calendário para meses curtos, fechamento e fim de semana/feriados (antes do B07).
- **P05:** política de backups, retenção e incidentes operacionalmente viável para piloto sem orçamento (antes de B19).
- **P06:** política de dados e textos legais revisados por profissional quando avançar ao beta público (antes de expansão).
- **P07:** compartilhamento familiar e monetização conforme pesquisa de uso (futuro).

**Próxima ação executável:** elaborar contrato de domínio financeiro (ledger + datas + faturas), gerar migração base e testes T01–T04/T10, e só então construir o primeiro onboarding/dash com dados de exemplo.
