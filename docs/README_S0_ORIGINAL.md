# Financeiro — implementação S0 (Fundação)

**Data:** 14/10/2026. **Estado:** fundação local testada; **não é um aplicativo pronto** e não está implantado.

A fonte de verdade de produto está em `docs/specs/` (PRD, arquitetura, roadmap v1.0).
`docs/DECISOES_S0.md` registra o que a implementação já faz e o que **ainda não** faz.

## O que contém

- `packages/domain/src/index.ts`: centavos inteiros, BRL, datas civis, divisão de parcelas,
  catálogo de eventos e lançamentos balanceados.
- `packages/domain/tests/financial.test.ts`: 8 testes usando a suíte nativa do Node 22;
  cobrem T01–T04 (domínio), T14, T11 (simulado) e entradas inválidas.
- `supabase/migrations/20261014190000_s0_foundation.sql`: SQL inicial com espaços
  pessoais, memberships, contas, diário imutável, RPC idempotente, saldos e RLS.
- `supabase/tests/01_s0_integration.sql`: cenários de banco T01, T03, T04, T10 e T11,
  incluindo A/B, anon, créditos, pagamentos e idempotência; **ainda não executados**.
- `.github/workflows/ci.yml`: validação automática do domínio em push/PR.
- `apps/web/`: reservado para React/Vite em S1, sem funcionalidade falsa.

## Executar o que já está validado

Requer Node >= 22.16; a suíte de testes não possui dependências externas.
A verificação adicional de tipos requer `tsc` 5.8+ instalado no PATH.

```sh
npm ci --ignore-scripts
npm test
# Opcional, com TypeScript instalado:
npm run check
```

O teste usa `node --experimental-strip-types` para não depender de instalar Vitest
no S0 sem rede. O `npm run typecheck:domain` usa `tsc` existente no ambiente. O CI executa `npm test`
sem depender de compilador global. Em S1, fixaremos o TypeScript como devDependency
com lockfile novo, permitindo compilar o frontend de forma reproduzível.

## Testar o banco (ainda pendente)

**Use apenas banco Supabase/Postgres de desenvolvimento, isolado e descartável.**
Aplique o arquivo da migration com a CLI oficial Supabase, após configurá-la, por exemplo
`supabase db reset` no projeto local. A migration foi versionada manualmente porque
não havia Supabase CLI disponível neste ambiente; ao inicializar um projeto oficial,
valide seu histórico (`supabase migration list`).

Em uma instância de teste contendo o schema `auth` Supabase, execute a suíte SQL
com `psql` conectado como administrador local:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/01_s0_integration.sql
```

A suíte inteira ocorre dentro de `BEGIN; ... ROLLBACK;`. Ela NÃO deve ser executada
num banco que contém dados de usuários reais. Não publique a migração sem corrigir
possíveis incompatibilidades identificadas por testes reais, advisors e revisão de RLS.

## Próximos passos

1. Conectar um ambiente Supabase de desenvolvimento, aplicar e verificar migração + RLS.
2. Fixar as dependências e lockfile da aplicação React/Vite para S1.
3. Implementar login com Google, criação do primeiro espaço e contas, postagens pela RPC.
4. Criar dashboard simples de saldos reais após testes SQL de isolamento concluídos.

**Chaves:** usar somente publishable key no browser, nunca `service_role` ou secret key.
Sem valores financeiros reais até passar na auditoria mínima de RLS e backup.
