import { describe, expect, it } from "vitest";

import { classifyCandidate } from "../src/classifier.js";
import type { ChatCandidate, ContactsPriorityMap, TriageRules } from "../src/types.js";

const rules: TriageRules = {
  inspectionMode: "open_when_needed",
  inspectionThreshold: 45,
  maxMessagesOnInspect: 8,
  allowMediaOpen: false,
  allowDeepScroll: false,
  urgentKeywords: ["urgente", "hoy", "confirmar", "asap"],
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

const contacts: ContactsPriorityMap = {
  Mama: { tier: "familia" },
};

function makeCandidate(overrides: Partial<ChatCandidate> = {}): ChatCandidate {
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
    rawText: "Mama Necesito confirmar el pago hoy 08:45",
    source: "sidebar",
    openedForInspection: false,
    limitations: [],
    ...overrides,
  };
}

describe("classifier", () => {
  it("scores urgent direct chats highly", () => {
    const result = classifyCandidate(makeCandidate(), rules, contacts);

    expect(result.category).toBe("urgente");
    expect(result.confidence).toBe("high");
    expect(result.score).toBeGreaterThanOrEqual(75);
    expect(result.matchedKeywords).toContain("hoy");
  });

  it("penalizes groups and muted chats", () => {
    const result = classifyCandidate(
      makeCandidate({
        title: "Family Group",
        normalizedTitle: "family group",
        preview: "Fotos del finde",
        isUnread: false,
        unreadCount: 0,
        recencyHours: 48,
        isGroup: true,
        muted: true,
      }),
      rules,
      {},
    );

    expect(result.score).toBeLessThan(40);
    expect(result.category).toBe("informativo");
  });

  it("pushes unread urgent chats to importante even without priority contacts", () => {
    const result = classifyCandidate(
      makeCandidate({
        title: "Jesús Andrés",
        normalizedTitle: "jesus andres",
        preview: "Llámame que es urgente",
        recencyHours: 0.2,
      }),
      rules,
      {},
    );

    expect(result.score).toBeGreaterThanOrEqual(55);
    expect(result.category).toBe("importante");
  });

  it("lets configured work groups offset the default group penalty", () => {
    const result = classifyCandidate(
      makeCandidate({
        title: "Daily Producto",
        normalizedTitle: "daily producto",
        preview: "Tenemos que revisar esto hoy",
        isGroup: true,
        recencyHours: 0.5,
      }),
      rules,
      {
        Daily: { tier: "trabajo" },
      },
    );

    expect(result.score).toBeGreaterThanOrEqual(55);
    expect(["importante", "urgente"]).toContain(result.category);
  });
});
