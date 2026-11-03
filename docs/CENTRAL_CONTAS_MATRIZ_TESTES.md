# Central de Contas — provas técnicas e limites

Pacote D17-A/D18-A/D19/D13-A aprovado expressamente. Esta matriz acompanha
a implementação local e não modifica os87 aceites integrais S4-A, ainda NE.
Resultados e SHAs finais ficam no [relatório](CENTRAL_CONTAS_RELATORIO.md).
Uma linha abaixo identifica testes; não presume que uma execução pendente passou.

| Grupo | Invariante e prova automatizada | Limite |
|---|---|---|
| CC01 Avulsa | `domain/tests/payables.test.ts`: V desconhecido/zero, D positivo/desconhecido, centavos grandes; `central-commands`: criar/revisar/reagendar e tipos/datas; `central/client.test.tsx` e `e2e-auth/central.spec.ts`: criação pela UI, D explícito | A entidade é expense independente, não recebível nem série de um slot |
| CC02 Atendimento | Domínio/SQL: parcial, integral, excesso, abatimento, dispensa, reabertura, cancelamento e restabelecimento; E2E: parcial→abatimento→liberação→dispensa→reabertura | Cancelar não afirma perdão nem pagamento; arquivo/configuração é posição derivada |
| CC03 Origens | `central-financial`: duas compras, múltiplos refunds, liberação parcial/total, conjuntos diferentes de mesma cardinalidade, correção posterior, rebind S1, undo S3; `central-concurrency` e `central-adversarial`: avulsa×M1 nas duas ordens, correção S1, duas avulsas, COMMIT recusado após reserva; `installation/central-upgrade`: dados M1 anteriores e C10 em andamento durante instalação | Sete interleavings Central controlados, mais a instalação concorrente separada, não são garantia universal; bateria M1 também deve permanecer aprovada |
| CC04 Central | `domain/tests/central.test.ts`: identidades tipadas; `central-reminders`: paginação inclusiva/cursor obsoleto; `central-financial`: metadata por IDs exatos e ocupação global; UI mantém fontes/faturas separadas | Nenhum total geral de fontes heterogêneas; orçamento de500 avulsas avaliadas falha explicitamente; não promete descobrir duplicatas semânticas |
| CC05 Lembretes | Domínio: datas explícitas/3dias/visto/snooze/material; SQL: persistência, descrição neutra, mudança material, silêncio, replay histórico e slot pausado sem cobrança, preservação da protegida ativa e retomada; E2E: visto após reload, D novo, silêncio sem ocultar obrigação | Sem job, entrega com app fechado, push/e-mail/WhatsApp ou expurgo automático |
| CC06 Segurança | `central-infrastructure`: RLS/tabelas/ACL privadas; `central-security`:12 RPCs, A/B, lote e ausência de DML de leitura; `central-http`: tipos originais/PostgREST, A/B/anônimo e recibo; catálogo S0 segue fechado | Owner técnico tem BYPASSRLS; segurança também depende de ACL, autorização explícita e guardas, não apenas de políticas |
| CC07 Transação | `central-commands`: prévia obsoleta, replay igual/divergente, plano adulterado/COMMIT recusado/rollback; `central-concurrency`: replay simultâneo; `central-allocation-sets`: ordem UUID adversa comprovada, igualdade do conjunto exato de liberações e rollback anterior à correção; componentes: incerteza anterior preservada após recusa posterior e UUID/payload idênticos | Reload/logout eliminam pedido em memória; isso não cancela gravação enviada. Sem persistência financeira no browser |
| CC08 UX | `central/client.test.tsx`: qualificação/recibo/inputs/conjuntos e pausa; `central.spec.ts`: jornadas reais Chromium/WebKit, prévia D explícito, edição/ciclo, identidades com texto/data/valor iguais, LF02 invalidado após liberação, axe, teclado/foco e viewports320/360/390/768/1280/1440 | Não substitui aparelho físico, leitor de tela real nem homologação humana; resultados novos ficam no relatório |
| CC09 Regressão | `npm run check`, SQL S0, `test:db`, lint/advisors, tipagem/componentes/build/bundle, demo e Auth integrais | Resultados históricos M1/M2 ficam separados das execuções desta branch; nenhum skip/timeout novo |

## Como interpretar evidências

`central-proposal-values`: quatro provas SQL de Q01/recibo/imagem para criar,
dispensar, reabrir e restabelecer, antes0/4 e depois4/4. A instalação populada
é uma execução separada de1 teste (`npm run test:db:upgrade`), não está incluída
automaticamente na contagem de `npm run test:db`. O CI database a executa antes
da instalação limpa/integral. Histórico de400/400 não valida as migrations novas;
consultar o [checkpoint da auditoria](CENTRAL_CONTAS_AUDITORIA_INDEPENDENTE.md).

- `central-*.test.mjs` usa PostgreSQL/Supabase local real, alvos rígidos e
  dados fictícios. Fixtures privilegiadas de adulteração servem para provar
  guardas e rollback; não constituem uma API pública nem autorização financeira.
- As corridas abrem duas conexões, observam espera real em `pg_stat_activity`,
  fazem COMMIT e conferem efeitos/revisões. Não são mocks de concorrência.
- Testes de componente controlam transporte/estados da UI; não substituem os
  testes SQL/HTTP quanto a efetividade ou COMMIT.
- LF02 SQL consulta conjuntos completos por evento e alocações atuais, sem
  substituir igualdade de IDs por contagem de provas/refunds.
- As36 migrations incorporadas e writers S0–S3 devem permanecer byte a byte
  idênticos ao merge-base; extensões M1 são aditivas e restritas à ocupação.
- Capturas históricas não são nova evidência desta entrega. Auth mantém trace,
  vídeo e screenshots desabilitados; credenciais/payloads não integram artefatos.

## Pendências não autorizadas por esta aprovação

Recebíveis avulsos, total consolidado deduplicado por representação financeira,
política global de exclusão/exportação, notificações externas, orçamento/metas/
projeção M3 e PWA/widgets M4 continuam fora do escopo. Preservar as demais
decisões da stakeholder e as restrições de publicação.
