import * as Sentry from "@sentry/nextjs";
import { workerRequest } from "@/lib/control/worker-auth";
import { parseTaskReport } from "@/lib/control/worker-protocol";
import { validId } from "@/lib/records/validation";
export const runtime = "nodejs";

/** The PC worker reports a task: a proposal for approval, or a failure. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> },
) {
  const { taskId } = await params;
  if (!validId(taskId))
    return Response.json({ error: "Not found" }, { status: 404 });
  const auth = await workerRequest(request);
  if ("response" in auth) return auth.response;
  const { admin, worker } = auth;
  const report = parseTaskReport(auth.body);
  if (!report)
    return Response.json({ error: "Invalid task report" }, { status: 400 });
  try {
    let result: Response;
    if (report.action === "propose") {
      const { data, error } = await admin.rpc("control_submit_proposal", {
        p_task: taskId,
        p_worker: worker,
        p_title: report.title,
        p_body: report.body,
        p_details: report.details,
        p_model: report.model ?? undefined,
        p_author_type: "agent",
      });
      if (error?.message?.includes("Task not claimed"))
        return Response.json({ error: "Task not claimed" }, { status: 409 });
      if (error) throw new Error("Unable to submit proposal", { cause: error });
      result = Response.json({ proposalId: data });
    } else {
      const { data, error } = await admin.rpc("control_fail_task", {
        p_task: taskId,
        p_worker: worker,
        p_error: report.error,
        p_retry: report.retry,
      });
      if (error?.message?.includes("Task not claimed"))
        return Response.json({ error: "Task not claimed" }, { status: 409 });
      if (error) throw new Error("Unable to fail task", { cause: error });
      result = Response.json({ status: data });
    }
    // Logged only after the claim was verified by the call above.
    if (report.run) {
      const { error } = await admin.rpc("control_log_run", {
        p_task: taskId,
        p_agent: worker,
        p_model: report.run.model ?? "",
        p_outcome: report.action === "propose" ? "ok" : "error",
        p_input_tokens: report.run.inputTokens,
        p_output_tokens: report.run.outputTokens,
        p_cost_usd: report.run.costUsd,
        p_duration_ms: report.run.durationMs,
        p_error: report.action === "fail" ? report.error : undefined,
      });
      if (error)
        Sentry.captureException(
          new Error("Unable to log run", { cause: error }),
        );
    }
    return result;
  } catch (error) {
    Sentry.captureException(error);
    return Response.json(
      { error: "Control centre unavailable" },
      { status: 503 },
    );
  }
}
