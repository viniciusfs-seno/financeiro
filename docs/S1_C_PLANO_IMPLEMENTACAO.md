# S1-C — Plano técnico e UX para revisão v0.1

**Checkpoint vigente 15/10/2026:** PRs #6/#7/#8 incorporados. O proprietário
autorizou concluir C3–C5 e S1-D/E continuamente, em `feat/s1-conclusao`.
Compensação aprovada em [S1_D_CONTRATO_COMPENSACAO.md](S1_D_CONTRATO_COMPENSACAO.md).
Estado e evidências em [RELATORIO_S1.md](RELATORIO_S1.md). As etapas abaixo
orientam commits e testes, não exigem novas aprovações entre subdivisões.
A seção 8 preserva o registro histórico da entrega documental.

**Base da proposta documental:** `main` `03d7b88`, após os merges
dos PRs #4/#5 pelo proprietário em 14/10/2026 (São Paulo). A S1-B existe;
a S1-C abaixo é proposta, não funcionalidade entregue. Ler o
[contrato proposto](S1_C_CONTRATOS_FINANCEIROS.md), o [plano S1](S1_PLANO_IMPLEMENTACAO.md),
o [design system](S1_UX_E_DESIGN_SYSTEM.md) e o [relatório S1-B](RELATORIO_S1_B.md).

## 1. Resultado esperado e limites

Uma pessoa fictícia autenticada cria outra conta manual, registra despesa,
receita e transferência, consulta histórico/detalhes e classifica ou reclassifica
receita/despesa com trilha, sem alterar valores/contas/datas já postados.
Saldos vêm do diário por corte civil; classificação não movimenta dinheiro.

Não implementar compensação, edição financeira, exclusão de lançamento, cartão,
fatura, split, reclassificação em lote, importadores, previsão, XP, PWA offline,
OAuth Google, cadastro público, recursos pagos, projeto hospedado ou deploy.
Panorama conserva o saldo atual S1-B; análises por período ficam na S1-E.

A entrega documental original não autorizava código nem banco. C1 foi aprovada
e incorporada; C2 teve autorização posterior e parte da main atualizada, sem SQL
novo. Isso não se estende às demais etapas nem permite merge automático.

## 2. Diagnóstico de compatibilidade

- S0 já posta os três eventos financeiros necessários; não duplicar esse motor
  no React ou mudar as assinaturas. O wrapper adiciona contrato de orquestração.
- S1-B já resolve identidade/espaço/contas técnicas e transporta saldos como texto.
  Seu snapshot abrange todas as contas asset, inclusive arquivadas; criar outra
  conta não exige mudar o bootstrap ou inventar um segundo espaço pessoal.
- Formulário S1-A usa amostra e data fixa; reaproveitar componentes puros após
  separar essas dependências. Não conectar `getDemoSnapshot` a `/app` ou usar
  cenário simulado como fallback de falha da API.
- Diário imutável impede “editar categoria” em journal_lines. Associação externa
  auditável é compatível; correção de valor/data/contas continua em S1-D.
- CRUD de contas S0 e RPC direta continuam existindo. A orquestração nova precisa
  provar segurança diante desses caminhos, inclusive arquivo concorrente e
  colisão da chave financeira sem recibo. Lock só no wrapper não cobre a S0 direta.
- Há checkpoints antigos ainda descritos como S1-B em revisão; atualizar os
  documentos de estado sem reescrever relatórios históricos como se fossem novos testes.

## 3. Etapas propostas após aprovação

Preferir PRs pequenos e dependentes, um recorte verificável por vez. Cada etapa
atualiza estado/docs e mantém os checks anteriores; a aprovação de implementação
deve identificar se autoriza a S1-C inteira ou apenas o primeiro recorte.

| Etapa | Entrega futura | Critério de saída |
| --- | --- | --- |
| C1 — base SQL | Recibos, categorias/trilha, integridade composta, grants/RLS, locks compartilhados e RPCs de escrita testadas | SQL/HTTP A/B/anon, atomicidade, replay/CAS e corridas S0×S1-C aprovados; nenhum contrato incompleto consumido pela UI |
| C2 — conta adicional | Fluxo de conta manual com revisão e abertura opcional; recibo e snapshot S1-B | Zero sem evento, positivo como patrimônio; retry não duplica; mesma conta no histórico/saldo, sem alterar bootstrap |
| C3 — registro e histórico | Receita/despesa/transferência, recibo, leituras exatas, paginação/filtros básicos e detalhe | Jornada R$ 1.000 → R$ 965; transferência conserva total; consultas por corte e recuperação pós-COMMIT reais |
| C4 — classificação | Catálogo opcional, criação/arquivo, filtro e reclassificação com motivo/revisão | Histórico auditável, conflito acessível entre abas, saldos/linhas originais idênticos antes/depois |
| C5 — endurecimento e entrega | E2E desktop/mobile, estados de rede, a11y, CI, capturas e relatório | S0 + S1-A/B/C aprovados, checks oficiais revisados, pendências explícitas; sem avançar para S1-D |

Em C3, categoria null é funcional e rotulada “Não classificado”; controles de
catálogo/reclassificação não parecem prontos antes da C4. Todas as capacidades SQL
usadas em C3 precisam do teste de atomicidade com categoria, mesmo se a primeira
UI ainda não oferecer a seleção. Dividir C1 em commits é aceitável, mas não
liberar consumo de um wrapper que poste sem sua trilha/recibo transacional.

## 4. UX conectada proposta

Manter temas, tokens azul-petróleo, privacidade, contraste e navegação S1-A/B.
Textos de produto em português, sem apresentar detalhes SQL/RPC como instruções
de uso. A faixa de ambiente local com dados fictícios continua visível.

| Tela/rota proposta | Comportamento |
| --- | --- |
| `/app/contas` | Lista asset com saldo por corte; “Adicionar conta manual”; arquivo visível apenas como estado já existente, sem ação nova de arquivar conta |
| `/app/contas/nova` | Nome, saldo inicial zero padrão e data; revisão explica patrimônio; confirmar uma vez → comprovante e conta consultada |
| `/app/novo-lancamento` | Despesa/Receita/Transferência; valor, conta(s), data, descrição opcional e categoria aplicável; revisão antes de confirmar |
| `/app/movimentacoes` | Agrupamento visual por data; filtros de período/tipo/conta/categoria/busca literal; carregar mais sem soma de páginas como saldo |
| `/app/movimentacoes/:id` | Fato registrado, contas, data civil, origem, valores exatos e classificação atual; trilha de categoria; sem editar/excluir/estornar |
| `/app/ajustes/categorias` | Receitas/despesas, ativas/arquivadas; adicionar sugestão/nome próprio; confirmação de arquivo com preservação do histórico |
| `/app` | Saldo S1-B atualizado após escrita confirmada e acesso ao registro/histórico; sem cartões de resumo de período prematuros |

Desktop: formulário em diálogo acessível com URL profunda suportada; detalhe
em painel/diálogo legível e tabela de histórico apenas quando houver largura.
Celular: tela dedicada, ações acessíveis com teclado virtual aberto e navegação
inferior. Cartões de histórico com conta/data/tipo/categoria e valor; nenhuma
rolagem horizontal. Transferência aparece uma vez, com origem e destino claros.

Revisão preserva valores exatos e data do espaço. Categoria aparece em receita/
despesa; transferência mostra “Não se aplica”. Conta/categoria arquivada continua
no detalhe, mas não no seletor para nova postagem. Se não houver duas contas
ativas, explicar e oferecer cadastro da segunda; não oferecer transferência inválida.
Sem contas válidas, abrir cadastro em vez de formulário quebrado.

Reclassificação é ação “Alterar categoria”, com motivo e confirmação mostrando
antes/depois. Conflito informa que outra alteração ocorreu e exibe o estado
atual para nova decisão; não atualizar a escolha antiga de modo silencioso.
Não usar “editar lançamento” para essa ação. Motivo não entra em analytics/logs.

### Estados e recuperação

- Carregamento sem piscar amostra/valores anteriores de outra identidade.
- Vazio real separado de filtro sem resultados, falha de rede e acesso negado.
- Envio bloqueia clique duplo e mudança do pedido em andamento. Sem saldo
  otimista: só atualizar a partir de leitura autorizada após recibo confirmado.
- Se a leitura após COMMIT falhar, informar que o registro foi confirmado e os
  saldos ainda não puderam ser atualizados; não apresentar a escrita como falha.
- Resposta incerta → consultar recibo e repetir o mesmo pedido. Rejeição definitiva
  permite revisão somente após reconciliação. Não criar novo UUID automaticamente.
- Reload não restaura/reenvia rascunho financeiro. Orientar conferir histórico,
  sem afirmar cancelamento de uma requisição já enviada.
- Logout/expiração/troca de identidade limpa estado, pedidos, filtros/cursor e
  invalida respostas antigas como na S1-B. Cancelar fetch não prova rollback.
- Foco segue erro/revisão/sucesso e retorna ao acionador; mensagens anunciadas por
  aria-live/role adequado. Campos com labels, erros associados e ações por teclado.
- Ocultar valores também em detalhes, revisão, recibo, nomes acessíveis/tooltips.
  Nenhum filtro/busca/valor financeiro em URL ou storage persistente.

## 5. Matriz de testes futuros — ainda não executados

| Grupo | Evidência obrigatória |
| --- | --- |
| Matemática | Abrir R$ 1.000; despesa R$ 35 → R$ 965; receita R$ 200 → R$ 1.165; transferir R$ 100 → R$ 1.065/R$ 100 e total R$ 1.165; abrir saldo não é receita |
| Conta adicional | Zero com data auditável sem evento; positivo com equity; falha em conta/abertura/recibo reverte tudo; retry após rename/archive recupera mesmos IDs |
| Dinheiro | SQL/HTTP/UI iguais, agregados acima de MAX_SAFE_INTEGER e linha assinada textual; número monetário recebido é erro; limites, zero/negativo inválidos |
| Datas | Corte inclusivo, anterior exclui fato; hoje no fuso do espaço, virada de dia/UTC e intervalo inválido; novo movimento futuro recusado sem alterar comportamento legado S0 |
| Categoria | Tipo/linha/espaço corretos; null distinto de não aplicável; categoria nunca muda caixa nem cria conta técnica; nomes colidentes por normalização/arquivo |
| Trilha | Inicial/reclassificações sequenciais com autor/motivo; legado revisão zero; no-op sem nova revisão; categoria arquivada mantém referências e filtro |
| Concorrência | Mesma chave/pedido, payload/categoria divergente, rollback do vencedor, S0 direta × wrapper nas duas ordens, colisão sem recibo, transferências opostas, arquivo de conta/categoria e CAS entre abas |
| Atomicidade | Injetar erro após cada estágio: conta, evento, cada linha, classificação e recibo; conferir COMMIT e ausência de sobras, não apenas resposta da RPC |
| Segurança | A/B/anon em toda tabela/view/RPC; acesso via IDs/cursor/URL alheios negado; INSERT/UPDATE/DELETE diretos negados nas novas tabelas; funções privadas e search_path; conta técnica não pode ser alvo visível |
| Idempotência | UUID estável em clique duplo, timeout e perda de resposta pós-COMMIT; replay após arquivo/reclassificação não desfaz estado atual; novo UUID com movimento igual pode representar outro gasto legítimo |
| Histórico | Mesma data com vários UUIDs, limites/cursor inválidos, mudança de filtro reinicia página; retroativos concorrentes e reclassificação não prometem snapshot; seis tipos S0 preservados sem dupla contagem de transferência |
| Sessão/rede | Duas pessoas/abas/contextos, resposta tardia A após login B, refresh/expiração, offline antes/depois do COMMIT, consulta de recibo falhando; nenhum saldo fictício/otimista |
| UX | Teclado, foco, erros, estados, axe, claro/escuro, 360/390/768/1280/1440px e reflow 200%; capturas desktop/mobile e limitação de testes físicos/leitor de tela humano |

Preservar domínio e SQL S0, Auth/onboarding S1-B e os E2E demonstrativos.
Manter os jobs `core`, `database`, `web`, `first-use`; integrar os casos S1-C
sem remover cobertura ou ampliar silenciosamente timeout. Fixtures Node locais
com identidades `example.invalid`, senha aleatória, segredo administrativo fora
do browser. Sem traces, vídeos, storageState, headers ou dumps financeiros nos
artefatos Auth; somente capturas controladas sem credenciais preenchidas.

Comandos previstos: `npm run check`, `npm run test:sql`, `npm run test:db`,
`npm run db:lint`, `npm run db:advisors`, `npm run web:typecheck`,
`npm run web:test`, builds demonstrativo/integrado e respectivos E2E.
Executar contra stack local descartável, sem reset durante uso e sem disputar
os testes de concorrência com browsers no Windows. Não manter dois previews na
porta 4173. Registrar resultados reais e encerrar somente a stack iniciada.

## 6. Critérios objetivos de conclusão da S1-C

1. Conta adicional e os três tipos de movimento funcionam pelo navegador, com
   dinheiro textual/exato, data civil e contrapartidas resolvidas no servidor.
2. Todos os exemplos financeiros da matriz conferem no SQL, HTTP e interface;
   saldo não depende de categoria, página carregada ou cache editável.
3. Postagem/classificação/recibo e conta/abertura/recibo são atômicos. Replay não
   duplica nem reaplica classificação antiga; colisões/conflitos falham fechados.
4. Classificações têm trilha/motivo/CAS; nenhuma alteração do diário original;
   catálogo arquivado não apaga referências. FKs e RLS impedem cruzar espaços.
5. Histórico/detalhe/filtros/paginação refletem o banco e suas limitações declaradas;
   “Não classificado” e “Não se aplica” distintos. Sem projeção ou resumo inventado.
6. Recuperação de rede/sessão preserva isolamento, não duplica por retry e não
   grava rascunhos/valores financeiros no navegador ou logs.
7. Todas as regressões anteriores e novos testes aprovados localmente e no CI;
   warnings oficiais revisados por assinatura e limitações humanas registradas.
8. Documentação, capturas e relatório de aceite entregues. Revisão/merge pelo
   proprietário, sem avanço automático para S1-D ou uso com dados reais.

## 7. Riscos e decisões de aprovação

| Risco / decisão | Tratamento proposto |
| --- | --- |
| Aumentar locks na S0 por trigger do namespace novo | Aprovar impacto antes de SQL; provar ordem e corridas, inclusive com CRUD legado; rever desenho se falhar |
| Categoria gravada depois de evento por outra chamada | Wrapper atômico reutilizando S0; falha de metadado também reverte lançamento |
| Reclassificar muda relatórios antigos de categoria | Explicitar classificação atual + trilha; saldo/data financeira preservados; aprovar semântica antes de implementar |
| Nome arquivado impede recriação | Aprovar unicidade incluindo arquivo e ausência de restauração nesta fatia; não apagar referências para liberar nome |
| Confundir conta extra com duplicação de patrimônio | Padrão zero e revisão explícita de abertura/data; transferência entre contas já cadastradas é outra operação |
| Confundir histórico ao vivo com relatório fechado | Cursor estável por ordem, atualização explícita e nenhum total somado da paginação |
| Resultado incerto depois de fechar a aba | Recibo no servidor/histórico; nenhum reenvio automático; não prometer deduplicação por semelhança ou cancelamento pelo navegador |
| Crescimento de escopo/bibliotecas | Etapas pequenas; reutilizar tokens/formatação/estados; avaliar dependências só quando necessárias, com versão fixada |

As oito decisões detalhadas no contrato precisam de aprovação explícita, além
do recorte de implementação autorizado (C1 ou S1-C inteira). Compensação permanece
dependente de contrato próprio S1-D; SQL aditivo desta proposta ainda não foi escrito.

## 8. Verificação desta entrega documental

- Base conferida: `origin/main` no merge `03d7b88`; PRs #4 e #5 marcados como
  merged para main no GitHub. Branch documental própria, sem alteração da main.
- Criados este plano e o contrato S1-C; checkpoint atualizado em AGENTS, README,
  estado, decisões S0 (somente checkpoint), índice, prompt de continuidade,
  plano/UX S1 e cabeçalhos de acompanhamento S1-B. Somente Markdown alterado.
- `npm run check` aprovado: lint, tipagem do domínio e **11/11 testes existentes**.
- `git diff --check` aprovado e **55 links locais válidos** nos documentos alterados.
- Código, dependências, CI, configuração, testes executáveis e migrations
  preservados. Nenhum comando local de banco ou instalação executado.
- SQL/RLS/HTTP/web/E2E não reexecutados localmente nesta etapa documental;
  os resultados S1-B do relatório anterior/CI são históricos. A matriz S1-C
  acima é trabalho futuro, não declaração de testes implementados/aprovados.
- O workflow existente poderá rodar a regressão em containers descartáveis no
  CI deste PR; isso não implementa nem aplica os contratos S1-C propostos.
