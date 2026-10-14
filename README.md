# Financeiro

> Aplicativo pessoal de organização, planejamento e acompanhamento financeiro.
>
> **Estado atual:** S0 v0.2, validada em Supabase local descartável, **não implantada**
> e **sem interface utilizável**. Veja o [relatório técnico](docs/RELATORIO_S0.md).

## Comece por aqui

1. Leia [`docs/ESTADO_ATUAL.md`](docs/ESTADO_ATUAL.md) para separar o que existe no código do que está planejado.
2. Leia [`docs/GUIA_VSCODE_GIT_CODEX.md`](docs/GUIA_VSCODE_GIT_CODEX.md) para abrir no VS Code, versionar e configurar o Codex.
3. O **PRD, a arquitetura e o roadmap oficiais** estão em [`docs/specs/`](docs/specs/).
4. O Codex deve seguir [`AGENTS.md`](AGENTS.md) e consultar os documentos antes de qualquer implementação.

## Estrutura

```text
financeiro/
├── AGENTS.md                    # Contexto/instruções do Codex
├── apps/web/                   # Reservado para frontend React/Vite (S1)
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
`npm run web:dev` **não funciona na S0**: a aplicação web ainda não existe.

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

Revisar as evidências para encerrar a S0. S1 depende de nova instrução; nenhum
projeto hospedado, implantação ou uso com dados reais está autorizado.
