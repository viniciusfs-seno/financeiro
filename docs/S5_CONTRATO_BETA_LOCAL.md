# M5 — contrato aprovado para implementação exclusivamente local

Base: `519f43a84fe167f5b1d477d74854f30ecb069640`, PR22 incorporado.
CI pós-merge 42481570087 confirmado em 08/11/2026: core, database, web e
first-use concluídos com success. Não reatribuir essas execuções a código M5.

## Autoridade e gates

O proprietário aprovou M5-01–08 com restrições. Uma branch `feat/s5-beta-local`.
Implementação técnica, implantação e início de convites são três deliberações
independentes. Nesta rodada somente a primeira está autorizada, com dados
sintéticos, e-mail local e banco descartável protegido. Sem push/PR, merge,
deploy, banco hospedado, contratação, e-mail real, terceiros ou beta operacional.

Até cinco participantes adultos e um espaço pessoal por participante são o
recorte FUTURO. Membership não autoriza exportar espaço de terceiro. B13/B14,
XLS/XLSX/PDF, Web Push e nativo ficam posteriores. Orçamento mensal geral por
categoria e rollover continuam no roadmap, com prioridade funcional explícita.

## C0–C5 e contratos

- C0: inventário versionado de schemas, dados e dependências; responsabilidades.
- C1: exportação pessoal ou de espaço próprio, snapshot único, JSON/JSONL
  canônico versionado, CSV protegido, centavos exatos, manifesto com contagens,
  hashes, versão e fusos. Recusar schema desconhecido, truncamento e escopo
  incompleto. Nenhum segredo de autenticação, payload de sessão ou dado alheio.
  Reautenticação deve ser comprovada pelo servidor, não por parâmetro cliente.
  Defaults provisórios: 5 minutos de reautenticação, 24 horas para temporários.
  Downloads privados, no-store e fora do SW; protocolos auditáveis.
- C2: solicitar, inspecionar dependências, acompanhar e simular exclusão.
  **Eliminação irreversível permanece desabilitada.** Não apagar diário ou
  identidade, não desabilitar triggers globalmente, não expor bypass ao cliente.
  Pedido incerto não é presumido cancelado; bloqueio deve preservar replay e
  exigir reconciliação. Soft-delete não é eliminação. Execução futura requer
  auditoria própria de autoria, referências, concorrência, privilégios e backups.
- C3: backup/restore local isolado com identidades sintéticas, schema, dados,
  funções, RLS/ACL, recibos e versões. Inventário de objetos/configuração/segredos
  separado. Cópia fora do volume de origem, integridade antes de restaurar,
  exclusões e revogações reaplicadas antes de abrir acesso. RPO24h/RTO48h são
  metas, não SLA nem prova de prontidão operacional.
- C4: convite individual, 7 dias provisórios, uso único e aceitação concorrente;
  e-mail verificado via servidor local. Elegibilidade no servidor, não por
  user_metadata. Revogação deve negar token antigo, sem confiar só em signOut.
  Preservar o harness legado e impedir envio para destinatário real.
- C5: testes adversariais de isolamento, snapshot, completude, corrupção,
  revogação, concorrência, cache, replay e regressões financeiras; Chromium e
  WebKit. Homologação física/HTTPS externo não foi autorizada nem executada.

## Retenção, privacidade e operação

Não persistir originais de extratos. Não colocar dados financeiros, JWTs,
cookies, senhas, documentos ou corpos RPC em logs. Separar logs operacionais
de incidentes formais. A janela técnica de14dias não é política universal nem
pode expurgar evidência sujeita a conservação. Registros formais e exceções
dependem de finalidade/base e revisão jurídica; não presumir dispensa por beta
entre amigos. Não escolher unilateralmente prazo legal de retenção.

Arquitetura gerenciada é candidata, não escolha/contratação. Custos, região,
transferência internacional, fornecedores, orçamento e responsáveis dependem
de deliberação. Android/iOS físicos e leitores reais permanecem pendentes.
Instabilidade histórica WebKit, limites AT-01/AT-06 e escala P3 preservados.

## Critérios de conclusão

Nunca marcar pacote incompleto como completo. Falha não escreve dinheiro.
CSV não interpreta fórmula; revogação e expiração negam download; A/B/anônimo
isolados; restore não reativa acesso revogado; convite não duplica participante;
pedido financeiro não recebe UUID substituto; SW não persiste exportações.
55 migrations incorporadas não podem ser editadas. Novas estruturas são
aditivas. Nenhum writer histórico será alterado para facilitar direitos/backup.
Relatório deve distinguir provas locais, simulações, dependências e bloqueios.
