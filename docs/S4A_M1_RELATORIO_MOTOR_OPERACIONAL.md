# S4A-M1 — motor operacional de recorrências

## Checkpoint posterior — P2 C13 do PR18,02/11/2026

[Correção e reprodução](S4A_M1_CORRECAO_C13_PR18.md): código1d581c6 acrescenta
igualdade de conjuntos completos de alocações históricas/correntes à validação
LF-02. Baseline real7/10, três conclusões indevidas closed_by_refund após C11;
12/12 regressões específicas depois da migration aditiva20261102091247. São36
migrations instaladas, sem editar as35 anteriores. SQL/API367/367 (355+12),180
domínio,63 componentes e build/tipagens/bundle/lint aprovados; advisors97 sem
bloqueantes. Auth120/120 aprovado; publicação/revisão estão discriminadas no relatório
da correção e no PR18. Não reatribuir provas antigas ao SHA corrigido.

M2b89ba0c e seus15 commits preservados; futura integração parte da main contendo
esta correção, sem duplicar migrations.87 aceites integrais NE, AT-01/AT-06/P3
com limites explícitos. Sem merge/auto-merge, deploy, banco remoto ou produto futuro.
Os checkpoints abaixo, incluindo estado de publicação e billing, são históricos.

**Entrega local M1 concluída para revisão, com ressalvas explícitas. Sem publicação.**

**Checkpoint vigente31/10:** ver a seção “Recuperação, C04 e fechamento integral”
ao final, que separa as novas execuções das evidências históricas abaixo.

**Histórico da revisão posterior31/10:** a [auditoria independente](S4A_M1_AUDITORIA_INDEPENDENTE.md)
encontrou IA-M1-01/P2 em C04 multissegmento. Correção ef09da8 em nona migration
aditiva e três testes SQL preparados, sem instalação/execução por Docker
indisponível. Os gates de publicação abaixo descrevem o checkpoint anterior;
o parecer daquele momento era **NÃO RECOMENDÁVEL até validar a correção em PostgreSQL**.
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
| `20261031192559_s4a_m1_cancel_segment_cut.sql` | Complemento31/10: IA-M1-01, corte C04 reinicializado por segmento e independente da ordem UUID; instalação e22 regressões comprovadas no fechamento |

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

## Gates históricos M1 — anteriores à revisão e recuperação C04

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

## Recuperação, C04 e fechamento integral —31/10/2026

Base após novo fetch: origin/main
`4b6658263e8c97a15622bd3b7fa9f83380283bf1`, ancestral da branch M1.
HEAD recebido: `195dd1a1961cc4861339c3dc735cdc65cbedffe2`, árvore limpa.
**Código/testes validados nesta rodada:**
`04c694124a2841afcfad71e2c3792163498466bd`. Mudanças posteriores deste checkpoint
são somente documentais; não se atribuem execuções antigas ao novo HEAD documental.

### Recuperação e instalação

Docker Desktop estava fechado, Engine/pipe indisponível e WSL sem distribuições
em execução. Uma única **inicialização normal**, via comando oficial
`docker desktop start --timeout 60`, recuperou o Engine29.9.2. Não houve restart,
remoção de volume, mudança de portas ou alteração global de rede/WSL/Windows.
Somente os quatro containers Financeiro retomaram; nenhuma outra stack apareceu.

`npm run db:start` e connect verificaram o projeto `financeiro-s0-test`,
container `supabase_db_financeiro-s0-test`, label correspondente, host127.0.0.1,
DB15422 e API15421. Shadow15420 e Studio15423 permanecem configurados; o script
oficial exclui Studio da stack mínima. Volume dedicado preservado. Antes do reset:
nenhum cliente ativo concorrente, todos os usuários exclusivamente fictícios e
inventário conhecido de34 migrations. O destino era o banco descartável previsto.

**IA-M1-01 reproduzido no banco antigo:**1/3 testes passou e dois recusaram COMMIT
com23514/RECURRENCE_CALENDAR_INVALID. A guarda evitou estado parcial; não houve
prova de corrupção persistida. Após `npm run db:reset`, PostgreSQL17.11 instalou
**35 migrations**,26 incorporadas + nove M1, sem duplicações ou erro SQL.

A nona, **20261031192559_s4a_m1_cancel_segment_cut.sql**, está no diretório e
índice Git desde **ef09da82300d6411cbf444b902e5f0f15917caa5**. Corrige somente
o construtor privado, restaurando o corte por iteração e usando o corte revisado
imutável para selecionar futuros. Os três testes originais passaram após instalar.
Nenhum SQL de produção adicional foi necessário nesta retomada; todos os35
arquivos recebidos permaneceram idênticos.

Inventário real:13 tabelas com RLS,130 constraints,39 índices,28 triggers;
20 RPCs públicas,43 helpers privados s4a_ e uma guarda operacional privada.
Owner postgres sem rolsuper e com rolbypassrls; nenhum DML cliente nas tabelas,
nem EXECUTE cliente nos helpers. Autorização explícita, ACL e guardas não são
substituídas por BYPASSRLS. Não houve expansão de privilégios.

### Cancelamento e revisão dirigida

O commit **04c6941** acrescentou19 testes em
[recurrence-cancellation-deep.test.mjs](../supabase/tests/recurrence-cancellation-deep.test.mjs),
além dos três de ef09da8: **22/22** na bateria dirigida e novamente na integral.
Cobertura dos16 casos solicitados e evidências estão na
[auditoria](S4A_M1_AUDITORIA_INDEPENDENTE.md#matriz-dirigida-c04).

Fixtures impõem UUIDs asc/desc/zigzag, sem esperar que aleatoriedade escolha
uma ordem favorável. C04 público cancela primeiro/intermediário/último em1–4
segmentos, inclusive ordinal0 na fronteira. Conferem cortes nominais/ordinais,
prefixo, K/protegidas, D100/E40, ausência de nova postagem, evento/recibo, replay
idêntico/divergente e revisão obsoleta. Duas conexões comprovam C04×C14 nas duas
ordens. Falha diferida injeta recusa real de COMMIT, compara hashes das13 estruturas
e recupera o mesmo UUID depois de retirar a falha, sem resíduo.

Limite: um helper **privado e temporário de fixture** copia o construtor real para
fixar somente IDs ao preparar C01/C03; não substitui C04 sob teste. Foi revogado
de clientes e removido. Isso não demonstra autorização pública de C01/C03, já
coberta separadamente em SQL/HTTP. A falha diferida também usa owner local.
Uma falha inicial18/19 decorreu de capturar o oráculo antes da própria pausa;
o teste foi corrigido para comparar o estado imediatamente anterior ao cancelamento,
sem alterar produção ou relaxar a comparação das imagens.

A revisão de C02/C03/C05/C14 e Q02–Q05 não reproduziu outro defeito de ordem:
segmentos usam vigência explícita, slots usam K, calendário usa adjusted_on+K e
histórico revisões numéricas. UUID é desempate/identidade, não relógio. Teste
dirigido confirma natureza prospectiva, protegida, reagendamento único e histórico.

### Novas execuções sobre04c6941

Node24.22.1, PostgreSQL17.11; suítes que disputam recursos executadas em sequência.
Logs sanitizados ignorados em `.supabase/c04-*.log`; não são anexos de Auth.

| Verificação | Resultado observado31/10 |
| --- | --- |
| Instalação limpa |35/35 migrations, última20261031192559 |
| SQL S0 |Aprovado, transação do teste revertida |
| SQL/API integral |**355/355**, zero falhas/skips,374,709s; terminou17:10:38−03 |
| T2 físico |**63/63**, incluídos nos355; PG06/12/13 têm sobreposição |
| C04 dirigido |**22/22**, incluídos nos355, não somados novamente |
| Concorrência operacional |**38 provas**:36 do arquivo M1 +2 C04×C14; incluídas na integral |
| check |Lint, typecheck:domain e **180/180** aprovados; terminou17:11:00−03 |
| web:typecheck / web:test |Aprovado / **63/63**, terminou17:11:14−03 |
| Build autenticado / bundle |Aprovados, chave administrativa ausente; terminou17:11:32−03 |
| db:lint |Aprovado |
| db:advisors |**97 achados**, nenhum bloqueante;51 FKs sem índice,10 índices não usados,36 definers autenticados classificados por assinatura exata |
| Auth Chromium/WebKit |**120/120**,60 por navegador,10,2min; sem falhas/skips ou novos retries; terminou17:22:01−03 |

SQL/HTTP repetiu A/B/anônimo, JSON original fechado, datas civis, C01–C14/Q01–Q06,
COMMIT/rollback e replay. Resposta perdida após COMMIT,40001 controlado na guarda,
57014 por espera real de8s e deadlock40P01 real tiveram recuperação segura.
As corridas incluem S1-D, classificação S1-C, S2/refund/correção/pagamento, S3 undo,
origens já vinculadas, contexto/fuso, revisão e pedidos concorrentes.

### Escala repetida e limite P3

| Séries mensais | Q03 SQL90dias | Q03 SQL12meses |
| --- | --- | --- |
|1 |36ms |34ms |
|100 |93ms |250ms |
|500 |358ms |1089ms |

Após12 protegidas/12 revisões/cinco segmentos: Q03 HTTP12meses1254ms,
maior prévia+COMMIT C02 172ms, C10 com12 origens/plano29 linhas557ms,
histórico página10 36ms. EXPLAIN pequeno de F06 usou recurrence_calendar_idx:
11 linhas, um loop, sete shared hits,0,031ms. Não é plano completo da RPC nem
benchmark de escala ilimitada. Nenhum índice foi alterado por esse microplano.

**IA-M1-02/P3 permanece aberto:** arrays, planos, dependências e histórico podem
crescer superlinearmente. Não se provaram500 séries semanais com muitos vencidos,
planos de100+ origens ou profundidade ilimitada. Orçamento/timeout8s continuam
falhando explicitamente; completude não é inferida de página curta.

AT-01/AT-06 são comprovados **somente nos cenários executados**, sem garantia
universal de interleavings, meia-noite, ausência de deadlocks ou papéis arbitrários.
Os87 critérios integrais permanecem NE; nenhuma interface S4/homologação foi feita.
As ocorrências históricas WebKit/ERR_NO_BUFFER_SPACE continuam inconclusivas,
sem correção causal alegada. Os seis feedbacks e20 decisões futuras são preservados.

### Minuta de PR Draft — preparada, não publicada

**Título:** `feat(db): entrega motor operacional de recorrências S4A-M1`

**Objetivo e escopo:** backend operacional S4-A com C01–C14/Q01–Q06, nove
migrations aditivas, contratos JSON fechados, normalização de valores/datas,
autorização por proprietário, leitura de fatos efetivos S0–S3, calendário/cursor,
manifestos, revisão otimista, recibos, replay e guardas no COMMIT. Reutiliza as13
tabelas T2 e preserva ledger/escritores/migrations incorporados. Não inclui UI S4.

**Auditoria:** IA-M1-01/P2 reproduzido com23514 no banco anterior e corrigido
por corte independente da ordem UUID em ef09da8;22 regressões dirigidas após
instalação, incluindo fixtures de ordem controlada, protegidas, concorrência e
rollback. A ampliação19 testes está em04c6941. Nenhum novo defeito de produção
foi reproduzido na revisão dos caminhos adjacentes.

**Validação local:** instalação limpa35 migrations/PostgreSQL17.11;355 SQL/API
(incluem63 T2 e22 C04),38 provas concorrentes incluídas,180 domínio e63
componentes; SQL S0/check/tipagens/build/bundle/lint aprovados. Advisors97 sem
bloqueantes; Auth Chromium/WebKit **120/120** em nova execução. Resultados
históricos permanecem separados desta rodada. Evidências do
código04c6941; o commit de fechamento posterior é documental. Nenhum CI remoto
foi executado para esta entrega ainda.

**Segurança e limites:** tabelas fechadas para DML cliente, helpers privados sem
EXECUTE cliente, owner técnico com BYPASSRLS e autorização/ACL/guardas explícitas.
AT-01/AT-06 são provas dos cenários executados, não ausência universal de
anomalias.87 critérios integrais continuam NE e dependem das camadas/jornadas
pertinentes. IA-M1-02/P3 de escala continua aberto;500 séries mensais não provam
escala ilimitada. Timeout SQL8s preservado. Intermitências históricas WebKit e
ERR_NO_BUFFER_SPACE não recebem correção causal alegada.

**Documentação:** [relatório M1](S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md),
[auditoria](S4A_M1_AUDITORIA_INDEPENDENTE.md),
[matriz](S4A_M1_MATRIZ_COBERTURA.md) e
[protocolos](S4_A_PROTOCOLOS_INTEGRIDADE.md). Os documentos de feedback/roadmap
incluídos registram seis propostas e20 decisões abertas, sem implementação
M2/M3/M4/S4-B ou novas aprovações funcionais.

**Publicação:** PR Draft para revisão técnica. Merge não autorizado automaticamente.
Esta entrega não inicia interface, projeção ou próxima macroentrega. A minuta
não executa push, criação de PR, banco remoto, merge ou deploy.

### Gates de fechamento — prevalecem sobre os checkpoints históricos

| Gate requerido | Parecer | Evidência e limite |
| --- | --- | --- |
| A — Docker e banco local |**APROVADO** |Engine recuperado normalmente, harness/volume confirmados, instalação limpa35/35 |
| B — correção C04 |**APROVADO** |Defeito reproduzido no banco antigo;22/22 após correção, ordens UUID controladas, duas conexões e COMMIT/rollback |
| C — segurança e integridade M1 |**APROVADO COM RESSALVAS** |Auth/ACL/RLS/guardas/replay/efetividade passaram; AT-01/AT-06 delimitados, P3 de escala e jornadas S4 pendentes |
| D — regressões S0–S3/T1/T2/M1 |**APROVADO** |355 SQL/API,180 domínio,63 componentes e120 Auth após a nona migration; lint/advisors/build/bundle aprovados |
| E — prontidão Draft |**RECOMENDÁVEL** |Diff integrado e minuta preparados para revisão remota; não é autorização de publicação, merge ou próxima macroentrega |

Código validado04c6941; commit de encerramento posterior modifica somente os
cinco documentos de estado/auditoria/matriz/relatório/instruções. IA-M1-01 está
**corrigido e validado no recorte**; nenhum outro defeito de produção foi reproduzido.
Não se declara S4-A integralmente aceita. UI e homologação permanecem futuras.

Conferência final:32 arquivos no delta contra origin/main4b665826, nove SQL M1,
sem duplicar a manutenção de portas da base.26 migrations incorporadas e oito M1
anteriores intactas, além da própria nona recebida. Sem dependências/lockfile,
writers ou frontend alterados. UTF-8/LF dos35 SQL, referências locais,87 IDs da
matriz, diff --check e busca por formatos reconhecíveis de segredos aprovados.
Nenhum arquivo `.supabase/` rastreado; helpers locais diagnósticos não entram no commit.

O E2E regravou46 PNG históricos: foram restaurados somente esses bytes de195dd1a;
as64 capturas finais e os dois documentos da stakeholder estão idênticos aos
recebidos. T2 original permanece em6163fae. Após confirmar zero clientes ativos,
`npm run db:stop` encerrou somente Financeiro, sem no-backup ou remoção de volume.
Volume `supabase_db_financeiro-s0-test` preservado. Nenhum push, PR, merge,
deploy, banco remoto ou implementação M2/M3/M4/S4-B foi realizado.

Próximo checkpoint: solicitar autorização para publicar esta única branch em
Draft, usar a minuta acima e conferir CI remoto. Não iniciar experiência visual
ou funcionalidades da stakeholder por extensão desta entrega.

## Publicação Draft e revisão remota integrada —31/10/2026

Autorização posterior do proprietário: push exclusivo da M1, criação Draft,
acompanhamento do CI e correções comprovadas restritas à M1, com commits/pushes
na mesma branch. Não autoriza merge/auto-merge, deploy, banco hospedado,
writers/decisões S0–S3 alterados ou início M2/M3/M4. As restrições de publicação
dos checkpoints anteriores registram suas autorizações históricas.

**[PR #18](https://github.com/viniciusfs-seno/financeiro/pull/18)**, aberto como
**Draft**, base main/4b665826 e head feat/s4a-m1-motor-operacional.
SHA inicial publicado: **a1227ee295b281a7ab2d6c1b1607e4ef8279be7e**.
Auto-merge ausente/desabilitado. Nenhuma outra branch foi publicada ou alterada.
Conferência do SHA e auto-merge complementada pelo gh, pois as respostas do
conector de runs não incluem todos esses campos.

### Pré-publicação e conteúdo remoto

Árvore inicialmente limpa, fetch confirmou origin/main e ancestral comum
4b665826. Dez commits exclusivos:
6283080,c1de956,8441355,6454f55,bad2cf0,ef09da8,1dddd5b,195dd1a,04c6941,a1227ee.
O último contém somente cinco Markdown; código/testes são idênticos a04c6941,
que possui a validação local integral anterior. Não houve nova execução local
SQL/Auth nesta publicação sem alteração de código.

Diff inicial: **32 arquivos,+4435/−35**, incluindo nove SQL M1 aditivos,
testes/helper, catálogo de transporte, advisor por assinatura exata e documentos.
Os32 patches obtidos do PR foram comparados aos hunks locais: **32/32 idênticos**.
Não há duplicação da manutenção de portas, writer antigo, frontend, dependência,
lockfile, CI ou migration incorporada alterados. As26 migrations da base e64 PNG
são idênticos a origin/main;35 SQL UTF-8/LF,106 referências locais verificadas,
diff --check limpo, nenhum temporário .supabase rastreado ou formato reconhecível
de segredo encontrado. Nona migration C04 presente, ordenada e rastreada.
Feedback/roadmap são somente documentação; seis propostas/20 decisões não foram
implementadas nem aprovadas por inferência.

### Revisão estática após publicação

| Área | Evidência revisada / conclusão delimitada |
| --- | --- |
| Wrappers/auth/ACL |20 endpoints fixos, personal_operation_space deriva proprietário; funções privadas sem EXECUTE cliente, definers com search_path vazio; sem dispatcher SQL cliente |
| JSON/dinheiro/datas |s4a_object/natural/money/date validam tipos originais, limites e civil; escalares sensíveis jsonb e incompatibilidade PostgREST explicitada no catálogo |
| Pedido/replay/CAS |s4a_execute autoriza IDs, trava pedido e recupera F12 antes de estado mutável; payload divergente recusa; novo pedido exige revisão e Read Committed |
| C0/C1/locks |Contexto SHARE, cartões, originais, classificações e S4; discover relido em nova instrução após esperas; divergência exige revisão, sem lock tardio |
| Manifesto/COMMIT |Guardas T2 de conjunto/imagens mais require_s4a_operational_commit de autor/contexto/recibo/evidências; marker sozinho não autoriza escrita |
| Origem/capacidade/refund |E derivado do ledger/compra efetiva; sem escrita financeira S4, rateio de fatura ou fechamento por coincidência zero; prova LF-02 reavaliada após correção |
| Calendário/cursor |C04 restaura corte por segmento; Q03 avalia U antes do filtro/page, suprime K materializada mesmo movida fora, fingerprint financeiro pending e ordenação ajustada+K; completude do intervalo distinta de páginas futuras |
| Escala |Concatenação/procura/revalidação de arrays/manifestos pode crescer superlinearmente; IA-M1-02/P3 continua aberto;500 séries mensais não são prova universal |

Não foi identificado novo P1/P2 demonstrável nessa revisão dirigida. Não é outra
aprovação externa/humana, nem prova de ausência absoluta de defeitos. Não houve
correção de produto ou de CI motivada por hipótese; resultados e eventuais falhas
remotas são tratados abaixo. Os87 aceites integrais permanecem NE.

### CI remoto — evidência separada da validação local

O workflow existente dispara tanto por push quanto por pull_request. Execuções
iniciais no SHA a1227ee:
[push #116](https://github.com/viniciusfs-seno/financeiro/actions/runs/41241025909)
e [PR #117](https://github.com/viniciusfs-seno/financeiro/actions/runs/41241054770).
Os respectivos head_sha e eventos foram conferidos; não se usa outro commit como
prova da revisão publicada. Ambos executam em runners Linux com Supabase Docker
descartável no localhost do próprio job, não em projeto Supabase hospedado.

**Execução PR #117 concluída com success** em a1227ee; os quatro jobs abaixo
terminaram com conclusão success, nenhum queued/in_progress/skipped tratado como
aprovação. A execução push #116 é registrada separadamente na mesma revisão.

| Job PR #117 | Conclusão | Evidência dos logs |
| --- | --- | --- |
| core |**success** |Lint/typecheck:domain e180/180 domínio |
| database |**success** |Reset local do runner, SQL S0,355/355 SQL/API, zero falhas/skips, lint e98 advisors sem bloqueantes |
| web |**success** |Tipagem,63/63 componentes, build e17/17 E2E demo |
| first-use |**success** |Instalação local, build/bundle seguro,120/120 Auth em10,2min e stop seguro da stack do runner |

Logs do database confirmam63 T2 e os22 casos dos dois arquivos dedicados C04,
além do caso HTTP C04 já presente na integral. As38 provas concorrentes foram
reexecutadas (36 M1 +2 C04×C14). Não somar esses rótulos aos355 resultados.
Não confundir98 achados advisor do CI com97 da rodada local; ambos não bloqueantes.
No runner #117, Q03 com500 séries:344ms/90dias,1216ms/12meses SQL;
HTTP acumulado1249ms; C10/12 origens/plano29 linhas335ms. Medições pequenas
e reproduzíveis, sem mudança de timeout ou demonstração de escala ilimitada.

Nenhuma falha de CI ou defeito adicional de produto foi observado na execução
PR #117. Portanto não houve patch corretivo de código, migration, dependência,
workflow ou teste nesta publicação; novas verificações locais foram documentais.
O registro posterior altera somente AGENTS, estado e este relatório; seu próprio
CI deve ser conferido no SHA final do PR. As provas acima continuam associadas
a a1227ee e não são reatribuídas a esse commit documental.

Cobertura real do workflow: core roda lint/typecheck:domain/testes de domínio;
database instala/reseta migrations locais do runner, roda SQL S0, todo o glob
supabase/tests/*.test.mjs (inclui M1/C04/T2/HTTP/concorrência/escala), lint e advisors;
web roda tipagens/componentes/build e E2E demo; first-use instala schema local,
build autenticado/bundle e E2E Auth Chromium/WebKit. As quantidades C04/T2 e
provas concorrentes são recortes da integral, não totais adicionais.

Não há automação de UI S4 ou homologação humana; não há benchmark universal,
certificação geral AT-01/AT-06 ou validação de produtos M2/M3/M4. Traces/vídeos
Auth continuam desativados, artefatos Auth brutos não são anexados. Capturas
controladas remotas do workflow não alteram as64 imagens históricas locais.

### Gates da publicação/revisão inicial

| Gate solicitado | Parecer | Limite |
| --- | --- | --- |
| A — publicação |**APROVADO** |PR18 Draft, base/head/SHA corretos,32 patches idênticos, auto-merge desabilitado |
| B — CI remoto |**BLOQUEADO no HEAD documental posterior** |a1227ee passou; #118/#119 no97c99ca falharam antes das etapas por cobrança/limite da conta GitHub |
| C — revisão adversarial |**APROVADO COM RESSALVAS** |Nenhum novo P1/P2 demonstrado; IA-M1-01 corrigido; IA-M1-02/P3 e limites AT-01/AT-06 explícitos |
| D — prontidão para merge |**NÃO RECOMENDÁVEL agora** |Resolver impedimento externo e executar os quatro jobs no HEAD final; aprovação anterior não substitui essa execução |

O fechamento do acompanhamento no PR registra SHA e checks finais sem criar um
ciclo indefinido de commits documentais para documentar o próprio CI. Este é o
checkpoint versionado das provas de a1227ee; consultar também os
[checks atuais do PR](https://github.com/viniciusfs-seno/financeiro/pull/18/checks).
Nenhuma aprovação humana, aceite integral ou segurança universal foi inferida.
Para M2: experiência operacional S4, acessibilidade/jornadas/homologação e contratos
novos de avulsas/lembretes/Central continuam pendentes;20 decisões da stakeholder
preservadas. Não houve merge, auto-merge, deploy ou início dessas funcionalidades.

### Impedimento externo após o registro documental —31/10/2026

O commit **97c99cad6e03eb030d8d723191b0f8e9e42a87de** registrou a publicação e
o CI117 em três Markdown, sem mudança de código, SQL, testes ou workflow.
Sua publicação disparou
[push #118](https://github.com/viniciusfs-seno/financeiro/actions/runs/41242389071)
e [PR #119](https://github.com/viniciusfs-seno/financeiro/actions/runs/41242393427).
**Os quatro jobs de cada execução tiveram failure antes de executar qualquer
step**; não houve instalação, SQL, testes ou build nesses jobs. Logs de execução
não existem (endpoint retorna BlobNotFound); a causa está nas annotations do
check-run, consultadas pela API oficial via gh, recurso não exposto pelo conector.

Mensagem literal do GitHub, com menos de25 palavras: “The job was not started
because recent account payments have failed or your spending limit needs to be
increased.” A mensagem apresenta alternativas; não foi determinado qual estado
de cobrança da conta gerou o bloqueio. O aviso adicional de migração do label
ubuntu-latest para Ubuntu26 é notice, não a causa failure.

Classificação: **infraestrutura/conta GitHub externa ao produto**, sem falha
financeira M1 demonstrada e sem relação comprovada com Docker local ou browser.
Antes disso, #116 e #117 de a1227ee concluíram os quatro jobs com success,
incluindo120 Auth; esse histórico permanece válido apenas para aquele SHA.
O registro documental deste impedimento não recebe aprovação de CI por herança.

Não houve alteração de cobrança, plano, limite de gastos, runner, timeout,
permissão, dependência ou testes. Não foi solicitado rerun para tentar contornar
a restrição. O push final deste registro dispara somente os hooks já existentes;
não é mudança de produto nem prova de execução. Seu status atual deve ser
conferido nos checks do PR, sem ciclo de commits para documentar o próprio CI.

**Intervenção necessária do proprietário:** verificar Billing & plans da conta
responsável, resolver pagamento ou deliberar sobre limite conforme o diagnóstico
da própria conta. Nenhuma cobrança/aumento está autorizado ao agente. Após o
GitHub liberar runners, reexecutar core/database/web/first-use no **HEAD vigente**
e reemitir gate B/D apenas quando todos forem success. Manter Draft e auto-merge
desabilitado até deliberação posterior. Não recomendar merge com o CI atual
bloqueado, ainda que os commits posteriores sejam exclusivamente documentais.
