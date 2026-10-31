# S4A-M1 — revisão independente para publicação

31/10/2026. **Histórico da primeira revisão; ver o checkpoint de recuperação ao final.**
Na primeira revisão, publicação não recomendável enquanto a correção IA-M1-01 não fosse
instalada e validada em PostgreSQL local protegido. Nenhuma publicação autorizada.

Branch `feat/s4a-m1-motor-operacional`. HEAD recebido/revisado:
`bad2cf00698c4cbb63c813b6d36f963bd3b66bc9`; base e origin/main após fetch:
`4b6658263e8c97a15622bd3b7fa9f83380283bf1`. Árvore inicialmente limpa, cinco
commits M1,26 arquivos no delta. main local continua em f60a03e e não foi usada
como base de comparação nem alterada. Correção desta revisão: **ef09da8**.

## Método e limites da independência

Releitura do SQL efetivo das oito migrations M1, guardas/infraestrutura T2,
escritores pertinentes S1-C/S1-D/S2/S3, contratos funcionais, catálogo C/Q,
protocolos AT-01/AT-06, auditoria T2, matriz e testes. Revisão do delta de26
arquivos contra origin/main, não apenas de estatísticas ou conclusões do autor.
Não foi usado um segundo agente/revisor humano: “independente” designa a nova
revisão adversarial do código, não uma aprovação externa.

Docker em contexto desktop-linux não responde ao pipe dockerDesktopLinuxEngine.
Não se iniciou/resetou banco, reiniciou Windows/Docker, removeu volume ou usou
outro PostgreSQL. Portanto esta rodada **não reproduziu nenhum achado em SQL**.
O defeito abaixo é demonstrado por controle de fluxo e contraexemplo estático;
seus testes PostgreSQL foram escritos, mas não executados. Isso limita o gate.

## Achados

### IA-M1-01 — P2: corte de cancelamento depende da ordem dos segmentos

**Estado na primeira revisão: comprovado estaticamente, código aditivo preparado,
prova PostgreSQL pendente. A reprodução e validação posteriores estão ao final.**

- Fonte original: [s4a_build](../supabase/migrations/20261029161343_s4a_m1_transactional_commands.sql#L44), laço de C04.
- A descoberta entrega segmentos por UUID: [s4a_discover](../supabase/migrations/20261029161118_s4a_m1_operational_protocol.sql#L49).
- n/cut são inicializados uma vez. Um segmento futuro muda ambos para0/início;
  o segmento escolhido, se vier depois, não recupera o corte original.
- Invariante afetada: cancelar somente a cauda livre revisada, preservando
  prefixo, grade e protegidas; independer da ordenação dos UUIDs.

Contraexemplo fictício: prefixo mensal com âncora31/01/2030, início10/02;
próximo segmento começa01/07/2030. C04 escolhe ordinal2, nominal30/04/2030.
O UUID do segmento futuro ordena antes do prefixo, algo permitido pelo modelo.

| Passo | n/cut originais esperados para o prefixo | Estado no construtor anterior |
| --- | --- | --- |
| Início |2 /2030-04-30 |2 /2030-04-30 |
| Processar futuro | Prefixo ainda deve usar2 /2030-04-30 |0 /2030-07-01 |
| Processar prefixo depois |2 /2030-04-30 |Reutiliza0 /2030-07-01 |

O prefixo tem cinco slots antes de julho. A guarda T2
[require_recurrence_integrity](../supabase/migrations/20261028215426_s4a_recurrence_guards.sql#L268)
exige end_ordinal igual ao cálculo de nominal_end. Logo o caminho prevê recusa
RECURRENCE_CALENDAR_INVALID, não sucesso parcial. Esse erro específico **não foi
observado no banco nesta rodada**. O impacto demonstrado é um comando válido
que pode falhar conforme UUIDs; não é prova de corrupção financeira persistida.

Correção mínima: reinicializar n/cut da decisão revisada em **cada** iteração e
selecionar futuros pelo corte original imutável, não por cut mutável. Está em
[20261031192559_s4a_m1_cancel_segment_cut.sql](../supabase/migrations/20261031192559_s4a_m1_cancel_segment_cut.sql),
criada pelo CLI migration new. Substitui somente o helper privado, preserva ACL,
assinaturas públicas, estruturas T2 e todos os arquivos de migrations anteriores.
Não muda regra funcional nem requer nova decisão de produto.

[recurrence-cancellation.test.mjs](../supabase/tests/recurrence-cancellation.test.mjs)
acrescenta três regressões planejadas: C04 público com dois futuros e replay;
construtor privado com futuros antes do prefixo; permutação inversa. Os dois
últimos fornecem uma ordem determinística do vetor de dependências ao helper
real e usam COMMIT/segunda conexão, sem substituir sua implementação. São
fixtures privilegiadas de construtor, **não** prova de autorização pública.
Todos verificam cortes/data/ordinal explícitos, protegida idêntica e zero diário.
O caso público complementa essa limitação; nenhuma tentativa probabilística ou
alteração de gen_random_uuid foi introduzida.

### IA-M1-02 — P3: custo não é limitado somente pela janela/página

**Risco identificado, não regressão de desempenho reproduzida nesta rodada.**

[s4a_arguments](../supabase/migrations/20261029155328_s4a_m1_operational_foundation.sql#L180)
concatena arrays JSON e procura duplicatas em seen; descoberta/construtor/guardas
revisitam dependências e planos completos. Q03 monta U antes de paginar, como
exige a integridade, e a prova negativa de vencidos consulta protegidas externas.
Q02 retorna versões/segmentos de cada série selecionada. page_size100 não limita
o tamanho de todo esse trabalho; o contrato não contém um teto geral de100 origens.

Risco: crescimento superlinear por concatenação/procura/revalidação, payloads
grandes, histórico e muitos vencidos. As cargas antigas de500 séries mensais e
12 origens não demonstram o custo máximo nem cenários semanais extensos.
Timeout8s continua como falha segura, não como demonstração de capacidade.

Encaminhamento: medir planos com12/50/100 origens, versões/protegidas acumuladas,
conjuntos vazios com vencidos antigos e outro espaço grande; EXPLAIN/buffers/loops
dos SQL internos quando possível. Só então otimizar em conjuntos ou propor limites
de produto explícitos. Não elevar timeout, truncar U ou acrescentar teto funcional
silencioso. Sem correção especulativa de índices nesta revisão.

## Confronto das invariantes críticas

| Área | Evidência de código/testes inspecionados | Conclusão delimitada |
| --- | --- | --- |
| Auth/RLS/ACL | personal_operation_space deriva owner; discover autoriza IDs; wrappers fixos SECURITY DEFINER com search_path vazio; grants por namespace e assinatura; T2 bloqueia DML cliente | Sem bypass novo identificado estaticamente; provas A/B/anon/ownership anteriores não foram repetidas |
| JSON e dinheiro | s4a_object/natural/money/date; escalares sensíveis jsonb nas RPCs; testes http-types com tipos originais e timestamps | Money textual/BigInt/numeric; Vnull/0 distintos e D positivo. UUID/page_size tipados seguem casts SQL, não são promessa de preservar todo lexema HTTP |
| L00–L09 / snapshot | s4a_execute VOLATILE: pedido, contexto SHARE, C0, locks, S4, nova instrução C1 e comparação; helpers STABLE | Releitura está explicitamente após espera. [PostgreSQL17](https://www.postgresql.org/docs/17/xfunc-volatility.html) distingue esses snapshots; as36 corridas antigas são evidência delimitada, não nova execução |
| Ordem financeira | s4a_lock_financial: cartões; originais+descendentes; partidas de classificação; depois espaço S4 | Mesmas chaves inspecionadas em S1-D/S1-C/S2/S3. Não pede mutex S3 nem lock de conta após S4; FKs ainda geram locks implícitos. Não demonstra ausência universal de ciclos |
| Replay | Autoriza IDs, canonicaliza, lock pedido, compara F12 antes de CAS/efetividade mutável | Mesmo recibo/IDs, replayed=true; payload divergente23505. Descoberta anterior ao replay pode ficar cara com história extensa, ligada ao P3 |
| Manifesto/COMMIT | T2 compara imagens/conjunto exato; require_s4a_operational_commit exige marker+recibo e dados atuais, actor persistido, IDs/revisões/E/D/provas | Não verifica só existência do manifesto; nenhuma GUC do cliente autoriza DML. Caminho legacy privado não é RPC. Corrigir C04 não dispensa repetir guardas reais |
| Efetividade | import_entry_effective/lineage; compra efetiva e refunds reais por raiz; current_evidence e attendance derivados | Correção/refund/undo posterior reavalia E/prova; recibo preservado. Sem rateio de fatura, claim econômico ou dinheiro sintético |
| Calendário/cursor | Universo por data ajustada, K suprimida pela F06, fingerprint pending sobre U, revisão/contexto e keyset; ORDER BY explícito | interval_evaluation não diz que todas as páginas foram entregues. all é visão financeira viva entre pedidos; pending invalida mudança pertinente. Risco P3 permanece |
| T1 / estados | V/D/E, excesso, dispensa, LF-01/LF-02 comparados com domínio e testes de oráculo T1 | Não identificada nova contradição funcional de atendimento; comparação não exaure calendários/cortes possíveis. IA-M1-01 é defeito de aplicação de corte, não nova regra |

A revisão de SECURITY DEFINER segue também a
[documentação Supabase](https://supabase.com/docs/guides/database/functions).
O índice oficial de changelog foi consultado; não houve atualização de CLI,
runtime, extensão ou provedor para resolver o achado. BYPASSRLS do owner não é
tratado como autorização do cliente: autorização explícita, ACL e guardas são
necessárias. Nenhum membership/user_metadata/service_role no browser foi acrescentado.

## Resultados novos versus históricos

Em31/10, nesta revisão: npm run check aprovado (lint, typecheck:domain e180/180);
web:typecheck aprovado; web:test63/63; node --check do novo teste aprovado.
Esses comandos não comprovam a migration PostgreSQL. Três testes SQL novos:
**não executados**, sem skips ou asserts enfraquecidos.

Histórico29/10,6454f55:333/333 SQL/API,36 corridas,120/120 Auth, lint SQL,
advisors98 não bloqueantes, build/bundle e carga500. Logs locais e last-run Auth
passado foram conferidos; não são novas provas sobre ef09da8. Não houve nova
execução SQL/API/HTTP/concorrência/Auth, instalação da nona migration, advisors
ou medição de escala. As64 capturas,26 migrations incorporadas e oito M1 anteriores
devem permanecer idênticas a bad2cf0. Os87 critérios integrais continuam NE.

## Gates históricos da primeira revisão — anteriores à recuperação

| Gate | Parecer | Motivo |
| --- | --- | --- |
| Integridade transacional | **BLOQUEADO para liberação** | Nova correção do construtor exige instalação, COMMIT e rollback reais; nenhuma quebra transacional pública foi reproduzida nesta rodada |
| Segurança | **APTO no recorte revisado** | Nenhum P1 novo identificado; revisão estática + provas históricas, sem certificação empírica nova da nona migration |
| C01–C14/Q01–Q06 | **BLOQUEADO** | C04 multissegmento corrigido, mas não validado em PostgreSQL |
| Compatibilidade S0–S3 | **APTO COM RESSALVAS** | Writers/contratos/migrations anteriores intactos, regressões locais sem DB verdes; SQL/Auth atuais indisponíveis |
| Publicação Draft | **NÃO RECOMENDÁVEL agora** | Fechar IA-M1-01 em PostgreSQL antes de publicar; CI futuro não é resultado presente |

AT-01/AT-06 preservam limites de generalização: nenhuma declaração de ausência
universal de deadlocks, prova de meia-noite ou escala ilimitada. Não houve decisão
funcional nova, UI, avulsas, projeção, metas, push, PR, merge ou deploy.

Próximo checkpoint mínimo: recuperar Docker por procedimento normal autorizado,
validar container/host/projeto/volume pelo harness, confirmar descartabilidade;
instalar as35 migrations esperadas (contagem futura a verificar), executar os
três testes novos e a integral SQL/API, lint/advisors, regressões e Auth pertinentes.
Testar também a recusa/rollback no COMMIT anterior à correção quando possível em
alvo local separado e descartável, sem reescrever migrations ou enfraquecer guardas.
Reemitir gates só com resultados efetivamente observados.

## Recuperação e reprodução PostgreSQL —31/10/2026

O Engine estava parado: Docker Desktop não respondia ao comando status, pipe
desktop-linux ausente, nenhum processo Desktop/backend e distribuições WSL
paradas, com serviço WSL disponível. Uma inicialização normal oficial
`docker desktop start --timeout 60` recuperou Desktop/Engine29.9.2. Não foi
necessário reiniciar; nenhum prune, remoção de volume, alteração WSL/rede ou
destino remoto foi usado. Os quatro containers retomados pertenciam somente ao
projeto `financeiro-s0-test`. `npm run db:start` confirmou a stack protegida.

Antes do reset, o harness confirmou nome/label/container,127.0.0.1:15422,
API15421, volume dedicado preservado e ausência de sessões ativas/dados de
usuários não fictícios. Shadow15420/Studio15423 continuam configurados; Studio
é excluído pelo script oficial. O banco tinha34 migrations e o construtor antigo.

**Reprodução real antes da correção:** os três testes de
`recurrence-cancellation.test.mjs` produziram1 aprovado/2 falhos, com SQLSTATE
23514/RECURRENCE_CALENDAR_INVALID no COMMIT. A permutação futuro-primeiro
falhou; prefixo-primeiro passou. A guarda impediu persistência parcial. Portanto
IA-M1-01 deixa de ser apenas um contraexemplo estático: foi reproduzido em SQL.

Após comprovar descartabilidade, `npm run db:reset` instalou **35/35 migrations**
em PostgreSQL17.11:26 incorporadas e nove M1. A última é
`20261031192559_s4a_m1_cancel_segment_cut.sql`, rastreada desde **ef09da8**.
Ela substitui somente `private.s4a_build`: restaura n/cut em cada iteração e
seleciona segmentos pelo corte original. Não houve nova alteração de SQL nesta
retomada. Os34 arquivos anteriores e o SQL corretivo foram preservados.
Depois da instalação, os três testes passaram, incluindo COMMIT real.

### Matriz dirigida C04

[recurrence-cancellation-deep.test.mjs](../supabase/tests/recurrence-cancellation-deep.test.mjs)
acrescenta19 testes, em **04c6941**. Bateria dirigida total: **22/22**, zero
skips/falhas na execução final. A primeira execução ampliada teve18/19: a fixture
comparava o prefixo com sua imagem anterior à própria pausa/retomada. Corrigiu-se
somente o ponto de captura do oráculo, preservando a comparação exata das imagens.
Esse resultado não demonstrou outro defeito de produção.

| Caso requerido | Prova executada |
| --- | --- |
|1 segmento;2 segmentos;3 ou mais |12 combinações com1/2/3/4 segmentos, datas e ordinais esperados explícitos |
| UUID inverso/coincidente |IDs fixos asc/desc/zigzag e conferência da ordem real por UUID antes de chamar C04 público |
| Primeiro/intermediário/último |Cortes no índice0/1/2, prefixos anteriores comparados integralmente |
| Limite entre segmentos |Ordinal0 no início exato do segundo segmento, nas duas ordens de UUID |
| Futuras livres/protegidas |Q03 sem livres após corte, K sem duplicação, hash integral das protegidas; D100/E40 e diário preservados |
| Pausa/retomada anteriores |Intervalos remanescentes [1,2)/[3,4) e prefixo idênticos após cancelamento posterior |
| Replay |Mesmo UUID/recibo/IDs com replayed=true; divergência23505 sem evento adicional |
| Revisão obsoleta |55000, nenhum recibo ou corte parcial |
| Concorrência no espaço |C04×C14 nas duas ordens, duas conexões, espera Lock observada e perdedor55000 |
| Falha de guarda no COMMIT |Trigger diferido de falha local, resposta provisória seguida de23514; hashes das13 estruturas idênticos; retry do UUID original após retirar a falha |

**Limite das fixtures:** para impor UUIDs sem tentativas probabilísticas, o teste
instala temporariamente um construtor de fixture privado, copiado da definição
real e alterado somente nos dois pontos de geração de ID de segmento. EXECUTE
é revogado de clientes/PUBLIC/service_role; o helper é removido ao terminar.
Ele prepara C01/C03, não substitui o C04 sob teste: cancelamento, revisão e replay
usam a RPC pública e o construtor de produção. Não é prova independente da
autorização de C01/C03; essas chamadas públicas permanecem na suíte SQL/HTTP.
A falha diferida também é injetada somente por owner local e removida ao final.

### Operações adjacentes e ordem

| Caminho | Revisão e evidência |
| --- | --- |
| C02 |Construtor filtra o segmento selecionado; teste com UUID inverso preserva natureza/versão protegida e aplica subscription somente a livre |
| C03 |Corte explícito do segmento selecionado; novo calendário testado depois do último protegido, sem usar UUID como tempo |
| C04 pausa/retomada |Seleciona apenas o segmento indicado; diferença de multiranges conferida antes/depois do cancelamento |
| C05/C14 |Usam K/slot direto, sem escolher segmento por UUID; teste preserva nominal10/08 e reagenda para02/09 uma única vez |
| Q02 |Em authorized_queries.sql, segmentos ordenam por nominal_start,id; UUID da série é keyset legítimo, não cronologia |
| Q03 |calendar.sql ordena adjusted_on e K; teste multissegmento confere cobertura, unicidade e precedência da data reagendada |
| Q04 |Busca K diretamente; condições protegidas, D/E e prova de efetividade exercitados |
| Q05 |authorized_queries.sql ordena revisões numéricas e id como desempate; sequência de eventos conferida |

Fontes: `private.s4a_build` na nona migration (linhas43–78),
`get_personal_recurrence_series/history` em
`20261029161941_s4a_m1_authorized_queries.sql` (linhas37–81) e
`get_personal_recurrence_calendar` em `20261029162059_s4a_m1_calendar.sql`,
mais a ordenação explícita de6454f55. Nenhum outro defeito de ordem temporal
foi reproduzido nessa busca delimitada; isso não prova ausência absoluta de erros.

Catálogo reinspecionado:13 tabelas com RLS,130 constraints,39 índices,28 triggers;
20 RPCs públicas,43 helpers com prefixo s4a_ e a guarda operacional privada.
Nenhum DML cliente ou EXECUTE cliente nos helpers, nenhum helper de fixture
residual. Owner postgres: rolsuper=false/rolbypassrls=true; ACL, autorização
explícita e guardas continuam necessárias, além de RLS. A instalação não abriu
permissões nem criou autoridade financeira S4.

### Regressão final e gates após a correção

**SHA de código/testes:**04c694124a2841afcfad71e2c3792163498466bd.
Documentação de fechamento posterior não é reexecução dessas suítes. Em31/10:
SQL S0 aprovado; integral **355/355** (63 T2,22 C04 incluídos), com **38 provas
concorrentes operacionais** distintas (36 anteriores repetidas +2 C04×C14).
As etiquetas PG06/12/13 se sobrepõem e não são somadas como testes independentes.

check aprovou lint/typecheck:domain/**180/180**; web:typecheck e componentes
**63/63** aprovados; build autenticado e bundle seguros; SQL lint aprovado.
Advisor:97 achados, nenhum bloqueante (51 FKs sem índice,10 índices não usados,
36 funções definers autenticadas classificadas pela assinatura exata do harness).
**Auth integral120/120**,60 Chromium/60 WebKit,10,2min, encerrada17:22:01−03.
Nenhum skip, aumento de timeout ou retry novo foi usado. O cenário histórico
WebKit da correção sucessiva passou; as duas intermitências antigas continuam
inconclusivas, não recebem explicação causal com base nesse resultado verde.

Provas SQL/HTTP repetidas incluem autorização A/B/anônimo, tipos JSON originais,
datas civis, C0/C1, evidências já vinculadas, S1-D/S1-C/S2/S3 nas corridas,
replay simultâneo, perda de resposta pós-COMMIT,40001 controlado na guarda,
57014 por espera real de8s e40P01 real. Somente as ordens/cenários descritos
pelos testes são demonstrados; não há prova universal de ausência de anomalias.

Escala repetida, em ms: Q03/90dias e12meses para1 série36/34;100 séries93/250;
500 séries358/1089. Após12 protegidas/12 versões/cinco segmentos, HTTP Q03
1254ms, C02 até172ms, C10/12 origens/plano29 linhas557ms, histórico página10
36ms. EXPLAIN de F06: recurrence_calendar_idx,11 linhas, um loop, sete shared
hits,0,031ms. Não é o plano completo da RPC ou uma garantia de escala. **IA-M1-02
P3 permanece aberto**; arrays/manifestos/dependências maiores exigem medições
adicionais. Nenhum índice foi alterado por hipótese de desempenho.

| Gate atual | Parecer | Fundamento |
| --- | --- | --- |
| A — Docker/banco |**APROVADO** |Alvo local protegido,35 migrations, Engine recuperado por início normal |
| B — C04 |**APROVADO** |Reprodução antes,22/22 depois, UUIDs determinísticos e rollback comprovado |
| C — segurança/integridade |**APROVADO COM RESSALVAS** |Nenhum P1 novo reproduzido; ACL/guardas/SQL/HTTP reais; AT-01/06 e escala têm limites explícitos |
| D — regressões |**APROVADO** |Novas execuções355/180/63/120 após nona migration, builds/lint/advisors aprovados |
| E — Draft |**RECOMENDÁVEL** |Revisão remota ainda necessária; não autoriza push/PR/merge nem próxima macroentrega |

IA-M1-01: **corrigido e validado empiricamente nos casos executados**. Sem
redesenho T2, mudança funcional, writer antigo alterado ou defeito adicional
de produção reproduzido. A única correção adicional foi do oráculo de fixture.
AT-01/AT-06 não são certificações universais;87 aceites integrais continuam NE.

Encerramento: catálogo final sem helper de fixture,13 tabelas RLS/ACL fechadas,
zero sessões ativas antes do stop, volume dedicado preservado e stack Financeiro
parada pelo harness. UTF-8/LF35 SQL preservados,32 arquivos no diff, nenhum
temporário rastreado;64 capturas e feedback/roadmap idênticos aos recebidos.
Ver [minuta Draft](S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md#minuta-de-pr-draft--preparada-não-publicada).
Não houve publicação, alteração remota, merge, deploy ou início de produto futuro.
