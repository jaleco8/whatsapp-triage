import type { Locator, Page } from "playwright";

import type { ChatCandidate, InspectionResult, InspectedMessage } from "./types.js";

import { buildInspectedMessagesHash, normalizeTitle, normalizeWhitespace } from "./parser.js";
import { extractSidebarRowFromLocator } from "./scanner.js";
import { requireLocator, whatsappSelectors } from "./selectors.js";

function extractTimestampFromText(value: string): string | undefined {
  return value.match(/\b\d{1,2}:\d{2}\b/)?.[0];
}

export function extractMessageFromElement(element: Element): InspectedMessage {
  const root = element as HTMLElement;
  const attributes = `${root.getAttribute("data-testid") ?? ""} ${root.className ?? ""}`.toLowerCase();
  const textCandidates = Array.from(root.querySelectorAll("[data-testid='msg-text'], span[dir='auto'], span[dir='ltr'], div.copyable-text"))
    .map((node) => normalizeWhitespace(node.textContent ?? ""))
    .filter(Boolean);
  const metaText = normalizeWhitespace(root.textContent ?? "");

  let direction: InspectedMessage["direction"] = "unknown";
  if (/message-out|outgoing|msg-out/.test(attributes)) {
    direction = "outgoing";
  } else if (/message-in|incoming|msg-in/.test(attributes)) {
    direction = "incoming";
  } else if (/system/.test(attributes)) {
    direction = "system";
  }

  return {
    sender: normalizeWhitespace(root.querySelector("[data-testid='author'], strong, header span")?.textContent ?? "") || undefined,
    text: textCandidates[0] ?? metaText,
    timestampLabel:
      normalizeWhitespace(root.querySelector("time")?.textContent ?? "") || extractTimestampFromText(metaText),
    direction,
  };
}

async function getFirstText(locator: Locator): Promise<string> {
  const count = await locator.count();
  if (count === 0) {
    return "";
  }

  return normalizeWhitespace((await locator.first().textContent()) ?? "");
}

async function extractMessageFromLocator(messageRow: Locator): Promise<InspectedMessage> {
  const attributes = `${(await messageRow.getAttribute("data-testid")) ?? ""} ${(await messageRow.getAttribute("class")) ?? ""}`.toLowerCase();
  const textCandidates = (await messageRow.locator("[data-testid='msg-text'], span[dir='auto'], span[dir='ltr'], div.copyable-text").allTextContents())
    .map((value) => normalizeWhitespace(value))
    .filter(Boolean);
  const metaText = normalizeWhitespace((await messageRow.textContent()) ?? "");

  let direction: InspectedMessage["direction"] = "unknown";
  if (/message-out|outgoing|msg-out/.test(attributes)) {
    direction = "outgoing";
  } else if (/message-in|incoming|msg-in/.test(attributes)) {
    direction = "incoming";
  } else if (/system/.test(attributes)) {
    direction = "system";
  }

  return {
    sender: (await getFirstText(messageRow.locator("[data-testid='author'], strong, header span"))) || undefined,
    text: textCandidates[0] ?? metaText,
    timestampLabel: (await getFirstText(messageRow.locator("time"))) || extractTimestampFromText(metaText),
    direction,
  };
}

async function findRowByCandidate(page: Page, candidate: ChatCandidate): Promise<Locator> {
  const rows = await requireLocator(page, whatsappSelectors.sidebarRows, "sidebar rows");
  const count = await rows.count();

  for (let index = 0; index < count; index += 1) {
    const row = rows.nth(index);
    const extracted = await extractSidebarRowFromLocator(row);
    const sameStableId = Boolean(candidate.stableId && extracted.stableId && candidate.stableId === extracted.stableId);
    const sameTitle = normalizeTitle(extracted.title) === candidate.normalizedTitle;
    const samePreview = normalizeWhitespace(extracted.preview) === normalizeWhitespace(candidate.preview);

    if (sameStableId || (sameTitle && samePreview)) {
      return row;
    }
  }

  return rows.nth(candidate.rowIndex);
}

export async function inspectChat(
  page: Page,
  candidate: ChatCandidate,
  maxMessages: number,
): Promise<InspectionResult> {
  const row = await findRowByCandidate(page, candidate);
  await row.click({ timeout: 5_000 });

  const panel = await requireLocator(page, ["#main", "[data-testid='conversation-panel-wrapper']"], "conversation panel");
  const messageRows = await requireLocator(panel, ["[data-testid='msg-container']", "[data-testid='message-in']", "[data-testid='message-out']", "div[data-id]"], "message rows");

  const messageCount = await messageRows.count();
  const start = Math.max(0, messageCount - maxMessages);
  const messages: InspectedMessage[] = [];

  for (let index = start; index < messageCount; index += 1) {
    const message = await extractMessageFromLocator(messageRows.nth(index));
    if (!message.text) {
      continue;
    }

    messages.push(message);
  }

  const limitations: string[] = [];
  const postRow = await findRowByCandidate(page, candidate);
  const postState = await extractSidebarRowFromLocator(postRow);
  const postInspectionUnreadCount = postState.unreadCount;

  if (candidate.isUnread && postInspectionUnreadCount === 0) {
    limitations.push("Abrir el chat cambió visualmente su estado de leído/no leído.");
  }

  return {
    messages,
    postInspectionUnreadCount,
    limitations,
  };
}

export function applyInspection(candidate: ChatCandidate, inspection: InspectionResult): ChatCandidate {
  const inspectedMessagesHash = buildInspectedMessagesHash(inspection.messages);

  return {
    ...candidate,
    openedForInspection: true,
    inspectedMessages: inspection.messages,
    inspectedMessagesHash,
    postInspectionUnreadCount: inspection.postInspectionUnreadCount,
    limitations: [...candidate.limitations, ...inspection.limitations],
  };
}
