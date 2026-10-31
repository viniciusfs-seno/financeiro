# S4A-M1 — motor operacional de recorrências

**Entrega local M1 concluída para revisão, com ressalvas explícitas. Sem publicação.**

**Revisão posterior31/10:** a [auditoria independente](S4A_M1_AUDITORIA_INDEPENDENTE.md)
encontrou IA-M1-01/P2 em C04 multissegmento. Correção ef09da8 em nona migration
aditiva e três testes SQL preparados, sem instalação/execução por Docker
indisponível. Os gates de publicação abaixo descrevem o checkpoint anterior;
o parecer vigente é **NÃO RECOMENDÁVEL até validar a correção em PostgreSQL**.
Check/domínio180 e componentes63/tipagem web passaram na revisão, sem nova prova
SQL/API/Auth. Nenhuma das oito migrations anteriores foi reescrita.

Fechamento documental em **31/10/2026**. As validações abaixo ocorreram em
**29/10/2026**, sobre o código `6454f55`; a retomada não é uma nova execução
dessas suítes. Commits documentais posteriores preservam esse código e seus testes.

Base confirmada por fetch/ancestralidade: main/PR17
`4b6658263e8c97a15622bd3b7fa9f83380283bf1`. Branch nova
`feat/s4a-m1-motor-operacional`, criada diretamente da base. Autorização do
proprietário: macroentrega integrada de comandos, consultas, leitura financeira,
testes locais e commits; nenhuma publicação, frontend S4 ou S4-B.

Os87 cenários integrais A01–A87 permanecem **NE**. Evidência de domínio, SQL,
HTTP e concorrência é separada de experiência visual e homologação humana.
Os relatórios T1/T2 preservam resultados históricos, não comprovam esta árvore.

## Arquitetura implementada

Migrations novas, sem reescrever S0–S3 ou as duas T2 incorporadas:

| Migration | Responsabilidade |
| --- | --- |
| `20261029155328_s4a_m1_operational_foundation.sql` | JSON fechado, UUID/data civil, centavos/revisões textuais, Terms/Schedule/Override/OriginRef, normalização canônica e transporte recursivo |
| `20261029155959_s4a_m1_financial_read_model.sql` | Slot/condições aplicadas, configuração arquivada, fontes efetivas S1/S2/S3, E bruto/líquido/pendências e validade atual da prova LF-02 |
| `20261029161118_s4a_m1_operational_protocol.sql` | Descoberta completa autorizada, Expected/Review, locks financeiros compatíveis e aplicação privada de plano tipado exato |
| `20261029161222_s4a_m1_command_semantics.sql` | Pré-condições e proposta compartilhadas por prévia e execução, sem IDs novos na consulta |
| `20261029161343_s4a_m1_transactional_commands.sql` | Executor L00–L09,14 wrappers fixos, Q01, construção server-side de F13/evento/recibo e replay integral |
| `20261029161655_s4a_m1_operational_commit_guard.sql` | Validação operacional adicional no COMMIT: contexto/dia, dependências financeiras, recibo/IDs e LF-02/dispensa |
| `20261029161941_s4a_m1_authorized_queries.sql` | Q02/Q04/Q05/Q06 somente leitura, paginação e posição recomposta |
| `20261029162059_s4a_m1_calendar.sql` | Q03, universo virtual/materializado em conjuntos, fingerprint SHA-256, cursor e prova aritmética de vencidos externos |

F01–F13 continuam as mesmas13 tabelas. Não há coluna de E, saldo ou pagamento
S4, novo ledger, escritor financeiro chamado pelo motor, RRULE ou fatura
inventada. As funções financeiras existentes fornecem fatos, não autorização.

Dependências reais inspecionadas e preservadas:

| Fonte existente | Símbolo / utilização M1 |
| --- | --- |
| [S1-C operações](../supabase/migrations/20261015031000_s1c_personal_operations.sql) | private.personal_operation_space deriva contexto pronto; classify_personal_movement demonstra lock da partida de classificação, não da partida de ativo |
| [S1-D correções](../supabase/migrations/20261015050000_s1d_corrections.sql) | correct_personal_movement demonstra mutex por original; testes criam correção real, motor nunca chama o escritor |
| [S2 modelo](../supabase/migrations/20261016010000_s2_card_model.sql) | card_transactions, purchase_root_id e private.card_agenda; consulta expõe agenda existente, não cria outra |
| [S2 operações](../supabase/migrations/20261016011000_s2_card_operations.sql) | mutate_personal_card demonstra mutex do cartão e correções/refunds reais; usado somente nas fixtures/regressões financeiras |
| [S3 importação](../supabase/migrations/20261024061811_s3_imports.sql) | private.import_entry_effective/import_entry_lineage são referências de efetividade/descendência; confirmação/desfazer mantêm seus próprios contratos |
| [T2 infraestrutura](../supabase/migrations/20261028215315_s4a_recurrence_infrastructure.sql) e [guardas](../supabase/migrations/20261028215426_s4a_recurrence_guards.sql) | Estruturas F01–F13, imutabilidade, FKs, manifestação e conferência física exata; blobs incorporados não modificados |

## Contratos e transação

As assinaturas públicas seguem o catálogo
[C01–C14/Q01–Q06](S4_A_CONTRATOS_OPERACOES_PROPOSTOS.md). Comandos têm
`p_request_id uuid,p_expected jsonb,p_review jsonb` e parâmetros específicos
exatos, sem defaults/dispatcher genérico. Q01 retorna Review versão1 com
argumentos normalizados, Expected, contexto, dependências e `proposal` explícita
de condições/domínios protegidos e valores propostos. Sem gerar/reservar UUIDs.

Auth deriva espaço pronto e proprietário no servidor. Mesmo UUID/payload retorna
recibo original antes de CAS/elegibilidade mutável; divergência23505. Comando
novo exige Read Committed e recusa segundo comando distinto na mesma transação.
Autorização dos IDs precede o lock do pedido/replay.

Ordem real: pedido S4 → linha do contexto SHARE → cartões S2 ordenados →
originais bancários S1-D ordenados → partidas de classificação S1-C ordenadas →
mutex do espaço S4 → imagens/revisões S4. Não adquirir lock financeiro depois
do mutex S4. C0 inclui origens existentes, novas, substitutos e controles; C1 é
outra instrução SPI depois das esperas. Diferença exige nova revisão, sem buscar
lock tardio ou escolher descendente automaticamente. Dia financeiro usa também
`clock_timestamp` após espera e no COMMIT; replay não reexecuta a decisão.

O manifesto é construído somente por helper privado revogado ao cliente, com
imagens tipadas antes/depois e IDs gerados no servidor. A guarda física T2 continua
comparando o conjunto exato. A guarda operacional adicional usa o marcador
interno `M1-1` e recibo versão1; exige ambos juntos, não concede privilégio por
marcador. Fixtures físicas históricas T2 sem ambos não são comandos públicos.
Owner técnico mantém visão integral; JWT tardio não é autoridade da guarda.

Funções privadas não têm EXECUTE para PUBLIC/anon/authenticated/service_role;
wrappers públicos somente authenticated, com search_path vazio/objetos
qualificados e autorização explícita. As tabelas mantêm RLS/ACL T2 e nenhum
DML cliente. A classificação esperada dos notices de definer no advisor usa
nomes **e assinaturas exatas**, não exceção genérica por prefixo.

## Leitura, calendário e integração

Q02 ordena série por UUID e fixa revisão/contexto/filtro no cursor. Q05 ordena
eventos por revisão da série/ID; imagens incluem condições/versões auditadas e
referências imutáveis. Q06 retorna o recibo histórico, sem fingir replay ou
validade financeira atual. Q04 usa D atualmente aplicável, fatos até o corte e
aviso de revisões posteriores: posição recomposta, não reprodução bitemporal.

Q03 restringe espaço/série/data antes de expandir por ordinal. F06 suprime sua
virtual K mesmo quando foi movida para fora do intervalo nominal. Condições de
protegidas vêm da versão aplicada; DF-01 não muda K/segmento/direção. U inteiro
é avaliado antes de filtro financeiro/cursor. Slots virtuais não consultam ledger
por linha; origens financeiras só são avaliadas nas materializadas pertinentes.
Fingerprint SHA-256 de U é exigido para pending; all declara valores financeiros
vivos entre requisições, sem prometer snapshot multi-request. Janela90dias,
máximo12meses, páginas1–100/default50. Limite técnico50000 candidatos é orçamento
de avaliação: exceder ou timeout57014 **falha**, nunca entrega cobertura parcial
como completa. Vencidos externos usam subtração de faixas/pausas/protegidas e,
para resposta negativa, verificação de todas as protegidas pertinentes.

`coverage.interval_evaluation=complete` não encerra paginação: `page.has_more`
e `next_cursor` a distinguem. Indicador externo é reavaliado a cada consulta,
com contexto próprio; não é entrega das pendências externas nesta página.

S1-D/S3: efetividade e descendência derivadas dos helpers existentes, restringindo
banco a partida de ativo de income/expense. Claim/FITID não cria capacidade.
S2: compra, refund real, correção e pagamento de fatura permanecem distintos;
compra é consumo bruto, não caixa/fatura paga. LF-02 requer compra efetiva,
conjunto exato de refunds válidos integrais e confirmação explícita da obrigação;
perda posterior da prova gera revisão, não apaga recibo ou impede o escritor antigo.

## Falhas reproduzidas e corrigidas nesta implementação

| ID | Evidência | Correção localizada |
| --- | --- | --- |
| M1-01 P2 | Desenho inicial do adaptador usava a partida de ativo também no lock de classificação; inspeção de classify_personal_movement demonstrou chave diferente | Separar line_id de capacidade e classification_line_id; corridas reais com S1-C nas duas ordens |
| M1-02 P2 | Reutilizar origem liberada falhou na comparação exata de imagem, pois a representação de transporte tinha revisão textual | Relê imagem SQL tipada sob mutex antes de construir o plano; preservar transporte textual e guarda estrita |
| M1-03 P2 | Carga500 séries atingiu statement_timeout8s no calendário incremental | Geração/joins/agregação em conjuntos, E0 virtual sem consultas de evidência por linha; mesma fixture500 respondeu558/1817ms em90dias/12meses, ainda sujeito à repetição final |
| M1-04 P2 | Revisão identificou due_after do recibo ainda anterior em C06/C08 e soma de refund sobrescrevendo E agregado em C13 com várias fontes | Separar total devolvido por compra e E agregado; calcular D posterior por espécie, acrescentar regressões do resultado |
| M1-05 P3 | Lint SQL apontou inicializadores com cast implícito e funções JSON marcadas IMMUTABLE embora os builders PostgreSQL sejam STABLE | Tipos explícitos, remoção de variáveis não utilizadas e volatilidade compatível; lint sem warnings após ajuste |
| M1-06 P1 no desenvolvimento, não publicado | Com search_path incluindo private, regprocedure omitia o namespace e a classificação textual da assinatura podia conceder EXECUTE de helpers ao cliente | Decidir grant por pg_namespace.nspname, nunca pelo texto renderizado; teste reproduz o bloco antigo em transação revertida e comprova o novo; catálogo real e HTTP verificam ACL |
| M1-07 P2 | HTTP aceitou números como Money/Natural/motivo,1 como confirmação e timestamp truncado como data civil, por casts PostgREST anteriores ao corpo da RPC | Parâmetros escalares sensíveis passam como jsonb para validar o JSON original; cinco subcasos HTTP e recusas de corte relativo/timestamp em C03/Q03/Q04. Exceção material documentada no catálogo, sem mudar o JSON contratado |
| M1-08 P3, análise estática | Q03 ordenava o conjunto selecionado, mas a página e o jsonb_agg final dependiam da ordem incidental do scan; não houve falha observada de paginação | ORDER BY explícito também na página e no agregado, pela chave contratada; regressões de datas iguais, reagendamento e cursor repetidas |

Falhas de fixture não são defeitos financeiros: refund S2 exige descrição;
primeira observação de manual S3 usa link, não duplicate. Corrigidas as entradas
de teste, sem alterar contratos/writers antigos. Erros PL/pgSQL de aliases e
precedência encontrados no desenvolvimento foram corrigidos com a execução das
mesmas regressões, sem suprimir asserts ou elevar timeout.

## Evidências progressivas (não substituem rodada final)

Durante o desenvolvimento anterior aos commits operacionais:8 testes iniciais de normalização/adaptadores,
8 fluxos SQL de comandos/consultas,18 resultados HTTP incluindo subtestes e28
corridas controladas passaram antes dos últimos refinamentos de proposta/recibo.
Também passaram perda real de resposta HTTP após COMMIT,57014 real por espera,
40P01 do detector sob locks externos invertidos deliberadamente e40001 injetado
em trigger local. Este último comprova propagação/rollback/recuperação HTTP,
**não** uma anomalia espontânea de serialização no protocolo Read Committed.
As contagens progressivas não são somadas às da validação final abaixo.

Nenhum cliente faz retry automático, muda UUID após resultado incerto, segue
descendente, distribui pagamento de fatura ou cria movimentação para satisfazer
uma previsão. As fixtures técnicas de falha são removidas em finally e não
instalam endpoints/toggles de produção.

## Limites das provas

Meia-noite civil real não foi esperada; fuso/dia divergente é testado de forma
controlada, sem alegar prova de toda possibilidade temporal. Testes locais não
provam escala ilimitada, ausência universal de deadlocks ou experiência visual.
O indicador later_revisions de Q04 refere-se à trilha S4 posterior ao corte;
não afirma que nenhum registro financeiro foi cadastrado/corrigido depois dele.
Efetividade financeira é atual recomposta e os fatos são selecionados por data
efetiva. Não há reconstrução de todo conhecimento disponível em um instante passado.

Referências de implementação consultadas: [funções e privilégios Supabase](https://supabase.com/docs/guides/database/functions),
[snapshots/volatilidade PostgreSQL17](https://www.postgresql.org/docs/17/xfunc-volatility.html)
e [isolamento PostgreSQL17](https://www.postgresql.org/docs/17/transaction-iso.html).

## Catálogo efetivo e fronteiras

Todos os comandos usam o trio request/Expected/Review e retornam recibo versão1.
Os parâmetros completos, tipos SQL de fronteira e objetos JSON fechados estão no
[catálogo atualizado](S4_A_CONTRATOS_OPERACOES_PROPOSTOS.md); não existe dispatcher
público, construtor privilegiado público ou overload permissivo.

| ID | RPC pública | Efeito S4 |
| --- | --- | --- |
| C01 | create_personal_recurrence | Série/F03/F04/F05; sem materializar futuro |
| C02 | revise_personal_recurrence | Condições prospectivas livres; direção fixa; natureza DF-01 |
| C03 | replace_personal_recurrence_schedule | Fecha cauda livre e cria segmento; recusa atravessar protegidas |
| C04 | set_personal_recurrence_lifecycle | Pausa/retomada/cancelamento prospectivo |
| C05 | reschedule_personal_recurrence_occurrence | Data ajustada; K/nominal preservados |
| C06 | set_personal_recurrence_due | Confirma/revisa D positivo |
| C07 | waive_personal_recurrence_occurrence | Concessão integral explícita com E válido0 |
| C08 | rebate_personal_recurrence_due | Redução real e auditada de D, sem apagar E |
| C09 | reopen_personal_recurrence_occurrence | Mesma K; D positivo ou desconhecido; sem retomar série |
| C10 | allocate_personal_recurrence_evidence | Ocupação/capacidade N→1 e eventual confirmação explícita de D |
| C11 | release_personal_recurrence_evidence | Liberação histórica explícita, sem excluir fatos |
| C12 | rebind_personal_recurrence_evidence | Libera associação anterior e seleciona descendente legítimo atomicamente |
| C13 | close_personal_recurrence_by_refund | Prova real LF-02 e confirmação específica da obrigação |
| C14 | revise_personal_recurrence_occurrence_terms | Override permitido, sem direction/nature/D/K |
| Q01 | preview_personal_recurrence_command | Mesma decisão do executor, sem UUID definitivo/escrita |
| Q02 | get_personal_recurrence_series | Séries, versões/segmentos e configuração; cursor por UUID |
| Q03 | get_personal_recurrence_calendar | Universo por ajustada, cobertura/página/vencidos externos separados |
| Q04 | get_personal_recurrence_occurrence | V/D/E atual recomposto, prova/configuração/evidências e corte |
| Q05 | get_personal_recurrence_history | Série por series_revision; ocorrência por entity_revision; IDs de desempate |
| Q06 | get_personal_recurrence_receipt | Recibo histórico autorizado; não substitui replay nem consulta atual |

C12 aceita replaces_allocation_id nulo ou igual à associação anterior explícita;
outro ID recusa. LF-02 com alocação parcial não rateia refund: exige refund
integral real da compra e confirmação explícita de aplicabilidade à obrigação.
Sem essa prova/concessão não conclui. Liberar associação ou corrigir refund
invalida a conclusão atual. Uma **nova** dispensa C07 exige concessão própria e
E0; remove apenas o ponteiro atual de prova já inválida, preservando F11/evento.
Não converte estorno válido em dispensa. Retirada de fechamento LF-02 ainda válido
para inventar nova obrigação não é atalho C09/C14 e continua fora do catálogo.

## Recuperação comprovada e limites

| Falha | Resultado / UUID | Prova e limite |
| --- | --- | --- |
| Resposta perdida após COMMIT | Resultado inicialmente incerto; reenviar pedido/payload/UUID originais recupera mesmo recibo | Proxy local descarta resposta depois de HTTP200 upstream; uma série/evento/recibo |
| 40P01 | Transação vítima reverte; nenhuma troca automática de UUID | Detector real com dois clientes e locks externos deliberadamente invertidos; não reproduz deadlock natural do protocolo |
| 40001 | Erro propagado, rollback, revisão do estado antes de retry com UUID original se payload preservado | Erro injetado em constraint trigger local; não prova serialização espontânea em Read Committed |
| 57014 | Não assumir COMMIT por timeout de transporte; recuperar original; se erro SQL confirmado, rollback | HTTP real aguardando lock e limite SQL8s, nenhum efeito parcial |
| CAS/financeiro/contexto divergente | Recusa antes de DML; nova prévia/confirmação; novo UUID somente para novo pedido revisado | Corridas C0/C1 e Review adulterada |
| COMMIT diferido recusado | Não há sucesso, recibo ou efeito persistido | Falha induzida em cada C01–C14 por trigger técnica local, removida em finally |
| Payload divergente | Mesmo UUID recusa23505; nunca reinterpretar recibo antigo | HTTP dos14 comandos e replay antigo após alteração financeira |

## PG01–PG16 — alcance técnico

Os rótulos se sobrepõem: não somar grupos como testes independentes. Mecanismos
físicos T2 continuam cobertos pelos63 testes anteriores, incluídos na integral.

| Grupo | Evidência M1 | Limite residual |
| --- | --- | --- |
| PG01 | Locks/espera real S1-D e classificação; C06/C08 revalidam evidências já ligadas nas duas ordens | Não enumera todos os históricos/descendentes possíveis |
| PG02 | Mesma origem, mesma ocorrência, UUID igual/distinto; CAS e capacidade | Testes de duas conexões, não stress ilimitado |
| PG03 | Refund, correção de compra e pagamento S2 concorrentes com C10 | Não rateia pagamento por compra |
| PG04 | Undo S3 de criação nas duas ordens e observação manual desfeita | Reimportação/claims também na regressão S3; jornada visual S4 pendente |
| PG05 | C13×correção de refund nas duas ordens; prova atual invalidada | Aplicabilidade da concessão exige confirmação do proprietário |
| PG06 | JWT A/B/anon/inválido nos20 endpoints; ACL/DML privado e autorização antes de detalhes | Somente fixtures locais, sem serviço hospedado |
| PG07 | Protegidas/F05, C02/C03/C04/C05, cancelamento, dispensa e K | Parte das combinações civis extremas está no domínio T1 |
| PG08 | Excesso de capacidade recusado, ocupação exclusiva, liberação e substituição | Não representa distribuição N↔N |
| PG09 | C06/C08/C07×C10 nas duas ordens, E já vinculado e revisão adulterada | Sem prova de todos os interleavings de três ou mais pedidos |
| PG10 | LF-01 com D desconhecido, confirmação posterior e cancelamento concorrente | Não retoma série implicitamente |
| PG11 | Refund bruto/líquido, correção e várias compras/alocação parcial com prova integral | Devolução ambígua não recebe destinação inferida |
| PG12 | Rollback em cada comando HTTP, perda pós-COMMIT, replay divergente, segundo comando/isolamento recusados | 40001 injetado; 40P01 provocado fora da ordem suportada |
| PG13 | Plano/recibo fisicamente coerente adulterado recusa guarda operacional; JWT trocado antes do COMMIT | Falhas técnicas usam privilégios locais, não API de produção |
| PG14 | Contexto/fuso em duas ordens; arquivamento não neutraliza história | Meia-noite real e todas as corridas de arquivo não foram aguardadas/exauridas |
| PG15 | Cursor pending inclui evidência fora da página, ajustada externa, datas iguais, vencidos antigos | all é visão viva entre requisições; não snapshot exportado |
| PG16 | Carga limitada1/100/500, HTTP,12 origens/COMMIT, histórico e regressões antigas | Medição inicial, não benchmark completo de anos de evidências |

AT-01/AT-06 têm evidência operacional real nos cenários acima, além das fixtures
T2; não constituem prova universal de ausência de deadlock, autorização futura
de frontend ou desempenho de qualquer tamanho de plano. Risco P3 de crescimento
de manifesto/guardas/histórico permanece: a guarda compara conjuntos/imagens,
e o custo cresce com recursos e plano revisados; esta entrega mede planos limitados.

Matriz individual: [A01–A87](S4A_M1_MATRIZ_COBERTURA.md). Nenhuma linha foi
promovida a aceite integral. Frontend S4, revisão humana, mensagens e acessibilidade
da experiência de recorrências permanecem para a macroentrega visual.

## Validação final efetivamente executada

Ambiente protegido: projeto/container/label financeiro-s0-test, PostgreSQL17.11
em127.0.0.1:15422 e API15421. Shadow15420/Studio15423 permanecem configurados;
Studio é excluído pelo comando oficial de inicialização. Antes dos resets locais,
o preflight comprovou ausência de SQL ativo de terceiros e identidades somente
fictícias; nenhum destino remoto foi aceito. Foram instaladas **34 migrations**,
incluindo as oito novas, sem modificar as26 incorporadas.

Código final validado: **6454f55**, após a correção de datas e ORDER BY explícito.
Logs locais ignorados m1-*-6454f55.log datam de29/10, entre15:23 e15:43
(America/Fortaleza). Não são resultados do CI remoto. Rodadas anteriores332/332
e333/333 são históricas e não se somam à última. A última contém:

| Comando / inspeção | Resultado observado |
| --- | --- |
| npm run check | Lint + typecheck:domain +180/180 domínio, zero falhas/skips |
| npm run test:sql | Integração SQL S0 aprovada e transação de teste revertida |
| npm run test:db | **333/333**, zero falhas/skips;446124,9639ms no total, várias transações separadas |
| Recorte físico T2 dentro da integral |63/63 preservados, sem somar novamente |
| Recorte M1 dentro da integral |100 resultados novos, incluindo subtestes Node;36 corridas controladas |
| npm run db:lint | Aprovado, sem warnings SQL reportados |
| npm run db:advisors |98 achados, nenhum bloqueante; avisos esperados de definer autenticado classificados por assinatura exata |
| npm run web:typecheck | Aprovado |
| npm run web:test |63/63 em14 arquivos |
| npm run web:local:build | Tipagem/build aprovados; configuração pública presente e chave administrativa ausente no bundle |
| npm run web:e2e:auth | **120/120**, Chromium60/WebKit60,11,5min; last-run.status=passed, failedTests=[] |
| Catálogo real |13 tabelas/13 RLS;14 RPCs VOLATILE de comando e seis STABLE de consulta;44 funções privadas M1; nenhum overload público extra ou grant privado indevido |
| Owner técnico | postgres, rolsuper=false, rolbypassrls=true; autorização/ACL/guardas continuam necessárias |
| Limite autenticado | statement_timeout=8s, preservado |

A saída Auth contém um aviso npm de término do processo preview durante o
encerramento do WebServer, depois do último teste. O sumário Playwright e seu
last-run registram sucesso; não houve teste falho/cancelado nem timeout nessa
rodada. Não há correção causal nova do timeout WebKit ou ERR_NO_BUFFER_SPACE
históricos: continuam inconclusivos. Auth existente é regressão S0–S3, não UI S4.

Distribuição dos100 resultados M1, sem duplicar rótulos PG:

| Arquivo recurrence-*.test.mjs | Resultados |
| --- | --- |
| operation-contracts |5 |
| financial-adapters |3 |
| commands |8 |
| concurrency |36 |
| guard-adversarial |2 |
| http |18 |
| http-types |6, pai e cinco subcasos |
| read-invariants |16 |
| recovery |5 |
| scale |1 |

## Desempenho inicial observado em6454f55

Fixture mensal criada pelos comandos reais, não por cópia privilegiada de dados:

| Séries | Q03 SQL90dias | Q03 SQL12meses |
| --- | --- | --- |
|1 |48ms |46ms |
|100 |126ms |333ms |
|500 |409ms |1473ms |

Após12 protegidas,12 revisões de condições e cinco segmentos na série alterada:
Q03 HTTP/12meses **1613ms**, com universo avaliado e página100/has_more=true;
maior prévia+COMMIT C02 **189ms**. C10 HTTP com12 origens, plano29 linhas e
COMMIT: **374ms**. Histórico de cerca de30 eventos, página10: **52ms**.

EXPLAIN ANALYZE/BUFFERS do acesso direto à faixa de F06 mostrou Limit/Sort/Seq
Scan,11 linhas, um loop e três shared hits no scan;0,072ms. É uma tabela pequena
nessa fixture, não demonstra uso de índice nem o plano interno completo da função.
Não se adicionou índice artificial para alterar esse microplano. As consultas
restringem espaço/série/IDs antes de efetividade; virtuais não consultam o ledger
individualmente. Contagens e durações são observações locais, não SLA aprovado.

Permanecem sem benchmark completo:500 séries semanais na janela máxima, anos
de alocações/materializações, planos com100 ou mais origens (não há teto geral
contratado de100), profundidade
ilimitada de versões e impacto isolado de crescimento de outro espaço. O custo
de manifesto/guardas pode crescer com o plano; P3 de escala continua aberto.
O orçamento50000 e o timeout falham explicitamente, sem cobertura falsa.

## Git, preservação e encerramento

Commits locais operacionais, todos nesta mesma branch e descendentes da base:

- `6283080`: motor, adaptadores, protocolo, guardas e consultas; advisor por assinatura.
- `c1de956`: testes SQL/HTTP/concorrência/recuperação/carga.
- `8441355`: datas civis preservadas antes dos casts HTTP, com regressão.
- `6454f55`: ordenação explícita da página e agregado do calendário.

O fechamento documental reúne relatório, matriz, catálogo atualizado, estado,
índice e AGENTS. Delta integrado: oito migrations, dez arquivos de teste novos e
um helper de teste, ajuste estrito do advisor e seis arquivos documentais.
Não foram alterados writers, migrations antigas, módulos domínio T1, frontend,
dependências, lockfile, CI ou contratos financeiros S0–S3. A manutenção de portas
já estava na base PR17 e não foi reaplicada.

Na retomada31/10 o Docker Engine não respondia ao pipe local. Não se reiniciou
o Docker, resetou banco ou repetiu suítes só para fechar documentação. Também não
se afirma ter executado db:stop com sucesso nessa retomada: o Engine indisponível
impediu consultar/parar containers e reinspecionar volumes. Nenhum comando de
remoção de volume foi executado. Essa é uma limitação operacional atual, separada
das provas concluídas29/10. Antes de nova execução, confirmar novamente o alvo.

O E2E havia regravado45 capturas históricas; foram restaurados os bytes da base
dessas imagens, sem descartar outro trabalho. A conferência final comprovou as64
capturas rastreadas idênticas à base. Instrumentação auxiliar local
não integra o commit; logs sanitizados ficam ignorados como evidência local.

Verificações documentais de31/10: seis arquivos UTF-8 e referências locais
válidas, oito SQL UTF-8/LF sem BOM,87 IDs únicos na matriz e87 critérios NE
inalterados, blobs T2 idênticos, nenhum arquivo .supabase rastreado e diff sem
erros de whitespace. A branch T2 original continua em6163fae; somente a branch
M1 recebeu estes commits. A árvore deve estar limpa após o commit documental.

## Gates finais M1

| Gate | Parecer | Fundamentação / ressalva |
| --- | --- | --- |
| A — contratos C01–C14 | **APROVADO** |14 comandos reais, prévia, autorização, revisão, recibo, replay e rollback HTTP por comando; exceção material dos tipos documentada |
| B — consultas Q01–Q06 | **APROVADO COM RESSALVAS** |Seis consultas reais somente leitura, corte/cursor/cobertura exercitados; escala inicial delimitada, sem snapshot entre requisições em all |
| C — integridade financeira | **APROVADO COM RESSALVAS** |AT-01/AT-06 comprovados nos cenários operacionais descritos; sem writers antigos modificados ou autoridade financeira paralela; sem prova universal de interleavings/meia-noite/escala |
| D — regressões | **APROVADO** |180/333/63/120 aprovados e builds/lint/advisors; ocorrências históricas de navegador não foram declaradas corrigidas |
| E — preparação de PR | **APROVADO COM RESSALVAS** |Entrega integrada para revisão independente; riscos P3 e assinaturas precisam ser apreciados; Docker indisponível na retomada, sem nova execução31/10 |

Não resta decisão funcional nova necessária aos caminhos implementados. Nenhum
gate significa aceite integral S4-A, validação de produção ou autorização de
publicação. Não houve push, PR, merge, deploy, banco remoto, UI S4 ou S4-B.

Próximo checkpoint recomendado: revisão independente do diff consolidado e
autorização específica para publicar um Draft PR, mantendo as ressalvas acima.
A futura macroentrega visual consumirá estes20 endpoints e deverá tratar prévia,
resultado incerto/replay original, cursores inválidos, revisão e estados distintos;
acessibilidade, responsividade e homologação S4 continuam pendentes. Não iniciadas.
