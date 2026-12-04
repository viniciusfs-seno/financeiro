# M5 — infraestrutura candidata, privacidade e decisões posteriores

## Consolidação operacional pós-M5 — referência de 11/11/2026

O [contrato operacional complementar](S5_CONTRATO_OPERACIONAL_PILOTO.md)
detalha o próximo recorte local de OP-01, OP-02 e OP-05 e os critérios para
liberar a primeira participante.

**Plano para deliberação, sem autorização de execução.** A fundação está na
main72b4f5b, com [CI pós-merge aprovado](https://github.com/viniciusfs-seno/financeiro/actions/runs/42989364694)
e Gate A aprovado com ressalvas; [evidências e estado funcional](ESTADO_ATUAL.md).
Gates B e C continuam bloqueados. A [issue25/C06](https://github.com/viniciusfs-seno/financeiro/issues/25)
permanece aberta, sem correção causal demonstrada. Não há aprovação especializada
de segurança separada confirmada, implantação ou homologação de terceiros.

O recorte futuro continua limitado a **até cinco adultos individualmente
autorizados, um espaço pessoal por participante, sem compartilhamento financeiro**.
Não se presume dispensa de privacidade por ser um grupo de amigos. O objetivo
é reduzir custo e complexidade sem retirar controles necessários. Todos os OPs
abaixo estão **PENDENTES e bloqueiam a aprovação operacional**, não representam
novos defeitos P1/P2 demonstrados nesta leitura documental.

### OP-01 — Privacidade, direitos e exclusão real

|Campo|Contrato e condição de conclusão propostos|
|---|---|
|Objetivo|Atender direitos sem quebrar referências, autoria, diário ou proteção de pedidos incertos. Distinguir eliminação de identidade, conta de acesso e espaço financeiro.|
|Estado comprovado|Exportação privada v2 com snapshot, completude e reautenticação; canal próprio de direitos após revogação; protocolo e simulação de exclusão sem apagar fatos. Provas no relatório/auditoria M5 e CI.|
|Falta e riscos|Executor irreversível ausente por decisão expressa. Definir dados elimináveis, conservação por finalidade/base, dependências entre módulos, autoria histórica e falha parcial. Soft-delete permanente não comprova eliminação. Exportação acima dos limites atuais não pode ser tratada como pacote completo nem como atendimento concluído.|
|Dependências|Inventário S5 atualizado e contrato de titular/escopo; revisão jurídica OP-05; credenciais/revogação OP-03; reaplicação de eliminações em backups OP-02. Nenhum prazo jurídico é aprovado por este plano.|
|Evidências exigidas|Mapa de dependências e consequências; autorização e reautenticação administrativas; matriz A/B/anônimo/compartilhado; concorrência e pedidos com COMMIT desconhecido; teste de interrupção/retomada e recuperação parcial; prova de não ressurgimento após restore; protocolo verificável de cumprimento ou recusa fundamentada.|
|Critério de aprovação|Contrato e política de retenção revisados, nenhum bypass destrutivo exposto ao cliente, prova sintética auditada de integridade/isolamento e de falhas parciais; procedimento administrativo e canal alternativo para exportação limitada aprovados. Habilitar eliminação real exige autorização específica posterior.|
|Decisão humana e trabalho local|É possível preparar inventário, contratos e cenários sintéticos sem fornecedor. Implementar ou executar eliminação continua proibido; revisão própria, privilégios, retenção e evidências precisam de deliberação antes dessa parte.|

### OP-02 — Backup externo e recuperação operacional

|Campo|Contrato e condição de conclusão propostos|
|---|---|
|Objetivo|Recuperar após perda total sem ressuscitar sessões, convites ou acesso revogado.|
|Estado comprovado|Backup local cifrado, restore PostgreSQL isolado, catálogo/owner/ACL/RLS, 68 tabelas de aplicação, 18 tabelas Auth persistentes, saldo/diário/referências e replay; zero sessões reativadas. Restore sintético integrado ao CI, 3/3 no pós-merge. Não cobre automaticamente objetos Storage, domínio, SMTP, configurações externas e segredos.|
|Falta e riscos|Cópia e chave no mesmo host não protegem perda total. Custódia externa independente, recuperação de chaves e estado posterior de revogações ainda não são operação comprovada. Backup monetariamente íntegro pode continuar inseguro se reabrir acesso antigo.|
|Dependências|Destino privado independente da origem; custódia separada de chave e credenciais; responsáveis OP-04/05; inventário de Auth/objetos/configuração; registro recuperável de revogações, convites substituídos e futuras eliminações OP-01/03.|
|Evidências exigidas|Inventário completo e versão; corrupção/chave errada/overlay incompatível recusados; ensaio de perda total, origem indisponível e falha de fornecedor; restauração de identidades e isolamento A/B/anônimo; replay sem duplicação; revogações posteriores reaplicadas antes de reabrir. Ensaiar rotação e recuperação de chaves sem imprimir segredos.|
|Critério de aprovação|Restore independente verificado por responsável, sem sessões antigas ou ressurreição de acesso; alarmes de idade e falha de backup demonstrados; frequência, retenção, custódia, credenciais mínimas e procedimento de retorno aprovados. Medir RPO pela idade do último ponto consistente recuperável e RTO desde indisponibilidade até verificação e reabertura segura. RPO≤24h/RTO≤48h são metas preliminares, não SLA ou resultado comprovado.|
|Decisão humana e trabalho local|Contratos e ensaios sintéticos adicionais podem ser preparados localmente mediante autorização de execução. Destino, frequência, retenção, rotação, responsáveis, custo e ensaio no fornecedor exigem aprovação própria; nada é provisionado nesta etapa.|

**Bloqueio específico de recuperação:** overlay v2 reaplica revogações de
participantes, exportações e convites encerrados. Convite revogado/substituído
não pode voltar a ser aceito. Se uma identidade do backup não tiver o registro
necessário para reaplicar revogação posterior, `M5_RESTORE_REVOCATION_TARGET_MISSING`
deve continuar recusando. Não inventar membership, convite ou tombstone, não
ignorar o erro nem abrir o piloto para completar o restore.

O overlay atual pode ser capturado da origem ainda disponível; perda total
exige preservar a intenção de revogação de forma independente e recuperável.
Os 3/3 testes remotos incluem duas recuperações sintéticas e a recusa esperada
do caso sem alvo, sem transformá-la em recuperação operacional concluída.
Propor contrato de registro durável, integridade/anti-retrocesso, autoridade
administrativa e compatibilidade com versões, com ensaio do caso sem alvo.
Esse procedimento ainda não está implementado nem aprovado. Uma janela RPO
financeira não autoriza perder revogações silenciosamente. A recusa segura
atual **não representa recuperação operacional concluída**.

### OP-03 — Identidade, convites e e-mail externos

|Campo|Contrato e condição de conclusão propostos|
|---|---|
|Objetivo|Controlar entrada, recuperação e saída sem confundir identidade autenticada com admissão ao piloto.|
|Estado comprovado|SMTP de captura loopback, identidades sintéticas, convites individuais/uso único/revogação, capacidade de cinco, concorrência e idempotência; gate PostgREST nega JWT antigo após revogação. Sessão nova/reautenticada dá apenas canal próprio de direitos, não readmissão financeira.|
|Falta e riscos|Entrega real, domínio/redirects, recuperação e suporte externos, abuso por identidade/origem e administração segura. Controle local desligado por padrão preserva fixtures; não constitui configuração segura para terceiros. O gate da Data API não autoriza assumir proteção de Storage/Realtime/outros serviços.|
|Dependências|Perfil de ambiente beta separado, fornecedor de Auth/e-mail aprovado OP-04, revisão de superfícies OP-05, registro de revogações recuperável OP-02 e responsáveis de suporte. Preservar o harness local; não remover suas restrições localhost para publicar.|
|Evidências exigidas|Verificação de posse de e-mail e elegibilidade no servidor; redirects permitidos; entrega/recuperação sem vazamento; reenvio invalida token anterior; última vaga concorrente/rollback; JWT antigo e recuperado continuam negados; mudança de e-mail não transfere admissão; metadados editáveis não concedem acesso. Limites por identidade/origem testados inclusive por HTTP direto, sem depender só da hospedagem da web.|
|Critério de aprovação|Cadastro não autorizado recusado em todos os canais expostos; convites nominais expiráveis e revogáveis; recuperação não readmite; privilégios mínimos e administração com autenticação reforçada; limites de abuso, suporte e suspensão demonstrados. Nenhum segredo administrativo no browser.|
|Decisão humana e trabalho local|Modelo de ameaças e cenários podem ser preparados sem envio externo. Domínio, SMTP, métodos de recuperação, administração, limites e qualquer mensagem real requerem aprovação específica; convites continuam dependentes do Gate C.|

### OP-04 — Ambiente, custos e observabilidade

|Campo|Contrato e condição de conclusão propostos|
|---|---|
|Objetivo|Operação mínima sustentável para até cinco participantes, com custos limitados e recuperação possível.|
|Estado comprovado|React/Vite e stack local sintética executáveis; logs por enums/campos técnicos, incidentes, retenção configurável e suspensão privados. Nenhuma hospedagem, monitoramento externo ou fornecedor operacional aprovado.|
|Falta e riscos|Provedores/região, limites de uso, gestão de segredos, alertas, plantão/suporte, orçamento, domínio e separação de ambientes. Franquia gratuita pode mudar, pausar ou não oferecer recuperação suficiente. Monitoramento pode virar vazamento se coletar corpos, URLs identificáveis ou dados financeiros.|
|Dependências|Comparação abaixo; OP-02 backup independente, OP-03 identidade, OP-05 fornecedores/privacidade; proprietário responsável por custos e incidentes.|
|Evidências exigidas|Cotação datada com fixos e variáveis, impostos/câmbio aplicáveis, excedentes/pausa e teto; inventário de segredos e acesso mínimo; logs sanitizados; alertas de indisponibilidade, falha/idade do backup, abuso e custos; ensaio de suspensão, incidente e saída de fornecedor com exportação/restore.|
|Critério de aprovação|Escolha fundamentada, orçamento máximo e responsáveis aprovados; ambientes isolados, segredos recuperáveis com acesso mínimo, alertas e runbook exercitados; custo de armazenamento, tráfego, e-mail e restauração incluído. Sem contratação implícita.|
|Decisão humana e trabalho local|Inventário, desenho de ambiente, estimativas qualitativas e comparação são locais. Provisionamento, integrações, pagamentos, região e implantação exigem autorização posterior.|

Comparação qualitativa para nova deliberação, **sem preços atuais verificados**:

|Arquitetura candidata|Custos e dependências a cotar|Operação e recomendação|
|---|---|---|
|Web estática + PostgreSQL/Auth gerenciados + SMTP transacional + backup privado em destino independente|Domínio; plano/base de banco; armazenamento/tráfego/egress; quantidade de e-mails; operações de backup; recuperação; monitoramento e segredos. Ver região, suboperadores, retenção, pausa e limites das franquias.|Candidata preferencial para reduzir administração, condicionada à recuperação e orçamento. Cloudflare Pages, Supabase, Resend e R2 são exemplos históricos, não fornecedores escolhidos. Um backup no mesmo fornecedor não basta como única proteção de perda total.|
|Web/banco/Auth autogerenciados em servidor|Servidor, disco, cópia independente, domínio/e-mail, tráfego, atualizações, observabilidade e tempo de operação.|Maior portabilidade/controle, mas responsabilidade por patches, segurança, Auth e recuperação. Economia nominal não demonstra menor custo total.|
|Somente local sintético|Recursos da máquina/disco do proprietário; nenhuma nova contratação.|Adequado à preparação e aos ensaios autorizados, insuficiente para piloto externo disponível e recuperável.|

Recomendação de custo: resolver contratos e provas locais primeiro; cotar
somente os serviços mínimos depois, com teto mensal escolhido pelo proprietário
e contingência de suspensão/exportação. Não há promessa de gratuidade permanente
ou autorização de compra. Valores históricos na seção de 08/11 abaixo não são
cotação atual nem orçamento aprovado.

### OP-05 — Segurança, privacidade e conformidade

|Campo|Contrato e condição de conclusão propostos|
|---|---|
|Objetivo|Revisar exposição externa e responsabilidades antes de dados pessoais reais.|
|Estado comprovado|Testes SQL/HTTP de isolamento e catálogo; funções/grants/RLS e controles privilegiados exercitados no harness; Code Review e auditoria local com limites. Não existe parecer especializado de segurança separado confirmado nem parecer jurídico definitivo.|
|Falta e riscos|Revisão independente dos canais externos e papéis administrativos; inventário de finalidades/bases, titular/controlador/operadores, retenção, direitos, termos/aviso, fornecedores/suboperadores e incidentes. Sucesso de advisors não comprova ausência de vulnerabilidade; grupo de amigos não presume dispensa legal.|
|Dependências|OP-01 dados/direitos; OP-02 custódia/restore; OP-03 identidade; OP-04 região, fornecedores e acesso. Fontes jurídicas históricas abaixo precisam de revisão de vigência/aplicabilidade antes de operação, sem novo prazo legal escolhido nesta consolidação.|
|Evidências exigidas|Revisão SECURITY DEFINER, search_path, ownership/BYPASSRLS, EXECUTE/grants, autorização explícita por identidade/escopo, RLS e acessos indiretos; interfaces administrativas, exportação/restore, JWT e serviços além de PostgREST; relatório e tratamento de achados. Revisão jurídica dos documentos, retenção e fluxo de titulares/incidentes.|
|Critério de aprovação|Pareceres efetivos com escopo/versão identificados; nenhum P1/P2 pendente nas superfícies expostas; riscos residuais aceitos explicitamente pelo responsável. Política distingue logs comuns e incidentes formais, responsáveis e comunicação, sem retenção genérica aplicada indiscriminadamente.|
|Decisão humana e trabalho local|Inventário, ameaças e revisão de código podem ocorrer localmente em rodada autorizada. Contratar revisão especializada/jurídica, aceitar riscos, definir retenção e autorizar dados reais exigem decisão humana separada.|

### OP-06 — Homologação física e recuperação

|Campo|Contrato e condição de conclusão propostos|
|---|---|
|Objetivo|Comprovar jornadas em dispositivos e interação assistiva reais, sem confundir automação com homologação humana.|
|Estado comprovado|Chromium/WebKit automatizados, viewports e axe nos cenários registrados, cache/SW reais em automação, testes sintéticos de rede, sessões, replay e restore. Não há homologação Android/iOS/leitores físicos concluída.|
|Falta e riscos|Instalação/atualização/arquivos por plataforma, teclado e leitores reais; interrupções do sistema, duas abas/versões, perda de resposta após COMMIT e limite de recuperação em memória. Cache público não oferece saldo offline.|
|Dependências|Matriz em S5_CRITERIOS_E_HOMOLOGACAO; pessoas/dispositivos autorizados; OP-02/03 para recuperação; OP-04/05 para ambiente HTTPS isolado externo, caso necessário.|
|Evidências exigidas|Para cada cenário: SHA/build, SO/browser/tecnologia assistiva, responsável, data, dados sintéticos, esperado/observado, resultado e evidência sanitizada. Incluir Android/Chrome/TalkBack, iOS/Safari/VoiceOver, desktop/teclado/leitor, PWA, rede instável, sessão expirada, A→B, duas abas, atualização SW, COMMIT com resposta perdida, fechamento forçado, revogação/recuperação, download privado e ensaio de restore.|
|Critério de aprovação|Matriz obrigatória executada sem bloqueios de integridade, privacidade ou acessibilidade nas jornadas necessárias; limitações documentadas e aceitas por responsável. Não prometer preservação de payload após fechamento forçado nem confundir sucesso em teste com prova universal AT-01/AT-06.|
|Decisão humana e trabalho local|Roteiros, critérios e dados sintéticos podem ser preparados inteiramente localmente. Execução física precisa de autorização/dispositivos; HTTPS externo ou aparelho de terceiros continua exigindo aprovação específica. Nenhuma homologação é marcada como executada por este plano.|

### Sequência proposta e três gates independentes

|Ordem|Trabalho e dependência|Autorização e saída|
|---|---|---|
|1|Consolidar esta referência; preparar contratos de direitos, recuperação sem alvo e ameaças; inventário e roteiros físicos. OP-01/02/05 em paralelo documental, alimentando OP-03/04/06.|Nesta rodada só documentação local. Próximo recorte sugerido: contratos e critérios de provas locais sintéticas, sem executor destrutivo ou serviço. Implementação/novos ensaios dependem de autorização posterior.|
|2|Deliberar retenção/direitos, responsabilidades, custódia, revisão especializada/jurídica, alternativas de identidade e arquitetura/custo.|Contratos pertinentes, teto de gasto e revisões aprovados antes de implementações ou contratações dependentes.|
|3|Após contratos, autorizar separadamente desenvolvimento/ensaios locais necessários e um eventual ambiente de homologação HTTPS externo com dados sintéticos.|Autorização limitada e explícita de infraestrutura de homologação; não abre beta, não autoriza dados reais nem convites. Permite obter as provas externas que ainda faltam para B.|
|4|Executar OPs e homologação no ambiente autorizado, ensaiar perda total/incidentes/revogação, revisar achados e custos.|Submeter dossiê de evidências ao proprietário para decidir Gate B; não inferir autorização de implantação operacional de uma preparação técnica.|
|5|Depois de B aprovado, submeter participantes nominais, consentimento/informação, suporte e plano de suspensão/saída.|Decisão independente de Gate C antes de qualquer convite.|

**Gate A — APROVADO COM RESSALVAS:** fundação incorporada e CI pós-merge
aprovado no SHA indicado. Issue25 permanece aberta; C06 inconclusivo, sem
afirmação de correção causal. Limites de escala, AT e homologação preservados.

**Gate B — BLOQUEADO:** proposta de aceite exige OP-01–06 concluídos no recorte
necessário ao piloto, direitos/eliminação e retenção revisados, backup externo
recuperável com revogações, identidade e recuperação seguras, segurança/jurídico,
infraestrutura/custos/suporte aprovados e homologação física demonstrada. Qualquer
exceção de escopo ou risco residual requer deliberação explícita e fundamentada;
a simulação atual não satisfaz a eliminação real. Aprovação técnica não supre B.

**Gate C — BLOQUEADO:** exige B aprovado, autorização nominal de até cinco
adultos e um espaço pessoal por participante, nenhum compartilhamento, aviso e
fluxo de direitos disponíveis, capacidade/abuso/suporte/suspensão verificados e
processo de entrada/saída aprovado. Aprovar B não envia nem autoriza convites.

Suspender por exposição de dados, integridade, credencial comprometida, backup
inutilizável/vencido, abuso ou custo sem controle. Registrar e preservar evidência
mínima; não interpretar suspensão/fechamento como cancelamento de COMMIT incerto.
Reabertura precisa de diagnóstico, recuperação e verificação aprovados.

### Backlog funcional separado dos bloqueios operacionais

Ordem sugerida para decisão futura, sem início automático e sem apagar o
roadmap original ou transformar M5 no M6 histórico de evolução após uso real:

|Ordem sugerida|Funcionalidade futura|Justificativa e dependência|
|---|---|---|
|1|Orçamento mensal geral por categoria e rollover|Prioridade funcional explícita do proprietário; exige contrato de períodos, disponibilidade, correções e reservas, sem presumir que orçamento de projeto já o implementa.|
|2|Recuperação durável de pedidos incertos|Reduz limitação de perda de memória; exige contrato próprio de privacidade, custódia e replay, sem fila de escrita offline ou reenvio automático por inferência. Pode subir de prioridade se novas evidências indicarem risco impeditivo.|
|3|B15 — XLS/XLSX/PDF|Escolher layouts/fontes por necessidade e homologação; segurança de parser, proveniência e deduplicação preservadas. OFX/CSV atuais não comprovam suporte a esses formatos.|
|4|B13 — hábitos/compromissos; depois B14 — XP opcional|Contratos próprios, ajustáveis e não punitivos; B14 depende de regras B13 aprovadas. Progresso visual M4 e modo discreto não equivalem ao motor de hábitos/XP.|
|5|Notificações avançadas/Web Push|Consentimento, revogação, cadência, retenção, infraestrutura e custo; lembretes internos atuais permanecem suficientes para o recorte aprovado.|
|6|Recursos nativos e demais extensões do roadmap|Widgets, integrações, eventual Open Finance e compartilhamento exigem viabilidade, segurança, autorização e orçamento próprios. Não são autorizados aplicativo nativo, overlay ou integração bancária por esta lista.|

Feedback de uso futuro poderá alterar essa ordem mediante decisão do proprietário.
Nenhum desses itens substitui resolver os bloqueios obrigatórios de operação.

## Referência histórica de alternativas e fontes — consulta de 08/11/2026

As seções seguintes preservam a proposta original. Preços/limites e referências
jurídicas não foram recotados ou revalidados nesta consolidação e não devem ser
tratados como condições atuais verificadas ou parecer jurídico.

Preparação local não contrata fornecedores nem abre beta. Consulta documental
em08/11/2026; valores/limites são retratos sujeitos a nova cotação, impostos,
câmbio, região e aprovação explícita de teto. Nenhuma conta foi provisionada.

## Alternativas

|Alternativa|Custo e limites|Recuperação/portabilidade|Risco e decisão|
|---|---|---|---|
|React estático + Supabase gerenciado + SMTP externo + backup cifrado separado|Supabase Free:500MB banco,5GB egress,1GB arquivos e pausa após semana inativa. Pro anunciado a partir deUS$25/mês,primeiro projeto incluído,excedentes cobrados|SQL/migrations exportáveis; backup diário Pro7dias não substitui cópia independente|Candidata prioritária, não aprovada. Plano grátis não garante disponibilidade nem backup diário operacional|
|Mesma aplicação em hospedagem estática e PostgreSQL/Auth autogerenciados|Servidor,disco,egress,domínio,mail e tempo de operação; cotação pendente|Maior controle e obrigação de testar versões,segredos,patches e restore|Complexidade/plantão maiores; não recomendado assumir operação por economia nominal|
|Somente ambiente local sintético|Sem serviço pago novo; máquina/disco/energia do proprietário|Ensaio cifrado fora do volume,restore temporário isolado|Única alternativa executada nesta rodada; não recebe terceiros nem substitui operação hospedada|

SMTP candidato Resend publica limite gratuito100mensagens/dia e retenção30dias
na tabela consultada. Não é autorização de envio nem garantia de entrega;
domínio,SPF/DKIM/DMARC,localização,suboperadores,retenção e custos precisam
de revisão. SMTP local não usa relay nem destinatário real.

Cloudflare Pages/R2 permanecem candidatos sem configuração. Armazenamento de
backup exige preço de armazenamento/operações/tráfego,região/jurisdição,
criptografia no cliente,controle de acesso e política de chaves. R2 tem cobrança
por armazenamento e operações; não presumir zero por haver franquia. Hospedagem
estática não inclui automaticamente banco,SMTP,observabilidade ou restauração.
Monitoramento externo continua ausente; qualquer integração precisa aceitar
apenas o contrato sanitizado,sem corpos RPC ou dados financeiros.

Fontes oficiais:
- [Supabase preços](https://supabase.com/pricing)
- [Supabase backups](https://supabase.com/docs/guides/platform/backups)
- [Pausa de projetos gratuitos](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Resend preços](https://resend.com/pricing)
- [R2 preços](https://developers.cloudflare.com/r2/pricing/)

## Matriz de acesso e dados

|Ator|Pode|Não pode|
|---|---|---|
|Titular autenticado/reautenticado|Solicitar/baixar/revogar pacote próprio; simular consequências|Exportar B,espaço compartilhado por membership ou dados secretos Auth|
|Participante revogado|Nova sessão comprovada: somente canal próprio de privacidade|Recuperar acesso financeiro só por relogar; usar sessão antiga para direitos|
|Anônimo|Nenhuma RPC M5|Download,convite administrativo,controle de incidente ou retenção|
|Operador técnico local|Emitir convite sintético,revogar,suspender,registrar incidente e ensaiar restore|Usar esses controles como autorização de terceiros,erasure ou produção|
|Navegador|Chave pública local e sessão própria existente|Service role,segredos administrativos,chave de backup,logs privados|

## Incidentes e retenção

Há diferença entre log operacional de duração curta e registro formal de
incidente. O controle local mantém preservation hold e não executa expurgo.
A ANPD informa regra de comunicação em três dias úteis para os incidentes
abrangidos pelo regulamento,ressalvada legislação específica, e conservação
dos registros por ao menos cinco anos. Aplicabilidade,qualificação do agente,
marco de conhecimento,comunicações e exceções exigem revisão jurídica; não
deduzir dispensa para beta entre amigos nem aplicar14dias a toda evidência.

- [ANPD procedimento](https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis)
- [ANPD regulamento](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-aprova-o-regulamento-de-comunicacao-de-incidente-de-seguranca)
- [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)

O responsável futuro deve registrar conhecimento/classificação,conter e
preservar evidência mínima,avaliar titulares afetados,acionar apoio jurídico,
decidir comunicação,revogar credenciais e verificar recuperação antes de
retomar. O banco local guarda código/classificação/estado/histórico técnico,
sem narrativa livre com dados pessoais. Dossiê jurídico e canal externo ainda
precisam ser definidos. Nenhum comando administrativo é exposto ao cliente.

## Decisões ainda necessárias

1. Auditoria e autorização separada da eliminação irreversível,autoria,
   dependências,concorrência,backup e recuperação parcial.
2. Base legal,controlador/operadores,aviso de privacidade,retenção final,
   atendimento e revisão jurídica antes de dados reais.
3. Provedor,região,teto financeiro,limites de uso,suboperadores e suporte.
4. Custódia/rotação/recuperação de chaves,cópia externa e ensaio operacional;
   RPO24h/RTO48h continuam metas,sem SLA demonstrado.
5. Configuração Auth definitiva,verificação de posse por e-mail real,
   limites de abuso,recuperação assistida e outros canais de API.
6. Homologação Android/iOS/leitores físicos e HTTPS externo.
7. Aprovação técnica; depois aprovação de implantação; depois autorização
   individual de até cinco adultos. Uma aprovação não implica a próxima.

Orçamento mensal geral por categoria/rollover permanecem prioridade futura.
B13/B14/B15,Web Push e nativo continuam no roadmap,fora deste primeiro piloto.
