# S3 — Contrato aprovado de importação e reconciliação

24/10/2026. **D1–D7 aprovadas explicitamente pelo proprietário.**
Evidência: resposta “Aprovo” ao checkpoint consolidado do commit `e196e03`,
na mesma conversa. As recomendações D1–D7 abaixo são o contrato vigente;
alternativas permanecem registradas como alternativas não adotadas.
A autorização inicial permitiu análise, planejamento e atividades sem efeitos
financeiros; exigiu aprovação específica antes de operações/migrations S3.
A resposta registrada acima aprovou as recomendações D1–D7. Novas divergências
financeiras continuam exigindo decisão explícita, sem inferência deste documento.

Base: S0–S2 e manutenção incorporadas à main em `90af98e`. Contratos
[S1-D](S1_D_CONTRATO_COMPENSACAO.md) e
[S2](S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md) continuam vigentes.
O diário permanece a única autoridade de saldos; metadados de importação não são dinheiro.

## D1 — Conta de destino e operações permitidas

**Recomendação:** extrato de conta de ativo BRL, uma conta por lote. A conta é
escolhida explicitamente; identificação do arquivo somente sugere, nunca autoriza.
Conta arquivada não recebe lote novo. Arquivo com múltiplas contas requer seleção
explícita de um extrato antes de revisar; não misturar suas linhas.

Cada linha contabilizada admite decisão explícita `criar receita`, `criar despesa`,
`vincular existente` ou `ignorar com motivo`. Sem decisão ou com erro, não confirmar.
Sinal indica entrada/saída bancária, **não determina natureza contábil**.
Criação reutiliza `post_personal_movement`, sem RPC genérica para burlar S2.

Transferência própria, abertura, pagamento de fatura, devolução e ajustes não são
convertidos em receita/despesa por palavras da descrição ou TRNTYPE. Nesta proposta,
essas linhas exigem vincular operação existente, ou registrá-la no fluxo S1/S2 e
voltar à revisão. Nunca ignorá-las automaticamente. Nenhuma compra, pagamento ou
estorno de cartão é criado pelo importador. Extrato de cartão/passivo, investimento,
empréstimo e moeda estrangeira são recusados como origem nesta S3.

**Alternativa:** criar transferência/pagamento pelo próprio assistente com conta
contraparte, cartão, fatura e revisão S2. Amplia o contrato e a superfície de
concorrência; exige especificação adicional antes de ser incluída. O recorte
recomendado entrega reconciliação dessas operações, não sua criação no assistente.

## D2 — Correspondência e datas

**Recomendação:** vínculo somente a uma partida de ativo de evento efetivo do
mesmo espaço e conta, com valor e sinal exatos. Data civil da linha e do evento
devem ser iguais para confirmar. Diferença de data pode sugerir candidato, mas
não é resolvida deslocando o diário. A UI explica a divergência; o usuário pode
corrigir o registro pelo fluxo aprovado, depois refazer a revisão.

Receita/despesa manuais, transferência e pagamento S2 válidos podem ser vinculados.
Transferência possui duas partidas; cada conta pode reconciliar seu próprio lado,
sem criar segundo fato. Não vincular compra sem partida bancária, compensação,
evento já neutralizado ou original corrigido. Mostrar a cadeia e oferecer somente
o substituto efetivo compatível; não seguir cadeia silenciosamente na confirmação.
Cancelar um vínculo é novo evento de metadados, nunca exclusão do manual.

Uma partida só pode ter uma identidade bancária ativa por fonte; novas observações
da mesma identidade apontam ao vínculo existente. Sem ID, outra linha só pode
reusar a partida como duplicata explicitamente reconhecida, não como novo vínculo.
Vincular não muda descrição, data, categoria, partidas ou revisão do manual.
Categoria sugerida para linha vinculada não reclassifica automaticamente o evento.

**Alternativa:** aceitar tolerância de dias no vínculo. Facilita conciliar data de
ocorrência versus contabilização, mas representa uma diferença de datas que precisa
ser contratada. Recomendação inicial conservadora: igualdade, com mensagem clara.

## D3 — Identidade, duplicatas e concorrência

**Recomendação:** fonte bancária estável por espaço/conta, com identidade opaca
derivada da instituição e conta de origem, quando fornecidas. Nunca inventar FITID.
Armazenar digest contextualizado da identificação da conta, não seu número completo;
esse digest continua sensível, sem log/telemetria. Sem identidade de conta confiável,
o identificador externo não ganha força de prova só por estar preenchido.

Identidade forte = fonte + identificador bancário exato (preservar caixa e zeros).
Salvar também conteúdo canônico completo aprovado para detectar divergência.
Mesmo ID, mesmo conteúdo financeiro: já observado, sem nova postagem. Mesmo ID
com data/valor/sinal divergentes: colisão bloqueante, inclusive no próprio arquivo.
Mudança apenas de descrição gera conflito de metadados para revisão explícita;
não alterar o fato financeiro. Não oferecer “distinto” para contornar ID forte
ocupado. Correções bancárias referenciadas por CORRECTFITID não são comandos:
apresentar pendência e exigir tratamento explícito, sem editar o lançamento.

Sem ID, hash de data/valor/descrição é **somente pista**, nunca chave única de fato.
Dois Pix legítimos de 5000 centavos no mesmo dia permanecem duas ocorrências.
Mesmo arquivo reimportado é reconhecido por conta + digest dos bytes + versão de
interpretação/mapeamento. Uma assinatura canônica ordenada, incluindo multiplicidade,
ajuda a reconhecer equivalência sem depender só dos bytes; comparar também o conteúdo.
Alterar mapeamento de arquivo já confirmado exige revisão do lote anterior,
nunca abre caminho automático para duplicar suas linhas.

Serializar confirmação S3 por espaço, reconsultar vínculos após obter o lock e
exigir revisão nova se aparecer concorrente relevante. Constraint protege identidade
forte e recibo; casos fracos exigem confirmação consciente de “movimentação distinta”.
**Limite:** sem ID confiável, nenhum algoritmo prova que dois arquivos diferentes
descrevem o mesmo fato. Não prometer deduplicação infalível de sobreposições CSV.
Postagem manual concorrente também pode ser indistinguível; testar e expor candidatos,
sem alegar unicidade global impossível sem uma chave externa compartilhada.

**Alternativa:** deduplicar automaticamente por similaridade. Rejeitada na proposta,
pois perde Pix legítimos. Permitir criação apesar de ID forte colidido também não é recomendado.

## D4 — Unidade transacional, revisão e replay

**Recomendação:** lote inteiro em uma transação, até 500 movimentações revisadas,
sem chunks financeiros na S3. Até 2 MiB de arquivo e 10000 registros estruturais
na leitura; acima de 500 movimentações, recusar confirmação e pedir extrato menor,
sem confirmar apenas as primeiras linhas. São limites propostos, sujeitos à prova
de desempenho antes de homologar. Não aumentar timeout para acomodar falha.

Prévia não grava lote, arquivo, diário ou recibo. Revalidar no servidor todos os
dados normalizados, ownership, conta, categorias, candidatos e dependências.
Snapshot de revisão inclui conjunto completo das decisões, vínculos e revisões
relevantes. Mudança de efeito retorna conflito e exige revisão nova; a RPC nunca
escolhe outro candidato ou outra categoria no lugar da decisão recebida.

UUID estável por pedido/lote; payload canônico versionado e comparado integralmente.
Mesmo UUID e payload devolvem os mesmos IDs/resultado, antes de validar estado
mutável. Divergência falha. Autorização atual é sempre validada antes do replay.
Recibo recuperável após resposta perdida por replay integral; lookup de IDs não
autoriza payload. Toda falha, inclusive constraint diferida no COMMIT, desfaz tudo.

**Alternativa:** chunks idempotentes. Facilita extratos maiores, mas introduz estado
parcial/recuperação e desfazer parcial. Não adotar nesta versão sem novo contrato.

## D5 — Desfazer lote, dependências e reimportação

**Recomendação:** desfazer inteiro, atômico e idempotente, com motivo 1–300 caracteres,
autor do JWT e instante UTC. Prévia mostra o efeito histórico antes de confirmar.
Somente receitas/despesas **criadas pelo lote** recebem compensação S1-D na data
original, sem substituto. Operações manuais apenas vinculadas ficam intactas;
seus vínculos recebem eventos de desativação. Ignorados não produzem compensação.
Nenhuma partida ou decisão anterior é apagada.

Recusar todo o desfazer se qualquer criado já foi corrigido, recebeu vínculo ativo
de outro lote, ou tem dependência incompatível. Mudança posterior de categoria
também exige resolução explícita e bloqueia o desfazer automático; não desfazer
trabalho posterior silenciosamente. Não seguir cadeia de substitutos nem compensar
transferências/pagamentos manuais. Movimento de caixa posterior independente não
é revertido; não existe limite de saldo não negativo inventado para impedir S1-D.
Conta arquivada aceita a inversão original, como S1-D, sem aceitar postagem nova.

Lote mantém estado auditável de desfeito. Identidades bancárias conservam histórico,
com geração ativa controlada. Reimportar exige ação explícita “reimportar após
desfazer”, novo pedido e referência ao lote desfeito; não confundir repetição com
recriação. Novo fato só se o anterior criado está neutralizado e não há outro
vínculo ativo. Linha antes vinculada a manual pode ser vinculada novamente ao
mesmo evento efetivo, sem criação financeira. Replay do pedido antigo continua
devolvendo o recibo antigo, indicando separadamente o estado atual do lote.

**Alternativas:** desfazer apenas linhas sem dependência (resultado parcial), ou
propagar correções em cascata. Ambas ampliam riscos; não recomendadas nesta S3.
Exemplo: despesa criada 5000, depois substituída por 4500 → desfazer lote recusa,
sem compensar original duas vezes nem apagar o substituto.

## D6 — Persistência mínima e privacidade

**Recomendação:** nenhum arquivo original, nome de arquivo, número completo de
conta, saldo do extrato ou rascunho persistido. Confirmar persiste somente linhas
válidas resolvidas, decisão, data/valor/descrição aprovada (máximo 300 caracteres),
digest/ID necessário à deduplicação, versão de parser/mapping e vínculos auditáveis.
Identificadores bancários persistidos só quando necessários ao contrato; sem
metadados arbitrários do arquivo. Cabeçalhos/rodapés/saldos reconhecidos contam
como não movimentações e não viram registros financeiros. Linha desconhecida ou
inválida bloqueia o lote; pode ser excluída explicitamente da seleção com motivo,
ficando somente ordinal/código/motivo e contagem no recibo, sem conteúdo bruto.
O recibo distingue excluídas, ignoradas, criadas, vinculadas e já observadas.

Esses dados ficam no banco local com RLS do proprietário e sem DML direto.
Buffers, revisão e campos brutos só em memória; limpar ao sair/trocar sessão,
cancelar ou terminar. Nenhuma telemetria, logs financeiros, traces Auth ou storage
financeiro no navegador. Digest não equivale a anonimização. Retenção de trilha
segue as garantias atuais; exclusão de conta/dados para beta permanece futura.

**Alternativa:** guardar o extrato completo para auditoria. Não recomendada:
aumenta exposição e não é necessária para provar os registros confirmados.

## D7 — Regras pessoais e alterações posteriores

**Recomendação:** regras explícitas por espaço, condicionadas a entrada/saída e
descrição normalizada (Unicode NFC, espaços colapsados e caixa uniforme), com
operador literal `contém` ou `igual`, sem regex arbitrária. Prioridade inteira
explícita; empate resolvido por UUID estável e mostrado na explicação. Sugestão
inclui regra/versão. Categoria deve estar ativa e ter natureza compatível.
Aceitar/rejeitar é decisão da revisão, nunca classificação financeira oculta.

Criar, editar, desativar e remover logicamente por eventos versionados, revisão
esperada e recibo idempotente. Regra removida não reaparece nas sugestões, mas sua
versão referenciada no histórico permanece. Arquivar categoria suspende novas
sugestões sem apagar histórico. Criar regra a partir de uma classificação requer
consentimento separado. Mudança de regra não altera lote confirmado ou categoria
de um evento vinculado; novas regras só influenciam novas revisões.

**Alternativa:** aprender/aplicar automaticamente ou modificar importações antigas.
Não recomendada; contraria sugestão explicável e preservação do histórico.

## Aprovação registrada

D1–D7 aprovadas em conjunto pela resposta “Aprovo” ao checkpoint `e196e03`. Os limites funcionais
(extrato bancário de ativo, operações especiais vinculadas, igualdade de datas,
lote atômico até 500 e desfazer conservador) fazem parte do aceite.
Implementar o [plano](S3_PLANO_IMPLEMENTACAO.md) sem checkpoints
por subdivisão técnica; divergência financeira nova volta ao proprietário.
