# S4-A — Critérios de aceite propostos

**PROPOSTA — AGUARDANDO APROVAÇÃO FINAL DO PROPRIETÁRIO.**

27/10/2026. Referência: [contrato A](S4_A_CONTRATO_RECORRENCIAS.md) e
[diretrizes preliminares](S4_REGISTRO_DECISOES.md). Nova designação: A é
recorrências/ocorrências/vínculos; B será projeção. P4-07 não autoriza orçamento
em A. Nenhum cenário abaixo foi executado; **NE = não executado**, não aprovado.
Resultados esperados são condicionados às escolhas A-DC01–A-DC10 do contrato.
Se o proprietário escolher outra alternativa, revisar a matriz antes de programar.

## Preparação futura e invariantes comuns

Dados fictícios BRL em dois espaços A/B e anônimo, datas civis no fuso autorizado
e dinheiro inteiro/textual. Referência financeira vem do servidor, nunca do
relógio do navegador. Datas abaixo são exemplos conceituais: nos testes futuros,
posicionar os fatos no passado/hoje autorizado e deslocar a série de modo a manter
as relações de antecipação, vigência e corte. Calendário pode ter futuro; fato
realizado não. Não presumir infraestrutura de relógio virtual existente nem
alterar helper financeiro para aceitar futuro. Nenhuma fixture ou conexão de
banco é criada nesta etapa documental.

Para **todos** os cenários: previsão/vínculo não cria nem altera linhas de diário,
saldo, consumo, compra, obrigação, pagamento, claim ou recibo S0–S3; mudanças
financeiras decorrem somente das operações existentes explicitamente exercitadas.
Conferir antes/depois IDs, quantidades e valores, não apenas mensagem de sucesso.
Toda escrita S4 futura deve registrar autoria/revisões e preservar histórico;
leituras não persistem nada. Recibos originais e validade atual são conceitos distintos.

## Matriz mínima — 24 jornadas solicitadas

Em cada linha, as invariantes comuns acima também são obrigatórias. Valores em
reais nos exemplos serão centavos textuais/BigInt nos testes, sem ponto flutuante.

| ID | Estado inicial | Operação futura | Resultado esperado proposto | Invariantes financeiras específicas | Camada indicada | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| A01 | Série mensal fixa aluguel V100, dia5, início01/11/2026, fim01/02/2027 exclusivo | Consultar novembro a janeiro duas vezes | Três slots estáveis05/11,05/12,05/01; V100, D desconhecido, sem quitação | Nenhuma despesa/obrigação S2 criada pelo calendário | Domínio, SQL/API, componente, E2E | NE |
| A02 | Energia variável sem V/D em15/11 | Consultar e preparar vínculo de despesa40 | Valor desconhecido visível; após vínculo E40, restante desconhecido; não quitada | Ausência não vira zero nem fato sintético; só despesa existente40 altera caixa | Domínio, SQL/API, E2E | NE |
| A03 | Energia V180 estimado, D desconhecido | Revisar pagamento real210 e confirmar D210 | Divergência30 registrada, E210, atendida após confirmação, V histórico180 preservado | Não contabilizar180+210; previsão não altera despesa210 | Domínio, SQL/API, componente, E2E | NE |
| A04 | Mensal no dia31 desde janeiro2027; outra anual29/02/2028 | Gerar fevereiro/março e ano2029 | 31/01→28/02→31/03; anual28/02/2029 sem perder preferência29 | Datas civis exatas; sem coerção pelo fuso do computador, sem ledger | Domínio, SQL/API | NE |
| A05 | Série100; novembro realizado, dezembro livre, janeiro materializado com pagamento40 | Alterar valor para110 no slot dezembro | Novembro preservado; dezembro110; janeiro protegido não alterado silenciosamente, prévia o informa | Não alterar pagamento40, D protegido ou vínculos; nenhum slot duplicado | Domínio, SQL/API/COMMIT, componente, E2E | NE |
| A06 | Dia5 mensal, novembro parcial protegido, dezembro livre | Alterar dia preferido para10 com vigência dezembro | Slot dezembro mantém identidade, data prevista10/12; novembro preservado; janeiro usa10 se livre | Não mover datas de fatos ou faturas S2 | Domínio, SQL/API, E2E | NE |
| A07 | Série mensal com dezembro/janeiro livres | Pausar dezembro e intervalo janeiro–fevereiro; retomar março | Slots pausados identificáveis, sem catch-up; março conserva âncora; ocorrência paga não é apagada por pausa | Pausa não compensa fato nem cria atraso acumulado fictício | Domínio, SQL/API, componente, E2E | NE |
| A08 | Novembro pago, dezembro vencido sem pagamento, janeiro futuro livre | Cancelar série a partir do slot janeiro | Novembro e dezembro continuam históricos; janeiro livre cancelado; dezembro exige resolução individual | Cancelamento de série não quita atraso nem remove despesa | SQL/API, componente, E2E | NE |
| A09 | Ocorrência bancária V/D100 e despesa efetiva100 | Vincular integralmente | E100, restante0, atendida no acompanhamento; alocação/recibo identificáveis | Mesmo diário/saldo/consumo de antes do vínculo; não é prova jurídica de quitação | Domínio, SQL/API/COMMIT, E2E | NE |
| A10 | V/D100; despesas efetivas40 e60, inclusive de duas contas próprias | Vincular40, consultar, depois60 | Primeiro parcial/restante60; depois E100/restante0; dois fatos e duas evidências preservados | Não somar contrapartidas; não criar fato agregado100 | Domínio, SQL/API/COMMIT, E2E | NE |
| A11 | V100; D pode ser confirmado; fatos90 e110 em cenários separados | Vincular90 com D100; em outro caso110 com D100; revisar D90 em caso próprio | Resto10; ou excesso10 com revisão/reconhecimento explícito; D90 fecha com divergência documentada | Nunca truncar fato nem inventar crédito/devolução; sem quitação automática baseada apenas em V | Domínio, SQL/API, componente, E2E | NE |
| A12 | Previsto05/11; fatos efetivos03/11 e07/11 em cenários distintos | Vincular após revisão de antecipação/atraso; consultar cortes02/11,04/11,08/11 | Datas previstas/reais preservadas; E inclui só fatos até cada corte; rótulos antecipado/atrasado corretos | D2 S3 não muda; nenhum fato deslocado para05/11 | Domínio, SQL/API, E2E | NE |
| A13 | Ocorrência100; OFX/CSV confirmado pela S3 cria ou observa despesa100 | Vincular ao fato e reimportar/observar conforme D3 | Um atendimento100, mesma origem; nova observação não aumenta capacidade | Claims/replay S3 intactos; sem segunda despesa ou segunda alocação do mesmo fato | SQL/API/HTTP, E2E Chromium/WebKit | NE |
| A14 | Assinatura40 no cartão; compra S2 efetiva40, caixa1000 | Vincular compra | Consumo realizado40/obrigação40 por S2; estimativa representada40; caixa1000; sem rótulo banco pago | Compra não é pagamento bancário; S4 não cria agenda paralela | Domínio, SQL/API, componente, E2E | NE |
| A15 | Fatura300 com assinatura40 já vinculada, demais compras260 | Pagar fatura parcialmente100 e consultar; depois completar pelo fluxo S2 | Caixa900/restante200 após parcial; realização da assinatura não duplica; liquidação individual por item indeterminada | Não ratear100 por assinatura; não contar300+40 nem criar novo consumo | SQL/API, integração S2, E2E | NE |
| A16 | Ocorrência D100 atendida por40+60 | Corrigir60 para50 por S1-D; consultar antes de reassociar; selecionar substituto | Antigo60 inválido, E40 em revisão; após seleção explícita E90/restante10; cadeia íntegra | Inversão e substituto só S1-D; sem seguir descendente automaticamente ou compensar outra vez | SQL/API/COMMIT, concorrência, E2E | NE |
| A17 | Lote S3 criou despesa100 que atende ocorrência; cenário separado com manual apenas observado por S3 | Desfazer lote pelo fluxo existente | Criação neutralizada: E0 e revisão; só observação desfeita: manual efetivo e E100 permanecem | S4 não adiciona bloqueio novo ao undo; dependências D5 existentes continuam recusadas; histórico S4 não apagado | SQL/API/HTTP/COMMIT, E2E | NE |
| A18 | Fato100 livre; ocorrências X/Y compatíveis | Duas conexões/sessões alocam a mesma origem em ordens opostas | Uma alocação vence; outra recebe conflito/revisão, sem exceder capacidade; mesma ocorrência também não duplica fato | Autorização, locks compatíveis e COMMIT real; sem deadlock estrutural | SQL com conexões reais, HTTP, E2E | NE |
| A19 | UUID/payload de vínculo já concluído, resposta perdida | Retry integral igual; repetir UUID com outro valor; corrigir fato e repetir pedido antigo | Igual recupera mesmos IDs; divergente falha; após correção recibo original separado de estado atual inválido | Sem nova alocação, sem validação mutável anterior ao replay autorizado | SQL/API/HTTP, componente, E2E | NE |
| A20 | Série/ocorrência/fato/recibo de A; sessão B e anônima | Ler, materializar, vincular, desassociar, forjar espaço/origem e chamar helper | Negação de leitura/escrita cruzada sem adoção de contexto; recibo protegido | RLS/autorização/grants, sem fuga por erro ou replay; nenhum efeito parcial | SQL/RLS, API A/B/anônimo | NE |
| A21 | Série e versões sem materializações no período | Consultar calendário/paginar/repetir com mesmas referências | Mesmas identidades/dados; nenhuma linha de ocorrência/recibo/log financeiro criada; dia novo pode mudar atraso derivado | Zero mutação também com cancelamento/pausa; nenhuma criação de fatura/diário | Domínio, SQL/API com contagens, E2E | NE |
| A22 | Versão100 seguida de110 com vigência, exceção de data e pagamento parcial protegido | Consultar histórico antes/depois, corte anterior ao pagamento e revisão obsoleta | Versões/exceções preservadas; corte não usa pagamento posterior; escrita com revisão antiga recusa | Correção financeira recomposta conforme S1/S2, sem fingir “o que se sabia em T”; nenhuma renumeração | Domínio, SQL/API/COMMIT, componente | NE |
| A23 | Valores perto do limite900000000000000 centavos e datas1900–9999 | Tentar zero em alocação, negativo, acima do limite, tipo JSON numérico, data impossível e geração além9999; somar agregados grandes | Aceitar limites válidos, recusar entrada inválida sem efeito parcial; somas além MAX_SAFE_INTEGER exatas | Null de desconhecido não aceita coerção; futuro só em previsão; Unicode/NUL e JSON extra conforme contrato técnico futuro | Domínio, SQL/API/COMMIT, contratos web | NE |
| A24 | Base S0–S3 preservada e futuras migrations S4 aditivas | Executar regressão integral após autorização/implementação | Domínio/componentes/SQL S0/API/RLS/concorrência/COMMIT/HTTP500/histórico/Panorama/E2E/builds/lint/advisors/auditorias/bundle sem regressão | Contratos/assinaturas/migrations antigos intactos; sem skip extra, relaxar asserções ou ampliar timeout8s | Quatro conjuntos CI e integração local protegida | NE |

## Casos adicionais necessários às escolhas propostas

| ID | Estado inicial | Operação futura | Resultado esperado proposto | Invariantes financeiras específicas | Camada indicada | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| A25 | Um Pix200 corresponde a dois meses100+100 | Tentar compartilhar entre ocorrências na alternativa inicial N→1 | Informar limitação; uma ocorrência pode receber100; outra não quitada;100 restante não atribuído visível; se aprovada N↔N, substituir cenário por alocação conjunta100+100 | Não pedir dois lançamentos fictícios nem duplicar capacidade | Domínio, SQL/API/COMMIT, componente, E2E | NE |
| A26 | D desconhecido, V100, E100; outra sem V/D, E40 | Consultar e tentar marcar quitada sem confirmar D | Permanecem sem quitação comprovada; qualificar restante; confirmar D na revisão é ação separada explícita | Estimativa e pagamento não determinam dívida total por conveniência | Domínio, SQL/API, E2E | NE |
| A27 | Ocorrência atendida100 e origem efetiva100 | Desassociar com motivo, replay e nova associação concorrente | Evento histórico preservado; E0 após desassociação; origem livre só para nova decisão; replay não desfaz associação posterior | Caixa/consumo/claims não mudam; capacidade nunca usada simultaneamente | SQL/API/COMMIT, concorrência, E2E | NE |
| A28 | Despesa100 vinculada; receita, abertura, transferência e original corrigido como alvos negativos | Tentar vínculos de natureza/sinal/espaço incompatíveis e descendente arbitrário | Recusar; descendente compatível exige cadeia e escolha explícita | Sem falsa satisfação por saldo inicial, transferência ou ID parecido | Domínio, SQL/API/COMMIT | NE |
| A29 | Compra100 vinculada; refund real20 S2 e depois correção do refund para10 | Consultar atendimento e estado da fatura em cada corte | Bruto100 preservado, líquido80 depois90, revisão de devolução; sem nova cobrança/reutilização automática do20 | Caixa inalterado pelo crédito, consumo/agenda só S2; refund não equivale a correção da compra | SQL/API/COMMIT, integração, E2E | NE |
| A30 | Duas parcelas40+60 já selecionadas numa revisão de vínculo | Tornar segundo alvo inválido, ou provocar constraint diferida na última etapa | Operação inteira recusa; nenhuma materialização, D, alocação ou recibo parcial; fatos financeiros existentes intactos | Rollback também no COMMIT, não apenas retorno da função | SQL/COMMIT real, API | NE |
| A31 | Cadência mensal; futura protegida com parcial e exceção | Mudar para semanal com corte que atravessa protegida; depois propor corte após ela | Primeiro recusa/explica; segundo segmenta sem emitir slots duplicados ou mudar IDs antigos | Não cancelar parcial nem autoassociar seu fato ao novo slot | Domínio, SQL/API, E2E | NE |
| A32 | Horizonte amplo, centenas de slots, outros espaços e fatos/correções acumulados | Consultar por HTTP e paginar; trocar fuso/dia ou versão antes da confirmação | Conjunto completo declarado por janela; revisão atualizada; limite excedido recusa sem total truncado | SQL8s mantido; volume/horizonte técnicos sujeitos à prova; sem incluir dados de outro espaço | Domínio, SQL/API/HTTP, carga | NE |
| A33 | V/D100 bancário com E40; segunda com compra cartão40 | Inspecionar informação entregue a B, sem executar motor B | Bancária: E40/resto60 e origem já na base; cartão: realizado40/origem agenda/resto60; desconhecidos mantêm null | Não gerar saída100 mais fato40; não deduzir pagamento da fatura como outro consumo | Domínio/contratos, SQL/API, integração futura B | NE |
| A34 | Registro de devolução bancária sem contrato próprio e entrada genérica no histórico | Tentar inferir devolução pelo nome, ou usar compensação S1-D como reembolso de hoje | Não inferir; pendência de revisão sem nova natureza/estorno; referência informativa não muda classificação financeira | Receita continua conforme ledger; não chamar correção retroativa de devolução real | Domínio, SQL/API, componente | NE |

## Evidências futuras e aprovação humana

- Para cada execução: registrar SHA, comando, ambiente, referência temporal,
  contagens efetivas, falhas e limites. Nenhum baseline S3 106/61/167/120 aprova A24.
- A13 preserva a distinção S3: novo pedido para mesmo arquivo ativo já confirmado
  continua recusado; replay integral do pedido antigo recupera o recibo; observação
  legítima em outro extrato não cria capacidade adicional para o mesmo fato.
- Concorrência: conexões reais, espera observada quando aplicável, ordens
  A→B e B→A, revisão de capacidade, correção/desassociação/undo/arquivamento e
  materialização de slot, sem chamar ausência de erro isolado de prova de locks.
- API: mesmas condições de autorização do frontend; timeout ou resposta perdida
  exige conferir estado/rollback/recibo, nunca presumir sucesso ou cancelamento.
- Web: desktop/mobile, teclado/foco/zoom, claro/escuro/discreto, Chromium/WebKit;
  leitor de tela e aparelho físico exigem humano. Nunca aprovar manual por teste.
- Preservar capturas históricas, limites e contratos S0–S3. Instrumentação futura
  só local e sem dados bancários brutos. Encerrar stack após execução autorizada.

**Estado desta entrega:** somente critérios escritos e verificados documentalmente.
**34 cenários NE**, nenhum teste implementado, executado, ignorado ou aprovado.
