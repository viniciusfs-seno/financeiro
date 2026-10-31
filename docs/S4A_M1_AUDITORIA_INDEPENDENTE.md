# S4A-M1 — revisão independente para publicação

31/10/2026. **Publicação não recomendável enquanto a correção IA-M1-01 não for
instalada e validada em PostgreSQL local protegido.** Nenhuma publicação autorizada.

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

**Comprovado estaticamente; corrigido no código aditivo, prova PostgreSQL pendente.**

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

## Gates desta revisão — substituem o parecer de publicação anterior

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
