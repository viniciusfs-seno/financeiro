# S2 — Cartões e calendário: proposta técnica consolidada

**Referência histórica:** 15/10/2026. **Status atual: plano implementado; S2 incorporada à main no PR #11, merge `38845f1`.**
Entrega consolidada de domínio, banco e interface descrita em
[RELATORIO_S2.md](RELATORIO_S2.md). O complemento específico reservado em D4 e na seção
de compatibilidade está em [S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md](S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md),
aprovado explicitamente em 16/10/2026, liberando a execução financeira local. Resultados reais em
[RELATORIO_S2.md](RELATORIO_S2.md); o relatório em andamento preserva o checkpoint inicial.
A S1 foi incorporada pelo [PR #9](https://github.com/viniciusfs-seno/financeiro/pull/9),
merge `2789bdc`. Este documento detalha RF-04/RF-07 e B07/B08, sem substituir
as regras canônicas de [produto](specs/01_PRD_v1.0.md),
[arquitetura](specs/02_ARQUITETURA_E_REGRAS_v1.0.md) e
[roadmap](specs/03_ROADMAP_E_CRITERIOS_v1.0.md).

Uma aprovação do escopo e das decisões financeiras abaixo permitirá uma execução
contínua da S2, com commits pequenos e entrega consolidada. As etapas são uma ordem
de dependências, não pedidos de aprovação a cada subdivisão. Mudanças incompatíveis
ou novas regras financeiras continuam exigindo explicação antes da implementação.
Nenhuma autorização de S1 é interpretada como aprovação automática destes contratos.

## Base efetiva e compatibilidade

| Já existe, verificado no código | Falta para S2 |
| --- | --- |
| Domínio: `splitInstallments`, `dateInMonth`, `addMonthsClamped`, eventos `card_purchase`/`card_payment` | Ciclos, vínculo entre compra, parcelas, fatura e pagamento |
| RPC S0 `post_financial_event` com despesa/passivo e passivo/ativo; regressões SQL e Node | Orquestração atômica que também garanta a agenda e a alocação |
| Diário imutável, saldos por corte, RLS, recibos e transporte monetário em texto | Reconciliação entre passivo e obrigações por cartão/data |
| S1: categorias para receita/despesa à vista, correção de quatro naturezas, Panorama à vista | Classificação de consumo no crédito, estornos e relatórios de consumo/caixa separados |
| Auth e interface responsiva locais; demonstração independente | Jornadas de cartão e calendário com E2E A/B/anon |

As migrações anteriores e assinaturas S0 permanecem intactas. O resumo S1 atual
mede despesas **à vista**; não será renomeado silenciosamente para consumo total.
Novas leituras versionadas devem explicitar as duas visões. Guardas S1 de categoria,
recibos e compensação não aceitam cartões: sua reutilização requer extensão aditiva
e testes próprios, não apenas acrescentar uma opção ao formulário.

## Decisões D1–D6 aprovadas — texto original preservado

### D1 — Calendário determinístico, sem inferir regras de bancos

- Datas civis no fuso do espaço; compra realizada até a referência atual do banco.
- Janela canônica `[fechamento_anterior, fechamento_atual)`: compra no próprio dia
  de fechamento entra na fatura seguinte. Mostrar isso antes de confirmar.
- Dias 29/30/31 inexistentes usam o último dia do mês. Sempre calcular cada mês
  pelo dia preferido original, evitando a deriva janeiro 31 → fevereiro 28 → março 28.
- Vencimento: primeira ocorrência do dia preferido **estritamente após** o fechamento,
  inclusive quando o dia de fechamento e vencimento configurados forem iguais.
- Não deslocar automaticamente por finais de semana/feriados nesta versão. Avisar
  que as datas são a agenda configurada no app, não uma fatura homologada do emissor.
- Primeira parcela na fatura que contém a compra; demais nos ciclos consecutivos.
  A revisão mostra todas as datas e centavos antes da gravação.

Exemplo proposto: fechamento 10, vencimento 17; compra em 09/10 entra na fatura
que fecha 10/10 e vence 17/10; compra em 10/10 entra na que fecha 10/11 e vence 17/11.
Dias preferidos iguais a 31: fechamento 28/02/2027 e vencimento 31/03/2027.
Essa convenção resolve a pendência P04 do roadmap somente após aprovação.

### D2 — Vigência e histórico

Configuração de ciclo versionada e auditável. Alteração começa em um fechamento
futuro explicitamente escolhido e gera uma transição sem lacunas ou sobreposição
de janelas. Prévia obrigatória; rejeitar transições que criem períodos inválidos.
Faturas e parcelas já registradas mantêm suas datas, inclusive futuras; a mudança
vale para novas compras. Não realocar dívida existente em segundo plano.
Reagendamento de parcelas existentes fica fora desta proposta e precisará de
operação explícita futura. Validar T13 também para parcelas futuras já comprometidas.

### D3 — Pagamentos, limite e entrada inicial

Pagamento manual parcial ou total, por fatura e conta própria, em data realizada
não futura; permitir antecipação. Não executar pagamentos bancários. Não permitir
pagamento superior ao restante da fatura nem distribuir automaticamente entre
faturas. Pagamento parcial mantém o restante vencido, sem transportar a dívida
para outra fatura ou calcular juros implicitamente.

Limite opcional é informativo: limite menos passivo líquido, com crédito excedente
apresentado separadamente. Não proibir registrar uma compra efetivamente realizada
porque ultrapassou o limite cadastrado. Nada disso é saldo bancário disponível.

Primeira versão começa com cartão sem dívida inicial, criado junto de uma conta
de passivo exclusiva. Não adotar contas/eventos S0 existentes nem inventar parcelas
para seu saldo. Se for necessário começar com fatura antiga/dívida inicial, definir
antes contrato próprio: abertura de passivo não é consumo novo. Essa limitação deve
estar visível no onboarding do cartão e no relatório de aceite.

### D4 — Estorno real e correção de erro são operações distintas

Proposta para estorno real parcial/total: referência à compra, motivo, autor e
data efetiva do crédito; lançamento inverso de despesa/passivo **na data do estorno**,
preservando o consumo histórico da compra. Não usar a compensação S1 na data original
para representar uma devolução posterior. Limitar a soma dos estornos ao valor
original, com trava contra estornos concorrentes.

O crédito entra na fatura aberta correspondente à data do estorno; faturas antigas,
parcelas e pagamentos permanecem auditáveis. Saldo credor é carregado explicitamente
para ciclos seguintes, sem criar caixa ou receita; não reduzir consumo de novo ao
utilizar esse crédito. Devolução bancária de saldo credor, juros, IOF, rotativo e
renegociação não serão calculados automaticamente. Seus fluxos não estão cobertos
por um simples pagamento parcial e precisam de contrato próprio se incluídos.

Correção de cadastro de uma compra/pagamento errado exige um contrato adicional
para diário **e** agenda/alocações. O contrato aprovado S1-D não autoriza cartões.
Antes da implementação financeira S2, apresentar esse contrato com exemplos de
compra já parcialmente paga e fatura fechada. Não declarar S2 completa deixando
estorno ou recuperação de erros apenas como botões indisponíveis; registrar qualquer
redução de RF-04 como decisão de escopo explícita do proprietário.

### D5 — Projeção conservadora com horizonte explícito

Mostrar caixa realizado hoje, dívida total do cartão e obrigações até uma data
como grandezas separadas. Projeção S2 = caixa realizado hoje menos obrigações de
cartões ainda não liquidadas até o horizonte, incluindo vencidas, com créditos
aplicados uma única vez. Sem receitas hipotéticas, recorrências ou gastos futuros
inventados. Rotular: **“Caixa após compromissos de cartões conhecidos até …”**,
informando que outras obrigações ainda não estão modeladas. Nunca chamar esse
número de saldo bancário ou dinheiro livre garantido.

### D6 — Limites de execução

Execução exclusivamente local e descartável, com fixtures sintéticas e ferramentas
já fixadas. Sem novos serviços, hospedagem, migrações remotas, integrações bancárias,
importadores, gamificação ou avanço para S3. Um PR consolidado de implementação,
com commits revisáveis, sem merge automático. Antes de programar: aprovar D1–D6 e
fechar o contrato de correção de cartões indicado em D4.

## Modelo e contratos a detalhar antes da primeira migration

Nomes abaixo são conceituais, não APIs publicadas nem DDL aprovado:

| Entidade | Autoridade e restrições |
| --- | --- |
| Cartão | Espaço, passivo exclusivo, nome, limite opcional, conta preferida; arquivamento preserva histórico e permite quitar dívida |
| Versão de ciclo | Fechamento/vencimento preferidos, vigência, autor, versão esperada para concorrência; datas materializadas preservadas |
| Fatura | Cartão, janela civil única, fechamento/vencimento e versão; estado financeiro derivado, sem total editável |
| Compra | Vínculo único ao lançamento `card_purchase`, total, data, descrição, quantidade de parcelas e categoria na linha de despesa |
| Parcela | Compra, índice único, fatura, valor positivo; soma exata igual à compra; não gera outra despesa nem débito bancário |
| Pagamento/alocação | Vínculo único a `card_payment`, fatura e valor; soma alocada igual ao lançamento, nunca maior que o restante autorizado |
| Estorno/crédito aplicado | Original, lançamento, fatura receptora, utilização rastreável; crédito não pode ser utilizado duas vezes |
| Recibo/auditoria | UUID por espaço/operação, payload canônico completo, resultado, autor e data; replay divergente falha |

Saldos são derivados do diário; faturas e parcelas descrevem vencimento e alocação,
não um segundo livro editável de dinheiro. Invariante de reconciliação por cartão:
passivo líquido do diário = compras − estornos − pagamentos = obrigações líquidas
da agenda, incluindo créditos e todos os ciclos. Reconciliar também por data de
corte, desconsiderando pagamentos/estornos posteriores ao corte. Fechamento do
ciclo não posta despesa novamente e não depende de cron ou serviço externo.

RPCs propostas: criar/arquivar cartão, versionar calendário, registrar compra,
pagar fatura, registrar estorno; consultas de cartões, faturas, detalhes e agenda.
Contrato final incluirá erros, versões, limites e autorização. Reusar as partidas
S0 quando aplicável; novas naturezas para estorno não entram silenciosamente na
RPC genérica existente. Categorias continuam metadados da linha de despesa,
com trilha e revisão otimista; sem duplicar lançamentos por parcela/categoria.

Cada escrita deve gravar diário, agenda, vínculos e recibo na mesma transação.
Guarda diferida confere conjunto integral das partidas e todos os vínculos no
COMMIT, inclusive tentativa privilegiada de criar metadados/recibos incompletos.
Replay compara payload completo antes de validar estado mutável; uma consulta
de recibo sem payload não basta para declarar a requisição local bem-sucedida.

RLS owner-only, FKs compostas por espaço, grants mínimos, sem DML direto em
registros financeiros. Leituras invoker; definers restritas com `search_path`
fixo e `auth.uid()` explícito. Helpers privados sem EXECUTE público. Definir
ordem única de locks para requisição, cartão, ciclo/fatura e alocações; testar
pagamentos, estornos e alterações de ciclo simultâneos. Não confiar só no botão
desabilitado do navegador. Valores e agregados trafegam como texto; limites
900000000000000 centavos por operação e 1–120 parcelas preservados.

Compatibilidade com uso direto da RPC S0 é um risco concreto: ela pode postar
passivo sem agenda. Não alterar sua assinatura ou negar operações antigas sem
aprovação. Propor isolamento dos passivos gerenciados e teste que impeça deriva;
se exigir restringir a RPC genérica nesses passivos novos, explicitar essa regra
no contrato SQL para aprovação antes da migration. Legado segue legível, sem
ser apresentado como fatura reconciliada ou convertido automaticamente.

## Experiência proposta

- **Cartões:** item próprio de navegação; total devido e próxima fatura, sem
  confundí-los com saldo em contas. Desktop com lista/detalhe; celular com cartões
  compactos e detalhe em página. Limite e crédito excedente com legendas.
- **Compra:** novo lançamento → compra no cartão → cartão, total, data, parcelas,
  categoria opcional → revisão do consumo integral e calendário exato → confirmar.
- **Fatura:** compras/parcelas, pagamentos e créditos em seções distintas; mostrar
  total, restante e vencimento. Pagamento abre revisão de conta/data/valor com
  aviso de que não haverá novo consumo. Falha de transporte permite replay seguro.
- **Panorama/calendário:** alternar consumo e caixa explicitamente; lista de
  vencimentos como alternativa acessível à grade mensal. Compra nunca aparece como
  saída bancária e pagamento nunca como nova despesa por categoria.
- Reusar temas, tokens, modo discreto, campos monetários, revisão e estados da S1.
  Teclado, foco, leitor de tela, contraste, redução de movimento, 390/1440 px e
  erros recuperáveis. `/demo/*` continua isolado; nenhuma fixture como fallback
  em `/app/*` e nenhum rascunho financeiro persistido no navegador.

## Ordem de execução contínua após aprovação

1. Fechar contratos SQL, correções, calendário e proteção contra agenda incompleta;
   escrever exemplos/invariantes de domínio antes de alterar o banco.
2. Implementar migrations aditivas e testes SQL/API: cartão, ciclos, compras,
   parcelas, pagamentos, estornos/créditos e correções aprovadas. Preservar toda S0/S1.
3. Construir leituras exatas por corte, reconciliação, visão consumo/caixa e projeção
   limitada; depois conectar as jornadas responsivas aos contratos já testados.
4. Executar regressão completa, concorrência, E2E e checks oficiais; corrigir falhas,
   registrar evidências desktop/mobile, limitações e critérios de aceite. Entregar
   um PR para revisão; não fazer merge nem iniciar S3 automaticamente.

## Matriz de aceite da S2 (proposta original; resultados no relatório)

| Caso | Evidência exigida |
| --- | --- |
| T02 | 10000 centavos/3 = 3334+3333+3333; 60000/3 = 20000 por ciclo; propriedades aleatórias e limites 1/120 parcelas |
| T03 | Compra 600/3 não altera caixa, reconhece consumo/passivo 600 uma vez; pagar 200 reduz só caixa e passivo |
| T04 | Fatura 300, pagamento 150: restante 150; concorrência de dois pagamentos nunca ultrapassa restante; antecipação não duplica agenda |
| T09 | Estorno parcial/total antes/depois de pagamento; crédito carregado uma vez, sem caixa fictício; correção segue contrato específico aprovado |
| T13/T14 | Dia anterior/no fechamento, fevereiro comum/bissexto, dias 29–31 sem deriva, virada de ano, limites civis, fuso do espaço e mudança de vigência sem alterar histórico |
| Corte | Consulta anterior/posterior a compra, pagamento e estorno; relatórios não usam pagamentos futuros para diminuir dívida histórica |
| Integridade | Soma das parcelas/partidas/alocações, passivo reconciliado; bypass S0, recibo fraudado e COMMIT incompleto recusados; rollback sem órfãos |
| Idempotência | Mesma requisição/retry simultâneo = mesmo resultado; UUID com payload diferente = conflito; resultado incerto recuperável |
| Segurança | A/B/anon por tabela/view/RPC; IDs cruzados, DML direto e helpers recusados; lint e Splinter sem novos bloqueantes, exceções justificadas |
| UI | Componentes, teclado/axe, navegação e jornadas autenticadas desktop/mobile nos motores atuais; modo discreto não revela valores |
| Regressão | Domínio, SQL S0, banco, Auth/API, componentes, builds, E2E demo/Auth e verificação de bundle aprovados; CI integral preservado |

S2 só estará concluída com contratos aprovados implementados, matriz crítica verde,
relatório com resultados reais e limitações explícitas, sem falhas financeiras ou de
isolamento conhecidas. Não equivale a autorização de beta: exportação/exclusão,
backup/restauração, privacidade operacional e validação humana continuam pendentes.

## Verificação desta entrega documental

O texto deste parágrafo registra a entrega documental inicial, anterior à aprovação:
revisão da implementação S0/S1, documentos canônicos e merge do PR #9; nenhuma
funcionalidade, migration ou banco alterado. Resultados S1 são históricos e estão
no [relatório](RELATORIO_S1.md). Testes financeiros/E2E não foram reexecutados para
esta mudança exclusivamente documental; verificações desta branch constam no PR.
