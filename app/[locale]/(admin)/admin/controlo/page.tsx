import { notFound, redirect } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { getAuthUser } from "@/lib/supabase/get-user";
import { resolveUserRole } from "@/lib/auth/role";
import { hasSecondFactor, mfaPath } from "@/lib/auth/mfa";
import { SubmitButton } from "@/components/submit-button";
import {
  cancelProposal,
  markProposalExecuted,
  reviewProposal,
  setControlPaused,
  updateControlKind,
} from "@/app/control/actions";
import {
  allowedAutonomy,
  auditActionLabel,
  autonomyLabel,
  handlerLabel,
  kindHelp,
  kindLabel,
  proposalStatusLabel,
  safeHttpsUrl,
} from "@/lib/control/model";
import type { Database, Json } from "@/lib/supabase/database.types";

type Tables = Database["public"]["Tables"];
type Proposal = Tables["control_proposals"]["Row"];
type Kind = Tables["control_kinds"]["Row"];
type ContactRequest = Pick<
  Tables["contact_requests"]["Row"],
  | "id"
  | "kind"
  | "organization"
  | "contact_name"
  | "category"
  | "subject"
  | "message"
>;

const PAGE_SIZE = 25;

const SUCCESS = {
  approved: ["Proposta aprovada.", "Proposal approved."],
  rejected: ["Proposta rejeitada.", "Proposal rejected."],
  published: ["Marcada como publicada.", "Marked as published."],
  cancelled: ["Proposta cancelada.", "Proposal cancelled."],
  paused: ["Todos os agentes estão em pausa.", "All agents are paused."],
  resumed: ["Os agentes voltaram a trabalhar.", "Agents resumed."],
  kind: ["Definições guardadas.", "Settings saved."],
} as const;

const ERRORS = {
  invalid: ["Dados inválidos.", "Invalid data."],
  stale: [
    "Esta proposta já tinha sido tratada. A lista foi atualizada.",
    "This proposal was already handled. The list has been refreshed.",
  ],
  link: [
    "A ligação da publicação tem de começar por https://.",
    "The post link must start with https://.",
  ],
  kind: [
    "Não foi possível guardar. O nível de autonomia não pode passar do máximo deste tipo.",
    "Could not save. Autonomy cannot exceed this kind's maximum.",
  ],
  failed: [
    "Não foi possível concluir a ação.",
    "Could not complete the action.",
  ],
} as const;

function message(
  table: Record<string, readonly [string, string]>,
  code: string | undefined,
  pt: boolean,
) {
  const entry = code && Object.hasOwn(table, code) ? table[code] : null;
  return entry ? entry[pt ? 0 : 1] : null;
}

function detailsOf(value: Json): Record<string, Json | undefined> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
}

function when(value: string | null, locale: string) {
  if (!value) return "";
  return new Date(value).toLocaleString(locale === "pt" ? "pt-PT" : "en-GB", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Lisbon",
  });
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function money(value: number, locale: string) {
  return value.toLocaleString(locale === "pt" ? "pt-PT" : "en-GB", {
    style: "currency",
    currency: "USD",
  });
}

async function count(query: PromiseLike<{ count: number | null }>) {
  return (await query).count ?? 0;
}

export default async function ControlCentre({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const pt = locale === "pt";
  const search = await searchParams;

  // O layout já verifica isto; repetimos porque a página pode ser pedida diretamente.
  const { supabase, user } = await getAuthUser();
  if (!supabase || !user) redirect(`/${locale}/auth/login?next=/admin`);
  if ((await resolveUserRole(supabase, user)) !== "admin") notFound();
  if (!(await hasSecondFactor(supabase))) {
    redirect(mfaPath(locale, `/${locale}/admin/controlo`));
  }

  const since = daysAgo(30);
  const [
    stateResult,
    kindsResult,
    pendingResult,
    actionResult,
    historyResult,
    failedTasksResult,
    runsResult,
    auditResult,
    queuedCount,
    claimedCount,
  ] = await Promise.all([
    supabase.from("control_state").select("*").maybeSingle(),
    supabase.from("control_kinds").select("*").order("kind"),
    supabase
      .from("control_proposals")
      .select("*", { count: "exact" })
      .eq("status", "pending")
      .order("created_at")
      .limit(PAGE_SIZE),
    supabase
      .from("control_proposals")
      .select("*")
      .in("status", ["approved", "executing", "failed"])
      .order("updated_at")
      .limit(PAGE_SIZE),
    supabase
      .from("control_proposals")
      .select("*")
      .in("status", ["executed", "rejected", "cancelled"])
      .order("updated_at", { ascending: false })
      .limit(15),
    supabase
      .from("control_tasks")
      .select("id, kind, attempts, last_error, updated_at", { count: "exact" })
      .eq("status", "failed")
      .order("updated_at", { ascending: false })
      .limit(5),
    supabase
      .from("control_runs")
      .select(
        "agent, model, outcome, input_tokens, output_tokens, cost_usd, created_at",
      )
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase
      .from("control_audit")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(15),
    count(
      supabase
        .from("control_tasks")
        .select("id", { count: "exact", head: true })
        .eq("status", "queued"),
    ),
    count(
      supabase
        .from("control_tasks")
        .select("id", { count: "exact", head: true })
        .eq("status", "claimed"),
    ),
  ]);

  const loadError = [
    stateResult,
    kindsResult,
    pendingResult,
    actionResult,
    historyResult,
    failedTasksResult,
    runsResult,
    auditResult,
  ].find((result) => result.error)?.error;
  if (loadError) throw new Error("Unable to load the control centre");

  const state = stateResult.data;
  const kinds = kindsResult.data ?? [];
  const kindByName = new Map(kinds.map((kind) => [kind.kind, kind]));
  const pending = pendingResult.data ?? [];
  const awaiting = actionResult.data ?? [];
  const history = historyResult.data ?? [];
  const failedTasks = failedTasksResult.data ?? [];
  const runs = runsResult.data ?? [];
  const audit = auditResult.data ?? [];

  const contactIds = [...pending, ...awaiting]
    .filter((proposal) => proposal.subject_type === "contact_request")
    .map((proposal) => proposal.subject_id);
  const contacts = new Map<string, ContactRequest>();
  if (contactIds.length) {
    const { data } = await supabase
      .from("contact_requests")
      .select(
        "id, kind, organization, contact_name, category, subject, message",
      )
      .in("id", [...new Set(contactIds)]);
    for (const request of data ?? []) contacts.set(request.id, request);
  }

  const totals = runs.reduce(
    (sum, run) => ({
      ok: sum.ok + (run.outcome === "ok" ? 1 : 0),
      errors: sum.errors + (run.outcome === "error" ? 1 : 0),
      tokens: sum.tokens + run.input_tokens + run.output_tokens,
      cost: sum.cost + Number(run.cost_usd),
    }),
    { ok: 0, errors: 0, tokens: 0, cost: 0 },
  );
  const lastWorkerRun = runs.find((run) => run.agent.startsWith("agente:"));

  const success = message(SUCCESS, search.success, pt);
  const error = message(ERRORS, search.error, pt);

  return (
    <main id="main-content" className="min-w-0 space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">{pt ? "Administração" : "Administration"}</p>
        <h1 className="page-title">
          {pt ? "Centro de controlo" : "Control centre"}
        </h1>
        <p className="max-w-3xl text-muted-foreground">
          {pt
            ? "Os agentes preparam rascunhos e tu decides. Nada sai da plataforma sem passar por aqui, exceto os tipos que puseres em automático, e mesmo esses respeitam o limite diário."
            : "Agents prepare drafts and you decide. Nothing leaves the platform without passing through here, except kinds you set to automatic, which still respect the daily limit."}
        </p>
      </header>

      {success && (
        <p
          role="status"
          className="rounded-xl border border-border bg-card px-4 py-3"
        >
          {success}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 bg-card px-4 py-3 text-destructive"
        >
          {error}
        </p>
      )}

      <section
        aria-labelledby="control-state"
        className="support-panel space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 id="control-state" className="text-xl font-bold">
              {state?.paused
                ? pt
                  ? "Agentes em pausa"
                  : "Agents paused"
                : pt
                  ? "Agentes ativos"
                  : "Agents running"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {state?.paused
                ? pt
                  ? "Não há tarefas novas, nem envios. As propostas já feitas continuam aqui."
                  : "No new tasks and no sending. Existing proposals stay here."
                : pt
                  ? "A pausa trava de imediato o worker do PC, o job do servidor e os envios."
                  : "Pausing immediately stops the PC worker, the server job and sending."}
            </p>
            {state?.paused && state.paused_reason && (
              <p className="text-sm">
                {pt ? "Motivo: " : "Reason: "}
                {state.paused_reason}
              </p>
            )}
          </div>
          <form
            action={setControlPaused}
            className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-end"
          >
            <input type="hidden" name="locale" value={locale} />
            <input
              type="hidden"
              name="paused"
              value={state?.paused ? "false" : "true"}
            />
            {!state?.paused && (
              <label className="block text-sm font-medium">
                {pt ? "Motivo (opcional)" : "Reason (optional)"}
                <input name="reason" maxLength={300} className="field" />
              </label>
            )}
            <SubmitButton
              className={
                state?.paused
                  ? "button-primary"
                  : "button-secondary border-destructive/50 text-destructive"
              }
            >
              {state?.paused
                ? pt
                  ? "Retomar os agentes"
                  : "Resume agents"
                : pt
                  ? "Pausar todos os agentes"
                  : "Pause all agents"}
            </SubmitButton>
          </form>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
          <Stat
            label={pt ? "Por aprovar" : "Pending"}
            value={String(pendingResult.count ?? pending.length)}
          />
          <Stat
            label={pt ? "Tarefas em fila / em curso" : "Tasks queued / running"}
            value={`${queuedCount} / ${claimedCount}`}
          />
          <Stat
            label={pt ? "Execuções (30 dias)" : "Runs (30 days)"}
            value={
              pt
                ? `${totals.ok} ok · ${totals.errors} com erro`
                : `${totals.ok} ok · ${totals.errors} failed`
            }
          />
          <Stat
            label={
              pt ? "Tokens e custo (30 dias)" : "Tokens and cost (30 days)"
            }
            value={`${totals.tokens.toLocaleString(pt ? "pt-PT" : "en-GB")} · ${money(totals.cost, locale)}`}
          />
        </dl>
        <p className="text-sm text-muted-foreground">
          {lastWorkerRun
            ? pt
              ? `Último trabalho do PC: ${when(lastWorkerRun.created_at, locale)} (${lastWorkerRun.agent}${lastWorkerRun.model ? `, ${lastWorkerRun.model}` : ""}).`
              : `Last PC run: ${when(lastWorkerRun.created_at, locale)} (${lastWorkerRun.agent}${lastWorkerRun.model ? `, ${lastWorkerRun.model}` : ""}).`
            : pt
              ? "O worker do PC ainda não fez nenhum trabalho nos últimos 30 dias."
              : "The PC worker has not run in the last 30 days."}
        </p>
      </section>

      <section aria-labelledby="control-pending" className="space-y-4">
        <h2 id="control-pending" className="text-2xl font-bold">
          {pt ? "Por aprovar" : "Waiting for approval"}
        </h2>
        {!pending.length && (
          <p className="text-muted-foreground">
            {pt ? "Não há propostas à espera." : "No proposals are waiting."}
          </p>
        )}
        {pending.map((proposal) => (
          <PendingProposal
            key={proposal.id}
            proposal={proposal}
            kind={kindByName.get(proposal.kind)}
            contact={contacts.get(proposal.subject_id)}
            locale={locale}
          />
        ))}
        {(pendingResult.count ?? 0) > pending.length && (
          <p className="text-sm text-muted-foreground">
            {pt
              ? `A mostrar as ${pending.length} mais antigas de ${pendingResult.count}.`
              : `Showing the oldest ${pending.length} of ${pendingResult.count}.`}
          </p>
        )}
      </section>

      <section aria-labelledby="control-awaiting" className="space-y-4">
        <h2 id="control-awaiting" className="text-2xl font-bold">
          {pt ? "Aprovadas, por concluir" : "Approved, not done yet"}
        </h2>
        {!awaiting.length && (
          <p className="text-muted-foreground">
            {pt ? "Nada por concluir." : "Nothing outstanding."}
          </p>
        )}
        {awaiting.map((proposal) => (
          <AwaitingProposal
            key={proposal.id}
            proposal={proposal}
            kind={kindByName.get(proposal.kind)}
            contact={contacts.get(proposal.subject_id)}
            locale={locale}
          />
        ))}
      </section>

      <section aria-labelledby="control-kinds" className="space-y-4">
        <h2 id="control-kinds" className="text-2xl font-bold">
          {pt ? "Agentes e autonomia" : "Agents and autonomy"}
        </h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {pt
            ? "O máximo de cada tipo está fixado na base de dados: publicações nas redes sociais nunca passam a automático. Antes de publicar fotografias dos canis nas redes sociais, confirma que os termos de utilização o permitem."
            : "Each kind's maximum is fixed in the database: social posts can never become automatic. Before posting shelter photos on social media, check that the terms of use allow it."}
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          {kinds.map((kind) => (
            <KindSettings key={kind.kind} kind={kind} locale={locale} />
          ))}
        </div>
      </section>

      {failedTasks.length > 0 && (
        <section aria-labelledby="control-failed" className="space-y-3">
          <h2 id="control-failed" className="text-2xl font-bold">
            {pt ? "Tarefas que falharam" : "Failed tasks"}
          </h2>
          <ul className="space-y-2 text-sm">
            {failedTasks.map((task) => (
              <li
                key={task.id}
                className="rounded-xl border border-border bg-card px-4 py-3"
              >
                <p className="font-semibold">
                  {kindLabel(task.kind, locale)} ·{" "}
                  {when(task.updated_at, locale)}
                  {" · "}
                  {pt
                    ? `${task.attempts} tentativas`
                    : `${task.attempts} attempts`}
                </p>
                {task.last_error && (
                  <p className="text-muted-foreground">{task.last_error}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="control-history" className="space-y-3">
        <h2 id="control-history" className="text-2xl font-bold">
          {pt ? "Histórico" : "History"}
        </h2>
        {!history.length && (
          <p className="text-muted-foreground">
            {pt ? "Ainda não há histórico." : "No history yet."}
          </p>
        )}
        <ul className="space-y-2 text-sm">
          {history.map((proposal) => {
            const ref = safeHttpsUrl(proposal.execution_ref);
            return (
              <li
                key={proposal.id}
                className="rounded-xl border border-border bg-card px-4 py-3"
              >
                <p className="font-semibold">{proposal.title}</p>
                <p className="text-muted-foreground">
                  {kindLabel(proposal.kind, locale)} ·{" "}
                  {proposalStatusLabel(proposal.status, locale)} ·{" "}
                  {when(proposal.updated_at, locale)}
                  {proposal.edited && (pt ? " · editada" : " · edited")}
                  {proposal.auto_approved &&
                    (pt ? " · aprovada automaticamente" : " · auto-approved")}
                </p>
                {proposal.review_note && (
                  <p>
                    {pt ? "Nota: " : "Note: "}
                    {proposal.review_note}
                  </p>
                )}
                {ref && (
                  <a
                    href={ref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-primary underline"
                  >
                    {pt ? "Ver publicação" : "View post"}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="control-audit" className="space-y-3">
        <h2 id="control-audit" className="text-2xl font-bold">
          {pt ? "Registo de ações" : "Audit log"}
        </h2>
        {!audit.length && (
          <p className="text-muted-foreground">
            {pt ? "Ainda não há ações registadas." : "Nothing recorded yet."}
          </p>
        )}
        <ul className="space-y-1 text-sm">
          {audit.map((entry) => (
            <li key={entry.id} className="break-words">
              <span className="text-muted-foreground">
                {when(entry.created_at, locale)}
              </span>{" "}
              <span className="font-semibold">
                {actorLabel(entry.actor_type, entry.actor_name, pt)}
              </span>{" "}
              {auditActionLabel(entry.action, locale)}
              {auditKind(entry) && ` (${kindLabel(auditKind(entry)!, locale)})`}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function actorLabel(type: string, name: string | null, pt: boolean) {
  if (type === "human") return pt ? "Administrador" : "Admin";
  if (type === "agent") return name ?? (pt ? "Agente" : "Agent");
  const system = pt ? "Sistema" : "System";
  return name ? `${system} (${name})` : system;
}

function auditKind(entry: { entity: string; entity_id: string; detail: Json }) {
  if (entry.entity === "control_kinds") return entry.entity_id;
  const kind = detailsOf(entry.detail).kind;
  return typeof kind === "string" ? kind : null;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border px-4 py-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-lg font-bold">{value}</dd>
    </div>
  );
}

function Warnings({
  details,
  pt,
}: {
  details: Record<string, Json | undefined>;
  pt: boolean;
}) {
  const notes: string[] = [];
  if (details.urgency === "alta")
    notes.push(pt ? "O agente marcou como urgente." : "Marked urgent.");
  if (details.needs_attention === true)
    notes.push(
      typeof details.reason === "string" && details.reason
        ? details.reason
        : pt
          ? "O agente pediu atenção especial."
          : "The agent asked for extra attention.",
    );
  if (typeof details.pt_br_markers === "string")
    notes.push(
      pt
        ? `Possíveis expressões do português do Brasil: ${details.pt_br_markers}.`
        : `Possible Brazilian Portuguese wording: ${details.pt_br_markers}.`,
    );
  if (!notes.length) return null;
  return (
    <ul className="space-y-1 rounded-xl border border-destructive/40 px-4 py-3 text-sm">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}

function Origin({ proposal, locale }: { proposal: Proposal; locale: string }) {
  const pt = locale === "pt";
  const author =
    proposal.author_type === "system"
      ? pt
        ? "texto fixo do servidor"
        : "server template"
      : `${proposal.author}${proposal.model ? ` · ${proposal.model}` : ""}`;
  return (
    <p className="text-sm text-muted-foreground">
      {kindLabel(proposal.kind, locale)} · {when(proposal.created_at, locale)} ·{" "}
      {author}
    </p>
  );
}

function Subject({
  proposal,
  contact,
  locale,
}: {
  proposal: Proposal;
  contact: ContactRequest | undefined;
  locale: string;
}) {
  const pt = locale === "pt";
  const details = detailsOf(proposal.details);
  if (proposal.subject_type === "contact_request") {
    if (!contact)
      return (
        <p className="text-sm text-muted-foreground">
          {pt
            ? "Pedido de contacto já não existe."
            : "Contact request no longer exists."}
        </p>
      );
    return (
      <details className="rounded-xl border border-border px-4 py-3 text-sm">
        <summary className="cursor-pointer font-semibold">
          {pt ? "Pedido original: " : "Original request: "}
          {contact.subject}
        </summary>
        <p className="mt-2 text-muted-foreground">
          {contact.organization} · {contact.contact_name} · {contact.category}
        </p>
        <p className="mt-2 whitespace-pre-wrap break-words">
          {contact.message}
        </p>
        <p className="mt-2 text-muted-foreground">
          {pt
            ? "A resposta vai para o email deste pedido e fica registada no seu histórico."
            : "The reply goes to this request's email and is recorded in its history."}
        </p>
      </details>
    );
  }
  const link = safeHttpsUrl(details.link);
  const image = safeHttpsUrl(details.image_url);
  if (!link && !image) return null;
  return (
    <p className="flex flex-wrap gap-4 text-sm">
      {link && (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline"
        >
          {pt ? "Abrir a ficha do animal" : "Open the animal page"}
        </a>
      )}
      {image && (
        <a
          href={image}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline"
        >
          {pt ? "Abrir a fotografia" : "Open the photo"}
        </a>
      )}
    </p>
  );
}

function PendingProposal({
  proposal,
  kind,
  contact,
  locale,
}: {
  proposal: Proposal;
  kind: Kind | undefined;
  contact: ContactRequest | undefined;
  locale: string;
}) {
  const pt = locale === "pt";
  const email = kind?.channel === "email";
  return (
    <article className="support-panel">
      <Origin proposal={proposal} locale={locale} />
      <Warnings details={detailsOf(proposal.details)} pt={pt} />
      <Subject proposal={proposal} contact={contact} locale={locale} />
      <form action={reviewProposal} className="space-y-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="proposalId" value={proposal.id} />
        <label className="block text-sm font-medium">
          {email
            ? pt
              ? "Assunto do email"
              : "Email subject"
            : pt
              ? "Título interno"
              : "Internal title"}
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={proposal.title}
            className="field"
          />
        </label>
        <label className="block text-sm font-medium">
          {email
            ? pt
              ? "Texto do email"
              : "Email text"
            : pt
              ? "Texto da publicação"
              : "Post text"}
          <textarea
            name="body"
            required
            maxLength={10000}
            rows={10}
            defaultValue={proposal.body}
            className="field"
          />
        </label>
        <label className="block text-sm font-medium">
          {pt ? "Nota interna (opcional)" : "Internal note (optional)"}
          <input name="note" maxLength={1000} className="field" />
        </label>
        <p className="text-sm text-muted-foreground">
          {email
            ? pt
              ? "Ao aprovar, o email é enviado na próxima execução do job, com o texto que estiver nesta caixa."
              : "On approval, the email is sent on the next job run, with the text in this box."
            : pt
              ? "Ao aprovar, a proposta passa para a lista de publicações por fazer. Publicas tu e marcas como publicado."
              : "On approval it moves to the list of posts to make. You publish it and mark it as published."}
        </p>
        <div className="flex flex-wrap gap-2">
          <SubmitButton
            name="decision"
            value="approve"
            className="button-primary"
          >
            {email
              ? pt
                ? "Aprovar e enviar"
                : "Approve and send"
              : pt
                ? "Aprovar"
                : "Approve"}
          </SubmitButton>
          <SubmitButton
            name="decision"
            value="reject"
            formNoValidate
            className="button-secondary border-destructive/50 text-destructive"
          >
            {pt ? "Rejeitar" : "Reject"}
          </SubmitButton>
        </div>
      </form>
    </article>
  );
}

function AwaitingProposal({
  proposal,
  kind,
  contact,
  locale,
}: {
  proposal: Proposal;
  kind: Kind | undefined;
  contact: ContactRequest | undefined;
  locale: string;
}) {
  const pt = locale === "pt";
  const manual = kind?.channel === "manual";
  const status = proposalStatusLabel(proposal.status, locale);
  return (
    <article className="support-panel">
      <Origin proposal={proposal} locale={locale} />
      <h3 className="text-lg font-bold">{proposal.title}</h3>
      <p className="text-sm font-semibold">
        {status}
        {proposal.auto_approved &&
          (pt ? " · aprovada automaticamente" : " · auto-approved")}
        {proposal.status === "approved" &&
          !manual &&
          (pt ? " · à espera do envio" : " · waiting to be sent")}
      </p>
      {proposal.last_error && (
        <p className="text-sm text-destructive">{proposal.last_error}</p>
      )}
      <Subject proposal={proposal} contact={contact} locale={locale} />
      <p className="whitespace-pre-wrap break-words rounded-xl border border-border px-4 py-3 text-sm">
        {proposal.body}
      </p>
      {manual && proposal.status === "approved" && (
        <form
          action={markProposalExecuted}
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
        >
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="proposalId" value={proposal.id} />
          <label className="block min-w-0 flex-1 text-sm font-medium">
            {pt
              ? "Ligação da publicação (opcional)"
              : "Link to the post (optional)"}
            <input
              name="ref"
              type="url"
              maxLength={500}
              pattern="https://.*"
              placeholder="https://"
              className="field"
            />
          </label>
          <SubmitButton className="button-primary">
            {pt ? "Marcar como publicado" : "Mark as published"}
          </SubmitButton>
        </form>
      )}
      {proposal.status !== "executing" && (
        <form
          action={cancelProposal}
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
        >
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="proposalId" value={proposal.id} />
          <label className="block min-w-0 flex-1 text-sm font-medium">
            {pt ? "Nota (opcional)" : "Note (optional)"}
            <input name="note" maxLength={1000} className="field" />
          </label>
          <SubmitButton className="button-secondary border-destructive/50 text-destructive">
            {pt ? "Cancelar" : "Cancel"}
          </SubmitButton>
        </form>
      )}
    </article>
  );
}

function KindSettings({ kind, locale }: { kind: Kind; locale: string }) {
  const pt = locale === "pt";
  const levels = allowedAutonomy(kind.max_autonomy);
  const id = `kind-${kind.kind.replace(/[^a-z]/g, "-")}`;
  return (
    <form
      action={updateControlKind}
      aria-labelledby={id}
      className="support-panel"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind.kind} />
      <div className="space-y-1">
        <h3 id={id} className="text-lg font-bold">
          {kindLabel(kind.kind, locale)}
        </h3>
        <p className="text-sm text-muted-foreground">
          {kindHelp(kind.kind, locale)}
        </p>
        <p className="text-sm text-muted-foreground">
          {pt ? "Máximo permitido: " : "Maximum allowed: "}
          {autonomyLabel(kind.max_autonomy, locale)}
        </p>
      </div>
      <label className="block text-sm font-medium">
        {pt ? "Autonomia" : "Autonomy"}
        <select name="autonomy" defaultValue={kind.autonomy} className="field">
          {levels.map((level) => (
            <option key={level} value={level}>
              {autonomyLabel(level, locale)}
            </option>
          ))}
        </select>
      </label>
      {kind.handlers.length > 1 ? (
        <label className="block text-sm font-medium">
          {pt ? "Quem escreve o rascunho" : "Who writes the draft"}
          <select name="handler" defaultValue={kind.handler} className="field">
            {kind.handlers.map((handler) => (
              <option key={handler} value={handler}>
                {handlerLabel(handler, locale)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <input type="hidden" name="handler" value={kind.handler} />
          <p className="text-sm">
            {pt ? "Quem escreve o rascunho: " : "Who writes the draft: "}
            {handlerLabel(kind.handler, locale)}
          </p>
        </>
      )}
      {kind.channel === "manual" ? (
        <input type="hidden" name="dailyLimit" value={kind.daily_limit} />
      ) : (
        <label className="block text-sm font-medium">
          {pt ? "Máximo de envios em 24 horas" : "Maximum sends in 24 hours"}
          <input
            name="dailyLimit"
            type="number"
            min={0}
            max={500}
            step={1}
            required
            defaultValue={kind.daily_limit}
            className="field"
          />
        </label>
      )}
      <SubmitButton className="button-secondary">
        {pt ? "Guardar" : "Save"}
      </SubmitButton>
    </form>
  );
}
