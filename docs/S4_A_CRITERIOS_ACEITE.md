# S4-A — Critérios de aceite do contrato funcional

**Checkpoint T1 — 28/10/2026:** domínio puro e testes locais autorizados após
merge do PR #14. Cobertura parcial executada e evidências em
[S4A_T1_RELATORIO_DOMINIO.md](S4A_T1_RELATORIO_DOMINIO.md). Nenhuma linha A01–A87
abaixo muda de estado: NE continua significando que o cenário integral não foi
executado/aceito. As contagens e descrições anteriores registram o planejamento;
recortes unitários não comprovam SQL, RLS, COMMIT, concorrência, API ou experiência
humana. T2 e demais fatias não foram autorizadas.

**A-DC01–A-DC10, AJ-01–AJ-04, PF-A01/PF-A02 E PF-P01 APROVADAS FUNCIONALMENTE. TESTES NÃO EXECUTADOS.**

**Complemento de28/10/2026: LF-01/LF-02 aprovadas funcionalmente**, base `0c90e3c`.
As67 linhas anteriores são preservadas; A68–A79 cobrem as novas aprovações.

**DF-01 aprovada funcionalmente em 28/10/2026, base `0de4770`:** direção fixa
na série e natureza classificatória prospectiva por C02; A80–A87 acrescentados,
preservando literalmente A01–A79. Total atual: **87 cenários, todos NE**.

27/10/2026. Referência: [contrato A](S4_A_CONTRATO_RECORRENCIAS.md) e
[registro de decisões](S4_REGISTRO_DECISOES.md). A é
recorrências/ocorrências/vínculos; B será projeção. P4-07 não autoriza orçamento
em A. Nenhum cenário abaixo foi executado; **NE = não executado**, não aprovado.
Resultados esperados consolidam os aceites funcionais do pedido do proprietário
“S4-A: consolidação final das decisões aprovadas”. Isso não aprova resultado de
teste, homologação humana, desenho SQL ou execução. PF-A01/PF-A02 foram aprovadas
funcionalmente no complemento “consolidação funcional final e desenho técnico
proposto”; A44–A55 cobrem esse aceite. PF-P01 aprovada em28/10/2026 está coberta
por A56–A67. LF-01/LF-02 receberam deliberação posterior explícita, registrada
no complemento atual, sem presumir resultados de teste ou aprovação técnica.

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
| A06 | Dia5 mensal, novembro parcial protegido, dezembro livre | Alterar permanentemente dia preferido para10 com vigência prospectiva dezembro | Novo segmento para a âncora permanente; prefixo/protegidas preservados, cauda livre antiga encerrada sem cobrança duplicada; nova cadência segue dia10 | Não mover fatos/faturas S2 nem renumerar identidades antigas; AJ-01 substitui a expectativa anterior de mesmo segmento nessa alteração estrutural | Domínio, SQL/API, E2E | NE |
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
| A25 | Um Pix200 corresponde a dois meses100+100 | Tentar compartilhar entre ocorrências na regra inicial N→1 | Informar limitação aceita; uma ocorrência pode receber100; outra não quitada;100 restante não atribuído visível e não reutilizável por outra ocorrência; N↔N somente em contrato futuro | Não pedir dois lançamentos fictícios nem duplicar capacidade | Domínio, SQL/API/COMMIT, componente, E2E | NE |
| A26 | D desconhecido, V100, E100; outra sem V/D, E40 | Consultar e tentar marcar quitada sem confirmar D | Permanecem sem quitação comprovada; qualificar restante; confirmar D na revisão é ação separada explícita | Estimativa e pagamento não determinam dívida total por conveniência | Domínio, SQL/API, E2E | NE |
| A27 | Ocorrência atendida100 e origem efetiva100 | Desassociar com motivo, replay e nova associação concorrente | Evento histórico preservado; E0 após desassociação; origem livre só para nova decisão; replay não desfaz associação posterior | Caixa/consumo/claims não mudam; capacidade nunca usada simultaneamente | SQL/API/COMMIT, concorrência, E2E | NE |
| A28 | Despesa100 vinculada; receita, abertura, transferência e original corrigido como alvos negativos | Tentar vínculos de natureza/sinal/espaço incompatíveis e descendente arbitrário | Recusar; descendente compatível exige cadeia e escolha explícita | Sem falsa satisfação por saldo inicial, transferência ou ID parecido | Domínio, SQL/API/COMMIT | NE |
| A29 | Compra100 vinculada; refund real20 S2 e depois correção do refund para10 | Consultar atendimento e estado da fatura em cada corte | Bruto100 preservado, líquido80 depois90, revisão de devolução; sem nova cobrança/reutilização automática do20 | Caixa inalterado pelo crédito, consumo/agenda só S2; refund não equivale a correção da compra | SQL/API/COMMIT, integração, E2E | NE |
| A30 | Duas parcelas40+60 já selecionadas numa revisão de vínculo | Tornar segundo alvo inválido, ou provocar constraint diferida na última etapa | Operação inteira recusa; nenhuma materialização, D, alocação ou recibo parcial; fatos financeiros existentes intactos | Rollback também no COMMIT, não apenas retorno da função | SQL/COMMIT real, API | NE |
| A31 | Cadência mensal; futura protegida com parcial e exceção | Mudar para semanal com corte que atravessa protegida; depois propor corte após ela | Primeiro recusa/explica; segundo segmenta sem emitir slots duplicados ou mudar IDs antigos | Não cancelar parcial nem autoassociar seu fato ao novo slot | Domínio, SQL/API, E2E | NE |
| A32 | Horizonte amplo, centenas de slots, outros espaços e fatos/correções acumulados | Consultar por HTTP e paginar; trocar fuso/dia ou versão antes da confirmação | Conjunto completo declarado por janela; revisão atualizada; limite excedido recusa sem total truncado | SQL8s mantido; volume/horizonte técnicos sujeitos à prova; sem incluir dados de outro espaço | Domínio, SQL/API/HTTP, carga | NE |
| A33 | V/D100 bancário com E40; segunda com compra cartão40 | Inspecionar informação entregue a B, sem executar motor B | Bancária: E40/resto60 e origem já na base; cartão: realizado40/origem agenda/resto60; desconhecidos mantêm null | Não gerar saída100 mais fato40; não deduzir pagamento da fatura como outro consumo | Domínio/contratos, SQL/API, integração futura B | NE |
| A34 | Registro de devolução bancária sem contrato próprio e entrada genérica no histórico | Tentar inferir devolução pelo nome, ou usar compensação S1-D como reembolso de hoje | Não inferir; pendência de revisão sem nova natureza/estorno; referência informativa não muda classificação financeira | Receita continua conforme ledger; não chamar correção retroativa de devolução real | Domínio, SQL/API, componente | NE |

## Regressões adicionais da aprovação final

A01–A24 e A25–A34 permanecem identificáveis. A06 foi atualizado por AJ-01:
mudança **permanente** de dia é novo segmento; reagendamento **individual** com
mesma identidade é preservado em A35. Não se apagou essa cobertura anterior.

| ID | Estado inicial | Operação futura | Resultado esperado | Invariantes financeiras específicas | Camada indicada | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| A35 | Slot nominal de28/02, outro próprio de março; identidade ainda da série/segmento/ordinal originais | Reagendar só fevereiro para02/03, consultar fevereiro/março, repetir e paginar | Slot reagendado aparece em março com mesma identidade nominal e nominal28/02 nos detalhes; não duplicar com slot próprio de março; seleção pela data ajustada, não apenas nominal | Sem movimento do diário, sem criação de nova cobrança por reagendamento e sem desaparecimento em páginas | Domínio, SQL/API, componente, E2E | NE |
| A36 | Assinatura fixa V100 e fato efetivo100; D ainda desconhecido | Vincular sem D; depois confirmar D100 na própria revisão | Primeiro não declarar quitação integral apesar de E=V; depois permitir atendimento com D explícito; não exigir tela redundante | Confirmar D não posta nem altera consumo/passivo/caixa; só os fatos existentes compõem E | Domínio, SQL/API, componente, E2E | NE |
| A37 | D novembro100 e pagamento100 em novembro; revisão de D para120 em dezembro e pagamento adicional20 em dezembro | Consultar posição recomposta até novembro e trilha de confirmação/revisão | Posição de novembro usa D120, E100 e restante20; identifica revisão em dezembro; pagamento20 de dezembro não entra em E de novembro; trilha conserva D100 e depois120 nos instantes reais | AJ-02 sem antecipar conhecimento ou dinheiro; sem reconstrução bitemporal completa nem alteração de partidas | Domínio, SQL/API, contratos web, E2E | NE |
| A38 | Compra S2 de100 com somente40 alocados à ocorrência; refund20 sem destinação identificável | Consultar, repetir em outra sessão e tentar concluir sem nova evidência | Estado pendente de revisão pode permanecer não resolvido nesta versão; bruto/líquido S2 preservados; sem rateio presumido ou quitação líquida | AJ-03 não cria crédito/receita/cobrança/compensação nem libera capacidade por dedução inventada | SQL/API, integração S2, componente, E2E | NE |
| A39 | Ocorrência atendida parcialmente com evidência bancária; em outro cenário, com compra cartão | Tentar adicionar evidência do outro meio na mesma ocorrência | Recusar mistura inicial com explicação; não somar compra e pagamento da fatura como dois atendimentos; eventual separação de intenção exige revisão | Preservar S2, capacidade e ledger; nenhuma quitação bancária derivada da compra | Domínio, SQL/API/COMMIT, E2E | NE |
| A40 | Calendário com slots dentro e fora do intervalo; sem mutações pendentes | Consultar sem horizonte explícito, com12 meses e acima12 meses | Janela inicial90 dias informada; até12 meses respeitados; acima recusa explícita sem truncamento nem recibo; quantidade de itens não herda500 da S3 | A-DC10 operacional, não aprovação do horizonte da projeção B; nenhum efeito financeiro | Domínio, SQL/API/HTTP, componente | NE |
| A41 | Mais de uma página de ocorrências, incluindo nominal fora da janela mas ajustada para dentro, versões e exceções | Percorrer/repetir páginas sob contexto válido e exercitar revisão incompatível entre páginas | Seleção por ajustada, identidades/cobertura estáveis sem repetição ou omissão; mudança incompatível não pode atravessar silenciosamente a consulta; tratamento exato do cursor será especificado tecnicamente | Nenhum total integral inferido da primeira página, nenhuma mutação em leitura ou recriação de slot | Domínio, SQL/API/HTTP, E2E | NE |
| A42 | Aluguel vencido em outubro, consulta de novembro, outra pendência fora do intervalo ajustado | Consultar calendário e usar acesso explícito às pendências externas | Intervalo coberto e existência de vencidos externos informados; pendência recuperável pelo mecanismo explícito; nominal e ajustada acessíveis | AJ-04/A-DC08/10 não cancelam/quitam atraso nem repetem cobrança no slot seguinte; leitura sem efeitos colaterais | SQL/API/HTTP, componente, E2E | NE |
| A43 | Origem efetiva de100; em outro cenário origem110 e D100 | Pedir alocação110 contra origem100; depois alocar110 da origem110 | Primeiro exige revisão e não confirma E110 sem capacidade; segundo comporta E110 e excesso10 sobre D100, com reconhecimento explícito | Excesso sobre D não equivale a exceder capacidade; sem crédito/dívida contábil automática ou duplicação da origem | Domínio, SQL/API/COMMIT, componente | NE |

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
**87 cenários NE**:24 obrigatórios,10 complementares anteriores,9 adicionais da
consolidação,12 de PF-A01/PF-A02,12 de PF-P01,12 de LF-01/LF-02 e8 de DF-01.
Nenhum teste implementado, executado, ignorado ou aprovado.

## Complemento aprovado PF-A01/PF-A02 — A44–A55

As 43 linhas anteriores são preservadas. Esta extensão registrou o aceite
PF-A01/PF-A02; PF-P01 recebeu aprovação posterior própria, documentada abaixo.
Não atribuir o novo aceite ao checkpoint antigo. Todas as invariantes comuns valem.

| ID | Estado inicial | Operação futura | Resultado esperado | Invariantes financeiras específicas | Camada indicada | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| A44 | Recorrência vinculada a conta própria A; passado e futuro existentes | Arquivar A pelo fluxo vigente e consultar | Série e passado preservados; expectativa futura visível com configuração pendente | Não cancelar previsão, reativar conta ou mudar saldo | SQL/API, componente, E2E | NE |
| A45 | Assinatura mensal40 no cartão A; cartão B ativo | Arquivar A; revisar explicitamente expectativa futura para B | Passado continua em A; sem seleção automática de B; futuras passam a B só após revisão | Não criar compra em B, alterar fatura A ou quitar assinatura | Integração S2, SQL/API, E2E | NE |
| A46 | Evidências históricas efetivas em conta/cartão depois arquivados | Consultar atendimento e recibos após arquivamento | Vínculos e validade histórica preservados; arquivamento isolado não zera E | Nenhum fato/claim/recibo apagado; nenhuma compensação | SQL/API, histórico, componente | NE |
| A47 | Fato antigo efetivo em conta/cartão próprio arquivado; ocorrência histórica compatível | Associar após revisão; tentar origem alheia ou neutralizada | Primeiro permitido por elegibilidade; demais recusados | Vínculo não é nova postagem; preserva correções legítimas e isolamento | SQL/API/COMMIT, RLS, E2E | NE |
| A48 | Futuras com referência arquivada: uma V40, outra V=null | Consultar calendário e informação para B | Ambas visíveis como configuração pendente; V40 e desconhecido distintos; origem substituta ausente | Sem zero implícito, dispensa ou liquidação; B não recebe falsa certeza | Domínio, contratos, SQL/API, componente | NE |
| A49 | Recurso arquivado e intenção futura | Tentar usar S4 como criação de compra/despesa comum; exercitar correção histórica autorizada S1/S2 em cenário separado | S4 não oferece nem executa postagem; regra antiga recusa nova postagem; correção histórica mantém contrato | Nenhuma extensão de permissões nem bloqueio novo em S0–S3 | SQL/API, regressão S1/S2/S3, E2E | NE |
| A50 | Conta variável V=null, D desconhecido e sem evidência | Consultar e revisar valor | Desconhecido e restante desconhecido explícitos, sem quitação | Null não convertido em zero; zero fatos financeiros | Domínio, contratos, SQL/API, componente | NE |
| A51 | Estimativa explicitamente V=0; D desconhecido | Criar intenção e consultar/recalcular | Zero informativo preservado, não pago nem dispensado; confirmação monetária não inferida | Não criar evento zero nem definir D=0; identidade preservada | Domínio, SQL/API/COMMIT, E2E | NE |
| A52 | V fixo50 ou V0/null em cenários separados; fato compatível50 | Confirmar D50 explicitamente; tentar D0/negativo | D positivo aceito e auditável; D0/negativo recusados; atendimento depende do fato válido | Confirmação não altera ledger nem transforma V em devido automaticamente | Domínio, SQL/API/COMMIT, componente | NE |
| A53 | Assinatura50; novembro sem evidência e gratuito por concessão individual | Registrar dispensa explícita com motivo/revisão | Novembro dispensado, não pago; histórico da decisão e recibo preservados | Sem D monetário zero, pagamento fictício, receita ou compensação | SQL/API/COMMIT, replay, E2E | NE |
| A54 | Novembro dispensado A53, dezembro previsto50 | Repetir consultas, paginar e alterar versão prospectiva sem revisão de protegida | Mesma identidade dispensada, não reaparece cobrança; dezembro segue50 até alteração própria válida | Leitura sem mutação; dispensa protege slot, não toda série | Domínio metamórfico, SQL/API, E2E | NE |
| A55 | Novembro previsto50 e posteriormente dispensado sem pagamento; evento registrado em dezembro | Consultar posição recomposta de novembro e trilha de revisão | Estado atualmente aplicável identificado com aviso da revisão posterior; trilha mantém expectativa e instante real; não afirmar conhecimento prévio ou pagamento | Somente fatos até corte compõem E; sem reprodução bitemporal ou dispensa financeira fictícia | Domínio, SQL/API, histórico, contratos web | NE |

## PF-P01 aprovada — dispensa, abatimento e reabertura — A56–A67

As 55 linhas anteriores permanecem idênticas. Para cada cenário, valem as
invariantes comuns e a ausência de qualquer alteração do ledger pela operação S4.
Este bloco pertence ao aceite PF-P01: a cobertura abaixo usa nova confirmação
explícita de D quando a cobrança é conhecida. Os recortes então pendentes
LF-01/LF-02 foram aprovados posteriormente e são cobertos em A68–A79. LF-02
é encerramento por estorno integral comprovado, não dispensa por equivalência.
Isso não reescreve as67 linhas anteriores nem presume resultados de testes.

| ID | Estado inicial | Operação futura | Resultado esperado | Invariantes financeiras específicas | Camada indicada | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| A56 | Ocorrência V50, E atual0, fornecedor concede isenção integral | Dispensar com motivo/revisão; tentar sem motivo ou com revisão antiga | Dispensa individual auditável no caso válido; demais recusam integralmente | Não é paga, D monetário zero, exclusão de identidade ou concessão aos outros slots | Domínio, SQL/API/COMMIT, E2E | NE |
| A57 | V=null, D desconhecido, E0; isenção integral explícita | Registrar dispensa e consultar | Dispensada sem fabricar estimativa ou pagamento; V histórico desconhecido preservado | Ausência de estimativa não virou zero; nenhum fato financeiro | Domínio, contratos, SQL/API, componente | NE |
| A58 | V=0 informativo, D desconhecido, E0 | Consultar antes; depois dispensar expressamente com motivo | Antes não dispensada/paga; depois dispensa auditável por ação própria | Zero não prova isenção; sem pagamento fictício ou mutação em leitura | Domínio, SQL/API, E2E | NE |
| A59 | D100/E40, fornecedor dispensa os60 restantes de obrigação real | Revisar D para40 com motivo, autor e revisão esperada | Integralmente atendida, D100→40 e E40 preservados; concessão real identificada | Não apagar pagamento40 nem declarar dispensa integral; ledger idêntico | Domínio, SQL/API/COMMIT, E2E | NE |
| A60 | D100/E40 em dois pagamentos10+30; V estimado120 | Confirmar explicitamente D=E=40 | Restante0 sem alterar V ou pagamentos; histórico de revisão preservado | Igualdade sozinha não confirma D; não somar os dois lados contábeis ou gerar alocação nova | Domínio, SQL/API, componente | NE |
| A61 | D100/E40, fatos ainda válidos | Revisar D para20 | Excesso20 e necessidade de revisão, vínculos preservados; não afirmar quitação sem tratar revisão | Sem crédito, devolução ou descarte automático do excesso; capacidade original intacta | Domínio, SQL/API/COMMIT, E2E | NE |
| A62 | Ocorrência dispensada sem E; fornecedor volta a cobrar50 | Reabrir explicitamente com nova confirmação D50 e revisão | Mesma identidade, dispensa histórica intacta, D50 atual explícito e atendimento pendente | Nenhum pagamento, ocorrência nova ou evidência antiga reativada; LF-01 não é decidida por esse caso | SQL/API/COMMIT, histórico, E2E | NE |
| A63 | Dispensa confirmada e depois reabertura confirmada; respostas perdidas | Repetir cada UUID/payload; divergir payload; consultar estado atual separado | Mesmos recibos/IDs originais; divergência recusa; replay da dispensa não desfaz reabertura posterior | Autorização atual antes do replay; sem nova transição ou alocação | SQL/API/HTTP/COMMIT, E2E | NE |
| A64 | E0 na prévia, fato40 elegível ainda não associado | Duas sessões tentam dispensa e vínculo do fato nas duas ordens; outro caso revisa D simultaneamente | Uma revisão vence; pedido obsoleto recusa integralmente; não confirmar dispensa integral com E atual positivo | Locks/revisão cobrem origens já vinculadas e novas; sem estado dispensada e atendida criado silenciosamente | Conexões reais, SQL/API/HTTP/COMMIT | NE |
| A65 | Abatimento D100→40 após E40 | Corrigir pagamento40 para30 por S1-D; consultar e escolher substituto explicitamente | Antes da reassociação E antigo inválido/revisão; depois E30/D40/restante10; D não vira30 automaticamente | Só S1-D altera saldo; sem seguir cadeia, bloquear correção ou preservar falsa quitação | SQL/API/COMMIT, concorrência, integração S3, E2E | NE |
| A66 | Novembro D100 e pagamento40 em novembro; abatimento para40 em dezembro; outro pagamento posterior em cenário separado | Consultar corte novembro e trilha antes/depois da revisão | Posição recomposta usa D40 e somente E até novembro; aviso da revisão em dezembro; trilha mantém valores/instantes reais | Sem antecipar pagamento posterior ou conhecimento passado; AJ-02 preservado | Domínio, SQL/API, histórico, contratos web | NE |
| A67 | Novembro dispensado, dezembro livre; versões e reagendamento individual no histórico | Repetir consultas/páginas/recalcular calendário e alterar valor futuro; depois reabrir só por comando explícito | Dispensa não ressuscita, não duplica nem desaparece; só reabertura explícita muda intenção com mesma chave | Sem escrita em leitura, recuperação automática ou efeito na outra ocorrência; revisão incompatível pede nova consulta | Domínio metamórfico, SQL/API, componente, E2E | NE |

## LF-01/LF-02 aprovadas — A68–A79

Os [protocolos](S4_A_PROTOCOLOS_INTEGRIDADE.md) relacionam os cenários às
transações/guardas e provas futuras PG01–PG16. Aprovação funcional não aprova
resultados, mecanismos físicos ou execução. Todas as invariantes comuns valem.

| ID | Estado inicial | Operação futura | Resultado esperado | Invariantes financeiras específicas | Camada indicada | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| A68 | Assinatura80 dispensada, antigo D80; fornecedor volta a cobrar sem informar valor | Reabrir explicitamente com D desconhecido e revisão | Mesma ocorrência, reaberta aguardando confirmação; D atual desconhecido, D80/dispensa históricos | Não inventar montante/zero, restaurar D80, criar cobrança duplicada ou declarar integral | Domínio, SQL/API/COMMIT, componente, E2E | NE |
| A69 | Reaberta com D desconhecido; evidência efetiva40 vinculada explicitamente | Confirmar posteriormente D50; em outro cenário D40 | Primeiro E40/restante10; segundo integral se sem revisão pendente; antes da confirmação nenhum integral | V e E não determinam D; confirmação não altera fatos | Domínio, SQL/API/COMMIT, E2E | NE |
| A70 | Dispensa antiga e reabertura desconhecida, com evidências históricas liberadas/neutralizadas | Repetir UUID/payload após resposta perdida e consultar ledger/recibos | Mesmo recibo e chave; evidências antigas não ressuscitam, saldo/contagens iguais | Sem nova receita, despesa, compensação ou alocação implícita; replay antigo não reverte estado novo | SQL/API/HTTP/COMMIT, histórico | NE |
| A71 | Ocorrência dispensada protegida, série com futuros livres | Concorrer reabertura com confirmação D, dispensa ou cancelamento de série nas duas ordens | Revisão obsoleta recusa integralmente; preservar protegida e mesma chave; não retomar série ou cancelar pagamentos implicitamente | Releitura pós-lock, autor/revisões/recibo íntegros, nenhum estado intermediário confirmado | Conexões reais, SQL/API/COMMIT, E2E | NE |
| A72 | Compra efetiva100 vinculada, refund real S2 válido100, obrigação específica comprovadamente encerrada sem ambiguidade | Revisar e registrar encerramento por estorno integral | Encerrada por estorno integral; bruto100/líquido0, compra/refund/vínculos preservados | Não é dispensa/pagamento bancário/quitada fatura, nem crédito S4; E bruto não apagado | Domínio, integração S2, SQL/API/COMMIT, E2E | NE |
| A73 | Zero agregado em fatura ou compra neutralizada por correção de erro, sem refund real aplicável | Tentar concluir por estorno integral ou equivaler a dispensa E0 | Recusar conclusão sem prova real; estados distintos e revisão explícita | Não usar correção S1-D/S2 como devolução real, nem somar fatos não relacionados | Domínio, SQL/API/COMMIT, componente | NE |
| A74 | Compra integralmente devolvida, mas destinação/obrigação da ocorrência incerta ou cobrança do fornecedor ainda exigível | Revisar proposta de encerramento | Permanece revisão pendente; total zero da compra não determina encerramento da obrigação | Sem rateio, quitação, dispensa ou nova cobrança inventada; evidências preservadas | Domínio, SQL/API, componente, E2E | NE |
| A75 | Compra100 e refund20, inclusive alocação40 em cenário separado | Consultar e tentar encerramento integral | Devolução parcial/ambígua continua revisão; bruto/líquido distintos, nenhum encerramento presumido | Sem liberar capacidade ou ratear20 na parcela40; contratos S2/AJ-03 preservados | Integração S2, SQL/API/COMMIT, E2E | NE |
| A76 | Ocorrência encerrada com compra100/refund100 identificados | Corrigir ou neutralizar refund por S2; concorrer correção com comando de encerramento | Se correção venceu, snapshot antigo recusa; se posterior ao encerramento válido, leitura atual reavalia para revisão | Sem congelar conclusão, seguir refund substituto automaticamente ou bloquear correção legítima | Conexões reais, SQL/API/COMMIT, E2E | NE |
| A77 | Compra em novembro, refund em dezembro, decisão de encerramento posterior | Consultar cortes antes/depois, incluindo correção posterior retroativa S2 | Antes do refund, não há prova financeira futura de integral; depois, bruto/líquido e trilha corretos; indicar revisão posterior | Corte financeiro e conhecimento não confundidos; sem reprodução bitemporal prometida | Domínio, SQL/API, histórico, contratos web | NE |
| A78 | Novembro encerrado por refund; dezembro previsto; ocorrência reagendada e versões existentes | Consultar/paginar/recalcular e mudar versão futura | Identidade/histórico de novembro preservados, sem nova cobrança para mesma competência; dezembro e série continuam conforme decisões próprias | Sem encerramento/cancelamento global, escrita em leitura ou desaparecimento silencioso | Domínio metamórfico, SQL/API, E2E | NE |
| A79 | Compra100/refund100; fatura parcialmente paga e crédito aplicado em outro ciclo conforme S2 | Encerrar acompanhamento e repetir leitura/replay | Compra/refund, consumo líquido, crédito/faturas e caixa mantêm os resultados S2; nenhum efeito adicional | Não ratear pagamento por compra, criar depósito/crédito novo ou duplicar consumo/caixa; origem não reutilizada | SQL/API/COMMIT, integração S2/S3, E2E Chromium/WebKit | NE |

## DF-01 aprovada — direção fixa e natureza versionada — A80–A87

Os79 cenários anteriores mantêm IDs, texto e status não executado. Estes oito
cenários são requisitos futuros, não testes rodados. DF-01 não autoriza desenho
físico, migration ou implementação. Todos preservam as invariantes comuns.

| ID | Estado inicial | Operação futura | Resultado esperado | Invariantes financeiras específicas | Camada indicada | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| A80 | Série income com slots livres, versão inicial e histórico; outro cenário expense com parcial | Tentar inverter direction por C02, C03, C14 e escrita privilegiada controlada em nova F03 | Recusar na RPC/guarda pertinente e no COMMIT quando aplicável; nenhuma revisão parcial ou série invertida, mesmo sem vínculos | Direção semântica da série permanece inicial; fatos/D/E/alocações/saldos preservados; payload divergente em replay continua sujeito à idempotência | Domínio, SQL/API/COMMIT, RLS, componente | NE |
| A81 | Série income com histórico e evidências próprias; proprietário deseja planejar expense | Criar outra série por C01 com nova direção | Nova série permitida, com IDs/segmento/K próprios; anterior e seu histórico intactos; nenhum transporte automático de pagamentos ou ocorrências | Previsão não posta fato; capacidade ocupada não é copiada nem liberada; nenhuma migração contábil | Domínio, SQL/API/COMMIT, E2E | NE |
| A82 | Série expense recurring_bill, valor40, livres futuros e vigência prospectiva revisada | C02 altera somente nature para subscription; em cenário separado tentar mudar natureza por C03 | C02 cria F03/faixas F05 dos livres; mesma série/segmento/K e antes/depois com autor/instante/motivo, sem F04 novo. C03 recusa natureza divergente de sua versão-base, sem atalho de calendário | Classificação não muda valor, D/E, pagamentos, alocações, calendário, consumo, caixa ou regras financeiras | Domínio, SQL/API/COMMIT, componente, E2E | NE |
| A83 | Série subscription com próxima vigência livre e referências legítimas | C02 altera somente nature para recurring_bill | Transição inversa aceita, prospectiva e auditável; mesma identidade; protegidas preservadas | Sem reinterpretação de dívida/assinatura ou criação de receita/despesa; preço/categoria/meio continuam sujeitos aos próprios contratos | Domínio, SQL/API/COMMIT, E2E | NE |
| A84 | Slots protegidos por D, pagamentos parciais, exceção ou dispensa em nature recurring_bill; outros livres | Revisar nature para subscription por C02 e consultar condições de todos | Livres abrangidos usam nova versão; protegidos conservam applied_version_id/natureza anteriores, independentemente de estarem antes ou depois da vigência | Não alterar D, E, dispensa, evidências ou condições protegidas por propagação global; sem falsa quitação | SQL/API/COMMIT, domínio, componente, E2E | NE |
| A85 | Série/segmento com slots calculados e materializados, mesmas datas e valores | Aplicar as duas revisões legítimas de natureza e comparar calendário/identidades | K, ordinais, segmento e datas inalterados; só versões/faixas/eventos/revisões autorizadas mudam; consulta repetida sem mutação | Sem duplicação de ocorrência, renumeração, desaparecimento, geração financeira ou alteração de capacidade | Domínio metamórfico, SQL/API, E2E | NE |
| A86 | Revisão de natureza confirmada com resposta perdida; outro cenário com duas sessões e mesma revisão esperada | Replay igual/divergente; concorrer duas revisões C02 nas duas ordens | Replay igual devolve mesma versão/evento/recibo; divergente recusa; concorrente obsoleta recusa integralmente, só prossegue com nova prévia e confirmação | Nenhum evento/versão duplicado, vigência sobreposta ou atualização perdida; rollback até COMMIT e protocolo RE01–RE08 preservados | SQL/API/HTTP, conexões reais, COMMIT, E2E | NE |
| A87 | Ocorrência livre ou protegida e C14 disponível para condições individuais permitidas | Enviar nature ou direction em p_override de C14; em separado revisar nome/valor permitido | Campos proibidos recusados por schema/servidor, sem promover comando para C02. Revisão legítima de outros campos mantém regras existentes; natureza da protegida não muda | Nenhuma classificação individual arbitrária, inversão de direção, edição do diário ou migração de alocação | Domínio, SQL/API/COMMIT, componente, E2E | NE |

Rastreabilidade: DF-01 → F02/F03/F05/F06 → C01/C02/C03/C14 e leituras por versão
→ A80–A87 → grupos futuros PG07/PG09/PG12. Nenhuma linha acrescenta nova natureza
contábil ou altera os contratos S0–S3. Verificação empírica continua pendente.
