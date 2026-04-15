import { mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it } from "vitest";

import { buildDecisionFingerprint, isDuplicateDecision, loadProcessedChats, markProcessedChats } from "../src/state.js";
import type { ChatCandidate, RuntimePaths, TriageDecision } from "../src/types.js";

function makePaths(root: string): RuntimePaths {
  return {
    rootDir: root,
    reportDir: root,
    stateDir: root,
    processedChatsPath: join(root, "processed_chats.json"),
    lastScanPath: join(root, "last_scan.json"),
    runSnapshotsDir: root,
    screenshotsDir: root,
    htmlSnapshotsDir: root,
    authProfileDir: root,
  };
}

function makeCandidate(): ChatCandidate {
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
    rowFingerprint: "rowhash",
    rawText: "",
    source: "sidebar",
    openedForInspection: true,
    inspectionReason: "Confidence medium with score 60",
    inspectedMessagesHash: "msghash",
    inspectedMessages: [],
    limitations: [],
  };
}

function makeDecision(): TriageDecision {
  return {
    ...makeCandidate(),
    score: 80,
    category: "urgente",
    confidence: "high",
    matchedKeywords: ["hoy"],
    reasons: ["Tiene mensajes no leídos."],
    scoreBreakdown: { unreadBadge: 20 },
    status: "processed",
    duplicate: false,
    dedupeKey: "dedupe",
    summarySource: "inspection",
    previewSummary: undefined,
    conversationSummary: "Inspección parcial",
    priorityReason: "Tiene mensajes no leídos.",
    suggestedAction: "Responder pronto.",
    draftIfConfident: "Gracias por el mensaje.",
    language: "es",
    provider: "rules",
  };
}

describe("state", () => {
  it("builds deterministic fingerprints", () => {
    expect(buildDecisionFingerprint(makeCandidate())).toHaveLength(12);
    expect(buildDecisionFingerprint(makeCandidate())).toBe(buildDecisionFingerprint(makeCandidate()));
  });

  it("marks processed chats and detects duplicates", async () => {
    const root = await mkdtemp(join(tmpdir(), "whatsapp-triage-state-"));
    const paths = makePaths(root);
    const processed = await loadProcessedChats(paths);
    const decision = makeDecision();

    decision.dedupeKey = buildDecisionFingerprint(decision);
    await markProcessedChats(paths, processed, [decision]);

    const reloaded = await loadProcessedChats(paths);
    const duplicateInfo = isDuplicateDecision(reloaded, makeCandidate());

    expect(duplicateInfo.duplicate).toBe(true);
    const raw = await readFile(paths.processedChatsPath, "utf8");
    expect(raw).toContain("Mama");
  });
});
