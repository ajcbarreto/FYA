// Tipos e rótulos do centro de controlo. Sem dependências em tempo de execução, para
// poder ser testado diretamente com node:test.

export const CONTROL_KINDS = ["social.new_animal", "contact.reply"] as const;
export type ControlKind = (typeof CONTROL_KINDS)[number];

export const AUTONOMY_LEVELS = ["off", "approve", "auto"] as const;
export type Autonomy = (typeof AUTONOMY_LEVELS)[number];

export const HANDLERS = ["server", "worker"] as const;
export type Handler = (typeof HANDLERS)[number];

export type ProposalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "executing"
  | "executed"
  | "failed"
  | "cancelled";

type Copy = { pt: string; en: string };
const pick = (copy: Copy, locale: string) =>
  locale === "pt" ? copy.pt : copy.en;

const KIND_COPY: Record<ControlKind, { label: Copy; help: Copy }> = {
  "social.new_animal": {
    label: { pt: "Publicação: novo animal", en: "Post: new animal" },
    help: {
      pt: "Rascunho de publicação para redes sociais quando um canil verificado publica um animal com fotografia. Publicas tu e marcas como publicado.",
      en: "Social media draft when a verified shelter publishes an animal with a photo. You publish it and mark it as published.",
    },
  },
  "contact.reply": {
    label: { pt: "Resposta a contactos", en: "Contact reply" },
    help: {
      pt: "Rascunho de resposta a pedidos de parceria e de apoio, escrito pelo modelo no PC. Depois de aprovado, é enviado por email e fica no histórico do pedido.",
      en: "Draft reply to partnership and help requests, written by the model on the PC. Once approved it is emailed and recorded on the request.",
    },
  },
};

export function kindLabel(kind: string, locale: string) {
  const copy = KIND_COPY[kind as ControlKind];
  return copy ? pick(copy.label, locale) : kind;
}

export function kindHelp(kind: string, locale: string) {
  const copy = KIND_COPY[kind as ControlKind];
  return copy ? pick(copy.help, locale) : "";
}

const AUTONOMY_COPY: Record<Autonomy, Copy> = {
  off: { pt: "Desligado", en: "Off" },
  approve: { pt: "Com aprovação", en: "Needs approval" },
  auto: { pt: "Automático", en: "Automatic" },
};

export function autonomyLabel(level: string, locale: string) {
  const copy = AUTONOMY_COPY[level as Autonomy];
  return copy ? pick(copy, locale) : level;
}

/** Levels a kind may use, up to the maximum fixed in the migration. */
export function allowedAutonomy(max: string): Autonomy[] {
  const index = AUTONOMY_LEVELS.indexOf(max as Autonomy);
  return index < 0 ? ["off"] : AUTONOMY_LEVELS.slice(0, index + 1);
}

const HANDLER_COPY: Record<Handler, Copy> = {
  server: { pt: "Servidor (texto fixo)", en: "Server (template)" },
  worker: { pt: "Modelo no PC", en: "Model on the PC" },
};

export function handlerLabel(handler: string, locale: string) {
  const copy = HANDLER_COPY[handler as Handler];
  return copy ? pick(copy, locale) : handler;
}

const STATUS_COPY: Record<ProposalStatus, Copy> = {
  pending: { pt: "Por aprovar", en: "Pending" },
  approved: { pt: "Aprovada", en: "Approved" },
  rejected: { pt: "Rejeitada", en: "Rejected" },
  executing: { pt: "A executar", en: "Executing" },
  executed: { pt: "Concluída", en: "Done" },
  failed: { pt: "Falhou", en: "Failed" },
  cancelled: { pt: "Cancelada", en: "Cancelled" },
};

export function proposalStatusLabel(status: string, locale: string) {
  const copy = STATUS_COPY[status as ProposalStatus];
  return copy ? pick(copy, locale) : status;
}

const AUDIT_COPY: Record<string, Copy> = {
  "proposal.created": { pt: "criou uma proposta", en: "created a proposal" },
  "proposal.approved": {
    pt: "aprovou uma proposta",
    en: "approved a proposal",
  },
  "proposal.rejected": {
    pt: "rejeitou uma proposta",
    en: "rejected a proposal",
  },
  "proposal.executed": {
    pt: "concluiu uma proposta",
    en: "completed a proposal",
  },
  "proposal.failed": {
    pt: "falhou ao executar uma proposta",
    en: "failed to execute a proposal",
  },
  "proposal.cancelled": {
    pt: "cancelou uma proposta",
    en: "cancelled a proposal",
  },
  "control.paused": { pt: "pausou os agentes", en: "paused the agents" },
  "control.resumed": { pt: "retomou os agentes", en: "resumed the agents" },
  "kind.updated": {
    pt: "alterou as definições",
    en: "changed the settings",
  },
};

export function auditActionLabel(action: string, locale: string) {
  const copy = AUDIT_COPY[action];
  return copy ? pick(copy, locale) : action;
}

/** Only https links are rendered as links; anything else is shown as text. */
export function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 500) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
