# S1-B — Contrato de onboarding v0.1

**Data:** 14/10/2026. **Status: aprovado expressamente pelo proprietário; implementação local na branch `feat/s1-b-primeiro-uso`.** Evidências e limites em [RELATORIO_S1_B.md](RELATORIO_S1_B.md).

Checkpoint posterior: documentação e implementação incorporadas à `main` pelos
PRs #4/#5, merge `03d7b88`. O trabalho atual é somente planejar a S1-C; veja
[ESTADO_ATUAL.md](ESTADO_ATUAL.md). O contrato S1-B permanece preservado.
Preparada após o merge do [PR #3](https://github.com/viniciusfs-seno/financeiro/pull/3),
base `2bf63d7`. A aprovação posterior autorizou DDL/migrations somente no ambiente
descartável local e implementação exclusiva S1-B. Complementa o [plano S1](S1_PLANO_IMPLEMENTACAO.md), as
[decisões S0](DECISOES_S0.md) e o [plano detalhado S1-B](S1_B_PLANO_IMPLEMENTACAO.md).
As assinaturas abaixo orientam a migration incremental `20261015010000_s1b_personal_onboarding.sql`.

## 1. Compatibilidade e lacunas reais

S0 já possui `financial_spaces`, membership automático de proprietário, contas,
diário imutável, `post_financial_event` e `account_balances_as_of`. O frontend S1-A
é uma demonstração independente de Auth/API, agora isolada em `/demo/*`.
As lacunas abaixo descrevem a base S0 antes da implementação S1-B.

O banco permite vários espaços por proprietário e criação separada de contas.
`kind` não identifica qual conta interna foi provisionada para cada finalidade.
O fuso atual aceita texto de comprimento válido, sem validar um identificador IANA.
A RPC de saldos devolve `numeric`, que pode perder precisão quando lido como número
JSON no JavaScript. São lacunas de integração, não autorização para substituir S0.

Preservar as duas migrations e todas as assinaturas, grants e regras financeiras
S0. Não impor `UNIQUE(owner_user_id)` em `financial_spaces`; não adotar contas ou
espaços por nome, ordem de criação ou `LIMIT 1`. Não usar membership como permissão
compartilhada: o proprietário continua sendo a autoridade.

## 2. Extensões de dados propostas

| Objeto novo | Conteúdo e invariantes |
| --- | --- |
| `public.personal_space_bootstraps` | Uma conclusão de onboarding por `user_id` (PK), `space_id` único, `first_asset_account_id`, `opening_entry_id` opcional, `request_id` UUID, `request_payload` normalizado, `contract_version=1`, `completed_at` |
| `public.technical_accounts` | Mapeamento `(space_id, purpose)` único para `purpose` em `opening_equity`, `general_income`, `general_expense`; `account_id` único e FK composta para a conta no mesmo espaço |

O primeiro objeto vincula a identidade ao **espaço pessoal provisionado**, sem
restringir a existência de outros espaços S0. A FK `(space_id,user_id)` referencia
`financial_spaces(id,owner_user_id)`. Referências da primeira conta e da abertura
usam FKs compostas com `space_id`. A abertura nula exige valor inicial zero no
pedido; abertura positiva exige um evento `opening` correspondente. Conferência
transacional diferida verifica vínculos, três finalidades e tipos corretos.

`request_payload` é o pedido original para comparação de idempotência e auditoria,
não um saldo ou segunda contabilidade. É imutável, contém centavos como texto e
não é usado para calcular saldos ou relatórios. Usar igualdade de JSONB normalizado,
sem depender apenas de hash. Não incluir senha, e-mail, token ou dados de sessão.

As contas de finalidade são `equity`, `income` e `expense`, respectivamente. Há
exatamente três **mapeamentos gerenciados**, não uma nova proibição de outras
contas internas admitidas pela S0. `purpose` é a identidade estável; nomes são
rótulos. Mapeamentos e bootstrap não podem ser atualizados/deletados pela API.

Contas técnicas mapeadas não podem ser renomeadas, arquivadas ou excluídas por
UPDATE/DELETE direto, mesmo fora da UI. Acrescentar guardas específicas; manter
os gatilhos S0 de tipo/espaço/moeda imutáveis. Não reclassificar contas legadas.
A conta de ativo não recebe essa restrição adicional; renomeá-la/arquivá-la não
autoriza repetir sua abertura. Exclusão de usuário/espaço continuará exigindo
fluxo específico antes do beta; não criar bypass de histórico nesta fase.

## 3. Criação transacional

Assinatura proposta, sem aceitar proprietário, IDs de contas ou espaço do cliente:

```text
complete_personal_onboarding(
  p_request_id uuid,
  p_space_name text,
  p_timezone text,
  p_account_name text,
  p_opening_amount_minor text,
  p_opening_on date
) -> jsonb
```

Todos os parâmetros são obrigatórios. A primeira conta é um `asset` manual BRL;
a S0 não tem subtipo bancário e esta fase não o inventará como dado persistido.
O formulário deve dizer "Conta manual", sem alegar conexão bancária.

Normalização e validação no servidor:

- `auth.uid()` obrigatório; identidade obtida da sessão, nunca do payload.
- Nomes com `btrim` ASCII, 1–100 caracteres Unicode, conforme convenção S0.
- Fuso de até 64 caracteres com nome exato em `pg_timezone_names` e contendo `/`,
  ou o nome `UTC`; padrão de UI `America/Sao_Paulo`. Recusar abreviações soltas
  como `EST`, offsets numéricos e valores inválidos.
  A seleção de UI oferece identificadores IANA, não texto livre.
- Centavos canônicos `0` ou inteiro positivo sem sinal/zeros à esquerda, como
  string. Limite `0..900000000000000`, preservando o teto e a abertura não negativa
  S0. Validar texto e limite antes de converter para `bigint`.
- Data civil no intervalo S0 `1900-01-01..9999-12-31`. Em uma operação nova,
  não pode superar hoje no fuso solicitado, calculado no servidor. Zero também
  exige data de referência explícita. Não usar o dia UTC do navegador.
- Pedido canônico inclui versão, nomes normalizados, fuso, BRL, valor textual e
  data. Não contém a chave em sua comparação de conteúdo.

Ordem transacional proposta:

1. Autenticar e validar a forma estática do pedido. Serializar pelo proprietário.
2. Consultar bootstrap existente. Mesmo `request_id` e mesmo pedido: devolver os
   mesmos IDs, sem nova escrita. Mesma chave com conteúdo diferente: conflito.
   Outra chave para identidade já concluída: `ONBOARDING_ALREADY_COMPLETED`.
3. Sem bootstrap, se houver qualquer espaço S0 desse proprietário, devolver
   `LEGACY_SPACE_REVIEW_REQUIRED`; não criar ou escolher outro espaço.
4. Validar hoje/fuso para a operação nova; criar espaço. O gatilho S0 cria sua
   membership de proprietário, sem segunda inserção manual.
5. Criar as três contas técnicas e os mapeamentos; criar a primeira conta `asset`.
6. Valor positivo: chamar a RPC S0 `post_financial_event`, com débito no ativo,
   crédito no patrimônio, `kind=opening`, data escolhida, descrição determinística
   e chave `onboarding:v1:<request_id>`. Não alterar a assinatura ou o `origin`
   manual que a RPC S0 atualmente produz.
7. Valor zero: não chamar a RPC, não criar cabeçalho nem linha de valor zero.
   Preservar data e escolha no pedido imutável do bootstrap.
8. Inserir a conclusão e verificar todas as invariantes. Qualquer erro, inclusive
   constraint diferida, reverte espaço, membership, contas, mapeamentos e abertura.

Resposta proposta (exemplo fictício; IDs apenas ilustrativos):

```json
{
  "version": 1,
  "request_id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "space_id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "first_asset_account_id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  "opening_entry_id": null,
  "replayed": false
}
```

Não devolver um "saldo salvo"; a próxima leitura deriva o saldo do diário.
Retry compara com o pedido original antes de validar o estado atual das contas,
nomes ou relógio. Uma conta de ativo arquivada/renomeada não invalida um sucesso
anterior. Se houver violação de integridade/ownership, falhar, sem tentar reparar
ou reprovisionar silenciosamente.

A garantia impede duplicação pela orquestração de onboarding. Não acrescenta uma
unicidade global de `opening` por conta nem revoga o uso já autorizado da RPC S0
com outras chaves; essa seria outra alteração de contrato financeiro.

## 4. Concorrência e operações S0 diretas

Usar um advisory lock **transacional por proprietário**, com chave derivada pelo
servidor e namespace estável. Adquirir antes de consultar/criar bootstrap ou
espaços; liberar no commit/rollback. Não usar locks de sessão. A chave não concede
autorização; eventual colisão de hash apenas serializa usuários desnecessariamente.

Duas chamadas da RPC, mesmo com UUIDs diferentes, não podem concluir dois
bootstraps. A primeira vence; a seguinte observa o resultado confirmado.
Um rollback libera a chave para uma tentativa válida posterior.

**Impacto que exige aprovação:** um novo gatilho de INSERT em `financial_spaces`
deve adquirir o mesmo lock, para cobrir criação direta ainda permitida pela S0.
Sem isso, um INSERT legado pode competir com a verificação de ausência de espaço.
Para chamadas no papel `authenticated`, validar identidade/owner **antes** do lock,
sem permitir bloqueio de outro proprietário por pedido falsificado. Preservar os
caminhos administrativos locais confiáveis usados pelas fixtures S0; nenhuma
permissão adicional será concedida ao frontend. Testar o papel efetivo e o caminho
de execução; não criar flag/GUC de cliente que contorne autorização.

Se a criação S0 direta vencer, o onboarding recusa o legado. Se o onboarding
vencer, uma criação S0 posterior ainda pode produzir outro espaço, preservando
o contrato antigo; o vínculo pessoal explícito continua identificando o original.
Não prometer unicidade global de espaços. Ordenar locks: proprietário → espaço →
contas por UUID → diário, respeitando a ordem S0. Timeouts/deadlocks retornam erro
transitório; o cliente mantém a chave e consulta o estado antes de repetir.

## 5. Retomada e legado

Proposta `get_personal_onboarding_context() -> jsonb`, `SECURITY INVOKER`, sem
parâmetro de usuário, com quatro estados mutuamente exclusivos:

| Estado | Significado e ação |
| --- | --- |
| `not_started` | Sem vínculo nem espaço pertencente à identidade; apresentar formulário |
| `ready` | Bootstrap íntegro e autorizado; retornar IDs do espaço/primeira conta |
| `legacy_review_required` | Há um ou mais espaços sem vínculo; informar bloqueio, sem escolher ou criar |
| `integrity_error` | Vínculo existente inconsistente; bloquear escritas e não reprovisionar |

A RPC de criação repete as verificações: o contexto é informativo, não uma
autorização ou reserva de espaço. `ready` não muda para `not_started` ao arquivar
a primeira conta. Novos espaços extras não apagam um vínculo já explícito.

**Recomendação S1-B:** não implementar adoção/migração de legado. Exibir orientação
e preparar proposta específica se esse caso existir. Nem o caso aparentemente
simples de um único espaço autoriza inferir contas técnicas por nome/tipo.
Testes S0 continuarão criando espaços sem bootstrap normalmente.

O UUID nasce uma vez por confirmação e permanece com o pedido em memória durante
timeout/retry. Resposta perdida: consultar contexto e repetir a mesma chave/pedido
se necessário. Não gerar chave nova automaticamente. Após recarga/troca de
dispositivo, consultar o contexto primeiro; um sucesso já confirmado é retomado
pelos IDs persistidos. Um pedido ainda não enviado pode ser descartado sem escrita.
Sessão de outro usuário nunca reutiliza rascunho, chave ou resultado do anterior.

## 6. Autorizações propostas

| Superfície | `anon` | `authenticated` proprietário | Outro usuário |
| --- | --- | --- | --- |
| Novas tabelas, SELECT | Negado | Somente linhas próprias via RLS | Zero linhas alheias |
| Novas tabelas, INSERT/UPDATE/DELETE | Negado | Negado | Negado |
| `complete_personal_onboarding` | EXECUTE negado | Sessão obrigatória, somente seu próprio vínculo | Sem parâmetro para selecionar identidade alheia |
| Contexto/leitura financeira | EXECUTE negado | Sob RLS e identidade obrigatória | Nenhum dado de outra pessoa |
| Funções privadas/gatilhos | EXECUTE negado | EXECUTE negado | EXECUTE negado |

RLS habilitada nas novas tabelas, grants mínimos e FKs compostas não substituem a
verificação explícita de owner na função de criação `SECURITY DEFINER`.
Fixar `search_path=''`, qualificar objetos e revogar EXECUTE padrão de `PUBLIC`
e `anon`. Funções de leitura devem ser `SECURITY INVOKER`. Nunca usar chave
administrativa no cliente. Nova RPC definer exige revisão própria do aviso
Splinter por assinatura exata; a exceção S0 não a cobre automaticamente.

Erros propostos usam SQLSTATE existente + identificador estável em `DETAIL`, sem
ecoar pedido, e-mail, token ou valor. UI traduz uma lista permitida:

| SQLSTATE / identificador | Tratamento |
| --- | --- |
| `28000 / AUTH_REQUIRED` | Solicitar autenticação; nenhuma escrita |
| `42501 / NOT_AUTHORIZED` | Negado, sem indicar existência de dados alheios |
| `22023 / INVALID_INPUT` | Corrigir campo, sem expor SQL interno |
| `23505 / IDEMPOTENCY_CONFLICT` | Não repetir com conteúdo diferente |
| `23505 / ONBOARDING_ALREADY_COMPLETED` | Recarregar contexto autorizado |
| `55000 / LEGACY_SPACE_REVIEW_REQUIRED` | Bloquear provisionamento e orientar revisão |
| `23514 / BOOTSTRAP_INTEGRITY_ERROR` | Bloquear; não reparar automaticamente |
| `55P03`, `40P01`, `40001`, transporte incerto | Consultar contexto e retry limitado com a mesma chave |

## 7. Leitura monetária e dia do espaço

Proposta aditiva `get_personal_account_snapshot() -> jsonb`, invoker, sem IDs de
usuário/espaço vindos do browser. Resolver vínculo autorizado, validar fuso e obter
o dia no servidor. Reutilizar `account_balances_as_of(space_id, as_of)`; não alterar
seu retorno numérico nem usar a view acumulada como saldo de hoje.

Retornar versão, `space_id`, `timezone`, `as_of`, contas `asset` com `archived_at`
e saldos em **strings**. Total também textual, somado como `numeric` exato. Fazer
cast para texto **antes** de montar JSON, inclusive para agregados além de bigint
ou `Number.MAX_SAFE_INTEGER`. Cliente valida strings e formata com `bigint`.
Conta arquivada com saldo não desaparece do total. Sem saldo persistido em tabela.

S1-B conecta somente a leitura mínima necessária para verificar primeiro uso.
Não mostrar os cartões fictícios de receita/despesa/histórico dentro da sessão
conectada. O recorte visual e os testes estão no plano detalhado. Leituras futuras
também precisarão de transporte textual; casts TypeScript não corrigem perda JSON.

## 8. Decisões aprovadas pelo proprietário

As seis decisões abaixo receberam aprovação expressa, incluindo a autorização
posterior de implementação exclusivamente local. Isso não autoriza S1-C/D ou merge:

1. Duas tabelas aditivas e bootstrap único por identidade, sem unicidade global
   em `financial_spaces`; pedido canônico imutável como auditoria, nunca saldo.
2. Três mapeamentos de contas técnicas e proteção de alteração/arquivamento;
   nenhum ajuste automático de espaços ou contas legadas.
3. RPC atômica proposta, zero sem lançamento, abertura não negativa e data
   explícita; concorrência por proprietário cobrindo também INSERT S0 direto.
4. Bloqueio de qualquer legado sem vínculo; adoção fica para proposta separada.
5. RPCs invoker de contexto e leitura exata; espaço/fuso/dia resolvidos no servidor.
6. Aprovação posterior e separada da implementação S1-B, inclusive migrations
   **somente locais**, Auth por senha e extensão dos checks de segurança.

## Referências oficiais consultadas

Consulta em 14/10/2026; recomendações desta proposta são decisões do projeto:
[funções e privilégios Supabase](https://supabase.com/docs/guides/database/functions),
[RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[locks transacionais PostgreSQL 17](https://www.postgresql.org/docs/17/explicit-locking.html).
