# S4-A — Auditoria adversarial do desenho técnico

**AUDITORIA DE PROPOSTA TÉCNICA — NÃO EQUIVALE A APROVAÇÃO DE IMPLEMENTAÇÃO.**

**Estado vigente após revisão da base `0c90e3c`: GATE A — apto para submeter o
desenho técnico à aprovação**, com os [protocolos concretos](S4_A_PROTOCOLOS_INTEGRIDADE.md).
LF-01/LF-02 aprovadas funcionalmente pelo proprietário nesta rodada. Seções1–9
preservam a auditoria anterior e seu gate B; **seção10 sucede seus estados e
pendências**, sem apagar severidades nem declarar resolução empírica.

28/10/2026. Base auditada: `e04e170`, branch
`docs/s3-encerramento-s4-preliminar`, árvore inicialmente limpa. S3 incorporada em
`5631ee30479f39ba15363b5a22b1998b75082126`. Inspeção exclusivamente estática:
nenhum banco, SQL, teste de produto, dependência ou infraestrutura foi executado.
As alterações desta rodada são documentais e propostas, não correções implementadas.

Fontes funcionais: [contrato](S4_A_CONTRATO_RECORRENCIAS.md),
[registro](S4_REGISTRO_DECISOES.md), [critérios](S4_A_CRITERIOS_ACEITE.md),
[PRD](specs/01_PRD_v1.0.md), [arquitetura](specs/02_ARQUITETURA_E_REGRAS_v1.0.md)
e [roadmap](specs/03_ROADMAP_E_CRITERIOS_v1.0.md). O
[plano](S4_PLANO_PRELIMINAR.md) e a [análise](S4_ANALISE_DECISOES.md) preservam
propostas históricas, inclusive alternativas sucedidas pelas aprovações atuais.
Objeto independente de crítica: [desenho técnico](S4_A_DESENHO_TECNICO_PROPOSTO.md).

## 1. Histórico — resultado e método da auditoria anterior

**Não apto, com bloqueios identificados**, para aprovação técnica irrestrita do
desenho completo. É possível revisar as correções propostas, mas ainda faltam
fechamento funcional LF-01/LF-02 e protocolos verificáveis de integridade/concorrência,
origens e consultas filtradas. Isso não revoga PF-P01 ou os demais aceites.

Foram registrados **8 achados de projeto: 0 P0, 2 P1, 6 P2, 0 P3**. Não são
oito bugs reproduzidos do aplicativo: S4 não existe. AT-02 demonstra uma lacuna
entre regra aprovada e representação de dados; AT-01/04 demonstram condições
de integridade insuficientemente especificadas; AT-03/07/08 são riscos ainda
dependentes de protocolo/prova; AT-05 é lacuna funcional; AT-06 é risco de guarda
diferida, não vulnerabilidade encontrada nas RPCs existentes.

AT-04 também corrige a redação literal da tabela original de alocações: ela
admitia várias origens por ocorrência e logo dizia “uma origem corrente por
ocorrência”. A exclusividade aprovada é da origem para uma ocorrência, não o
limite de uma origem por ocorrência. AT-08 identifica ainda LF-02, tensão de
transição entre dispensa E0 e compra devolvida com bruto positivo.

Para cada achado, a gravidade descreve o impacto potencial **se** o caminho
inseguro for implementado. Não atribuir P1 ao produto atual nem alegar exploração.
As demonstrações são interleavings e contraexemplos lógicos, não testes executados.
Mitigação escrita não resolve riscos empíricos nem equivale a aprovação técnica.

### Evidências de código, imutáveis nesta rodada

As linhas abaixo referem-se à base `e04e170`; arquivos não foram alterados.

| Ref. | Arquivo / trecho | Comportamento comprovado por leitura |
| --- | --- | --- |
| E01 | [Domínio](../packages/domain/src/index.ts), linhas49–76 e79–85 | Datas1900–9999; addMonthsClamped usa o dia da entrada, dateInMonth usa dia preferido; sinais/naturezas distintos |
| E02 | [S1-D](../supabase/migrations/20261015050000_s1d_corrections.sql), linhas43–132 | Pedido/replay; categorias/contas antes do lock original116; inversão na data original, substituto e recibo na mesma transação |
| E03 | [S2 comandos](../supabase/migrations/20261016011000_s2_card_operations.sql), linhas129–174 e195–233 | Pedido140, cartão153, revisão156–157; compra corrigida por reversão/substituto, refund pela raiz; escrita de agenda/crédito |
| E04 | [S2 modelo](../supabase/migrations/20261016010000_s2_card_model.sql), linhas49–67 e145–171 | reversal_of e purchase_root_id têm papéis distintos; agenda filtra data e revisão; aplicação de crédito não vira caixa |
| E05 | [S3 helpers](../supabase/migrations/20261024061811_s3_imports.sql), linhas124–155 | import_entry_effective exclui corrigidos e não admite compra; lineage identifica descendentes, não os associa por si |
| E06 | [S3 confirmar](../supabase/migrations/20261024061811_s3_imports.sql), linhas340–368 | Pedido→espaço S3→cartões→categorias/regras→contas→originais→linhas; prévia recalculada sob locks |
| E07 | [S3 undo](../supabase/migrations/20261024061811_s3_imports.sql), linhas454–517 | Pedido→espaço S3→contas→originais/linhas; só criados são compensados; claims desativados; manuais observados não neutralizados |
| E08 | [S0 acesso](../supabase/migrations/20261014190000_s0_foundation.sql), linhas139–190; [S1-C](../supabase/migrations/20261015030000_s1c_operation_model.sql), linhas70–77 | Proprietário do espaço é autoridade, não membership compartilhado; grants e RLS são camadas distintas |
| E09 | [Guarda S2](../supabase/migrations/20261016012000_s2_card_integrity.sql), linhas2–3,27–54 e175–180 | Definer privado lê conjunto completo; autoria comparada ao proprietário persistido; trigger diferida e EXECUTE privado revogado |
| E10 | [Lookup bounds S3](../supabase/migrations/20261027130000_s3_import_lookup_bounds.sql), linhas28–47 e50–75 | Restringe cabeçalho/partida antes de funções e guarda cara; não é índice mágico nem otimização automaticamente transferível |
| E11 | [Cadeia S3](../supabase/tests/imports-chain.test.mjs), linhas7,19–39,128–169,185–216; [correções](../supabase/tests/corrections.test.mjs), linhas147–175 | Há harness com COMMIT real, falha diferida e corridas nas duas ordens observando locks; leitura não reexecuta resultados |
| E12 | [HTTP histórico](../supabase/tests/imports-history-http.test.mjs), linhas8–56; [limite HTTP](../supabase/tests/imports-http-limit.test.mjs) | Regressões reais de lote500/histórico, recibo/undo/replay a preservar; não provam custo S4 |
| E13 | [UI importação](../apps/web/src/features/imports/Imports.tsx), funções edit/consult/confirm e linhas20–25 | Revisão inválida é erro acionável, não sucesso; confirmação preparada não é autoridade de banco |

Contratos preservados: [S0](DECISOES_S0.md),
[S1-D](S1_D_CONTRATO_COMPENSACAO.md),
[S2](S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md) e
[S3 D1–D7](S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md). Seus requisitos prevalecem
sobre simplificações sugeridas no desenho. Nenhuma mudança desses contratos foi necessária.

## 2. Achados detalhados

### AT-01 — P1 — Fechamento das origens e snapshot após espera não especificados

- **Classe:** lacuna técnica demonstrável; consequência concorrente condicional,
  não falha executada. Desenho original §8.2 fala em conjunto preliminar de origens,
  sem fixar que inclui alocações existentes nos comandos sem nova origem.
- **Pré-condições/cenário:** D100, pagamento X40 já vinculado. A revisa D para40
  por abatimento; payload só contém ocorrência/D. B corrige X para30 (E02).
- **Caminho de falha:** A bloqueia apenas origens novas (nenhuma), lê E40; B
  neutraliza X; A pode gravar recibo de atendimento integral sem revisão correta.
  Outra variante: A espera no lock e releitura fica no snapshot anterior à espera.
- **Invariante/impacto:** revisão financeira deve refletir origens efetivas sob
  proteção; recibo não pode apresentar um atendimento já obsoleto antes da decisão.
  Não há alteração de saldo S4, mas pode haver falsa conclusão de acompanhamento.
- **Evidência:** desenho original §7/8.2; E02/E03/E06 revalidam após locks;
  helper de efetividade E05 é STABLE, não um mecanismo de sincronização.
- **Correção proposta:** fechar conjunto com todas as alocações correntes da
  ocorrência, origens antigas liberadas no comando, novas, substitutos selecionados
  e referências de cartão relevantes. Para conjuntos mistos: cartões ordenados
  antes de originais S1-D ordenados, depois espaço/revisões S4. Relê-las em nova
  instrução após espera; mudança do conjunto obriga rollback/conflito, não lock tardio.
- **Teste futuro TA01:** correção/undo/refund entre prévia, lock e confirmação,
  incluindo revisão de D sem origens novas; capturar espera e COMMIT nas duas
  ordens. A64/A65/A18/A30. Não basta testar apenas a função de vínculo.
- **Aprovação funcional:** não, preserva revisão existente. **Residual:** prova
  de snapshots, FKs e deadlock em PostgreSQL obrigatória, P1 não encerrado empiricamente.

### AT-02 — P2 — Slot protegido sem vínculo explícito às condições preservadas

- **Classe:** lacuna concreta modelo→contrato, identificada por contraexemplo.
- **Pré-condições:** V100, janeiro protegido por E40; nova versão110 vigente em
  dezembro para livres. Contrato §3.3/A05 exige janeiro ainda100.
- **Falha:** modelo original §3 tem identidade/nominal, mas não referência às
  condições aplicadas ao proteger o slot. Gerar por última vigência e sobrepor
  somente alocação ou D faz janeiro herdar110, embora não tenha sido revisado.
- **Invariante/impacto:** proteger intenção/história, não apenas identidade e E;
  valor/meio/direção não podem mudar por leitura ou nova versão global.
- **Evidência:** contrato §3.3/4 e A05/A22/A54 versus tabela de entidades original;
  E01 só fornece aritmética de datas, não resolve a escolha da versão.
- **Correção proposta:** materialização protegida fixa referência à versão e
  condições aplicadas, com eventos próprios para futuras revisões explícitas.
  Não congelar efetividade financeira; dispensas e liberações continuam protegendo.
- **Teste TA02:** reajuste, troca de meio e nova cadência com slots livres e
  protegidos, comparar projeção canônica inteira, não apenas quantidade de IDs.
- **Aprovação funcional:** não para preservar condições já aprovadas. **Residual:**
  schema/guarda de versão e prova SQL/TS ainda pendentes; proposta textual revisada.

### AT-03 — P2 — Cursor de pendências não pode ser validado só por revisão S4

- **Classe:** risco já reconhecido em §4.1 original, ainda sem protocolo suficiente.
- **Pré-condições:** primeira página filtrada por não atendidas; fato é corrigido
  entre páginas sem escrever metadados S4. A revisão S4 não muda (E02/E07).
- **Falha condicional:** ocorrência antes atendida entra antes do cursor e nunca
  aparece na travessia; inversa pode alterar totais. Mesmo cursor S4 passa.
- **Invariante/impacto:** não prometer conjunto filtrado completo/estável por um
  token que não representa as dependências financeiras.
- **Evidência:** desenho §4.1 admite atendimento ao vivo; A41 exige revisão de
  conjunto incompatível; E05 e E07 mostram mudanças financeiras sem revisão S4.
- **Proposta:** calendário por chaves/data S4 com E ao vivo rotulado; para filtro
  financeiro, consulta delimitada deve formar conjunto autorizado de dependências
  e fingerprint determinístico completo, revalidado antes de emitir nova página.
  Se mudou, recusar cursor e reiniciar. Não salvar snapshot em GET nem alterar
  RPC antiga para incrementar revisão S4. Alternativa de lista sem estabilidade
  de filtro não pode ser adotada como se cumprisse A41.
- **Teste TA03:** neutralização/refund/undo entre páginas faz token conflitar;
  várias ocorrências mesma data e exceção nominal externa não duplicam nem somem.
- **Aprovação funcional:** não se preserva A41; reduzir garantia requer decisão.
  **Residual:** protocolo/fingerprint e custo ainda abertos; gate bloqueado.

### AT-04 — P2 — Exclusividade de origem não basta para provar capacidade e liberações

- **Classe:** redação contraditória N→1 na tabela original §3 e insuficiência de
  especificação das constraints, não bypass existente. “Uma origem corrente por
  ocorrência” contradiz a pluralidade admitida na mesma célula; substituir por
  “cada origem corrente pertence a no máximo uma ocorrência” sem mudar o aceite.
- **Pré-condições:** origem100 alocada40; liberação, nova associação ou aumento
  e replay históricos. Trilha é append-only, ocupação tem só ocorrência titular.
- **Falha condicional:** unicidade titular não impede dois registros ativos40+80
  na mesma ocorrência; somar toda a trilha pode contar alocação já liberada ou
  rejeitar uma liberação legítima porque a origem foi neutralizada.
- **Invariante/impacto:** N→1, soma atual <= capacidade, histórico não vira dinheiro.
- **Evidência:** desenho §3/5.1; contrato §6; E05 distingue efetividade, E07 não
  atualiza tabelas S4. Constraint única não calcula soma nem consulta evento de liberação.
- **Proposta:** projeção de ocupação com geração/revisão e alocações correntes
  reconstruível da trilha; unicidade canônica, soma por origem e conferência de
  correspondência no COMMIT. Separar integridade estrutural eterna de elegibilidade
  de novas alocações. Desassociação de evidência inválida deve continuar possível.
- **Teste TA04:** 40+80, aliases, 40→liberação→80, replay antigo, dupla liberação,
  correção entre operações e DML privilegiado incompleto; A18/A25/A27/A30/A43.
- **Aprovação funcional:** não para enforcement; N↔N continua fora. **Residual:**
  escolher projeção mínima e comprovar guardas sem varredura quadrática.

### AT-05 — P2 — Reabertura aprovada, mas destino do devido não está totalmente fechado

- **Classe:** lacuna funcional LF-01, não contradição do aceite PF-P01.
- **Pré-condições:** D100 confirmado, depois dispensa integral sem E positivo;
  fornecedor volta a cobrar, mas novo montante ainda não conhecido.
- **Falha:** restaurar D100 automaticamente apresenta confirmação antiga como
  nova; exigir D obrigatório impede reabrir sem quantia; permitir D desconhecido
  é outra jornada. O pedido aprova nova confirmação quando aplicável sem escolher
  explicitamente entre as duas últimas opções nesse caso.
- **Invariante/impacto:** dispensa, desconhecido e devido confirmado não se confundem;
  nenhum acompanhamento falso de obrigação revisada.
- **Evidência:** PF-P01 §2.4 do pedido; contrato §5.1; A-DC02/A-DC08/PF-A02.
- **Alternativas:** (A) reabrir cobrança monetária sempre com novo D>0 explícito;
  (B) reabrir com D desconhecido quando não houver valor, confirmar D depois.
  Recomenda-se B, coerente com conta variável, **ainda não aprovada**. Nenhuma opção
  reativa evidências liberadas/inválidas ou retoma a série por consequência.
- **Teste TA05:** reabertura com D50 novo (A62) e caso LF-01 sem valor após decisão;
  revisar dispensada com evidência histórica inválida e série cancelada.
- **Nova aprovação funcional:** sim, somente LF-01; PF-P01 permanece aprovada.
  **Residual:** bloqueio funcional específico, sem inventar sua solução no desenho.

### AT-06 — P1 — Guarda diferida não pode depender da visibilidade/JWT do chamador no COMMIT

- **Classe:** risco de desenho em aberto; não falha reproduzida em S0–S3.
- **Pré-condições:** operação de A gera metadados; identidade/role muda antes da
  execução das constraints diferidas, ou há escrita privilegiada incompleta de teste.
- **Falha condicional:** guarda invoker vê zero linhas por RLS, considera zero
  alocação/nenhuma inconsistência e permite metadados incompletos; outra variante
  compara autoria ao JWT tardio e rejeita operação íntegra sem razão contratual.
- **Invariante/impacto:** integridade não pode ser provada pela ausência de dados
  visíveis; nem JWT/GUC manipulado é prova persistida de uma operação.
- **Evidência:** desenho §8.1/8.3 não especifica papel executor das guardas;
  E09 usa definer privado, lê conjunto completo e proprietário persistido;
  E08 separa grants, RLS e comandos. E11 contém testes diferidos a usar como padrão.
- **Proposta:** guardas novas privadas definer com search_path fixo, EXECUTE
  revogado, leitura completa delimitada pelo espaço/IDs persistidos; conferir
  autoria contra proprietário e recibo, não confiar em GUC nem somar conjunto
  oculto. Comandos continuam autenticando JWT atual antes do replay/escrita.
- **Teste TA06:** A/B/anônimo em todas as entidades, troca de JWT/role antes do
  COMMIT, payload/ocupação/recibo incompletos; rollback integral e sem vazamento.
- **Aprovação funcional:** não; privilégios/assinaturas precisam de revisão
  técnica. **Residual:** prova no PostgreSQL e ACLs concretas obrigatórias; P1 aberto empiricamente.

### AT-07 — P2 — Janela limitada não limita automaticamente custo de vencidos e histórico

- **Classe:** hipótese de desempenho não medida, com caminho de custo identificado.
- **Pré-condições:** centenas de séries desde1900, muitas versões/eventos, janela90dias,
  indicador de vencidos externos e filtro por E, cada página repetindo expansão.
- **Falha potencial:** janela12meses reduz saída, mas indicador global pode expandir
  décadas e consultar fatos por slot; trilha reprocessada por linha vira custo
  multiplicativo. Uma página pequena pode esconder trabalho histórico enorme.
- **Invariante/impacto:** operação utilizável no timeout8s, cobertura honesta e
  leitura sem materialização. Não foi comprovado timeout S4, que não existe.
- **Evidência:** desenho §4.1/9 ainda deixa acesso externo genérico; E10 é a
  evidência concreta da necessidade de restringir antes de função cara na S3.
- **Proposta:** ordinal aritmético por janela, segmentos indexados, controles
  correntes de calendário e busca por faixas; medir separadamente existência de
  atrasado, filtro financeiro e recomposição. Se indicador não puder ser completo,
  responder completude indeterminada/erro explícito, nunca afirmar ausência.
  Política de UX desse fallback precisa revisão se mudar o compromisso A42.
- **Teste TA07:** matriz seção7 com contadores de expansões/loops, mesma carga
  em outro espaço, páginas repetidas e histórico longo; erro não deixa mutação.
- **Aprovação funcional:** não para melhorar acesso; reduzir cobertura exige
  aceite. **Residual:** algoritmo e orçamento mensurável do indicador, sem benchmark.

### AT-08 — P2 — Contexto de cartão e dispensa após devolução integral incompletos

- **Classe:** risco técnico do adaptador e lacuna funcional LF-02 demonstrada por
  confronto de regras S4; não é conflito ou bug encontrado na S2.
- **Pré-condições:** compra100 vinculada40; refund20 posterior, compra corrigida
  com substituto80 mantendo a raiz; consulta por corte anterior/posterior ao refund.
- **Falha condicional:** adaptador que só procura reversal_of considera compra
  efetiva e pode omitir revisão por devolução; usar raiz como origem de capacidade
  pode confundir original/substituto, ou usar refund futuro no corte anterior.
  Outra borda: compra100 totalmente devolvida continua efetiva/bruto100, líquido0.
  Contrato §7.2 menciona dispensa após devolução, mas PF-P01 permite dispensa
  integral sem atendimento positivo. Não há regra aprovada que converta bruto
  em E0, nem que crie D0 ou apague o vínculo para simular essa transição.
- **Invariante/impacto:** bruto/líquido, fonte de capacidade, revisão e datas
  separados; sem falsa quitação, rateio ou segunda despesa.
- **Evidência:** E03 linhas93–111 e195–220; E04; desenho §2.1/6 menciona relação de
  reversão, mas precisa especificar a resposta por corte e contexto de raiz/revisão.
- **Proposta:** origem de capacidade por compra/transação efetiva selecionada;
  raiz só para buscar refunds e cadeia. Retornar efetividade, data/magnitude
  bruta, devoluções líquidas até C, revisão S2 e motivo de revisão. Refund
  ambíguo não é rateado; histórico S2 aplica correções em suas datas originais.
  Para LF-02, comparar manter acompanhamento em revisão até contrato próprio
  versus contratar resolução explícita de ocorrência devolvida, sem tratá-la
  como pagamento/dispensa E0. Recomenda-se não criar conclusão automática e
  deliberar a operação específica; nenhuma alternativa é aprovada nesta auditoria.
- **Teste TA08:** A14/A15/A29/A38/A65, refund corrigido, três substituições,
  corte antes do refund e correção de pagamento de fatura; E não vira caixa.
  Incluir refund integral/bruto positivo e a transição LF-02 após deliberação.
- **Aprovação funcional:** sim para LF-02; detalhes de leitura já contratados
  não exigem nova regra. Resolver refund ambíguo automaticamente também exigiria
  contrato próprio. **Residual:** LF-02, contrato do adaptador e teste SQL/COMMIT.

## 3. Demonstrações de calendário e identidade

São provas condicionais do modelo lógico com os ajustes propostos, não prova
de que uma futura migration os implementará corretamente.

| Propriedade | Demonstração / contraexemplo controlado | Obrigação de enforcement |
| --- | --- | --- |
| Um slot, uma identidade | K=(espaço,série,segmento,ordinal). Preço100→110 e data28/02→02/03 não alteram K. Inserções concorrentes usam a mesma chave | Unicidade composta, materialização atômica e CAS; TA02/A21/A35 |
| Segmento novo não recria protegida | Corte nominal encerra cauda livre antiga; recusa qualquer protegida atravessada; nova âncora começa na vigência nova sem sobreposição nominal | Guarda de transição por série; união não deduplica séries por valor/data; A06/A31 |
| Protegida não herda versão em massa | Fixar condições/version_id ao proteger, e não só D/alocação; exceção individual sobrepõe a versão fixada | Ajuste AT-02; A05/A22/A54 |
| Reagendada não some | Buscar nominal na janela e exceções ajustadas para dentro; substituir representação nominal pela mesma K, aplicar cursor depois da união | Índice da data ajustada, ordenação total K, revisão de cursor; TA03/A35/A41 |
| Mesma data não é duplicata | Fevereiro adiado e março nominal podem coincidir; K distinto conserva ambos | Sem unique por data/valor; sem DISTINCT financeiro que colapse multiplicidade |
| Pausa/cancelamento/dispensa sobrevivem | Intervalos/eventos persistidos prevalecem na expansão; leitura não escreve nem cria recuperação automática | Eventos imutáveis, escolha de versão/corte determinística; A07/A08/A54/A67 |
| Retomada não reinicia ordinal | Índice do slot deriva da âncora/segmento, não da contagem de ocorrências emitidas | A04/A07, anos bissextos e bordas1900–9999; E01 |

Sem AT-02, a chave estável por si não preserva as condições. Sem protocolo de
AT-03, paginação de pendências não fica correta só por usar keyset. Não prometer
ausência de desaparecimento se o conjunto muda sem revisão reconhecida.

## 4. Matriz de V, D, E e ciclo financeiro

| Estado / operação | Resultado funcional esperado, sem novo dinheiro | Prova futura |
| --- | --- | --- |
| D desconhecido, E0 | Não atendida; V informa estimativa ou null, não devido | A02/A50/A51 |
| D desconhecido, E40 | Atendimento40 conhecido, restante desconhecido; não quitada | A26/A36 |
| D100, E40 / E100 | Parcial60 / integral, se sem revisão pendente | A09/A10 |
| D100, E110 | Excesso10, sem crédito automático nem reutilização em outra ocorrência | A11/A43 |
| D100→40, E40 por concessão real | Abatimento auditável, atendida, pagamentos preservados | A59/A60 |
| D100→20, E40 | Excesso20/revisão, não apagar excesso | A61 |
| Dispensa E0 com Vnull/0/50 | Estado próprio não pago, sem D monetário zero; mesmo slot | A56–A58 |
| Reabrir com novo D50 explícito | Mesma identidade, devido novo, evidências históricas não ressuscitam | A62/A63; sem valor novo depende LF-01 |
| D40 após abatimento, E40 corrigido para30 | E antigo inválido, nova associação explícita; D40 continua, resto10 depois | A65; não ajustar D automaticamente |
| Evidência neutralizada ou liberada | Não compõe E atual; histórico e recibo persistem | A16/A17/A27 |
| Compra100 com refund20 | Bruto100/líquido80 e revisão; alocação parcial ambígua não autoriza rateio | A29/A38/TA08 |
| Pix200 para dois meses100 | Uma ocorrência pode receber100; resto100 não partilhado; outra não quitada | A25, A-DC03 |

Um vínculo com D confirmado não comprova liquidação legal. Para cartão, atendimento
é consumo/obrigação, nunca saída bancária por assinatura; pagamento de fatura não
é nova evidência de consumo. A-DC04 continua limitando o significado dos rótulos.

### Interações S1/S2/S3 examinadas

1. Manual corrigido: E02 registra inversão e substituto, E05 exclui original.
   Leitura derivada pode invalidar vínculo sem trigger nas tabelas antigas.
2. Compra estornada: E03 cria refund distinto; compra pode continuar efetiva.
   Só efetividade booleana não substitui contexto bruto/líquido/revisão (AT-08).
3. Importação criou despesa e foi desfeita: E07 chama S1-D; fato deixa de efetivo,
   E cai e revisão reaparece, sem segunda compensação S4.
4. Observação manual desfeita: E07 não compensa manual; claim inativo não zera E.
5. Substituto diferente: antiga alocação permanece histórica, nova origem exige
   seleção/cadeia/capacidade; D não muda automaticamente para caber no pagamento.
6. Fatura parcialmente paga: agenda E04 mostra agregado, sem rateio por compra;
   S4 não atribui pagamento100 da fatura300 à assinatura40.
7. Refund ambíguo: conserva fatos, origem e revisão, podendo continuar não resolvido
   conforme AJ-03; nem abatimento PF-P01 decide destinação de devolução por si.
8. Efetividade muda concorrente: AT-01 requer mesmos locks de escritores e
   snapshot fresco; se correção ocorre depois do COMMIT legítimo, estado atual
   muda sem reescrever o recibo original. Não bloquear essa correção posterior.

**Sincronização:** nenhum motivo demonstrado para trigger ou mudança em guard
S0–S3. Leitura conjunta derivada + proteção do comando novo pode cumprir o modelo.
Não aprovar cache de E cuja correção exigiria interceptar todos os fluxos antigos.
Se a futura implementação exigir essa integração, apresentar nova proposta e
regressões antes de alterar qualquer função antiga ou seu contrato.

## 5. Concorrência — grafo de locks e resultados

### 5.1 Comparação com a base real

S0 toma contas compartilhadas antes da postagem ([integridade](../supabase/migrations/20261014200000_s0_integrity.sql),
linha76). S1-D segue pedido→categoria/contas→original (E02), e o substituto chama
operações S1 já existentes. S2 segue pedido→cartão→dependentes (E03). S3 confirmar
toma espaço S3 antes de cartões/contas/originais (E06); undo tem espaço S3 antes
de contas/originais (E07). Esses caminhos **não solicitam lock S4** hoje.

Proposta revisada: pedido S4/replay → fechamento de dependências → cartões por UUID
→ originais bancários por UUID → espaço S4 → controles/revisões S4 em ordem fixa.
Nenhum lock S3, conta SHARE/UPDATE, categoria SHARE/UPDATE ou linha de classificação
é adquirido tardiamente pelo comando S4. Sem chamadas de escrita S1/S2/S3.
FKs e eventuais locks de contexto ainda precisam de inventário físico completo;
uma lista de advisory locks não é prova total de deadlock.

Contraexemplo evitado: A segura espaço S4 e espera original X; B segura original
X e espera espaço S4. A ordem proposta proíbe A adquirir X depois de espaço S4.
Outra inversão evitada: A segura original e tenta conta SHARE; escritor antigo
segura conta incompatível e espera original. S4 não deve introduzir esse passo.
Não afirmar que tais ciclos já aconteceram: são caminhos condicionais proibidos.

Snapshots: lock seguido de leitura na mesma instrução pode conservar snapshot
anterior à espera. Releitura deve ser nova instrução em comando apropriado;
volatilidade do wrapper/helper precisa revisão, sem marcar funções leitoras
IMMUTABLE por conveniência. Referências oficiais:
[locks PostgreSQL17](https://www.postgresql.org/docs/17/explicit-locking.html) e
[volatilidade/snapshots](https://www.postgresql.org/docs/17/xfunc-volatility.html).

### 5.2 Matriz mínima obrigatória

Notação **L**: pedido/replay; fechamento completo AT-01; cartões→originais antes
de espaço/revisões S4; releitura e CAS. **G**: guardas AT-04/06 no COMMIT.
Todas as linhas exigem ambos os sentidos, observação de espera/locks, rollback
integral na recusa e retry apenas com revisão nova; resposta perdida usa mesmo UUID.

| Corrida / estado inicial | Locks e ordem | Resultado permitido | Deve falhar integralmente / COMMIT |
| --- | --- | --- | --- |
| D100/E40: confirmar D×vincular mais60 | L inclui X40 já vinculado e Y60 novo | Primeiro commit define revisão; segundo revisa antes de confirmar | Não aceitar D/E de revisões distintas; G confere evento/recibo/ocupação |
| X100 livre: vínculo×vínculo | Mesmo lock original/cartão, depois ocupação S4 | Um vence; replay igual devolve mesmo | Outro titular ou soma>100 recusa; G global não só por ocorrência |
| X40 efetivo: correção×vínculo | Compartilhar original E02 ou cartão E03; sem S4 em antigo | Vínculo antes da correção pode ser válido e depois invalidado | Se correção venceu, snapshot antigo não associa; sem seguir substituto |
| Despesa criada/observada S3: undo×associação | Antigo espaço S3→contas→original; S4 original→espaço S4 sem conta tardia | Criação desfeita invalida E; observação desfeita conserva manual | Nunca bloquear undo por mera FK S4 ou transformar claim em efetividade |
| Compra efetiva: refund×atendimento | Mesmo cartão, revisão S2 e contexto por corte | Primeiro decide revisão; posterior refund atualiza leitura para revisão | Não concluir quitação ignorando refund já conhecido; G não rateia |
| Ocorrência parcial: reagendar×vincular | L e CAS ocorrência; pagamento continua com data própria | Nova data ajustada com mesma identidade | Payload com expectativa velha recusa, sem mover diário |
| Fato histórico: arquivar×vincular | Conta: arquivamento não exige lock original e não invalida passado; cartão: lock S2 | Histórico efetivo elegível; futuro configuração pendente | Origem alheia/neutralizada ou nova postagem comum não passam |
| E0: dispensar×confirmar D | L ocorrência; D e intenção no mesmo controle de revisão | Uma decisão explícita vence | Confirmação de D não reabre dispensa implicitamente; G separa estados |
| E0: dispensar×vincular X40 | L inclui nova origem e controle da ocorrência | Vínculo primeiro => dispensa antiga conflita; dispensa primeiro => vínculo antigo conflita | Não gravar E positivo mais dispensa integral silenciosamente; A64 |
| Dispensada protegida: reabrir×cancelar série | L, revisão série+ocorrência, respeitar protegida | Cancelar livres não apaga histórico; reabertura explícita mantém chave | Não retomar série ou cancelar protegida sem revisão; borda LF-01/estado deve ser fechada |
| Âncora/cadência×páginas | Escrita serializa série; leitura usa snapshot e cursor revisionado, sem lock de escrita | Página antiga recebe conflito quando contexto alterou | Nunca unir segmentos de duas revisões como conjunto completo |

Replay autorizado retorna recibo original mesmo se fato foi corrigido, ocorrência
reaberta ou origem desassociada depois. Não executar a transição antiga novamente.
No timeout HTTP, consultar recibo e estado por caminhos autorizados; não presumir
rollback/sucesso pelo erro de rede. Preservar falhas diferidas reais E11.

## 6. RLS, privilégios e integridade por camada

| Entidades / tentativa | Proteção necessária | Limite e teste futuro |
| --- | --- | --- |
| Séries/versões/segmentos/ocorrências: espaço forjado | RLS SELECT owner; FK composta; comando deriva espaço do contexto pronto | Membership não concede colaboração S4; A20/TA06 |
| D/dispensa/reabertura: escrever estado diretamente | Sem DML de cliente; comando CAS; tipos positivos e estado discriminado; evento/recibo completos no COMMIT | Não confiar no botão nem em D=0 para dispensar; A52/A56–A64 |
| Alocação: fato/conta/cartão de B, alias ou soma excedida | Autorização e elegibilidade no servidor; FK composta, canonização, ocupação global e G | FK sozinha não prova natureza/capacidade; A18/A28/TA04 |
| Recibo de outro usuário e UUID divergente | Autorizar antes do replay; consulta por espaço autorizado; comparar payload integral | UUID não é senha/capacidade; A19/A20/A63 |
| Calendário/histórico filtrados por ID de B | Restringir antes de expandir/join, RLS/definer estreito com verificação explícita | Erros não revelam valores nem existência de outros espaços |
| Conta/cartão arquivado | Verificar propriedade/efetividade, não usar archived como autorização | Sem reativação, substituição ou postagem; A44–A49 |
| JWT/role alterado antes do COMMIT | Guarda privada definer lê o conjunto persistido e valida autoria/recibo contra owner | AT-06, sem grant de helper ao cliente |
| Atualizar E/saldo/paid ou apagar trilha | Estado financeiro derivado, projeção de controle sem DML e imutabilidade de eventos | Nem recibo nem cache substituem diário/agenda |

Proposta de menor privilégio é compatível com E08/E09; **não há RLS/grants S4
implementados para declarar aprovados**. Papéis/exposição de views/funções precisam
de revisão física; funções novas não podem herdar EXECUTE PUBLIC inadvertidamente.
Fonte oficial: [Row Security PostgreSQL17](https://www.postgresql.org/docs/17/ddl-rowsecurity.html).

Constraints: tipos, positividade, chaves, unicidade, mesmo espaço e referências.
Comandos transacionais: contexto/JWT, revisão, intenção, capacidade global e
elegibilidade atual sob locks. Guardas diferidas: correspondência completa entre
eventos/projeções/ocupação/recibo e autoria, inclusive escritas privilegiadas
incompletas. Histórico estrutural continua válido se o fato depois for corrigido.
Nada exige validade financeira eterna que bloqueie as operações existentes.

## 7. Desempenho — critérios mensuráveis propostos

Não há medição S4. E10/E12 fundamentam a necessidade de medir o caminho HTTP e
histórico crescente, não permitem extrapolar desempenho aprovado da S3.

| Cenário futuro | Instrumentação / critério proposto |
| --- | --- |
| 1/100/500 séries e controle1000, semanal90dias/12meses | Medir expansão completa e páginas50/100; ordinais gerados limitados por séries×slots na janela mais exceções pertinentes, não idade total da série |
| 1/10/100 segmentos e versões por série, décadas de histórico | Planos mostram acesso por espaço/série/vigência; nenhum evento histórico é relido para cada slot se há projeção corrente válida |
| 100/1000/10000 alocações/liberações em mesmo e outro espaço | Contar linhas/loops/buffers de canonização, efetividade e G; conjunto de fatos delimitado antes de funções; não soma de trilha global por alocação |
| Vencidos externos e filtro financeiro, correção entre páginas | Medir fingerprint e existência separadamente; completude verdadeira; nada de O(história×páginas×slots) oculto por página curta |
| 1/10/100 origens por comando, correção e undo concorrentes | Medir espera e tempo de execução separados; grafos de locks, rollback, recibos e COMMIT corretos |
| HTTP contínuo, primeiras e repetidas consultas, antes/depois de estatísticas | Cinco repetições controladas por cenário, guardar todas as falhas, min/mediana/máximo e planos sem payloads bancários |

Gate de implementação futuro proposto: todas as execuções da matriz suportada
concluem com SQL8s vigente, nenhuma truncagem e igualdade dos resultados com
oráculo BigInt/expansão independente. Não basta mediana rápida com cancelamentos.
Separar planejamento/execução, waits/CPU/I/O, limites do ambiente e conjuntos
globais versus autorizados. O teto funcional de12meses não é um benchmark.
Limites técnicos de séries/itens só serão fechados depois da prova e revisão,
sem importar500 da S3, materializar em GET ou ampliar timeout para esconder falha.

## 8. Rastreabilidade das 17 decisões aprovadas

Legenda: **S** suficiente como regra de projeto; **I** especificação incompleta;
**E** validação empírica obrigatória; **D** decisão adicional; **C** contradição
entre modelo anterior e regra (ajuste proposto, não implementação). Toda linha
tem E; S não é teste aprovado nem aprovação técnica.

| Decisão | Invariante | Estrutura proposta | Operação | Achado/risco | Teste futuro | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| A-DC01 | Identidade não muda com preço/data individual | K + segmento/cortes + condições fixadas | Revisar/reagendar | AT-02, R01/R10 | A04/A06/A31/A35/TA02 | C anterior; ajuste proposto; E |
| A-DC02 | V/D/E e excesso separados | Evento D positivo, alocações válidas, estado próprio de dispensa | Confirmar/revisar D | AT-01/04/05 | A09–A11/A26/A36/A59–A61 | S, I em LF-01; E |
| A-DC03 | N→1 e soma<=capacidade | Origem canônica/ocupação/revisão e liberações | Vincular/desassociar | AT-04 | A18/A25/A27/A43/TA04 | I física; E |
| A-DC04 | Compra não é caixa/pagamento de fatura | Origem compra, raiz refund, agenda S2 referenciada | Vínculo cartão/leitura | AT-08 | A14/A15/A39/TA08 | S regra, I adaptador; E |
| A-DC05 | Evidência corrigida não continua atendendo | Validade derivada, cadeia e liberação histórica | Reassociar/ler após undo | AT-01/06/08 | A16/A17/A65/TA01 | I locks/guarda; E |
| A-DC06 | Datas distintas e revisão preservadas | Nominal/ajustada/fato/instante separados | Reagendar/vincular | AT-03 | A12/A35/A41 | S, I cursor; E |
| A-DC07 | Livre muda, protegida não é apagada | Versão aplicada + eventos/cortes | Revisar/pausar/cancelar | AT-02 | A05–A08/A31/A54 | C anterior, ajuste; E |
| A-DC08 | Desconhecido e vencido não somem | Qualidade/estado e corte recomposto | Consultar histórico/vencidos | AT-03/07 | A02/A37/A42/A55/A66 | I acesso/custo; E |
| A-DC09 | Refund/excesso não fabrica dinheiro | Bruto/líquido e revisão sem rateio | Consultar/revisar D | AT-08 | A29/A34/A38/A61 | S regra, I leitura, D LF-02; E |
| A-DC10 | Janela/cobertura explícitas sem truncar | Range/cursor/contexto, indicador externo | Consultar/paginar | AT-03/07 | A40–A42/TA03/TA07 | I protocolo; E |
| AJ-01 | Calendário estrutural segmenta prospectivamente | Segmento sem sobreposição e K | Revisar âncora/frequência | AT-02, R01 | A06/A31 | S condicionada às guardas; E |
| AJ-02 | D atual, só fatos até C, revisão sinalizada | Evento D + efetividade/corte e trilha | Consultar recomposição | AT-08 | A37/A55/A66 | S regra, I adaptador; E |
| AJ-03 | Devolução ambígua pode continuar pendente | Contexto refund/revisão | Ler/revisar | AT-08 | A38/TA08 | S regra; E |
| AJ-04 | Data ajustada seleciona sem outra identidade | União por K e cursor pós-união | Consultar calendário | AT-03 | A35/A41/A42/A67 | I protocolo; E |
| PF-A01 | Arquivado preserva passado e exige revisão futura | Referência própria/configuração derivada | Vincular histórico/revisar meio | AT-01, R09 | A44–A49 | S regra; E |
| PF-A02 | Null/zero/D positivo/dispensa diferentes | Estado discriminado + evento imutável | Confirmar D/dispensar | AT-05/06 | A50–A55 | S regra; E |
| PF-P01 | Dispensa E0, abatimento por D, reabertura explícita | Eventos de D/dispensa/reabertura + revisões | Dispensar/abater/reabrir | AT-01/05/06/08 | A56–A67/TA05/TA08 | S núcleo; D LF-01/LF-02; I técnica; E |

## 9. Hipóteses descartadas, pendências e gate

### Descartadas por evidência estática, com alcance limitado

- Não é necessário criar dinheiro para vínculo: nenhuma regra aprovada exige
  isso, e ledger/agenda existentes são referências suficientes. Não se provou
  que uma futura implementação respeitará a restrição.
- Inatividade de claim não invalida necessariamente manual: E07 distingue
  observação de criação, logo não usar active como critério S4.
- Mesma data/valor não precisa colapsar slots: identidade inclui série/segmento/
  ordinal; duas cobranças legítimas coincidentes são possíveis.
- addMonthsClamped isolado não resolve âncora recorrente: E01 prova que depende
  do dia recebido. dateInMonth com preferência original evita deriva conceitual.
- Pagamento de fatura e crédito não comprovam consumo novo ou liquidação por
  assinatura; S2 não oferece rateio por item. Não construir inferência inexistente.
- Nenhuma necessidade demonstrada de alterar migration de cache/Panorama,
  claims ou contratos S0–S3. Nenhuma falha nova desses módulos foi reproduzida.

### Bloqueios para o gate completo

1. LF-01: proprietário decidir reabertura monetária sem montante conhecido
   (nova confirmação obrigatória no comando ou devido desconhecido permitido).
   LF-02: compatibilizar dispensa E0 com compra devolvida integralmente que ainda
   possui atendimento bruto positivo; não converter bruto em líquido por inferência.
2. AT-01/06: fechar especificação de dependências, snapshots, papéis das guardas
   e grafo completo; anexar plano obrigatório de prova empírica. P1 não pode
   ser chamado resolvido apenas pela redação proposta.
3. AT-03/07: protocolo de filtro financeiro/paginação/vencidos com completude
   e algoritmo de custo delimitado; não substituir por aviso genérico de risco.
4. AT-02/04/08: consolidar representação física mínima de condições protegidas,
   ocupação/liberação e leitura tipada de fatos/refunds por corte. Revisão técnica
   explícita, sem presumir aceitação das alternativas recomendadas.

Não há contradição demonstrada entre PF-P01 e S0–S3. A-DC03 continua impedindo
rateio N↔N; PF-P01 só revisa o devido da ocorrência, não a capacidade do fato.
O bloqueio é de completude/verificabilidade do desenho e das bordas LF-01/LF-02, não
alegação de regressão do aplicativo existente ou de falha dinâmica de segurança.

**Parecer final: NÃO APTO, COM BLOQUEIOS IDENTIFICADOS.** Não recomendar aprovação
técnica irrestrita enquanto os itens acima permanecerem abertos. Aprovar função
não é autorizar implementação. Próximo checkpoint: deliberar LF-01/LF-02 e revisar os
protocolos/contratos técnicos concretos; só depois pedir autorização de execução.

### Verificação documental desta rodada

Preservados os55 critérios anteriores, acrescentados A56–A67: **67 NE**.
TA01–TA08 descrevem testes técnicos futuros, não execuções nem aprovações.
R01–R15 originais continuam identificáveis no desenho; esta auditoria não os
converte em bugs comprovados. Verificações executadas: UTF-8,145 referências
locais com destino existente, IDs das17 decisões/8 achados/15 riscos,67 critérios
NE com as55 linhas anteriores idênticas e diff exclusivamente documental.
Código, migrations, contratos S0–S3, specs, plano/análise históricos e lockfile
intactos. Nenhum temporário/log de `.supabase/` está versionado; o validador
documental local permanece ignorado. Nenhum resultado histórico S3 foi reescrito
como execução nova, e nenhum teste de produto ou banco foi executado.

## 10. Reavaliação após LF-01/LF-02 — base `0c90e3c`

Pedido do proprietário “consolidar LF-01/LF-02, resolver bloqueios P1 e reavaliar
prontidão técnica”,28/10/2026. Aprovação funcional não é aprovação do protocolo.
As decisões anteriores estão preservadas; critérios A01–A67 não foram editados.
Acrescentados A68–A79, todos NE. Código, contratos e migrations S0–S3 continuam
somente inspecionados. Nenhum teste/benchmark/banco foi executado.

### 10.1 Resultado específico dos oito achados

| ID / severidade original | Situação anterior | Resolução proposta / evidência documental | Risco residual / prova futura | Estado atualizado |
| --- | --- | --- | --- | --- |
| AT-01 P1 | Conjunto incompleto e snapshot pós-espera genérico | Protocolos §2/4/5/9: L00–L09, existentes+novas, C0/C1, contexto SHARE antes de cartões/originais e controles S4, nova instrução após espera, sem lock tardio | Papel/locks implícitos e modo da API a conferir; PG01–PG05/PG14 com espera real e COMMIT; não afirmar ausência de deadlock | Protocolo proposto, aguardando validação |
| AT-02 P2 | Proteção não especificava condições aplicadas | Protocolos §3/8/10: K única, cabeça com version_id/condições fixadas, transição de segmento e revisão explícita de protegida | DDL e geração SQL/TS a provar em PG07; não congelar efetividade financeira | Resolvido conceitualmente no desenho |
| AT-03 P2 | Revisão S4 não cobria filtro financeiro | Protocolos §10.2: universo delimitado U, dependências completas antes do cursor, nova comparação a cada página, erro/reinício se mudou | Custo O(páginas×dependências U), concorrência e igualdade de conjunto em PG15; sem snapshot persistido em consulta | Protocolo proposto, aguardando validação |
| AT-04 P2 | Cardinalidade ambígua e ocupação sem soma/liberação | Protocolos §3/5/8: uma atribuição corrente por origem, substituição auditável, titular exclusivo, controles confrontados com trilha no COMMIT | Unicidades/guarda de conjunto e aliases, PG02/PG08/PG12 | Resolvido conceitualmente no desenho |
| AT-05 P2 | LF-01 aguardava escolha de D | LF-01 aprovada; contrato §5.1 e OP09: reabre com D desconhecido, não restaura D antigo nem vínculos inválidos; confirma D depois | PG10/A68–A71, estado histórico e concorrência; sem quitação automática | Resolvido conceitualmente no desenho |
| AT-06 P1 | Papel/conjunto da guarda e prova de autorização incompletos | Protocolos §3/8: manifesto interno inacessível ao cliente, plano exato, autor persistido, FKs/constraints imediatas e guardas definer privadas de conjunto completo, sem JWT/GUC tardios | Titular/ACL no banco a verificar; PG06/PG12/PG13 tentam DML direto, troca de JWT e falha diferida | Protocolo proposto, aguardando validação |
| AT-07 P2 | Janela não limitava indicador/vencidos/histórico | Protocolos §10.3/11: ordinais/faixas de livres menos intervalos/protegidas; materializados por índice de ajustada, avaliar fatos só desses IDs; erro em vez de falso completo | Carga e planos PG16; crescimento por materializados/eventos ainda custa e precisa benchmark8s | Protocolo proposto, aguardando validação |
| AT-08 P2 | Contexto S2 incompleto e LF-02 pendente | LF-02 aprovada; contrato §7.3 e OP10: prova de compra/refund real integral por raiz e aplicabilidade à ocorrência; preservar bruto/líquido e reavaliar conclusão | Ambiguidade/obrigação ainda exigível continua revisão; PG03/PG05/PG11/A72–A79; sem rateio ou crédito novo | Protocolo proposto, aguardando validação |

Severidades originais continuam2P1/6P2. “Resolvido conceitualmente” significa que
há representação coerente, não que PostgreSQL a implementa. Não há achado marcado
como resolvido empiricamente ou permissão implícita de executar testes agora.

### 10.2 Análise de AT-01 — plausibilidade e limites

Inventário no protocolo aponta símbolos/linhas reais: S0 lock_entry_for_line
toma UPDATE em cabeçalho de postagem; S1-D toma categoria/contas antes de original;
S2 serializa por cartão; S3 mantém espaço S3 antes de recursos financeiros.
Novos comandos S4 tomam contexto SHARE antes desses recursos e **não** pedem
locks de conta/categoria após original nem chamam mutações antigas. Linhas de
classificação pertinentes usam advisory após originais e antes de S4, como S3;
classify_personal_movement205–250 toma categoria antes da linha238, sem voltar
ao original. S4 não adquire categoria após essa linha.
FKs a identidades imutáveis não são FK à condição “efetivo para sempre”.

Um comando por transação RPC, sem composição com mutações antigas, é precondição
explícita. C0/C1 detecta uma origem acrescentada enquanto se aguardava S4; rollback
substitui aquisição tardia. Manifesto/revisões registram o conjunto efetivamente
examinado. Guardas não adquirem novos locks financeiros no fim. Prova de grafo é
condicional ao DDL/volatilidade/papéis efetivos e ao isolamento Read Committed.
Não inferir compatibilidade de composição SQL arbitrária a partir dessa análise.

Não foi identificada necessidade de modificar S0–S3 para esse protocolo. Se o
DDL futuro introduzir pai mutável, lock incompatível ou extensão não examinada,
essa parte retorna ao gate B antes de executar. Proteção de fatos antigos não
pode ser trocada por bloqueio novo de correção/desfazer.

### 10.3 Análise de AT-06 — garantia por camada

Autorização atual precede locks/replay; RLS restringe leituras por owner, sem DML
cliente. Manifesto privado com plano exato e transação impede usar recibo velho
como autorização para linhas novas. Constraints imediatas conferem tipos/chaves;
guardas diferidas conferem conjunto completo de eventos, controles, fatos/provas
e recibo, com autoria persistida contra owner. Troca de JWT não reduz seu conjunto.
Search_path fixo, qualificação e revogação de EXECUTE fazem parte do protocolo,
nunca um helper privilegiado genérico para consulta do usuário.

Guarda não promete proteger contra DBA que altere a própria segurança; isso não
é bypass de papel da aplicação. DML acidental/indevidamente permitido em tabelas
de negócio continua sujeito ao manifesto inacessível, unicidade, imutabilidade
e conferência de conjunto no COMMIT. O protocolo separa garantia especificada,
implementação inexistente e provas PG06/12/13 ainda não executadas.

### 10.4 Rastreabilidade vigente — 19 decisões

Todas as linhas exigem validação futura. OP, IN e PG são definidos no protocolo;
não são endpoints ou testes implementados. A matriz anterior de17 permanece histórica.

| Decisão funcional | Invariante | Operação | Mecanismo proposto | Achado | Teste futuro |
| --- | --- | --- | --- | --- | --- |
| A-DC01 | IN02/03 | Revisar/reagendar/materializar | K, segmentos disjuntos e versão aplicada | AT-02 | A04/A06/A31/A35; PG07 |
| A-DC02 | IN05/06/07 | OP03/04/08 | D explícito e E agregado revalidado | AT-01/05 | A09–A11/A59–A61; PG01/09 |
| A-DC03 | IN04 | OP01/02/05 | Controle canônico, titular único e atribuição corrente | AT-04 | A18/A25/A43; PG02/08 |
| A-DC04 | IN01/05/12 | OP01/10/leitura | Compra/fatura/caixa distintos, sem rateio | AT-08 | A14/A15/A39/A79; PG03/11 |
| A-DC05 | IN05/08/12 | OP05/06/leitura | Efetividade derivada, cadeia e eventos de liberação | AT-01/06/08 | A16/A17/A65/A76; PG01/04/11 |
| A-DC06 | IN02/05 | Reagendar/OP01 | Data ajustada versus efetiva, sem mudar diário | AT-03 | A12/A35; PG07/15 |
| A-DC07 | IN03/08 | Revisar/pausar/cancelar | Protegidas fixadas e cortes prospectivos | AT-02 | A05–A08/A31; PG07 |
| A-DC08 | IN06/11 | Consultar/recompor | Null qualificado, D atual e fatos até C, indicador exato | AT-03/07 | A37/A42/A66; PG15/16 |
| A-DC09 | IN04/12 | OP04/10/leitura | Bruto/líquido e revisão; sem crédito S4 | AT-08 | A29/A38/A61/A72–A79; PG11 |
| A-DC10 | IN11 | Consultar/paginar | U/cursor/dependências completos,90dias/12meses | AT-03/07 | A40–A42; PG15/16 |
| AJ-01 | IN02/03 | Revisar segmento | Âncora permanente cria segmento, não perde protegidas | AT-02 | A06/A31; PG07 |
| AJ-02 | IN05/08 | Recompor/OP04 | D atual e corte factual, trilha do conhecimento separada | AT-08 | A37/A66/A77; PG11/15 |
| AJ-03 | IN12 | Ler/revisar/OP10 | Ambiguidade impede conclusão/rateio | AT-08 | A38/A74/A75; PG11 |
| AJ-04 | IN02/11 | Consultar/reagendar | União por K antes do cursor, acesso externo | AT-03 | A35/A41/A42/A78; PG15 |
| PF-A01 | IN01/05 | OP01/revisar meio | Fato histórico efetivo versus recurso futuro pendente | AT-01 | A44–A49; PG14 |
| PF-A02 | IN06/08 | OP03/07 | Vnull/V0/Dpositivo/dispensa discriminados | AT-05/06 | A50–A58; PG09/13 |
| PF-P01 | IN06/07/08 | OP07/08/09 | Dispensa E0, abatimento por D, reabertura e replay | AT-01/05/06 | A56–A71; PG09/10/12 |
| LF-01 | IN02/06/09 | OP09/03 | Reabre com D desconhecido, nova confirmação depois | AT-05 | A68–A71; PG10/12 |
| LF-02 | IN01/08/12 | OP10/leitura | Prova integral e aplicabilidade, conclusão derivada reavaliada | AT-08 | A72–A79; PG05/11 |

### 10.5 Novo gate

**GATE A — APTO PARA SUBMETER O DESENHO TÉCNICO À APROVAÇÃO.**

Motivos: LF-01/LF-02 fecham as escolhas funcionais anteriores; AT-01 tem conjunto,
ordem, releitura e conflitos especificados; AT-06 tem papéis/conjuntos/manifesto
e guardas definidos; cada P2 tem mecanismo e teste futuro identificáveis. Não há
contradição bloqueante demonstrada no modelo recomendado nem dependência de
mudança não analisada em S0–S3. Paginação e vencidos têm algoritmo concreto e
falha explícita, sem reduzir a garantia de completude ou alterar o timeout8s.

O gate é de **submissão do desenho**, não aprovação irrestrita de implementação.
Não exige fingir provas empíricas antes de autorização. Permanecem riscos de
tradução física, papel executor, comportamento de locks/FKs, planos e desempenho,
cuja validação está especificada em PG01–PG16. Nenhum desses testes foi executado.
Nenhuma assinatura, migration ou privilégio foi aprovado pelo agente.

Próximo checkpoint: proprietário revisar/aceitar ou ajustar os protocolos,
modelo físico e schemas/ACLs detalhados; só depois autorizar expressamente a
implementação e sua regressão. Não iniciar execução automaticamente.

### 10.6 Verificação documental desta rodada

Validador local, sem banco ou teste de produto: nove arquivos Markdown em UTF-8,
169 links locais existentes, 67 linhas anteriores de critérios preservadas
literalmente e 79 cenários com status NE. Conferidos os 19 IDs de decisões,
oito achados com severidades originais, 15 riscos anteriores, 12 invariantes,
dez fases de locks, dez operações e 16 grupos de testes PostgreSQL futuros.
O diff não altera código, migrations, contratos S0–S3 ou fontes canônicas.
O validador temporário permanece ignorado e fora do commit. Essas verificações
não demonstram comportamento transacional, desempenho ou segurança em execução.
