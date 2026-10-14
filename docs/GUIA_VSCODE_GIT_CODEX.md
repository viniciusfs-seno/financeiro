# Preparando o Financeiro no VS Code, GitHub e Codex (Windows)

Este pacote foi feito para você **não precisar mesclar dois ZIPs manualmente**. Toda a documentação, o código-base e os testes foram reunidos na pasta `financeiro/`.

## 1. Extrair e abrir

1. Baixe `Financeiro_Repositorio_Completo_v0.1.zip`.
2. No Explorador do Windows, clique com o botão direito > **Extrair Tudo…**, de preferência para `C:\Projetos` (ou outra pasta sua). O resultado deve ser `C:\Projetos\financeiro\`.
3. Abra o VS Code > **File / Arquivo > Open Folder / Abrir Pasta…** > selecione a pasta `financeiro` (**não** a pasta que contém o ZIP).
4. No Explorer lateral do VS Code, confira que `README.md`, `AGENTS.md`, `package.json`, `docs/`, `packages/` e `supabase/` aparecem juntos na raiz.
5. Leia `README.md` e `docs/ESTADO_ATUAL.md`.

## 2. Ferramentas e testes iniciais

Instale o **Git for Windows** e o **Node.js >= 22.16**. Feche e reabra o VS Code após instalar para atualizar o PATH.

Abra **Terminal > New Terminal / Novo Terminal** (PowerShell) e execute:

```powershell
git --version
node --version
npm --version
npm ci --ignore-scripts
npm test
```

Resultado esperado em S0: **8 testes passando**. Se o `npm ci` não tiver acesso à rede, o lockfile inicial só referencia um workspace local e pode funcionar offline. Ainda não existe app web; não tente rodar `npm run web:dev`.

`npm run typecheck:domain` só funcionará se um `tsc` >=5.8 já estiver instalado no PATH. Codex deve fixar TypeScript como devDependency em etapa própria; não considere o comando requisito da máquina limpa nessa fase.

## 3. Versionar localmente no Git e publicar privado no GitHub

### Método fácil: pela interface do VS Code

1. No menu esquerdo, abra **Source Control / Controle de Código-Fonte** (`Ctrl+Shift+G`).
2. Clique **Initialize Repository / Inicializar Repositório** (se ainda não estiver inicializado).
3. Confira a lista de alterações e se `.env`, `node_modules/`, extratos bancários e segredos **não** aparecem.
4. Marque tudo para stage (`+`), use a mensagem `chore: importar especificacao v1 e fundacao S0` e clique **Commit**.
5. Abra `Ctrl+Shift+P` e execute **Git: Publish to GitHub** (ou a opção **Publish Branch/Publish to GitHub** no painel, conforme a versão).
6. Entre na conta GitHub quando solicitado, escolha um nome como `financeiro` e selecione **Private / Privado**.
7. Confira no navegador o repositório e certifique-se de que ele contém a pasta `docs/`, `AGENTS.md`, `packages/domain` e `supabase/`.

### Alternativa: via terminal (sem criar o repo online automaticamente)

```powershell
git init
git branch -M main
git status
git add .
git diff --cached --stat
git commit -m "chore: importar especificacao v1 e fundacao S0"
```

Depois, crie um repositório **privado e vazio** no GitHub (sem README/gitignore/license extras) e conecte-o substituindo a URL abaixo pela verdadeira:

```powershell
git remote add origin https://github.com/SEU-USUARIO/financeiro.git
git push -u origin main
```

Se usar o método visual de publicar, **não** é necessário repetir `git remote add origin`. Antes do primeiro commit, se o Git pedir identidade:

```powershell
git config --global user.name "Seu Nome"
git config --global user.email "seu-email-do-github@example.com"
```

Não cole senhas ou tokens de GitHub no terminal sem entender onde serão armazenados; prefira a autenticação interativa do VS Code/Git Credential Manager.

## 4. Usar o Codex no VS Code

1. Abra **Extensions / Extensões** (`Ctrl+Shift+X`).
2. Procure a extensão **Codex — OpenAI** (publisher OpenAI). No Marketplace, o ID é `OpenAI.chatgpt`.
3. Instale e abra o painel do Codex. Faça login com sua conta ChatGPT quando solicitado.
4. Mantenha **a pasta `financeiro/` aberta como workspace**. Assim, o agente encontra `AGENTS.md` na raiz e a documentação oficial em `docs/specs/`.
5. Comece pela mensagem de `docs/PRIMEIRA_MENSAGEM_CODEX.md`. Peça **plano e auditoria antes de mexer no banco**.
6. Revise o diff de cada mudança, execute os testes e faça commits pequenos após cada checkpoint.

A extensão permite trabalhar no projeto aberto; o Codex também pode operar em fluxos de nuvem dependendo da conta e do cliente. Você não precisa de chave de API para começar quando faz login com ChatGPT no cliente suportado.

## 5. Rotina de desenvolvimento sugerida

- Abra issue/tarefa e indique marco do roadmap (`S0`, `S1`, etc.).
- Peça ao Codex para consultar `AGENTS.md`, PRD, arquitetura e critérios de aceite.
- Uma entrega por vez: testes + documentação + commit.
- Desenvolva em branches (`feat/...`, `fix/...`, `chore/...`) se houver mudanças significativas; evite push forçado em `main`.
- Não usar dados bancários reais em testes, nem executar migrations em produção por padrão.

## 6. Se algo der errado

- **`git` / `node` não reconhecido:** instale Git/Node e reabra o VS Code.
- **`npm run web:dev` falha:** esperado; o frontend ainda não foi implementado.
- **`tsc` não reconhecido:** previsto na S0 limpa; TypeScript ainda não é dependência travada no projeto.
- **Sem login Google / Supabase:** esperado; não foram configurados.
- **Git diz `remote origin already exists`:** provavelmente você já publicou pelo VS Code; use `git remote -v` antes de adicionar outra origem.
- **Codex começa implementação de gamificação ou dashboards completos:** direcione-o para `docs/ESTADO_ATUAL.md` e roadmap; a prioridade é concluir os testes SQL/RLS S0.
