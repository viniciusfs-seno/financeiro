# Pós-M5 — janela temporal da fixture Auth/Central

## Referência e limite da conclusão

Investigação local de 11/11/2026 (America/Fortaleza), base
`72b4f5b0c79324115e2ab04c4806bc2c9d074c52`, branch
`fix/central-auth-cutoff-date`. O [CI do PR26](https://github.com/viniciusfs-seno/financeiro/actions/runs/43123297988)
falhou em Chromium após reabrir dispensa: a consulta sem parâmetros retornou
zero itens onde o teste esperava um. Auth213/214; demais jobs aprovados.
O PR26 documental e seu HEAD1df3445 foram preservados.

**Defeito de fixture demonstrado:** expectativa de existência da obrigação
consultava uma janela móvel. A obrigação pode continuar íntegra fora de `items`.
O teste histórico atravessou a meia-noite UTC; o vencimento efetivo daquela
execução não foi registrado. A reprodução comprova o mecanismo e a fragilidade,
mas não recupera retrospectivamente esse dado ausente do CI.

Não foi demonstrado defeito de produto, SQL ou integridade financeira. C06
é outro incidente, permanece inconclusivo na [issue25](https://github.com/viniciusfs-seno/financeiro/issues/25).
Nenhum desses resultados locais equivale a aprovação remota deste patch.

## Contrato e reprodução

Conforme [interfaces da Central](CENTRAL_CONTAS_INTERFACES.md), os limites da
consulta são inclusivos; o padrão começa no dia financeiro corrente e termina
89 dias depois. `items` exclui vencimentos anteriores ao início; pendência fora
da janela é sinalizada em `coverage.overdue_outside`. Consulta por identidade
não confunde esse recorte com exclusão da obrigação.

PostgreSQL real protegido, 61 migrations existentes, sem reset ou novas migrations.
Quatro casos civis controlados incluem fevereiro bissexto, virada de mês e ano.
Criação, confirmação de D, dispensa, reabertura e reagendamento usam RPCs públicas.
A mesma obrigação aparece na janela que contém o vencimento e não aparece na
janela iniciada depois dele; consulta padrão é confrontada com seu próprio contexto.
Diário, linhas, obrigação, eventos, recibos e manifestos não mudam nas leituras.

O controle Auth com vencimento anterior precisou de intervalo explícito na UI
para abrir o detalhe. Mantida a sequência financeira e a consulta RPC original
sem parâmetros, reproduziu o mesmo assert: esperado1, recebido0. A correção
passa no mesmo cenário sem mudar o relógio, produto ou regras financeiras.

## Correção e regressões

- `central.spec.ts`: vencimento e janela UI explícitos, ancorados no dia da fixture;
  ambas as consultas da jornada usam o mesmo intervalo inclusivo de 90 dias.
  Reagendamento permanece dentro dele. Valores e asserts financeiros preservados.
- A jornada também roda com dia-base anterior ao corrente: prova a exclusão
  correta na consulta padrão e a presença na janela explícita após reabrir.
- Dois testes vizinhos, de D na prévia e identidades coincidentes, tinham a mesma
  consulta móvel para fatos de data fixa; receberam o mesmo ajuste local.
  São os demais usos não negativos de `get_personal_payables({})` encontrados
  em Auth. Não se afirma ausência universal de outras dependências temporais.
- `central-cutoff-date.test.mjs`: quatro provas PostgreSQL, consulta por ID,
  limites inclusivos, cobertura, reabertura/reagendamento e ausência de escritas.

## Evidências locais e procedência

Fontes de testes validadas e incorporadas em
`9cadaec3d86f4b6831ae465498d2ba39c3af991a`; fechamento documental posterior
não muda essas fontes. Node canônico24.22.1; nenhum Auth integral executado.

|Etapa|Resultado observado|
|---|---|
|Controle inicial com vencimento anterior e UI padrão|Falhou ao abrir detalhe fora da janela; não reproduzia ainda o assert histórico|
|Controle com UI explícita e RPC original|1 falha esperada Chromium no assert pós-reabertura,12.7s|
|Ajuste intermediário inválido de snapshot|4/8 passaram;4 recusas404/PGRST202 por argumento não aceito. Argumento removido; contrato original preservado|
|PostgreSQL final|4/4,6.365s; casos A/B/C e leituras sem escrita|
|Auth final dirigido|8/8 em1.8min:4Chromium e4WebKit, sem skips/retries|
|Tipagem web, lint dos dois testes, build conectado e verificação do bundle|Aprovados; aviso não bloqueante de timing do Vite e NO_COLOR/FORCE_COLOR no runner local|
|Integridade|61migrations e64capturas históricas preservadas;sem produto/writer/workflow alterado|

Comandos: `node --test supabase/tests/central-cutoff-date.test.mjs`;
Playwright com config `apps/web/playwright.auth.config.ts`, arquivo
`apps/web/e2e-auth/central.spec.ts`, grep
`unique payable|explicit D is shown|equal descriptions`, ambos projetos e worker único;
`tsc --noEmit -p apps/web/tsconfig.json`; ESLint dos dois testes; build via
`scripts/local-web.mjs build` e verificação `scripts/check-local-bundle.mjs`.
Execução pelo Node canônico e RTK. Dados/datas/intervalos sintéticos detalhados
ficam apenas no relatório local ignorado, sem credenciais ou IDs de negócio.

## Encaminhamento e limites

Recomenda-se PR corretivo separado, mediante autorização, antes de concluir
o PR26. Nenhum push, PR, merge, rerun remoto, serviço externo ou alteração do
PR26 foi executado nesta investigação. Não foram adicionados timeout, sleep,
retry, skip, interceptação de relógio ou mocks financeiros. Nenhum componente
de produto mudou, portanto não se repetiu sua suíte nem Core/Database integrais.

Gates B/C seguem bloqueados; publicação e merge continuam dependentes de
autorizações próprias. Persistem os limites históricos WebKit/AT/escala e as
restrições de eliminação, restore com falha fechada, piloto e dados reais.
