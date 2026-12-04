# Homologação da primeira participante

A rodada local usa o projeto sintético `financeiro-s0-test`, com acesso via
loopback e dados `@example.invalid`. A restauração funciona em outro contêiner,
sem rede nem portas publicadas. A homologação HTTPS externa é uma etapa distinta.
Os critérios operacionais e o emissor hospedado estão em
[Liberação da primeira participante](S5_PRIMEIRA_PARTICIPANTE.md).

## Ensaio integrado de operação

1. Criar titular e visitante sintéticos. O visitante não obtém o panorama nem
   aceita o convite nominal do titular. O titular admite-se e acessa o panorama.
2. Suspender o piloto pelo comando administrativo versionado. A sessão da
   participante perde acesso financeiro, e o canal próprio de direitos continua
   disponível com reautenticação válida. Reabrir e comprovar que o panorama volta.
3. Capturar backup enquanto a participante e uma exportação ainda estão ativas.
   Revogar a exportação e a participação. Conferir que sessão antiga e nova
   continuam sem acesso financeiro e que a exportação revogada é recusada.
4. Capturar o overlay, restaurar a configuração inicial do harness e parar a
   origem preservando seu volume. Com a API da origem indisponível, restaurar
   somente dos artefatos já capturados e reaplicar o overlay duas vezes.
5. Conferir recusa do acesso financeiro e do download revogado na restauração,
   ausência de sessões reativadas e isolamento do destino. O ensaio termina com
   a origem parada. Os artefatos locais continuam sob o caminho protegido do
   harness. Isso exercita indisponibilidade da origem, não perda total do host.

Rodar na raiz do repositório com o Node canônico. O último comando para a stack
sintética do Financeiro. Usá-lo em uma janela exclusiva, após os testes web.

```sh
node scripts/local-db.mjs start
node scripts/local-web.mjs build
node scripts/m5-identity-local.mjs
npx --no-install playwright test --config apps/web/playwright.auth.config.ts apps/web/e2e-auth/privacy.spec.ts
node --test scripts/tests/pilot-source-off.test.mjs
```

### Resultado local · 30/11/2026

- Build conectado aprovado. O ensaio SMTP de captura entregou convite e
  recuperação localmente, recusou a senha antiga e negou acesso com JWTs
  emitidos antes da revogação. Zero mensagens externas.
- Privacidade no navegador: **8/8** em Chromium/WebKit. Inclui exportação sem
  cache financeiro, simulação de eliminação, saída do piloto e descarga expirada.
- Ensaio integrado: **1/1**. A suspensão preservou o canal próprio de direitos;
  retomar devolveu acesso à identidade ativa. A nova sessão após revogação não
  readmitiu a identidade. A origem ficou parada, a API indisponível e o destino
  isolado confirmou duas recusas, reaplicação idempotente e zero sessões reativadas.
  Ensaio inteiro em 29,4 s no equipamento local. O tempo não mede RTO operacional.

## Próximo bloco para o ambiente HTTPS

| Ordem | Entrega | Evidência para avançar |
| --- | --- | --- |
| 1 | Escolher projeto de hospedagem e backend separados para homologação, região, domínio de teste, caixa de e-mail controlada, responsáveis e teto de gasto. | Inventário dos serviços, credenciais distintas da operação futura, redirects HTTPS explícitos e cadastro fechado. |
| 2 | Usar o perfil separado de build e o fluxo de primeiro acesso implementado para homologação. Demonstrar convite nominal, confirmação de posse do e-mail, login, aceitação da admissão e onboarding no ambiente escolhido. | O fluxo já passou no navegador com Auth sintético local. Falta demonstrá-lo no projeto HTTPS esperado, com a caixa de teste verificada pelo provedor e a recusa sem convite. |
| 3 | Ensaiar e-mail no ambiente de homologação, recuperação de acesso, revogação, expiração, troca de senha, suporte e suspensão. | Caixa de teste sob controle da equipe, links restritos ao domínio esperado, conta não convidada negada e JWT antigo sem acesso após revogação. Revisar cada canal de backend que estiver habilitado. |
| 4 | Separar custódia de backup, chave e registro durável de revogações. Exercitar recuperação em outra máquina ou domínio de falha. | Recuperar com origem indisponível, validar o ponto mais recente de revogações e impedir reabertura com artefatos incompletos. Medir RPO/RTO operacional. |
| 5 | Executar o roteiro físico com contas sintéticas no ambiente HTTPS e concluir revisão de privacidade e segurança. | Registrar dispositivo, SO, navegador e SHA. Testar login, recuperação, teclado/leitor, PWA/offline, isolamento, exportação privada e suspensão. Aprovar retenção, direitos, suporte, incidentes e retorno seguro. |

O convite da primeira participante depende de B validado, aprovação nominal em C,
aviso de privacidade disponível e responsáveis de suporte e suspensão identificados.
O [contrato operacional](S5_CONTRATO_OPERACIONAL_PILOTO.md) detalha direitos,
retenção, recuperação e limites das provas locais.

## Perfil de homologação e primeiro acesso

O perfil padrão conserva loopback e `@example.invalid`. O comando abaixo injeta
somente configuração pública do harness, exige o preview em `127.0.0.1:4173` e
executa a jornada separada de convite e recuperação em Chromium e WebKit.

```sh
node scripts/local-db.mjs start
node scripts/local-db.mjs migrate
node scripts/local-web.mjs build-homologacao
npx --no-install playwright test --config apps/web/playwright.pilot.config.ts
node scripts/local-db.mjs stop
```

Para o futuro projeto HTTPS de homologação, configurar o build com
`VITE_FINANCEIRO_PROFILE=homologacao`, a origem HTTPS exata do frontend em
`VITE_FINANCEIRO_WEB_ORIGIN`, a origem canônica HTTPS do projeto Supabase em
`VITE_SUPABASE_URL` e somente a chave `sb_publishable_…` em
`VITE_SUPABASE_PUBLISHABLE_KEY`. O Vite recusa configuração inválida antes de
empacotar. O navegador também exige que a origem onde a aplicação abriu seja a
origem configurada. Servir as rotas do React Router pelo fallback para `index.html`,
incluindo `/entrar`, `/recuperar`, `/comecar` e `/app`.

A pessoa entra em uma conta previamente criada e verificada no ambiente de
homologação. A UI recebe o código individual em um campo mascarado, sem colocá-lo
em URL ou armazenamento. A admissão continua no servidor e o resultado confere
o acesso novamente. O fluxo de recuperação recebe um código enviado pelo
operador, usa uma sessão Auth efêmera separada e encerra essa sessão após alterar
a senha. A pessoa entra novamente; recuperar senha não reativa admissão. A UI
não cria contas nem dispara e-mails nesta etapa.

A migration acrescenta somente a consulta de confirmação de acesso para o novo
perfil. Ela exige um participante ativo e piloto habilitado, e aplica o gate
existente. Antes de publicar o ambiente, confirmar a configuração de Auth sem
cadastro público e provar que o hook está ativo no backend, inclusive em chamadas
HTTP diretas. O harness, deliberadamente, mantém a compatibilidade dos testes
legados quando o piloto está desabilitado; essa configuração não serve para um
backend exposto. A nova guarda impede a interface de abrir o panorama nessa
condição, mas não substitui o controle do servidor em cada chamada de dados.

Validação local do novo perfil: **2/2** em Chromium/WebKit. A jornada recusou
acesso com piloto desabilitado, recusou o código na outra conta, criou o espaço
na conta correta e recuperou a senha sem readmitir a identidade revogada. Não
foi observado armazenamento persistente da sessão de recuperação na aba. Um
build com origens HTTPS fictícias aceitou uma chave pública sintética e recusou
uma chave privilegiada antes de gerar assets. Nenhuma dessas provas conectou a
um fornecedor, validou entrega de e-mail externo ou usou dados reais.

No mesmo recorte, passaram 12/12 regressões do perfil local em Chromium/WebKit,
9/9 testes de componentes e configuração de Auth, e 22/22 testes de admissão,
controles administrativos e restore com 62 migrations. SQL lint, tipagem e lint
dirigido passaram. A prova nova do navegador está integrada ao CI de Auth.

### Prova HTTPS em duas origens locais

Com a stack sintética em execução, rodar:

```sh
node scripts/local-web.mjs build-homologacao-https
npx --no-install playwright test --config apps/web/playwright.pilot-https.config.ts
```

O preview serve a SPA em `https://127.0.0.1:4174`. Um proxy local separado
encaminha o Auth e as RPCs permitidas de `https://127.0.0.1:15424` ao harness.
O proxy exige a origem exata do preview, recusa as rotas administrativas e
impede cache de respostas. A configuração normal de homologação HTTPS continua
exigindo origens externas explícitas e uma chave publicável. O perfil TLS de
teste usa apenas os dois endereços locais fixos.

O certificado é criado com OpenSSL, fica em memória durante o processo e não
é instalado no sistema. A exceção de certificado se aplica somente ao contexto
Playwright desse ensaio. Em Chromium e WebKit, a jornada verifica o contexto
HTTPS e a resposta real de login da outra origem, além de exercitar convite,
onboarding e recuperação. Isso valida TLS e chamadas entre origens no laboratório.
Certificado público, domínio, entrega de e-mail real, infraestrutura e dispositivo
físico continuam pendentes no ambiente externo.
