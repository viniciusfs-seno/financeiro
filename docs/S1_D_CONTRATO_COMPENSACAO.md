# S1-D — Contrato de correção aprovado pelo proprietário

15/10/2026. A conclusão contínua da S1 foi autorizada após o merge do PR #8
(`501d229`). Este contrato torna concreta a decisão financeira que continuava
em aberto no plano S1, seção D3. O proprietário aprovou explicitamente esta
proposta na mesma sessão. Aprovação de contrato não é prova de implementação.

## Proposta recomendada

1. Corrigir erro de registro preserva o original integral. Criar um evento
   `reversal`, com todas as linhas originais multiplicadas por -1, vinculado ao
   original. Motivo obrigatório (1–300 caracteres), autor do JWT e instante UTC.
2. A compensação usa **a data civil do original**. Assim corrige também os saldos
   históricos desde aquela data. Isso será explicado antes da confirmação;
   o instante da correção continua visível na auditoria. Não representa reembolso
   ou devolução financeira ocorrida hoje.
3. Oferecer “Cancelar registro incorreto” ou “Compensar e registrar substituto”.
   Substituto tem data explícita até hoje no fuso do espaço, conta(s), valor,
   descrição e categoria opcionais conforme os contratos S1-C. Tudo — inversão,
   eventual substituto, classificação e recibo — ocorre na mesma transação.
4. Abrangência: aberturas, receitas, despesas e transferências próprias postadas
   até hoje. Cartões e eventos de formato não suportado continuam somente leitura.
   Uma abertura corrigida continua patrimônio, nunca receita. Corrigir para zero
   equivale a compensar sem criar linha/evento de valor zero.
5. Só uma compensação por original, inclusive entre abas/pedidos diferentes.
   Compensações não podem ser compensadas. Um substituto pode ser corrigido por
   outra operação, formando uma cadeia auditável sem ciclos.
6. Contas originais arquivadas podem receber a inversão que neutraliza o original;
   um substituto novo exige contas ativas, como na S1-C. Abertura substituta usa
   o mesmo ativo original; não cria outra conta nem muda o vínculo de onboarding.
7. Categorias nunca alteram o diário. A trilha do original permanece acessível.
   Substituto de receita/despesa tem sua própria classificação inicial atômica;
   compensação não ganha categoria independente. Filtros/detalhe identificam
   explicitamente original, compensação e substituto, sem esconder fatos.
8. Panorama soma o diário por corte. Receitas/despesas de período incluem a
   inversão vinculada como redução da natureza original, sem inventar receita
   ao cancelar despesa. Aberturas e transferências ficam fora desses indicadores.

## Estrutura aditiva e contratos

- Adicionar `reversal` ao CHECK de `journal_entries.kind` por migration nova.
  Preservar os seis tipos anteriores e a assinatura/validações de
  `post_financial_event`: ela não passa a aceitar inversões arbitrárias.
- `personal_corrections`: IDs próprios e do espaço; original único por espaço;
  evento de compensação único; substituto nullable/único; motivo/autor/data UTC.
  FKs compostas de mesmo espaço, RLS de proprietário, leitura autenticada e
  proibição de INSERT/UPDATE/DELETE direto. Registros imutáveis.
- Recibo específico imutável com `(space_id,request_id)` único e payload canônico
  completo. Mesmo pedido devolve os mesmos IDs; payload divergente falha.
  Recibo sem comparação autorizada do payload não confirma uma operação na UI.
- RPC proposta `correct_personal_movement(p_request_id uuid,p_entry_id uuid,
  p_reason text,p_replacement jsonb) returns jsonb`: substituto null para cancelar,
  ou objeto versionado com os campos de negócio do lançamento substituto.
  Resposta v1: pedido, espaço, original, compensação e substituto nullable, replay.
  Proprietário/espaço resolvidos no servidor, nunca confiados ao browser.
- Ler vínculos pelo detalhe/histórico; somas monetárias sempre textuais no JSON.
  Leitura não cria eventos ou categorias. Bootstrap continua apontando para o
  fato original, exibido como histórico, e não é refeito após correção.
- Guards diferidas verificam a inversão exata de todas as linhas, datas,
  natureza/contas e vínculos do substituto; não basta conferir soma zero.
  Só RPC estreita definer, search_path fixo, EXECUTE autenticado, helpers privados.

## Atomicidade, concorrência e aceite

Autorizar antes dos locks. Serializar o UUID e o original, ordenar locks de contas
e conciliar com os locks S1-C sem alterar silenciosamente a S0. Replay deve
preceder validações de atividade atual. Sem reaproveitar evento com chave ocupada
por chamada S0 direta. Duplicação, colisão, rollback e deadlock têm testes reais.

Provar: original byte a byte preservado; linhas inversas exatas; segundo pedido
contra o mesmo original recusado; replay correto após arquivamento; conflito de
payload; A/B/anon; nenhum efeito parcial após falha em qualquer estágio; cadeia
sucessiva; categorias não movem dinheiro; corte anterior/original/posterior;
agregados além de MAX_SAFE_INTEGER; compensação e substituição concorrentes.

Exemplo: abertura 1.000; despesa incorreta 35; compensar e substituir por despesa
30 na mesma data → saldo 970 e despesa líquida 30. Cancelar sem substituto →
saldo 1.000 e despesa líquida zero. O histórico conserva todos os fatos e motivos.

## Impacto da decisão

O tipo aditivo e a recomposição histórica receberam aceite explícito do
proprietário. Não alteram partidas, precisão ou imutabilidade já aprovadas, mas
alteram deliberadamente os relatórios históricos após correção. A alternativa
“compensar na data de hoje” conserva o passado e desloca o ajuste para hoje;
não será adotada sem nova decisão. A autorização vigente permite implementar
este contrato, concluir S1-C/D/E e validar a entrega em conjunto.
