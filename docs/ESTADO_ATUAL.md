# Estado atual — C1 da S1-C em revisão

**Referência: 15/10/2026.** S0 v0.2 aprovada em CI e incorporada à `main` pelo
PR #1; planejamento do PR #2 e S1-A do PR #3 incorporados pelo proprietário.
O proprietário incorporou os PRs #4 (documentação) e #5 (S1-B) à `main`,
respectivamente `f764bc2` e `03d7b88`, em 14/10/2026 no horário de São Paulo.
O PR #6 de contratos/plano S1-C foi incorporado pelo proprietário (`2ee8175`).
Exclusivamente C1 foi autorizada: SQL aditivo e testes na branch
`feat/s1-c1-base-sql`, criada da main atualizada. C2–C5 não autorizadas.
Não há implantação, projeto Supabase hospedado ou dados reais.

## Implementado

- S0 preservada: domínio `bigint`, datas civis, parcelas exatas, partidas
  balanceadas, diário imutável, idempotência, RLS por proprietário, saldo por corte.
  Nenhuma assinatura financeira ou migration anterior substituída.
- S1-A demonstrativa em `/demo/*`: quatro telas, novo lançamento simulado,
  filtros, detalhes, claro/escuro, privacidade e responsividade. Não chama API,
  não persiste dados financeiros nem altera a amostra.
- S1-B em `/entrar`, `/comecar`, `/app/*`: senha no Auth local, restauração da
  sessão por aba, saída, expiração e proteção de rotas. SDK fixado; apenas a
  sessão Auth utiliza sessionStorage, nenhum saldo ou rascunho do app.
- Migration aditiva S1-B: vínculo pessoal explícito e imutável, três contas
  técnicas identificadas/protegidas, onboarding atômico e idempotente. Abertura
  positiva usa a RPC S0; zero conserva data no pedido sem evento contábil.
- Serialização por identidade também no INSERT S0 de espaço; legado sem vínculo
  exige revisão explícita. Sem escolha automática por nome ou quantidade.
- Panorama/Contas conectados mínimos, recibo derivado do diário, saldo por dia
  civil do espaço, valores agregados transportados como texto e validados antes
  da renderização. Contas técnicas fora do dinheiro disponível; arquivadas
  permanecem no total dos ativos.
- Ajustes de sessão/preferências. Movimentações e novos lançamentos conectados
  indisponíveis até S1-C, com acesso separado à demonstração.
- Testes SQL/RLS/RPC/HTTP/concorrência, componentes e E2E locais; CI preserva
  `core`, `database`, `web` e adiciona `first-use`. Evidências efetivamente
  executadas, limites e aceite em [RELATORIO_S1_B.md](RELATORIO_S1_B.md).
- C1 na branch de revisão: categorias, trilha append-only e recibos com RLS,
  FKs de mesmo espaço, cinco RPCs mutantes atômicas e leitura invoker de recibo.
  Guarda diferida confere correspondência dos resultados; lock S1-C compartilhado
  com INSERT S0 sem alterar suas assinaturas. Sem seed ou UI nova.
- C1 validada em SQL/HTTP com A/B/anon, replay, CAS, arquivos concorrentes,
  transferências opostas, S0 direta nas duas ordens e rollback no COMMIT.
  Resultados reais e limites em [RELATORIO_S1_C1.md](RELATORIO_S1_C1.md).

## Reprodução e referências

- [Ambiente S1-B](AMBIENTE_LOCAL_S1_B.md): usuários fictícios, scripts sem segredo
  no frontend, builds distintos e testes integrados.
- [Contrato S1-B](S1_B_CONTRATO_ONBOARDING.md) e [plano aprovado](S1_B_PLANO_IMPLEMENTACAO.md).
- [Relatório S0](RELATORIO_S0.md), [ambiente S0](AMBIENTE_LOCAL_S0.md),
  [relatório S1-A](RELATORIO_S1_A.md), [plano S1](S1_PLANO_IMPLEMENTACAO.md)
  e [UX](S1_UX_E_DESIGN_SYSTEM.md).
- O [CI do PR #1](https://github.com/viniciusfs-seno/financeiro/actions/runs/38628525965)
  comprova a validação histórica S0; não é evidência de CI S1-B.
- O [CI final do PR #5](https://github.com/viniciusfs-seno/financeiro/actions/runs/38661647155)
  aprovou `core`, `database`, `web` e `first-use` no SHA `211b2b0`, antes do
  merge pelo proprietário. Resultados históricos não são reexecução nesta entrega.

## Planejado, não implementado — C2–C5 da S1-C

- [Contratos propostos](S1_C_CONTRATOS_FINANCEIROS.md): conta manual adicional,
  receita/despesa/transferência, recibos idempotentes, categorias e trilha externa
  ao diário, histórico/filtros/paginação com dinheiro textual e RLS.
- [Plano de execução](S1_C_PLANO_IMPLEMENTACAO.md): etapas pequenas, UX,
  matriz de testes, critérios de aceite e decisões antes de programar.
- Modelo e escritas C1 existem na branch de revisão; não equivalem a entrega da
  S1-C inteira. Faltam UI, leituras paginadas, histórico/detalhe, recuperação no
  navegador e E2E S1-C. S0/S1-B preservadas; nenhum merge automático.

## Não implementado / não autorizado

- C2–C5 e S1-D/E: fluxos conectados novos, gestão de categorias na UI,
  histórico completo, compensação e resumos por período. Contrato de compensação requer
  aprovação específica antes da S1-D.
- OAuth Google, cadastro público, recuperação por e-mail, PWA offline,
  sincronização entre dispositivos e operação com dados reais.
- Importadores, faturas/calendário completos, recorrências, planejamento e XP.
- Exportação/exclusão, backup/restauração operacional e beta.
- Projeto hospedado, serviços pagos, deploy e merge automático.

**S0/S1-B não equivalem a M0 completo nem autorizam uso financeiro real.**
O checkpoint é a revisão da C1; não avançar para C2 sem aprovação específica.
Leitor de tela humano e aparelhos físicos permanecem sem validação registrada.
