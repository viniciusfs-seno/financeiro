# Central de Contas — relatório da macroentrega em preparação

## Checkpoint pós-PR19 —02/11/2026

PR19 confirmado MERGED em22:31:16Z, merge
`c8f6b5963740dc03e910ba8ca270da38dd5f4132`; head M2 incorporado
`f108c74ea07e8e5c936a48c10271e230d67208b8`. Main local atualizada somente por
fast-forward. Nova branch `feat/s4a-central-contas` criada diretamente dessa
main; M1, M2 original e M2 integrada preservadas, sem rebase ou reescrita.

Inventário Git:36 migrations SQL, nenhuma nova ou modificada. Docker Engine
29.9.2 respondeu; nenhum container listado em docker ps -a; volume
`supabase_db_financeiro-s0-test` presente. Isso confirma presença do volume,
não inspeção/conteúdo de um banco ativo. Sem db:start/reset/migration/consulta
financeira nesta preparação. Portas operacionais15420–15423 preservadas.

Resultados remotos históricos do head M2 f108c74: CI pull_request41513149967
concluído com success; core/database/web/first-use aprovados.371 SQL/API,
120 componentes e152 Auth foram registrados no fechamento do PR19; não são
novas execuções desta branch. Codex concluiu sem novos achados naquele head.
Não atribuir esses testes ao merge c8f6b59 nem às funcionalidades futuras.

## Situação funcional

Contrato para deliberação:
[CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md).
Revisadas fontes FB-F06, roadmap pós-M1, relatórios/auditoria M2 e decisões
D17–D19, além de D13 no recorte de alertas. Os registros originais D01–D20
permanecem intactos/abertos. Escopo atual autoriza preparação e desenvolvimento
local, mas exige deliberação de regras financeiras/persistência indispensáveis.

Pacote proposto: D17-A avulsa independente expense/V/D/evidências; D18-A
identidades por fonte e visões separadas sem total heterogêneo; D19/D13-A
preferências persistentes, antecedência3dias, visto/adiamento/silêncio e retenção
mínima sem expurgo automático. Alternativas estão no contrato; não aprovadas
por inferência nem pelo merge da M2. Uma deliberação consolidada permite seguir
o desenvolvimento sem novos gates artificiais por função.

Fronteira técnica real: F08/F09 têm FKs para ocorrências M1. Uma segunda tabela
de origens isolada não comprova exclusividade global. Desenho aditivo deve
fechar concorrência avulsa×M1 sem mudar writers S0–S3 nem usar recorrência falsa.
Esta é dependência do novo desenho, não vulnerabilidade reproduzida da T2.

## Implementação e provas

Nenhuma funcionalidade nova, tabela, RPC, migração ou frontend foi implementado
neste checkpoint. Contrato novo, modelo físico, comandos/consultas, RLS/ACL,
replay, provas concorrentes e UX aguardarão a decisão funcional dependente.
CC01–CC09 são matriz de testes propostos, todos NE; não elevam os87 aceites
integrais S4-A a aprovados. Persistência financeira no navegador segue proibida.

Novas execuções desta preparação no código-base c8f6b59, sem alteração de código:
`npm run check` aprovado (lint, typecheck:domain e180/180 domínio),
`npm run web:typecheck` aprovado e `npm run web:test`120/120 em25 arquivos,
sem falhas/skips. Logs locais ignorados central-prep-check/typecheck/components.
UTF-8, referências locais e git diff --check conferidos antes dos commits.
Esses testes são regressão da base, não prova de avulsas/lembretes ainda inexistentes.

Sem execução nova de SQL/API, Auth, build autenticado ou advisors nesta preparação;
sem db:start/reset só para verificar documentação. O novo run41537965399 do merge
c8f6b59 estava in_progress na consulta; não foi tratado como aprovado. Os resultados
f108c74 citados acima continuam históricos e separados. Homologação humana,
aparelhos e leitores de tela reais continuam pendentes.

## Gates neste checkpoint

| Gate | Estado |
|---|---|
| Merge/base/branch | Confirmados em c8f6b59; originais preservadas |
| Contrato funcional novo | Aguardando deliberação D17/D18/D19/D13 |
| Infraestrutura/funcionalidades novas | Não implementadas; parte dependente suspensa |
| Regressões da macroentrega | Não executadas; ainda não há implementação |
| Preparação/publicação Draft | Não recomendável antes de contrato e provas; sem autorização de publicação |

Próximo checkpoint: deliberação do pacote funcional; depois domínio e desenho
aditivo compartilhado, backend, Central/lembretes, provas integradas e revisão,
na mesma branch. Sem projeção, metas, projetos/eventos, PWA ou canais externos.
Não publicar, criar PR, fazer merge/deploy ou usar banco hospedado.
