# Contratos e ensaios para o primeiro acesso ao piloto

Proposta técnica para OP-01, OP-02 e OP-05, acompanhada de provas locais com dados
sintéticos. O objetivo inicial é uma participante adulta nominalmente autorizada,
com um único espaço pessoal. O limite aprovado para o piloto continua sendo cinco.
As decisões de implantação e de convite são registradas separadamente.

## OP-01 · Direitos, escopo e retenção

| Etapa | Contrato proposto | Evidência exigida |
| --- | --- | --- |
| Receber | Gerar protocolo opaco e registrar tipo, titular verificado, escopo, responsável e data. Responder sem confirmar a existência de terceiros. Solicitação assistida exige verificação equivalente. | Titular A, titular B e anônimo exercitados; cada um recebe apenas o resultado que lhe é permitido. |
| Conferir | Resolver a propriedade no servidor. Separar identidade de acesso, espaço pessoal, registros financeiros e cópias exportadas. Interromper diante de espaço compartilhado, titularidade incerta, preservação ou pedido financeiro de resultado incerto até reconciliar o estado. | Manifesto de escopo vinculado à versão e revisão que foram avaliadas. Recusa comprovada quando escopo ou revisão muda. |
| Exportar | Usar snapshot privado com reautenticação. Verificar completude e integridade antes da entrega. Se o limite técnico impedir uma exportação completa, encaminhar para canal assistido com os mesmos controles. Registrar a entrega ou a pendência no protocolo. | Isolamento A/B e anônimo, cópia expirada e revogada recusadas, snapshot consistente e sem escrita financeira. Cópias já baixadas ficam sob custódia do titular. |
| Avaliar eliminação | Simular por classe de dado e dependência. Registrar o que pode sair, o que requer conservação fundamentada e o que depende de decisão. Para fatos encadeados, exigir plano de preservação de referências e integridade contábil. | Inventário revisado, simulação sem efeito financeiro, política de retenção revisada e plano de exceção aprovado por responsável. |
| Executar no futuro | Executor separado do cliente e sujeito a autorização específica por escopo e revisão. Bloquear novas escritas no escopo durante a execução. Reconciliar pedidos em curso. Registrar fases que possam ser retomadas com idempotência, com prova de quais sistemas foram concluídos. | Provar concorrência, falha parcial, retomada sem repetir etapas concluídas e reaplicação após restore. Tratamento definitivo e retenção passam por revisão jurídica e de segurança antes de receber dados reais. |

Para o executor futuro, as fases propostas são recebido, verificado, planejado,
autorizado, execução, verificação e encerramento. Uma falha após uma fase efetiva
deixa o protocolo pendente de reparação. Um relatório de inventário, anonimização
parcial ou bloqueio de acesso por si só não encerra a eliminação. A tabela de
retenção deve ter por classe: finalidade, base a revisar, prazo ou evento de
término, evidência de expurgo, exceção de preservação, responsável e tratamento
das cópias restauradas. Os prazos continuam abertos à revisão jurídica.

## OP-02 · Recuperação com revogações preservadas

O ensaio local atual usa backup cifrado e overlay v2 vinculado pelo hash ao backup.
O overlay vem de uma origem ainda disponível. Perda total exige uma fonte
independente para recuperar as decisões posteriores. A proposta operacional é:

1. Manter um registro append-only de decisões de revogação de participante,
   convite e exportação em domínio de falha independente do banco e do backup.
   Cada registro leva tipo, identificador técnico, sequência e versão. Registrar
   uma futura eliminação como classe separada, quando houver executor aprovado.
2. Ativar um bloqueio de acesso ao escopo antes de iniciar a revogação. Registrar
   a intenção durável e aplicar no banco de forma idempotente antes de confirmar.
   O bloqueio deve sobreviver à falha do processo e poder ser consultado pelo
   controle de acesso. Se apenas a intenção foi gravada, reconciliá-la antes de
   remover esse bloqueio. Se o registro estiver indisponível, manter o bloqueio e
   suspender a confirmação. Esse mecanismo precisa de prova própria.
3. Usar autenticação criptográfica e um ponto de controle recuperável sob custódia
   independente. Validar continuidade, origem e ordem antes do replay. Uma cópia
   válida mas mais antiga que o último ponto confirmado é insuficiente. Chave e
   credencial de armazenamento devem ter recuperação e rotação ensaiadas.
4. Restaurar em destino isolado, manter admissão desabilitada, reaplicar as
   decisões e conferir saldos, referências, privilégios, isolamento e replay.
   Nenhuma sessão anterior volta. Somente reabrir com verificação independente
   das evidências e registro de quem assumiu a operação.
5. Se uma revogação não encontra o vínculo esperado na cópia, manter o restore
   fechado com `M5_RESTORE_REVOCATION_TARGET_MISSING`, preservar a decisão fora da
   cópia e encaminhar para resolução administrativa. Não fabricar participante
   ou convite. Esse cenário continua pendente mesmo com o diário íntegro.

Aceite antes de uma operação real: recuperar sem a origem, provar que decisão
perdida ou revertida bloqueia abertura, provar acesso negado a convites,
participantes e exports revogados. Medir tempo até reabertura segura e idade do
último ponto recuperável. As metas preliminares são RTO ≤ 48 h e RPO ≤ 24 h. A
janela de recuperação financeira não dispensa decisões de revogação já confirmadas.

## OP-05 · Fronteiras administrativas e de revisão

| Superfície | Controle proposto | Verificação antes do piloto |
| --- | --- | --- |
| Acesso da participante | Admissão nominal, sessão verificada e checagem server-side. Manter o canal de direitos separado do acesso financeiro. | Em homologação, provar recusa de conta não convidada, sessão antiga e acesso A/B por cada canal exposto, incluindo APIs auxiliares caso habilitadas. |
| Administração | Acesso nominal mínimo, autenticação reforçada e token de curta duração. Separar emissor, custodiante e verificador onde houver disponibilidade. Impedir credenciais administrativas no cliente. | Inventário efetivo de funções, schemas, grants indiretos, owners, RLS, `SECURITY DEFINER` e `search_path`. Registrar operações de administração e atribuir responsáveis por revisão e suspensão. |
| Restore e chaves | Origem, backup, registro de revogações e custódia não devem compartilhar uma única falha. Destino isolado até liberação. | Ensaio de perda total, rotação, falha de autorização, mídia inválida e retorno bloqueado. Separar resultados de integridade e autorização. |
| Privacidade e incidentes | Minimizar conteúdo, usar protocolo e categorias técnicas em registros de operação. Separar evidências formais de incidentes de logs comuns. | Revisão especializada com versão e escopo. Revisão jurídica de aviso, papéis, finalidades, retenção, fornecedores, direitos e incidentes. Responsáveis e canais de suporte testados. |

Achado que exponha dados, quebre integridade financeira ou reative acesso
revogado impede a abertura. Suspensão deve preservar evidências e canal de direitos
autorizado, com teste de retorno antes de reabilitar acesso financeiro.

## Evidência local · 30/11/2026

Rodada em ambiente sintético sobre a base `087a627`, Node 24.22.1 e banco
local protegido. **20/20**, incluindo quatro testes de restore, catálogo de
permissões, admissão HTTP e privacidade. O restore executou em contêiner sem
rede ou portas externas e confirmou integridade do diário, replay e ausência
de sessões reativadas nos cenários concluídos.

A prova nova baixou um pacote válido na origem, fez backup, revogou a cópia e
testou duas restaurações isoladas. Sem o overlay, a prova recusou o resultado
por faltar evidência da revogação. Com o overlay correto, o registro restaurado
estava revogado e ainda dentro do prazo, e a RPC recusou a entrega mesmo com
uma sessão fresca do titular. A reaplicação foi idempotente. O verificador de
restore ganhou uma prova fixa de recusa de download, sem SQL fornecido pelo
chamador. Nenhuma migration ou writer financeiro mudou.

Reprodução local, em sequência após `node scripts/local-db.mjs start`:

```sh
node --test --test-concurrency=1 scripts/tests/m5-restore-live.test.mjs supabase/tests/privacy-package.test.mjs supabase/tests/beta-admission-http.test.mjs supabase/tests/backup-security.test.mjs
```

O ensaio mantém a origem disponível e usa o overlay do harness. A custódia e o
registro independentes ainda exigem implementação e ensaio de perda total.

## Decisão de primeira usuária

| Marco | Estado inicial | Prova necessária para avançar |
| --- | --- | --- |
| Fundação técnica | Gate A aprovado com ressalvas | Manter regressões verdes e limites documentados. |
| Preparação local | Ensaios de exportação, revogação e restore sintético | Fechar a matriz de decisão de direitos/retenção e provar recuperação independente e recusa segura. |
| Homologação externa sintética | Pendente | Selecionar ambiente e responsáveis, validar domínio/HTTPS, identidade/e-mail, limites, observabilidade e custo. Executar OP-06 com dispositivos reais e dados sintéticos. |
| Gate B · Implantação | Bloqueado | Evidências OP-01 a OP-06, incluindo backup externo recuperável, pareceres, suporte e suspensão. Aprovar configuração e orçamento antes do uso real. |
| Gate C · Primeiro convite | Bloqueado | Gate B aprovado, participante nominal confirmada, aviso e canal de direitos disponíveis. Confirmar convite individual com prazo, plano de saída, canal de ajuda e botão de suspensão operacional antes de enviar. |

Registrar a decisão de ir ou parar para cada marco com SHA, execução/sistema
testado, responsável e evidência sanitizada. Critérios de entrada na operação e
matriz completa em [infraestrutura e decisões](S5_INFRA_PRIVACIDADE_E_DECISOES.md).
