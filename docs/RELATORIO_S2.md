# S2 — Cartões e calendário

**Estado atualizado em 23/10/2026: S2 concluída e incorporada à main.**
[PR #11](https://github.com/viniciusfs-seno/financeiro/pull/11) encerrado por merge
`38845f13ce72e23061e93c88095efa846e09ccf8`. Workflow
[#80](https://github.com/viniciusfs-seno/financeiro/actions/runs/40050610657),
head `6fcde07`, aprovado em `core`, `database`, `web` e `first-use`.
Inclui a correção Windows LF/CRLF: banco 73/73. O CI final confirmou Auth 60/60.
As tabelas e medições abaixo preservam os resultados originais de 16/10.
Resultados desta manutenção em [RELATORIO_MANUTENCAO_POS_S2.md](RELATORIO_MANUTENCAO_POS_S2.md).
Plano D1–D6 e complemento de correções/integridade aprovados pelo proprietário.
S0/S1 da base original `2789bdc` foram preservadas no merge da S2. Nenhum merge, deploy, serviço pago,
projeto Supabase hospedado ou migration remota foi executado pelo agente.

## Comportamento implementado

- Cartão manual sem dívida inicial, passivo exclusivo, limite informativo, conta
  preferida, arquivamento auditável e calendário versionado. Não adota legado.
- Compra no crédito em 1–120 parcelas, centavos exatos e agenda atômica. Consumo
  integral e passivo na compra; caixa somente no pagamento.
- Pagamento parcial/total/antecipado por fatura, sem exceder o restante disponível
  nem duplicar despesa. Dívida vencida permanece na fatura; sem juros inventados.
- Estorno parcial/total na data efetiva do crédito, vinculado à compra; crédito
  rastreável entre ciclos, sem recebimento bancário ou receita fictícia.
- Correção de compra/pagamento/estorno: original imutável, inversão na data original,
  cancelamento ou substituto atômico, motivo/autor/instante. Pagamentos reais não
  são apagados ao corrigir compra. Limites de estorno e dependências são validados.
- Categorias opcionais nas compras, catálogo S1 reutilizado, classificação auditável
  sem contas/saldos por categoria. Não há uma despesa por parcela.
- Leitura exata por corte, histórico de cartão com cursor, consumo separado de
  fluxo de caixa e projeção conservadora limitada a cartões conhecidos até o horizonte.
- Prévia no banco usa o contrato real em subtransação obrigatoriamente desfeita.
  Inclui validação das constraints; não persiste recibo, diário, agenda ou rascunho.

## Contratos e segurança

Migrations aditivas `20261016010000` a `20261016017000`; anteriores preservadas.
Nove tabelas novas com RLS owner-only e somente SELECT autorizado. Escritas passam
por RPC transacional. FKs por espaço, recibos e registros append-only, revisão
otimista, UUID estável e comparação integral de payload no replay.

- `mutate_personal_card(uuid,uuid,text,text,jsonb)`: criar, ajustar, versionar ciclo,
  comprar, pagar, estornar, corrigir e classificar. Lock da requisição antes do
  cartão; operações concorrentes não podem confirmar com revisão desatualizada.
- `get_personal_cards(date,date,uuid,uuid,integer,date)`: saldos/agenda, histórico,
  consumo, fluxo e projeção, com autorização explícita pelo espaço pessoal atual.
- `preview_personal_card(uuid,uuid,text,text,jsonb)`: mesma validação financeira,
  com rollback obrigatório antes de retornar efeitos simulados.

Essas três assinaturas são definers intencionais: nenhuma escrita direta e
helpers privados sem EXECUTE público. A leitura reutiliza helpers privados de
agenda após autenticar o proprietário; não permite selecionar espaço alheio.
As exceções do advisor são exatas e documentadas no script, sem liberação genérica
para outras funções. Testes SQL/API A/B/anon validam a autorização real.

A RPC S0 mantém assinatura, seis naturezas e comportamento para contas antigas.
Para passivos gerenciados S2, guarda diferida no COMMIT exige o conjunto integral
de partidas, metadados, agenda e recibo, inclusive em postagem pela RPC S0.
Novas naturezas `card_refund`/`card_reversal` são exclusivas da orquestração S2.
Não substituem a compensação S1-D nem alteram sua semântica.

Auditoria de créditos registra aplicações derivadas por revisão e data de corte.
A operação preserva o fuso de referência usado, evitando reinterpretar sua data
de auditoria após eventual mudança do fuso do espaço. Guardas não dependem da
identidade ativa no momento do COMMIT para enxergar evidências completas.

A validação de 120 parcelas revelou custo de 39,55 s quando cada trigger repetia
a conferência de todo o cartão. Um cache técnico privado, indexado por `xid8` e
cartão, registra somente épocas de invalidação/validação, sem saldos. Cada INSERT
invalida a prova **antes** das constraints; alterações após uma primeira conferência
exigem nova validação completa. O cliente não escreve/lê esse cache e um GUC
forjado não autoriza pular guardas. RLS restritiva false protege a tabela privada.

O cache é unlogged e descartável, com limpeza interna de transações anteriores;
sua perda apenas força revalidação. Não substitui diário, agenda ou auditoria.
Após a otimização, o cenário SQL de 120 parcelas passou em 0,93 s na regressão final, e prévia/gravação
de 120 parcelas passaram também via HTTP com os limites atuais, sem aumentar timeout.

Consultas e guardas seguem as referências oficiais de
[RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security),
[constraint triggers PostgreSQL](https://www.postgresql.org/docs/17/sql-createtrigger.html)
e [segurança de funções PostgreSQL](https://www.postgresql.org/docs/17/sql-createfunction.html).
Checks oficiais complementam, sem substituir, os testes funcionais/autorização.

## Verificações reais da entrega

| Verificação | Resultado registrado |
| --- | --- |
| `npm run check` | Aprovado: lint, tipagem e domínio 19/19 |
| `npm run test:sql` | S0 aprovado, transação desfeita |
| Regressão completa SQL/API | 66/66 aprovados, sem skips, 114,24 s; inclui as 51 regressões S0/S1 e 15 novas S2 |
| S2 após otimização de validação | 15/15 SQL/API aprovados, 29,91 s, incluindo limite 120 e troca de JWT no COMMIT |
| Agregados S2 acima do inteiro seguro | Teste isolado aprovado: 9900000000000001 centavos preservados como texto |
| Concorrência ampliada | Teste com conexões reais aprovado após a regressão completa: replay e UUIDs distintos em pagamento/pagamento, estorno/estorno, ciclo/pagamento e correção/pagamento; saldo final reconciliado |
| `db:lint` | Aprovado, sem erro/warning de schema |
| Splinter oficial | 36 achados, nenhum bloqueante: 11 WARN de assinaturas definer intencionais (oito S0/S1 e três S2); 25 INFO (15 FKs sem índice e dez índices ainda não usados) |
| Componentes/contratos web | 46/46 aprovados, incluindo preservação durante refresh e corrida de foco |
| Build local e bundle | Tipagem/build aprovados; configuração pública presente e chave administrativa ausente |
| E2E Auth local (S2 + jornadas compartilhadas S1) | 20/20 aprovados em Chromium/WebKit, 6,7 min; suíte Auth integral 60 casos reservada ao CI |
| E2E demonstração | 17 aprovados em Chromium/WebKit, 4,9 min; uma captura duplicada WebKit intencionalmente pulada, sem pular teste funcional |
| Recriação final do schema atual | Reset local completo até 160 e aplicação local da 170 aprovados, antes da regressão 66/66 |

Node 24.14.0 e ferramentas fixadas existentes, sem dependências novas. Testes de
banco e E2E pesado são sequenciais no Windows. O CI final foi confirmado no
workflow #80; as medições desta seção permanecem históricas da entrega original.

## Falhas encontradas e correções

- Retomada Windows em 23/10/2026: a migration 160 não encontrava seu marcador LF
  no corpo original preservado com CRLF pelo PostgreSQL. Correção, evidência
  direta, regressões e resultados desta reinstalação estão em
  [DIAGNOSTICO_WINDOWS_S2.md](DIAGNOSTICO_WINDOWS_S2.md); as medições abaixo
  permanecem históricas da entrega original.

- Sintaxe de CASE nas condições PL/pgSQL e warnings de casts/volatilidade/variáveis
  foram corrigidos antes da aprovação do lint oficial.
- Uma execução inicial SQL começou antes de terminar o reset e falhou por schema
  ainda incompleto. Foi descartada e repetida com stack pronta. Uma verificação de
  bundle também foi invalidada por consultar a stack durante reset e refeita depois.
- WebKit expôs perda de valor no formulário durante atualização de fundo. O fluxo
  de loading podia desmontar a edição; agora o modal permanece montado e guarda o
  cartão/revisão da abertura. Um teste de componente verifica o mesmo campo/valor
  durante refresh e que a revisão não é atualizada silenciosamente. A jornada
  WebKit 390 px passou após a correção, sem aumentar timeouts.
- Um teste reproduziu deterministicamente o foco sendo roubado por frame tardio
  após digitação. A troca de foco agora ocorre antes da pintura; a regressão passou.
- O advisor apontou RLS sem política explícita no cache técnico já privado. Foi
  adicionada política restritiva false; não foi criada exceção para esse achado.
- A execução Auth completa anterior parou com 42 aprovados e uma falha WebKit,
  mantendo a asserção de ausência de exceções. A execução
  final local passou com 20/20, mantendo essa asserção em todos os seis cenários S2.
  A suíte Auth integral tem 60 casos e seu resultado no SHA final é registrado no PR.
- O cenário de categoria usava uma busca exata por texto de label que não resolvia
  o select. O teste passou a selecionar pelo papel/nome acessíveis; o fluxo real,
  a classificação e a preservação após arquivamento passaram nos dois motores.

## Interface e design

Tokens neutros/azul-petróleo, temas e componentes acessíveis S1 preservados.
Navegação própria de cartões em desktop/celular; visão detalhada evita repetir
o painel geral, favorece ações e lista acessível de vencimentos. Revisão destaca
dados solicitados e efeitos calculados pelo banco, com faturas afetadas.

Valores usam `Money`/bigint, inclusive modo discreto e campos de edição. Formulários
ficam somente na memória. Uma resposta perdida após COMMIT é recuperada repetindo
o pedido completo; comprovante sem payload não substitui validação no servidor.
Capturas controladas usam somente fixtures fictícias:

| Tela | Desktop | Celular |
| --- | --- | --- |
| Cartão e calendário | [1440 px](evidencias/s2/cartoes-1440.png) | [390 px](evidencias/s2/cartoes-390.png) |
| Revisão de compra e parcelas | [1440 px](evidencias/s2/revisao-compra-1440.png) | [390 px](evidencias/s2/revisao-compra-390.png) |
| Revisão de correção | [1440 px](evidencias/s2/revisao-correcao-1440.png) | [390 px](evidencias/s2/revisao-correcao-390.png) |
| Tema escuro | [1440 px](evidencias/s2/cartoes-escuro-1440.png) | [390 px](evidencias/s2/cartoes-escuro-390.png) |
| Modo discreto | [1440 px](evidencias/s2/cartoes-discreto-1440.png) | [390 px](evidencias/s2/cartoes-discreto-390.png) |

[Crédito após corrigir compra paga](evidencias/s2/credito-correcao-1440.png).
Nenhum trace, vídeo, storageState ou credencial de Auth foi anexado.

## Critérios de aceite — avaliação objetiva

| Critério | Evidência e avaliação |
| --- | --- |
| Precisão e parcelas T02 | Domínio e SQL: 10000/3 = 3334+3333+3333; 1–120 parcelas; agregados acima do inteiro seguro preservados. Aprovado localmente. |
| Consumo versus caixa T03 | Compra 600/3 mantém caixa e reconhece consumo/passivo uma vez; pagamento reduz caixa/passivo sem nova despesa. SQL/API aprovados. |
| Pagamentos T04 | Parcial, total, antecipação, excesso recusado e concorrência real por conexão. SQL/API aprovados. |
| Estorno/crédito/correção T09 | Crédito para ciclo seguinte uma vez; compra paga corrigida preserva pagamento; cancelamento/substituto; dependências e rollback integral. SQL/API aprovados. |
| Calendário T13/T14 | Fechamento, bissexto, meses curtos, ano, limites civis, três fusos e vigência futura preservando parcelas existentes. Domínio/SQL aprovados. |
| Corte e projeção | Eventos posteriores não diminuem dívida histórica; projeção considera somente compromissos de cartões conhecidos. SQL/API aprovados. |
| Isolamento e autorização | Dois usuários reais de Auth e anônimo; DML direto, helpers, IDs cruzados e bypass S0 negados. SQL/API aprovados. |
| Atomicidade/idempotência | Replay integral, UUID divergente, CAS, COMMIT incompleto, partidas extras após validação e JWT trocado no COMMIT. SQL/API aprovados. |
| Interface e regressão S0/S1 | Componentes 46/46; E2E Auth local 20/20; demonstração 17 aprovados/uma captura duplicada pulada; build e bundle aprovados. CI final #80 aprovado, com Auth integral 60/60 confirmado separadamente. |

A S2 foi aceita e incorporada pelo proprietário no PR #11, merge `38845f1`.
O workflow #80 confirmou os quatro jobs e a suíte Auth integral. Os resultados
locais acima continuam históricos, sem inferir nova execução a partir do merge.
O projeto permanece exclusivamente local; S3 não foi iniciada.

## Limites preservados

Sem dívida inicial de cartão ou adoção automática de lançamentos/contas antigas;
sem deslocamento automático por feriados; sem juros, IOF, rotativo, renegociação,
devolução bancária de crédito ou execução de pagamento bancário. Limite apenas
informativo. Configuração nova não realoca parcelas já comprometidas.

Projeção cobre somente cartões gerenciados conhecidos; outras obrigações e receitas
previstas não foram inventadas. Importadores, recorrências, planejamento avançado,
gamificação e S3 não foram iniciados. S2 local não equivale a beta: exportação,
exclusão, privacidade operacional e backup/restauração permanecem pendentes, assim
como avaliação humana com leitor de tela e aparelhos físicos.
Os testes não constituem ensaio de carga prolongado com milhares de operações por
cartão; leituras/guardas percorrem histórico. Medir esse cenário antes de ampliar
uso, junto dos avisos informativos de índices, sem relaxar integridade para acelerar.

Reprodução e recuperação em [GUIA_USO_LOCAL_S2.md](GUIA_USO_LOCAL_S2.md).
