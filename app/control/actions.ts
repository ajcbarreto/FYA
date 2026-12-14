"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hasSecondFactor, mfaPath } from "@/lib/auth/mfa";
import { defaultLocale, isLocale, type Locale } from "@/lib/i18n/config";
import { validId } from "@/lib/records/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import {
  AUTONOMY_LEVELS,
  CONTROL_KINDS,
  HANDLERS,
  safeHttpsUrl,
} from "@/lib/control/model";
import type { UserRole } from "@/lib/supabase/types";

// As funções da base de dados voltam a confirmar que quem chama é administrador com
// segundo fator (private.is_admin); estas verificações só dão uma resposta mais cedo.

function getLocale(form: FormData): Locale {
  const value = String(form.get("locale") ?? defaultLocale);
  return isLocale(value) ? value : defaultLocale;
}

function page(locale: Locale, query: string) {
  return `/${locale}/admin/controlo?${query}`;
}

async function requireAdmin(locale: Locale) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login?next=/admin/controlo`);

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if ((profile?.role as UserRole | undefined) !== "admin") {
    redirect(`/${locale}/admin?error=unauthorized`);
  }
  if (!(await hasSecondFactor(supabase))) {
    redirect(mfaPath(locale, `/${locale}/admin/controlo`));
  }
  return supabase;
}

function errorCode(message: string | undefined) {
  if (!message) return "failed";
  if (/not pending|not publishable|not cancellable/i.test(message))
    return "stale";
  if (/invalid link/i.test(message)) return "link";
  return "failed";
}

function text(form: FormData, key: string, max: number) {
  const value = String(form.get(key) ?? "").trim();
  return value.length > max ? null : value;
}

function done(locale: Locale, query: string): never {
  revalidatePath(`/${locale}/admin/controlo`);
  redirect(page(locale, query));
}

export async function reviewProposal(form: FormData) {
  const locale = getLocale(form);
  const id = String(form.get("proposalId") ?? "");
  const decision = String(form.get("decision") ?? "");
  const title = text(form, "title", 200);
  const body = text(form, "body", 10000);
  const note = text(form, "note", 1000);
  if (
    !validId(id) ||
    !["approve", "reject"].includes(decision) ||
    title === null ||
    body === null ||
    note === null ||
    (decision === "approve" && (!title || !body))
  ) {
    redirect(page(locale, "error=invalid"));
  }

  const supabase = await requireAdmin(locale);
  const { error } = await supabase.rpc("control_review", {
    p_proposal: id,
    p_decision: decision,
    p_title: title,
    p_body: body,
    p_note: note,
  });
  if (error) redirect(page(locale, `error=${errorCode(error.message)}`));
  done(locale, `success=${decision === "approve" ? "approved" : "rejected"}`);
}

export async function markProposalExecuted(form: FormData) {
  const locale = getLocale(form);
  const id = String(form.get("proposalId") ?? "");
  const ref = text(form, "ref", 500);
  if (!validId(id) || ref === null || (ref && !safeHttpsUrl(ref))) {
    redirect(page(locale, "error=link"));
  }

  const supabase = await requireAdmin(locale);
  const { error } = await supabase.rpc("control_mark_executed", {
    p_proposal: id,
    p_ref: ref,
  });
  if (error) redirect(page(locale, `error=${errorCode(error.message)}`));
  done(locale, "success=published");
}

export async function cancelProposal(form: FormData) {
  const locale = getLocale(form);
  const id = String(form.get("proposalId") ?? "");
  const note = text(form, "note", 1000);
  if (!validId(id) || note === null) redirect(page(locale, "error=invalid"));

  const supabase = await requireAdmin(locale);
  const { error } = await supabase.rpc("control_cancel", {
    p_proposal: id,
    p_note: note,
  });
  if (error) redirect(page(locale, `error=${errorCode(error.message)}`));
  done(locale, "success=cancelled");
}

export async function setControlPaused(form: FormData) {
  const locale = getLocale(form);
  const paused = String(form.get("paused") ?? "");
  const reason = text(form, "reason", 300);
  if (!["true", "false"].includes(paused) || reason === null) {
    redirect(page(locale, "error=invalid"));
  }

  const supabase = await requireAdmin(locale);
  const { error } = await supabase.rpc("control_set_paused", {
    p_paused: paused === "true",
    p_reason: reason,
  });
  if (error) redirect(page(locale, "error=failed"));
  done(locale, `success=${paused === "true" ? "paused" : "resumed"}`);
}

export async function updateControlKind(form: FormData) {
  const locale = getLocale(form);
  const kind = String(form.get("kind") ?? "");
  const autonomy = String(form.get("autonomy") ?? "");
  const handler = String(form.get("handler") ?? "");
  const dailyLimit = Number(form.get("dailyLimit"));
  if (
    !(CONTROL_KINDS as readonly string[]).includes(kind) ||
    !(AUTONOMY_LEVELS as readonly string[]).includes(autonomy) ||
    !(HANDLERS as readonly string[]).includes(handler) ||
    !Number.isInteger(dailyLimit) ||
    dailyLimit < 0 ||
    dailyLimit > 500
  ) {
    redirect(page(locale, "error=invalid"));
  }

  const supabase = await requireAdmin(locale);
  // A tabela recusa autonomia acima do máximo do tipo e handlers que ele não suporta.
  const { error } = await supabase.rpc("control_set_kind", {
    p_kind: kind,
    p_autonomy: autonomy,
    p_handler: handler,
    p_daily_limit: dailyLimit,
  });
  if (error) redirect(page(locale, "error=kind"));
  done(locale, "success=kind");
}
