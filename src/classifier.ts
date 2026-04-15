import type { ChatCandidate, ClassificationResult, ContactsPriorityMap, TriageRules } from "./types.js";

import { detectContactTier, detectUrgentKeywords } from "./parser.js";

const DEFAULT_UNREAD_URGENT_BOOST = 18;
const DEFAULT_UNREAD_PRIORITY_CONTACT_BOOST = 18;
const DEFAULT_PRIORITY_GROUP_PENALTY = -2;

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function pushReason(reasons: string[], condition: boolean, reason: string): void {
  if (condition) {
    reasons.push(reason);
  }
}

export function classifyCandidate(
  candidate: ChatCandidate,
  rules: TriageRules,
  contactsPriority: ContactsPriorityMap,
): ClassificationResult {
  const matchedKeywords = detectUrgentKeywords(
    [
      candidate.title,
      candidate.preview,
      ...(candidate.inspectedMessages?.map((message) => message.text) ?? []),
    ],
    rules.urgentKeywords,
  );
  const contact = detectContactTier(candidate.title, contactsPriority);
  const scoreBreakdown: Record<string, number> = {};
  const reasons: string[] = [];

  if (candidate.isUnread) {
    scoreBreakdown.unreadBadge = rules.weights.unreadBadge;
  }

  if (contact.tier) {
    scoreBreakdown.priorityContact = contact.scoreOverride ?? rules.weights.priorityByTier[contact.tier];
  }

  if (matchedKeywords.length > 0) {
    scoreBreakdown.urgentKeywordHit = Math.min(
      matchedKeywords.length * rules.weights.urgentKeywordHit,
      rules.weights.urgentKeywordCap,
    );
  }

  if (candidate.isUnread && matchedKeywords.length > 0) {
    scoreBreakdown.unreadUrgentBoost = rules.weights.unreadUrgentBoost ?? DEFAULT_UNREAD_URGENT_BOOST;
  }

  if (candidate.isUnread && contact.tier) {
    scoreBreakdown.unreadPriorityContactBoost =
      rules.weights.unreadPriorityContactBoost ?? DEFAULT_UNREAD_PRIORITY_CONTACT_BOOST;
  }

  if (candidate.recencyHours !== undefined && candidate.recencyHours <= 2) {
    scoreBreakdown.recentMessage = rules.weights.recentWithin2h;
  } else if (candidate.recencyHours !== undefined && candidate.recencyHours <= 24) {
    scoreBreakdown.recentMessage = rules.weights.recentWithin24h;
  }

  if (candidate.pinned) {
    scoreBreakdown.pinned = rules.weights.pinned;
  }

  if (candidate.muted) {
    scoreBreakdown.muted = rules.weights.muted;
  }

  if (candidate.isGroup) {
    scoreBreakdown.groupPenalty = contact.tier
      ? rules.weights.priorityGroupPenalty ?? DEFAULT_PRIORITY_GROUP_PENALTY
      : rules.weights.groupPenalty;
  }

  const score = clampScore(Object.values(scoreBreakdown).reduce((acc, value) => acc + value, 0));
  const category =
    score >= 75 ? "urgente" : score >= 55 ? "importante" : score >= 30 ? "puede_esperar" : "informativo";

  let confidence: ClassificationResult["confidence"] = "low";
  const hasClearUrgency = Boolean(contact.tier) || matchedKeywords.length > 0;

  if (score >= 75 && hasClearUrgency) {
    confidence = "high";
  } else if (score >= 45 || candidate.inspectedMessages?.length) {
    confidence = "medium";
  }

  pushReason(reasons, candidate.isUnread, "Tiene mensajes no leídos.");
  pushReason(
    reasons,
    Boolean(contact.tier),
    `Coincide con chat prioritario${contact.tier ? ` (${contact.tier})` : ""}${contact.matchedPattern ? ` por coincidencia con "${contact.matchedPattern}"` : ""}.`,
  );
  pushReason(reasons, matchedKeywords.length > 0, `Detecta señales urgentes: ${matchedKeywords.join(", ")}.`);
  pushReason(
    reasons,
    candidate.isUnread && matchedKeywords.length > 0,
    "Combina mensaje no leído con señales urgentes, así que sube la prioridad.",
  );
  pushReason(
    reasons,
    candidate.isUnread && Boolean(contact.tier),
    "Es un chat prioritario con mensaje no leído, así que recibe mayor ponderación.",
  );
  pushReason(
    reasons,
    candidate.recencyHours !== undefined,
    candidate.recencyHours !== undefined && candidate.recencyHours <= 2
      ? "La actividad es muy reciente."
      : "La actividad ocurrió dentro de las últimas 24 horas.",
  );
  pushReason(
    reasons,
    candidate.isGroup,
    contact.tier
      ? "Es un grupo, pero tiene prioridad explícita y recibe una penalización menor."
      : "Es un grupo y queda penalizado para evitar ruido.",
  );
  pushReason(reasons, candidate.muted, "El chat está silenciado.");
  pushReason(reasons, Boolean(candidate.inspectedMessages?.length), "Se abrió el chat con inspección parcial para mejorar el contexto.");

  return {
    score,
    category,
    confidence,
    matchedKeywords,
    detectedTier: contact.tier,
    reasons,
    scoreBreakdown,
  };
}
