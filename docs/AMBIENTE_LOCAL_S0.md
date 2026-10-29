# Supabase local descartável — S0

**Manutenção autorizada de portas — 28/10/2026:** o Windows exclui ativamente
55355–55454. A configuração operacional passa a shadow15420, API15421,
PostgreSQL15422 e Studio15423, preservando projeto, volume e verificações de
destino. Studio continua omitido pelo harness, mas seu binding configurado também
fica fora da exclusão. Não mudar reservas globais nem aceitar URL remota por env.
Resultados e limites em [RELATORIO_PORTAS_LOCAIS.md](RELATORIO_PORTAS_LOCAIS.md).
Relatórios de execuções antigas mantêm as portas efetivamente utilizadas nelas.

Este procedimento opera somente no projeto local `financeiro-s0-test`. Não usa
Supabase hospedado, login na plataforma, link de projeto, deploy ou serviço pago.

## Ferramentas fixadas

- Node canônico `24.22.1 LTS` em `.nvmrc`; validação atual em
  [RELATORIO_MANUTENCAO_POS_S2.md](RELATORIO_MANUTENCAO_POS_S2.md).
  A validação histórica S0 usou Node `24.14.0` e npm `11.9.0`.
- Supabase CLI `2.121.0`, TypeScript `5.9.3`, pg `8.23.1`, ESLint `10.12.0`,
  @eslint/js `10.0.1` e typescript-eslint `8.71.2`, com versões exatas e lockfile.
- Runtime já existente utilizado: Rancher Desktop/rdctl `1.24.0`, Docker Engine
  `29.5.3`, cliente `29.6.2-rd`. Nenhum runtime de outro projeto foi alterado.
- A CLI fixa as imagens da stack; banco validado:
  `public.ecr.aws/supabase/postgres:17.11.0.004` (PostgreSQL `17.11`).
  Auth `v2.197.0`, PostgREST `v16.4`, Kong `2.8.1`.

Uma atualização dessas versões exige nova validação; não usar `latest` nos comandos
do projeto. Docker compatível precisa estar iniciado e com recursos para a stack.

## Reprodução

Na raiz do repositório, com a versão Node indicada:

```sh
npm ci --ignore-scripts
npm run verify:s0
npm run db:stop
```

`verify:s0` executa, sequencialmente:

1. `npm run check`: lint, tipagem e testes do domínio.
2. `npm run db:start`: inicia a stack local, omitindo credenciais da saída.
3. `npm run db:reset`: **apaga somente o banco local descartável deste projeto** e
   reaplica todas as migrations. Não executar simultaneamente aos testes.
4. `npm run test:sql`: suíte original via `psql` do container, com `ON_ERROR_STOP`.
5. `npm run test:db`: integração Node/Postgres e Auth/Data API locais.
6. `npm run db:lint`: verificação oficial PL/pgSQL em `public,private`, falhando
   inclusive por warnings.
7. `npm run db:advisors`: checks oficiais Splinter, com revisão das exceções abaixo.

A primeira inicialização baixa imagens e pode demorar vários minutos. Não iniciar
testes antes de o comando terminar. Não há dependência de `psql` global.
Os scripts conferem configuração, nome/rótulo do container e porta; não aceitam
`DATABASE_URL` nem parâmetros para trocar o banco por um destino remoto.

Portas reservadas: API `127.0.0.1:15421`, PostgreSQL `127.0.0.1:15422`, shadow
`15420`. A CLI pode publicar portas Docker em todas as interfaces: mantenha o
firewall local, não exponha essas portas por túnel/rede pública e pare a stack
após os testes. Credenciais locais de demonstração não são credenciais de produção.

## Dados e credenciais

- Todos os dados são sintéticos. A suíte SQL termina em `ROLLBACK`; os cenários
  concorrentes e HTTP conservam histórico sintético para respeitar a imutabilidade.
  O próximo reset local os remove.
- O teste HTTP cria usuários locais descartáveis em `example.invalid`, autentica
  sessões A/B e usa as credenciais administrativas apenas em memória no processo
  de teste. Nenhuma chave administrativa é enviada às chamadas financeiras de A/B.
- Não copiar saída de `supabase status`, tokens ou headers para relatórios.
- Não é necessário configurar `.env`, OAuth Google, conta Supabase ou cartão.
- `db:stop` para somente a stack deste projeto, conservando seus volumes locais.

## Checks oficiais de segurança

Splinter fixado no commit `fccca4b1c4d8b48b8ccd69bd6b30e84adcb92975`, obtido do
[repositório oficial](https://github.com/supabase/splinter).
SHA-256 do SQL: `d8d558baad3e03832e521c527907fa50a9a172fabd899dd0f5c2504a5a0e9349`.
O script baixa para cache ignorado `.supabase/checks/`, verifica o hash e configura
`pgrst.db_schemas` de acordo com os schemas expostos. Sem download/cache válido,
a execução falha: não há aprovação presumida.

Exceção de segurança deliberada: aviso
`authenticated_security_definer_function_executable` exclusivamente para
`public.post_financial_event` com a assinatura S0. A RPC necessita escrever no
diário sem conceder escrita direta aos clientes; verifica `auth.uid()` e o
proprietário, fixa `search_path`, valida contas/valores e possui testes de negação.
As funções privadas não podem ser executadas pelos papéis da API. Avisos para
outras funções ou novos erros de segurança não são aceitos automaticamente.

`unused_index` é informativo e depende do histórico de uso do banco descartável.
Não remover índices necessários às FKs por falta de uso em uma suíte pequena.
Checks locais de schema não incluem Health Advisor nem operação hospedada e não
substituem os testes funcionais, de RLS, RPC e concorrência.

## CI e limites

O workflow usa o mesmo Node, lockfile, CLI e comandos, com banco descartável no
runner e sem secrets Supabase. Não publica aplicação nem executa migrations remotas.
Uma execução no GitHub só poderá ser afirmada após o workflow realmente rodar;
testes locais não comprovam o estado do runner hospedado.

S0 não inclui backup/restauração operacional, privacidade/exclusão, faturas completas,
frontend ou uso com dados reais. Estes continuam nos marcos posteriores.

Referências: [CLI local](https://supabase.com/docs/guides/local-development/cli/getting-started),
[Advisors](https://supabase.com/docs/guides/observability/advisors).
