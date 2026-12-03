# Liberação do primeiro piloto do Financeiro

Objetivo: duas contas nominais, um espaço pessoal por pessoa e acesso HTTPS persistente, sem novas cobranças. Primeiro ensaiar a mesma versão com registros fictícios. O CI e o ambiente local fornecem evidência técnica. A liberação de dados reais depende dos marcos abaixo.

## Versão candidata

- A versão combina a base de admissão e recuperação do PR #29 com o Panorama e a navegação móvel de `e780682`. Registrar o SHA final, os checks e o identificador da implantação antes de entregar o link.
- O emissor privado `m5_issue_hosted_invitation` recebe o UUID verificado pelo Supabase Auth e o SHA-256 de um código aleatório de 32 bytes codificado em hexadecimal minúsculo. A soma de convites hospedados pendentes válidos e participantes ativos fica limitada a duas vagas. O operador confere a lista nominal em canal restrito, fora do repositório. Reemissão para a mesma identidade invalida o código antigo. O código atual pode ser revogado pelo emissor com `m5_revoke_hosted_invitation`. Um convite já aceito exige revogação da participação.
- O operador usa uma conexão administrativa protegida e aplicações parametrizadas. A credencial fica no operador, fora do browser, do build, do Git e do histórico do terminal. Registrar apenas protocolo, responsável, decisão e data. O código bruto segue pelo canal privado aprovado e fica fora de logs, URLs, banco e arquivos de build. Confirmar posse do e-mail pelo serviço de Auth antes de emitir o convite do Financeiro.
- Em um projeto novo, configurar `hosted=true, enabled=true, suspended=true` na mesma transação administrativa antes de habilitar tráfego real. Confirmar o hook PostgREST e o bloqueio por HTTP. O modo hospedado exige admissão ativa. Para suspender, usar `m5_set_suspension` e verificar a recusa com a sessão já aberta. A configuração legada sem admissão existe para o harness local.

### Senha provisória

- Com o piloto suspenso, preparar apenas as identidades nominais no Auth, preservando a verificação de posse do e-mail. Definir uma senha aleatória diferente por pessoa e registrar a exigência com `private.m5_arm_initial_password`. Os endereços e as senhas ficam fora do repositório e dos registros de execução. A preparação é válida por sete dias e não cria admissão nem espaço financeiro.
- A primeira sessão mostra **Crie sua senha**. A alteração passa pelo Supabase Auth. `complete_pilot_initial_password` exige sessão válida, e-mail confirmado e alteração comprovada antes de concluir. O gate financeiro exige novo login e rejeita as sessões criadas antes da troca. A senha provisória nunca concede acesso financeiro nem substitui o código de admissão.
- Antes de reabrir uma restauração, conferir quais credenciais provisórias poderiam ter voltado com a cópia e rotacioná-las com o piloto suspenso. A prova de restore local e a exclusão do material de autenticação na exportação de dados não homologam essa rotina operacional.

## Publicação e bloqueios verificáveis

| Etapa | Evidência de conclusão |
| --- | --- |
| Ambiente gratuito | Cloudflare Pages para o build estático, Supabase Free dedicado e destino independente para backup cifrado. Verificar conta, região, ausência de cobrança e limites. Usar o hostname HTTPS efetivo no build e nos redirects. Conferir `/entrar`, `/recuperar`, `/comecar` e `/app` diretamente e após recarregar. |
| Identidade e e-mail | Remetente verificável sem custo adicional, destino de teste controlado, cadastro público fechado. Exercitar verificação de posse, primeiro acesso, recuperação, reenvio e revogação. Validar taxa de tentativas e recusa do JWT antigo por HTTP. Desativar superfícies de dados que não passaram pela revisão. |
| Recuperação | Backup cifrado diário em destino independente, custódia separada de chaves, alerta de idade e registro durável de revogações. Restaurar em isolamento com a origem indisponível. Conferir veto à reabertura quando faltarem revogações, saldos, recibos e segregação A/B. Medir RPO de 24 h e RTO de 48 h como metas preliminares. Verificar retomada após pausa do plano gratuito. |
| Privacidade e suporte | Aviso, canal de direitos, processo de saída, tratamento de retenção e exclusão com revisão jurídica, parecer especializado de segurança, operadores nomeados e ensaio de suspensão e incidente. A simulação de exclusão permanece a prova disponível até decisão específica sobre execução real. |
| Dispositivos | Registrar SHA e resultados em Android/Chrome, iOS/Safari e desktop. Validar teclado, leitor de tela, modo discreto, persistência após login, PWA, rede instável, replay, exportação e recuperação. Usar somente dados fictícios até concluir as provas. |

**Gate B** exige as evidências acima e aprovação operacional. **Gate C** exige confirmação nominal e autorização separada do convite. Se e-mail, recuperação, disponibilidade ou controles de dados não forem viáveis sem custo novo, manter a participante fora do ambiente. A conta autorizada recebe o link, o canal de suporte e instruções de primeiro acesso somente após os dois gates.
