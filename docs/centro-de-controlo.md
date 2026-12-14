# Centro de controlo

O centro de controlo junta, numa página do painel de administração (`/pt/admin/controlo`), o trabalho preparado por agentes: rascunhos de publicações para redes sociais e respostas a pedidos de contacto. Os agentes escrevem e quem administra decide. Nada sai da plataforma sem aprovação, exceto nos tipos que forem postos em automático, e só até ao limite diário.

Esta primeira versão tem dois agentes:

| Tipo | O que faz | Quem escreve | Como sai | Autonomia máxima |
| --- | --- | --- | --- | --- |
| Publicação: novo animal (`social.new_animal`) | Rascunho de publicação quando um canil publica um animal com fotografia | Servidor (texto fixo) ou modelo no PC | Publicação feita à mão nas redes; depois marca-se como publicada | Com aprovação |
| Resposta a contactos (`contact.reply`) | Rascunho de resposta a pedidos de parceria e de apoio | Modelo no PC | Email enviado pela plataforma e registado no histórico do pedido | Automático (com limite diário) |

A autonomia máxima está fixada na migração. A página não a deixa subir e a base de dados recusa qualquer alteração acima dela: as publicações nas redes sociais nunca passam a automático sem uma nova migração.

## Como funciona

```
Supabase (fila, propostas, registo)
   ▲            ▲
   │            │  /api/control/tasks/*  (token próprio do worker)
   │            │
 job do      worker no PC ── Ollama (modelo local)
 servidor
 (/api/jobs/control, a cada 10 min)
   │
   └─ envia os emails aprovados (Resend)

/admin/controlo  ← aprovação, edição, pausa e definições
```

1. **Fila.** Um pedido de contacto novo cria uma tarefa `contact.reply`. O job do servidor procura animais de canis publicados nos últimos 14 dias, visíveis ao público e com fotografia, e cria tarefas `social.new_animal`. Um tipo desligado não cria tarefas.
2. **Rascunho.** O servidor trata as tarefas que lhe cabem com um texto fixo. O worker do PC pede as restantes, escreve o rascunho com o modelo local e devolve-o como proposta.
3. **Aprovação.** A proposta aparece em `/admin/controlo`. Pode editar-se o texto antes de aprovar; o original fica guardado.
4. **Saída.** Publicações aprovadas ficam em "Aprovadas, por concluir" até serem publicadas à mão e marcadas como publicadas (com a ligação, se se quiser). Respostas aprovadas são enviadas pelo job seguinte.

Cada passo fica no registo de ações (`control_audit`) e cada execução de um agente fica em `control_runs`, com tokens e duração.

## Regras de segurança

- **O worker nunca recebe a chave `service_role`.** Usa só `CONTROL_WORKER_TOKEN`, que dá acesso a duas rotas: pedir tarefas e devolver resultados. Não lê tabelas, não envia emails e não vê o email de quem escreveu.
- **O texto de terceiros é tratado como dados.** As mensagens dos pedidos e as descrições dos animais vão para o modelo entre marcas próprias, com instruções para não seguir ordens que lá estejam. As ligações para a ficha do animal são feitas pelo código, nunca pelo modelo.
- **Avisos na proposta.** Quando o rascunho tem ligações ou contactos, expressões do português do Brasil, ou o modelo pede atenção, a proposta mostra um aviso.
- **Pausa geral.** O botão "Pausar todos os agentes" trava de imediato a entrega de tarefas, a aprovação automática e os envios. As propostas existentes continuam visíveis.
- **Limite diário.** Nos tipos com envio, o executor não passa do número de envios definido para as últimas 24 horas.
- **Sem envios duplicados.** Cada email leva uma chave de idempotência; uma proposta só é executada uma vez.
- **Só administradores com segundo fator.** As funções de revisão confirmam na base de dados que quem chama é administrador com MFA.

## Ativação

### 1. Migração

Aplicar `supabase/migrations/202612140001_control_centre.sql` numa cópia da base, confirmar, e depois em produção. Cria as tabelas `control_*`, as funções e o gatilho em `contact_requests`. Os dois tipos começam assim: publicações "Com aprovação", respostas "Desligado".

### 2. Variáveis no servidor

Além das que o envio de emails já usa (`SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`):

| Variável | Para quê |
| --- | --- |
| `CONTROL_WORKER_TOKEN` | Segredo partilhado com o worker do PC. Pelo menos 32 caracteres. Sem ele, as rotas do worker respondem 503. |
| `SUPPORT_EMAIL` (opcional) | Endereço para onde vão as respostas de quem recebe os emails (`reply_to`). |

Gerar o token com:

```sh
openssl rand -hex 32
```

### 3. Execução periódica

O workflow `.github/workflows/email-jobs.yml` chama `/api/jobs/control` a cada 10 minutos quando a variável de repositório `CONTROL_CENTRE_ENABLED` é `true` (Settings → Secrets and variables → Actions → Variables). Usa os mesmos segredos `APP_URL` e `CRON_SECRET` do envio de emails. Pode ser substituído pelo cron do alojamento.

### 4. Worker no PC

O worker é um único ficheiro sem dependências (`scripts/control-worker.mjs`). Precisa de Node 22 ou mais recente e do [Ollama](https://ollama.com).

1. Instalar o Ollama e descarregar o modelo:

   ```sh
   ollama pull qwen3.5:9b
   ```

   Com uma placa gráfica de 8 GB, um modelo de 7 a 9 mil milhões de parâmetros em Q4 cabe na memória da placa. Com menos memória, escolher um modelo mais pequeno e indicá-lo em `OLLAMA_MODEL`. A escolha de modelos está explicada no relatório `reports/Centro de controlo com agentes IA.md`.

2. Criar um ficheiro `.env.worker` (fica fora do Git) ao lado do script:

   ```sh
   FYA_URL=https://fya.pt
   CONTROL_WORKER_TOKEN=<o mesmo token do servidor>
   WORKER_NAME=pc
   OLLAMA_MODEL=qwen3.5:9b
   ```

   Opcionais: `OLLAMA_URL` (por omissão `http://127.0.0.1:11434`), `OLLAMA_NUM_CTX` (8192), `OLLAMA_TIMEOUT_SECONDS` (300), `OLLAMA_THINK` (`true`/`false`), `POLL_SECONDS` (60), `WORKER_BATCH` (3) e `WORKER_KINDS` (por exemplo `contact.reply`).

3. Testar uma passagem:

   ```sh
   node --env-file=.env.worker scripts/control-worker.mjs --once
   ```

4. Deixar a correr sem `--once`. No Windows, pode arrancar com o Agendador de Tarefas ao iniciar sessão.

### 5. Primeiro teste

1. Em `/pt/admin/controlo`, pôr "Resposta a contactos" em "Com aprovação".
2. Enviar um pedido de parceria de teste em `/pt/parcerias` com um email próprio.
3. Correr o worker com `--once` e abrir a página: a proposta deve aparecer com o pedido original.
4. Aprovar e esperar pelo job seguinte (ou correr o workflow à mão). O email deve chegar e o pedido deve passar a "Em análise", com a resposta no histórico.

## Uso diário

- **Por aprovar:** editar o texto se for preciso e aprovar ou rejeitar. A nota interna fica no histórico.
- **Aprovadas, por concluir:** copiar o texto, publicar nas redes, colar a ligação e marcar como publicado. Propostas que falharam mostram o erro e podem ser canceladas.
- **Agentes e autonomia:** desligar um tipo, escolher quem escreve o rascunho e o limite diário.
- **Tarefas que falharam:** uma tarefa falha depois de três tentativas (por exemplo, o PC desligado ou o modelo a responder fora do formato). As tarefas presas num worker são libertadas ao fim de 15 minutos.

## O que falta

- **Publicar diretamente nas redes sociais.** Exige uma aplicação aprovada pela Meta (Instagram e Facebook) e contas de empresa. Por agora, publica-se à mão.
- **Fotografias dos canis nas redes.** Os termos de utilização ainda não dizem que a FYA pode reutilizar as fotografias dos animais nas suas redes sociais. Confirmar isto com os canis, ou acrescentar a cláusula aos termos, antes de publicar.
- **Contactar canis por iniciativa própria.** Precisa de uma lista de contactos com origem conhecida, de base legal para o contacto comercial (RGPD) com opção de recusa em cada email, e de um domínio de envio aquecido. Ainda não está feito.
- **Ler emails recebidos e tickets de suporte.** As respostas de quem recebe vão para `SUPPORT_EMAIL`; a plataforma ainda não as lê.
- **Agentes de desenvolvimento.** Continuam a ser feitos com o Claude Code sobre o repositório, fora deste centro.

## Ficheiros

| Ficheiro | Conteúdo |
| --- | --- |
| `supabase/migrations/202612140001_control_centre.sql` | Tabelas, funções, permissões e gatilho |
| `app/[locale]/(admin)/admin/controlo/page.tsx` | Página de aprovação |
| `app/control/actions.ts` | Ações da página (aprovar, rejeitar, publicar, cancelar, pausar, definições) |
| `app/api/jobs/control/route.ts` | Job periódico do servidor |
| `app/api/control/tasks/claim/route.ts`, `app/api/control/tasks/[taskId]/route.ts` | Rotas do worker |
| `lib/control/` | Rótulos, modelos de texto, protocolo do worker e execução no servidor |
| `scripts/control-worker.mjs` | Worker do PC |
| `tests/control-centre.test.mjs`, `tests/control-model.test.mjs` | Testes da base de dados, do protocolo e do worker |
