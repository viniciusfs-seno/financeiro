# S1-C — Proposta de contratos: movimentações, contas e categorias v0.1

**Checkpoint 15/10/2026:** contratos aprovados; PR #6 incorporado na `main`
(`2ee8175`). Modelo, cinco escritas e consulta de recibo C1 incorporados pelo
PR #7 (`0d0df52`); formato dos retornos em [RELATORIO_S1_C1.md](RELATORIO_S1_C1.md).
C2 autorizada posteriormente, com [UI de conta adicional em revisão](RELATORIO_S1_C2.md).
Leituras paginadas e UI de lançamentos/categorias C3–C5 ainda não existem.
O texto abaixo preserva a proposta aprovada; verbos futuros não comprovam entrega.

**Base da proposta documental:** preparado a partir de `main`
`03d7b88`, após o merge dos PRs #4 e #5 pelo proprietário em 14/10/2026
(horário de São Paulo). O documento original autorizava somente documentação;
a autorização posterior da C1 não abrange a S1-C inteira.
Plano de execução: [S1_C_PLANO_IMPLEMENTACAO.md](S1_C_PLANO_IMPLEMENTACAO.md).
Preservar [decisões S0](DECISOES_S0.md), [contrato S1-B](S1_B_CONTRATO_ONBOARDING.md)
e os requisitos canônicos de [produto](specs/01_PRD_v1.0.md),
[arquitetura](specs/02_ARQUITETURA_E_REGRAS_v1.0.md) e
[roadmap](specs/03_ROADMAP_E_CRITERIOS_v1.0.md).

## 1. Base existente e lacunas verificadas

| Existe na main | Falta para S1-C |
| --- | --- |
| Diário imutável, RLS por proprietário, `post_financial_event` e corte inclusivo | Interface conectada para registrar receita, despesa e transferência |
| Bootstrap pessoal, três contas técnicas protegidas, Auth local e snapshot textual | Criação idempotente de outra conta manual com eventual abertura |
| `/demo/*` sem API; `/app/*` com Panorama/Contas/Ajustes mínimos | Histórico paginado, detalhe, filtros e confirmação baseada no banco |
| Contas S0 aceitam INSERT/UPDATE autorizado; diário aceita somente RPC | Orquestração de postagem + classificação inicial na mesma transação |
| `journal_lines.id` é PK global, sem UNIQUE composto `(space_id,id)` | FK composta para classificações não poderem atravessar espaços |
| Nenhuma categoria persistida | Catálogo pessoal e trilha de reclassificação sem alterar o diário |

Não substituir as migrations anteriores ou as assinaturas S0/S1-B. Os seis tipos
S0 continuam válidos; a UI nova posta apenas `income`, `expense` e `transfer`.
Não implementar estorno, correção de valor/data/conta, cartões/faturas, importadores,
recorrências, previsão, XP, serviços pagos, projetos hospedados ou deploy.

## 2. Invariantes e recorte funcional propostos

- BRL; dinheiro JSON como string canônica de centavos. Valores novos de movimento
  entre `1` e `900000000000000`; abertura de conta entre `0` e esse limite.
  Cálculos/formatação com bigint, somas SQL numeric e cast para texto antes do JSON.
- Data civil de 1900 a 9999, até hoje no fuso validado do espaço, conferida no
  servidor. S1-C não oferece lançamento futuro. Não restringir retroativamente
  a RPC S0, que já aceita eventos postados com data futura; saldos continuam por corte.
- Descrição opcional, `btrim` ASCII e até 300 caracteres Unicode, como na S0.
  Categoria opcional somente em receita/despesa. Transferência não aceita categoria.
- Conta manual é `accounts.kind=asset`, BRL; não acrescentar subtipo financeiro
  nem inferir banco por nome. Nome não é identidade e não ganha unicidade global.
  Contas distintas com nomes iguais continuam possíveis; a seleção deve distingui-las.
- Despesa pode deixar ativo negativo: a S0 não proíbe isso. Não introduzir bloqueio
  por saldo insuficiente silenciosamente. Isso difere de abertura negativa, ainda proibida.
- Cadastro de conta adicional tem saldo zero como padrão. Abertura positiva é
  patrimônio dessa conta na data informada; não uma transferência ou receita.
  Não gerar outra abertura automaticamente para uma conta já criada.
- Categorias não criam contas `expense`/`income` por categoria. Reutilizar os
  mapeamentos técnicos explícitos S1-B; nunca escolher contrapartida pelo nome.
- Saldos são derivados exclusivamente do diário, inclusive após reclassificação.
  Arquivadas seguem nos saldos/histórico; novos movimentos exigem contas ativas.

## 3. Modelo aditivo proposto — sem DDL executável nesta entrega

### 3.1 `personal_operation_receipts`

Comprovantes imutáveis de pedidos, não uma tabela de saldos nem fila offline.
Chave única `(space_id, operation, request_id)`, versão 1, autor do JWT, data UTC,
pedido canônico JSONB e referências de resultado tipadas conforme operação:

| Operação | Referências do resultado |
| --- | --- |
| `account_create` | Conta e abertura nullable |
| `movement_post` | Evento e classificação inicial quando aplicável |
| `category_create` / `category_archive` | Categoria |
| `movement_classify` | Evento e revisão de classificação criada |

Usar FKs de mesmo espaço para os resultados, CHECKs de combinações por operação
e proteção contra UPDATE/DELETE. Guardas diferidas devem conferir também que
conta, evento e revisão referenciados correspondem entre si e ao resultado daquela
operação; FKs isoladas do mesmo espaço não provam essa correspondência.
Não guardar saldo/resultados calculados como
autoridade. Payload pode auditar o valor solicitado, como na S1-B, sem servir
à consulta de saldos. Abertura zero mantém a data aqui, sem cabeçalho/linha zero.
Não copiar senhas, tokens ou dados privados para recibos/logs.

### 3.2 `categories`

`id`, `space_id`, `kind` (`income` ou `expense`), `name`, `created_by`,
`created_at`, `archived_at`; UNIQUE `(space_id,id)` e índice das FKs.
Nome normalizado por `lower(btrim(name))`, 1–100 caracteres Unicode. Propor
unicidade de nome normalizado por espaço/tipo **incluindo arquivadas**, sem
remoção de acentos. Nome igual entre receita e despesa é permitido.

Identidade/espaço/tipo/nome imutáveis neste recorte; criar e arquivar por RPC,
sem DELETE, renomeação ou restauração automática. Categoria arquivada continua
legível e filtrável no histórico, mas não recebe novas atribuições. Se o nome
já existe arquivado, informar o conflito; restauração/renomeação requerem desenho
posterior. Não modificar classificações ao arquivar.

Catálogo **sugerido para aprovação**, sem seed automático: despesas Alimentação,
Moradia, Transporte, Saúde, Educação e Lazer; receitas Salário, Trabalho autônomo
e Outras receitas. A pessoa pode adicionar uma sugestão ou um nome próprio pela
mesma operação idempotente. Começar sem categorias é válido. GETs e login não
criam catálogo; este plano não propõe carga em lote parcialmente aplicada.

### 3.3 `line_category_events`

Histórico append-only: `id`, `space_id`, `line_id`, `revision` bigint positivo,
`category_id` nullable, `created_by`, `created_at`, `source` (`initial`/`reclassify`)
e `reason` (1–300 caracteres em reclassificação; origem inicial automática).
UNIQUE `(space_id,id)` e `(space_id,line_id,revision)`; categoria e linha têm FKs de mesmo espaço.
Adicionar UNIQUE `(space_id,id)` em `journal_lines` por migration incremental
para a FK composta; isso é metadado de integridade, sem editar linhas financeiras.

A projeção atual é a maior revisão da linha, derivada na leitura, sem segunda
tabela de valor/saldo. Sequência é por linha e serializada; não ordenar revisões
por timestamp. Transportar revisão como texto também, sem depender de JS Number.
Uma guarda de banco valida que linha, evento e categoria pertencem ao mesmo
espaço e que a linha é a contrapartida `income`/`expense` correta de um evento
`income`/`expense`. Não classificar linha asset, abertura, transferência ou cartões
nesta fatia. Tipos S0 fora desse recorte permanecem consultáveis.

Nova receita/despesa gera revisão inicial 1, inclusive com categoria null.
Receitas/despesas S0 anteriores sem classificação têm revisão lógica `0`, categoria null
e rótulo “Não classificado”, sem backfill automático. Abertura/transferência
têm categoria “Não se aplica” e não entram no filtro “Não classificado”.
Cartões somente leitura mostram “Classificação indisponível nesta etapa”,
sem oferecer reclassificação ou incluí-los como receitas/despesas não classificadas.

Reclassificar insere outra revisão; não atualiza `journal_entries`/`journal_lines`.
Requer revisão esperada (compare-and-set) e motivo. Duas mudanças concorrentes
com a mesma revisão esperada: uma vence, outra recebe conflito para revisão humana.
Mesmo valor de categoria com UUID novo é no-op recusado, sem revisão artificial.
Repetição do UUID já concluído recupera o resultado antigo, sem desfazer revisão posterior.

**Semântica a aprovar:** filtros mostram a classificação **atual** do evento,
inclusive em períodos passados. A trilha permite ver as mudanças; S1-C não promete
relatório “como estava classificado naquela data”. A data financeira e os saldos
históricos não mudam. Esse ajuste de metadado não implementa compensação S1-D.

## 4. Escritas pessoais propostas

Todas retornam JSONB versionado e derivam usuário/espaço do JWT + vínculo S1-B
`ready`. Não recebem owner ou espaço escolhidos pelo browser. Os nomes/assinaturas
abaixo são propostas de contrato para aprovação, não funções já publicadas.

| RPC proposta | Parâmetros de negócio além de `p_request_id uuid` |
| --- | --- |
| `create_personal_asset_account` | `p_name text, p_opening_amount_minor text, p_opening_on date` |
| `post_personal_movement` | `p_kind text, p_account_id uuid, p_destination_account_id uuid, p_amount_minor text, p_effective_on date, p_description text, p_category_id uuid` |
| `create_personal_category` | `p_kind text, p_name text` |
| `archive_personal_category` | `p_category_id uuid` |
| `classify_personal_movement` | `p_entry_id uuid, p_category_id uuid, p_expected_revision text, p_reason text` |

Destinatária é obrigatória/distinta somente para transferência e null nos demais
tipos. Categoria pode ser null para remover classificação; tipo deve corresponder
à receita/despesa e estar ativo para uma nova atribuição. IDs alheios, técnicos,
inexistentes ou de conta arquivada são recusados no banco, sem informar existência
de registros de outra pessoa. Para classificar um evento, resolver a linha elegível
no servidor; não aceitar do cliente outra linha arbitrária.

| Movimento | Débito positivo | Crédito negativo |
| --- | --- | --- |
| Receita | Ativo selecionado | Conta técnica `general_income` |
| Despesa | Conta técnica `general_expense` | Ativo selecionado |
| Transferência | Ativo de destino | Ativo de origem |
| Abertura de conta adicional | Novo ativo | Conta técnica `opening_equity` |

`post_personal_movement` chama a RPC S0 internamente, acrescenta classificação
inicial e recibo na **mesma** transação. Não usar duas chamadas React independentes
para postar e classificar. Conta adicional cria conta + eventual abertura S0 +
recibo atomicamente; não altera o bootstrap nem cria outras contas técnicas.
Reclassificação funciona em eventos antigos próprios elegíveis, inclusive de
contas agora arquivadas; não movimenta dinheiro nem exige conta ativa como se fosse
uma nova postagem. Arquivamento de categorias é terminal nesta proposta; repetir
um pedido concluído retorna seu recibo, mesmo se o recurso já foi arquivado.

## 5. Idempotência, autorização e concorrência

1. Autenticar e autorizar o vínculo antes de obter lock de recursos apresentados.
2. Validar forma e normalizar o pedido: versão/operação, nomes ASCII-btrim,
   enums, UUIDs/null, dinheiro canônico e datas civis. Comparar o payload completo,
   **inclusive categoria**, não só o fingerprint financeiro da RPC S0.
3. Obter advisory lock transacional por espaço/operação/UUID; consultar recibo.
   Mesmo pedido retorna mesmos IDs; conteúdo divergente → `IDEMPOTENCY_CONFLICT`.
   Replay é resolvido antes de exigir conta/categoria ainda ativa, revisar data de
   hoje ou revalidar a revisão atual. Forma inválida continua inválida.
4. Para pedido novo, validar regras e bloquear categorias contra arquivamento
   (`FOR SHARE`), contas na ordem estável S0 e a linha/estado de classificação
   quando aplicável. Categorias devem usar lock incompatível com a atualização de
   `archived_at`: FK/`FOR KEY SHARE` sozinhos não bastam para esse atributo.
   Revalidar atividade e demais precondições sobre a linha obtida depois de
   esperar pelo lock, não reutilizar apenas a leitura anterior à espera.
   Ordem proposta: lock de pedido → categoria (quando aplicável) → contas na
   ordem UUID S0 → lock da chave financeira → postagem → trilha/recibo. A chave
   financeira não deve ser bloqueada antes das contas enquanto a S0 direta
   adquire os locks de contas primeiro. Reclassificação segue pedido → categoria
   → linha elegível; não altera o diário para obter sua exclusão mútua.
5. Criar todos os efeitos e o recibo; qualquer erro reverte tudo. Não capturar erro
   SQL para devolver “sucesso parcial”. Checks diferidos precisam ver estado completo.

### 5.1 Interoperação com a RPC S0 — impacto que exige aprovação

Propor chave financeira `s1c:v1:<operation>:<request_uuid>` (até 120 caracteres).
A S0 aceita chaves arbitrárias e seu fingerprint não inclui categoria. Só colocar
um lock na RPC nova **não** serializa chamadas diretas à RPC S0.

Proposta aditiva: trigger privado BEFORE INSERT de `journal_entries`, restrito ao
prefixo `s1c:v1:`, compartilha o advisory lock de postagem `(space_id,key)` com
as orquestrações novas. Autorizar espaço/autor antes de obter o lock quando a
inserção vier da API; fixtures administrativas continuam confiáveis. A RPC nova
obtém esse lock e verifica se a chave já existe **sem recibo**: recusar com
`UNBOUND_IDEMPOTENCY_KEY`, sem adotar/classificar silenciosamente esse evento.
Se a S0 direta vence, a nova recusa; se a nova vence, a S0 mantém sua semântica
de replay/conflito financeiro. A assinatura, fingerprint e seis tipos S0 não mudam.

Esse trigger aumenta a superfície de locks; é uma proposta sujeita a validação,
não prova de ausência de deadlocks. Documentar a ordem exata antes do DDL e testar
RPC S0 direta × wrapper em ambas as ordens, rollback, mesma chave com categorias
distintas, transferências opostas, arquivamento e identidades independentes.
Não relaxar timeouts ou retirar regressão S0 para viabilizar a abordagem. Se a
prova falhar, revisar o desenho com o proprietário antes de mudar contrato S0.

### 5.2 Segurança das novas tabelas e RPCs

RLS em todas as tabelas novas, SELECT somente do proprietário por espaço; anon
sem grants. Clientes sem INSERT/UPDATE/DELETE em recibos, categorias e trilha:
escritas somente por RPCs estreitas. Funções privadas sem EXECUTE pela API,
search_path vazio, objetos qualificados, sem SQL dinâmico ou IDs confiados à UI.
Funções mutantes definer precisam validar JWT/propriedade explicitamente;
leituras invoker respeitam RLS. Qualquer view nova deve ser security_invoker.
Indexes para FKs/consultas e revisão de cada warning Splinter pela assinatura
exata, após testes; não ampliar uma exceção genérica para todas as RPCs.

## 6. Leituras e transporte propostos

Manter `get_personal_account_snapshot` S1-B como autoridade do saldo realizado
atual e `account_balances_as_of` S0 intacta. Não calcular saldo a partir das páginas
de movimentação ou de somas de categorias. Recibos retornam IDs, não saldo congelado.

| RPC invoker proposta | Entrada / resposta versionada |
| --- | --- |
| `get_personal_operation_receipt` | Operação + UUID → `found` com resultado original ou `not_found` no próprio espaço; sem sessão/sem contexto é erro |
| `list_personal_categories` | Tipo, incluir arquivadas, limite/cursor → metadados pessoais; sem criação em leitura |
| `list_personal_movements` | Datas, tipo, conta, categoria ou não classificado, busca literal, limite e cursor → itens + próximo cursor + fuso/data resolvidos |
| `get_personal_movement` | ID de evento → cabeçalho, linhas, impactos, classificação atual/revisão e referência de recibo quando existir |
| `list_personal_classification_history` | Evento + revisão anterior/cursor + limite → trilha auditável paginada |

Parâmetros propostos, sem overloads (todas retornam JSONB versão 1):

- Recibo: `p_operation text, p_request_id uuid`.
- Categorias: `p_kind text, p_include_archived boolean, p_limit integer, p_cursor jsonb`.
- Movimentações: `p_from date, p_to date, p_kind text, p_account_id uuid,
  p_category_id uuid, p_unclassified boolean, p_search text, p_limit integer,
  p_cursor jsonb`.
- Detalhe: `p_entry_id uuid`.
- Trilha: `p_entry_id uuid, p_before_revision text, p_limit integer`.

Filtros opcionais e cursor inicial usam null; flags booleanas usam false por
padrão e não aceitam null. Limite omitido usa 30; null explícito é inválido.
Categoria vazia não é um UUID especial: usar o filtro booleano de não classificado.

Limite inteiro 1–100, padrão 30; busca literal ASCII-btrim até 100 caracteres,
sem interpretar `%`/`_` como wildcard dado pelo usuário. Datas inclusivas, começo
do mês corrente até hoje por padrão, sempre resolvidas no fuso do espaço. Recusar
intervalo invertido/futuro neste fluxo. Sem categoria + “Não classificado” são
filtros distintos de “Não se aplica”; categoria e flag não classificado mutuamente
exclusivos. Conta arquivada própria pode filtrar histórico. Cursor nunca autoriza
acesso; validar versão, formato e correspondência com os filtros normalizados.
Repetir nas páginas seguintes as datas resolvidas na primeira página, exibidas
na UI, para a virada de dia não mudar silenciosamente o período da consulta.

Ordenar por `effective_on DESC, id ASC`, aproveitando a ordem do índice S0.
Cursor contém data/ID; próxima página usa data menor ou mesma data com ID maior.
Não usar offset como identidade. **Paginação é leitura ao vivo:** lançamentos
retroativos novos e reclassificações entre páginas podem alterar o conjunto.
Atualizar reinicia a paginação; não prometer snapshot congelado entre requisições
nem somar páginas para mostrar totais. Totais/resumos de período ficam na S1-E.
Catálogo ordena por tipo/nome normalizado/ID, também com cursor e sem promessa
de snapshot entre páginas. Histórico de classificação ordena revisão decrescente.

Dinheiro em todos os DTOs é texto antes de JSON, incluindo valores assinados das
linhas, impacto em cada ativo e agregados. Receber número monetário é erro de
contrato, não conversão tolerada. Datas civis AAAA-MM-DD; instantes UTC separados.
Categorias mostram nome/estado atual e revisão textual. Histórico inclui abertura
e os seis tipos S0 existentes; cartões são somente leitura do fato já postado,
sem inventar fatura/calendário. Eventos fora do formato suportado não podem ser
silenciosamente descartados ou reduzidos à primeira linha; detalhe preserva todas
as linhas e informa a limitação. Transferência é um evento, não duas despesas.

## 7. Recuperação de erros proposta

| Código de detalhe | Ação esperada |
| --- | --- |
| `AUTH_REQUIRED`, `CONTEXT_NOT_READY` | Bloquear escrita, limpar sessão/dados conforme S1-B; nunca criar espaço alternativo |
| `INVALID_INPUT` (22023) | Se recibo ausente e contexto válido, permitir revisão dos campos |
| `RESOURCE_NOT_AVAILABLE` | Informação genérica para ID inválido/alheio/arquivado; atualizar opções próprias |
| `IDEMPOTENCY_CONFLICT` (23505) | Não reenviar com novo UUID automaticamente; reconciliar o pedido original |
| `UNBOUND_IDEMPOTENCY_KEY` | Não adotar evento via S0 direta sem recibo; exigir revisão técnica |
| `CLASSIFICATION_CONFLICT` (55000) | Ler revisão atual e pedir nova decisão; não sobrescrever automaticamente |
| `CATEGORY_EXISTS` (23505), `NOT_APPLICABLE` | Mostrar conflito/limitação sem alterar diário ou inventar categoria |
| Rede, timeout, 40001/40P01 | Resultado incerto/retry com mesmo UUID; consultar recibo, sem “sucesso” otimista |

UUID/pedido somente na memória até resolver o resultado; não salvar rascunhos
financeiros em URL, localStorage, sessionStorage, IndexedDB, arquivos ou logs.
Recarregar perde o pedido não confirmado, mas nunca o reenvia automaticamente.
Após recarregar, histórico/contas permitem verificar o que foi gravado. Novo UUID
com dados iguais pode ser outro gasto legítimo: não deduplicar por valor/data/nome
nem prometer deduplicação de intenção quando a pessoa cria um novo pedido.
Abortar fetch/sair da sessão não prova rollback no servidor. Cancelar sem gravar
é garantido antes do envio; após envio, resolver estado pelo recibo/histórico.

## 8. Decisões que precisam de aprovação antes de programar

1. Três tabelas aditivas, FKs/UNIQUE composto em linhas e recibos imutáveis por
   operação; nenhum saldo ou nova conta contábil por categoria.
2. Cinco RPCs mutantes propostas, postagem via S0 e classificação inicial atômica;
   assinatura S0 preservada. Trigger compartilhado para o namespace S1-C e recusa
   de colisão sem recibo, com prova de concorrência antes de consumo pela UI.
3. Conta adicional manual BRL, abertura zero padrão/não negativa, sem rename,
   arquivo ou exclusão de contas pela UI nesta fatia; S0 continua autorizando seu CRUD existente.
4. Catálogo sugerido opcional, categoria null permitida, nome único por tipo/espaço
   incluindo arquivadas; sem rename/restauração/seed automático nesta proposta.
5. Classificação append-only com motivo/CAS, inclusive em eventos próprios antigos;
   filtros usam categoria atual e arquivo preserva vínculos. Sem splits ou classificação em lote.
6. Paginação ao vivo, limites, datas não futuras e histórico compatível com os seis
   tipos S0; sem resumo de período no Panorama antes de S1-E.
7. Recuperação por mesmo UUID, sem persistir rascunho ou deduplicar pedidos novos
   por semelhança; recarregar não significa cancelamento de operação enviada.
8. Autorização **separada** de implementação e migrations somente locais após
   revisão/merge deste planejamento; nenhuma implementação começa por aprovar só o texto.

## Referências oficiais verificadas

Consulta em 14/10/2026; propostas acima são decisões do projeto, não recomendações
automaticamente aprovadas pela documentação externa. [Locks PostgreSQL 17](https://www.postgresql.org/docs/17/explicit-locking.html)
fundamentam a revisão de ordem de locks; [constraints/FKs](https://www.postgresql.org/docs/17/ddl-constraints.html)
fundamentam vínculos de mesmo espaço. [Funções Supabase](https://supabase.com/docs/guides/database/functions)
e [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
orientam privilégios e invoker/definer. Nenhuma dessas referências substitui os testes locais.
