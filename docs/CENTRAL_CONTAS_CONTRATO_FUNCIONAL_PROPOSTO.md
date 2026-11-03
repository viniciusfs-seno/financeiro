# Central de Contas — contrato funcional aprovado, proposta original preservada

02/11/2026. **PACOTE FUNCIONAL APROVADO PELO PROPRIETÁRIO. IMPLEMENTADO LOCALMENTE.**

Auditoria e preparação de publicação Draft em03/11/2026 registradas no
[relatório](CENTRAL_CONTAS_RELATORIO.md) e na
[auditoria independente](CENTRAL_CONTAS_AUDITORIA_INDEPENDENTE.md).
Nenhuma regra funcional foi alterada por essa atualização de estado.

Deliberação posterior à preparação: resposta expressa **“Aprovar o pacote
recomendado descrito no contrato”** à pergunta consolidada D17-A/D18-A/D19/D13-A.
Aplicam-se as recomendações A das seções2–4. As alternativas B/C/D não foram
aprovadas. Os usos de “proposta” abaixo preservam a redação submetida; o gate
funcional desse pacote foi satisfeito. D13 foi aprovada apenas para alertas
internos aqui definidos; gamificação e os demais pacotes continuam pendentes.
Base: main pós-PR19 `c8f6b5963740dc03e910ba8ca270da38dd5f4132`.
Branch local única: `feat/s4a-central-contas`. Continuidade da Central M2;
não renomeia S4-A/S4-B nem inicia projeções M3 ou mobile/PWA M4.

Referências: [feedback FB-F06](FEEDBACK_STAKEHOLDER_20261028.md),
[roadmap](PLANO_MACROENTREGAS_POS_M1.md),
[M2 implementada](S4A_M2_RELATORIO_INTERFACE.md),
[contrato S4-A](S4_A_CONTRATO_RECORRENCIAS.md).
O registro original preserva as vinte decisões da descoberta. A deliberação
acima resolve somente D17/D18/D19 e o recorte de alertas internos de D13;
D20/canais externos não integra a entrega. As demais decisões seguem abertas.

## 1. O que já está autorizado e pode avançar

Consolidar o merge M2, preparar a branch, inventariar estruturas e contratos,
identificar lacunas, desenhar fluxos e critérios de teste. Após deliberação do
pacote abaixo: uma entrega integrada de domínio/backend/frontend/testes, com
migrations aditivas e commits por responsabilidade, sem autorização por função.
Sem push, PR, merge, deploy, serviços pagos ou banco hospedado nesta rodada.

## 2. Pacote D17 — obrigação avulsa e atendimento

**Recomendação A:** entidade própria de conta a pagar, direção expense nesta
primeira versão, UUID estável por espaço. Não tem série, segmento, ordinal,
periodicidade nem geração de ocorrências. Autor/espaço derivados da sessão.

Campos: descrição, vencimento civil obrigatório, categoria opcional, meio
esperado banco/cartão com recurso opcional, V fixo/estimado/desconhecido e
D confirmado positivo ou desconhecido, em conceitos separados. Dinheiro exato
em centavos textuais/BigInt; V desconhecido não vira zero. Informar um V fixo
não confirma D silenciosamente: exige intenção e confirmação específicas,
inclusive quando a criação oferece as duas decisões na mesma prévia.

Reutilizar as qualificações de atendimento T1/S4-A, sem copiar o ledger:
E derivado de fatos efetivos, parcial/integral/excesso, revisão quando prova
perde validade, dispensa distinta de pagamento, abatimento por D positivo,
reabertura com D desconhecido ou positivo. V zero é permitido; D zero não
representa dispensa nem confirmação de atendimento.

Proposta de ciclo: criar, revisar metadados/condições, reagendar, confirmar/
revisar D, dispensar, abater, reabrir, cancelar, associar/liberar/reassociar
evidências e encerrar por refund explícito sob LF-02. Cancelamento e dispensa
exigem E efetivo zero e ausência de prova ambígua; com pagamento parcial,
usar revisão explícita de D/abatimento, sem apagar fatos. Cancelamento retira
o acompanhamento futuro, preserva histórico e é distinto de perdão da dívida;
para restabelecê-lo, ação explícita auditada com revisão esperada.

Revisões com evidências preservam as condições que sustentam a associação.
Trocar meio/recurso incompatível exige liberar explicitamente o vínculo,
não migrar pagamentos automaticamente. Arquivamento de recurso mantém a
história e sinaliza configuração pendente. Refund exige compra e prova real,
confirmação do fornecedor e igualdade dos conjuntos completos de alocações,
conforme C13 definitivo; dispensa e fatura zerada não substituem essa prova.

**Exclusividade proposta:** N origens → uma obrigação; uma origem canônica não
pode atender simultaneamente avulsa e ocorrência M1. Não distribuir capacidade
livremente entre destinos. Correção/refund/undo reavaliam E sem mudar recibos
anteriores nem bloquear escritores financeiros para manter uma projeção antiga.
Nenhuma edição/apagamento de fatos ou história; nenhum lançamento automático.

Exemplo: conserto estimado R$120; D permanece desconhecido até confirmação
explícita. Confirmado D100 e associado E40 → parcial/restante confirmado60.
Abatimento explícito para D40 → integral; nenhum crédito ou lançamento adicional.
Depois de corrigir o fato de40, a posição deve ser reavaliada e a trilha mantida.

**Alternativas a decidir:** B incluir também recebíveis income agora (amplia
UX, regras e testes); C limitar a avulsas bancárias (reduz cobertura solicitada).
Série artificial de um slot não é alternativa implementável sem outro contrato.

## 3. Pacote D18 — identidade, deduplicação e cobertura

**Recomendação A:** Central unificada por navegação e filtros, com identidades
tipadas: ocorrência M1=(espaço,K), avulsa=(espaço,UUID), fatura=(espaço,cartão,
UUID da fatura). Assinatura é classificação da ocorrência, não outra cobrança.
Mesmo item entregue por duas consultas aparece uma vez pela identidade canônica;
conflitos de revisão/cursor exigem recarregar, nunca escolher arbitrariamente.

Separar visualmente compromisso/consumo de cartão e desembolso de fatura.
Compra ligada a assinatura/avulsa mantém referência ao consumo, sem acrescentar
o mesmo valor ao restante da fatura. Pagamento S2 reduz o passivo segundo S2,
não vira nova despesa nem prova bancária de cada compra. A Central não associa
pagamentos de fatura por C10 nem inventa rateio entre suas compras.

Não oferecer total monetário geral da lista heterogênea nesta entrega. Exibir
V/D/E e restantes qualificados por item/fonte, cobertura de intervalo e páginas,
desconhecidos e pendências explícitas. Falha de consulta não significa vazio;
paginar preservando completude e identidades, sem presumir que a primeira página
contém todas as obrigações. Sem alterar limites de90dias/12meses da M1.

Não mesclar avulsa e recorrência automaticamente por descrição/data/valor.
Registros manuais distintos continuam obrigações distintas até decisão explícita
do usuário. Para uma duplicata cadastrada por engano sem evidências, cancelar
explicitamente a duplicata com motivo e referência informativa ao item correto;
não criar uma segunda cópia ao navegar entre áreas. Com evidências, liberar e
reassociar de maneira explícita, respeitando ocupação e revisões.
Esse mecanismo não promete descobrir semanticamente toda duplicata possível.

Exemplo: fatura300 contém compra40 vinculada à assinatura. Mostrar fatura300
e acompanhamento de consumo40 com legenda, sem anunciar340 como saída de caixa.
Ao pagar100 pelo fluxo S2, mostrar restante200, sem novo consumo100.

**Alternativa B:** total consolidado com vínculos explícitos de representação,
regras de prioridade, alocação entre faturas/parcelas e prova de cobertura global.
Exige contrato adicional; não será inferido para destravar a implementação.

## 4. Pacote D19/D13 — lembretes internos persistentes

**Recomendação A:** persistir no servidor apenas preferências e decisões do
usuário, com owner/RLS/ACL, revisão, idempotência, recibo e trilha. O lembrete é
reavaliado ao usar a aplicação; não há job externo, entrega em background ou
promessa de notificação com o app fechado. Nenhum dado financeiro no storage web.

Configuração por espaço e tipo de fonte (avulsa, recorrência/assinatura e fatura),
com herança de padrão e alteração explícita. Proposta inicial: alertas internos
ativos, antecedência3 dias civis, alerta de atraso ativo e sem repetição diária
de um aviso já visto para a mesma situação. Usuário pode silenciar cada tipo;
silêncio nunca oculta a obrigação na Central ou muda sua situação financeira.

Marcar visto reconhece apenas a situação/revisão relevante exibida. Adiar informa
uma data civil futura no fuso pessoal; o lembrete volta a ser elegível nessa data,
sem alterar vencimento, valor ou atendimento. Não aceita adiamento anterior/igual
ao dia atual. Preferência/configuração e estado pertencem ao espaço/proprietário,
não a um dispositivo. A/B/anônimo não acessam estados alheios.

Mudança material (vencimento, D, estado de atendimento, configuração pendente,
invalidação de prova) cria uma nova situação a revisar e invalida visto/adiamento
da situação anterior. Alterar apenas descrição não faz o aviso reaparecer.
Silêncio por tipo continua valendo inclusive em situação nova; a Central mantém
o risco visível. Quitada/dispensada/cancelada/encerrada validamente deixa de gerar
alerta de cobrança, mas histórico persiste; invalidação posterior reabre revisão.

Proposta de retenção: sem expurgo automático nesta primeira entrega; guardar
histórico mínimo de decisões, não snapshots permanentes de saldo ou payloads
financeiros integrais. Política geral de exclusão/exportação continua pendente
antes de beta. Visto/adiamento não são provas de pagamento nem atos de dispensa.

Exemplo: conta vence10/11; com antecedência3 é elegível em07/11 no fuso do
espaço. Visto em07/11 não marca pago; adiada para09/11 reaparece nesse dia.
Mudança do vencimento ou invalidação de evidência exige nova revisão, respeitando
silêncio configurado. Nenhuma consulta grava recibo financeiro ou altera saldo.

**Alternativas:** B alertas desativados até opt-in explícito; C repetição diária
mesmo após visto; D retenção/expurgo por prazo. Valores de antecedência, política
de reaparição e retenção precisam de deliberação; não são defaults já aprovados.

## 5. Dependência técnica identificada — não é defeito da T2

F08/F09 atuais são específicas de ocorrências: current_allocation_id referencia
recurrence_allocations, cuja FK exige recurrence_occurrences. Não inserir avulsa
nessas tabelas como se fosse ocorrência. Um registro independente de evidências
sem exclusividade entre os dois motores aceitaria o mesmo fato duas vezes.

Após aprovação funcional, desenhar infraestrutura aditiva de ocupação canônica
compartilhada ou guardas compatíveis entre destinos, com locks únicos e provas
reais nas duas ordens avulsa×M1. Se necessário, estender pontos M1 por nova
migration, com regressão integral; nunca reescrever migrations incorporadas ou
writers S0–S3. A autorização do produto não comprova viabilidade física: qualquer
incompatibilidade estrutural material será relatada antes de substituir o modelo.
DDL, nomes RPC e estratégia final ainda não estão aprovados/implementados.

## 6. Plano de prova da macroentrega — todos os novos cenários NE

| Grupo | Provas mínimas a implementar após deliberação |
|---|---|
| CC01 Avulsa | Criar/revisar/reagendar; V null/zero/estimado; D desconhecido/positivo; datas civis reais e centavos grandes |
| CC02 Atendimento | Parcial/integral/excesso/dispensa/abatimento/reabertura/cancelamento; configuração arquivada |
| CC03 Origens | N→1; disputa avulsa×M1 e avulsa×avulsa; capacidade; correção S1/S2, refund e undo S3; LF-02 conjunto completo |
| CC04 Central | Identidade por fonte; assinatura aparece uma vez; fatura não soma consumo; desconhecido e consulta incompleta explícitos |
| CC05 Lembretes | Antecedência/fuso, visto, adiamento, silêncio, reaparição material, retenção mínima; nenhuma escrita financeira |
| CC06 Segurança | A/B/anônimo, identidade ausente, ACL/RLS, funções privadas, payload fechado e ausência de dados sensíveis em URLs/logs |
| CC07 Transação | Prévia, revisão obsoleta, UUID/payload estável, replay igual/divergente, COMMIT recusado e rollback integral |
| CC08 UX | React/Vite/Router/Radix existentes; teclado/foco/mobile/modo discreto, mensagens neutras e E2E Chromium/WebKit |
| CC09 Regressão | Domínio, SQL/API, concorrência M1, componentes, Auth, build/bundle, lint/advisors; SQL8s preservado |

Essas provas são distintas dos87 critérios integrais S4-A, que continuam NE.
Preparar Draft somente depois de contrato aprovado e validação completa; publicação
exige autorização específica. Sem M3/metas/projeções/eventos/PWA/push externo.

## 7. Deliberação solicitada

Aprovar ou ajustar o pacote **D17-A + D18-A + D19/D13-A**, incluindo as regras
acima de atendimento/exclusividade, ausência de total heterogêneo, defaults,
reaparição e retenção. Não é preciso decidir D01–D16 inteiras nem D20 para
esta macroentrega. Uma aprovação consolidada permite seguir os checkpoints
internos de implementação sem pedir autorização por função ou pequena correção.
