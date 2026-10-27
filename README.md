# Financeiro

> Aplicativo pessoal de organização, planejamento e acompanhamento financeiro.
>
> **Estado atual:** S0 v0.2 aprovada, validada localmente e no CI e incorporada à
> `main` pelo PR #1. S1-A demonstrativa incorporada à `main` pelo PR #3,
> sem persistência financeira no frontend. Os PRs #4/#5 foram incorporados à `main`:
> S1-B com Auth por senha, onboarding e leitura mínima exclusivamente locais.
> Planejamento S1-C, base SQL C1 e C2 incorporados pelos PRs #6/#7/#8.
> S1 concluída e incorporada pelo PR #9 (`2789bdc`): lançamentos,
> histórico, categorias, correção auditável aprovada e Panorama por período.
> **S2 concluída e incorporada à `main` pelo PR #11**, merge `38845f1`:
> cartões, compras parceladas, faturas, pagamentos, estornos, correções e calendário.
> Correção Windows CRLF/LF incorporada; workflow #80 aprovado nos quatro jobs.
> **Não implantada, sem dados reais.** Veja os relatórios
> [S0](docs/RELATORIO_S0.md), [S1](docs/RELATORIO_S1.md), [S2](docs/RELATORIO_S2.md)
> e [manutenção pós-S2](docs/RELATORIO_MANUTENCAO_POS_S2.md).
>
> Manutenção incorporada pelo PR #12, merge `90af98e`. **S0–S3 concluídas e na
> `main`**. S3 incorporada em 27/10/2026 pelo [PR #13](https://github.com/viniciusfs-seno/financeiro/pull/13),
> merge `5631ee30479f39ba15363b5a22b1998b75082126`, head final `d12b30b`:
> OFX/CSV, reconciliação, regras pessoais e desfazer auditável. Cinco migrations S3;
> domínio 106/106, componentes 61/61, SQL/API 167/167 e Auth E2E 120/120 na validação
> final registrada; [CI #102 aprovado](https://github.com/viniciusfs-seno/financeiro/actions/runs/40573950866)
> nos quatro jobs e revisão automática final sem novos achados relevantes.
> [Relatório e riscos S3](docs/RELATORIO_S3.md); [contrato D1–D7 preservado](docs/S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md).
> **Homologação humana pendente.** [S4-A–F](docs/S4_PLANO_PRELIMINAR.md) é somente
> planejamento para discussão e aprovação, sem implementação autorizada.

## Comece por aqui

1. Leia [`docs/ESTADO_ATUAL.md`](docs/ESTADO_ATUAL.md) para separar o que existe no código do que está planejado.
2. Leia [`docs/GUIA_VSCODE_GIT_CODEX.md`](docs/GUIA_VSCODE_GIT_CODEX.md) para abrir no VS Code, versionar e configurar o Codex.
3. O **PRD, a arquitetura e o roadmap oficiais** estão em [`docs/specs/`](docs/specs/).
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
O reset apaga exclusivamente o banco descartável protegido pelos scripts.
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

Consulte [`docs/INDICE_DOCUMENTACAO.md`](docs/INDICE_DOCUMENTACAO.md). Os arquivos `docs/specs/01_*`, `02_*` e `03_*` têm precedência sobre resumos e exemplos, mas **o código e os testes mostram o estado real da implementação**, não o que já foi prometido.

## Próximo checkpoint

S0–S3 estão incorporadas à `main`; o PR #13 foi encerrado pelo merge
[`5631ee30479f39ba15363b5a22b1998b75082126`](https://github.com/viniciusfs-seno/financeiro/commit/5631ee30479f39ba15363b5a22b1998b75082126).
A manutenção pós-S2 também foi incorporada; seu histórico está no
[relatório próprio](docs/RELATORIO_MANUTENCAO_POS_S2.md).
Avaliar a experiência real pelo [checklist manual](docs/CHECKLIST_VALIDACAO_MANUAL.md),
sem considerar testes automatizados como aprovação humana.
O [guia local S2](docs/GUIA_USO_LOCAL_S2.md) descreve cartões, calendário e recuperação de
falhas. `/demo/*` permanece independente; `/app/*` nunca usa fixtures como fallback.
Para importar dados fictícios conforme D1–D7, consulte o
[guia local S3](docs/GUIA_USO_LOCAL_S3.md) e os resultados no
[relatório S3](docs/RELATORIO_S3.md). O próximo checkpoint é discutir o
[plano preliminar S4](docs/S4_PLANO_PRELIMINAR.md) e registrar as decisões P4-01–P4-12
antes de autorizar mudanças no banco ou frontend. S4 ainda não implementada.
Projetos hospedados, serviços pagos, implantação, uso com dados reais e
push/merge automático continuam sem autorização.
