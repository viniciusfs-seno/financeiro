# Índice da documentação

## Referência pós-M5

A fundação M5 e as correções pós-M5 estão incorporadas. Gate A aprovado com
ressalvas. Gates B e C bloqueados. O estado atual registra a base e as provas.

- [Estado atual](ESTADO_ATUAL.md): módulos incorporados, SHA, evidência remota e limites.
- [Plano operacional OP-01–OP-06](S5_INFRA_PRIVACIDADE_E_DECISOES.md): dependências,
  critérios dos Gates B/C, decisões humanas e backlog funcional separado.
- [Contratos e ensaios para o primeiro acesso](S5_CONTRATO_OPERACIONAL_PILOTO.md):
  direitos, recuperação, segurança administrativa e critérios para a primeira participante.
- [Homologação da primeira participante](S5_HOMOLOGACAO_PRIMEIRO_ACESSO.md):
  roteiro local com origem parada e critérios do ambiente HTTPS.
- [Integração com o Muse (WhatsApp)](INTEGRACAO_MUSE.md): API local com chave por pessoa,
  leitura opcional e o que falta antes de ligar o Muse.
- [Critérios e homologação](S5_CRITERIOS_E_HOMOLOGACAO.md): provas técnicas e plano físico pendente.
- [Diagnóstico pós-M5](POST_M5_WEBKIT_DIAGNOSTICO.md): fixture temporal corrigida e
  observabilidade C06; causa inconclusiva na [issue25 aberta](https://github.com/viniciusfs-seno/financeiro/issues/25).
- [Contrato aprovado M5](S5_CONTRATO_BETA_LOCAL.md), [inventário](S5_INVENTARIO_DADOS.md)
  e [runbook local](S5_RUNBOOK_LOCAL.md): fronteiras funcionais e recuperação conservadora.

PRD/arquitetura/roadmap v1.0 são fontes originais de produto. Contratos e decisões
aprovados posteriores refinam os recortes; propostas não aprovadas não viram
regras por constarem do roadmap. Relatórios mantêm SHAs e autorizações de cada
rodada; não são substituídos pelo sucesso do CI atual.

## Registros históricos de implementação e auditoria

- [Auditoria independente M5](S5_AUDITORIA_INDEPENDENTE.md): reproduções,correções,61migrations,provas finais e gates locais.

Fotografia de 08/11/2026: M4 incorporada pelo PR22/main519f43a; M5 então local:

- [Contrato M5 aprovado](S5_CONTRATO_BETA_LOCAL.md): decisões e gates independentes.
- [Inventário de dados](S5_INVENTARIO_DADOS.md): base55migrations e escopos de exportação.
- [Relatório M5](S5_RELATORIO_IMPLEMENTACAO.md): implementação,provas,SHAs e limites.
- [Critérios e homologação](S5_CRITERIOS_E_HOMOLOGACAO.md): automação versus validação física.
- [Runbook local](S5_RUNBOOK_LOCAL.md): dados sintéticos,backup/restore,direitos e incidentes.
- [Infraestrutura e decisões posteriores](S5_INFRA_PRIVACIDADE_E_DECISOES.md): custos candidatos,privacidade e gates ainda não aprovados.

Os estados de M4 local/Draft abaixo são históricos e foram sucedidos pelo merge.

M4 local aprovada em06/11/2026, sobre main pós-PR21 `1235ac5`:

- [Auditoria independente M4](S4_M4_AUDITORIA_INDEPENDENTE.md): revisão local
  posterior,AM4-01/cache real,correção por hashes,regressões,privacidade,
  preferências/upgrade populado e gates para decisão futura de publicação.
- [Relatório e critérios M4](S4_M4_RELATORIO_IMPLEMENTACAO.md): recorte aprovado,
  PWA/cache/offline/atualização, preferências privadas, recuperação, regressões,
  defeitos corrigidos, riscos e plano de homologação Android/iOS. Sem publicação,
  Web Push real, nativo ou M5.

M3 integrada e auditoria pré-Draft —04/11/2026:

-[Contrato técnico implementado](S4_M3_CONTRATO_TECNICO.md):13RPCs, modelo,
  segurança, protocolo transacional e limites publicados.
-[Relatório de implementação](S4_M3_RELATORIO_IMPLEMENTACAO.md): aprovação,
  commits, correções, testes reais, medições e gates locais.
-[Matriz de aceites/provas](S4_M3_CRITERIOS_E_EXEMPLOS.md):20critérios M3
  separados dos87históricos, sem aprovação automática por testes técnicos.
-[Auditoria adversarial](S4_M3_AUDITORIA_INDEPENDENTE.md): reproduções,
  correção aditiva, upgrade populado e gates locais/remotos qualificados.

| Arquivo | Função |
| --- | --- |
| `S4_M4_AUDITORIA_INDEPENDENTE.md` | Auditoria adversarial M4, reprodução/correção do precache, provas reais de redirects/duas abas/pedidos incertos, PostgreSQL e regressões; sem autorização de publicação |
| `S4_M4_RELATORIO_IMPLEMENTACAO.md` | Implementação local M4, aprovação M4-01–08, duas RPCs de preferências, privacidade PWA, critérios técnicos, riscos, evidências e gates; não é homologação física |
| `S4_M3_PACOTE_APROVACAO.md` | Contrato funcional D01-A–D11-A aprovado com cinco esclarecimentos; elaboração histórica e alternativas preservadas |
| `S4_M3_MATRIZ_DECISOES.md` | D01–D11: alternativas A/B/C, recomendações, impactos UX/banco/API, riscos, casos-limite e provas necessárias |
| `S4_M3_ARQUITETURA_PROPOSTA.md` | Reuso S0–Central, modelo conceitual, leitura/cobertura, segurança/COMMIT, fluxos e checkpoints de uma futura macroentrega |
| `S4_M3_CRITERIOS_E_EXEMPLOS.md` |17 exemplos em centavos,20 critérios M3 NE e estratégia futura de domínio/SQL/HTTP/concorrência/UX/escala |
| `specs/01_PRD_v1.0.md` | Fonte de verdade: produto, visão, jornadas, requisitos |
| `specs/02_ARQUITETURA_E_REGRAS_v1.0.md` | Fonte de verdade: domínio e arquitetura, importação, segurança |
| `specs/03_ROADMAP_E_CRITERIOS_v1.0.md` | Fonte de verdade: marcos, backlog, critérios de aceite |
| `DECISOES_S0.md` | Convenções e limites técnicos da fundação S0 |
| `ESTADO_ATUAL.md` | Referência vigente S0–M5 incorporadas, CI pós-merge PR24, Gates A/B/C e cronologia histórica preservada |
| `S4A_M1_CORRECAO_C13_PR18.md` | P2 Codex do PR18: prova histórica completa LF-02 versus alocações atuais, migration36 aditiva, reprodução antes/depois, oráculo T1, segurança/COMMIT/MVCC e regressões |
| `S4A_M1_M2_PLANO_INTEGRACAO.md` | Histórico de preparação e execução pós-merge PR18:15 commits M2 com rastreabilidade, conflitos documentais,36 migrations herdadas, revalidação e condições futuras sem iniciar M3 |
| `S4A_M2_RELATORIO_INTERFACE.md` | Interface local C01–C14/Q01–Q06, Central, recuperação em memória, mobile, provas de componente/HTTP/E2E, limites e transporte futuro exclusivo da M2 |
| `S4A_M2_AUDITORIA_FINAL.md` | Auditoria integrada de02/11: CI M1 bloqueado antes do runner por cobrança/limite, correções M2 reproduzidas, recuperação/metadata1000, UX, novas regressões e transporte futuro condicionado ao merge M1 |
| `S4A_M1_RELATORIO_MOTOR_OPERACIONAL.md` | Macroentrega local do backend C01–C14/Q01–Q06: arquitetura real, contratos, provas SQL/HTTP/concorrência, carga, riscos e gates; sem frontend S4 ou publicação automática |
| `S4A_M1_AUDITORIA_INDEPENDENTE.md` | Revisão posterior de bad2cf0 e fechamento C04: bloqueio Docker histórico, reprodução/correção multissegmento e regressões posteriores; limites AT/escala preservados |
| `FEEDBACK_STAKEHOLDER_20261028.md` | Descoberta FB-F01–FB-F06, histórias, exemplos, riscos, aceites propostos e decisões D01–D20; sem aprovação funcional nova ou implementação |
| `PLANO_MACROENTREGAS_POS_M1.md` | Organização proposta M2/M3/M4, dependências reais, protótipos textuais, gates e limites; sem renomear contratos históricos ou autorizar novas funcionalidades |
| `S4A_M1_MATRIZ_COBERTURA.md` | Rastreabilidade individual A01–A87: operações, invariantes, testes, camadas comprovadas e limites; todos os aceites integrais continuam NE |
| `S4A_T1_RELATORIO_DOMINIO.md` | Implementação local autorizada de domínio puro T1, interfaces, cobertura parcial A01–A87, validações e pendências para T2 |
| `S4A_T2_RELATORIO_INTEGRIDADE.md` | Retomada local T2: transporte de portas, instalação real F01–F13, guardas/RLS/COMMIT, falhas e correções, regressões e gates; WIP histórico preservado, sem iniciar T3 |
| `S4A_T2_AUDITORIA_FINAL.md` | Auditoria final independente T2: F05, manifestos, ACL/BYPASSRLS, três correções físicas P2, novas regressões e limites das provas; preparação de revisão sem publicação |
| `S4_PLANO_PRELIMINAR.md` | Proposta histórica S4-A–F anterior às diretrizes preliminares; divisão A/B original preservada, sem implementação autorizada |
| `S4_ANALISE_DECISOES.md` | Análise histórica P4-01–P4-12, alternativas, impactos e 17 lacunas; alcance dos aceites posteriores no registro de decisões |
| `S4_REGISTRO_DECISOES.md` |20 aceites A-DC/AJ/PF/LF/DF-01 e fronteiras; P4-01/08/09 permanecem pendentes; execução técnica posterior T1/T2/M1 documentada nos relatórios |
| `S4_A_CONTRATO_RECORRENCIAS.md` | Contrato funcional consolidado; LF-01 reabre D desconhecido, LF-02 encerra por estorno integral comprovado sem dispensa |
| `S4_A_CRITERIOS_ACEITE.md` |79 cenários anteriores preservados e8 DF-01:87 cenários integrais NE; provas parciais T1/T2/M1 nos relatórios e matriz M1 |
| `S4_A_DESENHO_TECNICO_PROPOSTO.md` | Desenho de referência: inventário, geração híbrida, RLS/locks/COMMIT e riscos; autorizações/implementação/provas posteriores estão nos relatórios T1/T2/M1 |
| `S4_A_AUDITORIA_TECNICA.md` | Oito achados/severidades preservados; seção10 reavalia19 decisões, protocolos e gate A de submissão; sem resolução empírica |
| `S4_A_PROTOCOLOS_INTEGRIDADE.md` | Referência IN/L/OP/PG de locks/releitura, manifesto, RLS/COMMIT e capacidade; alcance efetivamente implementado/testado discriminado nos relatórios T2/M1 |
| `S4_A_MODELO_FISICO_PROPOSTO.md` | Referência física F01–F13, FKs/índices/guardas e privilégios; instalação T2 e evolução operacional M1 nos relatórios, sem reescrever esta proposta histórica |
| `S4_A_CONTRATOS_OPERACOES_PROPOSTOS.md` | Catálogo C01–C14/Q01–Q06 autorizado e implementado localmente na M1; tipos JSON estritos e exceções materiais das assinaturas SQL registradas no checkpoint vigente |
| `S3_PLANO_IMPLEMENTACAO.md` | Plano S3-A–D aprovado e fotografia da base antes da implementação |
| `S3_CONTRATO_IMPORTACAO_RECONCILIACAO.md` | Contrato D1–D7 aprovado explicitamente, com alternativas históricas |
| `S3_CRITERIOS_ACEITE.md` | Matriz de cenários e sequência de validação; resultados no relatório |
| `RELATORIO_S3.md` | Encerramento pós-merge, cinco migrations, CI/revisão finais, validações e relatórios históricos preservados |
| `AUDITORIA_PREVENTIVA_S3.md` | Histórico de auditorias de parsing, identidade, cadeia financeira e desempenho SQL; evidências, correções e hipóteses inconclusivas preservadas |
| `RELATORIO_S3_PREPARACAO.md` | Histórico do checkpoint anterior à aprovação D1–D7 |
| `S3_CONTRATOS_RPC.md` | Assinaturas, payloads, replay, locks, guardas e privacidade |
| `GUIA_USO_LOCAL_S3.md` | Importar exemplos fictícios, revisar, vincular, confirmar, reimportar e desfazer |
| `RELATORIO_MANUTENCAO_POS_S2.md` | Segurança npm, Actions, compatibilidade e resultados efetivos da manutenção |
| `CHECKLIST_VALIDACAO_MANUAL.md` | Roteiro humano S0–S3 pendente, importação/reconciliação/desfazer, acessibilidade e registro de falhas |
| `DIAGNOSTICO_WINDOWS_S2.md` | Histórico da causa CRLF/LF, correção incorporada e regressões Windows |
| `S2_PLANO_IMPLEMENTACAO.md` | Plano D1–D6 aprovado: cartões/calendário, contratos e matriz de aceite; resultados no relatório consolidado |
| `S2_CONTRATO_CORRECOES_E_INTEGRIDADE.md` | Complemento aprovado: correções, créditos e prevenção de diário sem agenda |
| `RELATORIO_S2.md` | Implementação consolidada S2, testes efetivos, avaliação de aceite e limitações |
| `GUIA_USO_LOCAL_S2.md` | Cartões, calendário, prévia, pagamentos, estornos, correções e recuperação no ambiente descartável |
| `RELATORIO_S2_EM_ANDAMENTO.md` | Histórico da primeira alteração de domínio, anterior à aprovação do complemento |
| `RELATORIO_S1.md` | Conclusão consolidada S1, testes efetivos, capturas e avaliação de aceite |
| `GUIA_USO_LOCAL_S1.md` | Jornadas locais fictícias e recuperação de falhas |
| `S1_D_CONTRATO_COMPENSACAO.md` | Contrato aprovado de inversão e substituição atômicas, com trilha |
| `RELATORIO_S0.md` | Evidências de execução, critérios de aceite e limites da S0 v0.2 |
| `S1_PLANO_IMPLEMENTACAO.md` | Fatias S1-A–E, dependências e limites de aprovação |
| `S1_UX_E_DESIGN_SYSTEM.md` | Diretrizes de UX, navegação e tokens |
| `RELATORIO_S1_A.md` | Entrega visual, testes executados, capturas e limitações |
| `S1_B_CONTRATO_ONBOARDING.md` | Contrato aprovado: onboarding atômico, idempotência, contas técnicas e leitura exata |
| `S1_B_PLANO_IMPLEMENTACAO.md` | Etapas aprovadas, Auth local, UX e matriz de testes S1-B |
| `RELATORIO_S1_B.md` | Implementação local, evidências efetivas, aceite e limitações |
| `AMBIENTE_LOCAL_S1_B.md` | Login fictício local, configuração pública, builds e testes integrados |
| `S1_C_CONTRATOS_FINANCEIROS.md` | Contratos de movimentações, conta adicional, categorias auditáveis e leitura exata |
| `S1_C_PLANO_IMPLEMENTACAO.md` | Etapas, UX, testes futuros, critérios de aceite e decisões pendentes S1-C |
| `RELATORIO_S1_C1.md` | Entrega SQL C1, contratos efetivos, locks, resultados locais e limites; sem UI C2–C5 |
| `RELATORIO_S1_C2.md` | Conta manual adicional no navegador, recuperação, precisão, capturas e testes; sem C3–C5 |
| `AMBIENTE_LOCAL_S0.md` | Ferramentas fixadas e reprodução segura do Supabase local |
| `RELATORIO_PORTAS_LOCAIS.md` | Manutenção local autorizada15420–15423, proteções de destino, regressões reais e reversão; sem mudanças financeiras |
| `GUIA_VSCODE_GIT_CODEX.md` | Extração, VS Code, GitHub e Codex no Windows |
| `PRIMEIRA_MENSAGEM_CODEX.md` | Prompt para abrir a próxima tarefa com Codex |
| `TESTES_LOCAIS.txt` | Relatório original das verificações S0 |
| `README_S0_ORIGINAL.md` | README preservado do pacote técnico original |
| `referencia/Especificacao_Financeiro_v1.0.docx` | Documento completo editável para leitura humana |
| `referencia/Especificacao_Financeiro_v1.0_completa.md` | Consolidação em um único Markdown |
| `referencia/README_PACOTE_ESPECIFICACAO.md` | Instruções do pacote de especificação original |

O projeto deve **manter apenas um conjunto canônico de requisitos** em `docs/specs/`. As versões consolidadas em `docs/referencia/` foram incluídas para preservação e consulta; não altere ambas independentemente. Antes de desenvolvimento com agente, leia a fotografia de estado `ESTADO_ATUAL.md`.

Checkpoint M2 integrada: [PR Draft19](https://github.com/viniciusfs-seno/financeiro/pull/19), transporte pós-PR18 e correção CR-M2-01 documentados nos relatórios M2. CI e revisão novos devem ser consultados no SHA publicado.

## Central de Contas pós-PR19 — implementação e auditoria

- [Contrato funcional aprovado da Central](CENTRAL_CONTAS_CONTRATO_FUNCIONAL_PROPOSTO.md): deliberação expressa D17-A/D18-A/D19/D13-A, alternativas históricas e limites.
- [Relatório da Central](CENTRAL_CONTAS_RELATORIO.md): base c8f6b59, implementação, ambiente, provas e gates efetivos; preparação histórica preservada.
- [Matriz de provas técnicas CC01–CC09](CENTRAL_CONTAS_MATRIZ_TESTES.md): domínio, SQL, HTTP, concorrência e UI, com limites de generalização e homologação.
- [Interfaces da Central](CENTRAL_CONTAS_INTERFACES.md): catálogo fechado de ações,12 RPCs, prévia/replay, consultas, cobertura e fronteiras de segurança.
- [Auditoria independente da Central](CENTRAL_CONTAS_AUDITORIA_INDEPENDENTE.md): instalação concorrente populada, pausas, D da prévia, correções aditivas, advisors, regressões e revisão/publicação Draft.
