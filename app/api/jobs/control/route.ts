import * as Sentry from "@sentry/nextjs";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import {
  bearerMatches,
  executeApprovedProposals,
  runServerAgent,
} from "@/lib/control/server";
export const runtime = "nodejs";

/**
 * Periodic job of the control centre: queues work, drafts template proposals,
 * applies automatic approval where a kind allows it and sends approved emails.
 */
export async function GET(request: Request) {
  if (!bearerMatches(request, process.env.CRON_SECRET))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminSupabaseClient(),
    appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!admin || !appUrl)
    return Response.json(
      { error: "Control centre is not configured" },
      { status: 503 },
    );
  try {
    const agents = await runServerAgent(admin, appUrl);
    const { data: autoApproved, error } = await admin.rpc(
      "control_auto_approve",
    );
    if (error) throw new Error("Unable to auto-approve", { cause: error });
    const execution = await executeApprovedProposals(admin);
    if (agents.failed > 0 || execution.failed > 0)
      Sentry.captureMessage("Control centre run had failures", {
        level: "warning",
        extra: { agents, execution },
      });
    return Response.json({ agents, autoApproved, execution });
  } catch (error) {
    Sentry.captureException(error);
    return Response.json(
      { error: "Control centre unavailable" },
      { status: 503 },
    );
  }
}
