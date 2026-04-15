import { mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, it } from "vitest";

import { writeDailyReport } from "../src/report.js";
import type { RuntimePaths, TriageRunSnapshot } from "../src/types.js";

describe("report", () => {
  it("writes a markdown report grouped by category", async () => {
    const root = await mkdtemp(join(tmpdir(), "whatsapp-triage-report-"));
    const paths: RuntimePaths = {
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

    const snapshot: TriageRunSnapshot = {
      runId: "20260415T190000",
      startedAt: "2026-04-15T19:00:00.000Z",
      finishedAt: "2026-04-15T19:00:10.000Z",
      stats: { scanned: 3, considered: 2, inspected: 1, duplicates: 0, reported: 1 },
      limitations: ["Abrir el chat cambió visualmente su estado de leído/no leído."],
      errors: [],
      decisions: [
        {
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
          rowFingerprint: "hash",
          rawText: "",
          source: "sidebar",
          openedForInspection: true,
          inspectionReason: "Confidence medium with score 60",
          inspectedMessages: [],
          inspectedMessagesHash: "abc",
          postInspectionUnreadCount: 0,
          limitations: ["Abrir el chat cambió visualmente su estado de leído/no leído."],
          score: 80,
          category: "urgente",
          confidence: "high",
          matchedKeywords: ["hoy"],
          detectedTier: "familia",
          reasons: ["Tiene mensajes no leídos."],
          scoreBreakdown: { unreadBadge: 20 },
          status: "processed",
          duplicate: false,
          dedupeKey: "dedupe",
          summarySource: "inspection",
          previewSummary: undefined,
          conversationSummary: "Inspección parcial de Mama.",
          priorityReason: "Tiene mensajes no leídos.",
          suggestedAction: "Responder pronto o confirmar acción pendiente.",
          draftIfConfident: "Gracias por el mensaje.",
          language: "es",
          provider: "rules",
        },
      ],
    };

    const reportPath = await writeDailyReport(paths, snapshot);
    const content = await readFile(reportPath, "utf8");

    expect(content).toContain("# WhatsApp Triage 2026-04-15");
    expect(content).toContain("## urgente");
    expect(content).toContain("Inspección parcial de Mama.");
    expect(content).toContain("Limitaciones conocidas");
  });
});
