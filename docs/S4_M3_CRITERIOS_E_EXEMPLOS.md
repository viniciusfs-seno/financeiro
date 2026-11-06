# M3 — exemplos determinísticos e critérios de aceite propostos

Checkpoint de implementação local04/11/2026: aprovação funcional registrada;
provas técnicas abaixo não substituem homologação integral. A seção4 preserva
o resultado da preparação documental anterior, sem atribuí-lo à implementação.
Ver [relatório](S4_M3_RELATORIO_IMPLEMENTACAO.md) e
[contrato técnico](S4_M3_CONTRATO_TECNICO.md).

03/11/2026, elaboração original. Contrato D01–D11 aprovado em04/11/2026;
implementação local autorizada, mas aceites abaixo permanecem NE até execução.

Esclarecimentos aprovados acrescentam estas provas obrigatórias:

- M3-07/10: várias reservas na mesma conta sem transferência; aporte auxiliar
  não aumenta saldo/progresso/reserva; cenário não baixa a reserva persistida.
- M3-06/11/18: custo integral da compra nunca é deduzido além das parcelas no
  caixa; compras reais seguem agenda S2, sem total mensal de categoria nesta M3.
- M3-09: explorar sugestão estimada com receita qualificada informa condição
  e cobertura conservadora insuficiente; nenhuma aceitação cria reserva sem
  revalidar cobertura conservadora. Sugestão condicionada nunca posta dinheiro.
- M3-07/13: liberação/consumo real por operação própria validada e auditável;
  dedução única da reserva destinada, sem alteração persistida pela simulação.
Complementa [contrato](S4_M3_PACOTE_APROVACAO.md),
[decisões](S4_M3_MATRIZ_DECISOES.md) e
[arquitetura](S4_M3_ARQUITETURA_PROPOSTA.md).
Exemplos usam centavos inteiros e dados fictícios. Verificação aritmética de um
exemplo não é prova SQL, HTTP, concorrente, E2E ou homologação humana.

## 1. Exemplos fechados para deliberação

| Exemplo | Entradas e sequência | Resultado proposto |
| --- | --- | --- |
| EX01 Banco parcial | Base antes100000; D10000; pagamento efetivo4000 até B | C(B)=96000; resíduo6000; P(H)=90000. Não86000 nem80000 |
| EX02 Cartão representado | C(B)=100000; fatura30000 já inclui assinatura4000 vinculada | P(H)=70000, não66000. Após pagar10000: base90000 e restante20000, P(H) continua70000 |
| EX03 Cenários | C(B)=200000; aluguel100000; fatura30000; renda futura250000 | Conservador70000; estimado320000; saldo real200000. Renda ainda não recebida não financia reserva nova |
| EX04 Ponto baixo | Base10000; saída20000 amanhã; renda prevista100000 depois | Conservador mínimo−10000; estimado termina90000, mas tem mínimo−10000 antes da renda; compra adicional não demonstrada nesse intervalo |
| EX05 Margem/reservas | Base100000; saída40000; margem10000; reserva não destinada20000 | P mínimo60000; disponibilidade30000. Sugestões totais≤30000, sem reduzir saldo bancário |
| EX06 Reserva destinada | Base100000; custo futuro30000; reserva30000 cobrindo exatamente esse custo; margem10000 | Antes do custo A=60000; depois P=70000 e reserva hipotética remanescente0, A=60000. Não30000 por deduzir custo e reserva de novo. Reserva real não é baixada pela simulação |
| EX07 Maiores restos | B10001, pesos3 e2; sem mínimos/tetos restritivos | Quotas30003/5 e20002/5; pisos6000/4000; um centavo vai ao maior resto:6001/4000 |
| EX08 Teto | Mesmo B/pesos, primeira meta com capacidade5000 |5000/5001. Com segunda capacidade4000:5000/4000 e residual1001 explícito |
| EX09 Mínimos | B10000; mínimos6000 e5000 | Plano inviável; nenhuma reserva parcial. Se mínimos6000/4000 e tetos permitem:6000/4000 exatos |
| EX10 Empate | B1, duas metas mesmo peso e capacidade | UUID binário menor recebe1, outra0; trocar ordem visual não muda resultado |
| EX11 Parcelas | Compra10000, sem entrada/juros,3parcelas |3334/3333/3333; datas pelo ciclo explícito. Se terceira parcela está além de H, viabilidade completa não demonstrada |
| EX12 Progresso | Reserva20000; transferência própria comprovada20000 vinculada à mesma meta | Reservado20000 e prova20000 em painéis distintos, nunca progresso40000. Saldo consolidado não aumenta pela transferência |
| EX13 Projeto | Teto600000; realizado150000; estimativas restantes200000; reserva destinada100000 |25% do teto consumido; necessidade futura conhecida100000, se datas/cobertura completas. Não450000 inferidos do teto. Custo final conhecido350000, não teto+custos |
| EX14 Refund | Compra60000/3x; refund real10000 após fechamento | Consumo bruto60000/devolvido10000/líquido50000; caixa usa agenda S2 real de crédito, não primeira parcela reduzida por palpite |
| EX15 Desconhecido | Base100000; obrigação sem D/V e sem dispensa | Subtotal conhecido pode ser mostrado; total/disponibilidade incompletos. Não sugerir reservar100000 ou tratar obrigação como zero |
| EX16 Transferência | Transferir20000 entre contas incluídas no conjunto | Caixa consolidado inalterado; por conta muda. Destino fora do conjunto reduz liquidez selecionada uma vez, sem despesa de consumo nem reserva coberta fictícia no conjunto de origem |
| EX17 Vencido | Obrigação10000 com vencimento anterior a B, ainda devida | Pressão10000 em B, data original preservada; não lançar pagamento nem adicionar segundo registro de obrigação |

Os resultados EX01/02 pressupõem vínculo financeiro válido e decomposição completa.
Sem isso, deve haver revisão/incompletude, não deduplicação automática por valor.
EX13 não afirma financiamento completo se houver item desconhecido, conta externa,
reserva descoberta ou saída ainda sem data. EX14 não prescreve a fatura em que S2
aplica crédito; isso vem da agenda autorizada, inclusive após correções posteriores.

## 2. Matriz de aceite nova, independente dos87 históricos S4-A

**Todos os critérios M3 abaixo estão NE.** Camadas são requisitos de prova futura,
não resultados observados. D=domínio, PG=PostgreSQL/COMMIT, H=HTTP autenticado,
C=concorrência real, UI=componentes/E2E, HH=homologação humana.

| ID | Critério verificável / oráculo | Decisões | Camadas exigidas | Estado |
| --- | --- | --- | --- | --- |
| M3-01 | Base por corte não inclui futuro; transferências/abertura não viram renda; curva reconcilia com diário | D01/05 | D,PG,H,UI | NE |
| M3-02 | D ausente usa V qualificado; null≠0; desconhecido/revisão impede disponibilidade completa | D06 | D,PG,H,UI,HH | NE |
| M3-03 | Origem representada uma vez entre recorrência, avulsa, fato, item e fatura; coincidências não são dedup | D01/09/10 | D,PG,H,C,UI | NE |
| M3-04 | Margem e escopo explícitos; exclusão de conta não omite dívida sem prova; sem conta preferida presumida | D01 | D,PG,H,UI,HH | NE |
| M3-05 | Mínimo intermediário e saídas antes de receitas previstas detectam falta de caixa ocultada por saldo final | D05/06 | D,PG,H,UI | NE |
| M3-06 | Fatura parcial/crédito/refund substituem fluxos corretamente; compra não é pagamento, LF-02 não cria caixa | D06/07 | D,PG,H,UI | NE |
| M3-07 | Reserva não muda diário; cobertura destinada não duplica obrigação; perda posterior é sinalizada sem bloquear writer antigo | D01/04/11 | D,PG,H,C,UI | NE |
| M3-08 | Distribuição conserva B em centavos; tetos, mínimos, pausas, alvos e desempate estável corretos | D02/03 | D,PG,H,UI | NE |
| M3-09 | B congelado sem circularidade; plano antigo/revisão obsoleta não aceita nova reserva; residual explicado | D02/03/08 | D,PG,H,C,UI | NE |
| M3-10 | Prova de aporte é efetiva/exclusiva, não soma a reserva; correção/undo/release preservam histórico e reavaliam validade | D04 | D,PG,H,C,UI | NE |
| M3-11 | Simulação parcelada exata com custos/datas; fora de H ou taxa desconhecida impede garantia de viabilidade | D05/07 | D,PG,H,UI,HH | NE |
| M3-12 | Conversão/promoção idempotentes não criam fato S2 nem duplicam intenção, meta e compra real | D07/08 | D,PG,H,C,UI | NE |
| M3-13 | Duas conexões disputam reserva/prova/destinação; replay único; falha no COMMIT deixa zero efeito parcial | D01/04/08/11 | PG,H,C,UI | NE |
| M3-14 | Um custo computável por projeto; tags não somam; meta financia um projeto ativo; concorrência preserva unicidade | D09/10/11 | D,PG,H,C,UI | NE |
| M3-15 | A/B/anônimo, JSON original, UUIDs, datas, centavos e ACL; perda de resposta recupera UUID/payload e não duplica | Todas | PG,H,C,UI | NE |
| M3-16 | Cursor muda com dependência pertinente/fuso/virada; paginação só após avaliação completa; erro explícito por custo | D05/06 | PG,H,C,UI | NE |
| M3-17 | Correções S1/S2/refunds/undoS3 recompõem valores e identidades sem apagar recibos ou adotar substituto silenciosamente | D04/06/09/10 | D,PG,H,C,UI | NE |
| M3-18 | Teto não é custo/financiamento; consumo integral/estorno real e correção têm datas diferentes; sem rollover implícito | D10 | D,PG,H,UI,HH | NE |
| M3-19 |320/390/768/1440px, teclado, foco, temas, modo discreto, zoom e leitor/aparelho físico sem linguagem punitiva | Todas | UI,HH | NE |
| M3-20 | Regressões S0–Central intactas, migrations aditivas, writers antigos sem alterações, sem segredo/financeiro em artefatos | Todas | D,PG,H,C,UI | NE |

Há sobreposição entre camadas e critérios: não somar rótulos como casos independentes.
Nenhum teste de domínio substitui validação SQL; fixture privilegiada de guarda
não comprova autorização pública; HTTP concluído antes de COMMIT não prova sucesso.
Os87 critérios S4-A permanecem NE até homologação própria, sem transplante automático.

## 3. Estratégia de provas futura

**Domínio independente:** propriedades de conservação, ordem de entrada, limites
de bigint, água limitada por tetos, representação parcial, datas civis e curvas.
Oráculo em inteiros separado do construtor SQL; não copiar o mesmo algoritmo para
afirmar independência. Gerar casos pequenos exaustivos de pesos/capacidades.

**PostgreSQL/HTTP:** instalação limpa e upgrade sobre42 migrations populadas;
RLS/ACL com owner técnico real, usuário A/B/anônimo/JWT inválido, revisões e payloads
JSON de tipos errados; imagens anteriores/posteriores, evento/recibo divergentes,
plano extra/omitido e falha diferida; comprovar rollback após COMMIT recusado.
Replay idêntico depois de novas alterações retorna decisão original, não estado
financeiro atual. Mesmo UUID divergente nunca cria nova reserva/intenção.

**Concorrência controlada:** duas reservas no mesmo conjunto, duas metas com mesma
prova, promoção simultânea, destino de reserva disputado, mudança de contexto,
correção S1, refund/correção S2 e undoS3 durante espera. Executar as duas ordens,
observar locks reais e C0/C1; provar releitura e recusa de estado obsoleto. Writers
antigos devem continuar funcionando. AT-01/AT-06 têm provas por cenário, não
garantia universal; registrar snapshots/locks e limites encontrados.

**Desempenho:**1/100/500 séries e obrigações pertinentes, múltiplas versões,
projetos/metas, histórico ativo antigo, muitas parcelas/provas, janelas90dias e
12meses. Medir duração, buffers, loops, nós/cardinalidade e custo de COMMIT;
EXPLAIN com dados sintéticos. Comparar crescimento por dimensão, não só número
de séries. Dados de outro espaço não devem ampliar a leitura proporcionalmente.
Verificar paginação longa sem recalcular universo de forma quadrática evitável.
Recusar incompletude/custo sem elevar timeout8segundos. Um limite publicado é
limite de suporte, não promessa de que qualquer combinação nele cabe no orçamento.
Se houver recusa em caso de referência aceito pelo produto, registrar como gate
de escala pendente e decidir ajuste técnico, não omitir dados.

**Regressão integrada:** conferir scripts atuais antes de executar check/domínio,
SQL S0, SQL/API, concorrência, db:lint/advisors, web:typecheck/test/build/bundle,
demo e Auth Chromium/WebKit sequenciais. Usar somente stack local protegida,
reset após confirmar identidade/descarte, preservar volume e64 capturas. Distinguir
falha ambiental de produto; sem skip novo, relaxamento ou timeout maior. Nenhuma
execução pesada é necessária para esta etapa exclusivamente documental.

**Homologação:** pessoa distingue saldo real/projeção/reserva/aporte e compra
simulada/real; entende “indeterminado”, prazo não garantido e residual não alocado.
Testar leitor de tela real e aparelho físico separadamente de axe/viewport.
Não prometer M4/offline/notificação ou pagamento automático como parte da M3.

## 4. Evidências desta preparação

PR20 merge confirmado por GitHub/Git, main atualizada por fast-forward,
inventário42 SQL rastreados, branch histórica preservada, Docker sem containers,
volume existente. Arquivos de runtime e42 migrations não são alterados pelo pacote.
Checagem local documental:30 verificações de aritmética/inventário aprovadas,
incluindo17 exemplos catalogados,20 critérios NE e11 decisões;15 links locais
resolvidos nos quatro documentos novos; UTF-8 estrito/LF verificados nesses arquivos.
Não são30 testes do motor nem validação integral dos exemplos financeiros.
Diff de runtime,42 migrations e capturas contra a base incorporada permanece vazio;
busca de padrões reconhecíveis de tokens/chaves privadas nos novos documentos
não encontrou correspondências. Helper temporário removido, sem integração ao produto.
Os critérios M3 continuam NE. Nenhuma nova suíte de produto, reset ou migration foi executada.
Os resultados locais/remotos da Central mantêm seus SHAs e datas nos relatórios
originais, sem atribuí-los ao HEAD desta branch documental.

## 5. Rastreabilidade da implementação local —04/11/2026

Provas do domínio em `packages/domain/tests/planning.test.ts`. SQL/HTTP em
`supabase/tests/planning*.test.mjs`, concorrência com duas conexões observadas
em `planning-concurrency.test.mjs` e limite/última vaga em `planning-capacity.test.mjs`; UI em `planning.test.tsx` e
`apps/web/e2e-auth/planning.spec.ts`. Contagens finais e SHA no relatório.
Todas as linhas continuam **NE como aceite integral**; “exercitado” identifica
prova técnica parcial, não aprovação das jornadas nem homologação humana.

| Critério | Prova técnica implementada/exercitada | Limite de comprovação |
| --- | --- | --- |
| M3-01 | Curva domínio; SQL corte histórico/transferência no conjunto e para fora; HTTP projeção; UI separa saldo/curva | Recorte recomposto, sem promessa bitemporal |
| M3-02 | Domínio null; SQL item desconhecido e intenção card sem D; UI indeterminado | HH pendente; algumas dependências futuras recusam completude |
| M3-03 | SQL target avulsa/recorrência, compra real/fatura/pagamento; projeto exclusivo/tags | Combinações parciais com evidência futura são recusadas explicitamente |
| M3-04 | Política de contas/margem explícitas, transferências por escopo, validação UI | Hipóteses externas de financiamento não são inferidas |
| M3-05 | Oráculo domínio de mínimo intermediário; SQL conservador/estimado | HH pendente |
| M3-06 | SQL compra/fatura parcial/refund, consumo de reserva por liquidação; regressão C13 existente | Fatos S2 posteriores ao corte marcam incompletude |
| M3-07 | SQL cobertura da mesma saída uma vez; gasto real posterior descobre reserva; meta/projeto exigem revisão; corrida S1×reserva e jornada UI | Não garante cobertura após qualquer fato financeiro futuro |
| M3-08 | Casos exaustivos pequenos bigint;30comparações SQL com oráculo; mínimos/lote |99reservas por aceitação atômica |
| M3-09 | Sugestão estimada condicionada; aceitação conservadora; revisões e cursor | Sem acumulação automática de rodadas mensais |
| M3-10 | SQL transferência auxiliar exclusiva, não aditiva, correção posterior; corrida de duas metas | Não prova custódia nem toda cadeia possível de undo |
| M3-11 | Parcelas exatas e agenda explícita; simulação mantém cobertura; UI datas/custos | Limite de trabalho20000 e parcelas fora de H; HH pendente |
| M3-12 | SQL conversão de purchase/item única/imutável; E2E item→meta | Não cria compra real; atribuição financeira posterior é explícita |
| M3-13 | UUID concorrente, reserva concorrente, prova disputada, COMMIT recusado, teto1000/última vaga e rollback após linha intermediária | Não forçados todos os interleavings/deadlocks M3 |
| M3-14 | SQL custos exclusivos e tags; destinação divergente invalida financiamento completo | Rateio entre projetos não implementado; categorias detalhadas pendentes |
| M3-15 | Tipos JSON originais/A-B-anon/JWT inválido, ACL/RLS; replay SQL/HTTP e perda real de resposta E2E | Payload só em memória; reload/logout podem perder recuperação |
| M3-16 | Cursores tipados vinculados a identidade/revisão/fingerprint; contexto após espera; limite54000 | Meia-noite real e todas as combinações de paginação não forçadas |
| M3-17 | Correção S1, refund S2, undo S3 nas duas ordens; custos/provas reavaliados | Sem adoção silenciosa de substituto; generalização limitada aos casos |
| M3-18 | SQL custo bruto/refund/líquido e fatura distintos de orçamento/financiamento; UI projeto | Não inclui orçamento mensal por categoria/rollover; HH pendente |
| M3-19 | Viewports320/390/768/1440, axe, foco/Radix, temas e teclado | Leitor de tela real, aparelho físico e homologação humana pendentes |
| M3-20 | Regressão S0–Central, instalação limpa/upgrade e diff das42migrations incorporadas | CI remoto autorizado nesta auditoria; resultado próprio no Draft |

As14esperas reais do arquivo de concorrência, a corrida adicional da última
vaga, os demais testes SQL e os E2E têm sobreposição; não somar
rótulos como casos independentes. AT-01/AT-06 permanecem qualificados por cenário.
Os87aceites históricos S4-A continuam NE, separados desta matriz M3.

## 6. Recorte da auditoria independente —04/11/2026

Sem alterar os20NE integrais. `planning-audit.test.mjs` acrescenta cobertura
financeira de conta-fonte versus agregado, realização após liberação de custo,
correção de consumo/remanescente e duas ordens reais de disputa de custo entre
projetos. `installation/planning-upgrade.test.mjs` prova upgrade50→53 populado.
AM3-06 cobre evidências posteriores ao horizonte em recorrências e avulsas. Componentes confrontam resposta antiga após mudança de filtro e lacuna de cobertura;
jornada Auth exige orçamento indeterminado após gasto real que descobre reserva.

| Decisão | Estado da prova técnica neste recorte | Limites |
| --- | --- | --- |
| D01 | Comprovado nos cenários executados: mínimo, margem, vencidos, identidade e conta-fonte reconciliada | Completude parcial/fatos futuros e escala declarados |
| D02 | Comprovado nos cenários executados: pesos, tetos, maiores restos e conservação | Oráculo/casos finitos, não prova matemática universal da implementação |
| D03 | Comprovado nos cenários executados: mínimos inviáveis/residual/lote | Lote até99reservas |
| D04 | Parcialmente demonstrado: mesma conta, prova auxiliar, consumo/revisão/liberação | Custódia/alterações financeiras futuras não garantidas; histórico preservado |
| D05 | Parcialmente demonstrado: corte,90dias/12meses, todo percurso pertinente | Sem visão bitemporal e recusa por custo |
| D06 | Comprovado nos cenários executados: conservador/estimado e desconhecido | Receitas previstas não garantidas |
| D07 | Parcialmente demonstrado: custo integral/agenda/parcelas e S2 | Fatos futuros não representáveis recusados |
| D08 | Comprovado nos cenários executados: conversão estável/replay | Realização parcial exige revisão explícita |
| D09 | Comprovado nos cenários executados: custo exclusivo/tag e disputa real | Rateio computável não implementado |
| D10 | Parcialmente demonstrado: orçamento, bruto/líquido/financiamento distintos | Categorias detalhadas/homologação pendentes; mensal/rollover futuros |
| D11 | Parcialmente demonstrado: meta de um projeto, destinação correta e realização revisável | Todas as combinações de interleavings não provadas |

Homologação humana/aparelho/leitor físico: **não executada**. O fechamento da
auditoria passou467SQL/API, mas o Auth integral final ficou bloqueado por
timeouts WebKit legados. Sem publicação, CI novo ou revisão remota nesta rodada;
repetições dirigidas não aprovam o gate integral. Ver a auditoria independente.
