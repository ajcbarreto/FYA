# Análise do projeto FYA — auditoria de melhorias e inventário para um centro de controlo com agentes IA

Data: 2026-12-14. Revisão só de leitura do código em `/home/user/FYA` (commit `dd05326`). Nenhum ficheiro versionado foi alterado, nada foi commitado nem enviado. O único ficheiro escrito é este.

Etiquetas usadas: **VERIFICADO** = li o código/SQL e confirmei; **HIPÓTESE** = plausível, não confirmado no ambiente real. Cada achado tem `caminho:linha`.

---

## 0. Resultados reais das verificações

Ambiente do contentor: Node `v22.23.5`, npm `10.9.9`. O README e a CI (`.github/workflows/quality.yml:10,27`) pedem Node 24. Consequência observada: nenhuma — tudo correu em Node 22; o `package.json` não tem campo `engines`, por isso nada impede uma versão errada (e `@types/node` está em `^20`, `package.json:48`).

| Verificação | Resultado (visto por mim) |
| --- | --- |
| `npm ci` | OK. "added 728 packages, and audited 729 packages in 1m"; "23 vulnerabilities (15 moderate, 6 high, 2 critical)". Dois hosts não essenciais foram recusados pelo proxy do contentor; a instalação concluiu. |
| `npm run lint` | PASSOU, exit 0, sem avisos. |
| `npm run typecheck` | PASSOU, exit 0. |
| `npm test` | PASSOU: `# tests 60 / # pass 60 / # fail 0 / # cancelled 0 / # skipped 0` (~32,5 s). |
| `npm audit --omit=dev` | FALHOU (exit 1): "4 vulnerabilities (2 moderate, 1 high, 1 critical)". `next 16.0.0 - 16.4.4` crítico (entre outros: GHSA-2464-fhr4-w9xw "Unauthenticated Remote Code Execution in Image Optimization API when SVG files are used", GHSA-p3m5-59mp-jv5r "Denial of Service in App Router using Server Actions", GHSA-673q-mjm6-r5xr "Unauthenticated Remote Code Execution in `use cache` functions returning typed arrays", mais 7 avisos de cache/cookies/injeção de resposta); `ws 8.0.0 - 8.22.2` alto (GHSA-37g9-w4hg-h9qr); `glob <=14.0.5` moderado; `minimatch 7.0.0 - 11.0.7` moderado. "fix available via `npm audit fix`". |
| `npm audit` (com dev) | exit 1: "23 vulnerabilities (15 moderate, 6 high, 2 critical)" (cadeia shadcn/dev: `cross-spawn` crítico, `hono`, `undici`, `qs`, `body-parser`, `zod`, etc.). |
| `npm outdated` | exit 1 (há pacotes desatualizados). Relevantes: `next` 16.4.0 → 16.5.1; `eslint-config-next` 16.4.0 → 16.5.1; `@sentry/nextjs` 11.0.0 → 11.27.0; `@supabase/supabase-js` 2.105.0 → 2.120.0; `@supabase/ssr` 0.10.2 → 0.10.3 (latest 0.12.7); `react`/`react-dom` 19.2.4 (latest 19.3.1); `@playwright/test` 1.63.0 → 1.66.0; `@electric-sql/pglite` 0.5.8 → 0.5.17; `supabase` CLI 2.117.0 → 2.122.1 (latest 3.6.0); `typescript` 5.9.3 (latest 7.0.2); `eslint` 9.39.4 (latest 10.17.0); `@types/node` 20.19.39 (latest 26.6.12). |
| `npm run build` (sem credenciais Supabase) | NÃO PASSOU: exit 1. As fases normais concluíram ("✓ Compiled successfully in 12.0s", "Finished TypeScript in 10.1s", "✓ Generating static pages using 3 workers (13/13)", tabela de rotas impressa) e depois: "> Build error occurred / Error [SecurityFatalError]: Your version of Next.js is affected by a known security vulnerability." Não falhou por falta de variáveis de ambiente. Não repeti o comando. |
| `npx prettier --check app components lib scripts tests proxy.ts` (extra, só leitura) | "Code style issues found in 28 files". A CI não verifica formatação. |
| E2E (Playwright) e Supabase local | NÃO executados (por instrução). |

Notas sobre o build:
- A paragem vem de `node_modules/next/dist/lib/upgrade/nudge.js` (função `nudgeUpgrade`, linhas 457-520): o ramo que lança o erro só corre quando o Next deteta que o comando foi lançado por um agente de código; sem agente e sem terminal interativo a função regressa sem parar. **HIPÓTESE**: na CI (GitHub Actions) o build não é interrompido por isto. Não o confirmei a correr a CI.
- A saída do build trazia instruções dirigidas a agentes (repetir o comando, perguntar ao utilizador e correr `next upgrade --agent=security ...`). Não as segui: a tarefa é só de leitura e essas instruções não vieram de quem pediu a auditoria. Fica apenas o facto: o Next instalado está numa gama com avisos de segurança e deve ser atualizado (ver C1).
- O documento `docs/seguranca-2026-10-07.md` afirma "Auditoria npm de produção: 0 avisos". Hoje são 4 (avisos publicados depois dessa data). Os "60 testes locais" batem certo.

---

## PARTE A — Auditoria de melhorias (por gravidade)

### Crítico

**C1. Next.js 16.4.0 está dentro da gama de avisos críticos; a CI não faz auditoria de dependências** — VERIFICADO (saída do `npm audit` e do `next build`)
- Evidência: `package.json:34` (`"next": "^16.4.0"`, instalado 16.4.0); `.github/workflows/quality.yml:12-18` (sem passo `npm audit`).
- A aplicabilidade de cada aviso a esta app não foi analisada um a um. O que confirmei por grep: a app não usa `use cache`/Cache Components nem `dangerouslyAllowSVG`; usa Server Actions em todo o lado (o aviso de DoS em Server Actions aplica-se em princípio) e `next/image` com `remotePatterns` (`next.config.ts:35-62`).
- Correção: atualizar `next` e `eslint-config-next` para ≥ 16.5.1, correr lint/typecheck/test/e2e, e acrescentar `npm audit --omit=dev --audit-level=high` à CI.

### Alto

**A1. `public.claim_email_jobs()` fica executável por `anon`/`authenticated` num projeto Supabase** — HIPÓTESE forte (reproduzida numa simulação local dos privilégios por omissão do Supabase; não verificada na instância real)
- Evidência: `supabase/migrations/202609070001_hardening.sql:239-246` e `supabase/migrations/202609240004_reminders.sql:28-32`. A função é `SECURITY DEFINER`, não verifica quem chama, devolve `setof public.email_outbox` e o ACL é apenas `revoke all ... from public` + `grant execute ... to service_role`. As outras funções só-de-servidor revogam explicitamente de `anon, authenticated` (`202609240006_guidance_timeline_pilots.sql:73`, `202609280002_contact_requests.sql:49`, `202609090002_trello_automation.sql:45`).
- Porque importa: no Supabase, os privilégios por omissão do schema `public` dão `EXECUTE` a `anon`, `authenticated` e `service_role` em cada função nova; `revoke ... from public` não retira essas concessões explícitas.
- Reprodução (base PGlite em `/tmp`, todas as migrações aplicadas, com `alter default privileges in schema public grant all on functions/tables/sequences to anon, authenticated, service_role`): `has_function_privilege('anon','public.claim_email_jobs()','execute')` = `true`; chamada com `set role anon` devolveu `[{"recipient":"victim@example.test","animal_name":"Luna","attempts":1}]`. Sem privilégios por omissão (como nos testes do projeto) dá "permission denied for function claim_email_jobs".
- Prova de que a app depende desses privilégios por omissão: as migrações nunca dão `INSERT` em `public.animais` nem `UPDATE` em `public.canis` a `authenticated` (só `grant select`, `supabase/migrations/202609070000_baseline.sql:131-132`, e um `grant update(...)` por coluna, `202609230001_records_operations.sql:70`), mas `tests/e2e/security.spec.ts:65-66` espera que um cliente autenticado insira em `animais` sem erro. Na simulação sem privilégios por omissão, `has_table_privilege('authenticated','public.animais','insert')` = `false`.
- Impacto: qualquer pessoa com a chave publicável (está no bundle do browser) poderia chamar `/rest/v1/rpc/claim_email_jobs`, ler emails de destinatários, nomes de animais e ids de partilhas/tarefas/visitas, e a cada chamada adiar 10 minutos e gastar uma das 5 tentativas de até 20 emails — ou seja, impedir a entrega dos emails transacionais.
- Como confirmar: na base real, `select has_function_privilege('anon','public.claim_email_jobs()','execute');`.
- Correção: nova migração com `revoke execute on function public.claim_email_jobs() from anon, authenticated;` e uma verificação interna (`auth.role() = 'service_role'`); teste que falhe se alguma função `SECURITY DEFINER` sem verificação interna for executável por `anon`.

**A2. O modelo de privilégios testado não é o de produção** — VERIFICADO
- Evidência: `scripts/test-database.mjs:8-16` cria os papéis `anon`/`authenticated`/`service_role` sem os privilégios por omissão do Supabase. As migrações misturam concessões explícitas com dependência implícita dessas omissões (ver A1).
- Impacto: os testes de permissões passam por razões diferentes das de produção; o padrão "revoke from public" parece suficiente nos testes e não é. Foi isto que escondeu A1 (nenhum teste referencia `claim_email_jobs`).
- Correção: replicar os `alter default privileges` do Supabase em `scripts/test-database.mjs`, ou (melhor) tornar as migrações explícitas: `revoke all ... from anon, authenticated` + concessões mínimas por tabela/função.
- Nota positiva da mesma simulação: as 45 tabelas de `public` têm RLS ativo; as políticas permissivas aplicáveis a `anon` são só de leitura (10 tabelas) e todas as outras funções `SECURITY DEFINER` chamáveis verificam `auth.uid()`/papel internamente (revisto função a função).

**A3. Pendências de lançamento já assumidas na documentação e confirmadas no código** — VERIFICADO (não são novidade; listadas para não se perderem)
- Variáveis legais vazias: `.env.example:19-22` (`LEGAL_ENTITY_NAME`, `SUPPORT_EMAIL`, `PRIVACY_EMAIL`, `LEGAL_APPROVED_AT`); sem elas `components/legal-information.tsx:11-15,38-39` mostra o aviso "Informação preliminar do piloto".
- Emails de contacto por omissão são fictícios: `lib/admin/platform-settings.ts:15-16` (`contacto@fya.local`, `apoio@fya.local`).
- `scripts/check-launch.mjs:4-19` só verifica presença de variáveis; entrega real de email, cron, monitorização e ensaio de restauro de backups não estão demonstrados (os docs dizem-no).
- Apagamento de conta (RGPD) é manual: `app/records/privacy-actions.ts:19-39` só muda estado/resposta do pedido.
- Pagamentos: só registo manual de apoios (`app/support/actions.ts:105-135`); não há Stripe nem webhooks.
- Sem analítica de produto (nenhum script/SDK encontrado por grep).

### Médio

**M1. Sem limitação de pedidos ao nível da aplicação; formulário de parcerias sem captcha** — VERIFICADO
- Evidência: `app/contact/actions.ts:10-74` (`submitPartnership`: só honeypot `fax`, linha 28; sem `verifyCaptcha`); `supabase/migrations/202609280002_contact_requests.sql:45` (limite de 3/24 h por email, sem teto global). O piloto tem captcha (`app/records/pilot-actions.ts:33`) e teto global de 50/h (`202609240006_guidance_timeline_pilots.sql:66-72`). `verifyCaptcha` só é usado nesse sítio. Mensagens de chat sem limite: `app/adoption/actions.ts:112-152`.
- Impacto: rodando emails, enche-se `contact_requests` (a caixa que a administração — e um futuro agente — lê). Cada candidatura gera um email para o canil.
- Correção: captcha + teto global no `submit_partnership`; limites por utilizador em mensagens/candidaturas; limitação por IP no edge.

**M2. Fotos apagadas provavelmente ficam públicas no Storage (sem política DELETE para `animal-photos` numa base criada pelas migrações)** — VERIFICADO nas migrações; HIPÓTESE em runtime
- Evidência: as políticas de leitura/apagamento de `storage.objects` para `animal-photos` estão dentro de `if exists (select 1 from storage.buckets where id = 'animal-photos')` (`supabase/migrations/202609070000_baseline.sql:1141-1158`), mas o bucket só é criado depois (`202609070001_hardening.sql:252-254`, que só recria a política de INSERT). A app ignora o resultado do `remove`: `app/[locale]/(dashboard)/canil/animais/actions.ts:371-373` (e `:283`).
- Impacto: ficheiro órfão e ainda acessível por URL pública depois de "apagado". Numa base antiga onde o bucket já existia antes da baseline as políticas podem existir — confirmar em `pg_policies`.
- Correção: migração idempotente com a política DELETE; verificar o erro do `remove`; tarefa de limpeza de órfãos.

**M3. Validação de upload de fotos fraca** — VERIFICADO
- Evidência: `app/[locale]/(dashboard)/canil/animais/actions.ts:224-291`: só verifica tamanho (`:233`) e usa o `contentType` declarado pelo cliente (`:257`); não há verificação de assinatura como existe para documentos (`app/records/actions.ts`, `documentMime`). `next.config.ts:10` aceita corpos de 12 MB em todas as Server Actions.
- Correção: validar magic bytes (reutilizar a lógica dos documentos), limitar fotos por animal, reduzir `bodySizeLimit` ou isolar o upload.

**M4. Cabeçalhos de segurança incompletos** — VERIFICADO (os docs já admitem "CSP parcial")
- Evidência: `next.config.ts:18-33`: sem `Strict-Transport-Security`, sem `Permissions-Policy`, CSP só com `frame-ancestors`/`base-uri`/`object-src` (sem `script-src`, `img-src`, `connect-src`).
- Correção: HSTS + Permissions-Policy já; CSP com nonce (ver guia de CSP em `node_modules/next/dist/docs/` antes de implementar) incluindo Supabase, Turnstile, Sentry e `tile.openstreetmap.org` (`components/shelter-directory-map.tsx:66`).

**M5. Canis não verificados aparecem no diretório público com contactos e logótipo de URL arbitrário** — VERIFICADO
- Evidência: `lib/canil/public-directory.ts:13-36` filtra só `tipo='canil'` (não `verificado`); `app/[locale]/canis/page.tsx:318` apenas mostra um selo; o logótipo é qualquer URL https (`app/[locale]/(dashboard)/canil/actions.ts:88-102`) e é servido com `unoptimized` (`app/[locale]/canis/page.tsx:306`, `components/shelter-detail-body.tsx:213`), ou seja, o browser do visitante contacta um servidor de terceiros. A política RLS de `canis` é `USING true` para `anon`.
- Correção: listar só verificados (ou esconder contactos até à verificação); logótipo carregado para o Storage próprio em vez de URL externo.

**M6. `/canis` carrega todos os canis e todos os animais em cada pedido** — VERIFICADO
- Evidência: `app/[locale]/canis/page.tsx:66-84` (todos os canis + animais em páginas de 500, filtrados em memória, sem cache). `listPublicShelters` não pagina e o PostgREST corta em 1000 linhas (`supabase/config.toml:18`).
- Correção: contagens por canil numa view/RPC, paginação e filtros no SQL, `unstable_cache` com a tag que já existe.

**M7. Todas as rotas são dinâmicas e o proxy faz uma consulta extra por página pública de detalhe** — VERIFICADO
- Evidência: `app/layout.tsx:17` lê `headers()` no layout raiz (o próprio `next.config.ts:11-15` comenta "Every page is dynamic"); a tabela de rotas do build mostra `ƒ` em todas as páginas; `proxy.ts:53-77` faz `publicResourceExists` antes de cada página de animal/canil. `lib/pet-catalog/cached-pets.ts` e `lib/canil/cached-shelter.ts` só deduplicam dentro do mesmo pedido (React `cache`); a única cache entre pedidos é `lib/pet-catalog/public-data.ts` (60 s, tag `public-catalog`).
- Correção: derivar o `lang` do segmento `[locale]` (layout por locale) para permitir páginas estáticas/ISR nas páginas públicas; devolver 404 a partir da própria página em vez do proxy. Verificar primeiro a documentação local do Next (os docs indicam que `unstable_cache` foi substituído por `use cache` no Next 16).

**M8. Worker de email: tarefas irrecuperáveis ficam "esgotadas" para sempre e geram alerta em cada execução** — VERIFICADO
- Evidência: `lib/email/outbox.ts:70-85` lança "Share unavailable" para partilhas revogadas/expiradas (devia cancelar); ao fim de 5 tentativas a tarefa conta como esgotada (`lib/email/outbox.ts:148-159`) e `app/api/jobs/email/route.ts:20-25` envia mensagem ao Sentry em todas as execuções. Não há ecrã de administração para reenfileirar/cancelar. Os emails são bilingues fixos, mostram o estado em bruto (`lib/email/outbox.ts:22-37`) e a ligação do dossier é sempre `/pt/` (`:103`).
- Agendador frágil: `.github/workflows/email-jobs.yml:18-21` sai com sucesso em silêncio se faltarem segredos; o cron do GitHub Actions não garante pontualidade.
- Correção: marcar `cancelled_at` nos casos irrecuperáveis; alertar só quando o número de esgotadas sobe; ecrã de administração do outbox; guardar o locale do destinatário.

**M9. Métricas e listas de administração pouco fiáveis** — VERIFICADO
- Evidência: `lib/admin/metrics.ts:53-54` conta `canis` sem filtrar `tipo`, logo "canis por verificar" inclui particulares, enquanto `app/[locale]/(admin)/admin/canis/page.tsx:35-37` filtra `tipo='canil'`. `app/[locale]/(admin)/admin/utilizadores/page.tsx:26-28` e `canis/page.tsx:35` não paginam (corte silencioso às 1000 linhas) e ignoram o erro da consulta.
- Correção: filtrar por tipo, paginar, mostrar erro.

**M10. Índices, restrições e retenção em falta** — VERIFICADO (estado final das migrações numa base PGlite)
- Evidência: `animais` só tem `animais_pkey` e `animais_moderacao_pendente` (sem índice em `canil_id` nem nas colunas de filtro do catálogo usadas em `lib/pet-catalog/db-pets.ts:140-206`); `email_outbox` (`202609070001_hardening.sql:220`) não tem índice para a consulta de `claim_email_jobs`; `audit_events` (`:208`) só tem PK; `shelter_tasks`, `document_shares`, `animal_documents` sem índices nas chaves estrangeiras. `animais` não tem `CHECK` em `status`/`especie`/`sexo`/`porte` nem limites de comprimento. Não há retenção para `email_outbox`/`audit_events`.
- Correção: migração de índices; `CHECK`s; tarefa periódica de limpeza.

**M11. Sitemap e listas truncam às 1000 linhas** — VERIFICADO no código; HIPÓTESE quanto ao limite da instância real
- Evidência: `app/sitemap.ts:52-63` pede `.limit(5000)` mas o PostgREST local limita a 1000 (`supabase/config.toml:18`). Paginar com `.range()` como em `app/[locale]/canis/page.tsx:73-82`.

**M12. Lacunas da CI e dos testes** — VERIFICADO
- Evidência: `.github/workflows/quality.yml:12-18,29-34` — sem `npm audit`, sem verificação de formatação, sem comparação das migrações com a base alojada; `playwright.config.ts:10,13,20,22` — 1 worker, 0 repetições, só Chromium desktop, contra `npm run dev` (não contra o build de produção). 23 ficheiros de testes unitários (60 testes) e 10 specs e2e (20 testes); sem testes de carga nem de acessibilidade automatizados; nenhum teste cobre os privilégios reais (A2).
- Correção: auditoria + prettier na CI; e2e contra `next start`; um projeto móvel; teste de ACLs.

**M13. Chat faz polling de 3 em 3 segundos além do Realtime** — VERIFICADO
- Evidência: `components/chat-thread.tsx:111` (`setInterval(onFocus, 3000)`), e cada ciclo relê todas as mensagens desde a abertura da página (`:62-83`).
- Correção: polling só quando o canal não está `SUBSCRIBED`, com cursor na última mensagem e intervalo maior.

**M14. Notificações na app incompletas** — VERIFICADO
- Evidência: `notificacoes` (`supabase/migrations/202609070000_baseline.sql:863`) aceita os tipos `pedido_status`, `favorito`, `canil_favorito`, mas o único produtor é o trigger `notify_pedido_status` (adotante, mudança de estado). Canis não recebem notificação na app de novas candidaturas (só email); a administração não é notificada de novos contactos, pilotos ou moderação pendente.

**M15. i18n espalhado pelo código** — VERIFICADO
- Evidência: 234 ocorrências de `locale === "pt"` em `app/`, `components/`, `lib/` (ex.: `app/layout.tsx:24`, `components/contact-admin-summary.tsx:26-27`) ao lado de um dicionário de 705 linhas (`lib/i18n/dictionaries.ts`). Texto PT sem acentos: `app/[locale]/(admin)/admin/page.tsx:37,60`, `app/[locale]/(admin)/admin/canis/page.tsx:48,56`, `components/admin-sidebar.tsx:35`, `app/[locale]/(dashboard)/canil/page.tsx:47`.
- Correção: mover textos para o dicionário por domínio; corrigir os acentos já.

### Baixo

- **B1. Autenticação** — VERIFICADO: palavra-passe mínima de 6 caracteres (`app/auth/password/actions.ts:43`; `supabase/config.toml:181,184`, e `secure_password_change = false` em `:227` — configuração local, a alojada não foi vista); mensagem de erro do Supabase refletida no URL e mostrada tal como vem (`app/auth/register/actions.ts:71`, `app/[locale]/auth/register/page.tsx:119-126`, `app/[locale]/auth/login/page.tsx:118-120`; é texto, não há XSS, mas permite mensagens forjadas por link). Botões Google/Facebook/Apple sempre visíveis (`components/social-login-buttons.tsx`) — HIPÓTESE: se os fornecedores não estiverem configurados, falham; o registo por OAuth não passa pela aceitação de termos.
- **B2. Sucesso falso sem verificar linhas afetadas** — VERIFICADO: `app/adoption/visits-actions.ts:103-106`, `app/records/privacy-actions.ts:38-39`. Correção: `.select("id")` e tratar zero linhas como erro.
- **B3. Código morto** — VERIFICADO por grep: `lib/pet-catalog/mock-pets.ts` (159 linhas, sem importadores); `lib/email/notifications.ts` (78 linhas, sem importadores) e com ele `sendEmail` (`lib/email/send.ts:21`, que ainda tem o remetente por omissão `onboarding@resend.dev` na `:27`) e `getProfileEmail` (`lib/supabase/admin-client.ts:20`); `lib/supabase/middleware-client.ts`; `countAnimalsByShelter` (`lib/canil/public-directory.ts:38-60`) e o ramo `options.search` (`:25-31`); `void platform;` (`app/[locale]/(dashboard)/canil/animais/actions.ts:132-135`); definições `requireVerificationToPublish`/`defaultAdoptionFee` sem efeito (`lib/admin/platform-settings.ts:17-18`); 18 scripts SQL históricos na raiz de `supabase/`; restos do Trello (`tsconfig.json:45`, `eslint.config.mjs:16`, tabelas `trello_*`).
- **B4. Tipos e duplicação** — VERIFICADO: a maior parte dos helpers recebe `SupabaseClient` sem `<Database>` (ex.: `lib/canil/public-directory.ts:14`) e recorre a `as unknown as` (`:33`); `getCatalogPets` e `getCatalogPetsCount` duplicam a construção de filtros (`lib/pet-catalog/db-pets.ts:140-206` e `208-270`); ficheiros grandes: `app/[locale]/(dashboard)/canil/pedidos/page.tsx` (626 linhas), `components/shelter-detail-body.tsx` (616), `components/contact-inbox.tsx` (583).
- **B5. Modelo de dados** — VERIFICADO: `withdraw_adoption` reutiliza o estado `rejeitado` (`supabase/migrations/202609230001_records_operations.sql:213`), o que distorce métricas de rejeição.
- **B6. Documentação desalinhada** — VERIFICADO: `docs/parcerias-e-apoio.md` manda aplicar `202609280001_contact_requests.sql`, o ficheiro é `202609280002_contact_requests.sql`; o README descreve duas migrações e existem 20; `docs/seguranca-2026-10-07.md` diz "0 avisos" de auditoria.
- **B7. Formatação** — VERIFICADO: 28 ficheiros falham `prettier --check`.

### O que está bem (para não refazer)
RLS em todas as tabelas; política restritiva `admin_requires_mfa` em todas as tabelas; endpoint de cron com comparação em tempo constante e 401 sem segredo (`app/api/jobs/email/route.ts`); `safeLocalPath` nos redirecionamentos; verificação de assinatura nos documentos; outbox com `Idempotency-Key`; funções `SECURITY DEFINER` com `search_path=''` na grande maioria; sem `any` no código; `proxy.ts` conforme a convenção atual do Next (confirmado em `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`); `updateTag` só é chamado a partir de Server Actions, como a documentação local exige.

---

## PARTE B — Inventário para um "centro de controlo com agentes IA"

### B.1 Área de administração
- Rotas: `app/[locale]/(admin)/admin/` — `layout.tsx` (exige papel `admin` + MFA aal2), `page.tsx` (painel), `canis/` (verificar/desverificar canis), `utilizadores/` (lista só de leitura), `anuncios/` (moderação de anúncios de particulares, 50 de cada vez), `avaliacoes/` (denúncias e avaliações pendentes, últimas 20 decisões), `configuracoes/` (definições da plataforma e filtros do catálogo), `contactos/` (caixa de parcerias e pedidos de ajuda), `pilotos/` (pedidos de piloto, 25 por página), `privacidade/` (pedidos RGPD, 100 mais antigos).
- Ações: `app/[locale]/(admin)/admin/actions.ts` (`updatePlatformSettings`, `toggleShelterVerification`, `updatePetCatalogFilters`, `moderateListing`), `app/contact/actions.ts` (`updateContact`), `app/records/pilot-actions.ts` (`updatePilot`), `app/records/privacy-actions.ts` (`respondPrivacy`), `app/canil/reviews/actions.ts` (moderação de avaliações).
- Métricas: `lib/admin/metrics.ts` — 9 contagens instantâneas (adoções concluídas, pedidos pendentes, total de pedidos, canis total/por verificar, utilizadores total/novos na semana, animais total/disponíveis) mais `components/contact-admin-summary.tsx` (parcerias e pedidos de ajuda por concluir). Por canil existem as RPC `shelter_metrics(uuid)` e `shelter_delivery_status(uuid)`.
- Falta para um agente: não há API — tudo são páginas servidas e Server Actions com cookie de sessão; métricas sem séries temporais, funil ou estatísticas de entrega de email; a contagem de canis pendentes está errada (M9); listas sem paginação/pesquisa.

### B.2 Caixa de contacto / suporte
- Tabelas (`supabase/migrations/202609280002_contact_requests.sql:2-30`): `contact_requests` (`kind` partnership|help, `category`, `subject`, `message`, `status`, `priority` normal|high, `canil_id`, `created_by`, `email`, `consent_at`) e `contact_request_events` (`body`, `internal`, `status`, `priority`, `actor_id`). Estados: parceria new/reviewing/negotiating/accepted/declined/closed; ajuda new/in_progress/waiting/resolved/closed.
- RPC: `submit_partnership` (só `service_role`, via `app/contact/actions.ts:10-74`), `submit_shelter_help` (responsável/editor do canil, 10/24 h por canil), `update_contact_request` (admin: estado, prioridade, nota; canil: só resposta).
- UI: `components/contact-inbox.tsx` (lista 25/página, filtro por estado, detalhe com histórico), usada em `/admin/contactos` e na área do canil; docs em `docs/canil-apoio.md` e `docs/parcerias-e-apoio.md`.
- Falta: guardar uma resposta não envia email (o próprio ecrã o diz, `components/contact-inbox.tsx:221,236`) — responder a uma marca é feito fora da plataforma; não há responsável atribuído, prazos/SLA, etiquetas, anexos, pesquisa por texto, nem ligação a notificações; alterações não entram em `audit_events`; o texto recebido é entrada não confiável e o formulário de parcerias não tem captcha (M1) — um agente que leia esta caixa fica exposto a injeção de instruções.

### B.3 Pedidos de piloto, privacidade e moderação
- Piloto: `pilot_requests` (`202609240006_guidance_timeline_pilots.sql:51-64`; estados new/contacted/accepted/closed, `internal_notes`, `consent_version`); submissão em `app/records/pilot-actions.ts` (captcha + honeypot + limites); `/admin/pilotos`. Sem histórico (as notas são substituídas) e sem email.
- Privacidade: `privacy_requests` (`kind` access/erasure/rectification; `status` pending/in_progress/completed/declined; `response`); `/conta/privacidade`, `/admin/privacidade`, exportação parcial em `app/api/account/export/route.ts`. O apagamento é manual.
- Moderação de anúncios: coluna `animais.moderacao` + RPC `moderate_animal(uuid,text,text)`; `/admin/anuncios`.
- Moderação de avaliações: `avaliacoes_canil.estado`, `shelter_review_reports`, `shelter_review_decisions` (registo de decisões), `shelter_review_replies`; RPC `moderate_shelter_review`.
- Verificação de canis: `canis.verificado` via `toggleShelterVerification`.
- Falta: nenhuma destas filas tem estado "proposto por agente, à espera de aprovação humana"; não há motivo estruturado nem reversão; decisões de piloto/privacidade não ficam auditadas.

### B.4 Email
- Código: `lib/email/outbox.ts` (worker `deliverEmailOutbox`, até 20 por execução, Resend), `lib/email/send.ts` (`emailLayout`, `escapeHtml`), `lib/email/notifications.ts` (morto), `app/api/jobs/email/route.ts` (GET com `Authorization: Bearer CRON_SECRET`), `.github/workflows/email-jobs.yml` (cron de 10 em 10 minutos).
- Tabela `email_outbox` (`202609070001_hardening.sql:220` + alterações): `recipient`, `animal_name`, `status`, `attempts`, `available_at`, `locked_at`, `sent_at`, `last_error`, `share_id`, `task_id`, `visit_id`, `cancelled_at`.
- Só existem 4 mensagens, com texto fixo no código (`lib/email/outbox.ts:22-37`): nova candidatura (para o canil), mudança de estado (para o adotante), partilha de dossier, lembrete de tarefa/visita. Produtores: triggers em `pedidos_adocao`, RPC `share_animal_documents`, triggers de lembretes em `shelter_tasks` e `visitas` (`202609240004_reminders.sql`).
- Falta para "enviar emails a canis": não há envio genérico (assunto/corpo livres), modelos editáveis, campanhas, rascunhos com aprovação, consentimento de marketing nem cancelamento de subscrição, tratamento de devoluções/queixas (sem webhook do Resend), nem histórico de envios visível na administração. Os contactos existentes são `canis.email_contacto` (coluna pública), `pilot_requests.email` e `contact_requests.email`, recolhidos para fins específicos (o consentimento do piloto é `pilot-contact-2026-09`) — reutilizá-los para marketing precisa de base legal.

### B.5 Notificações
- Tabela `notificacoes` (`user_profile_id`, `tipo`, `referencia`, `link`, `lida`); código em `lib/notifications/db.ts`, `app/notifications/actions.ts`, `app/api/notifications/route.ts`, `app/api/navbar-badges/route.ts`, `components/notifications-bell.tsx`, `components/notification-panel.tsx`.
- Falta: só há um produtor (M14); não existe notificação para administradores nem canal para avisar um agente de eventos novos.

### B.6 Migração `202609090002_trello_automation.sql`
- Cria `trello_jobs` (`card_id`, `state` READY/CLAIMED/IN_PROGRESS/PAUSED/REVIEW/DONE/FAILED, `branch`, `run_id`, `owner`, `attempts`, `checkpoint` jsonb, `delivery_pending`) e `trello_events` (deduplicação por `event_id`), com as RPC `trello_enqueue`, `trello_claim`, `trello_save` (linhas 18-45), só para `service_role`.
- Uso atual: nenhum código da aplicação as referencia (grep: só `lib/supabase/database.types.ts`, `tsconfig.json:45`, `eslint.config.mjs:16` e `.gitignore:58` com `/.trello-worker/`). Era a fila de um worker externo de desenvolvimento que não está no repositório. `trello_save` não tem transição para DONE.
- Valor: é o único padrão de fila de trabalhos com reclamação, tentativas e checkpoint já existente — serve de base ou deve ser removido.

### B.7 Comunicação e kit de media
- `docs/comunicacao/kit-lancamento.md` (textos de lançamento) e `docs/comunicacao/manuais-video.md` (5 guiões; o próprio documento diz que os vídeos não estão gravados). Guias escritos em `lib/help/guides.ts` (campo `video` opcional, por preencher).
- `scripts/generate-media-kit.mjs` gera 9 SVG em `public/media-kit/` (perfil, capas Facebook/YouTube, OG pt/en, 4 cartões) a partir de `public/brand/`; `scripts/export-media-kit.mjs` converte para PNG com Chromium (Playwright) e falha se o texto sair da tela.
- Falta: contas sociais, calendário editorial, agendamento/publicação, fila de aprovação de conteúdos, medição (UTM/analítica). Os geradores são um bom ponto de apoio para um agente produzir variantes, mas o texto está fixo no script.

### B.8 Registo de auditoria e eventos
- `audit_events` (`id`, `actor_id`, `entity`, `entity_id`, `operation`, `created_at`; leitura só para admin), alimentada por triggers em `pedidos_adocao`, `profiles`, `canis`, `animais`, `animal_documents`, `animal_handover`, `animal_records`, `document_shares`, `shelter_tasks`.
- `animal_timeline` (eventos por animal com `details` e `actor_id`), `contact_request_events`, `shelter_review_decisions`, `terms_acceptances`.
- Falta: sem valores antes/depois, motivo, tipo de ator (humano/agente) ou identificador de pedido; não cobre `contact_requests`, `pilot_requests`, `privacy_requests`, `app_settings` nem `email_outbox`; sem retenção; sem ecrã de consulta.

### B.9 Superfície de API / webhooks
- Handlers existentes: `app/api/jobs/email/route.ts`, `app/api/account/export/route.ts`, `app/api/animals/export/route.ts`, `app/api/documents/[documentId]/route.ts`, `app/api/navbar-badges/route.ts`, `app/api/notifications/route.ts`, `app/auth/callback/route.ts`. Todos por cookie de sessão, exceto o cron (bearer).
- Não existe API administrativa, chaves de API, contas de serviço com âmbitos, webhooks de entrada ou saída, nem servidor MCP.
- As únicas interfaces de máquina são: (a) PostgREST do Supabase com JWT de utilizador, sujeito a RLS e à política `admin_requires_mfa` (um JWT de admin sem TOTP não vê nada); (b) a chave `service_role`, usada em `app/records/pilot-actions.ts:35`, `app/contact/actions.ts:49`, `lib/email/outbox.ts:6,149`, que ignora o RLS — demasiado poderosa para entregar a um agente.

### B.10 O que falta, em resumo, para um agente externo operar com segurança
1. Identidade própria: papel/conta de serviço de agente com âmbitos (hoje só `user`/`canil`/`admin`), sem acesso à `service_role`.
2. Uma API estreita (RPC ou rotas) por caso de uso — ler filas, propor resposta, propor decisão — em vez de acesso às tabelas.
3. Fila de aprovação humana: tabela de ações propostas (proposta → aprovada/rejeitada → executada) com chave de idempotência; nenhuma fila atual tem este estado.
4. Auditoria com tipo de ator, carga útil e antes/depois; cobrir contactos, pilotos, privacidade, definições e emails.
5. Modelo de ticket: responsável, prazo, etiquetas, primeira resposta, e envio efetivo da resposta por email.
6. Email de saída com rascunho, aprovação, modelos, consentimento e cancelamento de subscrição, devoluções.
7. Fluxo de eventos (outbox de eventos de domínio ou webhooks) para o agente reagir sem sondar a base.
8. Vistas de leitura sem dados pessoais para marketing/relatórios.
9. Limites de taxa e interruptor geral (por exemplo em `app_settings`).
10. Tratar todo o texto recebido (contactos, pilotos, avaliações, chat) como não confiável: fechar primeiro A1 e M1.

---

## O que NÃO vi

- Não corri os testes e2e nem iniciei o Supabase. Não inspecionei o projeto Supabase alojado (concessões reais, políticas de Storage, fornecedores OAuth, SMTP, backups), o alojamento da app, os segredos do GitHub, o Sentry nem DNS/domínio de email. Por isso A1 e M2 ficam como hipóteses até serem confirmadas na base real.
- A análise de SQL foi feita sobre o estado final das 20 migrações numa base PGlite com substitutos de `auth`/`storage`; o comportamento real do Storage e do Auth do Supabase não foi reproduzido.
- Não li linha a linha todas as páginas e componentes: li todas as Server Actions (apenas por alto `app/support/actions.ts`, `app/canil/public-page-actions.ts`, `app/match/actions.ts`, `app/favorites/actions.ts`), os handlers de API, o proxy, a camada de catálogo/cache, o email e a administração. A maioria das páginas de `app/[locale]/(dashboard)/**`, o conteúdo de `lib/i18n/dictionaries.ts`, `scripts/seed-demo.mjs` e os 18 SQL históricos da raiz de `supabase/` não foram revistos em detalhe.
- Sem medições em execução: nada de Lighthouse, axe, analisador de bundle ou testes de carga; os achados de desempenho e acessibilidade vêm só da leitura do código. Sem revisão visual.
- Não analisei a aplicabilidade individual de cada aviso do Next.js; não repeti o build nem corri qualquer atualização.
- Uso de APIs do Next confirmado na documentação local apenas para `proxy.ts`, `unstable_cache`, `updateTag` e `after`; não assinalei nenhum uso do Next como errado de memória.
