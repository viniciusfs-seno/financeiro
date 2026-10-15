# S1 — UX, navegação e design system: diretrizes v0.2

**Atualização de execução:** restante da S1 autorizado continuamente após merge
do PR #8. `/app/*` passa a oferecer lançamentos, categorias, histórico/detalhe,
correções auditáveis e resumo por período. Compensação aprovada em
[S1_D_CONTRATO_COMPENSACAO.md](S1_D_CONTRATO_COMPENSACAO.md). O restante deste
documento preserva a evolução do brief; restrições históricas exclusivas de C2
estão superadas. Evidências e limites atuais: [RELATORIO_S1.md](RELATORIO_S1.md).

**Status:** direção provisória aprovada pelo proprietário e planejamento incorporado
pelo PR #2. Telas demonstrativas S1-A incorporadas à `main` pelo PR #3;
sem identidade final aprovada. Complementa `S1_PLANO_IMPLEMENTACAO.md`.
Capturas, decisões e limites em [RELATORIO_S1_A.md](RELATORIO_S1_A.md).
A autorização posterior aprovou contrato e implementação local da S1-B, incorporada
à `main` pelos PRs #4/#5, seguindo o [plano detalhado](S1_B_PLANO_IMPLEMENTACAO.md). `/demo/*` e `/app/*` estão separados;
login, primeiro uso e leitura mínima reutilizam os tokens S1-A. Evidências em
[RELATORIO_S1_B.md](RELATORIO_S1_B.md). Os [contratos](S1_C_CONTRATOS_FINANCEIROS.md)
e [UX/plano S1-C](S1_C_PLANO_IMPLEMENTACAO.md) foram aprovados pelo PR #6;
C1 foi incorporada pelo PR #7. Exclusivamente C2 — conta adicional foi autorizada
posteriormente; ver [RELATORIO_S1_C2.md](RELATORIO_S1_C2.md). Preservar tokens
e qualidade visual; sem avançar para C3–C5.

## 1. Princípio visual e de interação

O app deve ser calmo, moderno, confiável e convidativo, sem parecer um banco nem um videogame. O usuário deve compreender sua situação em poucos segundos e registrar um fato real rapidamente. Clareza financeira > animações ou gráficos. Gráficos, números e badges não substituem rótulos.

**Direção provisória (não marca):** tipografia sans legível com fallback do sistema; fundo neutro claro/escuro, superfícies discretas, uma cor de ação, cor semântica somente para status. Não equiparar receita a “ganhou” nem despesa a “perdeu”; evitar vermelho alarmista para gastos cotidianos. Temas claro/escuro usando tokens CSS sem cores hardcoded nos componentes. Contraste mínimo WCAG AA para texto/controles; preferência de movimento reduzido.

**Aprovado para S1-A:** azul-petróleo como cor de ação, temas claro e escuro e
experiências próprias para desktop e celular. Hexadecimais finais dependem da
verificação de contraste; não constituem identidade de marca fechada.

A qualidade visual faz parte do aceite: interface agradável, moderna e intuitiva,
com hierarquia clara, espaço para leitura e poucos elementos relevantes. Evitar
estética excessivamente corporativa, tabelas densas no celular e dashboard genérico
com grades de métricas, gráficos ou cartões sem utilidade comprovada. Componentes
devem aceitar dados por contratos de apresentação, para reutilização na integração
real, sem acoplar o desenho às fixtures demonstrativas.

## 2. Mapa de navegação por maturidade

**Navegação ativa já na S1-A:** Panorama, Movimentações, Contas e Ajustes. Ação
global “Novo lançamento”, exclusivamente demonstrativa nessa fase. Perfil/sessão,
entrar/sair e onboarding autenticado começam em S1-B.

**Futuro, não clicável e não prometido como implementado:** Cartões; Planejamento; Importações; Compromissos. Não renderizar menus aparentemente funcionais sem implementação; se mostrar visão de roadmap, rotular claramente como “em desenvolvimento” fora do fluxo financeiro.

| Rota proposta | Conteúdo / estado inicial |
|---|---|
| `/entrar` | Login local, validação de campos, erros sem vazamento |
| `/comecar` | Criar espaço e primeira conta (com opção saldo inicial e data) |
| `/app` | Panorama: caixa realizado até hoje e acesso rápido, sem previsão inexistente |
| `/app/movimentacoes` | Lista por data, filtros de período e tipo, estado vazio |
| `/app/contas` | Contas de ativo visíveis, saldo por conta, arquivamento consciente |
| `/app/ajustes` | Preferências de tema, fuso, ocultar valores e sair |

As rotas `/entrar` e `/comecar` descrevem a S1-B, não são fluxos funcionais da S1-A.
Em S1-A, `/app/ajustes` oferece tema e privacidade visual; fuso é referência da
demonstração, sem alteração de espaço real, e não há ação de sair de sessão.
Novo lançamento deve suportar voltar/cancelar e navegação de teclado; no desktop,
diálogo com foco controlado; no celular, tela dedicada que não seja coberta pelo teclado.

No desktop, navegação lateral persistente e área central com largura confortável; no mobile, navegação inferior para destinos essenciais e ação primária de lançamento no alcance do polegar. O mesmo recurso precisa poder ser acionado por teclado, não apenas gestos.

## 3. Wireflows textuais

### Entrar e primeira configuração
**S1-B, após revisão do contrato SQL; fora da S1-A.**

`/entrar` → autenticação local → verificar espaço:
- sem espaço: `/comecar` → nome espaço → escolher tipo de conta visível → nome e saldo de abertura/data → confirmação → `/app`;
- com espaço: `/app`;
- falha ao confirmar: a transação não deixa bootstrap parcial; reenvio com a mesma
  chave recupera o mesmo resultado. Um espaço existente ou estado legado ambíguo
  não autoriza criar outra abertura automaticamente;
- sessão vencida: preservar rascunho não sensível de formulário se possível e solicitar autenticação novamente.

### Novo lançamento
**S1-A:** abrir formulário com dados fictícios → preencher → revisar → confirmar
simulação → “Simulação concluída. Nenhum dado foi gravado.” Valores e interações
financeiras permanecem somente na memória da sessão de demonstração. Não enviar
requisições nem salvar rascunhos financeiros no navegador. Não mostrar um recibo
que pareça comprovar postagem real.

**S1-C, com integração autorizada:**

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

**Lançamento:** diálogo no desktop e tela dedicada no celular, sem teclado cobrindo
confirmação; formulário curto e detalhes secundários quando úteis. Rotular
explicitamente conta de origem e destino para transferência.

Na S1-A, manter em todas as telas o aviso **“Demonstração — dados fictícios, sem
gravação”**. Exibir data de referência da amostra junto aos valores, sem apresentá-la
como data corrente de um espaço autenticado. Não mostrar filtros ou gráficos de
categoria, contas técnicas como bancos, ações de compensação ou menus futuros
aparentemente funcionais. Na implementação futura, saldo real considera a data de
corte; arquivar uma conta não pode apagar seu histórico ou esconder saldo do total.

## 5. Tokens de design (sem hex definitivo)

- `color.background`, `surface`, `surface.raised`, `text.primary`, `text.muted`, `border.default`, `action.primary`, `focus.ring`, `status.success`, `status.warning`, `status.error`.
- Tipografia: escala limitada (body, caption, heading 1–3, métrica principal); números monetários com algarismos tabulares.
- Espaçamentos: base 4 px, escala consistente, áreas clicáveis ~44 px em touch; cantos arredondados discretos.
- Componentes essenciais: `AppShell`, `BottomNav`, `PageHeader`, `BalanceCard`, `MoneyInput`, `CivilDateInput`, `AccountPicker`, `TransactionRow`, `EmptyState`, `FormError`, `ConfirmDialog`, `PrivacyToggle`, `Toast`/feedback acessível.
- Estados obrigatórios para controles: hover, focus-visible, disabled, loading, invalid, success. Não usar só cor para comunicar estado.
- Acessibilidade: labels, `aria-live` para sucesso/erro, foco restaurado ao fechar diálogo, Escape, controle por teclado, sensibilidade a `prefers-reduced-motion`.
- Modo de privacidade: esconder valores na UI e também em elementos secundários relevantes, sem alterar armazenamento nem presumir que o modo protege telas compartilhadas externas.
- Ao ocultar valores, retirar também o número de tooltips, `title`, nomes acessíveis,
  detalhes e resumos secundários. Não trocar apenas a cor do texto ou aplicar blur.
- Componentes de estado devem atender carregamento, vazio, erro e confirmação.
  Na S1-A esses estados usam cenários demonstrativos explícitos, sem autenticação,
  API, persistência financeira, alteração de banco ou promessa de sincronização.

## 6. Conteúdo e linguagem

Preferir: “Saldo nas contas”, “Recebido no período”, “Gasto no período”, “Movimentação confirmada”, “Transferência entre suas contas”, “Não foi possível salvar — tente novamente”.

“Movimentação confirmada” e “salvar” descrevem operações reais das fases futuras.
Na S1-A usar “Revisar demonstração”, “Confirmar simulação” e a confirmação explícita
de que nada foi gravado. Erros de envio/conexão exibidos nessa fase são simulações.
Evitar: “Renda total” para abertura, “Saldo livre” sem obrigações, “Economia” sem cálculo definido, “Você falhou” por gasto alto, “Hoje você perdeu”.
Mostrar data de corte perto do saldo; mostrar categoria só quando ela existir de verdade. Texto de privacidade explica dados locais/teste e não promete backups ou sincronização que ainda não existem.

## 7. Testes de UX e decisões abertas

- Jornada em largura 360/390/768/1280/1440, zoom de 200%, teclado e leitor de tela.
- Controle de valor BRL com vírgula, colagem de “1.234,56”, zero, sinal, centavos e limites; nunca usar float para o valor.
- Português brasileiro, localidade e fuso do espaço; relógio do navegador pode diferir da zona configurada.
- Navegação em estados sem dados, sem internet, sessão vencida, falha de RPC, conta arquivada, submissão concorrente.
- Regra de UX: nenhum placeholder com saldo fictício poderá ser confundido com dados reais; seed sintética apenas em ambiente de desenvolvimento claramente identificado.
- **Aprovado:** direção neutra com azul-petróleo, temas claro/escuro desde S1-A,
  responsividade e componentes acessíveis/reutilizáveis. **Ainda abertos:** identidade
  final, catálogo de categorias e detalhes de microinterações. PWA instalável não
  entra na autorização desta fatia; categorias persistidas e compensações também não.
- Animações sutis e gamificação ficam fora do fluxo de dinheiro inicial; a navegação é desenhada para adicioná-las depois, sem reestruturar o app.

## 8. Primeiro entregável visual esperado do Codex

Após o merge do PR #2, entregar S1-A em branch/PR próprios: aplicação navegável
local com Panorama, Movimentações, Contas, Ajustes e fluxo demonstrativo de novo
lançamento; capturas das principais telas em desktop e celular; testes executados;
decisões de design e pendências. Não simular login/onboarding como autenticação real.

O aceite inclui componentes, navegação, temas, privacidade, responsividade, estados
e acessibilidade; build e testes web entram no CI sem retirar a regressão S0.
Capturas devem permitir avaliar hierarquia, legibilidade e acabamento visual, além
da correção técnica. A entrega documental do PR #2 não é um protótipo implementado.
Não criar infraestrutura remota, fazer merge automático ou avançar para S1-C sem nova autorização.
