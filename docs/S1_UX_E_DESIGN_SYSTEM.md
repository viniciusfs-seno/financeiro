# S1 — UX, navegação e design system: proposta v0.1

**Status:** brief de experiência, sem telas implementadas, sem identidade final aprovada. Complementa `S1_PLANO_IMPLEMENTACAO.md`.

## 1. Princípio visual e de interação

O app deve ser calmo, moderno, confiável e convidativo, sem parecer um banco nem um videogame. O usuário deve compreender sua situação em poucos segundos e registrar um fato real rapidamente. Clareza financeira > animações ou gráficos. Gráficos, números e badges não substituem rótulos.

**Direção provisória (não marca):** tipografia sans legível com fallback do sistema; fundo neutro claro/escuro, superfícies discretas, uma cor de ação, cor semântica somente para status. Não equiparar receita a “ganhou” nem despesa a “perdeu”; evitar vermelho alarmista para gastos cotidianos. Temas claro/escuro usando tokens CSS sem cores hardcoded nos componentes. Contraste mínimo WCAG AA para texto/controles; preferência de movimento reduzido.

## 2. Mapa de navegação por maturidade

**Navegação ativa na S1:** Panorama; Movimentações; Contas; Ajustes/perfil. Ação global “Novo lançamento”.

**Futuro, não clicável e não prometido como implementado:** Cartões; Planejamento; Importações; Compromissos. Não renderizar menus aparentemente funcionais sem implementação; se mostrar visão de roadmap, rotular claramente como “em desenvolvimento” fora do fluxo financeiro.

| Rota proposta | Conteúdo / estado inicial |
|---|---|
| `/entrar` | Login local, validação de campos, erros sem vazamento |
| `/comecar` | Criar espaço e primeira conta (com opção saldo inicial e data) |
| `/app` | Panorama: caixa realizado até hoje e acesso rápido, sem previsão inexistente |
| `/app/movimentacoes` | Lista por data, filtros de período e tipo, estado vazio |
| `/app/contas` | Contas de ativo visíveis, saldo por conta, arquivamento consciente |
| `/app/ajustes` | Preferências de tema, fuso, ocultar valores e sair |

No desktop, navegação lateral persistente e área central com largura confortável; no mobile, navegação inferior para destinos essenciais e ação primária de lançamento no alcance do polegar. O mesmo recurso precisa poder ser acionado por teclado, não apenas gestos.

## 3. Wireflows textuais

### Entrar e primeira configuração
`/entrar` → autenticação local → verificar espaço:
- sem espaço: `/comecar` → nome espaço → escolher tipo de conta visível → nome e saldo de abertura/data → confirmação → `/app`;
- com espaço: `/app`;
- falha parcial: mostrar o que já foi criado, retomar passos restantes com idempotência; jamais criar saldo inicial em duplicidade;
- sessão vencida: preservar rascunho não sensível de formulário se possível e solicitar autenticação novamente.

### Novo lançamento
Botão `+` → escolher Despesa / Receita / Transferência → preencher valor, conta(s), descrição opcional e data → confirmar → estado de envio único → feedback de sucesso → panorama/histórico atualizado.
- Contas de `asset` são mostradas ao usuário; contrapartidas técnicas são resolvidas por camada de domínio.
- Sem contas válidas: CTA “Cadastrar conta” em vez de formulário quebrado.
- Duplo clique/timeout: reutilizar chave de idempotência, recuperar mesmo evento.
- “Editar lançamento” não será oferecido enquanto não houver contrato de compensação aprovado.

### Panorama
Saudação opcional, saldo das contas de ativo **com corte na data civil atual do espaço**, resumo realizado de receitas e despesas do período e histórico recente. Sem “saldo livre”, “comprometido”, “vencerá”, nem gráficos de categoria até existir base correspondente. Empty state com CTA “Adicione sua primeira conta”.

## 4. Estrutura de tela (wireframe textual, sem mockup gráfico)

**Desktop:** topo com nome do espaço/privacidade/perfil; sidebar com quatro destinos; conteúdo principal:
- heading e ação primária;
- destaque “Saldo nas contas hoje — DD/MM/AAAA”, botões Mostrar/Ocultar e informação do que foi considerado;
- faixa pequena com receitas e despesas **realizadas** no intervalo selecionado;
- listagem recente; estados de carregamento, vazio e erro.

**Mobile:** topo conciso (espaço e privacidade), saldo principal, receitas/despesas em cartões compactos, movimentações recentes, bottom nav para Panorama/Movimentações/Contas/Ajustes e ação `+`. Evitar sidebars escondidas complexas. Layout a partir de 360 px; sem scrolling horizontal.

**Lançamento:** modal responsivo / bottom sheet onde adequado, sem teclado cobrindo confirmação; preferir formulário curto e seção de detalhes secundários quando útil. Rotular explicitamente conta de origem e destino para transferência.

## 5. Tokens de design (sem hex definitivo)

- `color.background`, `surface`, `surface.raised`, `text.primary`, `text.muted`, `border.default`, `action.primary`, `focus.ring`, `status.success`, `status.warning`, `status.error`.
- Tipografia: escala limitada (body, caption, heading 1–3, métrica principal); números monetários com algarismos tabulares.
- Espaçamentos: base 4 px, escala consistente, áreas clicáveis ~44 px em touch; cantos arredondados discretos.
- Componentes essenciais: `AppShell`, `BottomNav`, `PageHeader`, `BalanceCard`, `MoneyInput`, `CivilDateInput`, `AccountPicker`, `TransactionRow`, `EmptyState`, `FormError`, `ConfirmDialog`, `PrivacyToggle`, `Toast`/feedback acessível.
- Estados obrigatórios para controles: hover, focus-visible, disabled, loading, invalid, success. Não usar só cor para comunicar estado.
- Acessibilidade: labels, `aria-live` para sucesso/erro, foco restaurado ao fechar diálogo, Escape, controle por teclado, sensibilidade a `prefers-reduced-motion`.
- Modo de privacidade: esconder valores na UI e também em elementos secundários relevantes, sem alterar armazenamento nem presumir que o modo protege telas compartilhadas externas.

## 6. Conteúdo e linguagem

Preferir: “Saldo nas contas”, “Recebido no período”, “Gasto no período”, “Movimentação confirmada”, “Transferência entre suas contas”, “Não foi possível salvar — tente novamente”.
Evitar: “Renda total” para abertura, “Saldo livre” sem obrigações, “Economia” sem cálculo definido, “Você falhou” por gasto alto, “Hoje você perdeu”.
Mostrar data de corte perto do saldo; mostrar categoria só quando ela existir de verdade. Texto de privacidade explica dados locais/teste e não promete backups ou sincronização que ainda não existem.

## 7. Testes de UX e decisões abertas

- Jornada em largura 360/390/768/1280/1440, zoom de 200%, teclado e leitor de tela.
- Controle de valor BRL com vírgula, colagem de “1.234,56”, zero, sinal, centavos e limites; nunca usar float para o valor.
- Português brasileiro, localidade e fuso do espaço; relógio do navegador pode diferir da zona configurada.
- Navegação em estados sem dados, sem internet, sessão vencida, falha de RPC, conta arquivada, submissão concorrente.
- Regra de UX: nenhum placeholder com saldo fictício poderá ser confundido com dados reais; seed sintética apenas em ambiente de desenvolvimento claramente identificado.
- **Aberto para aprovação:** identidade/nome finais, direção visual (neutra elegante vs mais expressiva), inclusão de modo escuro já na S1-A, categorias mínimas, microinterações e eventual PWA instalável básico.
- Animações sutis e gamificação ficam fora do fluxo de dinheiro inicial; a navegação é desenhada para adicioná-las depois, sem reestruturar o app.

## 8. Primeiro entregável visual esperado do Codex

Apresentar um protótipo navegável **local** e/ou capturas das três principais telas (Panorama, Movimentações, Novo lançamento), responsivas e com dados sintéticos explicitamente marcados. Demonstrar o fluxo de cadastro e critério de precisão antes de propor qualquer estética final. Não criar infraestrutura remota nem fazer commit na `main` sem aprovação.
