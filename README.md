# Financeiro

> Aplicativo pessoal de organização, planejamento e acompanhamento financeiro.
>
> **Estado verificado em 11/11/2026:** S0–S3, M1/M2, Central de Contas e M3–M5
> incorporadas. A `main` está em `72b4f5b0c79324115e2ab04c4806bc2c9d074c52`
> após o PR #24, com **61 migrations**. O [CI pós-merge](https://github.com/viniciusfs-seno/financeiro/actions/runs/42989364694)
> concluiu os quatro jobs com sucesso, incluindo 214/214 Auth Chromium/WebKit.
> **Gate A — APROVADO COM RESSALVAS**, limitado à fundação técnica.
> A intermitência C06 continua sem causa demonstrada, acompanhada na
> [issue #25 aberta](https://github.com/viniciusfs-seno/financeiro/issues/25).
> **Sem implantação, beta ou autorização para dados reais.** Gates B e C bloqueados.
> Funcionalidades, evidências e limites estão no [estado atual](docs/ESTADO_ATUAL.md).

## Comece por aqui

1. Leia [`docs/ESTADO_ATUAL.md`](docs/ESTADO_ATUAL.md) para separar o que existe no código do que está planejado.
2. Leia [`docs/GUIA_VSCODE_GIT_CODEX.md`](docs/GUIA_VSCODE_GIT_CODEX.md) para abrir no VS Code, versionar e configurar o Codex.
3. O **PRD, a arquitetura e o roadmap originais** estão em [`docs/specs/`](docs/specs/); leia-os junto aos contratos aprovados posteriores indicados no índice.
4. O Codex deve seguir [`AGENTS.md`](AGENTS.md) e consultar os documentos antes de qualquer implementação.

## Estrutura

```text
financeiro/
├── AGENTS.md                    # Contexto/instruções do Codex
├── apps/web/                   # React/Vite: demonstração e aplicação local separadas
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
- Node.js **24.22.1 LTS** (`.nvmrc`) e npm, para reproduzir a validação
- Conta GitHub apenas quando for publicar o repositório
- Runtime compatível com Docker para a stack Supabase exclusivamente local

Selecione o Node definido em `.nvmrc` no terminal antes dos comandos npm;
o arquivo não substitui automaticamente uma instalação global existente.
Confira `node --version` (`v24.22.1`) e `node -p process.versions.undici` (`7.30.1`).

## Executar os testes locais

Dentro da pasta raiz `financeiro`:

```bash
npm ci --ignore-scripts
npm test
```

A verificação completa do domínio é `npm run check` (lint, tipagem e testes).
As ferramentas são dependências locais com versões fixadas.
Para explorar a interface demonstrativa, execute `npm run web:dev` e abra
`http://127.0.0.1:5173/demo`. Nenhum banco ou configuração de credenciais é
necessário. Veja os [comandos e limites do frontend](apps/web/README.md).
`npm run check:all` inclui a regressão do domínio, tipagem, testes, build web e
E2E (instale antes os navegadores Playwright conforme o guia).

Para o primeiro uso conectado local: `npm run db:start`, `npm run db:reset`,
`npm run local:user -- pessoa@example.invalid` (senha interativa oculta),
`npm run web:local`. Abra `/entrar`; use somente informações fictícias.
O reset apaga o banco local: execute-o somente após comprovar o destino
descartável e a ausência de dados a preservar. Não reinicie volumes preservados
para consultar ou atualizar documentação.
Instruções completas e testes integrados em [AMBIENTE_LOCAL_S1_B.md](docs/AMBIENTE_LOCAL_S1_B.md).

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

Consulte [`docs/INDICE_DOCUMENTACAO.md`](docs/INDICE_DOCUMENTACAO.md). PRD,
arquitetura e roadmap v1.0 preservam a visão original; contratos e decisões
aprovados posteriores especificam os recortes implementados. Propostas antigas
não são novas autorizações. Código, testes e evidências vinculadas a um SHA
demonstram implementação, sem substituir homologação humana ou operacional.

## Próximo checkpoint

Preparar a homologação operacional conforme o [plano OP-01–OP-06 e Gates B/C](docs/S5_INFRA_PRIVACIDADE_E_DECISOES.md).
O plano não autoriza implementação operacional, serviços externos ou convites.
Publicação documental e merge exigem autorizações específicas; nesta rodada,
somente a publicação de um PR Draft documental está autorizada, sem merge.
O [plano de homologação](docs/S5_CRITERIOS_E_HOMOLOGACAO.md) distingue automação
sintética de validação humana em dispositivos reais. O orçamento geral por
categoria/rollover e B13/B14/B15 continuam no backlog, separados desses bloqueios.
`/demo/*` permanece independente; `/app/*` nunca usa fixtures como fallback.
