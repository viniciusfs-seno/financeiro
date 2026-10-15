# S1-B — Autenticação e primeiro uso local

**Referência: 14/10/2026.** Implementação autorizada expressamente pelo proprietário
após revisão do contrato e plano S1-B. Branch `feat/s1-b-primeiro-uso`; base S1-A
`2bf63d7`, incluindo os documentos aprovados do PR #4. [PR #5](https://github.com/viniciusfs-seno/financeiro/pull/5)
encadeado ao #4, ainda sem merge automático. Nenhum projeto hospedado, serviço
pago, implantação ou dado financeiro real. S1-C não iniciada.

## Entrega

- Login local por senha com SDK `@supabase/supabase-js` 2.117.3, URLs locais
  validadas e recusa de chaves privilegiadas/configuração externa. Cadastro
  público bloqueado; usuários fictícios criados somente por ferramenta Node.
- Sessão SDK explícita em sessionStorage; sem cache financeiro, senhas, rascunhos
  ou UUID de operação persistidos pelo app. Canais SDK únicos evitam substituir
  a identidade de outra aba. Descarte cancela requisições e impede escritas de
  storage pela instância antiga, inclusive após refresh em andamento.
- Fluxo de primeiro uso com revisão, precisão BRL pelo domínio S0, fuso, data
  civil, UUID estável, bloqueio de envio simultâneo e reconciliação após resultado
  incerto. Campos não podem gerar outro pedido enquanto o resultado for incerto.
- Duas tabelas novas com RLS/grants mínimos, vínculo pessoal explícito e
  imutável; três contas técnicas protegidas contra alteração, arquivo e exclusão.
  Não há saldo materializado no payload auditável ou outra tabela.
- RPC atômica deriva identidade de `auth.uid()`, cria tudo ou reverte tudo.
  Abertura positiva reutiliza `post_financial_event`; zero não cria diário.
  Mesmo UUID/pedido recupera os IDs; divergência e novo UUID após conclusão
  não produzem outra abertura. Legado não é adotado automaticamente.
- Lock por proprietário compartilhado com INSERT S0 de espaço; autenticação
  ocorre antes de bloquear uma identidade apresentada pelo cliente. S0 continua
  permitindo espaços adicionais, sem substituir o vínculo pessoal concluído.
- RPCs invoker de contexto e snapshot: corte pelo dia civil do espaço no servidor,
  ativos incluindo arquivados, recibo derivado do diário, agregação `numeric` e
  cast textual antes de criar JSON. UI valida contrato e soma com `bigint`.
- `/demo/*` preserva a demonstração e não cria SDK/chama API. `/app/*` apresenta
  somente leitura autorizada, sem substituir erro por amostra ou zeros inventados.
  Panorama, Contas e Ajustes conectados; Movimentações e escrita ordinária ficam
  explicitamente para S1-C. Nenhuma categoria ou compensação implementada.

## Preservação da S0 e problemas corrigidos

Migrations anteriores, domínio e assinaturas das RPCs S0 não foram reescritos.
As sete tabelas agora são verificadas explicitamente no teste de catálogo,
mantendo todas as verificações anteriores de RLS, grants e search_path.

No Windows, a abertura paralela de conexões combinada com inspeções Docker
síncronas podia vencer o prazo de handshake antes de iniciar a corrida. A suíte
S0 agora abre cada conexão antes da fase concorrente, guarda todas para limpeza
e aguarda todos os resultados. **As oito operações continuam concorrentes e o
statement_timeout de 15s permanece.** Não foram relaxadas regras ou assertivas.

A configuração inicial desativava também o login de e-mail ao desligar
`auth.email.enable_signup`. Corrigido para manter o provedor e bloquear cadastro
na chave global; teste HTTP prova login administrativo permitido/signup negado.
O WebKit detectou contraste transitório em botões durante troca de tema: cor
explícita e ausência da transição nesses botões eliminaram o estado intermediário.
Uma rejeição explícita `22023`, acompanhada de contexto ainda `not_started`,
permite revisar os campos; falhas de rede continuam conservando o pedido sem
permitir outro UUID. O teste de expiração usa o vencimento efetivo da sessão,
com relógio instalado antes de carregar a aplicação e sem presumir uma hora fixa.

## Segurança e checks oficiais

`db:lint` aprovado. Splinter oficial fixado pelo commit/checksum S0 aprovado:
**5 achados**, nenhum bloqueante após revisão específica:

| Achado | Tratamento |
| --- | --- |
| 2 WARN `authenticated_security_definer_function_executable` | Apenas as assinaturas exatas de `post_financial_event` (S0) e `complete_personal_onboarding` (S1-B) |
| 3 INFO `unused_index` | `journal_entries_created_by_idx`, `personal_bootstraps_asset_idx`, `personal_bootstraps_space_user_idx`; mantidos como suporte às FKs/consultas, sem inferir utilidade pela amostra pequena |

A exceção nova é necessária para provisionar atomicamente sem dar escrita direta
nas tabelas de vínculo/mapeamento. A RPC não aceita proprietário, espaço ou contas
externas; usa `auth.uid()`, parâmetros validados, search_path vazio, ausência de
SQL dinâmico, lock próprio e diário S0. Anon não recebe EXECUTE; funções privadas
não são acessíveis pela API. A lista não aceita outras funções por nome genérico.
Os testes funcionais/de autorização continuam obrigatórios, além dos advisors.

## Verificações efetivamente executadas

| Comando | Resultado local |
| --- | --- |
| `npm run check` | Lint e tipagem do domínio aprovados; 11/11 testes |
| `npm run test:sql` | Integração S0 concluída com ROLLBACK |
| `npm run test:db` | 23/23 testes, zero skips; inclui S0 e S1-B |
| `npm run db:lint` | Aprovado |
| `npm run db:advisors` | Aprovado com os 5 achados revisados acima |
| `npm run web:typecheck` | Aprovado |
| `npm run web:test` | 15/15 testes em 4 arquivos |
| `npm run web:local:build` | Build aprovado; configuração pública presente e chave administrativa ausente dos assets |
| `npm run web:e2e:auth` | 18/18 testes aprovados em Chromium/WebKit; cinco viewports, temas, axe e ausência de overflow |
| E2E focado após ampliar clique duplo/contextos independentes | 4/4 aprovados nos dois navegadores |
| `npm run web:build` | Build demonstrativo sem configuração conectada aprovado |
| `npm run web:e2e` | 17 aprovados; 1 skip intencional de captura duplicada no WebKit; cenários funcionais executados nos dois navegadores |

O banco verifica RLS A/B/anon, grants, concorrência, rollback do vencedor,
INSERT legado em ambas as ordens, 13 pontos de falha injetados, integridade
diferida, replay após rename/archive, data de corte, fuso, zero e dinheiro exato.
HTTP real confirma o agregado **9900000000000001 centavos como string** e saldo
de abertura separado de receita. Usuários/valores são inteiramente sintéticos.
O E2E focado foi executado com `npm run web:e2e:auth -- --grep "COMMIT|abas A/B"`.
`npm run db:stop` concluiu com sucesso após os testes integrados, encerrando apenas
a stack deste projeto; o runtime global de containers foi preservado.

O [CI da implementação](https://github.com/viniciusfs-seno/financeiro/actions/runs/38660445710),
no SHA `054aed5eb9069672dd494983cb69ea364725d6d5`, aprovou os quatro jobs
`core`, `database`, `web` e `first-use`. As ampliações posteriores de teste
(clique duplo/contexto independente) e a documentação final têm execuções próprias
nos [checks do PR #5](https://github.com/viniciusfs-seno/financeiro/pull/5/checks).
Não confundir execução anterior com aprovação de outro SHA. `git diff --check`
e verificação de 51 links locais aprovados; capturas históricas S1-A permaneceram
inalteradas após a regressão demonstrativa.

## Critérios de aceite e evidência

| Critério do plano aprovado | Evidência |
| --- | --- |
| Sessão obrigatória e isolamento | SQL/RLS/grants e HTTP A/B/anon; rotas protegidas nos dois navegadores |
| Onboarding tudo ou nada | Falhas injetadas nos 13 estágios e restrições diferidas; nenhuma sobra parcial |
| Abertura sem receita; zero sem diário | SQL compara saldo/contas income e ausência de cabeçalhos/linhas para zero |
| Reentrada/retry/concorrência sem duplicar | Testes SQL com locks observados, chaves iguais/distintas, rollback, INSERT legado e recuperação pós-COMMIT em navegador |
| Contas técnicas estáveis e ocultas | Imutabilidade/mapeamento/grants testados; snapshot retorna somente ativos |
| Precisão e corte civil | SQL + HTTP + navegador: 9900000000000001 centavos, fuso, arquivadas e futuro excluído |
| Nenhuma amostra/cache financeiro na sessão | API indisponível mostra erro; storage só Auth; demonstração sem requisições; resposta tardia A descartada após login B |
| Regressão S0/web e checks oficiais | Comandos/resultados desta seção; CI precisa corresponder ao SHA avaliado |
| Limite de escopo e autorização | Somente ambiente local e S1-B; nenhuma implantação, recurso pago, merge ou avanço para S1-C |

Os critérios técnicos da S1-B foram atendidos no ambiente local e a implementação
está pronta para revisão. Encerramento formal depende da revisão do proprietário,
checks aprovados no HEAD e incorporação dos PRs; não houve merge automático.
Leitor de tela humano e aparelhos físicos permanecem como validação adicional
pendente, sem alegação de execução. Não autoriza uso real ou encerra a S1 inteira.

## Decisões visuais e capturas controladas

Mantidos azul-petróleo, fundo neutro, superfícies claras, tipografia do sistema,
temas semânticos e navegação lateral/inferior S1-A. Login tem contexto acolhedor
e formulário simples; onboarding mostra revisão explícita antes da única escrita.
Panorama privilegia o saldo realizado e sua data/fuso, com recibo de abertura;
nenhum gráfico ou cartão fictício entra na sessão conectada. Botões têm tamanho
de toque e nome acessível, foco acompanha a navegação e valores podem ser ocultados.

| Tela | Desktop | Celular |
| --- | --- | --- |
| Entrar | [1440px](evidencias/s1-b/entrar-1440.png) | [390px](evidencias/s1-b/entrar-390.png) |
| Primeiro uso | [1440px](evidencias/s1-b/onboarding-1440.png) | [390px](evidencias/s1-b/onboarding-390.png) |
| Panorama | [1440px](evidencias/s1-b/panorama-1440.png) | [390px](evidencias/s1-b/panorama-390.png) |
| Contas | [1440px](evidencias/s1-b/contas-1440.png) | [390px](evidencias/s1-b/contas-390.png) |
| Panorama escuro | [1440px](evidencias/s1-b/panorama-escuro-1440.png) | [390px](evidencias/s1-b/panorama-escuro-390.png) |

Capturas Chromium sem credenciais preenchidas; WebKit é verificado funcionalmente.
Suíte Auth sem trace, vídeo, storageState ou screenshot automático de falha.
O CI mantém `core`, `database`, `web` e acrescenta `first-use` isolado. Publica
somente as capturas controladas da S1-B; não publica os resultados brutos de Auth.

## Limitações e operação

- [AMBIENTE_LOCAL_S1_B.md](AMBIENTE_LOCAL_S1_B.md) descreve reprodução, usuários,
  builds distintos e encerramento. Ferramenta interativa de senha exige TTY;
  os E2E exercitam a criação administrativa pela fixture, sem senha em argumentos.
- SessionStorage é sensível a XSS e pode ser restaurado pelo navegador. Saída
  limpa a aba imediatamente e tenta revogar a sessão com prazo limitado; offline
  não garante revogação no servidor. Access tokens emitidos podem valer até vencer.
  Sem logout global ou sincronização de sessão entre dispositivos/abas.
- Avaliação humana com leitor de tela, aparelhos físicos, produção/carga e
  restauração operacional não realizadas. Axe e viewports automatizados não
  provam essas características. Não autorizado uso com dados reais.
- Legado precisa de decisão técnica separada; nenhum reparo/migração automática.
  Compensação auditável continua dependente de aprovação específica em S1-D.
- Aprovação humana e merge são do proprietário. O PR #4 documental ainda precisa
  ser incorporado; após isso, revisar a base do PR #5 para `main` e os checks do SHA.
  Não avançar automaticamente para S1-C.
