# Integração com o Muse (WhatsApp)

O Muse é o assistente de IA da Meta. Com esta integração, cada pessoa registra receitas e despesas mandando uma mensagem para o Muse no WhatsApp, como "gastei 45 no mercado hoje". O Muse interpreta a frase e chama a API do Financeiro com uma chave que a própria pessoa gerou.

**Estado: publicada no piloto privado em 06/12/2026, a pedido do proprietário.** A migration está aplicada no projeto hospedado `financeiro-homologacao`, a função `muse-api` está ativa e a tela de Ajustes em https://financeiro.decifaz.com.br mostra o endereço da API. Nenhuma chave foi gerada nem entregue ao Muse. As pendências para uso real estão no fim deste documento.

## Como funciona

```
WhatsApp → Muse → HTTPS (Edge Function muse-api) → funções do banco → post_personal_movement
```

- A pessoa gera a chave em **Ajustes → Muse no WhatsApp** e escolhe a conta padrão. A chave aparece uma vez só. O banco guarda apenas o SHA-256 dela.
- A Edge Function `muse-api` recebe `Authorization: Bearer fin_muse_<64 hex>`, calcula o hash e chama as funções `integration_*` com a chave de serviço.
- O banco resolve o hash para a pessoa e aplica as mesmas regras de acesso do `m5_request_gate`: participante revogado, piloto suspenso, pessoa não admitida ou senha provisória são recusados. Depois, o lançamento passa pelo writer de sempre, `post_personal_movement`. Por isso ele aparece no Panorama, no histórico e nos totais, com a mesma idempotência e as mesmas regras de data e categoria. Nenhum writer foi alterado.
- Cada pessoa tem no máximo 3 chaves ativas. Revogar uma chave tem efeito imediato.

## Contrato da API

Base: `https://jnwtdsdaiericnqxhcdn.supabase.co/functions/v1/muse-api` (projeto `financeiro-homologacao`, sa-east-1). A tela de Ajustes mostra esse endereço quando o build aponta para um projeto hospedado.

| Rota | Uso |
| --- | --- |
| `GET /health` | `{"status":"ok"}`, sem chave. |
| `GET /openapi.json` | Contrato OpenAPI 3.1, sem chave, com as regras de uso para o assistente. |
| `GET /categories` | Categorias (`name`, `type`) e contas (`name`, `default`) da pessoa, além de `read_movements` e `permissions`. Não traz valores nem saldos. |
| `POST /categories` | Cria uma categoria (`name`, `type`). Exige a permissão "Criar categorias". Nome igual, ignorando maiúsculas e acentos, devolve a existente (200); uma arquivada é reativada. |
| `POST /transactions` | Cria uma receita ou despesa. |
| `PATCH /transactions/{id}` | Corrige um lançamento criado por esta chave (`amount`, `description`, `category`, `date`, `account`, `reason`). Exige a permissão "Corrigir ou desfazer". |
| `DELETE /transactions/{id}` | Desfaz um lançamento criado por esta chave (`reason` opcional). Mesma permissão. |
| `GET /transactions?from=YYYY-MM-DD&to=YYYY-MM-DD` | Lista os lançamentos de até 93 dias, no máximo 100. Só funciona se a pessoa ligou a leitura para aquela chave. |

Corpo de `POST /transactions`:

```json
{"amount": 45.00, "description": "Mercado", "category": "Alimentação", "date": "2026-12-06", "type": "expense", "account": "Carteira"}
```

- `amount`: valor em reais, maior que zero, com até 2 casas decimais. Pode ser número ou texto com ponto. A conversão para centavos é exata, sem ponto flutuante.
- `description`: texto de 1 a 200 caracteres.
- `category`: precisa ser uma categoria ativa do mesmo tipo do lançamento. A comparação ignora maiúsculas e acentos. A recusa traz `valid` e `can_create_category`; o lançamento nunca cria categoria sozinho.
- `type`: `expense` ou `income`.
- `date`: opcional. Se não vier, vale o dia de hoje no fuso do espaço. Datas futuras são recusadas.
- `account`: opcional. Se não vier, vale a conta padrão da chave. Só aceita contas manuais ativas; cartões não entram.
- Outros campos, como `payment_method`, são recusados com `field_unknown`. O Financeiro não tem esses campos.
- `confirm_duplicate`: opcional. Veja "Lançamentos parecidos" abaixo.
- `Idempotency-Key`: opcional, com até 200 caracteres. Repetir a mesma chave com os mesmos dados devolve 200 e o mesmo `id`. Repetir com dados diferentes devolve 409.

Resposta 201: `id`, `type`, `amount`, `description`, `category`, `account`, `date`, `created_at`.

| Status | `error` |
| --- | --- |
| 400 | `name_invalid`, `reason_invalid`, `nothing_to_change`, `missing_field`, `field_unknown`, `type_invalid`, `description_invalid`, `category_invalid` (com `valid`), `account_invalid` (com `valid`), `date_invalid`, `range_invalid`, `body_invalid`, `idempotency_key_invalid` |
| 401 | `unauthorized`: chave ausente, inválida ou revogada |
| 403 | `access_denied` (piloto suspenso, pessoa revogada ou não admitida), `reading_disabled`, `permission_denied` |
| 404 | `not_found`: o lançamento não foi criado por esta chave |
| 409 | `idempotency_conflict`, `possible_duplicate` (com `similar`), `already_corrected` |
| 422 | `amount_invalid`, `date_future`, `invalid_input` |
| 429 | `rate_limited`, com `Retry-After: 60` |
| 500 | `internal_error`, com mensagem genérica |

## Lançamentos parecidos

Decisão do proprietário em 06/12/2026: um lançamento é parecido quando tem o mesmo tipo, o mesmo valor e a mesma conta de outro, com data a no máximo 1 dia de distância. Lançamentos já corrigidos não contam. Nesse caso, `POST /transactions` devolve 409 `possible_duplicate` com até 3 itens em `similar` e não grava nada. O Muse pergunta à pessoa e, se for outro lançamento, reenvia com `confirm_duplicate: true`. Repetir a mesma `Idempotency-Key` continua devolvendo o lançamento já gravado, sem perguntar. O app faz a mesma conferência na revisão do "Novo lançamento" (`find_similar_personal_movements`) e só libera o botão depois que a pessoa marca "É outro lançamento".

## Permissões extras

Duas permissões por chave, desligadas por padrão, em **Ajustes → Muse no WhatsApp**:

- **Criar categorias:** `POST /categories`, pelo writer `create_personal_category`.
- **Corrigir ou desfazer:** só lançamentos que a própria chave criou, registrados em `private.integration_movements`. Passa pelo writer `correct_personal_movement`: o original fica no histórico, compensado, e a correção vira um lançamento novo, também atribuído à chave.

## Limite de uso

Cada chave faz no máximo 30 pedidos por minuto e 500 em 24 horas, contados em `private.integration_usage` por janelas de um minuto. A contagem fica 2 dias e não entra na exportação. Um pedido recusado por limite não grava nada nem conta para o limite.

## Configuração para cada pessoa

1. Em **Ajustes → Muse no WhatsApp**, gerar a chave e escolher a conta padrão.
2. Guardar a chave no armazenamento seguro de credenciais do Muse, com o nome Financeiro.
3. Tocar em **Copiar instruções para o Muse** e colar na conversa. As instruções têm o endereço da API e do `/openapi.json` e as regras de uso, mas não têm a chave.

## Leitura dos lançamentos

A leitura vem desligada em toda chave nova. Para ligar, a pessoa abre a explicação na tela e marca "Li e entendo". A explicação diz o que passa a ser enviado, as vantagens e o que acontece depois. O banco registra a versão aceita (`leitura-v1`) e a data. Desligar impede novas leituras na hora, mas não apaga o que a Meta já recebeu. Se o texto da explicação mudar, crie uma nova versão em `MuseIntegration.tsx` e na função `set_integration_client_reading`.

## Dados e privacidade

- `private.integration_clients` guarda os metadados da chave e entra na exportação de dados pessoais.
- `private.integration_movements` liga cada lançamento à chave que o criou e entra na exportação.
- `private.integration_secrets` guarda só o hash. Fica fora da exportação, como as senhas provisórias, e nenhum papel de API lê essa tabela.
- A chave nunca é registrada em log. A resposta que mostra a chave vai com `Cache-Control: no-store`.
- A tela avisa que o que a pessoa escreve ao Muse, e o que ele recebe de volta, fica com a Meta e no histórico da conversa. A Meta está registrada como destinatária em `docs/S5_INVENTARIO_DADOS.md`.
- **Restauração:** `scripts/m5-backup-local.mjs` revoga todas as chaves ativas depois de restaurar e falha se alguma continuar ativa. Numa restauração do projeto hospedado pelo painel do Supabase, rode o mesmo comando antes de reabrir o acesso: `update private.integration_clients set revoked_at = now() where revoked_at is null;`.

## Testes

- `supabase/tests/muse-integration.test.mjs` usa duas pessoas fictícias e cobre:
  - a ponte, chamada pelo Node contra o PostgREST e o banco locais;
  - autenticação, isolamento entre as duas pessoas, idempotência e conflito;
  - as recusas, que não gravam nada;
  - leitura com aceite;
  - piloto ativo sem admissão;
  - revogação;
  - permissões;
  - limite por minuto e por dia, e o contrato `/openapi.json`;
  - permissões extras desligadas por padrão, criação de categoria, lançamento parecido com confirmação, correção e desfazer só de lançamentos da própria chave;
  - renomear, reativar e sugerir categorias.
- `scripts/tests/m5-restore-live.test.mjs` confirma que uma chave ativa no backup volta revogada.
- `apps/web/src/features/integrations/MuseIntegration.test.tsx` cobre:
  - a chave mostrada uma vez;
  - a nova tentativa com o mesmo pedido;
  - a leitura que só liga depois da explicação e da confirmação;
  - as permissões extras.
- `apps/web/src/features/ledger/NewMovement.test.tsx` cobre o aviso de lançamento parecido no app.

## Publicação

Feita em 06/12/2026, com as migrations `20261206180000`, `20261206200000` (políticas restritivas) e `20261206210000` (limite de uso):

- `npx supabase db push --linked`.
- `npx supabase functions deploy muse-api --project-ref jnwtdsdaiericnqxhcdn`. `verify_jwt` fica desligado por `supabase/config.toml`, porque a autenticação é a chave da pessoa.
- Frontend com perfil `piloto` publicado no Cloudflare Pages `financeiro-homologacao`.
- Conferido no ar: `/health` responde 200; `/categories` e `/transactions` sem chave ou com chave inexistente respondem 401, e a chave inexistente chega ao banco pelo gate.

Para publicar de novo, repita os dois comandos do Supabase e o build com `VITE_FINANCEIRO_PROFILE=piloto`.

## O que ainda depende do proprietário

- **Revisão jurídica:** a Meta como destinatária e o texto da tela não passaram por revisão jurídica nem pela homologação do Gate B.
- **Teste no ambiente:** um lançamento de R$ 1,00, a repetição com a mesma `Idempotency-Key`, uma chamada sem chave (401) e uma com categoria inválida (400). Depois, corrija o lançamento de teste pelo próprio app.
