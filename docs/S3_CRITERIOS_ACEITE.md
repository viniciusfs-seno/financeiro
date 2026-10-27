# S3 — Matriz de critérios de aceite

**Encerramento em 27/10/2026:** PR #13 incorporado à `main` pelo merge
`5631ee30479f39ba15363b5a22b1998b75082126`, head final `d12b30b`.
Implementação e validação automatizada concluídas; CI remoto #102 aprovado e
revisão final sem novos achados relevantes. Domínio 106/106, componentes 61/61,
SQL/API 167/167, Auth 120/120 são resultados finais já registrados, não
execuções desta tarefa documental. Evidências e cinco migrations no
[encerramento do relatório](RELATORIO_S3.md#encerramento-pos-merge-s3).
Homologação humana permanece **não executada**, conforme
[checklist](CHECKLIST_VALIDACAO_MANUAL.md). Os complementos abaixo preservam a
cronologia de validação e seus riscos; aprovações automatizadas não preenchem NE.

24/10/2026. **Contrato D1–D7 aprovado; implementação validada localmente.**
Resultados por camada e limites de cobertura em [RELATORIO_S3.md](RELATORIO_S3.md).
O [contrato D1–D7](S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md) rege esta matriz.
O [plano](S3_PLANO_IMPLEMENTACAO.md) descreve a implementação proposta.
Nenhum resultado histórico S0–S2 aprova um critério novo.

| ID | Cenário a executar | Resultado obrigatório | Camada |
| --- | --- | --- | --- |
| P01 | OFX SGML 102/160 e XML 203/230 bancários | Perfis explicitamente homologados, campos e totais exatos | Domínio/worker |
| P02 | FITID ausente, repetido e divergente | Sem ID inventado; multiplicidade preservada; colisão forte bloqueia | Domínio/DB |
| P02a | FITID `1`, `&#49;`, `&amp;#49;`, `&amp;#x31;` nos quatro perfis | Referências interpretadas uma única vez; equivalência real compartilha identidade, literais escapados continuam distintos | Domínio/worker/DB/E2E |
| P02b | Espaços codificados, Unicode e CRLF/CR XML | Trim periférico existente após interpretação; sem NFC/caixa/zeros; XML normaliza finais literais antes das referências; SGML mantém seu perfil | Domínio/worker |
| P02c | Moeda/tipo/status duplamente escapados, fonte distinta e tags dentro de escalares | Não aceitar falso BRL/CHECKING/sucesso nem colapsar fonte; estrutura textual inválida recusa o arquivo sem mutação | Domínio/worker/E2E |
| P02d | Referências inválidas, NUL, surrogate, >U+10FFFF e controles XML | Recusa sem expor campo bancário; emoji/escalares permitidos continuam válidos; sem entidades externas | Domínio/worker |
| P02e | ID/descrição após decodificação: 299/300/301 e campo bruto 4095/4096/4097 | PostgreSQL conta pontos de código; manter limite estrutural bruto; linha longa permite só revisão/exclusão motivada, sem conteúdo bruto no banco | Domínio/DB/E2E |
| P02f | TRNAMT com agrupamento/símbolo/vírgula ambígua e valores válidos | Sintaxe não homologada vira problema, sem reinterpretar dinheiro; excluir com motivo e confirmar apenas o restante; CSV permanece configurável | Domínio/worker/E2E |
| P02g | 500 STMTTRN únicos compactos versus 2/4/10/20 espaços, tabs, níveis, LF/CRLF/CR no corpo | Linhas completas, ordinais, fonte, datas, valores, sinais e identidades idênticos; fileDigest pode mudar; sourceDigest permanece | Domínio/worker/HTTP |
| P02h | Agregador/ROOT com mais de 4096 posições de whitespace e com texto inesperado | Whitespace estrutural não é campo escalar; conteúdo não branco/entidades não é ignorado; globais preservados | Domínio/worker |
| P02i | SGML omitido com newline/indentação longa versus espaços reais, campos internos/explicitamente fechados e entidades | Só layout literal no fechamento implícito recebe tratamento estrutural; escalar continua limitado; sem reparo de agregados | Domínio |
| P02j | Escalar XML desconhecido com filhos; prefixo/sufixo não reconhecido | Recusar arquivo antes de RPC financeira; não perder silenciosamente dados | Domínio/worker/E2E |
| P02k | OFX indentado com 500 linhas via worker e HTTP, prévia, confirmação, replay e desfazer | 500 claims, saldo exato, recibo idempotente; desfazer só efeitos próprios, 500 identidades inativas e histórico preservado | E2E/HTTP/DB |
| P02l | Panorama após desfazer 500 lançamentos com COMMIT | Leitura no timeout vigente, receitas/despesas e saldo restaurados; invoker/RLS e filtros contábeis preservados | HTTP/E2E/SQL |
| P02m | Comparação Panorama S1 antigo/consulta correlacionada/oráculo BigInt, de vazio a 500 e 200 neutralizações | Mesmo JSON e mesmas somas/cortes para abertura, renda, despesa, transferência, pagamento S2, correções encadeadas, RLS e leitura concorrente; ACL preservada | SQL diferencial |
| P03 | DTPOSTED com hora/fuso, bissexto, data impossível e futura | Data civil não muda por UTC; inválida/futura não posta | Domínio/DB |
| P04 | CSV `;`, `,`, tab, CRLF/LF, aspas, escapes e multiline | Colunas/ordinais corretos; truncamento e aspas abertas falham | Domínio |
| P05 | UTF-8/BOM, Windows-1252 e bytes inválidos | Encoding explícito; não esconder substituição de caracteres | Domínio/web |
| P06 | Header deslocado/repetido, vazios, saldo e rodapé | Nada vira abertura/receita por ser saldo; exclusões visíveis | Domínio/E2E |
| P07 | Mapping manual, decimal BR/internacional, sinal invertido | Sem float ou adivinhação; configuração no resumo | Domínio/E2E |
| P08 | Crédito/débito separados, ambos preenchidos, zero e precisão >2 | Ambiguidade/precisão indevida bloqueiam; zero não posta | Domínio/DB |
| P09 | Vazio, incompleto, status OFX de erro, entidade/DTD e HTML | Recusa compreensível, sem rede externa ou execução de texto | Domínio/worker/web |
| P10 | Arquivo/linhas/campo/colunas/profundidade no limite e +1 | Limites antes de alocação; sem sucesso parcial | Domínio/DB/web |
| P11 | Pending, CORRECTFITID, moeda/tipo não suportados | Não converter em realizado; resolução/exclusão explícita | Domínio/E2E |
| P12 | Cancelar worker, trocar arquivo/sessão durante parse | Sem resultado tardio em outra revisão; referências liberadas | Web |
| P13 | ACCTTYPE CHECKING/SAVINGS/MONEYMRKT e CREDITLINE/CD/desconhecido/ausente nos quatro perfis; múltiplos extratos | Só os três tipos bancários de ativo homologados; validar origem única do extrato selecionado; recusa no worker sem RPC, lote, diário, recibo ou saldo novo | Domínio/E2E/API |
| F01 | Dois Pix de 5000 no mesmo dia sem ID | Duas ocorrências legítimas, sem deduplicação automática | Domínio/DB/E2E |
| F02 | Mesmo arquivo, ID forte e extratos sobrepostos | Mesmo fato não duplica; casos fracos exigem decisão | DB/API/E2E |
| F03 | Vincular receita/despesa manual com categoria | Mesmo diário/categoria, só vínculo novo | SQL/API/E2E |
| F03-A | Vincular abertura efetiva de R$ 1.000; replay, sobreposição e desfazer | Mesma conta/espaço/data/valor/sinal; nenhuma segunda abertura ou receita; histórico/claims preservados; original corrigido não elegível | SQL/API/E2E |
| F03-B | Candidatos ±0/1/2/3 dias, ±4, sinal/conta distintos e várias linhas | Confirmação distinta obrigatória só na janela da linha; data exata para vínculo; duas ocorrências legítimas aceitas conscientemente; snapshot alterado exige revisão | SQL/API/E2E |
| F04 | Duas contas de transferência própria | Vincular cada partida sem novo patrimônio ou receita | SQL/API/E2E |
| F05 | Pagamento de fatura existente e linha de compra de cartão | Pagamento vincula sem segunda despesa; compra não vira saída bancária | SQL/API/E2E |
| F06 | Manual corrigido, substituto e datas divergentes | Não vincular original neutralizado nem deslocar datas silenciosamente | SQL/API/E2E |
| F07 | Prévia, mapping, revisão e sugestão de categoria | Zero mutações financeiras ou rascunhos persistidos | SQL/API/E2E |
| F08 | Confirmar receitas/despesas novas e ignorados com motivo | Postagem S1 exata; recibo contabiliza todos os destinos | SQL/API/E2E |
| F09 | Falha na última linha e na guarda de COMMIT | Lote, recibo, vínculos e diário inteiramente revertidos | SQL/API |
| F10 | UUID igual/payload igual, resposta perdida após COMMIT | Mesmo recibo/IDs sem segunda postagem, mesmo após arquivar conta | SQL/API/E2E |
| F11 | UUID igual/payload divergente | Conflito sem alteração em qualquer registro | SQL/API |
| F12 | Totais acima de Number.MAX_SAFE_INTEGER | Soma bigint/SQL exata, transporte e render textuais | Domínio/SQL/web |
| U01 | Desfazer lote misto criado/manual/ignorado | Só criados compensados; manual intacto; trilha completa | SQL/API/E2E |
| U02 | Comparar cortes antes, na data original e depois | Inversão na data original com aviso de recálculo histórico | SQL/API/E2E |
| U03 | Dependência/correção/categoria posterior ou outro vínculo | Recusa integral, sem cascata e sem efeito parcial | SQL/API/E2E |
| U04 | Replay e colisão de payload de desfazer | Mesmo resultado ou conflito, nunca segunda inversão | SQL/API |
| U05 | Reimportação explícita após desfazer | Nova geração só com fato anterior neutralizado; replay antigo intacto | SQL/API/E2E |
| U06 | 500 novos em histórico determinístico de 0/100/500/1000 anteriores, observações e reconciliações ativas/inativas | Mesmas recusas de dependência; 500 reversões atômicas e únicas, claims históricos/recibos preservados, manual intacto; não confundir não reprodução com correção | HTTP/COMMIT |
| U07 | Advisory lock deliberadamente bloqueado até o timeout original, retry do mesmo UUID e replay A/B/anon | 57014 com espera demonstrada e rollback integral; liberar lock permite desfazer uma vez; autorização antes do replay; não atribuir esse timeout injetado ao caso histórico | HTTP/concorrência |
| S01 | Owner A, outro espaço B e anônimo | Leitura/escrita/RPC/recibos protegidos, nenhum dado cruzado | SQL/HTTP |
| S02 | IDs forjados, payload extra/inválido e tentativa DML | FKs/RLS/grants/validação recusam sem efeito parcial | SQL/HTTP |
| S03 | Dois pedidos concorrentes iguais e UUIDs diferentes | Identidade forte única, replay correto ou conflito de revisão | DB conexões reais |
| S04 | Lotes sobrepostos/CSV fraco e manual concorrente | Revalidar candidatos; não alegar prova de identidade fraca | DB/API |
| S05 | Arquivar conta/categoria, corrigir manual e desfazer simultaneamente | Recursos revalidados sob locks compatíveis, nenhum vínculo obsoleto | DB conexões reais |
| S06 | Confirmar/desfazer lotes com ordens de linhas opostas | Sem deadlock estrutural; transação e idempotência mantidas | DB conexões reais |
| S07 | Bundle, logs, requests e storage durante fluxo | Sem chave admin, arquivo bruto, conta completa ou rascunho persistido | Build/web/E2E |
| C01 | Regras literal/prioridade/empate/múltiplas sugestões | Resultado determinístico com explicação e versão | Domínio/web |
| C02 | Aceitar/rejeitar, editar/desativar/remover regra | Sem saldo alterado ou retroatividade; trilha preservada | SQL/API/E2E |
| C03 | Arquivar categoria e editar regra durante revisão | Sugestão inválida não é confirmada silenciosamente | SQL/API/E2E |
| W01 | OFX válido e CSV com mapping, resumo/recibo/histórico | Jornada real em `/app/*`, sem fixtures de fallback | E2E |
| W02 | Erro, loading, conexão perdida, conflito e repetição | Mensagens acionáveis e recuperação com payload integral | Web/E2E |
| W03 | Desktop 1440, mobile 390, claro/escuro e discreto | Totais/decisões legíveis, sem dependência exclusiva de cor | Web/E2E/capturas |
| W04 | Teclado, foco, diálogo, zoom 200% e leitor de tela | Sem armadilha, rótulos/status acessíveis; registrar limites humanos | Axe/E2E/humano |
| W05 | Chromium e WebKit com guardas de pageerror | Nenhuma exceção ignorada; capturas fictícias S3 próprias | E2E |
| R01 | Base S0–S2 integral + novas suítes | Sem reduzir testes/asserções, alterar contratos ou reescrever migrations | Todas |

## Auditoria preventiva de 26/10/2026

Revisão do SHA `87b77ad`, com diagnóstico por suspeita e evidências em
[AUDITORIA_PREVENTIVA_S3.md](AUDITORIA_PREVENTIVA_S3.md). Seis defeitos confirmados:
exclusão de futuras, resumo ambíguo, fronteiras de mapping RPC, conferência de
recibo, identidade histórica com substituto efetivo e lote máximo que falhava no
HTTP apesar de passar no SQL direto. Retenção de candidatos após
edit não foi comprovada como bypass: servidor revalida snapshot e UI bloqueia review.

- Datas atuais/futuras: CSV e OFX 102/160/203/230, fuso financeiro distinto do
  computador, contexto atualizado, ignore/review/income/expense/link/duplicate
  recusados quando futuros; exclude exige motivo e só conserva metadados mínimos.
- Vários válidos/um futuro e lote só de excluídas; saldo, receita e diário exatos;
  erro temporal na confirmação não presume sucesso. Pedido incerto permanece
  disponível para replay integral mesmo após falha de consulta.
- Identidade inativa com duas substituições S1-D ou pagamento S2 substituído:
  distinct não autoriza nova postagem; vínculo explícito ao descendente exato é
  aceito. Neutralização completa/reimportação legítima continua aceita.
- Resumos bruto versus novas postagens, recibo com parser/motivo divergente,
  mapping null/índices fora dos limites, JSON desconhecido, 2 MiB e 499/500/501,
  Unicode e centavos nas fronteiras: regressões próprias.
- Correção e categoria concorrentes antes/depois da importação: espera por locks
  reais, conflito/revisão quando pertinente e nenhum deadlock reproduzido. RLS,
  grants, imutabilidade, COMMIT atômico e S0–S2 permanecem na suíte integral.
- Lote HTTP de 500 com os limites vigentes, replay e saldo/diário exatos. Cache
  privado guarda só prova do nome de fuso por transação, nunca dono/dia/dinheiro;
  prévia sem gravação, API sem forja, troca de fuso/dono/dia revalidada e limpeza
  concorrente testada. Contrato S1 inesperado aborta a otimização; LF/CRLF aceitos.

Resultados finais desta rodada no novo complemento do relatório; contagens abaixo
dos registros históricos não aprovam os casos novos automaticamente.

## Validação final sequencial

### Complemento: claim ativo após correção (`4d60211`)

- FITID importado e claim ainda ativo: corrigir com substituto compatível,
  selecionar `link` explicitamente e executar COMMIT; sem dinheiro adicional.
- Novo claim único no substituto, predecessor histórico desativado somente sob
  transição imutável; autoria/IDs/conteúdo original preservados. Índices únicos
  originais intactos; outro FITID na mesma partida/fonte continua recusado.
- Claim ativo/inativo, original efetivo/corrigido/neutralizado, três substituições,
  receita/despesa/abertura/duas partidas de transferência/pagamento S2: positivos
  e negativos no arquivo independente `imports-chain.test.mjs`, com COMMIT real.
- Rejeitar alvo arbitrário, intermediário corrigido, data/conta/valor/sinal
  incompatíveis e conteúdo bancário divergente; permitir nova correção compatível.
- `duplicate` não substitui `link` ao mudar para descendente; repetidas observações
  do alvo atual reutilizam claim e não produzem transições redundantes.
- Desfazer vínculo sem dinheiro, dependentes antes do predecessor, original
  criado/corrigido protegido, replay/recibo antigo e reimportação explícita.
- COMMIT recusado por claim novo ausente ou fonte forjada; rollback integral.
- Dez ordens concorrentes com correção/classificação/undo/arquivo/outro vínculo,
  conexões reais e espera de lock observada; snapshots alterados exigem revisão.
- Observação anterior à correção continua dependente do predecessor mesmo após
  desativar sua projeção e desfazer o vínculo ao substituto. Desfazer em ordem
  inversa não libera a identidade do fato financeiro ainda efetivo.
- Prévia por planos de leitura diferentes precisa produzir o mesmo snapshot de
  identidades; confirmar em outra conexão com COMMIT é aceito sem mudança real.
  Comparação estrita de snapshots continua detectando alterações financeiras.
- UI apresenta original/cadeia e somente descendentes compatíveis, explica falta
  de alvo e conserva origem no recibo/histórico. Chromium/WebKit com despesa,
  transferência e pagamento; resposta perdida após COMMIT recuperada por replay.
- HTTP real: 500 criações, 500 primeiras observações fortes e 500 sobrepostas,
  mantendo deadlines, cache de datas, saldo exato e diário sem duplicação.
  Desfazer as observações e depois as 500 criações deve confirmar integralmente
  no mesmo deadline, com 500 inversões, saldo zero e replays sem novas inversões.
  Prévia de undo não grava prova de fuso; helper de datas permanece intacto.

Este complemento corresponde ao mesmo contrato D1–D7. Comparar todos os arquivos
de migrations anteriores, inclusive cache de datas: somente a primeira S3 foi
ajustada. Catálogo de segurança deve incluir a nova tabela com RLS/grants exatos.
Resultados finais e falhas intermediárias no último complemento do relatório.

Regressão P2 de IDs externos (25/10/2026): CSV mapeado e OFX 102/160/203/230
aceitam 300 e marcam 301 caracteres Unicode como problema por linha, inclusive
ID longo repetido e arquivos mistos. Ausência de ID mantém a semântica fraca.
Exclusão explícita com motivo permite confirmar só as válidas, sem campos brutos
no pedido canônico/recibo e sem fatos financeiros das excluídas. E2E autenticado
CSV/OFX nos dois motores verifica o fluxo e o banco; RPC continua recusando IDs
longos em decisões não excluídas. Fronteiras de descrição/data/valor/ordinal e
tipo textual obrigatório de motivo têm regressões próprias no domínio e SQL/API.

Selecionar Node 24.22.1 e conferir `process.versions.undici` 7.30.1. Preservar
capturas históricas antes de E2E. Na stack `financeiro-s0-test`, conferir config,
container/rótulo e porta 55422 pelos scripts existentes antes de qualquer reset.

1. `npm ci --ignore-scripts`
2. `npm run check`
3. `npm run web:typecheck`
4. `npm run web:test`
5. `npm run web:build`
6. `npm run db:start`
7. `npm run db:reset`
8. `npm run test:sql`
9. `npm run test:db`
10. `npm run db:lint`
11. `npm run db:advisors`
12. `npm run web:e2e`
13. `npm run web:local:build`
14. `npm run web:e2e:auth`
15. `npm run db:stop`

Auditorias npm completa/sem dev e diff de contratos/credenciais complementam o
aceite. Testes que usam banco, porta 4173 ou E2E pesado não rodam em paralelo.
Falha em qualquer etapa requer diagnóstico e resultado individual no relatório;
encerrar stack mesmo após falha. Não aumentar timeouts, ignorar exceções ou reduzir
asserções para aprovar. Advisors novos exigem tratamento/revisão específica.

Baseline histórico anterior: domínio 19, componentes 46, banco 73, demo 17 + 1
captura duplicada ignorada, Auth 60. A S3 adiciona cobertura e conserva os casos.
CI futuro só é aprovado quando realmente executado no SHA publicado com autorização.

## Registro por execução

| Campo | Preencher após executar |
| --- | --- |
| SHA, Node/undici e data | Rodada sobre 4d60211; commits locais específicos; Node 24.22.1 / undici 7.30.1, 26/10/2026 |
| Comando/cenário e contagem efetiva | Domínio 54/54, componentes 61/61, banco 151/151, Auth final 104/104 (52 por engine); demo 17 + uma captura duplicada ignorada; comandos no complemento de claim ativo do relatório |
| Resultado e evidência sintética | Três P2 com reproduções anteriores: claim ativo/corrigido e COMMIT real, undo de 500 e snapshot entre planos; auditorias npm zeradas, bundle sem chave administrativa, stack encerrada e capturas históricas preservadas; resultados anteriores e falha intermediária WebKit continuam no relatório |
| Falha, causa e correção | Histórico de falhas intermediárias preservado no relatório S3 |
| Limitação humana ou não executado e motivo | Leitor de tela humano, aparelhos físicos, avaliação humana de zoom e CI remoto pendentes |

Checklist humano da S3 será preenchido somente após execução humana. Axe e
Playwright não comprovam por si só uso real com leitor de tela ou aparelho físico.

## Registro da revisão de decodificação OFX — 26/10/2026

O registro anterior sobre `4d60211` permanece histórico. Esta execução parte de
`2b53b6a`, na mesma branch, com Node 24.22.1 / undici 7.30.1.

| Campo | Resultado efetivo |
| --- | --- |
| Reprodução anterior | 28 testes novos contra parser do SHA base: 23 falhas/5 aprovações; grupo inicial SQL/API: 2 falhas/1 aprovação |
| Parser/domínio | 28 regressões novas passaram; integral **82/82**, lint e tipagem aprovados |
| Web | Tipagem/builds aprovados; componentes **61/61**; worker real cobre entidades/fontes, recusa e exclusão |
| Banco | S0 SQL original aprovado; integração ampliada **4/4** com COMMIT; integral final **155/155**, incluindo RLS/concorrência/replay/desfazer/S1/S2 |
| Navegadores | Demo **17 + 1 captura duplicada ignorada**; Auth **114/114**, 57 por motor |
| Limite HTTP | 500 criações/observações, replay e desfazer passaram nas duas integrais e em duas verificações isoladas, sem aumentar timeouts; latências reais no relatório |
| Segurança | SQL lint/advisors sem bloqueante novo; auditorias npm completa/produção zeradas; bundle sem chave administrativa |
| Preservação | Migrations S0–S3, D1–D7, lockfile/configuração inalterados; capturas históricas preservadas; stack local encerrada |
| Pendências | CI/revisão remotos após push autorizado, checklist humano; latência variável e causa do timeout WebKit histórico continuam observações, não bugs declarados corrigidos |

Seis defeitos comprovados e corrigidos nesta rodada. Matriz de evidências e
hipóteses descartadas na [auditoria](AUDITORIA_PREVENTIVA_S3.md#complemento-de-decodificação-ofx)
e resultados detalhados no complemento do [relatório](RELATORIO_S3.md).

## Registro da revisão de invariância estrutural OFX — 26/10/2026

Base `6d9a146`; os registros anteriores permanecem históricos. Cinco defeitos do
parser e um de desempenho da leitura após desfazer foram reproduzidos e corrigidos.

| Campo | Resultado efetivo desta rodada |
| --- | --- |
| Antes/depois | 24 grupos estruturais sobre o parser base: 20 falhas/4 aprovações; depois todos aprovados. HTTP 500 com nova asserção de Panorama falha em 57014 na função anterior e passa após a correção |
| Equivalência | Quatro perfis, 500 movimentos, compacto/LF com dez espaços/múltiplos níveis/CRLF/tabs e matriz ampliada: projeção integral e origem iguais |
| Qualidade/web | Instalação reproduzível, lint e tipagens aprovados; domínio **106/106**, componentes **61/61**, builds aprovados |
| Banco | Reset protegido com migration aditiva nova; SQL S0 aprovado; **155/155 SQL/API**, incluindo COMMIT, RLS, concorrência, replay, cadeia auditável e desfazer |
| Navegador | Demo **17 + 1 captura duplicada ignorada**; Auth **120/120**, 60 por motor; novos fluxos worker/HTTP 500 aprovados |
| Segurança | SQL lint/advisors sem novo bloqueante; npm completa/produção zeradas; bundle sem chave administrativa |
| Preservação | Migrations existentes S0–S3 e D1–D7 intactos; única migration nova otimiza a leitura mantendo invoker/RLS e cálculos; 48 capturas históricas restauradas; stack encerrada |
| Ressalvas | Primeira integral 119/120 e falhas diagnósticas registradas, não omitidas. Timeout isolado no undo em banco acumulado ainda exige isolamento de causa/escala; não declarado resolvido pela integral limpa. Timeout WebKit histórico continua inconclusivo; checklist humano/CI/revisão remotos pendentes |

Não encerrar o PR apenas com o resultado verde: o P2 corrigido pode receber nova
revisão técnica, mas a pendência de desempenho do desfazer permanece explícita.
Diagnósticos, falhas intermediárias e limites na
[auditoria](AUDITORIA_PREVENTIVA_S3.md#complemento-de-invariância-estrutural-ofx)
e no [relatório](RELATORIO_S3.md).

## Registro da investigação final SQL — 27/10/2026

Base `62009c9`, quatro commits locais preservados; nenhum resultado anterior foi
reescrito. Não houve correção de produção adotada sem demonstração causal.

| Campo | Resultado efetivo no estado final |
| --- | --- |
| Undo original | Não reproduzido; causa inconclusiva. Seis ciclos HTTP 500 sem reset e três após ANALYZE passaram |
| Histórico progressivo | Passa isolado e em alguns controles, mas falha na integral de 161; final **160/161**, cancelamento durante a confirmação de 500 no estágio de 100 anteriores |
| Recuperação de cancelamento | Novo teste provoca advisory lock até 57014 no timeout original, confere rollback integral e retry/replay com A/B/anônimo; aprovado |
| Panorama | Novo diferencial **4/4**, antigo/atual/oráculo BigInt; sem divergência em S1/S2, cortes, RLS, concorrência e COMMIT; migration inalterada |
| Qualidade e web | Instalação reproduzível, domínio **106/106**, componentes **61/61**, lint/tipagens/builds aprovados |
| Banco | SQL S0 aprovado; lint/advisors sem bloqueante; os 155 casos anteriores passam, novo histórico permanece bloqueante |
| Navegador | Demo **17 + 1 captura histórica duplicada ignorada**; Auth final **120/120**, 60 por motor; primeira execução 119/120 e diagnóstico 3/3 mantidos como evidência, sem declarar resolvida a intermitência WebKit |
| Segurança | npm completa/produção zeradas; bundle sem chave administrativa; permissões e contratos preservados |
| Estado | Nenhum SQL, migration, contrato, timeout, frontend ou lockfile modificado; protótipo descartado; capturas preservadas; stack encerrada |
| Git | HEAD `62009c9`, sem commits artificiais; três testes novos e quatro docs alterados ficam locais para revisão |
| Merge | **Não recomendado**: isolar custo acumulado da prévia/confirmação no histórico e manter visível a intermitência WebKit |

Os números 162/162 pertencem a controles com uma fixture diferencial temporária
e/ou protótipo e **não substituem** o resultado final de 160/161. A mesma sequência
com o protótipo também falhou; por isso a otimização não foi incorporada.
Evidências completas no novo complemento do [relatório](RELATORIO_S3.md) e da
[auditoria](AUDITORIA_PREVENTIVA_S3.md#investigação-final-do-desfazer-e-revisão-sql-do-panorama--27102026).

## Continuação aprovada localmente: SQL 57014 — 27/10/2026

O bloqueio anterior de 160/161 foi investigado com nova reprodução; não foi
encerrado por uma repetição verde. Com estatísticas internas, o prefixo falhou
73/74 e mostrou 787.125 avaliações de efetividade; o primeiro SELECT da
classificação custou 3.112 ms em 501 chamadas. A nova migration aditiva
`20261027130000_s3_import_lookup_bounds.sql` resolve os cabeçalhos por UUID antes
dos filtros financeiros e avalia efetividade somente depois da correspondência.
Nenhum predicado, permissão ou regra financeira foi retirado.

| Critério adicional | Evidência efetiva |
| --- | --- |
| Mesmo cenário HTTP antes/depois | Prefixo original preservado: 73/74 com 57014 → **74/74** |
| Trabalho repetido reduzido | Seis buscas concluídas 8.293 → 272 ms; primeiras 501 classificações 3.112 → 13 ms |
| Integridade da migration | **6/6** novos: ACL/assinatura/proprietário/corpo S1, LF/CRLF, alterações inesperadas recusadas e equivalência de candidatos |
| Correspondências completas | 1.001 continuam recusados conservadoramente; 1.000 passam após neutralização; mesmo sinal/janela/conta, correções, claims e versões preservados |
| Instalação local vazia | 24 migrations na ordem, sem reescrever S0–S3 nem a migration do Panorama |
| Regressão financeira | **167/167 SQL/API**, zero testes ignorados/cancelados; RLS, concorrência, rollback no COMMIT, replay, idempotência e dependências aprovados |
| Histórico progressivo | Principal permanente 0/100/500/1.000 preservado; controle separado até 2.000 aprovado, com HTTP 500/COMMIT/recibos/saldo/undo |
| Panorama | Quatro diferenciais antigo/novo/oráculo BigInt novamente aprovados; implementação anterior intacta |
| Qualidade/web | Domínio **106/106**, componentes **61/61**, lint/tipagens/builds aprovados |
| Navegador | Demo **17 + 1 captura duplicada histórica ignorada**; Auth **120/120**, Chromium e WebKit, sem timeout na rodada |
| Segurança/encerramento | Lint SQL aprovado; advisors sem bloqueante; npm completa/produção zeradas; bundle sem chave administrativa; 48 capturas preservadas; stack encerrada |

**Parecer: pronto para nova revisão remota do PR #13**, sem execução de CI remoto,
push, merge ou deploy. Timeout SQL mantido em 8 s. Não declarar corrigidos o
timeout antigo específico de undo ou a intermitência WebKit histórica: ambos
continuam sem causa própria demonstrada. A suspensão artificial de estatísticas
produziu cancelamento diferente na leitura de saldo, foi revertida e não é
justificativa para alterar S0. Volumes acima da matriz e checklist humano
permanecem pendentes. Evidências e falhas intermediárias no
[relatório](RELATORIO_S3.md) e na [auditoria](AUDITORIA_PREVENTIVA_S3.md).
