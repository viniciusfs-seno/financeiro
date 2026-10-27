# S3 — Histórico da preparação anterior à aprovação

24/10/2026. **S3 em planejamento; não implementada e não concluída.**
Checkpoint financeiro solicitado pelo proprietário pendente. Próxima autorização
necessária: decisões D1–D7 no [contrato proposto](S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md).

## Estado inicial verificado

Árvore limpa em `main`, `90af98efccb27c520a8ec6bddf3a3a6753f7c9d0`, sincronizada
com `origin/main`. `git fetch origin` e `git pull --ff-only` concluídos; main já
atualizada. O merge contém S2 e os cinco commits de manutenção, preservados.
Branch nova `feat/s3-importacao-extratos` criada dessa base antes das alterações.
O PR #12 foi informado pelo proprietário como incorporado; o merge e seus pais
foram conferidos no Git. Checks hospedados não foram reexecutados nesta preparação.

Documentos obrigatórios lidos: AGENTS, README, estado, decisões S0, três specs,
contratos S1-D/S2 e relatórios S2/manutenção. Inspecionados domínio, Auth/contexto,
postagem/classificação/compensação S1, mutação/guarda S2, RLS/grants, testes
SQL/API, navegação, histórico, categorias, componentes e scripts de ambiente.
Guias locais S0/S1-B consultados. Código real e lacunas no [plano](S3_PLANO_IMPLEMENTACAO.md).

## Ambiente e verificações desta preparação

| Verificação | Resultado efetivamente observado |
| --- | --- |
| Node portátil oficial local | 24.22.1, undici integrado 7.30.1 |
| `.nvmrc` | 24.22.1, preservado |
| Docker Engine | Servidor acessível, versão 29.9.2 |
| Stack | Nenhum container ativo com rótulo `financeiro-s0-test` |
| Guardas locais | `scripts/local-db.mjs`: nome/rótulo, porta 55422 e config fixa; sem URL remota configurável |
| Supabase CLI | Versão fixada 2.121.0 no package/lock; inicialização não executada nesta preparação documental |
| Referências externas | Índice oficial OFX/FDX e RFC 4180 consultados; changelog Supabase recente consultado |
| `npm run check` no Node 24.22.1 | Aprovado: ESLint, tipagem do domínio e 19/19 testes existentes, sem skips |
| `git diff --check` | Aprovado nesta preparação |

A primeira URL antiga do índice OFX retornou 404; localizada a página oficial
atual, registrada no plano. Changelog Markdown não foi legível pela ferramenta web;
consulta HTTP local de leitura funcionou. Nada disso prova compatibilidade de parser.
Perfis OFX/CSV continuam propostas, sem banco real homologado.

## Entregas desta preparação

- Plano técnico consolidado S3-A–D, integração à base real, formatos candidatos,
  limites, segurança, UX, arquitetura e sequência de testes.
- Contrato D1–D7 com recomendações, alternativas e riscos: operações permitidas,
  datas/vínculos, identidade, atomicidade, desfazer, persistência e regras pessoais.
- Matriz de aceite com cenários válidos, ambíguos, adversariais e concorrentes.
- Instruções de agentes/estado/índice atualizadas para a autorização S3 vigente,
  preservando resultados e relatórios anteriores.

## Testes e funcionalidades ainda pendentes

Nenhum parser, migration, tabela, RPC ou tela S3 foi implementado nesta preparação.
Nenhum contrato S0–S2, dependência, lockfile ou evidência histórica foi modificado.
Guia prático e capturas S3 serão produzidos após jornada real implementada.
O arquivo não é recibo de aprovação financeira nem de aceite de funcionalidade.

Instalação npm, web:typecheck, web:test, web:build, db:start/reset,
test:sql, test:db, db:lint/advisors, web:e2e, web:local:build e web:e2e:auth
**não executados nesta preparação documental**. Serão executados após implementação
com resultados próprios, conforme [matriz](S3_CRITERIOS_ACEITE.md). Não transportar
os números históricos da manutenção como resultados S3. Stack permaneceu parada;
não houve necessidade de executar db:stop sem container ativo.

## Próximo passo e limites

Apresentar contrato consolidado e obter aprovação explícita D1–D7, inclusive o
recorte de criação e igualdade de datas. Depois executar a implementação completa
e a validação integral, sem novos checkpoints por subdivisão técnica. Mudanças
financeiras adicionais continuam sujeitas à decisão do proprietário.
Sem push, merge, deploy, projeto hospedado, migration remota, dados reais ou S4.
