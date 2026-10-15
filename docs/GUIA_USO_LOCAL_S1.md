# Usar a S1 local com dados fictícios

Siga primeiro [AMBIENTE_LOCAL_S1_B.md](AMBIENTE_LOCAL_S1_B.md), com as versões
fixadas no repositório. Não vincule um projeto hospedado. O banco descartável é
`financeiro-s0-test`; `db:reset` apaga somente esse ambiente de testes.

```sh
npm ci --ignore-scripts
npm run db:start
npm run db:reset
npm run local:user -- pessoa@example.invalid
npm run web:local
```

O comando de usuário exige terminal interativo; escolha uma senha fictícia na
entrada oculta. Use somente essa identidade local. Não copie credenciais para
issues, capturas ou commits. `/entrar` e `/app/*` usam o banco local;
`/demo/*` continua separado, sem gravação e sem chamadas de API.

1. Entre e conclua o primeiro uso: nome do espaço, fuso, conta e abertura.
   Abertura de R$ 1.000 não é receita. Abertura zero não cria fato de valor zero.
2. Em Contas, adicione uma segunda conta com abertura zero para testar transferências.
3. Em Novo lançamento, escolha despesa, receita ou transferência, informe valor,
   conta e data até a referência do banco. Categoria é opcional. Revise antes de
   confirmar. R$ 35 de despesa deixam R$ 965; transferir R$ 100 conserva o total.
4. Em Movimentações, filtre datas, natureza, conta, categoria, não classificados
   ou descrição literal. Carregue outras páginas sem somar seus valores como saldo.
   O detalhe mostra origem, identificadores e todas as partidas contábeis.
5. Ajustes → Gerenciar categorias permite criar e arquivar categorias de receita
   ou despesa. Não há catálogo semeado automaticamente. Arquivar preserva a trilha.
   Alterar categoria no detalhe exige motivo e revisão; conflito entre abas exige
   fechar, consultar novamente e preparar uma nova alteração.
6. Corrigir registro preserva o original e cria sua inversão exata na data original.
   Isso recalcula os saldos históricos. Informe motivo e, opcionalmente, substituto
   na mesma transação. Não use correção para registrar reembolso real posterior.
   Abertura substituta mantém o mesmo ativo; zero significa sem novo evento.
7. Panorama distingue saldo atual do resumo do período consultado. Receitas e
   despesas à vista são líquidas das respectivas correções. Aberturas e
   transferências não são renda ou consumo. Não existe projeção de obrigações.

Se o envio perder a resposta, use **Verificar e tentar novamente**: o mesmo UUID
e conteúdo são reenviados. Um recibo consultado isoladamente não confirma que o
conteúdo é igual. Conflito de idempotência exige conferir os registros. Se a
gravação foi confirmada e só a leitura falhou, **Atualizar informações** repete
somente a consulta. Recarregar ou fechar durante o envio não garante cancelamento;
consulte o histórico antes de preparar outro pedido.

Valores, filtros, pedidos e rascunhos permanecem em memória; somente a sessão Auth
usa `sessionStorage` por aba. Privacidade visual e tema reutilizam a fundação S1-A.
Isso não habilita operação offline nem uso com dados reais.

Para encerrar somente o ambiente descartável do projeto:

```sh
npm run db:stop
```

Capturas e limites da validação estão em [RELATORIO_S1.md](RELATORIO_S1.md).
