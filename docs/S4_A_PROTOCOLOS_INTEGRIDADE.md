# S4-A — Protocolos de integridade propostos

**PROPOSTA TÉCNICA — AGUARDANDO REVISÃO E AUTORIZAÇÃO EXPRESSA DE IMPLEMENTAÇÃO.**

28/10/2026, base `0c90e3c`, branch `docs/s3-encerramento-s4-preliminar`.
Este documento especifica protocolos verificáveis para AT-01–AT-08. Não contém
DDL/SQL executável, não cria objetos nem comprova comportamento em PostgreSQL.
LF-01/LF-02 foram aprovadas funcionalmente pelo proprietário; mecanismos abaixo
continuam propostas técnicas. Dinheiro e efetividade financeira pertencem a S0–S3.

Fontes: [contrato](S4_A_CONTRATO_RECORRENCIAS.md),
[registro](S4_REGISTRO_DECISOES.md), [desenho](S4_A_DESENHO_TECNICO_PROPOSTO.md),
[auditoria](S4_A_AUDITORIA_TECNICA.md) e [aceite](S4_A_CRITERIOS_ACEITE.md).
Todas as referências a testes PG01–PG16 são **futuras e não executadas**.

## 1. Invariantes e autoridades

| ID | Invariante verificável |
| --- | --- |
| IN01 | Previsão, associação, D, dispensa, reabertura e encerramento não escrevem diário/agenda/claims S0–S3 |
| IN02 | Chave K=(espaço,série,segmento,ordinal) única; preço/data ajustada/página não mudam K |
| IN03 | Slot protegido preserva condições/version_id aplicáveis; exceção/revisão explícita não renumera slot |
| IN04 | Origem canônica tem no máximo uma ocorrência titular corrente; magnitude atribuída positiva <= capacidade elegível; nenhuma dupla soma de aliases |
| IN05 | E usa somente alocações correntes válidas e fatos efetivos até o corte; passado corrigido segue S1-D/S2, não claim ativo |
| IN06 | Vnull, V0, D positivo, dispensa e encerramento por refund são distintos; D desconhecido não declara integral |
| IN07 | Comando usa revisão e dependências relidas após locks, incluindo evidências já associadas; nenhuma decisão financeira baseada em snapshot anterior à espera |
| IN08 | Evento/liberação/versão/recibo é histórico imutável; projeções correntes correspondem exatamente à trilha |
| IN09 | Autorização atual precede replay; mesmo UUID/payload retorna resultado original, divergente recusa; perda de resposta não cria outra operação |
| IN10 | Mesmo espaço/autor/contexto e conjunto completo conferidos no COMMIT; zero linhas por RLS não prova integridade |
| IN11 | Consulta sem mutação; cobertura/cursor coerentes, sem truncagem financeira ou desaparecimento silencioso |
| IN12 | Conclusão LF-02 exige prova de refund real integral e aplicabilidade à obrigação; perde validade se evidências mudarem; sem crédito S4 ou bloqueio de correção antiga |

V e D transportados como magnitude textual em centavos, null explícito para
desconhecido; somas BigInt/numeric exatas. Recomendam-se limite individual já
usado no domínio (900000000000000), datas1900–9999, motivo1–300 caracteres e
nome1–100, como parâmetros técnicos ainda sujeitos à revisão do contrato físico.
Sem coerção de número JSON, campos extras, NUL ou data impossível. Normalização
Unicode/textual deverá ser igual em domínio e servidor, sem truncar silenciosamente.

## 2. Inventário real de serialização e leituras

As linhas citadas são da base `0c90e3c`, inspecionada sem banco. Não afirmar
que uma função existente já implemente a S4 ou proteja dados que ela não conhece.

| Operação / referência | Ordem explícita e leituras | Implícitos / invalidação relevante |
| --- | --- | --- |
| [S0 postagem](../supabase/migrations/20261014200000_s0_integrity.sql), post_financial_event, linhas33–111 | Autoriza e compara idempotência; contas UUID SHARE76 antes de postar | lock_entry_for_line, linhas4–13, toma UPDATE no cabeçalho ao inserir linha. Em postagem normal é cabeçalho novo, não o original da evidência S4. FKs obtêm locks de referência |
| [S1-C](../supabase/migrations/20261015031000_s1c_personal_operations.sql), comentário inicial e operation_replay | Pedido→categoria SHARE→contas SHARE→posting→classificação/recibo | Reclassificar altera metadado, não capacidade; arquivo define autenticação/contexto e validação de dia |
| [S1-D](../supabase/migrations/20261015050000_s1d_corrections.sql), correct_personal_movement, linhas78–132 | Pedido/replay; formato/linhas imutáveis lidos; categoria109 e contas113 antes de advisory original116; verifica correção existente após lock; inversão/substituto/recibo | Original não é atualizado: cria reversão e personal_corrections. Capacidade do original passa a inválida; substituto é outra origem selecionável explicitamente |
| [S2](../supabase/migrations/20261016011000_s2_card_operations.sql), mutate_personal_card, linhas129–234 | Pedido140/replay→cartão153→revisão156–157→recursos em card_post; compra/pagamento/refund/correção/classificação/settings compartilham cartão | FKs e linhas de cabeçalhos novos; correção cria reverse na data original. Refund real93–111 mantém compra e usa purchase_root_id; pode invalidar conclusão sem neutralizar compra |
| [Agenda S2](../supabase/migrations/20261016010000_s2_card_model.sql), card_agenda145–171 | Leitura STABLE de itens/transações por data e revisão | Sem lock de escrita; crédito/fatura não é caixa nem rateio por assinatura |
| [S3 confirmação](../supabase/migrations/20261024061811_s3_imports.sql), linhas340–368 | Pedido348→espaço S3352→cartões355→categorias357→regras359→contas360→originais362→linhas365; prévia366 recalculada | Observação/claim não cria capacidade. Criações chamam S1; dados S4 não entram nas dependências S3 |
| [S3 undo](../supabase/migrations/20261024061811_s3_imports.sql), linhas454–507 | Pedido460→espaço S3463→contas466→originais480→linhas482; dependências e efetividade conferidas; criações compensadas por S1-D | Undo de observação não neutraliza manual; nenhum DELETE de fato ou chamada a S4 |
| [Efetividade/cadeia S3](../supabase/migrations/20261024061811_s3_imports.sql), linhas124–155 | Helpers STABLE, sem locks; banco reconhece tipos incluindo abertura/transferência/pagamento, não compra | S4 deve restringir elegibilidade a receita/despesa e ler compra pela estrutura S2; helper não é autorização nem sincronização |
| [S0 imutabilidade](../supabase/migrations/20261014190000_s0_foundation.sql), linhas84–115; [bootstrap](../supabase/migrations/20261015010000_s1b_personal_onboarding.sql), linhas39–53 | IDs/tipo/espaço/moeda de conta e diário imutáveis; serialização owner-bootstrap ocorre no INSERT do espaço | Mudança de nome/fuso não é correção financeira; referências existentes não são movidas. Não foi encontrado caminho legítimo antigo que peça lock S4 |

Guardas existentes: require_balanced_entry (S0), require_correction_integrity
(S1-D), require_card_integrity (S2), require_import_integrity e integridade de
claims/reconciliações (S3). Conferem seus próprios conjuntos no COMMIT; nenhuma
guarda antiga prova ocupação, D ou encerramento S4. A migration
[lookup bounds](../supabase/migrations/20261027130000_s3_import_lookup_bounds.sql)
preserva validações e restringe o conjunto antes de trabalho caro, padrão a observar.

## 3. Estado mínimo de controle, separado do dinheiro

Proposta concreta que complementa o modelo lógico, sem DDL:

- **Cabeça de série/ocorrência:** revisão monotônica, intenção corrente, versão
  aplicada ao proteger, data ajustada e último evento. Protegida permanece tal
  mesmo se E ficar inválido ou houver desassociação; história não vira slot livre.
- **Controle de origem:** uma linha por chave canônica no espaço, revisão,
  titular nullable e alocação corrente nullable. Banco usa entrada+partida de
  ativo elegível; cartão usa transação de compra, não raiz de refund/fatura/FITID.
- **Uma atribuição corrente por origem:** magnitude única positiva; incremento
  ou redução substitui explicitamente a atribuição na mesma ocorrência, liberando
  a antiga por evento e apontando à nova atomicamente. N origens distintas podem
  atender uma ocorrência. Não há fragmentos ativos independentes que somem acima
  da capacidade. Trilha antiga não é apagada nem somada de novo.
- **Manifesto interno de operação:** IDs novos planejados, espécie, espaço,
  autor capturado após autorização, UUID, payload normalizado, revisões antes/depois,
  conjunto de recursos, fatos/provas revisados e identidade de transação gerada
  pelo banco. Registro privado imutável, inserido pelo comando após os locks,
  sem INSERT/UPDATE/DELETE/SELECT de cliente. Não é uma GUC nem prefixo de UUID.
- **Recibo final:** resultado original, IDs/revisões, autoria e ligação única ao
  manifesto; acessível só ao proprietário. Manifesto, eventos, controles e recibo
  precisam existir completos no mesmo COMMIT. Manifesto sem recibo também falha.

O manifesto acrescenta prova de completude de metadados, não nova autoridade
financeira. IDs gerados são conhecidos antes das escritas; a guarda compara
conjunto exato, não apenas contagens/total. Alternativa de só inferir tudo do
recibo é menor em tabelas, mas mistura saída pública e prova privada. Recomenda-se
separação para limitar privilégios e detectar inserções indevidas contra recibo antigo.
Formato físico e papel proprietário continuam para revisão técnica.

## 4. AT-01 — protocolo transacional L00–L09

Unidade proposta: um comando S4 por transação de RPC HTTP, sem executar mutações
S0–S3 na mesma transação. Vários vínculos da revisão são partes de um comando,
não várias chamadas encadeadas. Manifesto identifica a transação; segundo comando
S4 distinto na mesma transação é recusado antes de novos locks (unicidade por
transação e verificação no início). Replay igual continua sendo replay.
Composição SQL arbitrária com locks financeiros previamente adquiridos não é
protocolo suportado: não se promete ausência de deadlock nesse caso. A API não
expõe SQL dinâmico ou wrappers de composição; o harness futuro deve testar essa
restrição e usar transações separadas nas corridas. Não alterar contratos antigos.

Recomenda-se Read Committed e comando PL/pgSQL VOLATILE, com instruções separadas.
Não elevar isolamento global de S0–S3. Em isolamento de snapshot fixo, não prometer
releitura fresca: recusar modo não suportado ou tratar falha de serialização;
contrato de execução da API deve fixar/verificar o modo antes de aceitar comando.
Função de consulta STABLE pode oferecer leitura consistente; não pode conter
espera e depois ser usada como se renovasse o snapshot do próprio statement.
Referência: [PostgreSQL17 — volatilidade](https://www.postgresql.org/docs/17/xfunc-volatility.html).

| Fase | Ação concreta / condição de saída |
| --- | --- |
| L00 | Autenticar JWT atual, obter contexto pessoal pronto e owner do espaço. Autorizar cada ID antes de usá-lo em locks. Sem adotar espaço do payload |
| L01 | Validar/normalizar formato fechado, tipos, montantes, datas, multiplicidade e espécie; rejeitar duplicação de origem em uma lista. Construir payload canônico completo |
| L02 | Advisory transacional de pedido S4 por espaço/UUID. Buscar recibo e comparar payload. Igual retorna resultado original; divergente recusa. Só pedido novo segue aos estados mutáveis |
| L03 | Proteger contexto do espaço com lock de linha SHARE, antes dos locks financeiros; reler autorização/fuso e validar referência temporal. Fazer leitura preliminar única de revisões, alocações existentes, origens novas, liberações/substitutos e prova de refund; formar conjunto C0 ordenado |
| L04 | Adquirir advisory S2 de cartão por UUID; depois advisory S1-D de original bancário por UUID; depois advisory S1-C de linhas de classificação relevantes à revisão, por UUID. São as mesmas chaves dos escritores antigos. Não adquirir locks S3 nem categoria/conta UPDATE/SHARE |
| L05 | Adquirir advisory S4 de escrita do espaço; depois cabeças de séries/ocorrências e controles de origem por chave ordenada. Se controle ainda não existe, a exclusividade S4 permite criá-lo mais tarde; unicidade é defesa adicional |
| L06 | Em NOVA instrução após todas as esperas, reler conjunto C1 e revisões S4/financeiras. Exigir C1=C0 em identidade dos recursos e igualdade das revisões/fatos relevantes com a revisão apresentada. Se surgiram origem/slot/dependência não bloqueados, rollback/conflito; nunca adquirir lock antigo tardiamente |
| L07 | Recomputar elegibilidade, efetividade, E agregado, capacidade de TODAS as origens correntes afetadas, intenção/D/dispensa/encerramento. Reavaliar estado financeiro no dia autorizado. Recusar operação obsoleta antes de escrever; não escolher substituto, refund ou D automaticamente |
| L08 | Inserir manifesto privado com plano completo; materializar K se necessário; eventos/liberações/revisões/controles e recibo. Incrementar revisões da ocorrência/série pertinentes e do espaço S4. Uma falha cancela toda a transação |
| L09 | Guardas diferidas leem conjunto integral, conferem completude/relacionamentos/validações da nova operação sob os locks ainda mantidos. COMMIT ou rollback integral; nenhuma escrita no diário. HTTP só retorna sucesso após conclusão transacional |

### 4.1 Fechamento C0/C1 e proteção do agregado

Inclui alocações correntes **já associadas**, inclusive inválidas a desassociar,
novas origens, substituto escolhido, compra/raiz/refunds utilizados, referência
de cartão cuja revisão de configuração foi exibida e os slots alterados. Correção
de um fato bancário é detectada pelo vínculo personal_corrections do original;
cartão é protegido pelo lock global e revisão card_operations, além da comparação
dos fatos relevantes. Ausência de correção/refund também é dado a revalidar.

Cabeças/ocupações S4 não ficam congeladas durante a descoberta: outra S4 pode
mudar o conjunto antes de L05. C1 diferente causa conflito e rollback, mesmo
que se pudesse obter mais um lock. A próxima tentativa é uma nova revisão,
não um loop interno acumulando recursos em ordem diferente.

Versões/pausas da série que apenas preservam protegidas não precisam bloquear
todos os fatos do passado: a proteção é histórica e persistida, não depende
de E atual. Se o comando apresenta/conclui atendimento ou altera alocação/D,
aplica fechamento financeiro completo da ocorrência. Assim não surge uma exceção
para revisão de D sem origens novas, origem do AT-01.

Lock do contexto estabiliza fuso durante a decisão; não adota relógio cliente.
O dia financeiro é referência do servidor para o statement, conforme padrão S1/S2;
comando novo compara o contexto de revisão. Virada de dia exige nova revisão;
replay autorizado continua original. Não usar uma data antiga para simular E0.

### 4.2 Grafo explícito e implícito

Ordem nova: pedido S4 → contexto SHARE → cartões ordenados → originais ordenados
→ linhas de classificação pertinentes ordenadas → espaço S4 → controles S4
→ inserções/FKs. S4 não chama mutações S1/S2/S3 nem toma conta/categoria SHARE
após original. classify_personal_movement (S1-C, linhas205–250) toma categoria
antes da linha238 e não pede original depois dela; S3 também usa original→linha.
S4 não pede categoria depois da linha. Guardas novas não descobrem/adquirem
locks financeiros tardiamente: comando já fechou o conjunto; falta de manifesto
da transação ou conjunto divergente provoca recusa.

Os locks FK aos fatos/espaço/contas são de referência; pais existentes usados
como identidade têm chaves imutáveis. SHARE no contexto é compatível com KEY
SHARE de FKs, mas bloqueia mudança concorrente de fuso/nome até o fim. O UPDATE
de cabeçalho em S0 ao inserir linhas é sobre fatos novos: S4 não referencia uma
origem ainda não comprometida e não insere linhas em originais. Correção antiga
acrescenta reversão, não muda a chave do pai referenciado por S4.

Não se encontrou, nas operações inspecionadas, caminho que tome cartão/original
e depois exija lock incompatível de contexto; a FK a financial_spaces não o é.
Não há caminho antigo→lock S4. Essas condições justificam compatibilidade
**conceitual**, não ausência de deadlocks comprovada. O DDL futuro deve preservar
imutabilidade das chaves, evitar FK a projeção financeira mutável e inventariar
locks implícitos reais. DDL/admin concorrente não é fluxo de produto suportado.
Fonte: [PostgreSQL17 — locks](https://www.postgresql.org/docs/17/explicit-locking.html).

### 4.3 Por que não há write skew no protocolo proposto

Todos os escritores S4 de titularidade/D/intenção compartilham espaço S4; a origem
também tem chave única. Escritor S1-D/S2 que muda efetividade/refund compartilha
o advisory do original/cartão. C1 é lido depois dos locks, logo o que comitou
durante a espera é considerado; o que tentar mudar o mesmo fato depois aguardará
o COMMIT S4. Se correção vier depois, a leitura atual reavalia, sem alterar recibo.
Não significa que uma ocorrência ficará atendida para sempre. PG01–PG05 precisam
demonstrar as premissas no PostgreSQL real e por HTTP.

## 5. Contratos de dez operações críticas

Todas executam L00–L09, retornam recibo imutável e revisão nova; falha/replay
obedecem seção7. As colunas são especializações, não etapas alternativas sem locks.
Para operações sem fato novo, C0 ainda inclui todas as evidências existentes.

| ID / operação | Entrada revisada e recursos | L06/L07 — pré-condições / efeito apenas em metadados |
| --- | --- | --- |
| OP01 Vincular evidência | K, revisões, origens canônicas/magnitudes e contexto; todas existentes + novas | Mesma direção/espaço/meio; fato efetivo e não futuro; origem livre ou atribuição explicitamente revista na mesma ocorrência; materializar/alocar, nunca criar fato |
| OP02 Acrescentar parcial | K, revisão de ocupações e novo fato ou revisão da magnitude de uma origem | Agregado completo reavaliado; N→1, atribuição<=capacidade, sem somar a atribuição antiga substituída; origem titular de outra ocorrência recusa |
| OP03 Confirmar D | K, D positivo explícito, revisão, contexto financeiro de existentes | Não inferir de V/E; confirmar altera somente devido. Intenção dispensada não é reaberta por esse comando, exige OP09 |
| OP04 Revisar D | K, D positivo, motivo/revisão e evidências atuais | Guardar antes/depois, calcular restante/excesso; nenhuma liberação ou crédito implícitos; não atualizar D para esconder correção |
| OP05 Desassociar | Alocação corrente e revisões, motivo | Pode liberar origem neutralizada, sem exigir que volte a efetiva; liberação única + controle livre, sem DELETE de fato/evento. Outras alocações intactas |
| OP06 Reassociar substituto | Antiga alocação + descendente explicitamente escolhido + cadeia/revisões | Provar cadeia, efetividade, compatibilidade e capacidade do novo; liberar antiga e alocar nova atomicamente. Descendente ocupado por outra ocorrência recusa; não liberá-lo por cascata |
| OP07 Dispensar integral | K, motivo, revisão e concessão de isenção integral | E atual válido zero, não corte passado escolhido; preservar história e estado dispensada. E positivo exige outro fluxo aprovado (abatimento), não D0 |
| OP08 Abater devido | K, novo D positivo, motivo da concessão real e revisão | OP04 com semântica explícita de abatimento: D100/E40→D40; D20/E40 fica excesso/revisão; nunca apagar E ou fingir dispensa integral |
| OP09 Reabrir | K dispensada, revisão, motivo e modo de devido explicitamente desconhecido ou confirmado positivo | LF-01: desconhecido permitido, novo evento atual não restaura D anterior; não reativa alocações liberadas/inválidas nem série cancelada. Reavaliar evidências ainda correntes; sem D novo não integral |
| OP10 Encerrar por estorno integral | K, revisões, compras/refunds explicitamente examinados, motivo e confirmação de aplicabilidade à obrigação | Exigir prova LF-02 da seção6. Gravar decisão/provas/recibo, não alterar bruto, ocupação, D para0 ou fatura. Sem prova suficiente, não confirmar encerramento; revisão permanece |

Protegida cancelada/reagendada ou série cancelada não é modificada incidentalmente
por pagamento/reabertura: revisão da intenção envolvida deve ser explícita e
comparada. Divergência retorna conflito, não retomada/cancelamento em cascata.
Consultas não executam nenhum OP nem gravam manifesto/ocorrência.

## 6. LF-01/LF-02 e adaptador tipado de efetividade

Banco: entrada+partida de ativo de receita/despesa compatível, sinal/magnitude
exatos; consultar correção existente e data financeira. Não aceitar abertura,
transferência, pagamento de fatura ou simples claim como atendimento de consumo.
Cartão: transação de compra S2 selecionada e seu evento; raiz serve para localizar
refunds, não para compartilhar capacidade entre original e substitutos.

Retorno conceitual por origem: chave, espaço, natureza, data, capacidade bruta,
efetividade, correção/reversão identificada, descendentes candidatos autorizados,
devoluções reais selecionadas e contexto de raiz/revisão. Leituras de fatura/crédito
continuam S2; a S4 não implementa outro motor de compensação ou aplicação de crédito.

**LF-01:** reabertura de assinatura80 dispensada sem novo preço produz evento
“reaberta / devido desconhecido”, D atual null com qualificação explícita,
sem sobrescrever o antigo D80. Pagamento40 eventualmente válido continua E40,
não prova D40 nem atendimento integral. Evidência liberada não reaparece;
predecessor neutralizado não segue descendente automaticamente.

### Prova de encerramento LF-02

O pedido é explícito na proposta técnica: revisão do usuário confirma que o
estorno se aplica à obrigação específica e que não resta cobrança exigível,
sem apresentar isso como prova jurídica externa. O servidor comprova os fatos,
mas não pode inferir a intenção do fornecedor apenas dos números.

1. Identificar cada compra atualmente vinculada relevante, alocações e raiz S2.
   Compra precisa ser efetiva; compra compensada por erro não é refund real.
2. Identificar refunds reais válidos da mesma raiz, sem reversões neutralizadas
   ou referências alheias; aplicar datas/correções conforme S2. Somar exato por
   compra/raiz pertinente, nunca saldo líquido global da fatura.
3. Provar cobertura integral da compra efetiva e correspondência segura com a
   ocorrência. Se houver várias origens, não encerrar toda a ocorrência com
   prova de apenas uma, enquanto outras obrigações/destinações não estão resolvidas.
   Uma alocação parcial não autoriza rateio presumido; se a aplicabilidade não
   puder ser concluída com segurança, manter revisão (condição funcional aprovada).
4. Exigir confirmação revisada de ausência de obrigação específica ainda exigível.
   Refund integral com fornecedor voltando a cobrar não satisfaz essa condição.
5. Registrar IDs e conteúdo financeiro relevante da prova, revisão, autor/motivo
   e instante; no COMMIT confrontar com a base sob locks. Guardar compra/refund e
   atendimento bruto, não gerar uma liberação de capacidade ou um novo crédito.

Compra100/refund100 gera bruto100/líquido0 e estado distinto “Encerrada por
estorno integral”. D e V anteriores permanecem rastreáveis; não executar revisão
de D para0 ou declarar quitação a partir do resíduo aritmético. A conclusão do
acompanhamento não transforma o antigo D em nova dívida exigível ou em pagamento.
Se não for possível distinguir o significado da cobrança remanescente, revisão.

Leitura revalida a prova: correção/neutralização do refund ou da compra invalida
a conclusão derivada e mostra revisão; não bloqueia S2 nem segue novo refund
automaticamente. Mudança S2 sem afetar os fatos da prova (ex.: pagamento de outra
fatura) permite reavaliar e conservar conclusão ainda válida; igualdade eterna
da revisão global do cartão não é condição de validade histórica.

Corte anterior ao refund não afirma encerramento financeiro por um fato futuro;
trilha mostra quando a decisão foi registrada. Refund parcial/ambíguo permanece
revisão. Bruto, líquido, prova de encerramento, fatura, crédito e caixa são campos
distintos. Exportar isso para B não aprova fórmulas de projeção nem cria nova fonte.

## 7. Revisão otimista, replay, erros e rollback

Revisão apresenta K, revisão da série/ocorrência/ocupações e uma descrição canônica
das dependências financeiras relevantes. No banco, comparar dados normalizados,
não apenas confiar no hash fornecido pelo browser. Mudanças em D, intenção,
origem/ocupação, cadeia, refund ou contexto que alterem decisão exigem revisão nova.
Classificação não aumenta capacidade. Se integra a revisão, incluir linha/revisão
no fechamento e advisory S1-C em L04; reler depois da espera. Rótulo expressamente
ao vivo não fundamenta decisão financeira. Nunca reclassificar ao vincular.

Mesmo UUID é serializado antes de consultar estado mutável. Payload inclui a
revisão apresentada, espécie, decisões, fatos/magnitudes e confirmações; igualdade
integral recupera mesmos IDs/resultado. Não recalcular o recibo antigo com D/E
de hoje. Estado atual é consulta separada. Hash não substitui autorização nem
comparação de payload. Replay de dispensa não desfaz reabertura posterior.

Erro de forma/autorização/conjunto/revisão/capacidade/estado/COMMIT cancela tudo.
Não capturar erro financeiro para continuar outras origens. Na ausência de
resposta, repetir UUID/payload; com recusa definitiva, revisar antes de pedido
novo. Em deadlock/serialização/cancelamento, rollback integral, sem aumentar
timeout; investigar interleaving e repetir apenas de forma segura, nunca ocultar falha.

### 7.1 Matriz objetiva de recuperação — complemento pontual da base `8e99ea8`

Aplica-se a C01–C14 dos [contratos de operações](S4_A_CONTRATOS_OPERACOES_PROPOSTOS.md).
UUID identifica um payload canônico imutável, incluindo revisão; não mudar
payload sob o mesmo UUID nem gerar UUID novo para contornar resultado desconhecido.
“Repetir igual” significa replay integral autorizado sob L02, não só lookup Q06.
Q06 sem recibo não prova que o primeiro pedido não está em curso. Replay aguarda
o lock de pedido e compara recibo; se o primeiro abortou, pode executar uma única
vez a intenção original ainda válida. Se comitou, só recupera seu resultado.

Erro transacional recebido de forma confiável informa rollback da TENTATIVA
que o produziu. Não prova que outra tentativa anterior do mesmo UUID jamais
comitou. Havendo incerteza anterior, resolvê-la pelo pedido integral igual antes
de trocar UUID ou intenção. Erros de rede, HTTP genérico, autenticação ou forma
antes do replay não são prova de ausência do recibo original. Nenhuma política
de retry automático oculta40P01/40001/57014 ou falha de integridade.

| Caso | Resultado do primeiro pedido conhecido? | UUID original / nova prévia | Novo UUID | Frontend proposto | Prova futura, não executada |
| --- | --- | --- | --- | --- | --- |
| RE01 Perda de resposta depois do COMMIT | Banco comitou no cenário; cliente ainda não sabe | Reutilizar OBRIGATORIAMENTE UUID/payload exatos para recuperar; prévia nova não é pré-condição do replay | Nunca como recuperação. Só para outra intenção após resolver pedido anterior e revisar estado atual | Mostrar “resultado ainda não confirmado”; impedir segunda submissão da mesma intenção com UUID novo; após replay mostrar recibo original e consultar estado atual separadamente | PG12/A19/A63/A70: cortar resposta após COMMIT, reenviar e conferir mesmos IDs/uma operação |
| RE02 Deadlock40P01 | Tentativa que devolveu erro abortou; incerteza anterior continua possível | Sem incerteza anterior, tentativa manual IGUAL pode usar mesmo UUID/payload; prévia não obrigatória se nada mudar, servidor revalida. Se revisão conflitar ou intenção mudar, nova prévia obrigatória | Só após ausência de resultado incerto e revisão explícita; não trocar nonce para “destravar” | Mostrar falha e opção explícita de repetir igual/revisar; registrar ocorrência, sem loop ou afirmar sucesso | PG01/PG12/A18/A30: interleaving com erro real/injetado controladamente, rollback/IDs e retry integral |
| RE03 Serialization failure40001 | Mesma regra de rollback da tentativa e possível incerteza anterior | Mesmo UUID/payload para repetição integral manual; nunca continuar a transação abortada. Novo contexto/payload exige prévia | Somente após resolução anterior e revisão; isolamento não suportado recusa, não mudar isolamento automaticamente | Exibir conflito transacional; não repetir só a última alocação nem reaproveitar decisão parcial | PG12/A19/A30:40001 e isolamento não suportado, nenhuma escrita parcial e recuperação igual |
| RE04 Timeout/cancelamento |57014 confiável aborta tentativa; timeout HTTP/desconexão deixa resultado desconhecido | Se desconhecido, recuperar com UUID/payload originais. Mesmo com57014, resolver eventual tentativa anterior incerta; sem mudança, repetição manual igual é permitida. Após conflito/mudança, prévia obrigatória | Não enquanto houver resultado desconhecido; depois apenas com revisão explícita | Distinguir “não foi possível conhecer o resultado” de falha confirmada; não aumentar timeout nem mascarar falha com retries | PG12/PG16/A19/A30/A32: cancelamento antes do COMMIT e perda de transporte após COMMIT, consultar estado e conferir atomicidade |
| RE05 Conflito de revisão | S4_REVIEW_CONFLICT ocorre APÓS L02 sem recibo; pedido novo não comitou | Não insistir em snapshot obsoleto; nova prévia obrigatória. Não alterar Review mantendo UUID antigo | Sim, somente após nova revisão/confirmação; o payload revisto é outro pedido | Invalidar confirmação preparada, preservar escolhas ainda aplicáveis e explicar necessidade de revisão; não mostrar sucesso | PG01/PG09/PG14/A30/A32/A64: contexto alterado durante espera e nenhuma mutação parcial |
| RE06 Evidência financeira alterada | Recusa EVIDENCE_INVALID/REVIEW_CONFLICT após replay sem recibo confirma ausência de novo COMMIT | Nova prévia obrigatória; não reassociar/substituir automaticamente nem repetir decisão antiga como válida | Só após revisão e escolha explícita atual, por exemplo C12; nunca para contornar identidade/capacidade | Mostrar evidência corrigida/neutralizada e opções contratadas, preservar histórico; nenhuma quitação baseada no fato antigo | PG01/PG03–PG05/A16/A17/A65/A76: duas ordens, saldo/fatos preservados e vínculo atual explícito |
| RE07 Falha de integridade diferida23514 | COMMIT da tentativa foi recusado, mesmo que a função tenha produzido um resultado antes; incerteza anterior ainda deve ser resolvida | Não repetir automaticamente. Se houve tentativa anterior incerta, recuperar UUID original; no caso confirmado, investigar causa e exigir revisão antes de novo pedido | Só após causa tratada e revisão explícita; não gerar UUID novo para ocultar a guarda | Mostrar falha de confirmação, sem recibo de sucesso; descartar resultado provisório e manter ledger intacto. Não reduzir asserções ou suprimir exceção | PG12/PG13/A30: forçar falha final, conferir ausência de cabeças/eventos/alocações/recibo parciais |
| RE08 Payload divergente em replay | S4_IDEMPOTENCY_CONFLICT significa que há recibo com outro payload; tentativa divergente não executa | Recuperar apenas com payload ORIGINAL, se disponível; não modificar o pedido para fazê-lo passar. Lookup autorizado não substitui comparação integral | Só para intenção realmente nova, depois de identificar resultado anterior e obter nova prévia/confirmação; nunca como bypass da colisão | Informar UUID já utilizado com conteúdo diferente; não sobrescrever recibo nem afirmar sucesso para payload divergente | PG12/A19/A63/A70: mesmoUUID/mesmopayload versus divergente, sem segunda operação |

Prévia é leitura, não prova de rollback nem reserva; abrir outra prévia sozinho
não resolve pedido anterior desconhecido. Toda recuperação deve preservar a
autorização atual antes do replay, mesmo se o fato foi corrigido ou a ocorrência
mudou depois. Resultado original recuperado não reaplica sua transição antiga.
Os testes acima são refinamentos de PG existentes, não testes executados ou
novos critérios funcionais. Não persistir payload financeiro em browser storage
para implementar recuperação: continuam válidas as restrições de privacidade.

## 8. AT-06 — ameaça, RLS, privilégios e guardas

### 8.1 Papéis e fronteiras

Modelo cobre JWT legítimo/malicioso, IDs arbitrários, tentativa A/B/anônimo,
RPC adulterada, DML direto com privilégio indevidamente amplo, alteração de
referências, replay divergente e troca de JWT/role antes do COMMIT. Não promete
resistir a DBA que desabilite triggers/RLS ou reescreva funções: isso supera os
controles da aplicação e também o modelo de S0–S3.

| Conjunto | Política/privilegio proposto |
| --- | --- |
| Séries, versões, segmentos, ocorrências, eventos D/dispensa/reabertura/encerramento, alocações/liberações, recibos e projeções | RLS de owner do espaço; cliente com leitura estritamente necessária, sem INSERT/UPDATE/DELETE/TRUNCATE; nenhuma política colaborativa nova |
| Manifestos internos e helpers | Schema privado sem API; RLS também no manifesto como defesa; sem SELECT/DML/EXECUTE para PUBLIC/anon/authenticated; não autorizar por nome de conta, GUC ou UUID |
| Comandos públicos | Só EXECUTE nas assinaturas aprovadas futuramente a authenticated; definer estreito com autorização atual/space em todo caminho; nenhum EXECUTE PUBLIC por herança |
| Guardas | Funções privadas definer, sem parâmetros de consulta pública, search_path fixo/vazio e referências qualificadas; EXECUTE revogado dos clientes |
| Leituras | Invoker quando possível; eventual definer justificado, verifica owner antes de resolver IDs e restringe conjuntos; nenhuma sessão administrativa no frontend |

Proposta recomendada para o papel da guarda: proprietário técnico das novas
funções com acesso completo necessário, no mesmo padrão das guardas S0/S2, sem
grant ao cliente e sem mudar ACL de helpers antigos. O titular real/ACL deve ser
verificado na instalação futura, não presumido do arquivo SQL. Alternativa é
papel NOLOGIN de integridade com privilégios seletivos e leitura que atravesse
RLS; exige revisão de grants/execuções específicas. Não recomendar simplesmente
desligar RLS nem conceder privilégio genérico de consulta a usuário autenticado.
Fonte: [PostgreSQL17 — funções definer](https://www.postgresql.org/docs/17/sql-createfunction.html)
e [RLS](https://www.postgresql.org/docs/17/ddl-rowsecurity.html).

### 8.2 Conjuntos completos no COMMIT e manifesto

Guardas tomam a operação nova como raiz e leem, por espaço/IDs persistidos:
manifesto, recibo, todas as linhas esperadas/criadas, cabeças antes/depois,
condições protegidas, alocações/liberações e controles das origens afetadas,
fatos/provas S1/S2 referenciados. Exigem igualdade de conjuntos e valores,
não somente soma zero/contagem positiva nem ausência de erro por RLS.

Autor do comando é capturado do JWT autenticado e confrontado com owner; guarda
confronta autoria persistida de manifesto/eventos/recibo e propriedade, não o
JWT que eventualmente mudou depois. Não concede acesso ao conjunto ao chamador.
Marcador de transação gerado pelo banco pode impedir reutilização de manifesto
antigo, mas não é autorização sozinho: ACL privada e plano exato são indispensáveis.

DML direto em tabela de negócio, mesmo se um grant indevido o permitir, não pode
inserir manifesto privado. Referenciar recibo antigo não autoriza linhas extras:
IDs/conjunto/revisão/transação divergem ou unicidade/imutabilidade recusam.
Modificar projeção sem evento/recibo correspondente falha; apagar/editar trilha
é recusado antes. Falha privilegiada acidental com manifesto incompleto também
é recusada no COMMIT. Administrador com poder de forjar todo o mecanismo ou
desligá-lo não é um cliente autorizado desse protocolo.

Guardas não repetem busca global por espaço inteiro a cada linha. Verificam
somente operações/IDs afetados e podem compartilhar uma prova privada estritamente
válida para o conjunto integral/versão de escrita da transação; qualquer nova
linha invalida a prova. Recomendação inicial sem cache manipulável por sessão;
otimização só após medir. Não transplantar caches/fingerprints S3 sem demonstração.

### 8.3 Matriz de proteção de invariantes

| Invariante | Mecanismo proposto | Possível bypass | Conferência no COMMIT | Teste futuro |
| --- | --- | --- | --- | --- |
| Mesmo espaço | FK composta em toda referência + owner no comando/RLS | ID de B em payload/DML | Manifesto/evento/fato/recibo no mesmo espaço e owner | PG06 |
| K única | Unicidade composta, segmento/ordinal verificáveis e materialização sob espaço S4 | Dois UUIDs para mesmo slot | Conjunto materializado corresponde a K e segmento | PG07 |
| Protegidas/versionamento | version_id/condições fixadas, revisões/eventos | Última versão sobrepõe slot pago/dispensado | Protegida só muda por evento explícito do slot; corte não a atravessa | PG07 |
| Capacidade | Controle único por origem e atribuição corrente <= magnitude elegível | Alias, duas linhas ou soma40+80 contra100 | Canonização e valor/pointer confrontados com fatos e manifesto | PG02/PG08 |
| N→1 | Uma origem titular de uma ocorrência corrente | Outra ocorrência usa restante | Unicidade de controle, pointer/alocação/titular coerentes | PG02/PG08 |
| Efetividade | Locks antigos e releitura L06; validação de novos vínculos | Corrigir durante espera ou confiar em claim | Nova evidência elegível no conjunto protegido; antiga inválida pode ser liberada | PG01/PG03/PG04 |
| D/dispensa/reabertura | Estado tipado, Dpositivo/null qualificado, CAS | D0, E positivo dispensado, restaurar D antigo | Transição por espécie exata e evidências atuais; LF-01 não afirma integral sem D | PG09/PG10 |
| Encerramento LF-02 | Prova de compras/refunds + revisão de aplicabilidade | Fatura zero, correção ou refund de outra compra | Identidades, efetividade, integralidade e confirmação completas | PG05/PG11 |
| Histórico | Trilhas imutáveis, liberação explícita, heads reconstruíveis | UPDATE/DELETE de evento, restauração de pointer antigo | Cabeça/ocupação correspondem aos eventos da operação, sem reescrever anteriores | PG08/PG12 |
| Recibo/replay | UUID único, manifesto privado, payload integral | Recibo antigo para autorizar linha nova | IDs/revisões/autor/resultados e conjunto exatos, sem manifesto órfão | PG06/PG12 |
| Correção/undo posterior | Validade atual derivada, FKs não exigem efetividade eterna | Guarda revalida todo passado e bloqueia S1/S2/S3 | Estrutura histórica permanece; só nova operação deve satisfazer elegibilidade atual pertinente | PG03/PG04/PG11 |
| Visibilidade completa | Guarda privada definer e erros sem detalhes bancários | Invoker vê conjunto vazio após JWTB | Valida owner persistido e conjunto completo, mesmo após troca de role/JWT | PG06/PG13 |

As guardas novas só disparam sobre entidades S4. Uma correção posterior antiga
não precisa atualizar/validar tabelas S4. FK ao original imutável não implica
FK à condição “efetivo para sempre”. Nenhuma alteração em guardas/RPCs S0–S3 foi
identificada como necessária para a solução recomendada.

## 9. Matriz de interleavings a provar em PostgreSQL

Cada linha exige duas ordens, conexões reais e COMMIT, não só função dentro de
transação descartada. L=L00–L09, F=lock financeiro compartilhado, S=espaço S4.
Novo statement após a espera é parte obrigatória de todos os resultados.

| Corrida / estado | Interleaving e locks | Permitido / proibido / conflito | Prova futura |
| --- | --- | --- | --- |
| Vínculo×S1-D correção de X40 | B segura original X; A completa L03 e espera F; B compensa e comita; A relê | A recusa revisão/fato antigo; inversa permite vínculo e depois invalidação derivada, sem bloquear B | PG01 |
| Vínculo×S2 estorno | B segura cartão e insere refund; A espera mesmo cartão | A inclui refund e exige revisão; não confirma contexto anterior; se A primeiro, leitura depois de B mostra devolução | PG03 |
| Vínculo×S2 correção | Compra X corrigida enquanto A aguarda cartão | A não associa original, não segue substituto; opção explícita nova deve passar por nova revisão | PG03 |
| Vínculo×S3 undo | B segura espaço S3/contas/original e desfaz criação; A aguarda original, sem pedir S3 | A recusa X neutralizado; undo de mera observação mantém manual elegível, snapshot revalida sem transformar claim em dinheiro | PG04 |
| Revisar D×S4 vínculo | A bloqueia existentes, B novas; quem obtém S primeiro altera revisão | Segundo revalida C1/revisão e recusa se obsoleto; nenhum D/E de estados diferentes | PG02/PG09 |
| Dispensa×S4 vínculo | E0 na prévia, B associa X; A espera S ou F | Se vínculo venceu, A não dispensa Epositivo; se dispensa venceu, B não reabre silenciosamente | PG09 |
| Reabertura×cancelamento | Slot dispensado protegido, livres futuros na série | Cancelamento não apaga protegida; CAS série/slot determina conflito/revisão, não retomada de toda série | PG10 |
| Encerramento×correção de refund | B segura cartão e troca refund100 por80 enquanto A espera | A recusa prova antiga; inversa admite encerramento válido e depois estado revisão, sem apagar decisão | PG05 |
| Descoberta×nova origem | A descobre X, B adiciona Y e comita antes de A obter S | C1 contém Y não protegido; A rollback, nunca adquire F(Y) após S | PG01/PG02 |
| Contexto/arquivamento×revisão | Mudança de fuso espera SHARE do contexto; arquivo de conta não invalida histórico; cartão usa F | Contexto do comando coerente; configuração futura pendente; nenhum recurso substituído automaticamente | PG14 |

Condição de sucesso é igualdade de estado/recibo e invariantes, não só ausência
de deadlock. Registrar esperas e confirmar saldo/contagens após qualquer erro.
PG não executado significa compatibilidade ainda não comprovada empiricamente.

## 10. AT-02/03/04/07 — calendário, paginação e custo delimitado

### 10.1 Slots e consultas sem mutação

Relação precisa entre âncora/início e ordinal: [modelo físico F04.1](S4_A_MODELO_FISICO_PROPOSTO.md).
Grade preserva a âncora; ordinal0 é o primeiro nominal elegível a partir do início
original, e não necessariamente a própria data da âncora. Pausas/exceções/versões
não recalculam essa origem. Não há nova restrição anchor_on=starts_on.

Versão/preço não integra K. Ao materializar por D/dispensa/vínculo/exceção, fixar
condições/version_id antes da mudança global subsequente. Novas versões afetam
livres futuros; corte de segmento recusa protegidas atravessadas. Pausa/cancelamento
mantêm ordinal nominal. Reagendamento une posição ajustada à mesma K e remove a
representação nominal, antes de ordenar/paginar. Duas K legítimas na mesma data
continuam duas ocorrências. Nenhuma leitura cria ocorrência/manifesto/fatura.

### 10.2 Protocolo concreto de cursor

Escolha recomendada: revalidação completa de dependências do **conjunto delimitado**
por consulta, sem snapshot persistido ou mudança em S1/S2/S3. Alternativas de
cache invalidado por triggers antigos e lista filtrada ao vivo sem garantia
de continuidade foram rejeitadas por ampliar integração ou violar A41.

- Intervalo operacional padrão90dias, máximo12meses; início inclusivo/fim
  exclusivo propostos. Ordenar data ajustada, série, segmento, ordinal (K total).
- Primeira página calcula universo U: slots da janela + exceções ajustadas para
  dentro − representação nominal substituída, sob uma única consulta/snapshot.
  Filtrar financeiro somente depois de obter a dependência dos candidatos U.
- Contexto do cursor: versão, espaço, intervalo, filtros, corte/dia/fuso,
  revisão S4 e último K/posição; fingerprint do conjunto de dependências U.
  Dependências incluem dados relevantes de origens/correções, compras/refunds,
  provas LF-02 e revisões aplicáveis, ordenados de modo determinístico.
- Nova página recalcula contexto/U/dependências no mesmo snapshot daquela chamada;
  compara com cursor ANTES de cortar pela última chave. Mudança causa conflito
  explícito/reinício. Uma correção que faz item entrar antes do cursor é detectada.
- Não limitar fingerprint à página anterior nem usar só revisão S4. Recalcular
  pode custar O(páginas×dependências de U): custo assumido e medido, não escondido.
  Conjuntos não relacionados fora de U não exigem scan global do ledger.
- Cursor é dado não confiável: validar estrutura, espaço autorizado, filtros,
  posição e pertença ao universo; não autoriza leitura/escrita ou confirma fatos.
  Nenhum total completo é soma de páginas; agregação usa U completo validado.
- Sem filtro financeiro, calendário pode exibir E ao vivo com contexto explícito,
  mas não afirmar congelamento financeiro entre chamadas. Alteração S4 que muda
  conjunto/data ajustada invalida cursor em qualquer modo.

Consultas acima do horizonte ou que não consigam completar U/prova no orçamento
retornam erro explícito, não primeira página com falsa completude. Não persistir
cursor/rascunho em browser storage ou salvar snapshot em consulta.

**Cobertura não é entrega de todas as páginas:** contratos Q03/CalendarView
substituem o antigo complete_for_range por interval_evaluation e page.complete/
has_more/next_cursor. Avaliar U inteiro pode produzir uma página com has_more=true.
Somente o cliente que percorreu toda cadeia coerente, desde o início até último
cursor, pode afirmar recepção integral. Indicador externo usa contexto próprio;
fingerprint financeiro de U não congela pendências fora do intervalo. Falha de
prova não pode virar página parcial de sucesso ou indicador falso.

### 10.3 Vencidos externos sem enumerar décadas

Separar slots livres calculados e materializados. Para cada segmento, obter
faixa aritmética de ordinais nominais vencidos; subtrair intervalos de pausa/
cancelamento e as chaves materializadas. Uma faixa livre restante demonstra
pendência sem expandir cada dia desde1900 (livre não tem evidência/D/dispensa).
Materializados, inclusive reagendados, são buscados por espaço/data ajustada e
intenção na projeção corrente; avaliar E/prova somente para esses IDs relevantes.

Preservar intervalos de suspensão normalizados em projeção de comandos e cabeças
de versão, evitando reler toda trilha por slot. Se não houver faixa livre, o
indicador falso exige terminar a avaliação dos materializados pertinentes;
nenhum LIMIT que trunque pode provar ausência de pendência. Se custo exceder8s,
falhar explicitamente a consulta, sem omitir o indicador ou afirmar que não há
atrasados. O acesso detalhado usa janelas explícitas de até12meses, com mesma K.

Índices propostos: cabeças por espaço/data ajustada/K, ocupações por chave canônica,
eventos por espaço/ocorrência/revisão, segmentos/intervalos por espaço/série/faixa,
manifestos/recibos por espaço/UUID. Ler estado corrente por cabeça, trilha apenas
para histórico/reconstrução ou conjunto afetado pela guarda, nunca por cada slot.

## 11. Plano de provas futuras e desempenho

| ID | Cenário obrigatório / resultado a verificar | Aceite relacionado |
| --- | --- | --- |
| PG01 | Espera real em original/cartão, releitura fresca e mudança C0/C1 sem lock tardio; confirmar D sem fato novo também exercitado | A16/A18/A65 |
| PG02 | Duas sessões na mesma origem/ocorrência e origens diferentes; N→1 e CAS, ambas as ordens | A10/A18/A25/A43 |
| PG03 | Compra/refund/correção e pagamento de fatura concorrentes; sem seguir substituto ou ratear | A14/A15/A29/A76 |
| PG04 | Undo de criação versus observação, reimportação, replay e histórico de claims, sem novo bloqueio S3 | A13/A17/A24 |
| PG05 | Encerramento LF-02 versus correção/neutralização de refund; saldo e provas após erro/COMMIT | A72–A79 |
| PG06 | A/B/anônimo, RPC/IDs adulterados, DML direto com grant experimental, helper e manifesto inacessíveis | A20/A24 |
| PG07 | Protegidas/version_id, segmentos, corte, dispensa/reabertura e exceção entre meses, COMMIT real | A04–A08/A21/A31/A35/A67/A78 |
| PG08 | Capacidade no limite/excedida, aliases, substituição de atribuição, liberação dupla e origem inválida | A23/A25/A27/A30/A43 |
| PG09 | D/abatimento/dispensa versus parcial, evidências existentes incluídas; nenhum D0 ou parcial dispensado | A59–A65 |
| PG10 | Reabertura desconhecida, nova confirmação posterior e cancelamento concorrente; zero mutação financeira | A68–A71 |
| PG11 | Compra/refund por raiz, crédito/fatura/cortes; parcial/ambíguo não concluem; prova atual não congela | A29/A38/A72–A79 |
| PG12 | Última escrita/guarda falha: sem materialização, liberação, controle, manifesto ou recibo parcial; replay perdido/divergente; recusar segundo comando distinto na mesma transação e modo de isolamento não suportado antes de novos locks | A19/A30/A63/A70 |
| PG13 | Trocar JWT/role antes do COMMIT; referências, manifesto/recibo e projeções incompletos em fixture privilegiada; integridade vê conjunto completo | A20/A30 |
| PG14 | Fuso/dia/arquivamento entre prévia e locks, recurso histórico e futuro pendente, sem postagem S4 | A32/A44–A49 |
| PG15 | Paginação após correção fora da página, nominal externo reagendado, mesma data e vencidos remotos; nenhum falso completo | A35/A40–A42/A77/A78 |
| PG16 | Carga HTTP/provas diferidas e regressão S0–S3 (inclui500, undo, histórico e Panorama), sem elevar timeout | A24/A32/A79 |

Metas novas são **propostas**, não limites funcionais aprovados: 1/100/500 séries
e controle1000; horizonte90dias/12meses; 1/10/100 versões; 100/1000/10000 eventos e
origens; inícios1900 e passado recente, mesmo e outros espaços; páginas50/100;
1/10/100 origens por comando; cinco repetições controladas, todas registradas.
Medir tempo, espera/CPU/I/O, loops/buffers, cardinalidade e expansões por fase,
primeira execução e repetidas, API e conexão direta sob mesma autorização.

Critério futuro recomendado: nenhuma execução suportada cancela no SQL8s vigente;
resultado igual a oráculo independente e nenhuma mutação parcial; contexto/cobertura
honestos. Refutar plano com trabalho proporcional a todo ledger global por slot,
guardas por linha varrendo toda história ou aumento quadrático evitável. Não
declarar ganho/performance antes de benchmark, nem aceitar mediana boa ocultando falhas.

## 12. Resultado documental e gate proposto

AT-01 e AT-06 passam de lacuna genérica a **protocolo proposto, aguardando
validação**: dados, etapas, papéis, conjuntos e testes estão especificados.
AT-02/04/05 têm resolução conceitual; AT-03/07/08 têm protocolos/algoritmos concretos
para revisão e futura prova. Severidades originais permanecem rastreáveis.

Nenhuma extensão em RPC/guarda/ACL S0–S3 foi identificada como necessária para
esta alternativa. O futuro DDL deve confirmar as premissas sobre pais imutáveis,
papéis e locks implícitos; se falharem, suspender a parte e propor extensão aditiva
antes de executá-la. Não acrescentar bloqueio de correção/undo para simplificar S4.

**GATE A — apto para submeter o desenho técnico à aprovação**, no nível de
protocolo documental. Não é aprovação técnica do proprietário, implementação,
validação de PostgreSQL, benchmark ou autorização de execução. Próximo checkpoint:
revisar este protocolo e sua tradução física/schemas/ACLs e autorizar expressamente
a implementação e seus testes, em etapa separada. Nenhum teste futuro foi executado.
