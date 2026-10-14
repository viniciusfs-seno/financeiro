# Financeiro

> Aplicativo pessoal de organização, planejamento e acompanhamento financeiro.> **Estado atual:** S0 (fundação técnica), **não implantado** e **sem interface utilizável**.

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
├── supabase/migrations/        # Migração SQL inicial (não validada em banco real)
├── supabase/tests/             # Integração PostgreSQL (não executada)
├── docs/specs/                 # Fonte de verdade: PRD, arquitetura, roadmap
├── docs/referencia/            # Versões consolidadas de documentação (DOCX/MD)
├── docs/DECISOES_S0.md         # Escolhas técnicas materializadas
├── docs/ESTADO_ATUAL.md        # O que existe / não existe
└── docs/GUIA_VSCODE_GIT_CODEX.md
```

## Pré-requisitos de desenvolvimento

- VS Code + Git
- Node.js **>=22.16** e npm (para os testes da fundação)
- Conta GitHub apenas quando for publicar o repositório
- Conta Supabase somente ao executar e verificar a migração em banco de desenvolvimento

## Executar os testes locais

Dentro da pasta raiz `financeiro`:

```bash
npm ci --ignore-scripts
npm test
```

A verificação `npm run typecheck:domain` requer `tsc` >=5.8 no PATH por enquanto; a dependência local ainda será fixada na S1. `npm run web:dev` **não funciona na S0**: a aplicação web ainda não existe.

Resultado conhecido: **8/8 testes de domínio passando**; tipagem verificada no ambiente de criação. **Testes SQL/RLS pendentes.** Leia [`docs/ESTADO_ATUAL.md`](docs/ESTADO_ATUAL.md).

## Segurança

- Nunca versionar `.env`, chaves privadas, tokens, extratos bancários reais ou dados de amigos.
- `.env.example` contém placeholders, não configurações reais.
- A migração inicial é para **ambiente de desenvolvimento isolado**; não aplicar em dados financeiros reais antes dos testes SQL/RLS e revisão de segurança.
- O escopo de produto é BRL/pt-BR inicialmente; sem serviços pagos na etapa inicial.

## Documentação

Consulte [`docs/INDICE_DOCUMENTACAO.md`](docs/INDICE_DOCUMENTACAO.md). Os arquivos `docs/specs/01_*`, `02_*` e `03_*` têm precedência sobre resumos e exemplos, mas **o código e os testes mostram o estado real da implementação**, não o que já foi prometido.

## Próximo checkpoint

Validar a migração e a suíte SQL/RLS no Supabase/PostgreSQL **local ou de desenvolvimento**, corrigir incompatibilidades, registrar os resultados e então abrir a primeira fatia S1 (login, contas, lançamento e dashboard mínimos).
