# Revisão de experiência: simplicidade, termos, personalização e visual

06/12/2026. Relatório para o proprietário escolher o que entra. Nada daqui foi implementado, exceto o item 0.

## 0. Já corrigido nesta entrega

- Os diálogos de lançamento e de conta mostravam "AMBIENTE LOCAL" e "Somente dados fictícios" também no piloto publicado. Os textos foram retirados. Cartões dizia "Somente dados fictícios" e agora diz "sem conexão com o banco".
- Categorias: sugestões prontas, renomear e reativar.
- Aviso de lançamento parecido.
- Permissões extras do Muse.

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

## 3. Menos passos para lançar

- **Lançamento rápido no Início:** valor, descrição e categoria numa linha, com a conta padrão e a data de hoje. "Mais opções" abre o formulário completo.
- **Lembrar a última conta e a categoria mais usada** para aquela descrição (só no aparelho, sem valores). Hoje toda vez começa em "Escolha uma conta".
- **"Sair desta sessão" dentro de todo diálogo** (8 telas). Deixar só no menu.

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
- **Consistência:** os ids de conta aparecem no seletor ("Conta · 1a2b3c4d"). Mostrar só o nome, e o id apenas quando houver dois nomes iguais.

## Como escolher

Responda com os números que quer, por exemplo "1B, 2, 3 (rápido e última conta), 5 (sequência e primeiros passos)". Cada item vira uma entrega separada, com testes.
