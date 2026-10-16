# Entrega consolidada S1 — primeira jornada financeira local

**Encerramento:** incorporada pelo proprietário no
[PR #9](https://github.com/viniciusfs-seno/financeiro/pull/9), merge `2789bdc`,
em 15/10/2026. O [CI final da revisão `ed2325c`](https://github.com/viniciusfs-seno/financeiro/actions/runs/38801868889)
aprovou os quatro jobs: banco 51/51, E2E Auth 54/54, domínio 11/11 e componentes
40/40; demo 17 aprovados e uma captura duplicada intencionalmente pulada.
Os resultados e instruções de revisão abaixo preservam o histórico da entrega.
S2 está apenas em planejamento; encerramento da S1 não autoriza beta ou dados reais.

Referência: 15/10/2026. Branch `feat/s1-conclusao`, criada da `main` após o
merge do PR #8 (`501d229`). O proprietário autorizou concluir a S1 sem novos
checkpoints por subdivisão e aprovou explicitamente o
[contrato S1-D](S1_D_CONTRATO_COMPENSACAO.md). Não houve merge automático,
deploy, projeto hospedado, serviço pago ou avanço para S2.

**Resultado:** implementação da S1 local pronta para revisão no
[PR #9](https://github.com/viniciusfs-seno/financeiro/pull/9). O
[CI da implementação `68c8d1d`](https://github.com/viniciusfs-seno/financeiro/actions/runs/38760297475)
aprovou os quatro jobs, incluindo 54/54 E2E Auth. Este relatório e as capturas
são a consolidação documental posterior; conferir também os checks do SHA atual
do PR antes de incorporar. Não há autorização para beta ou S2.

## Complemento da revisão P2 do PR #9 — partidas do substituto

O apontamento identificou que `require_correction_integrity` comparava metadados,
soma positiva e um ativo, sem conferir integralmente a postagem do substituto.
A S0 já recusava a linha negativa extra desbalanceada no COMMIT; portanto esse
exemplo não atravessava todas as proteções existentes. A guarda da correção,
porém, aceitava o caso isoladamente e uma abertura substituta balanceada com
contrapartida patrimonial diferente da técnica esperada.

A migration aditiva `20261015053000_s1d_replacement_integrity.sql` substitui
somente a função privada, conservando triggers, permissões e assinaturas RPC.
Passa a exigir exatamente duas partidas, soma zero, valores/sinais exatos e
contas derivadas do payload canônico: ativo, destino da transferência ou conta
técnica de patrimônio/receita/despesa. As migrations anteriores permanecem intactas.

Dois testes de reprodução falharam como esperado antes da correção. Os três
novos testes passaram depois: guarda isolada após recibo já validado; contas
indevidas nas quatro naturezas; e rollback real no COMMIT da abertura adulterada,
preservando original e saldo, sem fatos/recibo parciais. Receita e despesa
continuam também protegidas pela classificação C1, sem desativar guards nos testes.
Validação local desta revisão: **51/51 testes de banco passaram**, sem skips
(307,29 s); `npm run check` aprovado com 11/11 no domínio, lint e tipagem;
integração SQL S0 e `db:lint` aprovados. Splinter oficial: 17 achados visíveis,
nenhum bloqueante, sem ampliar exceções de segurança. A aprovação do SHA desta
revisão deve ser conferida nos [checks do PR #9](https://github.com/viniciusfs-seno/financeiro/pull/9/checks).
Sem alteração de frontend; suas suítes permanecem integrais no CI. Os resultados
e SHAs anteriores abaixo são checkpoints históricos da entrega inicial.

## Implementação

- Leituras exatas e autorizadas: view `personal_movement_facts` invoker,
  listagem por cursor ligado a espaço/filtros, detalhe com todas as partidas,
  categorias e trilha de classificação paginadas. Datas e busca são validadas
  no banco; busca é substring literal, não interpretação de `%`/`_`.
- UI conectada de receita, despesa à vista e transferência, histórico/filtros,
  detalhe, categorias opcionais e reclassificação com motivo e revisão otimista.
  Catálogo sem seed obrigatório, arquivamento preservando referências.
- `correct_personal_movement`: original imutável, inversão exata na data
  original, cancelamento ou substituto atômico, motivo/autor/data UTC, uma
  correção por original e cadeia de substitutos auditável. Abertura substituta
  mantém o ativo; zero não gera lançamento. Compensação não é reembolso.
- `personal_corrections` consolida os vínculos auditáveis e o recibo dedicado
  em um registro imutável, em vez de duplicar os mesmos dados em duas tabelas.
  Guarda diferida verifica o vínculo, as partidas inversas e o substituto até
  o COMMIT. Não há DML direto para o cliente. Reversal sem vínculo é recusada.
- Natureza `reversal` reservada à correção. A RPC S0 conserva assinatura e
  seis naturezas originais; migrations anteriores e domínio não foram reescritos.
- Resumo por período calculado no banco: saldo antes/inclusive até a data,
  receitas e despesas à vista líquidas das respectivas compensações. Abertura,
  transferência e pagamento de fatura não viram nova receita/despesa. Agregados
  são texto antes de entrar no JSON, inclusive acima do limite seguro de Number.
- Recuperação comum às novas escritas: pedido em memória com UUID estável,
  barreira síncrona de envio, timeout e cancelamento de consultas. Recibo isolado
  não prova igualdade: exige replay com comparação integral do payload no banco.
  Conflito é terminal; gravação confirmada com falha de consulta repete só leitura.

Migrations aditivas: `20261015040000`, `20261015050000`, `20261015051000` e
`20261015052000`. `service_role` continua restrita às fixtures Node locais,
fora do bundle. Leitura usa invoker; somente a orquestração crítica é definer
com `search_path` vazio, identidade e espaço pronto autorizados antes de locks.

## Decisões visuais

Mantidos azul-petróleo, fundos suaves, tipografia, temas, privacidade, navegação
lateral desktop e inferior mobile da S1-A. Formulários e revisões usam o mesmo
vocabulário e componentes acessíveis. Diálogos ficam em tela inteira no celular;
valores ocultos também na revisão. Identificadores e partidas ficam em detalhes
expansíveis. Datas e referências aparecem junto dos saldos, sem projeções falsas.
O Panorama destaca dinheiro atual e dá contexto separado ao período consultado.

Capturas controladas, somente fixtures e sem credenciais:

| Tela | Desktop | Celular |
|---|---|---|
| Panorama | [1440](evidencias/s1/panorama-1440.png) | [390](evidencias/s1/panorama-390.png) |
| Panorama escuro | [1440](evidencias/s1/panorama-escuro-1440.png) | [390](evidencias/s1/panorama-escuro-390.png) |
| Movimentações | [1440](evidencias/s1/movimentacoes-1440.png) | [390](evidencias/s1/movimentacoes-390.png) |
| Contas | [1440](evidencias/s1/contas-1440.png) | [390](evidencias/s1/contas-390.png) |
| Ajustes | [1440](evidencias/s1/ajustes-1440.png) | [390](evidencias/s1/ajustes-390.png) |
| Revisão de lançamento | [1440](evidencias/s1/revisao-1440.png) | [390](evidencias/s1/revisao-390.png) |
| Categoria e trilha | [1440](evidencias/s1/classificacao-1440.png) | [390](evidencias/s1/classificacao-390.png) |
| Categorias | [1440](evidencias/s1/categorias-1440.png) | [390](evidencias/s1/categorias-390.png) |
| Revisão de correção | [1440](evidencias/s1/correcao-1440.png) | [390](evidencias/s1/correcao-390.png) |

## Validação efetivamente executada

O CI conserva os quatro jobs `core`, `database`, `web` e `first-use`, todos
aprovados no checkpoint da implementação acima. Resultados finais:

| Verificação | Local Windows | CI Linux |
|---|---|---|
| Domínio, lint e tipos | 11/11 e checks aprovados | Aprovado |
| SQL S0 | Aprovado, transação revertida | Aprovado |
| Banco/RLS/RPC/concorrência | 48/48; conta arquivada ampliada e repetida isoladamente 1/1 | 48/48 |
| Supabase lint / Splinter | Aprovados; 16 achados visíveis, nenhum bloqueante | Aprovados; avisos intencionais restritos por assinatura |
| Tipagem web e componentes | 40/40; tipagem aprovada | 40/40 e tipagem aprovada |
| Build integrado / inspeção do bundle | Aprovados; admin ausente | Aprovados |
| Build independente | Aprovado | Aprovado |
| Demonstração E2E | 17 aprovados + 1 skip intencional; 6,8 min | 17 aprovados + 1 skip intencional |
| Auth E2E | 14/14 novas jornadas + cenário WebKit corrigido 1/1 | Suíte completa 54/54; 5,6 min |

O skip é apenas a captura duplicada no WebKit; seus testes funcionais continuam
ativos. A stack local foi encerrada com `npm run db:stop` após a validação.
O registro abaixo preserva falhas e correções; tentativas não são somadas para
declarar uma rodada completa aprovada.

- Primeira rodada Chromium nova: 3/6 passaram; três timeouts no localizador
  implícito de select. Corrigida a consulta pelo papel/nome acessível. Nova
  rodada: **6/6 passaram**, com despesa/receita/transferência, categoria/CAS,
  compensação/cadeia, resposta perdida e autorização HTTP A/B/anon.
- Banco durante desenvolvimento: leitura/correção passaram após corrigir
  ambiguidade de alias SQL e a própria fixture de contagem entre savepoints.
  A regressão completa final foi repetida, conforme a tabela acima.
- Unitários antes das duas novas verificações do diálogo: 38/38 passaram.
  Duas tentativas de reexecução foram interrompidas enquanto o runner demorava
  a iniciar; não são resultados aprovados. A rodada final com um worker terminou:
  **40/40 passaram**, oito arquivos, em 151,64 s. Nenhum timeout foi ampliado.
- Build integrado e inspeção do bundle foram repetidos após os ajustes finais
  de layout e revisão; build independente também aprovado, sem novas dependências.
- `npm run check`: **11/11 testes de domínio**, lint e tipagem aprovados.
  `npm run test:sql`: integração S0 aprovada e revertida pela própria transação.
  `db:lint`: aprovado. Splinter oficial: **16 achados, nenhum bloqueante**.
  A nova exceção intencional é somente a assinatura exata de
  `correct_personal_movement(uuid,uuid,text,jsonb)`, com autorização A/B/anon,
  imutabilidade e atomicidade comprovadas; demais achados continuam visíveis.
- Primeira regressão DB completa: **47/48**, única falha na expectativa do
  catálogo que ainda não listava `personal_corrections`. Lista atualizada e
  invariantes ampliadas para RLS e leituras invoker; teste isolado **1/1 passou**.
  O job `database` do [CI inicial](https://github.com/viniciusfs-seno/financeiro/actions/runs/38757823831)
  passou a regressão completa de 48, SQL, lint e advisors.
  Reexecução local final: **48/48 passaram**, sem skips, em 286,05 s.
  Depois foi ampliada a asserção de cancelamento em conta arquivada: neutralizar
  original permitido, substituto novo recusado; cenário isolado **1/1 passou**.
- O mesmo CI inicial encontrou contraste transitório no botão primário ao trocar
  o tema no WebKit. Removida a interpolação do fundo para que texto e fundo mudem
  juntos. Auth inicial: 50/54, com quatro falhas de contraste no mesmo botão na
  troca de tema; demonstração inicial: 16 aprovados, uma falha e um skip intencional
  de captura duplicada. O teste axe foi mantido. A revisão de correção passou a mostrar
  todas as contas, descrição e categoria do substituto antes da confirmação.
- A tentativa local completa Auth foi interrompida após 14 cenários aprovados
  para reconstruir o bundle com esses últimos ajustes; não é uma rodada 54/54.
  A suíte completa foi aprovada no CI, e as novas jornadas foram repetidas
  localmente contra o build final. A tentativa interrompida não é aprovação total.
  Reexecução final das novas jornadas: **14/14 passaram**, Chromium + WebKit,
  em 6,8 min. Inclui paginação de 31 registros, filtro vazio versus falha de rede,
  temas e axe, 360/390/1440 px, quatro telas, precisão, replay e correção sucessiva.
- CI seguinte: `core`, `database` e `web` aprovados; Auth **53/54**. O teste
  WebKit que mede API na demonstração começou a contar enquanto as duas consultas
  independentes do novo Panorama conectado ainda iniciavam. A pré-condição foi
  corrigida para aguardar resumo e histórico recente antes de medir a navegação
  à demonstração. A exigência de **zero chamadas de API** foi preservada.
  Reexecução local WebKit desse cenário: **1/1 passou**, em 36,9 s incluindo
  inicialização; isolamento A/B, falha de rede e ausência de API na demo preservados.

## Matriz de aceite

| Critério | Resultado objetivo |
|---|---|
| Primeira jornada | Atendido: E2E nos dois motores; abertura 1.000, despesa 35 → 965, transferência conserva total e receita separada |
| Precisão e corte | Atendido: banco e domínio cobrem texto exato, agregados além de Number seguro, datas civis e corte inclusivo |
| Correção | Atendido: original preservado, inversão exata, substituto/recibo atômicos, cancelamento, cadeia e conta arquivada comprovados |
| Idempotência | Atendido: payload/UUID repetem resultado; divergência falha; resposta perdida exige replay e não duplica |
| Segurança | Atendido no ambiente local: SQL/HTTP A/B/anon, RLS, invoker nas leituras, RPC restrita e admin ausente do bundle |
| Concorrência | Atendido: disputas reais, vencedor que reverte, CAS, rollback no COMMIT e regressão integral S0/C1 |
| UX | Atendido na automação: consulta/rede/conflito, teclado, axe, claro/escuro e mobile/desktop; validação humana continua pendente |
| Regressão final | Atendido no checkpoint `68c8d1d`: quatro jobs aprovados; conferir também o SHA atual do PR #9 antes de incorporar |

**Avaliação:** critérios técnicos da S1 local atendidos. A entrega está pronta
para encerramento após a revisão e incorporação manual pelo proprietário.
Isso não encerra M5/beta, não habilita dados reais e não inicia S2.

## Limites e pendências

- Ambiente exclusivamente local e descartável; não usar com dados financeiros reais.
- S1 não cobre cartões/faturas/calendário S2, projeções, importadores ou gamificação.
- Google OAuth, recuperação por e-mail, offline e operação entre dispositivos
  permanecem futuros; senha local é o desvio de sequência aprovado.
- Sem beta: exportação/exclusão, privacidade e backup/restauração operacionais
  precisam de trabalho próprio e autorização de ambiente.
- Axe e emulação não substituem leitor de tela humano ou aparelhos físicos.
- Paginação é consulta ao vivo; alterações entre páginas podem exigir atualizar.
  Não há promessa de snapshot histórico navegável nem saldo calculado por páginas.
- Categorias são classificação corrente com trilha, sem gráficos por categoria
  ou split. Correções históricas recompõem o período original, não versões de
  relatórios como eram conhecidas em cada momento.

## Referências de segurança

Revisadas as orientações oficiais de
[views invoker no PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createview.html)
e [privilégios/search_path de funções Supabase](https://supabase.com/docs/guides/database/functions).
O Splinter oficial é complementar aos testes; a exceção de definer é restrita
à assinatura exata da RPC revisada, nunca a uma classe inteira de avisos.

Reprodução e uso: [GUIA_USO_LOCAL_S1.md](GUIA_USO_LOCAL_S1.md).
