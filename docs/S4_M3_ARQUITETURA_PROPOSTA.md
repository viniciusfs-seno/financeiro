# M3 — arquitetura conceitual, interfaces e desenvolvimento

03/11/2026, proposta original. D01–D11 aprovadas em04/11/2026 com os cinco
esclarecimentos do pacote; implementação local integrada autorizada. O modelo
abaixo é referência conceitual, não prova de objetos já instalados.
Sugestões exploratórias estimadas têm condição/cobertura explícitas e não são
capacidade de reserva. Comandos de reserva sempre recalculam o conservador.
Referência funcional: [pacote](S4_M3_PACOTE_APROVACAO.md).

## 1. Reuso e fronteiras

Reutilizar React/Vite/React Router, componentes/Radix, cliente RPC, autenticação,
SessionDecisionHost e harness local15420–15423. Nunca fixtures como fallback em
`/app`, dados financeiros em URL/localStorage/sessionStorage ou service_role no
navegador. Auth mantém seu mecanismo existente; não criar arquitetura paralela.

| Fonte existente | Reuso de leitura | Lacuna nova a construir após aprovação |
| --- | --- | --- |
| S0/S1 | Diário por corte, contas, transferências, correção/classificação | Adaptador de liquidez/fluxos futuros que não usa saldo integral como base B |
| S2 | Compras efetivas, parcelas/faturas, pagamentos, refunds/créditos/ciclos | Representação unificada de caixa, consumo e hipóteses de compra virtual |
| S3 | Fatos confirmados e efetividade após undo | Dependências/cursor reavaliadas; nunca FITID como renda |
| T1/M1 | Calendário, K, versões protegidas, V/D/E, LF-02, recibos | Resíduo e representação por fluxo; não somar totais prontos entre APIs |
| Central | Avulsas, exclusividade M1, identidades por fonte e lembretes | Participação de obrigações na projeção, sem total heterogêneo na Central |
| Web M2/Central | Prévia/confirmar/recibo, histórico, mobile, estados de revisão | Jornadas de cenários/metas/projetos e explicação financeira acessível |

Inventário físico atual42 migrations é somente baseline incorporado. Futuras
estruturas M3 serão aditivas, sem editar migrations/writers antigos. Alterações
de locks dos writers antigos ou redesenho T2/Central exigem discussão, não atalho.

## 2. Modelo conceitual proposto

Nomes abaixo são conceitos, **não tabelas já existentes ou nomes de migration**.
Detalhamento físico, limites e assinaturas serão verificados em PostgreSQL real
após aprovação funcional. Não criar outro ledger, saldo ou E persistido.

| Conceito | Dados próprios | Restrições conceituais |
| --- | --- | --- |
| Política de planejamento | Contas líquidas, margem, horizonte, revisão/contexto | Owner deriva da sessão; conta no mesmo espaço; margem explícita |
| Cenário | Intenções, hipóteses de renda/custo/datas, revisão, ativação | Desligado por padrão; não altera fatos; principal é escolhido explicitamente |
| Intenção de compra | Custo/parcelas/datas assumidos e relações de conversão | Identidade estável; uma promoção/substituição ativa por parte representada |
| Meta | Nome, alvo, prazo, peso, mínimo/máximo, situação e revisão | Sem saldo editável; alvos/revisões e encerramento com história |
| Evento de reserva | Meta, conta-fonte, delta/motivo e pedido | Trilha imutável, cobertura validada; reserva atual é projeção dos eventos |
| Prova de aporte | Meta e transferência efetiva original/cadeia | Exclusividade entre metas; validade derivada, histórico preservado |
| Destinação de reserva | Reserva→fluxo de planejamento, valor e vigência | Soma destinada≤reserva; cada parcela de cobertura consumida uma vez |
| Projeto/evento | Nome, período, orçamento versionado e revisão | Teto não é dívida, saldo nem total de itens |
| Item de projeto | Categoria, estimativa, data, hipótese de meio e referências | Parte realizada substitui estimativa; desconhecido explícito |
| Atribuição de custo | Fato econômico→projeto computável; tags separadas | Um projeto computável por raiz; não limita associação M1 legítima |
| Financiamento de projeto | Meta→projeto com vigência | Um projeto ativo por meta; história de alterações preservada |
| Pedido/recibo/auditoria | UUID, payload canônico, efeitos, revisões e autor | Replay estável; falha no COMMIT não retorna sucesso |

Identidade de fluxo derivado inclui fonte, espaço, raiz e parcela/ocorrência;
K nominal continua diferente da data ajustada. Fatura tem identidade S2 própria.
Um mapa de representação informa quem substitui qual porção, valor, data e
qualidade. Não é cópia editável de obrigação. IDs do cliente só referenciam
recursos autorizados; não escolhem autor/espaço ou SQL executável.

Projeções/cache, se necessários após medição, guardam revisão/fingerprint e
qualificação de derivado, sem virar autoridade financeira. Snapshot para replay
descreve efeitos históricos da decisão, não saldo atual. Retenção/exportação
precisam cobrir dados novos; não copiar financeiro sensível para logs de erro.

## 3. Pipeline de leitura e cobertura

1. Autorizar contexto e IDs antes de revelar existência; validar JSON original,
   centavos, datas e intervalo fechado de consulta.
2. Capturar conjunto coerente de fatos/revisões/contexto em leitura transacional.
   Uma sequência de RPCs HTTP separadas não prova snapshot comum. O construtor
   deve ler dados internos necessários sob uma semântica de snapshot demonstrada.
3. Resolver universo pertinente inteiro: inclusive vencidos ativos, dívida já
   existente fora da página, origens invalidadas e reserva relevante.
4. Construir base B e fluxos canônicos; resolver substituições por identidade.
   Expor lacuna/sobreposição em vez de descartar ou duplicar fluxos.
5. Gerar pontos de curva, mínimos, qualidade e disponibilidade de cada cenário;
   rodadas de sugestão usam entrada congelada e não realimentam este cálculo.
6. Só então paginar apresentação. Cursor contém versão do contrato, escopo,
   corte, cenário, ordenação e fingerprint do universo financeiro pertinente.
   Mudança relevante recusa cursor; dados alheios não invalidam nem ampliam trabalho.

Resposta de projeção distingue `evaluation_complete`, `page_complete`, intervalo
efetivamente avaliado, subtotal conhecido, lacunas com motivos e dependências.
Falha de custo não é “nenhum resultado”. Não inferir total da página ou de uma
contagem malformada. Não prometer completude ilimitada com um limite arbitrário.

O orçamento técnico de candidatos/fluxos/provas será explicitamente publicado
no contrato técnico e testado antes de aceitar consultas; não está fixado por
esta proposta como capacidade já comprovada. Requisito funcional invariável:
**ou avaliar completamente o universo pertinente até o limite publicado, ou
recusar por custo/completude**, sem sugestões executáveis parciais. Qualquer
limite que torne o recorte aprovado inviável bloqueia o gate técnico, não autoriza
reduzir silenciosamente horizonte ou omitir registros. SQL continua8segundos.

## 4. Catálogo lógico de interfaces propostas

Não são RPCs criadas; nomes finais e assinaturas fechadas serão escritos no
contrato técnico anterior às migrations. Leitura não materializa reservas,
ocorrências, projetos nem pedidos. UI nunca determina quitação/capacidade.

| Família | Consultas | Comandos sujeitos a prévia/UUID/revisão |
| --- | --- | --- |
| Planejamento | Política, projeção e explicação de cobertura | Revisar política e hipóteses de cenário |
| Metas | Listar/detalhar, sugerir distribuição e histórico | Criar/revisar/pausar meta; reservar/liberar/consumir; associar/liberar prova |
| Compras | Simular viabilidade por cenário/data | Guardar/revisar intenção, converter em meta, promover/substituir por referência |
| Projetos | Listar/detalhar, custo/orçamento/financiamento | Criar/revisar projeto/itens, atribuir custo, vincular meta, promover cenário |
| Operações | Prévia e recibo autorizado | Executar intenção fechada com replay integral |

Erros contratuais: não autorizado/indisponível sem enumeração de recursos alheios;
entrada inválida; revisão/contexto obsoleto; pedido divergente; plano inviável;
cobertura financeira incompleta; cursor inválido; orçamento de consulta excedido;
resultado desconhecido no transporte. Cada um exige caminho de recuperação distinto.
Erro confirmado não apaga pedido incerto anterior. Recibo não substitui replay
integral do comando; consulta de estado atual não prova que um pedido específico
falhou. Payload/UUID ficam em memória; reload/logout podem perder recuperação.
Desabilitar saída durante confirmação sem conclusão exige tratamento acessível,
mas não autoriza afirmar falha ou trocar UUID automaticamente.

## 5. Segurança, concorrência e COMMIT

Todos os recursos pertencem a espaço owner-only; não adicionar membership.
RLS nas estruturas expostas, ACL mínima e nenhuma escrita direta de cliente.
Funções privilegiadas somente quando necessárias, search_path seguro, objetos
qualificados e autorização explícita mesmo sob owner com BYPASSRLS. Funções
internas/manifestos não podem ser chamadas pelo cliente. Nenhuma GUC do cliente
autoriza escrita. Parâmetros JSON originais validados antes de coerção.

Comando de planejamento: lock do pedido/space, replay autorizado antes de
estado mutável, contexto, descoberta C0, dependências financeiras, recursos M3
em ordem documentada, releitura C1 após espera, revisão e cobertura, plano exato,
escritas/recibo, guarda diferida e COMMIT. Reusar padrões M1, **não** assumir que
seus manifestos aceitam tabelas/comandos M3 sem contrato próprio. Construção e
guardas dos novos recursos terão catálogo fechado e testes reais de imagens,
omissões, extras e rollback. Sem RPC genérica que execute plano enviado pelo cliente.

Serialização de reservas impede dois planos consumirem a mesma cobertura/prova.
Mudança financeira concorrente pode invalidar prévia: recusar/recalcular após
espera, nunca aceitar saldo visto antes do lock. Consulta não reserva capacidade.
O ledger pode mudar depois de uma reserva confirmada: indicar cobertura perdida;
o recibo histórico permanece válido como decisão passada, não garantia de dinheiro.
Se fechar dependências exigir alterar writers antigos, bloquear essa parte e
apresentar o problema. Não declarar AT-01/AT-06 universais por reutilizar nomes.

## 6. Fluxos propostos de interface

**Planejar:** escolher contas/corte/horizonte → configurar margem → ver curva
conservadora e lacunas → expandir estimado → abrir origem de cada valor. Mostrar
mínimo intermediário, não apenas último saldo. “Não foi possível demonstrar” é
diferente de saldo zero. Central atual mantém sua semântica, com link a Planejamento.

**Distribuir:** cadastrar metas → ajustar pesos/mínimos/tetos → calcular sugestão
→ explicar centavos/residual → prévia de novas reservas e riscos → confirmar
→ aguardar COMMIT → recibo → atualizar cobertura. Sem transferência automática.

**Planejar compra:** valor/meio/parcelas/custos → datas candidatas → comparação
de cenários e período coberto → guardar intenção ou converter em meta por ação
explícita. Confirmar intenção não registra compra; compra real usa fluxo S2 existente.

**Projeto:** nome/período/teto → itens e referências de obrigações existentes →
visão de custos e financiamento separados → simular desligado → prévia para
promover intenção. Vínculo a fato existente substitui parte representada; não
duplica lançamento. Alterar projeto/meta apresenta impacto antes de confirmação.

Aplicar design system, ações de teclado, foco/restauração Radix, listas semânticas,
mensagens neutras, modo discreto e layout320/390/768/1440. Recursos avançados
progressivos sem esconder dívida/incerteza. Leitor de tela/aparelho físico exigem
homologação própria; axe/viewport não substituem essa prova.

## 7. Checkpoints internos de uma única implementação futura

| Checkpoint | Trabalho integrado | Evidência para seguir internamente |
| --- | --- | --- |
| 1 Fundação | Contratos técnicos fechados, domínio puro, autorização, snapshots e adaptadores de corte | Casos numéricos, identidade/representação, tipos JSON, escopo e matriz de locks revisados |
| 2 Projeção | Curvas S4-B, cartões, vencidos, desconhecidos, cursores e custo | SQL/HTTP sem escrita; completude e não duplicação, mínimo intermediário |
| 3 Metas | Reservas, provas, distribuição e replay | Conservação em centavos, duas conexões, correção posterior, COMMIT/rollback |
| 4 Compras/projetos | Simulações, conversão, itens, financiamento e atribuição | Sem dívida sintética, promoção/substituição, rateio proibido, histórico |
| 5 Experiência integrada | UI responsiva, recuperação e explicações | Componentes/teclado/temas/E2E A/B, contratos executados pela interface |
| 6 Fechamento | Segurança, concorrência, escala, regressões e documentação | Gates abaixo e relatório com SHA realmente testado |

Uma branch de implementação futura, derivada da main confirmada, sem branch/PR
por comando. Commits por responsabilidade, sem novo prompt por checkpoint
autorizado. O pacote atual não cria essa branch de produto nem a implementa.
Bloquear somente decisão material ausente, risco de dados ou impedimento real.

Gates futuros separados: contratos aprovados; integridade/segurança comprovadas;
completude/performance no recorte; regressões S0–Central; UX/homologação; preparação
de PR. Resultados locais, CI, aceites humanos e autorização de publicação são
evidências distintas. Sem novas autorizações de merge/deploy implícitas.
