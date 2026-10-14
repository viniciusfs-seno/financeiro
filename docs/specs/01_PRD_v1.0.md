# PRD v1.0 — Plataforma de Finanças Pessoais

**Status:** especificação inicial para implementação  
**Data:** 14 de outubro de 2026  
**Codinome:** Financeiro (nome comercial a definir)  
**Público inicial:** uso pessoal e beta fechado com amigos, Brasil  
**Moeda/idioma inicial:** BRL e português do Brasil  
**Premissa de custo:** sem despesa fixa contratada na fase inicial, respeitados os limites e riscos de serviços gratuitos

> **Missão:** dar clareza sobre o dinheiro presente e futuro, reduzir o trabalho de controle financeiro e motivar hábitos definidos pelo próprio usuário, sem julgamento ou competição financeira.

## 1. Estado das decisões

**Acordado na conversa:** solução para computador e celular; experiência agradável e simples; controle de gastos, receitas, assinaturas, pagamentos, recorrências e planejamento; exatidão; início gratuito para um grupo pequeno; crescimento futuro; gamificação opcional alinhada a compromissos pessoais; importação de extratos; classificação rápida de movimentos ambíguos.

**Decisões técnicas recomendadas para validação na primeira implementação:** aplicação web React/TypeScript/Vite como PWA; Supabase/PostgreSQL/Auth/RLS; Cloudflare Pages; ambiente brasileiro/BRL; espaço financeiro pessoal por padrão; Google OAuth na fase inicial; OFX/CSV antes de XLS/XLSX e PDF; motor financeiro de partidas balanceadas. Essas são propostas consolidadas neste documento, não promessas de que já foram implantadas.

**Deliberadamente em aberto:** nome comercial e identidade visual final; bancos/PDFs homologados; provedor de domínio e e-mail; acesso colaborativo na primeira versão; modelo de receita; ligação Open Finance; data pública de lançamento e SLA.

## 2. Problema e proposta de valor

Pessoas registram dados financeiros em múltiplos lugares, esquecem lançamentos, confundem saldo bancário com dinheiro livre e abandonam ferramentas que exigem manutenção excessiva. O produto deve transformar registros em decisões claras: quanto tenho; quanto está comprometido; quanto ainda posso gastar; o que vence; quanto posso poupar; o que ocorrerá se eu assumir uma obrigação.

**Princípios de produto**

1. **Precisão acima de estética:** nunca apresentar saldo ou total sem definição clara e consistente.
2. **Pouco esforço:** lançar em poucos passos; importar e revisar em lote; lembrar decisões de classificação.
3. **Progressão sem punição:** evolução segundo compromissos escolhidos; metas renegociáveis; sem penalizar pobreza ou emergências.
4. **Transparência:** diferenciar confirmado, pendente, programado e projetado; exibir confiança das classificações.
5. **Privacidade por padrão:** dados separados, mínimo necessário e controle de exportação/exclusão.
6. **Modularidade:** avançar por entregas verticais, sem reconstruir a base ao crescer.

## 3. Usuários e necessidades

| Perfil ilustrativo | Necessidade predominante | Experiência esperada |
|---|---|---|
| Controle rápido | Registrar Pix, despesas e entradas com mínimo esforço | Ação rápida, sugestões e visão do saldo |
| Usuário de cartão | Entender parcelas, fechamento e pagamento de faturas | Calendário de faturas e previsão correta |
| Planejador | Projetar meses e compras futuras | Metas, orçamento, compromissos e simulações |
| Usuário de importação | Evitar redigitar extratos | Importação com revisão rápida e sem duplicatas |
| Usuário com rotina flexível | Melhorar hábitos sem usar o app todos os dias | Compromissos personalizados, progresso sem castigo |

O produto não assume renda fixa, renda estável ou conta em banco específica. Não fornece aconselhamento financeiro individualizado, promessa de rentabilidade ou execução de pagamentos.

## 4. Jornada do usuário

**Onboarding:** login → aceitar/consultar termos e privacidade → criar o espaço pessoal → registrar conta com saldo inicial e data de referência → escolher começar do zero, lançar manualmente ou importar arquivo → selecionar, opcionalmente, até dois compromissos → ver primeiro panorama.

**Rotina curta:** abrir o panorama → identificar saldo e próximos vencimentos → registrar uma movimentação ou revisar importações pendentes → consultar livre projetado.

**Importação:** escolher conta/cartão → carregar arquivo → identificar formato e período → pré-visualizar valores e datas → reconciliar com lançamentos anteriores → confirmar sugestões ou classificar dúvidas → confirmar lote → receber resumo e opção de desfazer.

**Planejamento:** definir limite ou objetivo → atribuir prazo/frequência → acompanhar projeção → revisar metas quando houver mudanças inesperadas.

**Gamificação:** escolher compromisso e frequência → realizar ação comprovável ou autodeclarada → receber feedback de progresso → manter histórico, inclusive quando ajustar a meta.

## 5. Módulos e requisitos funcionais

### RF-01. Acesso, perfil e espaço financeiro
- Uma identidade autenticada pode ter um espaço pessoal criado automaticamente; propriedade explícita no banco para preparar compartilhamento futuro.
- Definir moeda BRL, fuso de referência `America/Sao_Paulo` por padrão **configurável** e preferências de primeiro dia do período; data civil sempre na zona do usuário.
- Incluir tela de privacidade, exportação e solicitação de exclusão; opção de ocultar valores na interface.
- Beta por convite/lista autorizada, sem cadastro público irrestrito.

### RF-02. Contas e saldos
- Cadastrar conta corrente, poupança, dinheiro e carteira manual; saldo inicial com data e rastreabilidade.
- Visualizar saldo real por conta e consolidado, distinguindo ativos de obrigações.
- Transferências internas atômicas; não contam como receita ou despesa.
- Permitir arquivamento de contas sem apagar histórico.

### RF-03. Lançamentos
- Receita, despesa, transferência, ajuste, estorno e lançamento futuro; valor, descrição, categoria, conta, datas e status.
- Datas distintas quando aplicável: ocorrência, vencimento, liquidação; criação/atualização em UTC; datas civis sem coerção de fuso.
- Categorias padrão e personalizadas; categoria obrigatória apenas quando fizer sentido; classificação provisória `não classificado` permitida.
- Edição auditável; correções de lançamentos liquidados devem deixar trilha e preservar consistência de saldos.
- Suporte planejado a divisões por categoria (split), sem quebrar o valor total.

### RF-04. Cartões e faturas
- Cartão com dia de fechamento e vencimento, limite opcional e conta preferida de pagamento.
- Compra à vista e parcelada; valores exatos em centavos, arredondamento distribuído sem criar/sumir dinheiro.
- Parcelas relacionadas à compra original, competência e fatura associada; cálculo de fatura quando fecha/vira ciclo.
- Pagamento total/parcial e estorno sem dupla contagem de despesa; nunca tratar pagamento de fatura como novo consumo.
- Ajuste de dia de fechamento/vencimento exige regra explícita de vigência, sem alterar silenciosamente faturas passadas.

### RF-05. Recorrências e assinaturas
- Modelos mensais/semanais/anuais de contas e assinaturas: nome, valor estimado, frequência, próxima data, início/fim e situação.
- Instâncias futuras como previsões, nunca dinheiro já pago; instâncias confirmadas viram registros efetivos.
- Alterar ou cancelar recorrência sem modificar pagamentos históricos; preservar histórico de reajustes.
- Alertas no próprio app de próximas cobranças e vencimentos; notificações externas são opcionais/futuras.

### RF-06. Orçamentos, metas e projetos futuros
- Tetos por categoria e por período, acompanhando valores realizados e compromissos previstos separadamente.
- Objetivos com alvo, prazo e evolução; não presumir que alocação virtual equivale a movimentação bancária.
- Projetos futuros como compras, viagens ou compromissos com simulação de impacto sobre meses seguintes.
- Projeção explícita: saldo confirmado + entradas futuras estimadas − saídas futuras estimadas; indicar premissas e incertezas.

### RF-07. Dashboard e relatórios
- Exibir: saldo real hoje, compromissos ainda a liquidar, saldo livre projetado, despesas por categoria, resumo do período, próximos vencimentos.
- Distinguir visão de consumo (compra/competência) da visão de caixa (pagamentos/recebimentos).
- Gráficos jamais ocultam status de previsão ou estimativa; selecionar período e contas.
- Exportação CSV de movimentações e dados pessoais; sem relatórios pagos obrigatórios para validar números básicos.

### RF-08. Importação e reconciliação
- Suportar inicialmente OFX e CSV; XLS/XLSX em seguida; PDF textual por modelos homologados. OCR local é etapa futura.
- Nunca contabilizar apenas ao selecionar arquivo; exige revisão/confirmar; identificar formatos inválidos e linhas não importadas.
- Sugestões de categoria pessoais e transparentes; regras de correspondência aprendidas de correções explícitas.
- Deduplicar pelo ID da instituição quando disponível; caso contrário detectar candidatos por conta, valor, data, descrição e período, com revisão humana em ambiguidades.
- Associar movimentação importada a lançamento prévio, parcelamento, fatura ou recorrência sem gerar duplicatas; preservar vínculo de origem.
- Reimportar o mesmo extrato não altera saldos nem XP. Possibilitar desfazer lote de modo seguro, preservando lançamentos alterados posteriormente com confirmação diferenciada.

### RF-09. Compromissos e gamificação
- Compromissos de hábito, limite ou meta; usuário escolhe frequência, prazo, prioridade, métrica e tolerância.
- Progresso rastreável por período; XP, níveis e conquistas somente na beta, como camada opcional.
- XP por ação útil concluída, com limite por período e idempotência; nenhuma recompensa por fazer gastos ou criar lançamentos fictícios.
- Nenhuma perda de XP/nível por inadimplência, gastos fora do teto ou pausa; ajuste da meta com histórico; opção de ocultar/desligar.
- Nunca compartilhar valores financeiros em desafios sociais. Ranking patrimonial ou de economia fica fora do escopo.

## 6. Escopo por entrega

| Entrega | Inclui | Explicitamente não inclui |
|---|---|---|
| Alpha pessoal | Acesso, espaço individual, contas, saldos, receitas/despesas/transferências, categorias, cartão/parcelas fundamentais, visão resumida, OFX/CSV com revisão, compromissos básicos | Compartilhamento, Open Finance, OCR, IA paga, integração com pagamentos |
| Beta fechado | XLS/XLSX, PDFs textuais homologados, recorrências, assinaturas, orçamento, metas/projetos, XP/conquistas opcionais, PWA, exportação/exclusão, backup/restore verificado | Acesso bancário automático universal, app nativo de loja, pagamentos pelo app |
| Expansão | Refinamento de PDF, simulações complexas, espaços compartilhados sob controle, conectores autorizados, possíveis notificações | Recursos decididos por uso real e viabilidade financeira |

O detalhamento da Alpha poderá ser quebrado em entregas menores, mas **nenhum beta com dados reais** será aberto sem testes de isolamento, backup/restauração e correção dos fluxos financeiros fundamentais.

## 7. Regras de experiência

- Registrar despesa manual frequente com poucos campos; acesso às opções avançadas sem poluição.
- No celular, navegação inferior e ação principal à mão; no desktop, informação mais densa sem tornar a navegação complexa.
- Indicadores sempre com legenda compreensível, por exemplo: “Saldo em contas”, “A pagar até dia X”, “Livre após compromissos conhecidos”.
- Mostrar confirmação das ações, erros recuperáveis, estados vazios claros, tela de revisão antes de exclusões e importações.
- Design acessível: contraste, foco visível, teclado, leitores de tela e alternativas a cores; preferir `prefers-reduced-motion` para efeitos.
- Privacidade na tela: ocultar valores sem afetar os dados e sem expor quantias por push notification.

## 8. Métricas e critérios de sucesso — metas de hipótese

Métricas são instrumentos de aprendizado, não promessa de resultado; metas precisam ser calibradas na Alpha.

- **Confiabilidade:** 100% dos casos críticos da suíte financeira passando; nenhuma falha conhecida de isolamento entre usuários na beta.
- **Importação:** taxa de lançamentos reconciliados corretamente e taxa de correções posteriores; medir falsos positivos separadamente.
- **Esforço:** tempo mediano do lançamento rápido e da revisão de extratos; procurar redução entre iterações.
- **Utilidade:** percentual dos participantes que conseguem responder quanto têm e o que vence até o fim do mês sem sair do app.
- **Retenção saudável:** usuários que mantêm a frequência que escolheram (não logins diários forçados).
- **Custo:** acompanhar banco, egress, armazenamento e builds, com limites e alertas operacionais.

## 9. Riscos e exclusões

- PDFs arbitrários podem falhar; nunca prometer compatibilidade universal.
- Saldo divergente sem reconciliação e suporte ao usuário ameaça a confiança; testar antes de crescer.
- Serviços gratuitos podem limitar disponibilidade e backup; beta inclui comunicação transparente dessas limitações.
- Regras de saúde financeira são escolhidas pelo usuário; gamificação não faz juízo moral nem orientação de investimento.
- Integração Open Finance é futura e requer parceiro autorizado, consentimento e análise de custo e conformidade.

## 10. Critérios de pronto do produto

A primeira versão considerável como beta estará pronta quando: (a) um usuário conseguir iniciar e manter controle por um ciclo mensal, com cartão, contas e assinatura; (b) puder importar sem duplicar e corrigir categorias em lote; (c) souber distinguir saldo real, a pagar e previsão; (d) puder exportar/excluir seus dados; (e) RLS, testes críticos e restauração forem aprovados; (f) a gamificação incentivar compromissos sem alterar a matemática financeira.

## 11. Referências oficiais verificadas

- Supabase, planos e limites: https://supabase.com/pricing
- Supabase, segurança de linhas: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase, backups: https://supabase.com/docs/guides/platform/backups
- Cloudflare Pages, limites: https://developers.cloudflare.com/pages/platform/limits/
- ANPD, guia de segurança para pequenos agentes: https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-sobre-seguranca-da-informacao-para-agentes-de-tratamento-de-pequeno-porte
- Banco Central, participantes Open Finance: https://www.bcb.gov.br/meubc/faqs/p/os-bancos-e-instituicoes-que-participam-do-open-finance

**Controle de versão:** v1.0 fixa a direção inicial; alterações em semântica de saldos, contabilidade ou permissão exigirão decisão registrada antes da implementação.
