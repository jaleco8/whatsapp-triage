import type { AIProvider, DraftRequest, TriageDecision, TriageRules } from "./types.js";

import { detectDominantLanguage } from "./parser.js";

export function buildSuggestedAction(decision: TriageDecision): string {
  if (decision.confidence === "low") {
    return "Revisar manualmente antes de responder.";
  }

  if (decision.category === "urgente") {
    return "Responder pronto o confirmar acción pendiente.";
  }

  if (decision.category === "importante") {
    return "Responder hoy con una actualización breve.";
  }

  if (decision.category === "puede_esperar") {
    return "Programar revisión más tarde si sigue pendiente.";
  }

  return "No requiere acción inmediata; mantener en seguimiento.";
}

function fallbackDraft(decision: TriageDecision): string {
  const language = detectDominantLanguage([
    decision.preview,
    ...(decision.inspectedMessages?.map((message) => message.text) ?? []),
  ]);

  if (language === "en") {
    return "Thanks for the message. I reviewed it and will get back to you shortly.";
  }

  return "Gracias por el mensaje. Ya lo revisé y te respondo en breve.";
}

export function shouldDraft(decision: TriageDecision, rank: number, rules: TriageRules): boolean {
  return (
    rules.generateDrafts &&
    rank < 3 &&
    decision.confidence !== "low" &&
    (decision.category === "urgente" || decision.category === "importante")
  );
}

export async function generateDraft(
  provider: AIProvider | undefined,
  decision: TriageDecision,
): Promise<string | undefined> {
  if (decision.confidence === "low") {
    return undefined;
  }

  const request: DraftRequest = {
    title: decision.title,
    preview: decision.preview,
    inspectedMessages: decision.inspectedMessages,
    category: decision.category,
    confidence: decision.confidence,
    suggestedAction: decision.suggestedAction,
    language: decision.language,
  };

  if (!provider) {
    return fallbackDraft(decision);
  }

  try {
    const result = await provider.draftReply(request);
    return result || fallbackDraft(decision);
  } catch {
    return fallbackDraft(decision);
  }
}
