# Validação manual — Financeiro S0–S3

**Estado: não executada por pessoa.** Automação não preenche os resultados deste
roteiro. Usar somente a stack local `financeiro-s0-test` e dados fictícios.
Não registrar senhas, tokens, headers, extratos ou informações pessoais nas falhas.
S3 incorporada pelo PR #13 em 27/10/2026; merge e CI não aprovam este roteiro.
Os itens M41–M64 foram acrescentados no encerramento documental e começam em
**NE — não executado**. Nenhuma rodada humana foi executada nesta atualização.

## Registro da rodada

| Campo | Preencher pela pessoa avaliadora |
| --- | --- |
| Avaliador e data | |
| Commit e branch | |
| Windows/dispositivo físico | |
| Navegador e versão | |
| Resolução, escala do sistema e zoom | |
| Tema / modo discreto | |
| Leitor de tela e versão | |
| Rodada / IDs das falhas | |

Use **NE** (não executado), **A** (aprovado), **F** (falhou) ou **B** (bloqueado),
com observação. Todos os itens começam em NE. Para cada falha, use o modelo ao
final; não altere valores/regras para contornar um problema.

## Preparação

1. Em uma futura rodada humana autorizada, seguir os [guias S1](AMBIENTE_LOCAL_S1_B.md),
   [S2](GUIA_USO_LOCAL_S2.md) e [S3](GUIA_USO_LOCAL_S3.md),
   com Node `.nvmrc`, `npm ci --ignore-scripts`, `npm run db:start` e destino
   descartável conferido. `db:reset` apaga as fixtures locais; usar apenas se
   quiser iniciar nova rodada, sem outra sessão de teste ativa.
2. Criar duas identidades locais fictícias em `example.invalid`, com a ferramenta
   interativa `npm run local:user -- pessoa@example.invalid`; não anotar senhas.
   Usar a segunda identidade somente para conferir isolamento visual.
3. Abrir `npm run web:local` e `/entrar`. Manter `/demo/*` como jornada separada:
   a demonstração não grava. Não testar cadastro público/recuperação por e-mail
   como funcionalidades disponíveis, pois continuam fora do escopo implementado.
4. Para cenários independentes de cartões, criar cartões novos com nomes de teste;
   preservar histórico. Datas civis realizadas até hoje. Conferir a revisão antes
   de confirmar e registrar os valores esperados, sem compartilhar credenciais.
5. Para S3, separar cenários por conta/lote fictício e anotar saldo, receitas,
   despesas e obrigações antes de cada cenário. O dia financeiro é o do espaço
   autorizado, não necessariamente o do computador. Usar os exemplos do guia S3;
   variações de fixtures devem permanecer fictícias e respeitar os formatos suportados.
   Quando não houver arquivo/dispositivo ou simulação segura, registrar B com motivo,
   nunca A. Não executar reset, migrations ou outros comandos como parte desta
   tarefa documental; as instruções desta seção são para a futura homologação.

## Jornadas e contas

| ID | Passos | Resultado esperado | Resultado / falha |
| --- | --- | --- | --- |
| M01 | Abrir `/app` sem login; tentar credenciais fictícias incorretas; corrigir e entrar | Redireciona ao login; erro legível sem expor credenciais; recuperação possível | NE |
| M02 | Fazer onboarding com nome de espaço/conta, BRL e abertura de R$ 1.000,00 em data passada | Revisão, confirmação e saldo de R$ 1.000,00; abertura não aparece como receita | NE |
| M03 | Em nova identidade, concluir onboarding com saldo zero | Conta criada sem lançamento financeiro de valor zero; estado vazio compreensível | NE |
| M04 | Atualizar página, abrir outra aba e sair; entrar com segunda identidade | Sessão por aba; saída protege rotas; identidades não mostram dados uma da outra | NE |
| M05 | Criar conta adicional com R$ 200,00 e outra com zero; revisar antes de confirmar | Total aumenta somente R$ 200,00; recibo e abertura identificados; nenhum lançamento duplicado | NE |
| M06 | Registrar receita R$ 100,00 e despesa à vista R$ 35,00 na conta inicial | Caixa dessa conta passa a R$ 1.065,00; receitas/despesas identificadas uma vez | NE |
| M07 | Transferir R$ 150,00 da conta inicial à adicional com R$ 200,00 | Contas ficam R$ 915,00 e R$ 350,00; total permanece R$ 1.265,00, sem nova receita/despesa | NE |
| M08 | Tentar valor vazio, zero, negativo, formato inválido e data futura; depois corrigir | Mensagens vinculadas aos campos, foco útil, nenhum fato financeiro parcial | NE |
| M09 | Clicar confirmação repetidamente e recarregar após sucesso | Uma operação confirmada; histórico/recibo permitem conferir o resultado sem duplicação | NE |
| M10 | Abrir histórico/detalhe; filtrar período, natureza, conta, descrição e paginar | Itens e partidas corretos; filtros/paginação consistentes; vazio explica ausência de resultados | NE |
| M11 | Criar categorias de receita/despesa; classificar, reclassificar com motivo e arquivar categoria | Trilha preservada; categorias não alteram saldos; arquivada mantém referências antigas | NE |
| M12 | Filtrar categoria e não classificados; comparar movimentos à vista e compras em Cartões | Escopo dos filtros fica claro; compras têm classificação própria no histórico do cartão | NE |
| M13 | Cancelar despesa errada ou substituir R$ 35,00 por R$ 30,00, com motivo | Original preservado, inversão na data original; substituição atômica; despesa líquida R$ 30,00 | NE |
| M14 | Conferir Panorama por período e cortes antes/depois das operações | Saldo atual e saldos do período distintos; abertura/transferência não inflacionam receita | NE |

## Cartões, calendário e integridade percebida

| ID | Passos | Resultado esperado | Resultado / falha |
| --- | --- | --- | --- |
| M15 | Criar cartão fictício, fechamento 10, vencimento 17, limite informativo e conta preferida | Passivo novo sem dívida inicial; não pede número/CVV/senha; limite não é saldo bancário | NE |
| M16 | Revisar compras em datas realizadas no dia 9 e no dia 10 de um mês passado | Dia 9 entra no ciclo que fecha dia 10; dia 10 no próximo; vencimento estritamente após fechamento | NE |
| M17 | Em cartão separado, configurar dia 31 e revisar datas de fevereiro/março de ano passado | Dia inexistente usa último dia do mês; março volta ao preferido 31; sem ajuste por feriados | NE |
| M18 | Registrar compra de R$ 60,00 em uma parcela, depois compra R$ 600,00 em três | Caixa não diminui; consumo/passivo reconhecidos pelo total; parcelas 3 × R$ 200,00, sem nova despesa por parcela | NE |
| M19 | Revisar R$ 100,00 em três parcelas e os limites 1/120; tentar 0/121 | R$ 33,34 + R$ 33,33 + R$ 33,33; limites inválidos recusados; prévia sem gravação | NE |
| M20 | Alterar ciclo com vigência futura válida e versão atual; consultar parcelas já registradas | Revisão explícita; sem lacuna de ciclo; agenda existente mantém datas, novas compras usam vigência aplicável | NE |
| M21 | Consultar fatura de R$ 200,00 da compra parcelada; pagar R$ 150,00 em data realizada | Restam R$ 50,00 na mesma fatura; caixa/passivo reduzem R$ 150,00; consumo não aumenta | NE |
| M22 | Tentar pagar mais que restante, depois pagar exatamente R$ 50,00; conferir faturas futuras | Excesso recusado integralmente; fatura quitada; outras parcelas não desaparecem | NE |
| M23 | Em cenário independente de compra R$ 300,00 sem pagamentos, estornar R$ 100,00 hoje | Estorno vinculado, consumo/passivo reduzidos na data do estorno; caixa inalterado; histórico original preservado | NE |
| M24 | Tentar estorno acumulado maior que a compra e corrigir um estorno digitado errado | Excesso recusado sem efeitos parciais; correção tem motivo, inversão e substituto auditáveis | NE |
| M25 | Em cartão independente, compra R$ 300,00 em 1x, pagar R$ 150,00 e corrigir compra para R$ 100,00 na mesma fatura | Pagamento real preservado; caixa continua reduzido em R$ 150,00; consumo líquido R$ 100,00 e crédito R$ 50,00 | NE |
| M26 | Após M25, registrar obrigação posterior; conferir aplicação do crédito e corte anterior à aplicação | Crédito abate obrigação uma única vez, sem renda/caixa fictícios; corte anterior não usa aplicação futura | NE |
| M27 | Fatura independente R$ 300,00 com dois pagamentos R$ 150,00; substituir primeiro por R$ 100,00 | Resta R$ 50,00; caixa recupera R$ 50,00 por correção, sem apagar os fatos originais | NE |
| M28 | Compra independente R$ 300,00, estorno R$ 100,00 e pagamento R$ 150,00; tentar corrigir compra para R$ 50,00 | Recusa por dependência; nenhum diário, parcela, recibo ou saldo parcial persistido | NE |
| M29 | Arquivar cartão com obrigação pendente; abrir histórico e tentar nova compra | Histórico preservado; permite quitar/estornar/corrigir; bloqueia nova compra e alteração de ciclo | NE |
| M30 | Comparar caixa, dívida, calendário e “Caixa após compromissos” em horizontes diferentes | Grandezas distintas; inclui vencidas/créditos uma vez; não promete dinheiro livre nem inventa receitas futuras | NE |

## Interface, recuperação e acessibilidade

| ID | Passos | Resultado esperado | Resultado / falha |
| --- | --- | --- | --- |
| M31 | Preencher formulário, aguardar atualização de fundo, cancelar e reabrir; atualizar página | Refresh de consulta não apaga edição aberta nem troca revisão; cancelamento/reload descarta rascunho; nenhum dado financeiro persistido no navegador | NE |
| M32 | Simular conexão indisponível antes de uma consulta/prévia; restaurar conexão | Loading e erro claros; retry recupera; confirmação não liberada sem prévia válida | NE |
| M33 | Se possível simular perda de resposta após escrita sem capturar tráfego sensível; recuperar pelo próprio pedido | Estado incerto explícito; retry usa pedido completo sem duplicar; se não conseguir simular, marcar B, nunca A | NE |
| M34 | Abrir registro em duas abas; alterar em uma e tentar confirmar revisão antiga na outra | Conflito compreensível; nada parcial; nova revisão explícita antes de confirmar | NE |
| M35 | Repetir telas principais em claro/escuro e modo discreto, inclusive detalhes e revisão | Texto/ícones legíveis; valores ocultos também em modais; foco e erros perceptíveis nos dois temas | NE |
| M36 | Completar login, navegação, formulário, revisão e modal só com Tab/Shift+Tab/Enter/Espaço/Esc | Ordem lógica; foco visível, não roubado durante digitação; modal contém foco e devolve ao acionador; sem armadilha | NE |
| M37 | Com NVDA ou outro leitor, ler campos, erros, carregamento, confirmação, tabelas e botões de ícone | Nomes/papéis/estados anunciados; erros associados; valores discretos não vazam; mudanças compreensíveis sem visão | NE |
| M38 | Inspecionar contraste em claro/escuro, foco, campos inválidos e botões desabilitados | Texto e controles distinguíveis, sem depender só de cor; medir contraste quando houver dúvida e registrar ferramenta/valor | NE |
| M39 | Repetir em 360×800, 390×844, 768×1024, 1280×720 e 1440×900; retrato/paisagem em aparelho físico quando disponível | Conteúdo e ações alcançáveis; sem corte/sobreposição; alternativas de lista ao calendário; rolagem útil | NE |
| M40 | Testar zoom 100%, 200% e 400%, escala Windows 125%/150%, texto maior e movimento reduzido | Reflow preserva leitura/ações/foco; modais roláveis; nada depende de animação; registrar limites encontrados | NE |

Medição de contraste recomendada: WCAG AA (texto normal 4,5:1, texto grande 3:1;
componentes/estados visuais relevantes 3:1). Usar a matriz acima como roteiro,
sem declarar conformidade integral somente por ela ou pelo axe automatizado.

## S3 — Importação, reconciliação e desfazer

Todos os cenários abaixo estão **não executados**. Registrar também o formato,
perfil OFX ou mapping CSV, conta de destino, estado inicial e IDs fictícios de
lotes/recibos necessários ao reteste. Conferir totais antes/depois pelo próprio
aplicativo; não anexar arquivo bruto, tráfego autenticado ou credenciais como evidência.
Os cenários são independentes, salvo quando um passo menciona o lote anterior.

| ID | Passos | Resultado esperado | Resultado / falha |
| --- | --- | --- | --- |
| M41 | Selecionar o OFX fictício do guia na conta correta; interpretar, consultar correspondências, revisar e confirmar; repetir com fixtures dos perfis 102/160/203/230 | Prévia não altera saldo; datas civis, sinais, centavos e origem corretos; somente decisões confirmadas geram efeitos; recibo disponível | NE |
| M42 | Selecionar cada origem de um OFX fictício com múltiplos extratos; tentar origem de passivo/tipo ausente ou moeda não suportada | Só o extrato selecionado é interpretado; origem ambígua/incompatível recusada antes de confirmar; escolher ativo na UI não transforma passivo em válido | NE |
| M43 | Usar o CSV fictício do guia: UTF-8, ponto e vírgula, decimal vírgula, data BR, cabeçalho 1, colunas 1/2/3 e ID vazio; revisar as três linhas e confirmar | Datas e sinais legíveis; duas saídas iguais continuam movimentos distintos; variação líquida do exemplo é +R$ 100,00, sem mudança durante prévia | NE |
| M44 | Em cópias fictícias, variar mapping de data/descrição/valor/ID, colunas crédito/débito, formato ISO/BR e encoding homologado; corrigir um mapping errado | Interpretação acompanha escolhas explícitas; crédito e débito simultâneos não zero são recusados; sem inversão ou perda silenciosa de valor/acentos | NE |
| M45 | Preparar CSV e OFX mistos com linha válida e ID de 301 caracteres; consultar também linha com data do dia financeiro seguinte | Linha problemática identificada, sem truncar ID nem deslocar data; não permite criar/vincular/ignorar como movimento válido; demais linhas permanecem revisáveis | NE |
| M46 | Na linha problemática, selecionar exclusão; tentar motivo vazio; preencher motivo e consultar/revisar novamente antes de confirmar as válidas | Motivo obrigatório e erro acionável; somente válidas contabilizadas, atomicamente; excluída conserva ordinal, decisão e motivo, sem conteúdo bancário no recibo | NE |
| M47 | Em cenário separado, excluir explicitamente todas as linhas inválidas com motivo e confirmar | Lote de decisões sem receita, despesa ou alteração de saldo; histórico registra exclusões sem campos bancários brutos | NE |
| M48 | Selecionar novamente o mesmo arquivo de um lote ativo e consultar histórico | Reimportação ativa recusada com orientação; recibo anterior acessível; nenhum novo efeito financeiro | NE |
| M49 | Importar OFX fictício sobreposto, com bytes/nome diferentes e FITIDs já observados; depois testar conteúdo divergente sob o mesmo FITID | Identidades existentes reconhecidas; Já observado aponta ao fato existente; conteúdo divergente recusado; declarar distinto não contorna identidade forte ocupada | NE |
| M50 | Criar um Pix manual e importar CSV sem ID com mesmo valor/data; comparar caso que representa o mesmo fato e outro Pix legitimamente distinto | Similaridade só sugere; vínculo explícito não duplica; outro Pix só é criado após confirmação consciente quando há candidato | NE |
| M51 | Registrar despesa fictícia R$ 50,00 em 02/01/2020, como no guia; importar OFX correspondente e escolher Vincular existente | Mesma conta, data, valor e sinal exigidos; saldo, descrição e categoria do manual preservados, sem segunda despesa | NE |
| M52 | Em cenários separados, vincular linhas correspondentes a abertura, transferência própria e pagamento de fatura já registrados | Nenhuma nova abertura/receita, transferência ou consumo; apenas vínculo da partida bancária correta; pagamento não repete despesa | NE |
| M53 | Criar movimentos com mesmo valor/sinal em diferenças de 1/2/3 dias, depois 4 dias, sinal oposto e outra conta; consultar por linha | Janela e diferenças visíveis; datas distintas impedem vínculo direto; usuário pode corrigir no fluxo aprovado ou declarar movimento distinto; sem contaminação entre linhas/contas | NE |
| M54 | Importar FITID confiável; corrigir o lançamento pelo fluxo financeiro aprovado com substituto compatível; importar sobreposição e escolher explicitamente o substituto | Original corrigido não é destino efetivo; cadeia consultável; link auditável ao substituto sem nova postagem; divergência de conta/data/valor/sinal não é ajustada automaticamente | NE |
| M55 | Abrir recibo e histórico de lote com criação, vínculo, ignorada e excluída; consultar novamente após outras operações | Decisões e referências históricas coerentes; resumo bruto distinto das novas receitas/despesas; nenhum conteúdo bruto da excluída reaparece | NE |
| M56 | Em lote independente com criação e vínculo a manual, abrir Desfazer lote…, informar motivo, Verificar dependências e confirmar | Só criados pelo lote recebem compensação nas datas originais; manual preservado; saldo restaura o efeito líquido do lote; recibo e histórico não são apagados | NE |
| M57 | Criar observação posterior ativa ou corrigir fato criado pelo lote; tentar desfazer o anterior e conferir os efeitos | Dependência incompatível recusa o lote inteiro; nenhum efeito parcial ou cascata oculta; resolver somente pelos fluxos aprovados | NE |
| M58 | Depois de desfazer legitimamente, escolher Reimportar após desfazer e revisar nova geração; consultar o recibo antigo | Nova geração explícita e auditável; recibo antigo continua histórico; identidade ainda ligada a fato efetivo não autoriza nova postagem indevida | NE |
| M59 | Se possível simular perda de resposta sem capturar tráfego sensível, manter revisão e repetir Confirmar importação; ao recarregar, consultar histórico primeiro | Estado incerto não é declarado falha sem gravação; mesmo pedido recupera recibo, sem duplicar; se não for possível simular com segurança, registrar B | NE |
| M60 | Consultar prévia, alterar uma decisão/excluir linha; em outra aba corrigir/reclassificar candidato e tentar a revisão antiga; em linha válida testar Ignorar com motivo → Criar/Vincular | Campos exclusivos da decisão anterior são limpos; revisão/snapshot incompatível exige nova consulta; nenhuma confirmação parcial ou falso sucesso | NE |
| M61 | Percorrer seleção do arquivo, mapping, revisão, filtros e recibos em desktop/mobile, zoom 200%/400%, claro/escuro e modo discreto | Ações e valores acessíveis sem corte; bruto e selecionado diferenciados; modo discreto preservado nos detalhes; loading/erro recuperáveis | NE |
| M62 | Fazer a jornada S3 só por teclado e com leitor de tela; verificar foco após erro, interpretação, revisão, confirmação e desfazer | Rótulos/estados/erros anunciados, foco útil sem armadilha, controles legíveis sem depender de cor; valores ocultos não vazam na leitura acessível | NE |
| M63 | Criar regra pessoal de categoria, aceitar sugestão, confirmar lote; editar/desativar regra e consultar lote antigo; comparar saldos/Panorama/calendário | Sugestão explicada e não confirmada cegamente; versão histórica preservada; classificação não muda saldo; importação afeta somente os lançamentos criados, sem dupla contagem | NE |
| M64 | Entrar como segunda identidade e tentar abrir URL de recibo/lote da primeira; sair/recarregar durante revisão fictícia | Nenhum dado do outro espaço exposto; revisão em memória descartada sem rascunho financeiro persistido; login não reutiliza dados privados anteriores | NE |

Ao aprovar um item que reúne variantes, registrar quais variantes efetivamente
foram executadas. Variantes faltantes permanecem NE/B; não aprovar o conjunto
por uma única execução. O CI e as 120 verificações E2E S3 não preenchem esta tabela.

## Registro de falha (copiar por ocorrência)

| Campo | Registro |
| --- | --- |
| ID / item do checklist / severidade | |
| Commit, navegador, dispositivo, viewport, zoom e tema | |
| Pré-condições e passos mínimos com dados fictícios | |
| Resultado esperado | |
| Resultado observado / frequência | |
| Evidência sem credenciais nem dados pessoais | |
| Impacto / bloqueia jornada? | |
| Correção / nova rodada / resultado do reteste | |

Ao terminar, encerrar o servidor web e executar `npm run db:stop`. Consolidar
itens A/F/B/NE e falhas abertas sem preencher resultados automaticamente.
