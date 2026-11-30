# Homologação da primeira participante

A rodada local usa o projeto sintético `financeiro-s0-test`, com acesso via
loopback e dados `@example.invalid`. A restauração funciona em outro contêiner,
sem rede nem portas publicadas. A homologação HTTPS externa é uma etapa distinta.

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
| 2 | Criar um perfil de build explícito para o piloto e um fluxo de primeiro acesso no navegador. O perfil de teste local continua aceitando somente loopback e identidades fictícias. No piloto, usar convite nominal, confirmação de posse do e-mail, login, aceitação da admissão e onboarding. | Build de homologação aponta exclusivamente para o projeto esperado. A configuração atual impõe loopback e `@example.invalid`, e a aceitação de convite hoje foi exercitada via RPC/harness. Demonstrar o fluxo completo HTTPS e a recusa sem convite antes de testar com participante real. |
| 3 | Ensaiar e-mail no ambiente de homologação, recuperação de acesso, revogação, expiração, troca de senha, suporte e suspensão. | Caixa de teste sob controle da equipe, links restritos ao domínio esperado, conta não convidada negada e JWT antigo sem acesso após revogação. Revisar cada canal de backend que estiver habilitado. |
| 4 | Separar custódia de backup, chave e registro durável de revogações. Exercitar recuperação em outra máquina ou domínio de falha. | Recuperar com origem indisponível, validar o ponto mais recente de revogações e impedir reabertura com artefatos incompletos. Medir RPO/RTO operacional. |
| 5 | Executar o roteiro físico com contas sintéticas no ambiente HTTPS e concluir revisão de privacidade e segurança. | Registrar dispositivo, SO, navegador e SHA. Testar login, recuperação, teclado/leitor, PWA/offline, isolamento, exportação privada e suspensão. Aprovar retenção, direitos, suporte, incidentes e retorno seguro. |

O convite da primeira participante depende de B validado, aprovação nominal em C,
aviso de privacidade disponível e responsáveis de suporte e suspensão identificados.
O [contrato operacional](S5_CONTRATO_OPERACIONAL_PILOTO.md) detalha direitos,
retenção, recuperação e limites das provas locais.
