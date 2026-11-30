# M5 — critérios técnicos e homologação pendente

## Leitura pós-merge — 30/11/2026

A main `39af54b` passou nos quatro jobs, com 218/218 Auth, incluindo a regressão
C05 em ambos os navegadores. As evidências e os limites estão no
[estado atual](ESTADO_ATUAL.md). A referência abaixo é histórica.

### Checkpoint pós-PR #24 — 11/11/2026

Fundação incorporada, main72b4f5b,61migrations. [CI pós-merge42989364694](https://github.com/viniciusfs-seno/financeiro/actions/runs/42989364694)
aprovou226domínio,528SQL/API,restore3/3,199componentes,35Demo/PWA+1skip
histórico e214Auth. Contagens não somam cenários de etapas anteriores.
Gate A **APROVADO COM RESSALVAS**; [issue25/C06](https://github.com/viniciusfs-seno/financeiro/issues/25)
aberta e causa histórica inconclusiva. Gates B/C continuam bloqueados.
Plano e condições de aprovação em [OP-01–OP-06](S5_INFRA_PRIVACIDADE_E_DECISOES.md).
Esta atualização não executa homologação física nem aprova uso com dados reais.

## Critérios acrescentados na auditoria

- Exportação v2 de histórico M1 populado preserva JSON numérico sem perda;
  schema completo acompanha cada dataset e credenciais aninhadas são recusadas.
- Snapshot legado tem recusa explícita, protocolo preservado e nova solicitação
  somente por decisão do usuário; falha terminal não bloqueia a interface para sempre.
- Restore compara owner/ACL do banco, memberships, configuração de roles e
  privilégios indiretos; grant adicional deve alterar o fingerprint.
- Restore preserva 18 tabelas Auth persistentes, diário balanceado e referências,
  com zero sessões reativadas e overlay posterior de revogação.
- Concorrência de aceitação com hook real não produz deadlock nem duas vagas.

Resultados finais e limites estão na auditoria independente. Estes critérios
técnicos não aprovam homologação humana, retenção jurídica, implantação,
eliminação real, beta nem os 87 critérios históricos S4-A.

Este documento não autoriza implantação, convites ou dados reais. Base funcional:
[contrato aprovado](S5_CONTRATO_BETA_LOCAL.md). Evidências e SHA ficam no
[relatório](S5_RELATORIO_IMPLEMENTACAO.md). As 87 condições históricas S4-A
não são a matriz de aceites da M5 e continuam sem homologação integral automática.

|ID|Invariante / evidência verificável|Prova local|Limite|
|---|---|---|---|
|M5-01|Um convite por identidade, capacidade de cinco reservas/participantes|beta-admission: sexta vaga recusada; disputa pela última vaga, COMMIT e rollback|Adulto, consentimento e participantes reais dependem de deliberação humana|
|M5-02|A não exporta B; anônimo e membership isolado não autorizam|privacy-package: ownership, outro membro, ACL, sessão e AMR; HTTP e Auth|Compartilhamento futuro exige contrato próprio|
|M5-03|Snapshot único e completo; recusa de schema ou volume não classificado|privacy-package: COMMIT concorrente, alteração de colunas, limite de linhas|10.000 linhas/tabela,30.000 totais e8MiB; nenhuma alegação de escala universal|
|M5-04|JSONL/CSV versionados, centavos textuais e hashes exatos|privacy-export domínio: fórmula, overflow, arquivo adulterado/ausente|Hash não é assinatura; quem edita manifesto e arquivos pode recalculá-los|
|M5-05|Pedido auditável, replay exato, revogação/expiração e download privado|SQL, componente e privacy Auth nos dois browsers; SW real|UUID/payload somente em memória; cópia já baixada não é apagada remotamente|
|M5-06|Exclusão apenas simulada, sem alteração do ledger|SQL conta fatos antes/depois, rollback e simulação Auth|Eliminação real e tratamento de backups após eliminação NÃO habilitados|
|M5-07|Backup íntegro antes de executar restore|backup-codec: corrupção/chave errada/truncamento; restore-live real|Custódia independente de chave, cópia externa e objetos hospedados pendentes|
|M5-08|Restore mantém catálogo, saldos, recibos e isolamento|restore-live final:68 tabelas,61 migrations,ACL/RLS/constraints,mesmo recibo; CI pós-merge3/3|Ensaio sintético; não SLA/RPO/RTO operacional|
|M5-09|Sessões antigas não ressurgem e revogação posterior é reaplicada|restore-live:0 sessões,overlay v2 autenticado/idempotente inclui convites,gate negado; ausência de alvo recusa restore|Registro recuperável separado e procedimento para revogação sem alvo ainda pendentes OP-02; recusa segura não é recuperação concluída; eliminação física não executada|
|M5-10|Token de convite de uso único, identidade exata e prazo|beta-admission: expirado/revogado/divergente/concorrência/replay|SMTP exclusivamente loopback; não prova entrega externa|
|M5-11|JWT antigo não mantém acesso protegido|gate HTTP e SQL; duas ordens reais de espera/COMMIT; Auth revogado|Gate cobre PostgREST. Storage,Realtime e outros serviços exigem revisão antes de exposição|
|M5-12|Revogação não suprime o canal próprio de direitos|Sessão nova e reautenticada só acessa três RPCs de privacidade; finanças403|Não reativa participante; sessão anterior continua negada|
|M5-13|Retenção não apaga incidente formal por janela de logs|beta-operations: hold obrigatório, transições, eventos imutáveis,revisão/replay|Prazos legais e expurgo definitivo exigem revisão jurídica; executor destrutivo ausente|
|M5-14|Sem telemetria livre ou payload sensível|beta-operations domínio: contrato fechado por enums e campos técnicos|Integração externa de monitoramento não implementada|
|M5-15|Nenhuma escrita financeira automática|Regressões S0–M4; export/simulação sem novos fatos; reconexão SW|Não é homologação de uso financeiro real|

## Homologação física — NÃO EXECUTADA

Em cada cenário abaixo registrar versão do SO/browser, pessoa responsável,
data, dados sintéticos, esperado/observado e falhas. Não guardar senha/token,
extrato ou corpo RPC em vídeo, screenshot ou relatório.

Identificar também SHA/build, dispositivo e tecnologia assistiva. Classificar
cada resultado como executado/aprovado nos cenários, falhou, não executado ou
bloqueado por dependência; ausência de evidência não é aprovação. Antes de cada
campanha, confirmar autorização para o dispositivo/ambiente e o uso exclusivamente
sintético. Dispositivo de terceiros e HTTPS externo não estão autorizados agora.

|Ambiente|Jornadas obrigatórias|Estado|
|---|---|---|
|Android/Chrome real|PWA instalada, zoom, teclado, rede instável, exportação privada, arquivo e logout|Pendente de autorização e execução|
|iOS/Safari real|Instalação suportada, download/arquivos, retorno do app, fechamento forçado|Pendente|
|Desktop físico|Teclado, foco, leitores de tela, download e exclusão simulada|Pendente|
|TalkBack/VoiceOver/NVDA reais|Nomes, status, erros, confirmação, recibos, tabelas e foco|Pendente|
|Duas abas/versões|Operação pendente, atualização SW, troca A/B, sessão expirada|Automação M4 preservada; homologação humana pendente|
|Falha após COMMIT|Replay com UUID original; fechamento forçado explica perda de memória|Automação; homologação física pendente|
|Incidente e recuperação|Suspender, revogar, restaurar isolado, reaplicar revogações, verificar antes de abrir|Ensaio sintético local; decisão operacional pendente|

Complementar as jornadas físicas com perda/reconexão durante prévia e confirmação,
COMMIT com resposta perdida, replay explícito com UUID original, fechamento
forçado sem promessa de preservação, A→B/logout, token revogado/sessão nova com
direitos apenas, download privado expirado/revogado e duas abas com versões
diferentes do SW. Não atribuir zero financeiro a uma leitura indisponível.

Sequência de provas: roteiro/dados sintéticos locais → revisão de segurança e
privacidade → aprovação de ambiente e orçamento → homologação técnica/física
no ambiente autorizado → decisão operacional Gate B → autorização de convites
Gate C. Ambiente externo sintético para homologação exige permissão própria;
não é abertura do piloto. Os detalhes e dependências estão na matriz OP-01–06.

## Entrada, suspensão e saída do piloto

Entrada futura exige três aprovações independentes: técnica, infraestrutura e
convites. Também exige revisão jurídica, responsável de suporte, orçamento,
controle de cadastro/abuso do ambiente definitivo, backup externo recuperável,
ensaio de recuperação e homologação física. Modo legado local desabilita o
controle de admissão para fixtures e nunca pode ser tratado como configuração
adequada para terceiros.

Suspender por exposição, integridade, credencial comprometida, backup vencido,
abuso ou gasto sem controle. Preservar pedidos cujo COMMIT seja desconhecido;
suspensão não significa cancelamento financeiro. Saída exige revogação efetiva,
canal de direitos, decisão de retenção e confirmação verificável. Não prometer
eliminação enquanto só existir protocolo/simulação.
