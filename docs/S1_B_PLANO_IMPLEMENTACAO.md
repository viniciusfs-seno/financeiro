# S1-B — Plano detalhado v0.1 aprovado

Checkpoint posterior: PRs #4/#5 incorporados pelo proprietário à `main`,
merge `03d7b88`. Este plano conserva o histórico da S1-B; o planejamento atual
é [S1-C](S1_C_PLANO_IMPLEMENTACAO.md), ainda sem autorização de implementação.

**Data:** 14/10/2026. **Atualização: contrato e implementação exclusivamente local
aprovados expressamente pelo proprietário.** S1-A incorporada à `main` pelo PR #3.
S1-B implementada em `feat/s1-b-primeiro-uso`; evidências efetivas em
[RELATORIO_S1_B.md](RELATORIO_S1_B.md). O texto abaixo preserva o planejamento aprovado;
as etapas e a matriz são requisitos, não prova de execução. Preservar o [plano S1](S1_PLANO_IMPLEMENTACAO.md)
e as [regras S0](DECISOES_S0.md).

## 1. Resultado esperado e limite da fatia

Uma pessoa fictícia entra com senha no Supabase local, confirma seu espaço e a
primeira conta manual, consulta o saldo e retoma a sessão sem duplicar a abertura.
Não são dados bancários reais: a palavra "conectado" significa apenas banco de
desenvolvimento local. Não criar projeto hospedado, OAuth Google, deploy ou serviço pago.

Não entram receitas/despesas/transferências reais, categorias, compensações,
cadastro/arquivamento de contas adicionais, importadores, XP, PWA offline ou beta.
As operações financeiras seguintes permanecem em S1-C/D. Não alterar a semântica
ou assinatura das RPCs S0 nem as migrations existentes.

## 2. Organização proposta após aprovação

Partir da `main` atualizada em `feat/s1-b-primeiro-uso`. Preferir commits pequenos
na ordem abaixo; se o volume exigir dividir PRs, submeter a divisão, sem publicar
contratos incompletos para consumo da UI.

| Etapa | Alteração futura | Evidência exigida |
| --- | --- | --- |
| B1 — contrato e banco | Migration incremental com vínculos, contas técnicas, guardas e RPC atômica/contexto | SQL/RLS/RPC, falha em cada estágio, rollback e concorrência; S0 integral |
| B2 — leitura exata | RPC invoker de snapshot por data civil do espaço, dinheiro como texto | HTTP real além de MAX_SAFE_INTEGER, corte/fuso e conta arquivada |
| B3 — Auth local | SDK fixado, configuração local, sessão, entrar/sair e proteção de rotas | A/B em contextos separados, refresh/reload, falha/expiração, nenhum segredo no bundle |
| B4 — primeiro uso | Formulário, revisão, UUID estável, recuperação e bloqueio de legado | Abrir com R$ 1.000; receita não é criada; zero sem evento; timeout/retry sem duplicação |
| B5 — leitura conectada | Adaptar os componentes existentes ao snapshot, separar demonstração e modo local | Fixtures nunca aparecem como fallback de erro ou sessão; saldos derivados corretos |
| B6 — entrega | E2E integrado ao Supabase local no CI, capturas e relatório | Checks S0 + web existentes preservados, novos cenários aprovados e stack encerrada |

Na entrega documental original, não era autorizado instalar SDK/dependências nem modificar CI, config,
aplicação, testes executáveis ou banco. Fixar versões e atualizar lockfile apenas
na implementação aprovada, após conferir documentação e compatibilidade vigentes.
Avaliar TanStack Query e formulários sem instalá-los apenas por constarem no plano.

## 3. Autenticação proposta

- Usar `signInWithPassword`, `onAuthStateChange`, refresh e sign-out do SDK.
  Criar usuários sintéticos de teste por ferramenta local; não oferecer cadastro
  público, recuperação por e-mail real ou conta de provedor nesta fatia.
- URL permitida apenas `http://127.0.0.1:55421` ou `http://localhost:55421`;
  validar URL completa/origem, não sufixo ou substring. Falhar fechado para URL
  externa. Não confiar só na validação de UI como controle de autorização.
- Proposta: sessão do SDK em `sessionStorage`, para sobreviver a reload da aba;
  sem implementar "lembrar-me". A restauração de abas/sessões depende do navegador;
  não prometer eliminação de tokens em todo reinício. `persistSession` e storage explicitamente
  configurados, pois o padrão do SDK usa localStorage. Token de sessão é sensível;
  armazenamento em SPA não oferece proteção contra XSS. Não guardar senha, dados
  financeiros, rascunhos ou chaves de operações nesse storage.
- Essa escolha não oferece sincronização automática de logout entre abas ou
  revogação instantânea de access token já emitido; não prometer tais garantias.
  Na própria aba, limpar imediatamente memória/cache e rascunhos no logout,
  expiração ou troca de usuário. Tratar falha de refresh com retorno ao login.
- `VITE_*` é público. Só URL e chave publicável/anon local no frontend; service
  role, senha PostgreSQL e credenciais de fixture ficam em processos de teste.
  Ignorar arquivos locais de ambiente; exemplo futuro sem tokens preenchidos.
- Estado inicial `resolving_session` evita piscar dados de outro usuário. Consultas
  usam chave de cache por identidade/espaço e descartam respostas antigas após
  troca de sessão. Não persistir cache financeiro ou `storageState` com tokens
  em artefatos, git, traces de login ou logs.
- Na base S1-A, `supabase/config.toml` usava `site_url` e redirects na porta 3000.
  B3 alinhou somente URLs locais às portas Vite 5173 e preview 4173,
  sem OAuth, SMTP externo ou cadastro hospedado.
- Config implementado: `auth.enable_signup=false`; `auth.email.enable_signup=true`
  mantém o provedor de senha ativo na CLI 2.121.0 (a opção de e-mail também controla
  login, apesar do nome). Fixtures usam criação administrativa local.
  Testar cadastro de cliente negado e criação administrativa de A/B preservada.
  Não confundir ausência de tela de cadastro com bloqueio do endpoint.

## 4. Rotas, estados e separação dos dados

| Rota/estado proposto | Comportamento |
| --- | --- |
| `/entrar` | Login real exclusivamente local; erro genérico, sem revelar existência de e-mail |
| `/comecar` | Sessão válida + `not_started`; conta manual, nome de espaço, fuso, valor/data; revisão antes de confirmar |
| `/app/*` | Sessão e contexto resolvidos; sem fixtures estáticas misturadas |
| `/demo/*` | Experiência S1-A isolada e permanentemente rotulada; não chama API nem compartilha cache/drafts com `/app` |
| Legado/integridade | Tela explicativa sem CTA que crie outro espaço; não fazer reparo automático |
| Sessão vencida / rede | Bloquear confirmação, distinguir erro de vazio e consultar contexto após reautenticar |

**Recorte recomendado para aprovação:** Panorama conectado mostra saldo dos ativos
e data de corte; Contas mostra ativos da resposta; Ajustes mostra sessão/sair e
preferências visuais. Não preencher receitas/despesas/histórico com zeros fictícios.
Movimentações e Novo lançamento reais ficam explicitamente indisponíveis na sessão
conectada até S1-C, com acesso separado à demonstração. A abertura confirmada tem
comprovante mínimo com ID/data e consulta posterior pelo diário, nunca um saldo
inventado a partir do pedido. O histórico completo e resumo por período seguem
as fases C/E; não alegar "sem movimentos" sem consultar dados existentes.

Manter tokens, temas, privacidade e padrões acessíveis S1-A. Login/onboarding são
formulários responsivos com foco, erros associados, estado de envio e confirmação.
Abortar/voltar antes da confirmação não grava espaço ou contas. Dados e UUID ficam
somente em memória; recarregar descarta um rascunho não confirmado.
Depois de resposta incerta, não permitir novo pedido sem reconciliar o contexto.
Não oferecer entrada com saldo negativo nem data futura nesta fatia.

## 5. Matriz de testes aprovada — execução no relatório S1-B

| Grupo | Casos e resultado obrigatório |
| --- | --- |
| Atomicidade | Falhar após espaço, membership, cada conta, mapeamento e abertura; nenhum bootstrap parcial confirmado; conferir também no commit |
| Idempotência | Mesma chave/pedido → mesmos IDs; conteúdo divergente → conflito; UUID distinto após conclusão → nenhum novo lançamento; retry após rename/archive recupera sucesso |
| Concorrência | Sessões do mesmo usuário, mesma chave e chaves distintas; rollback do vencedor; disputa RPC × INSERT S0 direto; A e B independentes |
| RLS/grants | SELECT/INSERT/UPDATE/DELETE nas novas tabelas com A/B/anon; token ausente/expirado; IDs falsificados; EXECUTE privado negado; sem bloqueio de B por pedido inválido de A |
| Contas técnicas | Três finalidades estáveis, mesmo espaço/tipo; impedir troca de mapping, rename/archive/delete direto; não confundir ativo com conta técnica nem inferir por nome |
| Legado | Zero/um/vários espaços sem bootstrap; recusa sem alterações; vínculo completo + espaço extra continua explícito; corrupção de referência falha fechada |
| Dinheiro e datas | R$ 1.000 → saldo R$ 1.000 e nenhuma linha income; zero → sem evento; negativo/futuro/limite inválidos recusados; corte anterior exclui abertura; fuso e virada de dia |
| Transporte HTTP | Agregado sintético maior que MAX_SAFE_INTEGER volta como string exata antes de JSON.parse; SQL e UI coincidem sem Number monetário |
| Auth/cache | Login, logout, reload e refresh; A → B não exibe snapshot/rascunho/cache de A; senha/tokens/admin ausentes de logs/bundle/artefatos |
| Recuperação E2E | Cortar resposta após commit e repetir; reiniciar aba e consultar contexto; clique duplo; expiração antes/depois da confirmação; erro não se torna dado fictício |
| UX | Teclado, leitores automatizados, axe, privacidade, claro/escuro e cinco viewports S1-A; manter avaliação humana pendente onde não executada |

Usar duas identidades `example.invalid` em browser contexts independentes mais anon.
Provisionamento administrativo só em fixture Node; nunca injetar chave privilegiada
na página. Não gravar estado autenticado do Playwright no repositório ou artefatos.
No projeto E2E integrado, desativar trace e vídeo automáticos e não anexar dumps
de rede/storage. Capturas controladas não incluem credenciais preenchidas.
Não salvar Authorization, senha ou tokens, mesmo com usuários fictícios.

Executar S0 original e novos testes sem relaxar limites para obter resultado verde.
No Windows, não executar rodadas E2E em paralelo na mesma porta nem disputar a
regressão de concorrência com testes pesados de browser. Em CI, jobs isolados podem
rodar paralelamente. Não resetar um banco enquanto outro teste o utiliza.

## 6. Aceite objetivo para encerramento da S1-B

1. Sem sessão não há acesso conectado; banco impede leitura/escrita cruzada A/B/anon.
2. Onboarding confirma tudo ou nada e cria apenas um vínculo pessoal por identidade.
3. Abrir R$ 1.000 gera saldo R$ 1.000, patrimônio inicial e **nenhuma receita**;
   zero preserva referência sem cabeçalho/linhas de valor zero.
4. Reentrada, reload, duas abas/dispositivos, clique duplo e perda de resposta não
   criam outra abertura; legado não é adotado nem corrigido silenciosamente.
5. Contas técnicas permanecem identificadas/protegidas e ocultas como contas bancárias.
6. Dinheiro HTTP/SQL/UI coincide exatamente, inclusive agregados; saldo usa corte
   inclusivo no dia do espaço e não a view acumulada rotulada "hoje".
7. Sessão conectada não apresenta fixtures; nenhum payload financeiro persiste no
   browser. Somente sessão Auth local usa o storage explicitamente aprovado.
8. S0 + novos SQL/RLS/RPC/HTTP + web/E2E passam; advisors revisados por assinatura,
   com justificativa explícita para qualquer nova exceção. Relatório e capturas reais.
9. Sem serviços pagos, projetos hospedados, merge automático ou avanço para S1-C.

## 7. Aprovações recebidas antes de programar

Além das seis decisões do contrato, o proprietário confirmou:

- Sessão limitada à aba via sessionStorage, sem persistência financeira/lembrar-me.
- Separação `/demo/*` e `/app/*`, com leitura conectada mínima e escrita ordinária
  somente em S1-C; escopo reduzido de primeiro uso, sem fingir que S1 inteira existe.
- Provisão de usuários fictícios por fixture local, sem tela de cadastro público
  e com signup do cliente desabilitado na configuração local futura.
- Permissão futura para instalar SDK com versão fixa, criar/aplicar migrations
  incrementais somente no ambiente descartável local e adaptar o CI para os novos E2E.

A aprovação documental sozinha não iniciou código ou banco. A autorização expressa
posterior permitiu a implementação local nesta branch, limitada à S1-B.

## 8. Histórico: verificação da entrega documental original

- Base: `main` no merge `2bf63d7`; branch `docs/s1-b-contrato-onboarding`.
- `npm run check` aprovado: lint, tipagem do domínio e 11/11 testes existentes.
- `git diff --check` aprovado e 32 links locais verificados, sem destinos ausentes.
- Somente Markdown alterado. Aplicação, dependências, CI, testes executáveis,
  scripts e migrations existentes preservados; nenhuma migration S1-B criada/aplicada.
- Nenhum comando local de banco executado. SQL/RLS/HTTP/E2E não reexecutados
  localmente nesta etapa documental; a matriz S1-B acima é trabalho futuro.
- O workflow existente poderá executar a regressão em containers descartáveis
  no CI do PR; isso não implementa nem aplica o contrato S1-B proposto.

## Referências oficiais

Consultadas em 14/10/2026:
[sessões e persistência SDK](https://supabase.com/docs/reference/javascript/auth),
[eventos de sessão](https://supabase.com/docs/reference/javascript/auth-onauthstatechange),
[funções/segurança](https://supabase.com/docs/guides/database/functions).
