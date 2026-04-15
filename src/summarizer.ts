import type { AIProvider, SummaryRequest, SummaryResponse, TriageDecision } from "./types.js";

import { detectDominantLanguage, normalizeWhitespace } from "./parser.js";

function buildRuleSummary(request: SummaryRequest): SummaryResponse {
  const language = detectDominantLanguage([
    request.preview,
    ...(request.inspectedMessages?.map((message) => message.text) ?? []),
  ]);

  const subject = request.summarySource === "inspection"
    ? request.inspectedMessages?.slice(-2).map((message) => normalizeWhitespace(message.text)).join(" / ")
    : normalizeWhitespace(request.preview);

  const summaryText = request.summarySource === "inspection"
    ? `Inspección parcial de ${request.title}: ${subject || "sin texto suficiente visible"}.`
    : `Preview de ${request.title}: ${subject || "sin preview claro"}.`;

  return {
    summaryText,
    priorityReason: request.reasons.join(" ") || "Sin señales fuertes; revisar manualmente.",
    language,
    provider: "rules",
  };
}

export async function generateSummary(
  provider: AIProvider | undefined,
  request: SummaryRequest,
): Promise<SummaryResponse> {
  if (!provider) {
    return buildRuleSummary(request);
  }

  try {
    return await provider.summarize(request);
  } catch {
    return buildRuleSummary(request);
  }
}

export function buildSummaryRequest(decision: TriageDecision, summaryMaxSentences: number): SummaryRequest {
  return {
    title: decision.title,
    category: decision.category,
    confidence: decision.confidence,
    reasons: decision.reasons,
    preview: decision.preview,
    inspectedMessages: decision.inspectedMessages,
    summarySource: decision.summarySource,
    summaryMaxSentences,
  };
}
