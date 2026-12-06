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
| `GET /categories` | Categorias (`name`, `type`) e contas (`name`, `default`) da pessoa, além de `read_movements`. Não traz valores nem saldos. |
| `POST /transactions` | Cria uma receita ou despesa. |
| `GET /transactions?from=YYYY-MM-DD&to=YYYY-MM-DD` | Lista os lançamentos de até 93 dias, no máximo 100. Só funciona se a pessoa ligou a leitura para aquela chave. |

Corpo de `POST /transactions`:

```json
{"amount": 45.00, "description": "Mercado", "category": "Alimentação", "date": "2026-12-06", "type": "expense", "account": "Carteira"}
```

- `amount`: valor em reais, maior que zero, com até 2 casas decimais. Pode ser número ou texto com ponto. A conversão para centavos é exata, sem ponto flutuante.
- `description`: texto de 1 a 200 caracteres.
- `category`: precisa ser uma categoria ativa do mesmo tipo do lançamento. A comparação ignora maiúsculas e acentos. A API nunca cria categoria nova.
- `type`: `expense` ou `income`.
- `date`: opcional. Se não vier, vale o dia de hoje no fuso do espaço. Datas futuras são recusadas.
- `account`: opcional. Se não vier, vale a conta padrão da chave. Só aceita contas manuais ativas; cartões não entram.
- Outros campos, como `payment_method`, são recusados com `field_unknown`. O Financeiro não tem esses campos.
- `Idempotency-Key`: opcional, com até 200 caracteres. Repetir a mesma chave com os mesmos dados devolve 200 e o mesmo `id`. Repetir com dados diferentes devolve 409.

Resposta 201: `id`, `type`, `amount`, `description`, `category`, `account`, `date`, `created_at`.

| Status | `error` |
| --- | --- |
| 400 | `missing_field`, `field_unknown`, `type_invalid`, `description_invalid`, `category_invalid` (com `valid`), `account_invalid` (com `valid`), `date_invalid`, `range_invalid`, `body_invalid`, `idempotency_key_invalid` |
| 401 | `unauthorized`: chave ausente, inválida ou revogada |
| 403 | `access_denied` (piloto suspenso, pessoa revogada ou não admitida), `reading_disabled` |
| 409 | `idempotency_conflict` |
| 422 | `amount_invalid`, `date_future`, `invalid_input` |
| 500 | `internal_error`, com mensagem genérica |

## Leitura dos lançamentos

A leitura vem desligada em toda chave nova. Para ligar, a pessoa abre a explicação na tela e marca "Li e entendo". A explicação diz o que passa a ser enviado, as vantagens e o que acontece depois. O banco registra a versão aceita (`leitura-v1`) e a data. Desligar impede novas leituras na hora, mas não apaga o que a Meta já recebeu. Se o texto da explicação mudar, crie uma nova versão em `MuseIntegration.tsx` e na função `set_integration_client_reading`.

## Dados e privacidade

- `private.integration_clients` guarda os metadados da chave e entra na exportação de dados pessoais.
- `private.integration_secrets` guarda só o hash. Fica fora da exportação, como as senhas provisórias, e nenhum papel de API lê essa tabela.
- A chave nunca é registrada em log. A resposta que mostra a chave vai com `Cache-Control: no-store`.

## Testes

- `supabase/tests/muse-integration.test.mjs` usa duas pessoas fictícias e cobre:
  - a ponte, chamada pelo Node contra o PostgREST e o banco locais;
  - autenticação, isolamento entre as duas pessoas, idempotência e conflito;
  - as recusas, que não gravam nada;
  - leitura com aceite;
  - piloto ativo sem admissão;
  - revogação;
  - permissões.
- `apps/web/src/features/integrations/MuseIntegration.test.tsx` cobre:
  - a chave mostrada uma vez;
  - a nova tentativa com o mesmo pedido;
  - a leitura que só liga depois da explicação e da confirmação.

## Publicação

Feita em 06/12/2026:

- `npx supabase db push --linked` aplicou só `20261206180000_muse_integration_local.sql`.
- `npx supabase functions deploy muse-api --project-ref jnwtdsdaiericnqxhcdn`. `verify_jwt` fica desligado por `supabase/config.toml`, porque a autenticação é a chave da pessoa.
- Frontend com perfil `piloto` publicado no Cloudflare Pages `financeiro-homologacao`.
- Conferido no ar: `/health` responde 200; `/categories` e `/transactions` sem chave ou com chave inexistente respondem 401, e a chave inexistente chega ao banco pelo gate.

Para publicar de novo, repita os dois comandos do Supabase e o build com `VITE_FINANCEIRO_PROFILE=piloto`.

## Antes de ligar o Muse de verdade

1. **Chave:** entre em https://financeiro.decifaz.com.br, abra **Ajustes → Muse no WhatsApp**, gere a chave e escolha a conta padrão.
2. **Privacidade:** registre na matriz OP-05 a Meta como destinatária dos dados que a pessoa envia pelo Muse. Revise o aviso de privacidade e a explicação de leitura (`leitura-v1`). Hoje o AGENTS.md proíbe terceiros sem autorização.
3. **Restauração (OP-02):** uma cópia de backup restaurada traz de volta chaves revogadas depois dela. Antes de reabrir uma restauração, revogue todas as chaves ou inclua as revogações de chave no registro independente de revogações.
4. **Limite de uso:** a função não limita a taxa de chamadas por chave. Avalie esse limite antes de abrir para outras pessoas.
5. **Teste no ambiente:** gere uma chave com dados fictícios e rode o mesmo roteiro do prompt do Muse: um lançamento de R$ 1,00, a repetição com a mesma `Idempotency-Key`, uma chamada sem chave (401) e uma com categoria inválida (400). Depois corrija o lançamento de teste pelo próprio app.
6. **Muse:** cadastre a URL base e a chave no fluxo seguro de credenciais do Muse. Nunca coloque a chave em mensagem ou no repositório.
