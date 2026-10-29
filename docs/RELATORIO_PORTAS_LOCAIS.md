# Manutenção coordenada das portas do Supabase local

28/10/2026. Branch `fix/local-supabase-ports`, da main sincronizada
`f60a03eccecd332cf1f1266c95d5d8a2ff790215`. Autorização expressa para manutenção
local, regressões, commits e transporte posterior por cherry-pick para T2.
Sem push/PR/merge/deploy ou alteração financeira. Nenhuma migration S4 faz
parte desta branch de manutenção.

## Motivo, alcance e segurança

A faixa55355–55454 permanece excluída no Windows em IPv4/IPv6. A única
reinicialização do Docker autorizada na rodada anterior não a liberou.
Revalidadas as quatro portas15420–15423 antes da edição: sem exclusões em
ambas famílias e sem listeners. Nenhuma configuração global foi alterada.

| Serviço | Porta anterior | Porta atual |
| --- | --- | --- |
| Shadow |55420 |15420 |
| API |55421 |15421 |
| PostgreSQL |55422 |15422 |
| Studio |55423 |15423 |

Studio permanece excluído pelo script oficial de testes. Seu binding configurado
também foi remapeado para que uma inicialização futura não carregue porta
conhecidamente bloqueada. Não se habilitou Studio nem alteraram outras portas.
Vite5173, preview4173 e redirects Auth correspondentes permanecem iguais.

Preservados: project_id `financeiro-s0-test`, container
`supabase_db_financeiro-s0-test`, label `com.supabase.cli.project`, volume
existente, conexão PostgreSQL127.0.0.1 e binding exato15422 nas interfaces locais
já aceitas, whitelist API127.0.0.1/localhost:15421 e chaves públicas somente no
browser. Nenhuma origem remota, porta/env arbitrários ou fallback para porta
antiga. `DATABASE_URL` não fornece o destino da conexão protegida.

`validateLocalContainer` foi extraída do mesmo `connect` para testar metadados
inválidos sem criar banco arbitrário. O `connect` real continua executando a
validação antes de abrir PostgreSQL. Três testes unitários complementares cobrem
identidade, porta antiga/arbitrária, binding ausente e interface remota; não
simulam prova financeira, RLS ou transação. Teste web recusa explicitamente a
porta antiga e conserva os demais negativos de URL/chave.

## Arquivos e dependências

Alterações executáveis limitadas a config.toml, local-db.mjs, local-auth.mjs,
teste HTTP S0, allowlist/teste Auth local, contador API do E2E first-use e o novo
`supabase/tests/local-target.test.mjs`. Guias locais atualizados. Migrations,
RPCs, ledger, dependências e lockfile não alterados. Relatórios históricos
preservam as portas usadas nas execuções originais.

Workflows CI usam os mesmos scripts, sem portas literais: nenhuma alteração
necessária. local-web/local-user/check-local-bundle e HTTP S1–S3 herdam a
configuração protegida; build antigo deve ser recompilado. Nenhum `.env` ou
arquivo de credenciais criado, nenhum segredo incluído em relatório ou commit.

## Alvo comprovado e execução

Docker Desktop Engine29.9.2; Node canônico24.22.1; CLI fixa2.121.0;
PostgreSQL17.11. Antes: árvore limpa e nenhum container. Volume com label do
projeto preservado. A stack iniciou com API publicada15421 e DB15422.
`connect` validou identidade e binding reais antes da inspeção e do reset.
Havia128 usuários sem e-mail externo a example.invalid,128 espaços e4422
entradas de fixtures do histórico de testes, nenhuma outra sessão SQL ativa.
Alvo local descartável confirmado; executado reset protegido autorizado.

| Validação | Resultado local nesta branch |
| --- | --- |
| Instalação/reset protegido S0–S3 | Aprovado;24 migrations anteriores, nenhuma S4 |
| SQL original S0 | Aprovado, termina em ROLLBACK |
| SQL/API completo |170/170, zero falhas/skips;167 anteriores +3 novos de metadata;173s |
| SQL lint | Aprovado |
| Advisors oficiais |43 achados, nenhum bloqueante segundo as exceções estritas já revisadas; nenhuma exceção nova |
| `npm run check` | Aprovado;180/180 domínio, lint e tipagem |
| Web typecheck / componentes | Aprovados;61/61 componentes |
| Build autenticado / verificação do bundle | Aprovados; configuração pública nova, chave administrativa ausente |
| E2E Auth integral Chromium/WebKit |119/120 em10,9min;1 timeout WebKit, zero skips; execução não aprovada |
| Diagnóstico isolado do caso WebKit |1/1, teste6,4s / execução8,7s; sem mudanças; não substitui a execução integral nem resolve a causa |

Os testes SQL/API incluem concorrência real, RLS A/B/anônimo, COMMIT, replay,
correções/cartões/claims, lotes HTTP500, desfazer500 e histórico progressivo.
Não se alteraram timeouts/asserts para obter aprovação.64 capturas históricas
foram preservadas a partir dos bytes do commit-base limpo e restauradas após os
testes; nenhuma imagem regenerada integra o commit de manutenção.

## Falha observada e limite do diagnóstico

Na execução integral, o teste WebKit
`apps/web/e2e-auth/s1.spec.ts:118` — “compensação e substituto, correção sucessiva
e saldos históricos auditáveis” — excedeu90000ms na chamada `confirm` da linha123.
O ponto de espera foi `s1.spec.ts:44`, clique em “Conferir registros”, depois de
“Registro confirmado.”. O log do locator registrou o botão desabilitado; o
snapshot final inspecionado mostrava o botão disponível. Não foi determinada
a transição exata que deixou de completar durante a espera. Chromium passou60/60;
WebKit59/60. A interface/fluxo de correção não foram alterados pela manutenção.

Inspeção somente leitura de `OperationDialog.tsx`: botão depende de
`busy || !dismiss`; dismiss vem de timer500ms após recibo, busy só é removido
após a tentativa de atualização de leitura. Portanto o locator não identifica,
sozinho, qual condição/espera foi responsável. Não alterar o componente ou o
teste financeiro para transformar essa hipótese em correção de portas.

Na amostragem durante a espera não havia consulta SQL ativa: seis sessões idle
ClientRead, uma idle Extension e um processo de extensão sem state. CPU instantânea
do DB0,08%, PostgREST0,07%, Auth0,01%, Kong8,86%; memória DB186,8MiB em15,56GiB.
Essas amostras não são diagnóstico contínuo nem provam ausência de evento anterior.
Nenhum57014 foi observado no log E2E; isso não prova causa de browser, rede ou SQL.
Não se habilitaram traces/headers/logs de payloads para investigar.

O [relatório histórico S3](RELATORIO_S3.md#webkit-e-perfis-finais-o-que-não-foi-declarado-resolvido)
também registra espera em “Conferir registros” no WebKit, em outro cenário
(cards.spec.ts:101). Semelhança do sintoma não demonstra mesma causa nem permite
descartar a falha atual como irrelevante.

Após terminar a suíte, uma execução isolada do mesmo caso/projeto foi usada
**somente para diagnóstico**, sem mudar código, asserts ou timeout. Passou em6,4s.
O resultado integral permanece119/120. Causa ainda inconclusiva; não somar o
reteste para anunciar120/120 nem afirmar que o problema antigo de WebKit foi
resolvido. Log integral e log isolado ficam ignorados em `.supabase/ports-auth.log`
e `.supabase/ports-webkit-isolated.log`, fora do commit; não publicar artefatos Auth.

Uma investigação posterior poderá observar de forma redigida a atualização de
leitura e estados busy/dismiss/recibo, sem tokens ou dados financeiros, preservando
os90s e todas as asserções. Mudança de frontend financeiro ou alteração do helper
para mitigar a falha exige avaliar escopo e evidência antes de implementar.
Não há prova de que a mudança de portas causou ou resolveu essa intermitência.

## Gate e encerramento desta execução

**Gate manutenção: BLOQUEADA para aceite/transporte**, apesar de remapeamento,
SQL/API e componentes aprovados. Falta validação integral E2E satisfatória ou
resolução fundamentada da falha observada. Nenhum cherry-pick executado.

**Gate T2: INCOMPLETA, não retomada nesta rodada.** A branch
`feat/s4a-t2-integridade` permanece em `7f7603ac689e3981cadbef7c3882beeb7c42b858`,
com as duas migrations e relatório WIP preservados. Não trazer esse relatório
ou migrations para a branch de manutenção. Instalações S4:0; PG06/12/13 novos
não executados. AT-01/AT-06 e os87 aceites integrais continuam pendentes.

`npm run db:stop` passou após a execução isolada. Stack parada, volume preservado,
sem remoção de dados/volumes pelo encerramento; reset anterior foi o reset local
descartável explicitamente autorizado e comprovado. Artefatos de teste não
integram o Git. Sem push/PR/merge/deploy ou alteração de Windows.

Próximo checkpoint: investigar a falha WebKit dentro de escopo técnico aprovado,
manter esta falha registrada e obter validação integral satisfatória antes de
transportar a manutenção e retomar T2. Não repetir suites apenas até obter verde.

## Reversão e fronteiras

Parar somente a stack identificada, preservar volume/project_id e aplicar patch
inverso revisado do commit de manutenção. Não usar reset/clean Git ou purge.
Reverter arquivos não libera portas antigas no Windows; pode restaurar o bloqueio.
Reset do banco nunca é mecanismo de rollback de portas. Sem mudanças em contratos
S0–S3. Aprovação desta manutenção não prova AT-01/AT-06 nem autoriza T3.
