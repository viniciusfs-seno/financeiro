# Central de Contas — auditoria adversarial e publicação

03/11/2026. Branch `feat/s4a-central-contas`, base main/PR19
`c8f6b5963740dc03e910ba8ca270da38dd5f4132`. Entrada da auditoria:
`2f4687e22260d4b9ec56bde32034c4eab3de1439`. Correções de código:
`658f820` e `952ac42a7b8f76b7fb78dc25de0d684e8f348ce8`.

Autorização específica desta rodada permite correções, testes locais, commits,
push exclusivo da Central, um PR Draft, CI e solicitação de revisão Codex.
Não permite merge/auto-merge, deploy, banco remoto, writers S0–S3 ou M3/M4.
Os checkpoints anteriores de entrega exclusivamente local permanecem históricos.

## Método e fontes

Releitura dos contratos D17-A/D18-A/D19/D13-A, interfaces, matriz CC01–CC09,
relatório, domínio, SQL de fundação/operações/consultas, testes, cliente e
host compartilhado. Comparação direta contra origin/main e inspeção do catálogo
PostgreSQL real. Não houve delegação a outro agente; a revisão independente
é uma nova passagem adversarial sobre o código e provas anteriores, não revisão
humana ou garantia de ausência de defeitos.

Provas locais com dados fictícios e o harness rígido Financeiro: container/label
`financeiro-s0-test`, host127.0.0.1, PostgreSQL15422/API15421, sem URL arbitrária.
Antes dos resets: Engine operacional, volume preservado, nenhum cliente ativo
concorrente e usuários exclusivamente sintéticos. Não houve mudança no Windows.

Referências técnicas consultadas: [locks PostgreSQL17](https://www.postgresql.org/docs/17/explicit-locking.html),
[RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security),
changelog Supabase/CLI fixada2.121.0. Sem upgrade de ferramentas/dependências;
mudanças hospedadas de TLS não são uma correção para esta stack HTTP local.

## AC-01 — P2: lacuna no backfill durante instalação concorrente

**Reproduzido.** Preparada a base real com as36 migrations incorporadas,
uma origem M1 ocupada e outra explicitamente liberada. Uma segunda conexão
executou C10 e manteve a transação aberta. Iniciada a instalação oficial das
migrations Central via CLI `migration up --local`: o primeiro backfill leu o
snapshot anterior ao COMMIT, e CREATE TRIGGER esperou pelo lock do C10.
Após liberar esse COMMIT, a instalação terminava com somente uma das duas
alocações M1 correntes em `central_origin_claims`.

Regressão anterior: **0/1** em `installation/central-upgrade.test.mjs`.
O teste observa o lock real por `pg_locks`, não depende de espera arbitrária
nem de fixtures vazias. A guarda diferida já conferia as projeções reais e
impedia uma dupla ocupação de COMMIT; o defeito observado é o índice incompleto,
com metadados/prévias incoerentes e eventual recusa tardia, não dupla contabilização
financeira comprovada.

**Correção aditiva:**
`20261103164432_central_claim_installation_reconciliation.sql`.
Depois de instalados todos os sincronizadores, uma única instrução DO adquire
SHARE ROW EXCLUSIVE nas projeções de ocupação e no índice. Remove somente
claims derivados sem vínculo correspondente e insere os vínculos faltantes.
Não usa ON CONFLICT para escolher silenciosamente entre destinos conflitantes.
A unicidade e as guardas diferidas mantêm a recusa atômica de inconsistências.
Não modifica eventos, alocações, liberações, recibos nem fatos financeiros.

O primeiro protótipo usava LOCK fora de bloco transacional, recusado pelo CLI
com25P01; foi encapsulado em DO, mantendo locks/reconciliação na mesma transação.
Isso foi corrigido antes da validação final, sem relaxar a guarda.

**Depois:1/1**, com instalação sobre dados anteriores e C10 em andamento,
recusa de ambas as origens ocupadas e aceitação da origem historicamente liberada.
Comando reproduzível: `npm run test:db:upgrade`. Esse comando é explicitamente
destrutivo apenas para fixtures reconhecidas no alvo descartável protegido:
reinstala a base36 e executa a prova; não aceita URL ou projeto externo.
O job database executa essa prova e depois a instalação limpa/regressão integral.
Nenhum timeout foi aumentado.

## AC-02 — P2: lembrete de cobrança em slot livre pausado

**Reproduzido.** C01 semanal no dia financeiro atual, C04 pause no ordinal0
e consulta do lembrete: material.intent=paused, mas visible=true/upcoming.
Isso contradiz a pausa sem cobrança dos slots livres e o comportamento da M2.

**Correção aditiva:** `20261103164721_central_paused_reminder.sql` redefine
somente `private.central_reminder_view`, preservando ACL e search_path vazio.
Suprime a razão de cobrança quando material.intent=paused; motivos reais de
revisão continuam prioritários. A ocorrência protegida que C04 preserva active
continua elegível. Retomada explícita restaura a elegibilidade do slot atual.
Não marca a ocorrência como paga, dispensada ou encerrada.

`central-adversarial` passou de **1/2 para2/2** após a correção; o segundo teste
já comprovava rollback da ocupação e sucesso do C10 que aguardava. Foi acrescentada
uma terceira prova de duas avulsas disputando a mesma origem/revisão: **3/3**.
A UI explica a pausa informada pelo servidor; não recalcula a situação financeira.

## AC-03 — P2: prévia descrevia D anterior em quatro transições

**Reproduzido0/4** em `central-proposal-values.test.mjs`: a linha planejada
estava correta, mas `proposal.due_after_minor` reutilizava a variável do D
anterior. Cadastrar D12345 mostrava desconhecido; dispensar D12345 ainda mostrava
12345; reabrir com D6789 mostrava desconhecido; restabelecer com D desconhecido
mostrava12345. A UI usa esse campo na confirmação, portanto não era só metadado
interno. Nenhuma postagem financeira indevida foi reproduzida.

**Correção aditiva:** `20261103170149_central_proposal_due_values.sql` redefine
somente `private.central_decide`. O resumo usa o D da imagem proposta quando
essa decisão o altera, incluindo null explícito; mantém o D atual nos demais
comandos. Sem mudar as regras de transição, o construtor, o payload ou ACL.
**Depois4/4**: Q01, recibo e obrigação efetivamente confirmada têm o mesmo D.
A integral403/403 anterior não valida essa última mudança; a nova integral
407/407 foi executada após instalação limpa das42 migrations, conforme seção final.

## Hipóteses refutadas e reforços

- Três testes de prévia C10-equivalente/liberação/estorno usam ordens de seleção
  adversas e conjuntos diferentes de mesma cardinalidade. O código anterior já
  passou3/3 porque `canonical` normaliza a ordem dos arrays; a hipótese inicial
  de falha de transporte não se confirmou. A alteração de produção foi retirada.
  Permanecem os testes e a verificação de payload original imutável.
- A correção anterior c13fdc1 de conjuntos de liberações foi relida: exige
  cardinalidade e contenção nos dois sentidos, não apenas quantidades.
  O teste permanente comprova uma inversão UUID real e o rollback em caso de erro.
- LF02 usa o conjunto histórico completo de IDs de alocações, não somente as
  sobreviventes; múltiplos refunds por compra não contam como múltiplas alocações.
  Liberação parcial/total e correção posterior preservam provas e invalidam closure.
- O host extraído mantém UUID/payload e incerteza anterior durante a sessão;
  as provas de M1/M2 continuam aplicáveis pelo mesmo adaptador. Nenhuma solução
  com localStorage/sessionStorage/URL ou logs financeiros foi acrescentada.
- Acrescentados viewports320/1440 aos já existentes360/390/768/1280, nos dois
  navegadores, mantendo axe, teclado/foco e ausência de overflow.

## Exclusividade, COMMIT e segurança

A garantia não é só o índice: triggers derivam as mudanças dos dois motores;
PK canônica recusa ocupação concorrente; a constraint trigger compara o conjunto
atual inteiro das projeções com os claims no COMMIT. Nova prova provoca erro
diferido depois da reserva por avulsa: nenhuma alocação/evento/recibo/manifesto
residual, revisão não confirmada e C10 aguardando pode concluir e possuir a origem.
Outra prova real disputa a origem entre duas avulsas e rejeita a revisão obsoleta.

Os testes existentes nas duas ordens M1×avulsa, correção S1, S2/refunds, undo S3,
replay, ACL/RLS e falhas de plano serão novamente executados na integral.
Fixtures privilegiadas de adulteração testam defesa contra construtor incorreto;
não constituem caminho público ou prova completa de autorização de um novo comando.

SECURITY DEFINER mantém autorização explícita do espaço antes de retornar dados,
catálogos fechados, search_path vazio e EXECUTE somente nos12 wrappers revisados.
As11 tabelas novas têm RLS;9 públicas têm SELECT owner-only e DML cliente negado;
duas privadas não têm privilégios de cliente. Políticas negativas são defesa
adicional, não substituem ACL. Owner postgres tem BYPASSRLS; as guardas leem o
universo integral e a autorização dos wrappers não depende só de RLS.
SQL dinâmico privado aceita somente tabelas/colunas do catálogo do construtor,
nunca comando SQL enviado pelo cliente. Valores seguem JSON original e centavos
textuais exatos, somas numeric; nenhuma autoridade E/saldo persistida.

## Validação final e publicação

Resultados novos e baseline/delta dos advisors estão nas seções finais. SHA
publicado, CI e revisão Codex terão checkpoint próprio após a publicação.
Os195/400/128/166 do relatório anterior são históricos e não validam as três
migrations corretivas novas.

## Limites que permanecem

AT-01/AT-06 são provas nos interleavings executados, não garantia universal.
Orçamento500 candidatos com erro explícito, crescimento de arrays/manifestos/
históricos e custo de FKs/guardas permanecem P3. Sem benchmark ilimitado.
Visto/adiamento persistem no servidor e são reavaliados ao abrir a aplicação;
não existe entrega em background, pagamento ou notificação externa.
Pedidos incertos somente em memória; reload/logout podem perder a recuperação.
Homologação humana, leitores de tela reais e aparelhos físicos continuam pendentes.
Os87 critérios NE pertencem à matriz histórica S4-A; não são uma nova matriz de
aceite integral da Central nem foram aprovados automaticamente por estes testes.
Decisões não deliberadas e M3/M4 permanecem fora do escopo.

### Advisors: comparação estrutural, não absolvição por contagem

Primeira comparação nesta rodada: baseline36 recém-resetada teve141 registros:
51 FKs sem índice de referência,54 índices sem uso nas estatísticas novas e36
avisos de funções definer autenticadas. Após a primeira integral da Central:
131 registros:72 FKs,11 índices sem uso e48 funções definer. Isso não significa
que dez riscos foram eliminados; o uso de índices depende da carga/estatísticas.

Delta estrutural Central: **21 FKs sem índice de referência** (INFO/P3),
**12 wrappers definer autenticados** (WARN intencional somente após revisão
de assinatura/ACL/autorização/HTTP) e **dois índices novos sem uso observado**.
Os21 FKs são referências a trilhas/manifestos/recibos/autor/eventos ou recursos;
os pais não são apagados nem têm suas identidades atualizadas pelos writers
financeiros. A verificação de referência usa os PKs dos pais; as consultas de
prova usam PKs/índices por espaço, obrigação e origem. O custo de futuras buscas
inversas e de crescimento da trilha permanece aberto. Não foram adicionados
índices especulativos nem excluídos avisos por prefixo genérico.

Os dois índices sem uso observado são de recurso esperado em avulsas; não foram
removidos por causa de um microbenchmark. Os12 avisos de EXECUTE não são ignorados
por número: funções específicas com auth real, espaço derivado, search_path vazio,
sem DML cliente ou execução anônima/privada; testes A/B/anônimo/HTTP e guardas
conferidos. O harness continua falhando para ERROR ou outro SECURITY não revisado.
Na integral407/407, após a última correção, o total foi **133**:72 FKs,
13 índices sem uso observado e48 avisos definer; nenhum ERROR ou SECURITY
não revisado. A diferença de dois registros em relação à primeira comparação
é uso de índices/estatística, não novas permissões. Isso não substitui esta
classificação nem comprova escala universal.

O orçamento500 conta também avulsas ativas de datas anteriores que precisam
ser reavaliadas financeiramente, inclusive registros antes atendidos. Pode
impedir uma consulta pequena quando o histórico pertinente ultrapassa o orçamento.
A recusa explícita preserva completude, mas a evolução desse limite é um risco
de disponibilidade/escala P3 real, não uma promessa de paginação ilimitada.

Outro limite estático P3: o manifesto admite até200 imagens, enquanto os limites
por array permitem até30 alocações/provas e30 refunds por alocação. Um fechamento
com mais de196 linhas de refund proof ultrapassaria o plano (quatro imagens
fixas mais provas). O CHECK recusa a escrita integralmente, sem truncamento ou
sucesso financeiro falso; a prévia ainda não antecipa esse orçamento agregado.
Não foi reproduzido um fechamento desse porte nesta rodada. Preflight explícito
e UX dessa recusa ficam como robustez pendente, sem ampliar o limite por hipótese.

## Resultados locais finais desta rodada

## Auditoria independente e preparação Draft —03/11/2026

Autorização desta rodada inclui push exclusivo da Central, um PR Draft e revisão/CI;
sem merge/auto-merge, deploy, banco remoto, writers S0–S3 ou M3/M4.
Base PR19/main c8f6b59; branch feat/s4a-central-contas. Três P2 novos reproduzidos
e corrigidos aditivamente: AC-01 backfill durante C10 concorrente; AC-02 cobrança
de slot livre pausado; AC-03 D da prévia diferente da imagem confirmada.
Código SQL/produção validado **05ef8d203d0570b59f2bc5c10040b965d6d870c7**; jornadas Auth ampliadas no
**1988e2164cfaa4f36a79da7742605e553081d243**, que só acrescenta testes E2E ao mesmo código de produção.
Os commits documentais posteriores não são reatribuídos como novas execuções.

Instalação limpa42 migrations,36 incorporadas intactas+6 Central (3 iniciais+3
corretivas), PostgreSQL17.11. Upgrade populado/concorrente1/1 separado, SQL/API
**407/407** (371 anteriores+36 Central), domínio195/195, componentes132/132,
Auth Chromium/WebKit174/174; check/tipagens/build/bundle/SQL S0/lint aprovados.
Demo17 aprovados+1 skip histórico de captura canônica WebKit, sem skip novo.
38 provas operacionais M1+7 Central contidas na integral, sem soma adicional.
Advisors133, nenhum bloqueante: delta/classificação individual na auditoria.

Preparação local aprovada para Draft; gates financeiros/segurança/UX com ressalvas.
CI e revisão remotos ainda não executados neste checkpoint; não são substituídos
pelas provas locais. Ler [auditoria](CENTRAL_CONTAS_AUDITORIA_INDEPENDENTE.md)
e o checkpoint de publicação posterior para os resultados remotos reais.
Limites: orçamento500 inclusive histórico ativo pertinente; manifesto200 imagens;
recuperação de pedidos só em memória; homologação física/humana pendente;
AT-01/AT-06 limitados aos cenários executados;87 aceites históricos S4-A NE.
Decisões futuras da stakeholder preservadas. Nenhum pagamento automático.

Medições pequenas: Central1/100/500, primeiras páginas37/76/512ms;
setup169/14588/57106ms entre marcos. Cinco páginas com500 identidades únicas;
501 retorna54000. Calendário M1/500:370ms/90dias e1118ms/12meses.
Sem benchmark universal nem aumento do limite SQL8s.

Encerramento local antes da publicação: stack parada pelo harness; volume
`supabase_db_financeiro-s0-test` preservado.52 imagens regravadas pela suíte
foram restauradas; as64 capturas históricas foram preservadas por SHA256.
Nenhum helper temporário/artefato Auth integra o diff. As alterações do workflow
somente acrescentam a prova protegida de upgrade no job database; permissões,
timeouts, skips e critérios de falha permanecem inalterados.

| Gate local pré-publicação | Resultado |
|---|---|
| A Integridade Git | APROVADO: base/branches/migrations históricas preservadas |
| B Financeiro/concorrência | APROVADO COM RESSALVAS: cenários reais, AT limitado e escala P3 |
| C Contratos/RLS/ACL | APROVADO COM RESSALVAS: autorização/ACL/guardas verificadas, sem garantia universal |
| D UX/acessibilidade | APROVADO COM RESSALVAS: jornadas e axe/teclado/viewports, homologação física pendente |
| E Regressões locais | APROVADO, com1 skip histórico da demo explicitamente qualificado |
| F CI remoto | PENDENTE: não substituído por testes locais |
| G Codex | PENDENTE: ainda não solicitado neste checkpoint |
| H Merge | NÃO RECOMENDÁVEL antes de CI e parecer remoto efetivos |
