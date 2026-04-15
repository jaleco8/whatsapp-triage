import type { ChatCandidate, ContactTier, ContactsPriorityMap, InspectedMessage } from "./types.js";

import { shortHash } from "./utils/hash.js";

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function normalizeTitle(value: string): string {
  return normalizeForMatch(value);
}

export function detectUrgentKeywords(texts: string[], keywords: string[]): string[] {
  const haystack = normalizeForMatch(texts.filter(Boolean).join(" "));
  return keywords.filter((keyword) => haystack.includes(normalizeForMatch(keyword)));
}

export function detectContactTier(
  title: string,
  contactsPriority: ContactsPriorityMap,
): { tier?: ContactTier; matchedPattern?: string; scoreOverride?: number } {
  const normalizedTitle = normalizeTitle(title);

  for (const [pattern, rule] of Object.entries(contactsPriority)) {
    if (normalizedTitle.includes(normalizeTitle(pattern))) {
      return {
        tier: rule.tier,
        matchedPattern: pattern,
        scoreOverride: rule.scoreOverride,
      };
    }
  }

  return {};
}

export function parseTimestampLabel(label: string, now = new Date()): number | undefined {
  const normalized = normalizeForMatch(label);

  if (!normalized) {
    return undefined;
  }

  const timeMatch = normalized.match(/^(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s*m\.?)?$/i);
  if (timeMatch) {
    const rawHours = Number(timeMatch[1]);
    const minutes = Number(timeMatch[2]);
    const meridiem = timeMatch[3]?.toLowerCase();
    let hours = rawHours;

    if (meridiem === "a") {
      hours = rawHours === 12 ? 0 : rawHours;
    } else if (meridiem === "p") {
      hours = rawHours === 12 ? 12 : rawHours + 12;
    }

    const candidate = new Date(now);
    candidate.setUTCHours(hours, minutes, 0, 0);

    if (candidate.getTime() > now.getTime()) {
      candidate.setUTCDate(candidate.getUTCDate() - 1);
    }

    return (now.getTime() - candidate.getTime()) / 3_600_000;
  }

  if (normalized === "ayer" || normalized === "yesterday") {
    return 24;
  }

  const weekdayMap = new Map<string, number>([
    ["domingo", 0],
    ["sunday", 0],
    ["lunes", 1],
    ["monday", 1],
    ["martes", 2],
    ["tuesday", 2],
    ["miercoles", 3],
    ["miércoles", 3],
    ["wednesday", 3],
    ["jueves", 4],
    ["thursday", 4],
    ["viernes", 5],
    ["friday", 5],
    ["sabado", 6],
    ["sábado", 6],
    ["saturday", 6],
  ]);

  const weekday = weekdayMap.get(normalized);
  if (weekday !== undefined) {
    const diff = (now.getUTCDay() - weekday + 7) % 7 || 7;
    return diff * 24;
  }

  const slashDate = normalized.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (slashDate) {
    const day = Number(slashDate[1]);
    const month = Number(slashDate[2]) - 1;
    const year = slashDate[3] ? Number(slashDate[3]) : now.getUTCFullYear();
    const candidate = new Date(Date.UTC(year < 100 ? year + 2000 : year, month, day, 12, 0, 0, 0));
    return (now.getTime() - candidate.getTime()) / 3_600_000;
  }

  return undefined;
}

export function detectDominantLanguage(parts: Array<string | undefined>): string {
  const text = normalizeForMatch(parts.filter(Boolean).join(" "));

  const spanish = ["hola", "gracias", "necesito", "hoy", "ahora", "familia", "cliente"];
  const english = ["hello", "thanks", "need", "today", "now", "please", "meeting"];

  const spanishScore = spanish.filter((token) => text.includes(token)).length;
  const englishScore = english.filter((token) => text.includes(token)).length;

  return englishScore > spanishScore ? "en" : "es";
}

export function buildInspectedMessagesHash(messages: InspectedMessage[]): string | undefined {
  if (messages.length === 0) {
    return undefined;
  }

  return shortHash(
    messages
      .map((message) => `${message.direction}:${message.sender ?? ""}:${normalizeWhitespace(message.text)}`)
      .join("|"),
  );
}

export function buildRowFingerprint(candidate: Pick<ChatCandidate, "stableId" | "normalizedTitle" | "preview" | "timestampLabel" | "isGroup" | "unreadCount" | "pinned" | "muted">): string {
  return shortHash(
    [
      candidate.stableId ?? "",
      candidate.normalizedTitle,
      normalizeWhitespace(candidate.preview),
      normalizeWhitespace(candidate.timestampLabel),
      candidate.isGroup ? "group" : "direct",
      String(candidate.unreadCount),
      candidate.pinned ? "pinned" : "unpinned",
      candidate.muted ? "muted" : "unmuted",
    ].join("|"),
  );
}
