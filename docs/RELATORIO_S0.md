# Relatório técnico — conclusão da S0 local

**Data: 14/10/2026. Branch: `feat/s0-validacao-supabase`.**

**Avaliação:** a fundação financeira está aprovada nos cenários testados no
ambiente local descartável e no CI do GitHub Actions. Não há falha grave conhecida
pendente nesses cenários. A execução #3 do workflow, para o PR #1, foi aprovada
em 14/10/2026. Não houve Supabase hospedado, deploy ou avanço para S1.

## Alterações entregues

| Área | Resultado |
|---|---|
| Ambiente | Ferramentas fixadas, lockfile, configuração local e comandos que verificam o destino descartável |
| Domínio | Datas calculadas respeitam 1900–9999; chaves e descrições seguem a normalização SQL; limites monetários testados |
| Diário | Migration incremental; balanceamento diferido em cabeçalhos e novas linhas, com serialização por lançamento |
| RPC | Mesmo UUID após retry, inclusive após arquivamento; erros explícitos; contas bloqueadas contra arquivamento durante postagem nova |
| Saldos | View acumulada preservada e nova RPC com data de corte inclusiva, `SECURITY INVOKER` e soma SQL exata |
| Segurança | RLS e privilégios testados por papel; funções privadas restritas; índices de FKs faltantes adicionados |
| Automação | Suítes PostgreSQL/HTTP/concorrência e workflow sem credenciais remotas ou deploy |

O original `20261014190000_s0_foundation.sql` foi preservado. As correções estão em
`20261014200000_s0_integrity.sql`. Convenção de sinais, BRL/centavos, proprietário
único, seis tipos de evento e assinatura de `post_financial_event` foram mantidos.
O complemento de decisões registra a consulta aditiva e a normalização de textos.

## Execução efetivamente realizada

Ambiente: Windows/PowerShell, Node `24.14.0`, npm `11.9.0`, Rancher Desktop/rdctl
`1.24.0`, Docker Engine `29.5.3`, Supabase CLI `2.121.0` e PostgreSQL `17.11`.
Versões, imagens e instruções: [AMBIENTE_LOCAL_S0.md](AMBIENTE_LOCAL_S0.md).

Após instalação limpa pelo lockfile, `npm run verify:s0` terminou com **exit code 0**:

| Comando | Resultado |
|---|---|
| `npm ci --ignore-scripts --no-fund` | Aprovado; auditoria npm reportou zero vulnerabilidades |
| `npm run lint` | Aprovado |
| `npm run typecheck:domain` | Aprovado, com compilador local fixado |
| `npm test` | **11 passaram, zero falhas/skips** |
| `npm run db:start` | Stack local iniciada; sem uso de plataforma hospedada |
| `npm run db:reset` | Aprovado; ambas as migrations aplicadas do zero no banco autorizado |
| `npm run test:sql` | Suíte original aprovada via `psql`, incluindo T01/T03/T04/T10/T11; `ROLLBACK` executado |
| `npm run test:db` | **12 cenários passaram, zero falhas/skips** |
| `npm run db:lint` | Sem warnings/erros nas funções de `public,private` |
| `npm run db:advisors` | Splinter oficial: dois achados revisados, nenhum bloqueante |
| `npm run db:stop` | Aprovado após a validação; stack do projeto parada |

### Evidência da execução no GitHub Actions

- **PR:** [#1 — validação da S0](https://github.com/viniciusfs-seno/financeiro/pull/1).
- **Execução:** [Validação S0 local — run #3](https://github.com/viniciusfs-seno/financeiro/actions/runs/38628525965), concluída com **success** em 14/10/2026, referente ao commit `0ab8342aaa688aaa486719e94f18793917d8bbca`.
- **Job `core`:** **success**; checkout, `npm ci --ignore-scripts` e `npm run check` concluídos. Lint, tipagem e **11/11 testes de domínio** aprovados.
- **Job `database`:** **success**; stack Supabase local, reset/migrations, `test:sql`, **12/12 testes de integração**, `db:lint`, `db:advisors` e `db:stop` concluídos.
- **Splinter no CI:** dois achados conhecidos, sem bloqueantes (WARN de `SECURITY DEFINER` justificado e INFO de índice sem uso).
- Foram observados avisos não bloqueantes sobre runtime das Actions e cache npm concorrente. Não afetaram a execução ou o resultado dos testes.

Essa verificação comprova a reprodução da suíte em runner do GitHub, **não** equivale a auditoria de produção, testes em projeto Supabase hospedado ou validação de dados financeiros reais.

Os doze cenários de integração verificam:

1. Leitura própria e isolamento A/B em todas as tabelas, view e RPC de corte;
   escrita cruzada e postagem no espaço alheio recusadas.
2. Anônimo sem leitura/escrita financeira; usuário autenticado sem identidade sem
   dados e sem autorização nas RPCs.
3. Escrita direta no diário/membership, exclusão e mudança de proprietário/tipo
   bloqueadas; imutabilidade de cabeçalhos e linhas, inclusive com escrita administrativa.
4. Parâmetros inválidos recusados e ausência de registros parciais. Falha injetada
   na linha de crédito reverte também o cabeçalho e a linha de débito.
5. Cabeçalho incompleto e inserção posterior desbalanceada recusados na conferência
   diferida; FKs entre espaços e linhas de valor zero recusadas.
6. Retry retorna o mesmo UUID após arquivamento; conteúdo divergente falha;
   operação nova com conta arquivada falha.
7. Saldo antes/dentro/depois da data de corte, sinais contábeis, contas vazias,
   eventos futuros postados e diferença para o acumulado integral.
8. Soma exata `9900000000000001` centavos, além de `Number.MAX_SAFE_INTEGER`,
   conferida como texto pelo driver SQL, sem aritmética de ponto flutuante.
9. Catálogo: RLS nas cinco tabelas, grants mínimos, funções privadas sem execução
   pelos papéis da API, `search_path` fixo e view com `security_invoker`.
10. Oito postagens concorrentes com mesma chave geram um UUID; duas com payloads
    divergentes produzem um sucesso e um conflito; oito chaves distintas persistem
    separadamente, com total final de dez cabeçalhos e vinte linhas balanceadas.
11. Segunda transação observada esperando lock da primeira; após o commit,
    devolve o mesmo UUID. Não é apenas uma simulação sequencial de retry.
12. Auth/Data API locais com sessões reais de dois usuários sintéticos: criação
    autorizada de espaços/contas, RPC idempotente, leitura isolada, corte temporal,
    acesso cruzado negado e chamadas anônimas negadas.

T02 (parcelas) e T14 (calendário) são validados no domínio; distribuição por faturas
não foi implementada nem apresentada como validada na S0.

### Falhas encontradas durante a execução

- As regressões de calendário/chaves falharam antes da correção e passaram depois.
- Tentativas antes do término de bootstrap/reset falharam por tabelas/colunas
  ausentes. Não foram contabilizadas como aprovação; a execução final foi sequencial,
  após conclusão da inicialização.
- A primeira suíte completa de banco passou em 7/9 cenários. Dois expuseram a
  conferência diferida dependente da identidade ativa. A função privada passou a
  conferir o lançamento completo com privilégios controlados, sem conceder acesso
  ao chamador. A suíte ampliada final passou em 12/12.
- O Splinter inicialmente indicou FKs sem índice. Os índices foram acrescentados;
  os achados correspondentes desapareceram na execução final.

## Checks oficiais e decisão de segurança

Splinter fixado por commit e SHA-256; executado no banco local com os schemas
expostos configurados. Resultado final:

- **WARN 0029 — execução autenticada de `SECURITY DEFINER`:** esperado exclusivamente
  para `public.post_financial_event`, com assinatura S0. A escrita no diário é
  mediada pela RPC, que autentica o sujeito, verifica propriedade e valida os
  parâmetros. Não há grant de escrita direta ao cliente. A exceção é específica,
  documentada e acompanhada de testes negativos SQL e HTTP.
- **INFO 0005 — índice sem uso:** `journal_entries_created_by_idx`. Mantido por cobrir
  a FK; sua ausência de uso no banco recém-criado não justifica remoção. Esse
  contador pode variar entre execuções.

As funções privadas não são endpoints financeiros nem executáveis por `anon` ou
`authenticated`. Checks oficiais são complementares: não demonstram sozinhos
autorização, atomicidade, idempotência ou correção contábil.

## Avaliação dos critérios de aceite

| Critério | Avaliação |
|---|---|
| Instalação reproduzível, lint, tipos e domínio | **Atendido localmente** |
| Migrations do zero | **Atendido localmente** |
| Balanceamento, FKs, imutabilidade e operações atômicas | **Atendido nos cenários testados** |
| Sem duplicação de receitas/consumo em transferências, abertura e cartão | **Atendido** |
| Isolamento A/B e anon em tabelas, view e RPCs | **Atendido em SQL e HTTP locais** |
| Idempotência e concorrência | **Atendido**, incluindo espera efetiva entre transações |
| Saldos acumulados, corte inclusivo e precisão de agregação | **Atendido no banco** |
| Checks oficiais sem achados graves pendentes | **Atendido**, com exceção explícita WARN 0029 |
| Documentação e comandos de reprodução | **Entregues** |
| Execução do workflow no GitHub | **Atendido**; execução #3 aprovada, jobs `core` e `database` em **success** |

**Conclusão objetiva:** os critérios de aceite da S0 relativos à fundação
financeira, integridade, isolamento, concorrência e reprodução em CI foram
atendidos nos cenários validados. O PR #1 foi revisado e incorporado à `main`;
a S0 está encerrada. Isso não autoriza implantação ou beta com dados reais.
A autorização posterior para S1-A e seus limites estão registrados em
`S1_PLANO_IMPLEMENTACAO.md`; não altera as evidências desta validação S0.

## Limitações e próximos passos permitidos

- Nenhum teste em Supabase hospedado, nenhum Health Advisor hospedado, nenhuma
  publicação. Nenhum serviço pago foi contratado.
- Não houve auditoria de produção nem ensaio de restauração de backup; continuam
  obrigatórios antes do beta conforme roadmap.
- Estornos/compensações, exclusão de usuário com histórico, contas iniciais negativas
  ou de passivo e calendário completo de cartão mantêm os limites documentados.
- Previsões não existem nesta implementação. Evento postado com data futura entra
  no acumulado integral; a consulta de corte permite excluí-lo do saldo daquela data.
- Saldos SQL agregados são exatos, mas o consumo JSON na S1 deve preservar inteiros
  grandes sem `Number`; a camada de frontend ainda não existe.
- Dados de concorrência/HTTP permanecem sintéticos no banco descartável até o próximo
  reset. A stack deve ficar parada quando não estiver sendo utilizada.
- O CI do PR #1 foi aprovado e o PR foi incorporado à `main`. O próximo checkpoint
  é a revisão/merge do PR #2 documental; S1-A só será implementada depois, em branch
  própria da `main` atualizada. Não fazer merge automático nem avançar para S1-B.
