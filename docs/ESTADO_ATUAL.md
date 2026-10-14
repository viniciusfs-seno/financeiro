# Estado atual do projeto — S0 v0.1

**Referência:** 14/10/2026. Esta página registra o estado de código entregue no pacote inicial; atualize-a conforme avançar.

## Disponível no repositório

- Monorepo npm com `packages/domain` (TypeScript), testes nativos Node e preparação para `apps/web`.
- Domínio financeiro: centavos inteiros, datas civis, distribuição de parcelas e eventos balanceados.
- Migração Supabase/PostgreSQL inicial: espaços financeiros, membership, contas, diário, RPC de postagem, saldo e RLS.
- Cenários SQL de isolamento A/B, papel anônimo, postagens e idempotência escritos.
- CI GitHub Actions que roda `npm ci` e `npm test`.
- Requisitos e roadmap v1.0, decisão técnica S0 e relatório dos testes anteriores.

## Verificado no ambiente em que o pacote foi montado

- `npm ci --ignore-scripts --offline --no-audit --no-fund`: passou.
- `npm test`: **8 testes de domínio passando**.
- `npm run typecheck:domain`: passou com `tsc` previamente instalado no ambiente.

## **Não** verificado / não implementado

- Migração **não aplicada** em PostgreSQL/Supabase nesta entrega; testes SQL/RLS **não executados**.
- Sem projeto Supabase remoto criado/configurado; nenhuma implantação.
- `apps/web` não contém frontend React funcional; `npm run web:dev` não funciona nesta etapa.
- Sem login Google, onboarding, dashboard, interface PWA ou sincronização.
- Sem processamento OFX/CSV/Excel/PDF nem integração bancária.
- Sem recorrências, cartões com calendário/faturas completos, gamificação, planejamento ou metas na aplicação.
- Sem backups/recovery em operação, termos de privacidade ou usuários reais.
- TypeScript do domínio ainda **não fixado como dependência local**; será adicionado com lockfile no S1.

## Próximo passo técnico (checkpoint S0)

1. Preparar ambiente PostgreSQL/Supabase de desenvolvimento isolado.
2. Aplicar migration inicial com procedimento suportado pela CLI/documentação atuais.
3. Executar `supabase/tests/01_s0_integration.sql` no contexto correto, validar RLS e RPC com usuários A/B, revisar advisors.
4. Corrigir quaisquer descobertas; versionar migração e resultados.
5. **Só depois** implementar S1: login, contas, lançamentos e dashboard de dados reais de teste.

## Riscos e avisos

- Não armazenar dados financeiros reais antes de verificar isolamento de usuários, política de backup/restauração e tratamento de exclusão.
- Migração escrita antes do teste de integração; considerá-la proposta inicial, não contrato bancário validado em produção.
- Não confundir os documentos de especificação com recursos implementados.
