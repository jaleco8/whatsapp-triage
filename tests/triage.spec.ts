import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { extractMessageFromElement } from "../src/inspect.js";
import { extractSidebarRowFromElement, toChatCandidate } from "../src/scanner.js";

describe("DOM extraction", () => {
  it("extracts sidebar candidates from fixture HTML", async () => {
    const html = await readFile(resolve("tests/fixtures/sidebar.html"), "utf8");
    const dom = new JSDOM(html);
    const rows = Array.from(dom.window.document.querySelectorAll("[role='listitem']")) as Element[];
    const raw = rows.map(extractSidebarRowFromElement);
    const candidates = raw.map((entry, index) => toChatCandidate(entry, index, new Date("2026-04-15T10:00:00.000Z")));

    expect(candidates).toHaveLength(3);
    expect(candidates[0]?.title).toBe("Mama");
    expect(candidates[0]?.isUnread).toBe(true);
    expect(candidates[2]?.isGroup).toBe(true);
  });

  it("extracts inspected messages from conversation fixture", async () => {
    const html = await readFile(resolve("tests/fixtures/conversation.html"), "utf8");
    const dom = new JSDOM(html);
    const messages = (Array.from(dom.window.document.querySelectorAll("[data-testid='msg-container']")) as Element[]).map(
      extractMessageFromElement,
    );

    expect(messages).toHaveLength(3);
    expect(messages[0]?.direction).toBe("incoming");
    expect(messages[1]?.direction).toBe("outgoing");
    expect(messages[2]?.text).toContain("Gracias");
  });
});
