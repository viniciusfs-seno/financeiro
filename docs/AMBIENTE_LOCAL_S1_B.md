# S1-B — ambiente exclusivamente local

**Manutenção de28/10/2026:** API local remapeada para15421, mantendo allowlist
exata127.0.0.1/localhost e recusando a porta antiga55421. Não reutilizar build
integrado anterior: recompilar pelo script protegido. Sessões anteriores podem
exigir novo login; não exportar ou editar tokens. Ver
[RELATORIO_PORTAS_LOCAIS.md](RELATORIO_PORTAS_LOCAIS.md).

Não criar/vincular projeto hospedado. Somente usuários `example.invalid` e valores
fictícios. O banco é descartável; não há importação bancária nem serviço pago.
Leia também [AMBIENTE_LOCAL_S0.md](AMBIENTE_LOCAL_S0.md) para runtime, portas e
versões fixadas. Node canônico 24.22.1 LTS, Supabase CLI 2.121.0 e SDK JS 2.117.3;
demais versões exatas no package.json/lockfile. Instalação: `npm ci --ignore-scripts`.

## Explorar o primeiro uso

```bash
npm run db:start
npm run db:reset
npm run local:user -- pessoa@example.invalid
npm run web:local
```

O reset tem guardas de container/projeto/porta e apaga apenas o banco local de
testes Financeiro. Não executar enquanto outro teste usa esse banco. A ferramenta
de usuário exige terminal interativo e senha fictícia com pelo menos 12 caracteres;
não passa a senha em argumento, não ecoa nem escreve credenciais em arquivo.
Não colocar senha em comandos, screenshots, tickets ou mensagens.

Abra `http://127.0.0.1:5173/entrar`, entre com o usuário criado e revise o primeiro
uso antes de confirmar. O saldo inicial é zero ou positivo; a data deve ser civil
válida e não futura no fuso escolhido. A operação cria espaço, membership, três
contas técnicas, uma conta manual e, se positivo, a abertura em uma transação.
Com zero, nenhum evento de valor zero é criado; a data de referência é auditável.
Espaço legado sem vínculo impede o onboarding e exige revisão, sem adoção automática.

Os scripts leem o status local em Node, validam destino `127.0.0.1:15421` e passam
ao Vite **somente URL/chave pública**. Não é necessário arquivo `.env` nem login
Supabase hospedado. A chave administrativa é usada apenas por fixtures Node.
Não executar `supabase link`, `db push` ou comandos remotos.

O config mantém `[auth].enable_signup=false`. Na CLI 2.121.0, a opção
`[auth.email].enable_signup=true` também liga o provedor de login por senha;
desativá-la impede o login dos usuários administrativos. O teste HTTP confirma
login permitido e `/signup` recusado. Redirects são exclusivamente locais nas
portas Vite 5173 e preview 4173. Rate limit de login 100/5min é para a suíte
descartável local, não uma recomendação de produção.

## Demonstração e builds

`npm run web:dev` e `/demo` funcionam sem Supabase. A demonstração não cria cliente
Auth nem faz requisições à API. Sem configuração válida, rotas conectadas mostram
instrução de ambiente, sem inventar sessão, conta ou saldo.

```bash
# Regressão demonstrativa, sem configuração conectada
npm run web:build
npm run web:e2e

# Build integrado: a configuração pública precisa existir durante o BUILD
npm run web:local:build
npm run web:e2e:auth
```

Instale os navegadores com `npx --no-install playwright install chromium webkit`
(Linux/CI: `--with-deps`). Não reutilizar preview de build antigo: as variáveis
Vite são incorporadas no build. O build local verifica que a configuração pública
está presente e a chave administrativa não está nos assets JS. A suíte Auth cria
usuários aleatórios por fixture; não requer usuário interativo anterior.

Não rodar duas suítes na porta 4173, nem E2E junto dos testes de concorrência do
banco no Windows. `npm run web:local:preview` serve manualmente o build integrado.
Encerre o servidor que iniciou com Ctrl+C antes da próxima suíte.

## Verificação e encerramento

```bash
npm run check
npm run test:sql
npm run test:db
npm run db:lint
npm run db:advisors
npm run web:typecheck
npm run web:test
# Executar depois os dois builds/E2E acima, em sequência.
npm run db:stop
```

`test:db` preserva fixtures postadas somente no banco descartável; o diário não
permite apagar histórico pela API. O próximo reset remove essa amostra local.
`db:stop` afeta somente esta stack; não encerre o runtime global de containers.

Somente a sessão SDK fica no sessionStorage desta aba, incluindo tokens sensíveis.
Não há proteção contra XSS nem garantia de limpeza se o navegador restaurar abas.
Use Sair antes de compartilhar o computador. Canais SDK distintos evitam troca
automática de identidade entre abas. Logout apaga estado local imediatamente e
tenta revogar a sessão com timeout; offline não garante revogação remota. Tokens
de acesso já emitidos podem continuar válidos até vencer. Não há logout global.

Traces, vídeos, screenshots automáticos de falha e storageState estão desativados
na suíte Auth. O CI publica somente capturas controladas sem credenciais
preenchidas; não anexar dumps de rede/sessionStorage, logs de Auth ou headers.
O relatório distingue testes executados de validação humana ainda pendente.
