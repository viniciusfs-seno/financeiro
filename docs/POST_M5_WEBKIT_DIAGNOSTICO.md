# Pós-M5 — diagnóstico dirigido do Auth/WebKit

## Procedência e limites

Base: `7fcbeeec019d744cb9042e729a22aebeacaa7188`, merge do PR23.
Branch local: `fix/post-m5-webkit-auth`. Sem autorização de publicação.
Origem: CI42723079385, job first-use129521664214, 210/212 Auth.
Core226, SQL/API528+restore3 e web199+35Demo/PWA/1skip desse CI passaram.
Essas provas remotas não são execuções locais desta correção.

## Fatura ausente: defeito temporal da fixture, reproduzido

A jornada da Central criava uma compra na data financeira corrente usando
fechamento10/vencimento17 e exigia sempre uma fatura visível. O contrato S2
coloca compras na data do fechamento no ciclo seguinte. A consulta padrão
`get_personal_cards` usa horizonte de um mês a partir do corte. `InvoiceLane`
filtra por vencimento dentro desse horizonte, sem antecipar a saída de caixa.

Em 10/11/2026 UTC, o PostgreSQL real retornou:

| Campo | Valor |
|---|---|
| Data financeira/corte | 2026-11-10 |
| Horizonte padrão | 2026-12-10 |
| Fechamento da fatura da compra | 2026-12-10 |
| Vencimento | 2026-12-17 |
| Pertence ao horizonte | Não |

O DOM local mostrou consulta concluída e nenhuma fatura no horizonte, sem
estado de erro. A expectativa de um item estava errada. O caso original falhou
no WebKit e, na comparação instrumentada, em ambos os navegadores. Não houve
erro de parser, de renderização ou de semântica financeira demonstrado.
O teste remoto ocorreu em 10/11 UTC, embora em Fortaleza ainda fosse 09/11.

Correção exclusiva da fixture positiva: antes do dia16 usar fechamento16 e
vencimento23; a partir do dia16 usar fechamento1 e vencimento8. Assim o próximo
vencimento está dentro de um mês, inclusive em meses curtos. A própria RPC
precisa comprovar uma única fatura e seu pertencimento ao horizonte antes da
verificação visual; uma virada de data durante a fixture falha explicitamente.

Nova regressão negativa: fechamento e vencimento no dia corrente levam a
fatura posterior ao horizonte. Exige prova na RPC, consulta concluída no DOM,
zero itens, saldo bancário inalterado e resposta financeira idêntica após a
leitura. Não altera horizonte, faturas, filtro ou dinheiro para obter aprovação.

## C06: causa histórica ainda inconclusiva

O CI aguardou o campo de D após clicar em Confirmar devido. Não capturou estado
do diálogo ou do host. Os coletores existentes não abrangiam esta jornada.
Não há evidência de RPC falha, revisão obsoleta, draft anterior ou erro React.

`OccurrenceForm` renderiza o campo para C06 sem depender das consultas de
opções. `SessionDecisionHost.open` preserva um draft anterior por segurança;
isso não foi demonstrado como causa. `openFirst` faz navegação completa antes
do primeiro C06, portanto não se deve presumir que o draft C01 anterior tenha
sobrevivido a essa navegação. O timeout observado não atravessou meia-noite.

A jornada agora instala o coletor sanitizado existente antes das operações e
separa a etapa C06: ausência de diálogo anterior, diálogo com título correto,
foco no título, campo visível e preenchimento dentro desse diálogo. Nenhuma
espera arbitrária, retry, timeout maior ou mudança de produto foi introduzida.
O coletor captura antes do teardown em falha, sem tokens, valores, IDs de
negócio ou corpos de resposta. Uma navegação completa posterior reinicia a
coleta do documento: snapshots verdes ao final não provam o estado do C06
anterior. Esses resultados não constituem uma correção causal do timeout.

## Validação e escopo

- Original WebKit: 1 aprovado/1 falho, 30,8s; a falha foi a fatura.
- Comparação anterior à correção da fixture: 2 aprovados/2 falhos, 49,0s;
  C06 passou nos dois navegadores; a fatura falhou nos dois com datas acima.
- Após correção: 6/6 dirigidos Chromium/WebKit, 45,5s, incluindo a regressão
  negativa de horizonte. Sem skips novos.
- Host de operações e formulários: 22/22 componentes, 48,21s.
- Arquivo completo de recorrências no WebKit: 17/17, 2,2min, incluindo replay,
  revisão obsoleta, evidências invalidadas, C13/C11, calendário e mobile.
- Tipagem web, lint do arquivo alterado, build local e verificação de bundle
  aprovados. Nenhuma chave administrativa no bundle.

O relatório local `.supabase/POST_M5_DIAGNOSTICO_WEBKIT.md` registra a execução
correlata final, commits, hashes e decisão sobre a integral Auth.

Não foi executada integral Auth: não há mudança de produto e uma integral
verde não demonstraria a causa do timeout ainda inconclusivo. O recorte
financeiro relacionado foi executado uma vez em sequência, sem reruns cegos.

Nenhum arquivo de produto, migration, writer, domínio, configuração de CI,
timeout ou política de artefatos Auth foi modificado. As 61 migrations,
invariantes V/D/E, faturas S2, exclusão simulada, restore que falha fechado,
piloto desligado e SMTP local permanecem preservados.

GateA continua PENDENTE: uma falha possui causa/correção de teste comprovadas;
a outra permanece sob diagnóstico. Não declarar o CI remoto aprovado nem
homologação universal. Publicação do PR corretivo depende de autorização nova.
GatesB operacional e C de convites continuam bloqueados/não autorizados.
