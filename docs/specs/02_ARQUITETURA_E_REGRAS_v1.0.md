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
