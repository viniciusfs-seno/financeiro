# M5 — infraestrutura candidata, privacidade e decisões posteriores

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
