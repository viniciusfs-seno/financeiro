# Financeiro

> Aplicativo pessoal de organização, planejamento e acompanhamento financeiro.
>
> **Estado atual:** S0 v0.2 aprovada, validada localmente e no CI e incorporada à
> `main` pelo PR #1. S1-A demonstrativa incorporada à `main` pelo PR #3,
> sem persistência financeira no frontend. **Não implantada, sem dados reais ou Auth.**
> Veja os relatórios [S0](docs/RELATORIO_S0.md) e [S1-A](docs/RELATORIO_S1_A.md).
> Próximo checkpoint: revisão do [contrato S1-B](docs/S1_B_CONTRATO_ONBOARDING.md)
> e do [plano detalhado](docs/S1_B_PLANO_IMPLEMENTACAO.md), ainda sem implementação autorizada.

## Comece por aqui

1. Leia [`docs/ESTADO_ATUAL.md`](docs/ESTADO_ATUAL.md) para separar o que existe no código do que está planejado.
2. Leia [`docs/GUIA_VSCODE_GIT_CODEX.md`](docs/GUIA_VSCODE_GIT_CODEX.md) para abrir no VS Code, versionar e configurar o Codex.
3. O **PRD, a arquitetura e o roadmap oficiais** estão em [`docs/specs/`](docs/specs/).
4. O Codex deve seguir [`AGENTS.md`](AGENTS.md) e consultar os documentos antes de qualquer implementação.

## Estrutura

```text
financeiro/
├── AGENTS.md                    # Contexto/instruções do Codex
├── apps/web/                   # React/Vite: interface demonstrativa S1-A
├── packages/domain/            # Biblioteca financeira TypeScript + testes
├── supabase/migrations/        # Fundação + correções incrementais validadas localmente
├── supabase/tests/             # SQL, RLS, RPC, concorrência e Auth/API locais
├── docs/specs/                 # Fonte de verdade: PRD, arquitetura, roadmap
├── docs/referencia/            # Versões consolidadas de documentação (DOCX/MD)
├── docs/DECISOES_S0.md         # Escolhas técnicas materializadas
├── docs/ESTADO_ATUAL.md        # O que existe / não existe
└── docs/GUIA_VSCODE_GIT_CODEX.md
```

## Pré-requisitos de desenvolvimento

- VS Code + Git
- Node.js **24.14.0** (`.nvmrc`) e npm, para reproduzir a validação
- Conta GitHub apenas quando for publicar o repositório
- Runtime compatível com Docker para a stack Supabase exclusivamente local

## Executar os testes locais

Dentro da pasta raiz `financeiro`:

```bash
npm ci --ignore-scripts
npm test
```

A verificação completa do domínio é `npm run check` (lint, tipagem e testes).
As ferramentas são dependências locais com versões fixadas.
Para explorar a interface demonstrativa, execute `npm run web:dev` e abra
`http://127.0.0.1:5173/app`. Nenhum banco ou configuração de credenciais é
necessário. Veja os [comandos e limites do frontend](apps/web/README.md).
`npm run check:all` inclui a regressão do domínio, tipagem, testes, build web e
E2E (instale antes os navegadores Playwright conforme o guia).

Para reproduzir também a validação PostgreSQL, execute `npm run verify:s0` e depois
`npm run db:stop`. **A validação reinicia e apaga o banco local descartável do projeto.**
Não aceita destinos remotos. Leia o [guia local](docs/AMBIENTE_LOCAL_S0.md) e os
[resultados e limites](docs/RELATORIO_S0.md).

## Segurança

- Nunca versionar `.env`, chaves privadas, tokens, extratos bancários reais ou dados de amigos.
- `.env.example` contém placeholders, não configurações reais.
- A migração inicial é para **ambiente de desenvolvimento isolado**; não aplicar em dados financeiros reais antes dos testes SQL/RLS e revisão de segurança.
- O escopo de produto é BRL/pt-BR inicialmente; sem serviços pagos na etapa inicial.

## Documentação

Consulte [`docs/INDICE_DOCUMENTACAO.md`](docs/INDICE_DOCUMENTACAO.md). Os arquivos `docs/specs/01_*`, `02_*` e `03_*` têm precedência sobre resumos e exemplos, mas **o código e os testes mostram o estado real da implementação**, não o que já foi prometido.

## Próximo checkpoint

Revisar e incorporar o PR #2 de documentação. Somente depois, implementar
**S1-A — Fundação Visual e Navegação** em branch própria criada da `main` atualizada,
com dados fictícios identificados e sem persistência financeira. Plano e limites:
[implementação S1](docs/S1_PLANO_IMPLEMENTACAO.md) e
[UX/design system](docs/S1_UX_E_DESIGN_SYSTEM.md).

Nenhum Auth/API, migration, categoria persistida ou compensação entra na S1-A.
Não fazer merge automático nem avançar para S1-B. Projetos hospedados, serviços
pagos, implantação e uso com dados reais continuam sem autorização.
