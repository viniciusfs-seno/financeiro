# S4 — Plano preliminar de planejamento financeiro e hábitos

**Data:** 27/10/2026. **Estado: proposta para discussão, sem implementação autorizada.**
Este documento não aprova decisões financeiras, DDL, RPCs, rotas ou componentes.
A autorização atual cobre somente documentação e commits locais. Antes de mudar
qualquer banco ou frontend, registrar as decisões P4-01–P4-12 e obter autorização
explícita para o contrato e a fatia correspondente. Aceitar a direção do plano
não resolve automaticamente suas escolhas em aberto.

## Base e fontes

S0–S3 estão na `main`; base de elaboração
`5631ee30479f39ba15363b5a22b1998b75082126`, merge do PR #13, head final S3
`d12b30bfa599d8bdc229f9591cb60b305cf122f1`. Implementação/CI concluídos não
significam homologação humana: [estado](ESTADO_ATUAL.md),
[relatório S3](RELATORIO_S3.md#encerramento-pos-merge-s3) e
[checklist pendente](CHECKLIST_VALIDACAO_MANUAL.md).

| Fonte canônica preservada | Trechos que orientam esta proposta |
| --- | --- |
| [PRD](specs/01_PRD_v1.0.md) | RF-05 recorrências/assinaturas; RF-06 orçamento/metas/projetos; RF-07 Panorama; RF-09 compromissos e gamificação futura; critérios de beta |
| [Arquitetura e regras](specs/02_ARQUITETURA_E_REGRAS_v1.0.md) | §3 entidades conceituais, §4 invariantes/projeção/datas, §6 compromissos, §7 segurança, §8 T08/T10/T12/T14 |
| [Roadmap](specs/03_ROADMAP_E_CRITERIOS_v1.0.md) | M4, B08/B11/B12/B13, dependências e DoD; B14/gamificação e M5/beta continuam posteriores |

O roadmap define M4 e esses épicos, mas não formaliza S4-A–F. A divisão abaixo
é uma proposta de execução, sem estimativa de prazo. B08 tem uma parte existente
na S2: caixa realizado menos compromissos conhecidos de cartões até o horizonte.
Previsões gerais, receitas esperadas, recorrências, orçamentos, metas/projetos
e hábitos ainda não estão implementados. Não confundir a projeção S2 com B08 completo.

## Fronteiras que a S4 deve preservar

- Diário balanceado e imutável, centavos inteiros e agregados textuais/BigInt;
  abertura/transferência não são renda e pagamento de fatura não repete consumo.
- **Previsto não é realizado.** Criar, adiar, cancelar ou renegociar planejamento
  não muda caixa, dívida ou patrimônio realizado. Confirmação de um fato ocorrido
  usa os contratos financeiros S0–S3, não uma postagem automática por calendário.
- Dinheiro reservado virtualmente para meta não sai da conta e não vira despesa.
  Projeção informa corte, horizonte, contas, fontes, valores estimados e premissas.
- Datas civis no fuso financeiro autorizado, referência temporal do servidor e
  calendário S2 preservados. Não substituir por timezone/relógio do computador.
- Isolamento por espaço/usuário, autorização e RLS, atomicidade, idempotência,
  revisão de conflitos e histórico versionado também para os novos metadados.
- D1–D7 da S3 e contratos S0–S2 não mudam neste plano. S3 reconcilia fatos efetivos;
  o PRD genérico menciona previstos, mas isso não autoriza inserir previsões no
  importador atual. Qualquer extensão desse limite exige proposta/aprovação própria.

## Subdivisões propostas e dependências

| Fatia | Entrega proposta | Dependências mínimas | Referência |
| --- | --- | --- | --- |
| S4-A | Previsões e motor de projeção de caixa | Base S0–S3, aprovação de estados e fórmula | B08 / RF-06–07 |
| S4-B | Recorrências e assinaturas | S4-A e política aprovada de ocorrências | B11 / RF-05 |
| S4-C | Orçamentos por categoria/período | S4-A, categorias S1/S2; S4-B alimenta previstos quando disponível | Parte B12 / RF-06 |
| S4-D | Metas e projetos financeiros | S4-A; compartilhar períodos de S4-C sem exigir orçamento para toda meta | Parte B12 / RF-06 |
| S4-E | Compromissos e hábitos ajustáveis | S4-C/D para compromissos de orçamento/meta; base temporal S4-A | B13 / RF-09 |
| S4-F | Consolidação no Panorama/calendário e homologação técnica | S4-A–E, leituras S1/S2 e vínculos S3 | M4 / RF-07 / DoD |

Cada fatia futura será vertical e terá seus próprios contratos/testes/UI após
aprovação. Integração e acessibilidade devem acompanhar A–E; F não é autorização
para adiar segurança ou montar telas sem fluxo financeiro verificável.

### S4-A — Previsões e projeção de caixa

Propor uma camada própria de ocorrências previstas e cenários, com direção,
valor estimado, conta quando conhecida, datas civis, fonte e estado explícitos.
Esses são conceitos, não nomes de tabelas ou assinaturas RPC definitivas.
Recomenda-se separar o que foi previsto, adiado, cancelado e vinculado a um fato
efetivo, preservando versões em vez de apagar passado. Valores/datas desconhecidos
precisam aparecer como incompletos; não viram zero ou data de hoje por conveniência.

A fórmula canônica usa caixa confirmado na data-base, mais entradas previstas
e menos saídas previstas elegíveis até o horizonte. Propor modo conservador sem
receitas ainda não recebidas e legenda das premissas. A seleção por conta versus
consolidado, atrasados e eventos sem data/valor depende de P4-02/P4-06.

**Riscos:** misturar previsão com saldo disponível; usar base temporal vencida;
contar obrigação conhecida e sua estimativa duas vezes; ampliar silenciosamente
o cálculo S2 de caixa após compromissos.

**Aceite inicial:** previsão não produz partidas; cancelar/adiar preserva histórico
e atualiza só projeção; corte/horizonte/fuso são reproduzíveis; valores exatos e
cenário incompleto explícito; leitura com projeções vazias preserva os números S1/S2;
RLS A/B/anônimo e replay/conflitos dos novos metadados cobertos.

### S4-B — Recorrências e assinaturas

Modelos semanais/mensais/anuais, início/fim, frequência, valor estimado variável
ou fixo e próxima ocorrência. Assinatura acrescenta acompanhamento de cobranças
e reajustes, sem coleta de credenciais ou execução de pagamentos. Recomenda-se
geração determinística limitada ao horizonte, sem cron/serviço externo inicial;
método e limites ainda dependem de P4-03/P4-04.

Alterações têm vigência/versionamento; não reescrevem pagamentos nem fabricam
ocorrências duplicadas ao trocar versão. A identidade lógica da ocorrência deve
ser distinguida da versão que a gerou. Uma assinatura prevista no cartão não
é saída bancária na data da compra: quando houver compra/fatura S2 efetiva,
ela substitui a estimativa correspondente, sem repetir consumo ou caixa.

**Riscos:** deriva de dia 31/fevereiro/ano bissexto, geração infinita, duplicação
em dois acessos simultâneos, projeção que mantém cobrança cancelada ou soma a
assinatura à mesma fatura já existente.

**Aceite inicial:** T08 com adiamento/cancelamento; casos semanais/mensais/anuais
e meses curtos; replay e concorrência não duplicam ocorrência; reajuste preserva
versões antigas; nenhuma postagem só porque chegou o vencimento; alertas internos
claros, sem notificações externas ou serviços pagos implícitos.

### S4-C — Orçamentos por categoria e período

Teto escolhido pelo usuário, período e categorias, distinguindo realizado,
previsto e restante. Recomenda-se usar a visão de consumo coerente com S1/S2,
mas a métrica precisa de aprovação: caixa e consumo não são intercambiáveis.
Os cortes inclusivos das RPCs atuais não serão alterados para acomodar um novo
modelo de períodos. Rollover, sobreposição de orçamentos, arquivamento e
reclassificação/correção de fatos passados exigem P4-07.

**Riscos:** contar compra e pagamento do cartão; somar previsto já realizado;
restante enganoso após estorno; reinterpretar uma classificação antiga sem explicar;
tratar teto como autorização para bloquear um lançamento financeiro legítimo.

**Aceite inicial:** consumo/caixa definidos e rotulados; pagamento não duplica
despesa; realizados/previstos separados; categorias arquivadas preservam histórico;
reclassificação/correção tem efeito explicado segundo política aprovada; exceder
teto informa o usuário, sem adulterar diário ou aplicar punição automática.

### S4-D — Metas e projetos financeiros

Alvo, prazo, evolução e cenários de impacto sobre meses seguintes. Recomenda-se
separar reserva virtual de movimentação bancária e vínculo a aporte efetivo;
um projeto simulado não cria compra, dívida ou pagamento. P4-08 deve escolher
como medir progresso, tratar várias metas sobre o mesmo dinheiro e revisar prazos.

**Riscos:** contabilizar reserva como despesa; contar transferência própria como
nova receita; somar simulação ao mesmo compromisso já previsto; prometer rendimento ou saldo
livre que depende de entradas incertas.

**Aceite inicial:** meta R$ 200/mês não produz despesa fictícia; reserva não reduz
saldo bancário; aportes vinculados não são contados duas vezes; renegociação
preserva histórico; custo de projeto aparece como cenário explícito; nenhuma
execução de investimento ou pagamento, nem pressuposição de rentabilidade.

### S4-E — Compromissos e hábitos

Compromissos de ação, orçamento ou meta com frequência, janela, prioridade,
tolerância, evidência e resultados rastreáveis. P4-09 deve escolher evidência
interna versus autodeclaração e estados de ajuste/pausa. Recomenda-se progresso
neutro: ajustar ou pular não é fracasso, não remove histórico e não muda dinheiro.

**Riscos:** inferir cumprimento por mera importação/replay; expor valores em
lembretes; penalizar emergência; iniciar XP/níveis/conquistas sob o nome de hábitos.

**Aceite inicial:** preferências explícitas; histórico por período; repetição da
ação não duplica progresso; ajustes mantêm versões; modo discreto e pausa funcionam;
nenhuma recompensa por gastar/criar fatos fictícios. A parte de XP do T12 depende
de B14/M5 e permanece futura; S4 cobre apenas histórico/idempotência do compromisso.

### S4-F — Panorama, calendário e consolidação

Apresentar realizado, obrigação S2, previsto e simulado como fontes diferentes,
com horizonte/período/conta e premissas visíveis. Manter os números realizados
atuais quando não houver planejamento. Decisões de calendário, interação e rótulos
precisam de P4-10; não há novas rotas ou componentes definidos como implementados.

Fluxo conservador proposto para integração com S3: previsão → realização explícita
pelo fluxo financeiro aprovado → fato efetivo → reconciliação S3 com esse fato.
Vínculos novos entre ocorrência e fato precisam de contrato aprovado, atômico e
idempotente (P4-05/P4-11). Não marcar previsão como lançamento bancário nem alterar
claims, identidade forte, recibos ou deduplicação S3 por conta própria. Correção,
estorno e desfazer posteriores precisam reavaliar o vínculo sem apagar sua história.

**Riscos:** duplicar fontes, deslocar datas históricas, mostrar projeção como caixa
real e confirmar estado antigo enquanto outra aba altera a ocorrência ou o fato.

**Aceite inicial:** cartões/assinaturas/importados contados uma vez; transferências
consolidadas não criam renda; cortes históricos preservados; conflito exige nova
revisão; agenda/lista acessível em mobile, teclado e leitor de tela; regressão
integral S0–S3 e quatro conjuntos CI preservados, incluindo carga HTTP e limite SQL
vigente de 8 s. Nenhum aumento de timeout substitui um diagnóstico de desempenho.

## Decisões pendentes antes de banco ou frontend

Todas estão **pendentes**. As recomendações acima são alternativas para discutir,
não defaults já autorizados. Registrar escolha, justificativa, casos de exceção e
critérios de teste antes de elaborar DDL/RPC ou jornada implementada.

| ID | Decisão que requer aprovação | Impacto a fechar |
| --- | --- | --- |
| P4-01 | Recorte e ordem S4-A–F, entregas verticais e fora de escopo | O que poderá ser implementado em cada autorização |
| P4-02 | Estados de previsão, valores/datas desconhecidos, ajustes e cancelamento | Elegibilidade, histórico e significado do que a UI exibe |
| P4-03 | Frequências, âncora civil, meses curtos/bissextos, vigência e assinaturas no banco/cartão | Identidade e calendário de ocorrências sem mudar ciclos S2 |
| P4-04 | Geração sob demanda ou outro mecanismo, horizonte e limites de volume | Persistência, concorrência e custo sem job automático implícito |
| P4-05 | Realizar ou vincular ocorrência a fato efetivo; correções/estornos/desfazer | Um único efeito financeiro, recuperação e dependências; sem alterar D1–D7 |
| P4-06 | Fórmula/modos, data-base, horizonte, atrasados, receitas incertas e contas | Caixa projetado e premissas, sem promessa de dinheiro disponível |
| P4-07 | Métrica de orçamento, períodos, sobreposição, rollover e revisões históricas | Consumo versus caixa e tratamento de estornos/categorias |
| P4-08 | Progresso de meta/projeto, reserva virtual, aportes e múltiplas alocações | Não criar despesa nem duplicar disponibilidade |
| P4-09 | Tipos/evidências de compromisso, tolerância, pausa e ajustes | Progresso sem XP nesta S4, punição ou inferência cega |
| P4-10 | Jornadas, rótulos, filtros e fontes no Panorama/calendário | Compreensão de realizado/obrigação/previsão/cenário e acessibilidade |
| P4-11 | Modelo conceitual final, contratos RPC, RLS, locks, idempotência e auditabilidade | Aprovar o contrato antes de qualquer migration ou mudança de frontend |
| P4-12 | Matriz de testes, limites de carga e homologação humana por fatia | Evidências de aceite e política para falhas/intermitências |

Se alguma escolha exigir mudar contrato S0–S3, interromper essa parte e apresentar
alternativas para autorização própria; não aprová-la como detalhe de implementação.
A aprovação de uma tela ou do plano preliminar não resolve decisões financeiras
ainda em aberto.

## Critério de entrada, validação futura e exclusões

1. Consolidar respostas P4 e exemplos de estados/valores, comparando-os aos documentos
   canônicos; registrar um contrato S4 aprovado, sem substituir decisões anteriores.
2. Autorizar explicitamente a primeira fatia e seu escopo técnico. Só então definir
   migrations aditivas, contratos de leitura/escrita e componentes; protótipos atuais
   são apenas discussão documental.
3. Após autorização, começar por invariantes e casos negativos/positivos. Cobrir
   dinheiro exato, fuso/virada do dia, cancelamento/reajuste, duplicação entre fontes,
   erro na última linha/COMMIT, replay após resposta perdida, RLS A/B/anônimo e
   concorrência nas duas ordens com correção/reclassificação/importação/desfazer.
4. Preservar os quatro conjuntos `core`, `database`, `web`, `first-use` e a regressão
   S0–S3. As contagens finais S3 são baseline histórica, não resultados futuros S4.
   Definir cargas/limites antes de homologar e medir sem relaxar verificações.
5. Executar avaliação humana própria quando houver implementação autorizada;
   [checklist S0–S3](CHECKLIST_VALIDACAO_MANUAL.md) continua NE. Não usar CI como
   aprovação humana e não converter um planejamento aprovado em beta.

Fora desta preparação: código, migrations, alterações de banco local/remoto,
mudanças de frontend, infraestrutura hospedada, notificações externas, serviços
pagos, Open Finance, PDF/Excel/OCR, compartilhamento, XP/níveis/conquistas e uso
financeiro real. M5/beta ainda exige seus próprios controles de privacidade,
exportação/exclusão, backup/restauração e autorização; nenhum é presumido pelo merge S3.
