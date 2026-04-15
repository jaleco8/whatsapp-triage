import { describe, expect, it } from "vitest";

import { buildSuggestedAction, generateDraft, shouldDraft } from "../src/suggestions.js";
import type { TriageDecision, TriageRules } from "../src/types.js";

const rules: TriageRules = {
  inspectionMode: "open_when_needed",
  inspectionThreshold: 45,
  maxMessagesOnInspect: 8,
  allowMediaOpen: false,
  allowDeepScroll: false,
  urgentKeywords: [],
  recentHours: 24,
  maxChatsPerRun: 10,
  generateDrafts: true,
  summaryMaxSentences: 3,
  ignoredChats: [],
  ignoredContacts: [],
  ignoredGroups: [],
  inspectionAllowlist: [],
  weights: {
    unreadBadge: 20,
    urgentKeywordHit: 10,
    urgentKeywordCap: 30,
    recentWithin2h: 15,
    recentWithin24h: 8,
    pinned: 5,
    muted: -15,
    groupPenalty: -10,
    priorityByTier: {
      familia: 25,
      cliente: 22,
      trabajo: 18,
      reclutador: 15,
      amigo: 8,
    },
  },
};

function makeDecision(overrides: Partial<TriageDecision> = {}): TriageDecision {
  return {
    stableId: "chat-mama",
    title: "Mama",
    normalizedTitle: "mama",
    preview: "Necesito confirmar el pago hoy",
    timestampLabel: "08:45",
    recencyHours: 1.5,
    unreadCount: 2,
    isUnread: true,
    isGroup: false,
    pinned: false,
    muted: false,
    rowIndex: 0,
    rowFingerprint: "abc123",
    rawText: "",
    source: "sidebar",
    openedForInspection: false,
    limitations: [],
    score: 80,
    category: "urgente",
    confidence: "high",
    matchedKeywords: ["hoy"],
    reasons: ["Tiene mensajes no leídos."],
    scoreBreakdown: { unreadBadge: 20 },
    status: "processed",
    duplicate: false,
    dedupeKey: "dedupe",
    summarySource: "sidebar",
    previewSummary: "Preview de Mama",
    conversationSummary: undefined,
    priorityReason: "Tiene mensajes no leídos.",
    suggestedAction: "",
    draftIfConfident: undefined,
    language: "es",
    provider: "rules",
    ...overrides,
  };
}

describe("suggestions", () => {
  it("builds actions based on category and confidence", () => {
    expect(buildSuggestedAction(makeDecision())).toContain("Responder pronto");
    expect(buildSuggestedAction(makeDecision({ confidence: "low" }))).toContain("Revisar manualmente");
  });

  it("limits drafts to top ranked confident chats", () => {
    expect(shouldDraft(makeDecision(), 0, rules)).toBe(true);
    expect(shouldDraft(makeDecision({ confidence: "low" }), 0, rules)).toBe(false);
    expect(shouldDraft(makeDecision(), 4, rules)).toBe(false);
  });

  it("falls back to a safe local draft", async () => {
    const decision = makeDecision({ suggestedAction: "Responder pronto." });
    const draft = await generateDraft(undefined, decision);

    expect(draft).toContain("Gracias");
  });
});
