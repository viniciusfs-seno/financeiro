# Roadmap, backlog e critérios de aceite — v1.0

**Data:** 14/10/2026  
**Estratégia:** construir fatias verticais verificáveis, manter custo de infraestrutura fixo próximo de zero e somente convidar terceiros após segurança e restauração testadas.

## 1. Marcos do projeto

| Marco | Objetivo | Pronto quando |
|---|---|---|
| M0 — Fundação | Descrever UX, contratos, regras e ambiente | PRD/ADRs aprovados, protótipos, repo, CI, banco local e testes de segurança base |
| M1 — Primeira verdade financeira | Registrar dinheiro corretamente | Login, contas, abertura, receitas/despesas/transferências, dashboard, testes de invariantes |
| M2 — Obrigações | Representar dinheiro comprometido | Cartão, faturas, parcelas, vencimentos e projeção com testes de pagamentos |
| M3 — Menos trabalho | Importar sem duplicar | OFX/CSV, regras pessoais, reconciliação e desfazer lote |
| M4 — Planejamento e hábitos | Usabilidade recorrente | Recorrências, assinaturas, orçamento, metas/projetos, compromissos, UX responsiva |
| M5 — Beta fechado | Uso responsável por amigos | XLS/XLSX, PDFs homologados, gamificação opcional, PWA, LGPD, backup restaurado e suíte verde |
| M6 — Evolução | Aprender com uso real | Melhorias de importadores, fluxos, relatórios e plano comercial sem comprometer privacidade |

Os marcos são sequenciais por dependência, **sem estimativas de duração** até termos protótipos e definição do esforço real. A release pode sair incrementalmente ao longo dos marcos para o proprietário, mas beta de amigos somente após M5.

## 2. Backlog inicial com prioridade

| ID | Épico/entrega | Prioridade | Dependência | Critério de aceite principal |
|---|---|---|---|---|
| B01 | Projeto web, lint, testes, CI e deploy estático | P0 | — | Build reproduzível; secrets fora do bundle |
| B02 | Supabase local, migrations, owners, memberships e RLS | P0 | B01 | Suite de acesso A/B e anon passa |
| B03 | Biblioteca de dinheiro/datas e diário balanceado | P0 | B02 | T01, T02, T14 e soma zero em DB |
| B04 | Onboarding e contas com saldo inicial | P0 | B02, B03 | Saldo inicial não vira receita |
| B05 | Receitas, despesas, transferências e histórico | P0 | B03, B04 | Saldos verificáveis e edição auditável |
| B06 | Dashboard mínimo e filtro de período | P0 | B05 | Saldos e datas semanticamente corretos |
| B07 | Cartões, compras, parcelas e faturas | P0 | B03, B05 | T02, T03, T04 e T13 verdes |
| B08 | Ocorrências previstas e projeção conservadora | P0 | B07 | Nenhuma previsão altera caixa real |
| B09 | Pipeline OFX/CSV e mapping de colunas | P0 | B05 | Pré-visualização e parsing confiável |
| B10 | Reconciliação, classificação e reversão de importação | P0 | B09 | T05, T06, T07 e T11 verdes |
| B11 | Regras de recorrência e assinaturas | P1 | B08 | T08 verde; cancelamento não apaga passado |
| B12 | Orçamentos, metas e projetos futuros | P1 | B08 | Previsão informa premissas |
| B13 | Compromissos ajustáveis e histórico | P1 | B12 | Sem punição por ajustes |
| B14 | XP, níveis, conquistas e modo discreto | P1 | B13 | T12 verde; opt-out funcional |
| B15 | Excel e PDF textual homologado | P1 | B09, B10 | Compatibilidade testada por layout |
| B16 | PWA responsivo/acessível, estados offline limitados | P1 | B06 | UX celular/desktop e sem salvar sem rede |
| B17 | Exportação, exclusão, política de privacidade | P0 beta | B02–B16 | Direitos e fluxos revisados |
| B18 | Backup externo, ensaio de restauração e incidente | P0 beta | B02–B16 | T15 e runbook operacional concluídos |
| B19 | Teste fechado com participantes convidados | P0 beta | B01–B18 | Sem erros críticos conhecidos |
| B20 | Open Finance autorizado | Futuro | Dados de uso e orçamento | Parceiro, custos e conformidade validados |

**P0 beta** significa obrigatório para expor a usuários convidados, mesmo que não seja prioridade nas primeiras demonstrações locais.

## 3. Primeira fatia de desenvolvimento — ordem sugerida

**S0: contrato financeiro e segurança (antes de UI complexa)**
1. Repository, workspace TypeScript, testes, lint, migrations.
2. `financial_spaces`, proprietário e política RLS testada.
3. Plano de contas mínimo e linhas balanceadas; operações SQL/RPC com idempotência.
4. Casos T01–T04 e T10 sem frontend.

**S1: fluxo ponta a ponta no navegador**
1. Entrar com Google; criar um espaço e conta com saldo de abertura.
2. Criar um lançamento Pix de despesa; confirmar saldo atualizado.
3. Criar receita, transferência e correção auditada.
4. Dashboard com “saldo atual” e “saldo após obrigações” apenas quando houver agenda; sem números presumidos.
5. Testes E2E desktop/mobile com dados fictícios.

**S2: cartão e calendário**
1. Criar cartão e regras de ciclo.
2. Comprar no crédito; dividir em parcelas; alocar faturas.
3. Liquidar fatura parcialmente e totalmente.
4. Comparar consumo versus fluxo de caixa.

**S3: importação rápida**
1. Parse local OFX/CSV com exemplos anonimizados.
2. Match de lançamentos previstos ou já manuais.
3. UI de revisão por dúvidas, confirmação e desfazer.
4. Regra pessoal de categoria com explicação; não usar IA paga.

## 4. Definição de pronto por funcionalidade (DoD)

Uma tarefa só é concluída se atender a todos os itens aplicáveis:

- Requisito e estados de erro demonstráveis; sem regras de negócio escondidas na interface.
- Fluxo acessível no celular e computador; navegação por teclado e contraste suficiente.
- Dados isolados por usuário e espaço; RLS e RPC testados para negar acesso indevido.
- Validação no frontend e **novamente** no servidor/banco, com transação para operação crítica.
- Testes unitários, de banco e E2E relevantes passando no CI.
- Logs sem dados financeiros identificáveis; funções idempotentes quando houver retry.
- Documentação de comportamento, limites e tratamento de erro atualizada.
- Nenhum saldo muda indevidamente em estorno, duplicação ou reimportação.
- Exportação e exclusão cobrem os dados de produção correspondentes quando aplicável.

## 5. Matriz de cenários de aceitação do usuário

| Jornada | Dado de entrada | Esperado |
|---|---|---|
| Primeiro uso | Conta com R$ 1.000 inicial | Dashboard R$ 1.000, receita do mês zero |
| Pix | Almoço R$ 35 | Saldo R$ 965 e alimentação +R$ 35 |
| Transferir | R$ 100 entre próprias contas | Saldos individuais mudam; total não |
| Crédito | R$ 600/3x | Caixa intacto na compra, obrigação distribuída |
| Pagar fatura | R$ 200 | Caixa −R$ 200; passivo −R$ 200; consumo não duplica |
| Recorrência | Internet no próximo mês | Só previsão até confirmação |
| Orçamento | Teto alimentação R$ 400 | Gasto realizado, previsto e restante separados |
| Objetivo | Poupar R$ 200/mês | Acompanhamento sem lançar despesa fictícia |
| Importação | Dois extratos sobrepostos | Sem duplicação; ambiguidades marcadas |
| Classificação | “MP *ACADEMIA” classificado | Próximo movimento semelhante recebe sugestão, não confirmação cega |
| Adaptação de meta | Replanejar economia por emergência | XP histórico e integridade financeira preservados |
| Privacidade | Tentar acesso entre dois usuários | Acesso negado em todos os caminhos |

## 6. Critérios de entrada e saída do beta

**Entrada:** ambiente de beta isolado/configurado; convite controlado; termos e aviso de privacidade; exportação e exclusão; sistema de backup offsite com restauração testada; monitoramento de erros; checklist de incidente; suíte crítica passando; tratamento de bugs e canal de suporte identificados.

**Saída para expansão:** pelo menos um ciclo mensal completo de uso real por usuários de perfis diferentes; análise de erros de importação e abandono; validação de clareza de saldos; infraestrutura dentro dos limites; nenhuma vulnerabilidade grave não tratada; decisão formal sobre necessidade de camada paga.

## 7. Riscos, trade-offs e critérios de mudança

| Risco | Sinal de alerta | Resposta inicial |
|---|---|---|
| Plano grátis pausa/limita recursos | Erros, indisponibilidade, cotas próximas | Monitorar; reavaliar provedor/upgrade antes da expansão |
| Backup insuficiente | Exportações antigas/sem restore | Bloquear novo beta até corrigir |
| Importador erra sinal, data ou duplicata | Saldos divergentes, correções frequentes | Desativar parser/layout, conservar trilha, corrigir teste |
| Aumento de escopo | Muitas telas incompletas | Entregas verticais e critérios de aceite |
| Gamificação gera ansiedade/abuso | Login compulsivo, XP inflacionado | Limites, controle do usuário e opção de desligar |
| Cartões e estornos inconsistentes | Dupla contabilização | Fortalecer invariantes, congelar mudança de regras |
| Dados privados em analytics ou logs | PII aparecendo em incidentes | Sanitizar, limitar e revisar coleta |

## 8. Pendências controladas (não bloqueiam planejar ou iniciar S0)

- **P01:** nome comercial, logo, paleta e tipografia (antes do design system final).
- **P02:** escolher 2–3 bancos/extratos alvo para o piloto, com arquivos de teste desidentificados (antes do B15).
- **P03:** decidir quais tipos de contas/categorias iniciais serão oferecidos no onboarding (antes do B04).
- **P04:** confirmar política de calendário para meses curtos, fechamento e fim de semana/feriados (antes do B07).
- **P05:** política de backups, retenção e incidentes operacionalmente viável para piloto sem orçamento (antes de B19).
- **P06:** política de dados e textos legais revisados por profissional quando avançar ao beta público (antes de expansão).
- **P07:** compartilhamento familiar e monetização conforme pesquisa de uso (futuro).

**Próxima ação executável:** elaborar contrato de domínio financeiro (ledger + datas + faturas), gerar migração base e testes T01–T04/T10, e só então construir o primeiro onboarding/dash com dados de exemplo.
