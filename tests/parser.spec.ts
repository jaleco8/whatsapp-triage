import { describe, expect, it } from "vitest";

import {
  buildInspectedMessagesHash,
  buildRowFingerprint,
  detectDominantLanguage,
  detectUrgentKeywords,
  normalizeTitle,
  parseTimestampLabel,
} from "../src/parser.js";

describe("parser", () => {
  it("normalizes titles consistently", () => {
    expect(normalizeTitle("  Mamá   López ")).toBe("mama lopez");
  });

  it("detects urgent keywords in mixed language text", () => {
    const result = detectUrgentKeywords(
      ["Necesito confirmar el pago hoy", "Please reply now"],
      ["hoy", "confirmar", "now", "missing"],
    );

    expect(result).toEqual(["hoy", "confirmar", "now"]);
  });

  it("parses recent timestamps", () => {
    const now = new Date("2026-04-15T10:00:00.000Z");

    expect(parseTimestampLabel("08:45", now)).toBeCloseTo(1.25, 1);
    expect(parseTimestampLabel("8:45 p. m.", new Date("2026-04-15T21:00:00.000Z"))).toBeCloseTo(0.25, 1);
    expect(parseTimestampLabel("ayer", now)).toBe(24);
    expect(parseTimestampLabel("lunes", new Date("2026-04-15T10:00:00.000Z"))).toBe(48);
  });

  it("builds stable hashes for row and inspected messages", () => {
    const row = buildRowFingerprint({
      stableId: "chat-mama",
      normalizedTitle: "mama",
      preview: "Necesito confirmar",
      timestampLabel: "8:45",
      isGroup: false,
      unreadCount: 2,
      pinned: false,
      muted: false,
    });
    const inspected = buildInspectedMessagesHash([
      { direction: "incoming", text: "Necesito confirmar", sender: "Mama" },
      { direction: "outgoing", text: "Sí, lo reviso", sender: "Yo" },
    ]);

    expect(row).toHaveLength(12);
    expect(inspected).toHaveLength(12);
  });

  it("guesses dominant language", () => {
    expect(detectDominantLanguage(["hello team, need this today"])).toBe("en");
    expect(detectDominantLanguage(["hola, necesito esto hoy"])).toBe("es");
  });
});
