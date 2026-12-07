# Revisão de experiência: simplicidade, termos, personalização e visual

06/12/2026. Relatório para o proprietário escolher o que entra.

**Estado:** o proprietário pediu para aplicar as recomendações. Já estão feitos:

- o item 1B;
- a tabela de termos do item 2;
- o seletor de conta do item 6.

Os itens 1 a 5 foram respondidos pelo proprietário e feitos. O que entrou está na seção 0; o item 6 (visual) segue como sugestão.

## 0. Já corrigido nesta entrega

- Os diálogos de lançamento e de conta mostravam "AMBIENTE LOCAL" e "Somente dados fictícios" também no piloto publicado. Os textos foram retirados. Cartões dizia "Somente dados fictícios" e agora diz "sem conexão com o banco".
- Categorias: sugestões prontas, renomear e reativar.
- Aviso de lançamento parecido.
- Permissões extras do Muse.
- Menu com sete áreas; "Todo mês" e "Uma vez" viraram abas de "Contas a pagar"; termos simplificados (itens 1 e 2).
- Lançamento rápido no Início: valor, descrição, categoria e conta, revisado no mesmo diálogo de sempre. A conta sugerida é a do último lançamento, lida do banco; nada fica guardado no navegador (item 3).
- Valores sem vírgula: os campos de dinheiro do app formatam sozinhos com dois dígitos de centavos ("4510" vira "45,10"). Esses campos não aceitam sinal negativo.
- Emoji opcional por categoria e escolha das áreas que aparecem no menu, salvos nas preferências no banco (item 4).
- Com "Mostrar apoio visual" ligado em Ajustes (ligado por padrão para quem ainda não salvou preferências): dias seguidos registrando, resumo do mês passado, primeiros passos e marcos de 25/50/75% das metas. Sem pontos, ranking ou punição; some no modo discreto (item 5).

## 1. Menos lugares para a mesma coisa

Hoje o menu tem 9 áreas, além de "Lançar": Panorama, Movimentações, Contas, Cartões, Recorrências, Vencimentos, Contas avulsas, Planejamento e Ajustes. Três delas tratam de "contas a pagar":

- Recorrências;
- Vencimentos;
- Contas avulsas.

Quem só quer saber "o que vence esta semana" precisa entender a diferença entre elas.

| Opção | O que muda | Esforço |
| --- | --- | --- |
| 1A | Juntar Recorrências, Vencimentos e Contas avulsas em **Contas a pagar**, com abas "Próximas", "Todo mês" e "Uma vez". Os contratos e as RPCs não mudam; só a navegação. | Médio |
| 1B | Manter as áreas, mas esconder Recorrências e Contas avulsas atrás de Vencimentos, com o botão "Nova conta a pagar" perguntando "Todo mês ou uma vez?". | Pequeno |

Recomendação: **1B** agora, 1A se o piloto mostrar que ainda confunde.

**Feito (1B):**
- O menu passou a ter Início, Lançamentos, Contas a pagar, Contas, Cartões, Planejamento e Ajustes.
- Recorrências e Contas avulsas saíram do menu e agora são as abas "Todo mês" e "Uma vez" dentro de Contas a pagar, junto com "Próximas" e "Calendário". As rotas não mudaram.
- A tela Próximas abre com "Nova conta a pagar: todo mês ou uma vez só?".
- No celular: Início, Lançamentos, Lançar, Contas a pagar e Mais áreas.

## 2. Termos mais simples

Termos internos ainda aparecem para a pessoa. Sugestões:

| Hoje | Sugestão | Onde aparece |
| --- | --- | --- |
| Movimentações | Lançamentos | Menu (o botão já diz "Lançar") |
| Panorama | Início | Menu |
| Abertura | Saldo inicial | Histórico, detalhe |
| Compensação | Lançamento desfeito | Histórico, detalhe, cartões |
| Ocorrência | Parcela do mês / conta do mês | Recorrências (11 vezes) |
| Evidência / vincular evidência | Comprovante / marcar como paga com… | Recorrências, Vencimentos, Planejamento |
| Registro confirmado. Gravação confirmada pelo banco. | Pronto, salvo. | Todos os diálogos |
| Verificar e tentar novamente | Tentar de novo | Diálogos |
| Não se aplica / Classificação indisponível nesta etapa | Sem categoria | Lançamentos |
| Reserva virtual em relação ao alvo | Quanto falta para a meta | Planejamento |

Os nomes de contrato no banco continuam iguais; muda só o texto da tela. Os testes E2E que procuram esses textos precisam ser atualizados junto.

Recomendação: fazer a tabela inteira de uma vez, numa entrega só de textos.

**Feito:**
- A tabela foi aplicada, com estas escolhas:
  - "ocorrência" virou "conta";
  - "evidência" virou "pagamento";
  - "Registro confirmado" virou "Pronto, salvo".
- Os nomes das ações rápidas e dos atalhos acompanham as novas áreas.
- A demonstração (`/demo`) manteve os nomes antigos, porque é separada.
- Os nomes internos de contrato e as regiões acessíveis do planejamento não mudaram.

## 3. Menos passos para lançar

- **Lançamento rápido no Início:** valor, descrição e categoria numa linha, com a conta padrão e a data de hoje. "Mais opções" abre o formulário completo.
- **Lembrar a última conta e a categoria mais usada** para aquela descrição (só no aparelho, sem valores). Hoje toda vez começa em "Escolha uma conta".
- **"Sair desta sessão" dentro de todo diálogo** (8 telas). Revisto: o diálogo é modal e cobre o botão de sair do topo. Sem ele, quem está num aparelho compartilhado não consegue sair no meio de uma operação. Fica como está.
- **Lembrar a última conta:** o AGENTS.md proíbe guardar dado financeiro no navegador. Para não violar a regra, a preferência teria de ficar no banco, junto com as outras preferências, e isso exige uma migration. Pendente de decisão.

## 4. Personalização

Já existe em Ajustes: modo discreto, atalhos, apoio visual e preferências de lembrete. Faltam:

- nome e emoji da categoria, para achar mais rápido na lista;
- escolher quais áreas aparecem no menu (quem não usa cartão esconde Cartões);
- tema claro, escuro ou do sistema, se o design system suportar.

## 5. Gamificação

O roadmap põe gamificação num marco futuro, e o AGENTS.md exige três coisas: recompensar hábitos, nunca punir dificuldade financeira, e ter opt-out e modo discreto. Por isso fica como proposta, para você aprovar. Propostas dentro dessas regras:

| Ideia | Como funciona | Por que é segura |
| --- | --- | --- |
| Sequência de registro | "Você registrou seus gastos 5 dias seguidos". Conta dias com pelo menos um lançamento, não o valor. | Premia o hábito, não o saldo. |
| Fechamento do mês | No dia 1, um resumo curto: o que entrou, o que saiu, as maiores categorias, e "mês registrado ✓". | Celebra ter registrado, mesmo num mês ruim. |
| Primeiros passos | Lista de 5 itens com check: primeira conta, primeira categoria personalizada, primeiro lançamento, primeira conta a pagar, Muse conectado. | Ajuda no começo e some quando acaba. |
| Metas com marcos | 25%, 50%, 75% de uma meta, com uma mensagem curta. Já existe a barra em `ProgressSupport`. | Usa o apoio visual opcional que já existe. |

Fica fora: ranking, comparação com outras pessoas, perda de pontos e mensagens de culpa por gastar.

Tudo depende da preferência "apoio visual" que já existe em Ajustes, e some no modo discreto.

## 6. Visual

- **Hierarquia do Início:** o saldo total e "Lançar" devem ser as duas coisas mais visíveis. Vencimentos próximos e metas aparecem abaixo, em cartões menores.
- **Densidade dos diálogos:** os diálogos de revisão repetem avisos em `role="alert"`, como "Fechar ou recarregar após enviar não garante cancelamento". Deixar só quando houver falha.
- **Celular:** o menu inferior tem Panorama, Vencimentos, Lançar e Planejamento; Movimentações fica em "Outras áreas". Sugestão: Início, Lançamentos, Lançar, Contas a pagar e o resto em "Mais".
- **Consistência:** os ids de conta aparecem no seletor ("Conta · 1a2b3c4d"). Mostrar só o nome, e o id apenas quando houver dois nomes iguais. **Feito.**
- **Avisos dos diálogos:** os avisos de pedido incerto vieram das auditorias de segurança dos pedidos. Ficam como estão.

## Como escolher

Responda com os números que quer, por exemplo "1B, 2, 3 (rápido e última conta), 5 (sequência e primeiros passos)". Cada item vira uma entrega separada, com testes.

## 7. Importação assistida e polimento (07/12/2026)

Escolhas do proprietário: importar **só arquivos** por enquanto (Open Finance fica para depois), importação assistida com idempotência e polimento visual forte.

**Feito nesta entrega:**

- **Reconhecimento do arquivo.** O extrato do Nubank em CSV (`Data,Valor,Identificador,Descrição`) e os OFX bancários são reconhecidos sozinhos. O mapeamento de colunas fica recolhido em "Ajustar leitura do arquivo". CSV desconhecido continua com o mapeamento manual.
- **Prévia automática.** Depois de ler o arquivo, a prévia (que não grava nada) é consultada sozinha. As decisões ainda em "Revisar" vêm pré-preenchidas:
  - identidade bancária forte já importada → "Já observado";
  - "Pagamento de fatura" → "Ignorar", com o motivo explicado, para a despesa não contar duas vezes;
  - o resto → receita ou despesa pelo sinal, com a categoria da regra.
- **O que continua manual.** Linhas parecidas com lançamentos existentes (mesmo valor, ±3 dias) ficam em "Revisar": semelhança continua sem vínculo automático (contrato S3). Nada é confirmado sem o botão de confirmação.
- **Idempotência.** É a mesma do S3: o identificador do Nubank é o mesmo no CSV e no OFX, então importar os dois ou meses sobrepostos não duplica.
- **Fatura.** A fatura de cartão é reconhecida, mas recusada com um aviso: ela deve entrar pela área Cartões. Na fatura, o valor `"- 1.955,43"` (espaço depois do sinal) passou a ser lido.
- **Visual.**
  - Fontes mínimas de 13–14px, campos em 15px (16px no celular).
  - Início em duas colunas: saldo e lançamento rápido.
  - Abas de Contas a pagar com estado ativo.
  - Formulários que ocupam a largura do cartão.
  - Valores dos últimos registros com sinal e cor.
  - Faixa do piloto mais leve.
- **Piloto.** A instalação offline falhava porque o Pages redirecionava `/offline.html`. Corrigido com `public/_redirects`.

**Pendente, à espera de decisão:** importação de **fatura** do cartão (Fase 2). Há duas perguntas:

1. **Parcelas.** Os arquivos trazem "Parcela k/n" com valores diferentes por parcela, e muitas começaram antes do app. A proposta é importar cada parcela como compra daquela fatura, sem criar parcelamento.
2. **Pagamento da primeira fatura.** O pagamento só cabe no cartão até o valor que o app conhece, e as compras anteriores ao app não estão lá. A proposta é registrar como pagamento do cartão o que couber e tratar o restante explicitamente.

**Atualização na mesma data:** o proprietário aprovou as duas propostas (parcela como compra da fatura; o que o pagamento não cobre vira "Compras anteriores ao app"). A importação de fatura foi implementada:

- **Leitor.** `parseCardStatement` lê a fatura do Nubank em CSV e OFX. A chave de cada linha é data + valor + descrição normalizada + ordem entre iguais, e é a mesma nos dois formatos.
- **Função no banco.** `import_personal_card_statement` faz a prévia e a confirmação numa única transação, sempre pelo writer S2 `mutate_personal_card`, que não foi alterado. O id de pedido de cada linha é derivado do cartão e da chave, então reimportar não duplica.
- **Pagamento.** Quita primeiro as faturas que o app conhece. O que faltar vira a compra "Compras anteriores ao app (pagamento de fatura)", que é paga em seguida.
- **Estorno.** Só entra se achar a compra com o mesmo nome. Sem a compra, fica fora.
- **Casos que não entram sozinhos.** Data futura fica fora. Linha parecida com lançamento existente (mesmo tipo e valor, ±1 dia) só entra com "Lançar mesmo assim".

## 8. Open Finance gratuito (avaliação, sem implementação)

- **O que é.** O MeuPluggy é a opção gratuita da Pluggy para **projetos pessoais**. A pessoa conecta o próprio banco no MeuPluggy e lê os dados pela API da Pluggy, com atualização diária.
- **Uso comercial.** É pago: relatos públicos citam a partir de R$ 2.500/mês.
- **Limites relatados.**
  - Uma autorização por banco.
  - A atualização sob demanda pela API pode ser recusada para conexões do MeuPluggy.
  - Há relatos de transações do Nubank que só aparecem logo depois da autorização.
- **O que exigiria aqui.**
  - Guardar credenciais da API da Pluggy no servidor, numa Edge Function, nunca no navegador.
  - Uma rotina diária de leitura.
  - Reaproveitar a mesma idempotência das importações por arquivo.
- **Restrição de uso.** Serviria só para os dados do próprio proprietário. Outras pessoas do piloto não poderiam usar.
- **Recomendação.** Manter a importação por arquivo como caminho principal. Reavaliar o MeuPluggy só se exportar os arquivos todo mês virar um incômodo real. Antes de qualquer código, conferir os termos e preços oficiais da Pluggy, porque a avaliação acima vem de relatos de terceiros.
- **Cada pessoa com o próprio MeuPluggy (pergunta de 07/12/2026).** Seria possível tecnicamente. Cada pessoa criaria a própria aplicação de desenvolvedor na Pluggy e colaria a chave em Ajustes. O site guardaria essa chave cifrada e sincronizaria por uma Edge Function. Custos dessa opção:
  - guardar segredos de terceiros;
  - a configuração exige uma vez por banco no MeuPluggy;
  - um limite de 5 conexões gratuitas é citado só por terceiros.
  Servir várias pessoas com uma chave só configura uso comercial, que é pago. Decisão do proprietário: ficar com as telas agora e confirmar os termos com a Pluggy antes de qualquer código.

## 9. Teste com os arquivos reais do proprietário (07/12/2026)

O teste foi feito no piloto, numa janela aberta pelo agente em que o próprio proprietário fez o login. A senha não passou pelo agente.

- **Saldo inicial.** A conta tinha saldo inicial em 04/12, então importar novembro distorceria o saldo. Com a aprovação do proprietário, o saldo inicial foi corrigido pela tela de correção para 31/10. O valor foi derivado do OFX: saldo de 30/11 menos o líquido de novembro. O original ficou preservado.
- **Extratos da conta.** Novembro gerou 73 lançamentos e dezembro (01–05) gerou 11. O "Pagamento de fatura" ficou fora automaticamente nos dois.
- **Cartão.** O Nubank foi cadastrado com fechamento no dia 3 e vencimento no dia 10, conferidos pelas datas das faturas. Entraram as faturas de 10/12 (60 linhas) e 10/01 (19). Reimportar a de 10/12 em CSV deu "0 para importar".
- **Defeito encontrado.** O pagamento de 03/11 quitava a fatura de 10/11, que o app não conhece. Mesmo assim, ele foi usado para quitar compras da fatura de 10/12, ainda aberta. Resultado: o cartão ficou com R$ 601 a menos devidos do que o real.
  - Regra corrigida (migration `20261207130000`): o pagamento só quita faturas já fechadas na data dele. O teste SQL que reproduz o caso foi incluído.
  - Os dados do proprietário foram consertados por correções do cartão; os originais ficaram preservados.
  - Resultado: a fatura de 10/12 ficou quitada, e a de 10/01 ficou com R$ 1.056,27 a pagar, igual ao banco.
- **Saldo final da conta.** O app fechou em R$ 14.285,81, que é o saldo de 30/11 do OFX menos as saídas de 01–05/12. O OFX informa R$ 14.311,52 em 05/12: diferença de R$ 25,71 que nenhuma linha do arquivo explica. Provavelmente é um lançamento pendente no banco.
- **Limites que continuam.**
  - As compras importadas entram sem categoria.
  - Pagar antecipadamente a fatura aberta vira "Compras anteriores ao app" e exige correção manual.
  - O banco às vezes cobra um centavo a mais que a fatura. Esse centavo vira um lançamento de R$ 0,01 em "Compras anteriores ao app".
