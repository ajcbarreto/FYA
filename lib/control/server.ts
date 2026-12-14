import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { emailLayout, escapeHtml } from "@/lib/email/send";
import { newAnimalPost, parseAnimalContext } from "@/lib/control/templates";

type AdminClient = SupabaseClient<Database>;

/** Name under which the server's own template agent claims tasks. */
export const SERVER_WORKER = "servidor";

/** Constant-time check of an `Authorization: Bearer <secret>` header. */
export function bearerMatches(request: Request, secret: string | undefined) {
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`),
    provided = Buffer.from(request.headers.get("authorization") ?? "");
  return (
    provided.length === expected.length && timingSafeEqual(provided, expected)
  );
}

async function failTask(
  admin: AdminClient,
  task: string,
  error: string,
  retry: boolean,
) {
  const { error: rpcError } = await admin.rpc("control_fail_task", {
    p_task: task,
    p_worker: SERVER_WORKER,
    p_error: error,
    p_retry: retry,
  });
  if (rpcError) throw new Error("Unable to fail task", { cause: rpcError });
}

/**
 * Queues new animals and turns server-handled tasks into proposals from templates.
 * Nothing here leaves the platform: every proposal waits for approval.
 */
export async function runServerAgent(admin: AdminClient, appUrl: string) {
  const { data: queued, error: scanError } = await admin.rpc(
    "control_scan_animals",
  );
  if (scanError)
    throw new Error("Unable to scan animals", { cause: scanError });
  const { data: tasks, error } = await admin.rpc("control_claim_tasks", {
    p_handler: "server",
    p_worker: SERVER_WORKER,
    p_limit: 20,
  });
  if (error) throw new Error("Unable to claim tasks", { cause: error });
  let proposed = 0,
    cancelled = 0,
    failed = 0;
  for (const task of tasks ?? []) {
    try {
      if (task.kind !== "social.new_animal") {
        await failTask(
          admin,
          task.id,
          "No server handler for this kind",
          false,
        );
        cancelled++;
        continue;
      }
      const { data, error: contextError } = await admin.rpc(
        "control_task_context",
        { p_task: task.id, p_worker: SERVER_WORKER },
      );
      if (contextError) throw contextError;
      const context = parseAnimalContext(data);
      if (!context) {
        await failTask(admin, task.id, "Subject unavailable", false);
        cancelled++;
        continue;
      }
      const post = newAnimalPost(context, appUrl);
      const { error: submitError } = await admin.rpc(
        "control_submit_proposal",
        {
          p_task: task.id,
          p_worker: SERVER_WORKER,
          p_title: post.title,
          p_body: post.body,
          p_details: post.details,
          p_author_type: "system",
        },
      );
      if (submitError) throw submitError;
      proposed++;
    } catch {
      failed++;
      await failTask(admin, task.id, "Server agent error", true).catch(
        () => undefined,
      );
    }
  }
  return { queued: queued ?? 0, proposed, cancelled, failed };
}

/** Plain text from a proposal, as safe HTML paragraphs. */
export function plainTextToHtml(value: string) {
  return value
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map(
      (paragraph) =>
        `<p style="margin:0 0 12px;">${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Sends approved email proposals. The provider receives an idempotency key per
 * proposal, so a retry after a timeout does not send twice.
 */
export async function executeApprovedProposals(admin: AdminClient) {
  const apiKey = process.env.RESEND_API_KEY,
    from = process.env.EMAIL_FROM,
    replyTo = process.env.SUPPORT_EMAIL;
  if (!apiKey || !from) return { configured: false, sent: 0, failed: 0 };
  const { data: proposals, error } = await admin.rpc(
    "control_claim_executions",
    { p_limit: 10 },
  );
  if (error) throw new Error("Unable to claim executions", { cause: error });
  let sent = 0,
    failed = 0;
  for (const proposal of proposals ?? []) {
    let ok = false,
      ref: string | undefined,
      failure: string | undefined;
    try {
      const { data: target, error: targetError } = await admin.rpc(
        "control_execution_target",
        { p_proposal: proposal.id },
      );
      const recipient = isRecord(target) ? target.recipient : null;
      if (
        targetError ||
        typeof recipient !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)
      )
        throw new Error("Target unavailable");
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `control-${proposal.id}`,
        },
        body: JSON.stringify({
          from,
          to: recipient,
          subject: proposal.title,
          html: emailLayout(proposal.title, plainTextToHtml(proposal.body)),
          text: proposal.body,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
      });
      if (!response.ok) throw new Error(`Email provider ${response.status}`);
      const result: unknown = await response.json().catch(() => null);
      ref =
        isRecord(result) && typeof result.id === "string"
          ? result.id
          : undefined;
      ok = true;
    } catch (cause) {
      failure =
        cause instanceof Error &&
        /^(Email provider \d+|Target unavailable)$/.test(cause.message)
          ? cause.message
          : "Delivery failed";
    }
    const { error: finishError } = await admin.rpc("control_finish_execution", {
      p_proposal: proposal.id,
      p_ok: ok,
      p_ref: ref,
      p_error: failure,
    });
    if (finishError)
      throw new Error("Unable to record execution", { cause: finishError });
    if (ok) sent++;
    else failed++;
  }
  return { configured: true, sent, failed };
}
