import * as Sentry from "@sentry/nextjs";
import { workerRequest } from "@/lib/control/worker-auth";
import { parseClaimRequest } from "@/lib/control/worker-protocol";
export const runtime = "nodejs";

/** The PC worker asks for work. Each task comes with the minimum context it needs. */
export async function POST(request: Request) {
  const auth = await workerRequest(request);
  if ("response" in auth) return auth.response;
  const { admin, worker } = auth;
  const claim = parseClaimRequest(auth.body);
  if (!claim)
    return Response.json({ error: "Invalid claim request" }, { status: 400 });
  try {
    const { data: tasks, error } = await admin.rpc("control_claim_tasks", {
      p_handler: "worker",
      p_worker: worker,
      p_kinds: claim.kinds ?? undefined,
      p_limit: claim.limit,
    });
    if (error) throw new Error("Unable to claim tasks", { cause: error });
    const result = [];
    for (const task of tasks ?? []) {
      const { data: context, error: contextError } = await admin.rpc(
        "control_task_context",
        { p_task: task.id, p_worker: worker },
      );
      if (contextError)
        throw new Error("Unable to load task context", { cause: contextError });
      if (!context) {
        // The animal or request is gone: nothing to draft.
        const { error: failError } = await admin.rpc("control_fail_task", {
          p_task: task.id,
          p_worker: worker,
          p_error: "Subject unavailable",
          p_retry: false,
        });
        if (failError)
          throw new Error("Unable to cancel task", { cause: failError });
        continue;
      }
      result.push({
        id: task.id,
        kind: task.kind,
        attempts: task.attempts,
        context,
      });
    }
    return Response.json({ worker, tasks: result });
  } catch (error) {
    Sentry.captureException(error);
    return Response.json(
      { error: "Control centre unavailable" },
      { status: 503 },
    );
  }
}
