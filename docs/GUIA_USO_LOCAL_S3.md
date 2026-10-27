# Importar e revisar um extrato fictício

Somente desenvolvimento local, sem conexão bancária ou arquivos reais. Prepare
Auth/conta conforme o [guia local S2](GUIA_USO_LOCAL_S2.md). Use Node 24.22.1,
`npm run db:start` e `npm run web:local`. Nunca reinicie o banco enquanto usa a interface.

## Experimentar CSV

1. Entre com usuário fictício e crie uma conta com saldo inicial fictício.
2. Abra **Movimentações → Importar extrato e consultar lotes**.
3. Selecione a conta correta. Use o [CSV fictício](exemplos/s3-extrato-ficticio.csv).
4. Formato CSV, UTF-8, separador ponto e vírgula, decimal vírgula, data
   `dd/mm/aaaa`, cabeçalho linha 1. Colunas: data 1, descrição 2, valor 3; ID vazio.
5. Clique **Interpretar arquivo**. Confira datas, entradas e saídas. O saldo
   ainda não mudou. As duas saídas iguais são dois Pix fictícios distintos.
6. Clique **Consultar correspondências**. Escolha **Criar receita** na entrada e
   **Criar despesa** em cada saída, somente depois de revisar sua natureza.
7. Se houver candidato anterior, confira o registro e escolha vínculo ou confirme
   explicitamente que se trata de uma movimentação distinta. Similaridade não é prova.
8. Clique **Revisar confirmação** e confira todas as contagens, inclusive ignoradas
   e excluídas. **Confirmar importação** grava o lote inteiro ou recusa tudo.
9. Guarde o identificador do recibo e consulte o histórico de lotes na mesma página.
   No exemplo, a variação líquida é +R$ 100,00.

Para outro CSV, ajuste colunas, cabeçalho, delimitador, decimal e data explicitamente.
Colunas separadas de crédito/débito não podem ter ambos os lados não zero na mesma
linha. Windows-1252 deve ser escolhido conscientemente; confira os acentos na prévia.
Saldo/rodapé não é movimentação: uma linha inválida precisa de exclusão explícita
com motivo. Cabeçalhos repetidos idênticos e linhas vazias não viram lançamentos.

ID externo CSV e FITID OFX são opcionais. Quando presentes, aceitam até 300
caracteres Unicode após remover espaços nas extremidades, contando pontos de
código como o banco: 😀 conta como um; acentos combinantes e emojis compostos
podem conter vários. Identificador
maior não é truncado nem convertido em identidade fraca: a linha fica problemática,
com mensagem sem o identificador, e só permite aguardar revisão ou **Excluir**
com motivo. Exclua explicitamente antes de consultar correspondências e confirmar
as demais linhas. O lote conserva apenas ordinal, decisão e motivo da excluída;
seus campos brutos não são enviados ao RPC nem geram registros financeiros.
Descrição ou ID CSV com caractere NUL também exigem exclusão explícita. Erros
estruturais OFX continuam recusando o arquivo inteiro; colisões divergentes de
identificadores válidos continuam bloqueadas.

Use filtros de revisão e seleção individual para ações em lote. Ações de natureza
não eliminam dúvidas nem aceitam similaridade automaticamente. Valores agregados
continuam exatos em centavos. **Cancelar e limpar arquivo** descarta a revisão em
memória; recarregar ou sair também a descarta. Não há recuperação de rascunho salvo.

## Identidade já observada e registro corrigido

Se o lançamento antes vinculado foi corrigido, consulte correspondências de novo.
A tela oferece **Vincular existente** e mostra somente os substitutos efetivos
compatíveis daquela cadeia. Abra **Ver original e cadeia de correções** para
conferir o histórico e escolha explicitamente o substituto; nenhuma data, valor
ou registro é ajustado automaticamente. Se não houver compatível, revise a
correção no fluxo financeiro próprio e consulte outra vez.

O recibo registra o vínculo ao substituto e o histórico conserva sua origem.
Desfazer esse lote desativa somente o vínculo, sem compensar o substituto ou
desfazer a correção. Lotes e observações posteriores dependentes precisam ser
desfeitos primeiro. A ausência de vínculo ativo não libera nova postagem do
mesmo FITID enquanto o fato financeiro continuar efetivo.

## Datas futuras e resumo da revisão

O parser preserva a data civil do arquivo. **Consultar correspondências** pergunta
ao servidor se ela está dentro do dia financeiro atual, no fuso do seu espaço;
não usa o relógio do computador nem presume que uma leitura anterior continua atual.
Se houver data futura, a linha recebe aviso com fuso/dia autorizado e permite
somente revisar ou **Excluir linha inválida**, com motivo. Marcar **Ignorar** não
autoriza contabilizar uma data futura. Exclua explicitamente e consulte de novo
para confirmar só as válidas. Um lote composto só de excluídas registra decisões,
sem lançar dinheiro e sem guardar conteúdo bruto das linhas.

Após a virada de dia, devolva a linha de excluída para **Revisar** e consulte
novamente se quiser reavaliá-la; nada é lançado ou tem a data alterada automaticamente.
Se o fuso/dia mudar antes da confirmação, o banco revalida e pode exigir revisão.

**Movimentação bruta interpretada** inclui valores de linhas ignoradas, excluídas
e vinculadas. Não é variação de saldo ou total de receitas/despesas. **Novas receitas
e despesas selecionadas** soma somente as decisões de criar elegíveis, ainda
sujeitas à validação do banco. Transferências, aberturas, pagamentos de fatura e
outros vínculos não geram novas receitas/despesas no resumo da seleção.

## OFX e reconciliação

Abertura já registrada pode ser **vinculada**, sem criar uma receita ou outra
abertura. Conta, data, valor e sinal devem coincidir; abertura corrigida ou
neutralizada não pode ser usada como se ainda fosse efetiva.

Possíveis correspondências usam valor e sinal iguais na mesma conta e até três
dias antes/depois da linha. Se as datas divergirem, a interface mostra as datas
e bloqueia o vínculo direto. Corrija o registro anterior pelo fluxo financeiro
aprovado e consulte novamente, ou confirme conscientemente que é uma movimentação
distinta antes de criar. Uma linha distante no mesmo lote não herda candidatos
das demais. Sem identidade forte, semelhança continua sendo somente sugestão.

Escolha OFX e o [extrato fictício](../packages/domain/tests/fixtures/s3-extrato-ficticio.ofx), UTF-8 e
extrato número 1. OFX de múltiplas contas exige escolher seu índice e revisar a
conta financeira de destino; não há adoção automática por número bancário.

Para testar reconciliação, registre antes uma despesa fictícia de R$ 50,00 em
02/01/2020 na mesma conta. Na revisão OFX, escolha **Vincular existente** e o registro
manual correto. Mesmo valor, sinal, conta e data são obrigatórios. O vínculo não
reescreve descrição/categoria e não gera outra despesa. Diferença de datas exige
revisão no fluxo original; o importador não desloca datas silenciosamente.

Pagamento de fatura não é despesa nova. Transferência própria não é receita.
Registre essas operações nos fluxos S1/S2, depois vincule suas partidas bancárias.
O importador não cria compra, pagamento ou estorno de cartão a partir de uma linha.
Extrato de passivo/cartão, investimentos, empréstimos e moedas diferentes de BRL
estão fora deste recorte. Sem ID bancário confiável, a revisão humana é indispensável.

## Reimportação e resposta perdida

Repetir o mesmo arquivo ativo é recusado com orientação para consultar o histórico.
Extratos sobrepostos podem ter identidades já observadas ou candidatos prováveis:
escolha **Já observado** somente apontando ao fato existente. Não confirme uma
movimentação como distinta para contornar um identificador bancário ocupado.
Colisões divergentes de ID exigem revisão da origem, sem postagem nova.

Se a conexão cair depois de confirmar, mantenha a revisão e repita **Confirmar
importação**: o mesmo pedido completo recupera o recibo sem contabilizar novamente.
Não trate um erro de conexão como prova de que nada foi gravado. Ao recarregar,
consulte o histórico antes de começar outro pedido.

## Desfazer

No histórico, abra o lote e clique **Desfazer lote…**. Informe motivo, clique
**Verificar dependências** e confira os efeitos calculados pelo banco. Confirme
somente após entender que compensações usam as datas originais e recalculam saldos
históricos. Registros manuais apenas vinculados ficam intactos; desativam-se os vínculos.

Correções, reclassificações ou vínculos posteriores incompatíveis impedem o lote
inteiro de ser desfeito automaticamente. Resolva conscientemente no fluxo original;
nenhuma cascata oculta ou exclusão de partidas será executada.
Para importar novamente um arquivo desfeito, escolha explicitamente **Reimportar
após desfazer** na nova revisão. Isso cria uma nova geração auditável, sem reutilizar
o pedido antigo, que continua recuperando o recibo original.

## Regras de categorias

Em **Movimentações → Regras de categorias**, crie uma condição literal `contém`
ou `igual`, natureza, categoria e prioridade. Revise e confirme. Menor prioridade
numérica vence; o identificador desempata. Categorias arquivadas não recebem
novas sugestões. Editar, desativar ou remover preserva versões e importações antigas.

Acima de 1000 candidatos, use um extrato com período menor: a prévia recusa o
conjunto, sem esconder correspondências além do limite.

Ao importar descrição compatível, a revisão explica a regra. **Aceitar sugestão**
preenche a categoria, que ainda precisa de confirmação do lote. Vincular manual
não muda sua classificação. Nenhuma regra aprende ou altera dinheiro automaticamente.
A versão aceita fica vinculada à linha. A seção **Origem das categorias importadas**
conserva a condição original mesmo após editar ou remover a regra.

## Limites e encerramento

CSV: `;`, vírgula ou tab, UTF-8/Windows-1252, datas BR/ISO estritas. OFX bancário:
subset SGML 102/160 e XML 203/230. Isso não homologa bancos reais ou todos os campos
dessas especificações. No extrato bancário selecionado, `BANKACCTFROM` deve ser
único e informar explicitamente `ACCTTYPE=CHECKING` (corrente), `SAVINGS`
(poupança) ou `MONEYMRKT` (conta bancária money market). O último não habilita
extratos de investimento: contêineres `INVSTMTRS` continuam recusados.
`CREDITLINE`, `CD` e qualquer outro tipo não homologado são recusados durante a
interpretação. Tipo ausente/vazio, origem ausente/ambígua ou campo repetido também
impedem prosseguir; não há tipo presumido. Solicite um extrato de origem compatível,
sem editar o tipo para contornar a recusa. Escolher uma conta de ativo na interface
não muda o tipo declarado pelo arquivo. Em arquivos com vários extratos, a
verificação usa a origem do índice selecionado, sem buscar outra conta válida.

Limites: 2 MiB, 10000 registros estruturais, 64 colunas,
4096 caracteres por campo e 500 movimentações por lote. Arquivo maior exige um
extrato menor; não há confirmação parcial escondida. Sem PDF, Excel ou Open Finance.

Use tema, modo discreto e teclado; validações humanas com leitor de tela/aparelhos
físicos ainda precisam de registro próprio. Encerre o servidor e execute
`npm run db:stop` ao terminar. Resultados técnicos em [RELATORIO_S3.md](RELATORIO_S3.md).
