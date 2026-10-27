# S3 — Contratos implementados das RPCs locais

Versão 1, contrato financeiro D1–D7 aprovado. Migrations
`20261024061811_s3_imports.sql`, `20261024062126_s3_rules.sql` e
`20261026010000_s3_date_validation_cache.sql`, sem editar arquivos de
migrations S0–S2. Todas as RPCs abaixo autenticam o proprietário pelo contexto
pessoal pronto no servidor; nenhuma aceita `space_id` autorizador do navegador.

A terceira migration otimiza o helper privado S1 de data em runtime, após
verificar seu contrato original por metadados e fingerprint LF/CRLF. Uma prova
privada por transação/espaço/nome de fuso evita repetir a consulta ao catálogo
de fusos nos lotes de até 500 linhas. Dono, fuso vigente e dia financeiro do
servidor continuam verificados a cada chamada; não há cache de autorização ou
de data atual. A tabela tem RLS, política restritiva de negação aos clientes e
todos os privilégios API revogados. Prévia não grava prova e nenhum timeout é
ampliado. Reset local protegido é necessário para bancos com a S3 antiga.

A prova é preparada também no desfazer financeiro de lotes, depois dos locks e
da validação integral de dependências. Cada inversão continua passando pela S1
e validando dono/dia atuais. Prévia de desfazer e lote só de vínculos não gravam
prova. Helper e migration de cache de datas não foram alterados nesta rodada.

## Importação

| Assinatura | Comportamento |
| --- | --- |
| `preview_personal_import(p_data jsonb)` | Somente leitura: valida conta ativa, dados/datas e devolve candidatos, identidades relevantes e lotes do mesmo arquivo |
| `confirm_personal_import(p_request_id uuid,p_data jsonb)` | Confirmação integral atômica, recibo e replay por comparação completa do payload canônico |
| `get_personal_import(p_batch_id uuid default null,p_before uuid default null)` | Detalhe ou página de 20 lotes, cursor UUID decrescente e mesmo espaço |
| `undo_personal_import(p_request_id uuid,p_batch_id uuid,p_reason text,p_preview boolean default false)` | Prévia de dependências/efeitos ou desfazer integral auditável e idempotente |

`p_data`: objeto fechado com `version:1`, `account_id`, `file_digest` SHA-256
hexadecimal, `source_digest` opcional, `parser`, `mapping`, `rows`, `snapshot` e
`reimport_of` opcional. Nada contém arquivo, número completo de conta ou nome de
arquivo. `source_digest` é calculado no worker com namespace da conta de destino;
não é prova de autenticidade bancária nem anonimização. CSV sem origem confiável
mantém identidade fraca mesmo quando uma coluna de ID está mapeada.

Cada linha: `ordinal`, `decision`, `date`, `amount_minor` **textual e assinado**,
`description`, `external_id` opcional, `entry_id`/`category_id` opcionais,
`reason`, `distinct` e `rule_id`/`rule_revision` opcionais ao aceitar sugestão.
Referenciam versão imutável da regra no mesmo espaço; edição concorrente exige
nova revisão, e o recibo conserva a condição histórica. Decisões:
`income`, `expense`, `link`, `duplicate`, `ignore`,
`exclude`; `review` só pode existir durante preparação e bloqueia confirmação.
`exclude` persiste somente ordinal, decisão e motivo; campos brutos inválidos
não integram o payload canônico armazenado. Não há DML direto financeiro.
Motivo é exclusivo de `ignore`/`exclude`; as demais decisões exigem `reason:null`.
O motivo deve ser uma string JSON com 1–300 caracteres após `btrim`, sem coerção
de números, booleanos, objetos ou arrays. Identificador externo presente deve ser
string de 1–300 caracteres PostgreSQL; descrições aceitam 0–300. Parsers contam
pontos de código Unicode para o mesmo limite. A interface serializa `exclude`
somente com ordinal, decisão e motivo, antes do transporte JSON; o servidor
também mantém essa canonicalização e não flexibiliza IDs inválidos nas outras decisões.
Fora de `exclude` (que descarta os campos brutos), vínculo só é aceito em
`link`/`duplicate`, categoria em `income`/`expense`/`review`, e `distinct:true`
somente em criação. Prévia e confirmação recusam campos incompatíveis.

Datas futuras continuam recusadas com SQLSTATE 22023 / `INVALID_INPUT`. O HINT
opcional `IMPORT_FUTURE_ROWS` é um objeto fechado com `version:1`, `space_id`,
`account_id`, `timezone`, `as_of` e `ordinals`, sem linhas brutas/IDs bancários.
É calculado no servidor com o fuso autorizado atual; a UI o valida para oferecer
somente revisão/exclusão com motivo. `snapshot.as_of` não autoriza data futura.
Nova consulta revalida linhas devolvidas a review; erro temporal na confirmação
invalida a revisão. Falha de leitura/rede não descarta o pedido incerto de replay.
Não foi criada outra RPC, nem alterada a assinatura ou o sucesso da prévia.

Mapping continua opcional/null. Se fornecido, enums exigem strings dos valores
suportados; índices CSV de coluna são 0–63 e header é 0–9999. A UI mostra esses
índices como 1–64 e 1–10000. Mapping não atesta autenticidade do arquivo ou banco.

Uma `duplicate` com fonte/FITID confiáveis ainda não observados registra o claim
na própria linha, após validar a partida existente. Observações seguintes da
mesma identidade reutilizam esse claim, sem nova postagem nem novo claim único.
Outra identidade na mesma partida/fonte e conteúdo divergente são conflitos.
Sem identidade forte, duplicata explícita continua sendo apenas uma observação;
movimentações fracas distintas continuam possíveis mediante revisão consciente.

`opening` efetiva pode ser reconciliada somente pela partida da conta de ativo
selecionada, com espaço, data civil, valor e sinal exatos. O vínculo não cria
receita nem altera a abertura; originais corrigidos e compensações não são
efetivos. Desfazer o lote apenas desativa esse vínculo, sem compensar a abertura.
O histórico de identidade continua protegendo a abertura efetiva após desfazer.

Candidatos de uma linha usam a mesma conta, valor assinado e janela inclusiva
de ±3 dias civis. Qualquer candidato relevante exige `distinct:true` para criar
receita/despesa, mesmo com data diferente. A confirmação filtra individualmente
o snapshot revalidado sob os locks existentes; candidatos de outra linha não
impõem decisões indevidas. `link`/`duplicate` continuam exigindo data exata, e
`distinct` nunca contorna identidade forte. A UI aplica essa mesma janela ao
filtro, às opções e à revisão, explicando datas divergentes e o fluxo de correção.

`snapshot` é o objeto integral da prévia. A confirmação consulta novamente sob
locks os candidatos, identidades e estados relevantes e exige igualdade; não
troca candidato ou categoria silenciosamente. No replay do mesmo UUID, compara
payload integral antes de consultar arquivamento/estado atual. Autorização continua
obrigatória. Pedido diferente para arquivo ativo já confirmado falha.
Identidades são agregadas em ordem explícita por identificador e linha do claim,
para que planos SQL diferentes não produzam falso conflito sem mudança de dados.

O recibo contém versão, espaço, conta, pedido/lote, parser, instante, estado atual
`undone`, replay e todas as decisões por ordinal, com IDs de evento/partida
quando aplicável. A UI compara as linhas completas com o pedido, além do UUID.
Lookup sem payload não transforma uma resposta perdida em confirmação: repetir
o mesmo pedido integral é o caminho de recuperação. O histórico identifica cada
destino, sem apresentar ignorados/excluídos como registros criados.
O parser do recibo e o motivo canônico de cada linha também devem corresponder
ao pedido; decisões financeiras exigem motivo null. Divergência não é sucesso.

Reconciliação de claim cujo original foi corrigido: cada identidade ativa da
prévia acrescenta `corrected` e `effective_entry_ids` (descendentes do mesmo
espaço). Candidatos continuam limitados à conta/valor/janela; a UI cruza os dois
conjuntos e exige escolha explícita com data exata. Sem compatível, orienta
revisar a cadeia no fluxo financeiro aprovado. Nenhum alvo é seguido ou escolhido
automaticamente; mudança da cadeia altera o snapshot e exige nova revisão.

O recibo/histórico acrescenta `reconciled_from_entry_id` nullable por linha.
Somente `link` a um descendente distinto recebe essa referência imutável ao
evento observado anteriormente. A UI valida o UUID e a origem contra a identidade
revisada quando disponível. Esse campo é resposta, nunca autorização enviada
pelo cliente; assinaturas e payloads financeiros permanecem iguais.

Desfazer exige motivo 1–300 caracteres, compensa somente criações S1 e desativa
claims do lote. Recibo específico com IDs das compensações; prévia retorna efeitos
de caixa e datas originais. Vínculos a manuais não apagam nem compensam os manuais.
Correção, reclassificação ou outro lote dependente bloqueia toda a operação.
Reimportar após desfazer exige `reimport_of`, UUID novo e ausência de geração ativa.
Replay antigo continua retornando o recibo antigo com estado atual do lote.
O lote que introduziu um claim forte, inclusive uma `duplicate` sem efeito
financeiro, não pode ser desfeito enquanto outro lote ativo observar essa
identidade. Desfazer primeiro as observações dependentes mantém o claim ativo;
desfazer depois seu lote de origem o desativa sem apagar histórico. Uma nova
geração exige a reimportação explícita já contratada.
Na confirmação, um claim desativado ainda protege seu fato financeiro enquanto
esse fato continuar efetivo: admite novo vínculo compatível, mas recusa criação
ou conteúdo divergente. A prévia continua distinguindo apenas claims ativos;
desativar metadados não autoriza repostar um lançamento ainda efetivo.
Essa proteção inclui descendentes efetivos de substituições S1-D/S2, mesmo em
cadeia. Vínculo ao descendente exige escolha explícita e compatibilidade exata;
o helper privado não escolhe nem troca o alvo enviado. Para claim ativo ou inativo,
um descendente distinto exige `link`, nunca `duplicate`. A transição imutável em
`import_claim_reconciliations` referencia a linha anterior e a nova, com espaço,
autor e instante. Quando o predecessor está ativo, apenas seu campo de projeção
`active` é desativado sob essa evidência; todos os demais campos ficam imutáveis.
A linha nova possui seu próprio claim ativo. Os índices únicos originais por
identidade e por partida/fonte não são relaxados. Observações repetidas do alvo
efetivo usam `duplicate` e reutilizam o claim, sem nova transição ou postagem.

Desfazer a reconciliação desativa somente seu claim, sem reativar o antigo nem
alterar dinheiro. O histórico continua protegendo descendentes efetivos contra
criação; não haver claim ativo não autoriza duplicação. Transições posteriores e
observações ativas bloqueiam desfazer o predecessor: remover dependências em ordem
inversa. Claims já desativados não recebem UPDATE redundante. Depois de toda a
cadeia neutralizada e observações desativadas, mantém-se a reimportação D5.
Uma observação anterior à correção continua dependente do predecessor mesmo
quando seu claim está inativo por reconciliação; a flag não apaga essa relação.

## Regras pessoais

`personal_import_rules(p_request_id uuid default null,p_rule_id uuid default null,
p_data jsonb default null) returns jsonb`.

Sem dados, lista a versão atual das regras não removidas. Categoria arquivada
desabilita sua sugestão. Com dados, cria nova versão com revisão esperada, recibo
idempotente, UUID estável e campos fechados: `revision` textual, `direction`
income/expense, `operator` contains/equals, `pattern` literal 1–100 caracteres,
`category_id`, `priority` inteira 0–10000, `active` e `removed` booleanos.
Remoção lógica preserva versões e não pode ressuscitar o mesmo ID.

Motor TypeScript puro normaliza descrição por NFC, espaços e caixa pt-BR.
Prioridade crescente e UUID crescente desempata. Toda sugestão precisa de
aceitação e confirmação explícitas; não reclassifica eventos manuais vinculados.

## Integridade, limites e segurança

- Tabelas: `import_batches`, `import_rows`, `import_undos`, `import_claims`,
  `import_claim_reconciliations` e
  `classification_rule_versions`. Todas com RLS de proprietário, FKs por espaço
  e grants SELECT mínimos. Claims ativos são projeção de vínculos auditáveis,
  nunca saldos. Desativação exige registro imutável de desfazer ou reconciliação
  explícita a descendente. Transições têm FKs de mesmo espaço, autoria conferida,
  RLS de proprietário, SELECT mínimo e proibição de DML da API.
- Índices cobrem busca por conta/data/lote/ordinal, exclusividade ativa por
  fonte/ID e por partida/fonte, replay e FKs. Advisor confirmou nenhuma FK nova
  sem índice. Índices não são removidos por aparecerem sem uso no banco descartável.
- Guardas diferidas conferem lote completo e vínculo exato a evento, partida,
  conta, data, sinal, descrição/natureza e recibo S1 quando criado.
  `claim_integrity` e `reconciliation_integrity` conferem também origem da
  transição, conteúdo bancário preservado, cadeia comprovada e projeção completa
  no COMMIT. Transição sem claim novo ou com fonte divergente reverte tudo.
- Locks: pedido S3 → espaço S3 → cartões relacionados ordenados → categorias
  ordenadas → regras versionadas ordenadas → contas ordenadas → originais S1-D
  ordenados → classificações.
  Escrita chama RPC S1 existente; pagamento S2 é apenas vinculado, nunca repostado.
- Funções privadas sem EXECUTE da API. As cinco RPCs definer estreitas têm
  `search_path=''`, grants exclusivamente autenticados e autorização explícita.
  Advisor aceita somente essas assinaturas exatas após prova SQL/HTTP A/B/anon.
- 2 MiB de arquivo/payload, 500 linhas financeiras por lote; parser limita ainda
  10000 registros estruturais, 64 colunas, campo 4096 e profundidade OFX 32.
  Prévia acima de 1000 candidatos falha explicitamente; nunca trunca o conjunto
  e apresenta o restante como reconciliação completa. Use período menor.
- Datas 1900–9999 e não futuras; centavos por operação limitados a
  900000000000000, agregados exatos acima do inteiro seguro do JavaScript.
- `INVALID_INPUT`, `RESOURCE_NOT_AVAILABLE`, `IDEMPOTENCY_CONFLICT`,
  `IMPORT_REVIEW_CONFLICT`, `IMPORT_FILE_EXISTS`, `IMPORT_IDENTITY_CONFLICT`,
  `IMPORT_DEPENDENCY_CONFLICT`, `IMPORT_CANDIDATE_LIMIT` e
  `IMPORT_INTEGRITY_ERROR` diferenciam falhas. Mensagens da UI não ecoam payloads.

Sem identidade externa confiável, semelhança continua apenas sugestão: duas linhas
com a mesma data/valor/descrição podem ser legítimas. Nenhuma promessa de deduplicação
infalível entre arquivos diferentes ou diante de postagem manual indistinguível.

## Interpretação OFX e identidade textual — revisão de 26/10/2026

Os perfis continuam sendo SGML 102/160 e XML 203/230, somente conta de ativo
CHECKING/SAVINGS/MONEYMRKT em BRL. Não se trata de um leitor XML genérico nem de
homologação de bancos reais. Encoding UTF-8 ou Windows-1252 é escolhido explicitamente.

- Entidades `amp`, `lt`, `gt`, `quot`, `apos` e referências numéricas decimais/hexadecimais
  são substituídas **uma única vez no texto original**. `&#49;` representa `1`, mas
  `&amp;#49;` representa o identificador literal `&#49;`. Nenhuma segunda interpretação
  ocorre em `field`, worker, UI ou RPC. FITID não recebe NFC, conversão numérica ou
  alteração de caixa/zeros.
- A remoção periférica de espaços já existente é aplicada ao texto interpretado,
  igualmente para espaços literais ou codificados; espaços internos continuam
  significativos. Assim, ` 001 ` e `&#32;001&#32;` produzem `001`; a sequência literal
  `&amp;#32;001&amp;#32;` permanece `&#32;001&#32;`. Não se adicionou outra normalização
  semântica de FITID. A mesma regra vale para os componentes da fonte bancária.
- XML normaliza CRLF/CR literais para LF **antes** de interpretar referências,
  conforme [XML 1.0, §2.11](https://www.w3.org/TR/xml/#sec-line-ends).
  `&#13;` interno continua CR. SGML conserva seu tratamento anterior de fins de linha,
  ampersand literal e fechamento omitido de escalares; não herda todas as regras XML.
- Referências numéricas malformadas, NUL, surrogates isolados e pontos fora de Unicode
  são recusados. XML também recusa caracteres fora de seu intervalo permitido,
  entidades desconhecidas/incompletas e tags dentro de campos textuais consumidos.
  DTD, entidades externas, CDATA, atributos de tags e XInclude continuam fora do subset.
  A recusa estrutural não revela o valor bancário nem permite confirmar parte de um
  arquivo que não pode ser interpretado com segurança.
- `TRNAMT` no subset homologado usa sinal opcional, dígitos e ponto decimal opcional
  com uma ou duas casas; sem símbolo de moeda ou agrupamento de milhares. Sintaxe
  ambígua como `-1,234` vira problema da linha, nunca `-123400` centavos. Não se passa
  a importar outro formato decimal OFX automaticamente. CSV mantém o mapping decimal
  aprovado. Centavos, sinais e limites dos valores válidos não mudaram.
- O limite estrutural de campo escalar continua 4096 unidades UTF-16 **antes** da substituição,
  sem expansão por entidades externas. Identificadores/descrições são limitados a 300
  pontos de código **depois** dela, em acordo com `char_length` do PostgreSQL.
  NAME e MEMO compõem uma única descrição, incluindo o separador. Comprimento excessivo
  ou valor/data inválidos preservam a linha revisável para exclusão explícita com motivo.
  A UI envia somente ordinal/decisão/motivo das excluídas; o servidor continua validando
  todas as demais linhas. Fonte bruta nunca sai do worker; somente seu digest chega à RPC.

Não há mudança de schema, assinaturas RPC ou D1–D7; o identificador de versão
do parser permanece `s3:1`. A correção não reescreve
claims já produzidos por versões defeituosas: para reproduzir a instalação limpa,
foi resetada exclusivamente a stack descartável. Um banco local anterior com esses
casos sintéticos requer revisão explícita; não se deve fabricar equivalências ou
remapear automaticamente identidades históricas.

## Whitespace estrutural OFX — revisão de 26/10/2026

Agregadores homologados e ROOT aceitam entre filhos somente espaço, tab, CR e LF
literais. Esse texto estrutural não é acumulado como campo; texto inesperado ou
referência codificada nesse lugar recusa o arquivo, sem descarte silencioso.
Escalares XML, inclusive desconhecidos, não podem conter filhos.

No SGML com fechamento escalar omitido, somente o sufixo literal que começa em
CR/LF e contém depois apenas whitespace estrutural é separado do valor quando
a próxima tag o fecha implicitamente. Se esse texto se tornar interno ou houver
fechamento escalar explícito, ele conta integralmente no limite 4096. Espaços
sem newline e referências como `&#10;` não obtêm essa exceção. O valor final
mantém o trim periférico já existente; FITID, NAME, MEMO, valores e sinais não
recebem nova normalização. Agregadores nunca são reparados por omissão.

O prefixo antes de OFX é validado: apenas chaves de cabeçalho SGML conhecidas ou
PIs XML já suportadas, além de whitespace apropriado. Não se homologam outros
message sets. Mantidos 2 MiB, 500 linhas, 200000 tokens e profundidade 32; o limite
de campo não é um limite sobre toda a indentação de um agregado.

O fluxo de 500 linhas também verifica o Panorama depois do desfazer. A migration
aditiva `20261026224642_s3_period_summary_correction_lookup.sql` correlaciona a
consulta do original à partida de estorno para evitar um plano de joins custoso.
Não muda contrato de resposta, cálculos, autorização, `SECURITY INVOKER`, ACL ou
assinatura da RPC S1; `OFFSET 0` é uma barreira de planejamento, sem limite de
resultados. As migrations anteriores permanecem intactas.
