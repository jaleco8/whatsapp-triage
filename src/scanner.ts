import type { Locator, Page } from "playwright";

import type { ChatCandidate, SidebarRowExtract } from "./types.js";

import { buildRowFingerprint, normalizeTitle, normalizeWhitespace, parseTimestampLabel } from "./parser.js";
import { requireLocator, whatsappSelectors } from "./selectors.js";

function pickFirstMeaningfulText(values: string[]): string {
  return values.find((value) => value.length > 0) ?? "";
}

function collectTextCandidates(root: Element): string[] {
  return Array.from(root.querySelectorAll("span, div, p, h1, h2, h3"))
    .map((node) => normalizeWhitespace(node.textContent ?? ""))
    .filter(Boolean);
}

function textLooksLikeTimestamp(value: string): boolean {
  return /^(\d{1,2}:\d{2}(?:\s*[ap]\.?\s*m\.?)?|ayer|yesterday|lunes|martes|miercoles|miércoles|jueves|viernes|sabado|sábado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)$/i.test(
    value,
  );
}

export function extractSidebarRowFromElement(element: Element): SidebarRowExtract {
  const root = element as HTMLElement;
  const textCandidates = collectTextCandidates(root);
  const rawText = normalizeWhitespace(root.textContent ?? "");
  const titleCandidates = [
    root.getAttribute("title") ?? "",
    root.querySelector("[title]")?.getAttribute("title") ?? "",
    root.querySelector("header span[dir='auto']")?.textContent ?? "",
    root.querySelector("span[dir='auto']")?.textContent ?? "",
    ...textCandidates,
  ].map((value) => normalizeWhitespace(value));

  const title = pickFirstMeaningfulText(titleCandidates.filter((value) => value && !textLooksLikeTimestamp(value) && !/^\d+$/.test(value)));
  const timestampLabel = pickFirstMeaningfulText([
    root.querySelector("time")?.textContent ?? "",
    ...textCandidates.filter((value) => textLooksLikeTimestamp(value)),
  ]);

  const unreadCount = (() => {
    const ariaMatch = Array.from(root.querySelectorAll("[aria-label]"))
      .map((node) => node.getAttribute("aria-label") ?? "")
      .find((label) => /unread|no leído|no leídos/i.test(label));

    const digits = ariaMatch?.match(/(\d+)/)?.[1];
    if (digits) {
      return Number(digits);
    }

    const badgeText = textCandidates.find((value) => /^\d+$/.test(value) && Number(value) < 100);
    return badgeText ? Number(badgeText) : 0;
  })();

  const preview = pickFirstMeaningfulText(
    textCandidates.filter((value) => {
      if (!value || value === title || value === timestampLabel) {
        return false;
      }

      if (/^\d+$/.test(value) && Number(value) === unreadCount) {
        return false;
      }

      return true;
    }),
  );

  const attributes = [
    root.getAttribute("aria-label") ?? "",
    root.getAttribute("data-testid") ?? "",
    ...Array.from(root.querySelectorAll("[aria-label],[data-testid]")).map((node) => {
      return `${node.getAttribute("aria-label") ?? ""} ${node.getAttribute("data-testid") ?? ""}`.trim();
    }),
  ].join(" ");
  const normalizedAttributes = attributes.toLowerCase();

  const isGroup =
    /group|grupo/.test(normalizedAttributes) ||
    title.includes(",") ||
    /\b\d+\b/.test(root.getAttribute("aria-label") ?? "");
  const pinned = /pin/.test(normalizedAttributes);
  const muted = /mute|muted|silenc/.test(normalizedAttributes);
  const stableId =
    root.getAttribute("data-id") ??
    root.getAttribute("data-testid") ??
    (root.id || undefined);
    undefined;

  return {
    stableId,
    title,
    preview,
    timestampLabel,
    unreadCount,
    pinned,
    muted,
    isGroup,
    rawText,
  };
}

export function toChatCandidate(raw: SidebarRowExtract, rowIndex: number, now = new Date()): ChatCandidate {
  const normalizedTitle = normalizeTitle(raw.title || `chat-${rowIndex}`);
  const candidate: ChatCandidate = {
    stableId: raw.stableId,
    title: raw.title || `Chat ${rowIndex + 1}`,
    normalizedTitle,
    preview: raw.preview,
    timestampLabel: raw.timestampLabel,
    recencyHours: parseTimestampLabel(raw.timestampLabel, now),
    unreadCount: raw.unreadCount,
    isUnread: raw.unreadCount > 0,
    isGroup: raw.isGroup,
    pinned: raw.pinned,
    muted: raw.muted,
    rowIndex,
    rowFingerprint: "",
    rawText: raw.rawText,
    source: "sidebar",
    openedForInspection: false,
    limitations: [],
  };

  candidate.rowFingerprint = buildRowFingerprint(candidate);
  return candidate;
}

async function getFirstText(locator: Locator): Promise<string> {
  const count = await locator.count();
  if (count === 0) {
    return "";
  }

  return normalizeWhitespace((await locator.first().textContent()) ?? "");
}

async function getFirstAttribute(locator: Locator, name: string): Promise<string> {
  const count = await locator.count();
  if (count === 0) {
    return "";
  }

  return normalizeWhitespace((await locator.first().getAttribute(name)) ?? "");
}

async function getAllAttributes(locator: Locator, name: string): Promise<string[]> {
  const count = await locator.count();
  const values: string[] = [];

  for (let index = 0; index < count; index += 1) {
    values.push(normalizeWhitespace((await locator.nth(index).getAttribute(name)) ?? ""));
  }

  return values.filter(Boolean);
}

export async function extractSidebarRowFromLocator(row: Locator): Promise<SidebarRowExtract> {
  const textCandidates = (await row.locator("span, div, p, h1, h2, h3").allTextContents())
    .map((value) => normalizeWhitespace(value))
    .filter(Boolean);
  const rawText = normalizeWhitespace((await row.textContent()) ?? "");
  const titleCandidates = [
    normalizeWhitespace((await row.getAttribute("title")) ?? ""),
    await getFirstAttribute(row.locator("[title]"), "title"),
    await getFirstText(row.locator("header span[dir='auto']")),
    await getFirstText(row.locator("span[dir='auto']")),
    ...textCandidates,
  ];

  const title = pickFirstMeaningfulText(titleCandidates.filter((value) => value && !textLooksLikeTimestamp(value) && !/^\d+$/.test(value)));
  const timestampLabel = pickFirstMeaningfulText([
    await getFirstText(row.locator("time")),
    ...textCandidates.filter((value) => textLooksLikeTimestamp(value)),
  ]);

  const unreadLabels = await getAllAttributes(row.locator("[aria-label]"), "aria-label");
  const ariaMatch = unreadLabels.find((label) => /unread|no leído|no leídos/i.test(label));
  const digits = ariaMatch?.match(/(\d+)/)?.[1];
  const unreadCount = digits
    ? Number(digits)
    : Number(textCandidates.find((value) => /^\d+$/.test(value) && Number(value) < 100) ?? 0);

  const preview = pickFirstMeaningfulText(
    textCandidates.filter((value) => {
      if (!value || value === title || value === timestampLabel) {
        return false;
      }

      if (/^\d+$/.test(value) && Number(value) === unreadCount) {
        return false;
      }

      return true;
    }),
  );

  const ariaAttributes = await getAllAttributes(row.locator("[aria-label]"), "aria-label");
  const testIds = await getAllAttributes(row.locator("[data-testid]"), "data-testid");
  const attributes = [
    normalizeWhitespace((await row.getAttribute("aria-label")) ?? ""),
    normalizeWhitespace((await row.getAttribute("data-testid")) ?? ""),
    ...ariaAttributes,
    ...testIds,
  ].join(" ");
  const normalizedAttributes = attributes.toLowerCase();
  const rootAriaLabel = normalizeWhitespace((await row.getAttribute("aria-label")) ?? "");

  const isGroup =
    /group|grupo/.test(normalizedAttributes) ||
    title.includes(",") ||
    /\b\d+\b/.test(rootAriaLabel);
  const pinned = /pin/.test(normalizedAttributes);
  const muted = /mute|muted|silenc/.test(normalizedAttributes);
  const stableId =
    (await row.getAttribute("data-id")) ??
    (await row.getAttribute("data-testid")) ??
    (await row.getAttribute("id")) ??
    undefined;

  return {
    stableId,
    title,
    preview,
    timestampLabel,
    unreadCount,
    pinned,
    muted,
    isGroup,
    rawText,
  };
}

export async function scanSidebar(page: Page, maxSidebarRows: number): Promise<ChatCandidate[]> {
  const rows = await requireLocator(page, whatsappSelectors.sidebarRows, "sidebar rows");
  const count = Math.min(await rows.count(), maxSidebarRows);
  const now = new Date();
  const candidates: ChatCandidate[] = [];

  for (let index = 0; index < count; index += 1) {
    const raw = await extractSidebarRowFromLocator(rows.nth(index));
    if (!raw.title && !raw.preview) {
      continue;
    }

    candidates.push(toChatCandidate(raw, index, now));
  }

  return candidates;
}
