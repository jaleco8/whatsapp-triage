import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type {
  AppConfig,
  ChatCandidate,
  ProcessedChatsState,
  RuntimePaths,
  TriageDecision,
  TriageRunSnapshot,
} from "./types.js";

import { formatRunId } from "./utils/dates.js";
import { shortHash } from "./utils/hash.js";

const EMPTY_PROCESSED_STATE: ProcessedChatsState = {
  version: 1,
  entries: {},
};

async function readJson<T>(path: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(path, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function loadProcessedChats(paths: RuntimePaths): Promise<ProcessedChatsState> {
  return readJson(paths.processedChatsPath, EMPTY_PROCESSED_STATE);
}

export function buildDecisionFingerprint(candidate: ChatCandidate): string {
  return shortHash(
    [
      candidate.stableId ?? "",
      candidate.normalizedTitle,
      candidate.rowFingerprint,
      candidate.inspectedMessagesHash ?? "",
      candidate.openedForInspection ? "opened" : "closed",
    ].join("|"),
  );
}

export function isDuplicateDecision(
  processed: ProcessedChatsState,
  candidate: ChatCandidate,
): { duplicate: boolean; dedupeKey: string } {
  const dedupeKey = buildDecisionFingerprint(candidate);
  return {
    duplicate: Boolean(processed.entries[dedupeKey]),
    dedupeKey,
  };
}

export async function persistRunSnapshot(paths: RuntimePaths, snapshot: TriageRunSnapshot): Promise<string> {
  const outputPath = join(paths.runSnapshotsDir, `${snapshot.runId}.json`);
  await writeFile(outputPath, JSON.stringify(snapshot, null, 2), "utf8");
  return outputPath;
}

export async function persistLastScan(paths: RuntimePaths, snapshot: TriageRunSnapshot): Promise<void> {
  await writeFile(
    paths.lastScanPath,
    JSON.stringify(
      {
        runId: snapshot.runId,
        startedAt: snapshot.startedAt,
        finishedAt: snapshot.finishedAt,
        stats: snapshot.stats,
        limitations: snapshot.limitations,
      },
      null,
      2,
    ),
    "utf8",
  );
}

export async function markProcessedChats(
  paths: RuntimePaths,
  processed: ProcessedChatsState,
  decisions: TriageDecision[],
): Promise<void> {
  for (const decision of decisions) {
    if (decision.status !== "processed") {
      continue;
    }

    processed.entries[decision.dedupeKey] = {
      fingerprint: decision.dedupeKey,
      title: decision.title,
      category: decision.category,
      score: decision.score,
      openedForInspection: decision.openedForInspection,
      inspectionReason: decision.inspectionReason,
      updatedAt: new Date().toISOString(),
    };
  }

  await writeFile(paths.processedChatsPath, JSON.stringify(processed, null, 2), "utf8");
}
