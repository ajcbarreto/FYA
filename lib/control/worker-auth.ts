import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { bearerMatches } from "@/lib/control/server";
import {
  MAX_WORKER_BODY,
  MIN_WORKER_TOKEN_LENGTH,
  workerName,
} from "@/lib/control/worker-protocol";

/**
 * Authorises the PC worker. It holds only CONTROL_WORKER_TOKEN, never the
 * service-role key: the server performs the narrow database calls for it.
 */
export async function workerRequest(request: Request) {
  const token = process.env.CONTROL_WORKER_TOKEN;
  if (!token || token.length < MIN_WORKER_TOKEN_LENGTH)
    return {
      response: Response.json(
        { error: "Worker access is not configured" },
        { status: 503 },
      ),
    } as const;
  if (!bearerMatches(request, token))
    return {
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    } as const;
  const worker = workerName(request.headers.get("x-worker-name"));
  if (!worker)
    return {
      response: Response.json(
        { error: "Invalid worker name" },
        { status: 400 },
      ),
    } as const;
  const admin = createAdminSupabaseClient();
  if (!admin)
    return {
      response: Response.json(
        { error: "Control centre is not configured" },
        { status: 503 },
      ),
    } as const;
  const raw = await request.text();
  if (raw.length > MAX_WORKER_BODY)
    return {
      response: Response.json({ error: "Request too large" }, { status: 413 }),
    } as const;
  let body: unknown = null;
  if (raw.trim()) {
    try {
      body = JSON.parse(raw);
    } catch {
      return {
        response: Response.json({ error: "Invalid JSON" }, { status: 400 }),
      } as const;
    }
  }
  return { admin, worker, body } as const;
}
