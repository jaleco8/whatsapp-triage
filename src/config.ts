import { mkdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

import type {
  AppConfig,
  ContactPriorityRule,
  ContactsPriorityMap,
  RuntimePaths,
  TriageContext,
  TriageRules,
} from "./types.js";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const priorityTierSchema = z.enum(["familia", "cliente", "trabajo", "reclutador", "amigo"]);

const appConfigSchema = z.object({
  baseUrl: z.string().url(),
  headless: z.boolean(),
  allowedHost: z.string().min(1),
  reportDir: z.string().min(1),
  stateDir: z.string().min(1),
  screenshotDir: z.string().min(1),
  htmlSnapshotDir: z.string().min(1),
  maxSidebarRows: z.number().int().positive(),
  sessionReadyTimeoutMs: z.number().int().positive().default(180_000),
});

const triageRulesSchema = z.object({
  inspectionMode: z.enum(["sidebar_only", "open_when_needed", "allowlist_only"]),
  inspectionThreshold: z.number().min(0).max(100),
  maxMessagesOnInspect: z.number().int().positive(),
  allowMediaOpen: z.boolean(),
  allowDeepScroll: z.boolean(),
  urgentKeywords: z.array(z.string().min(1)),
  recentHours: z.number().positive(),
  maxChatsPerRun: z.number().int().positive(),
  generateDrafts: z.boolean(),
  summaryMaxSentences: z.number().int().positive(),
  ignoredChats: z.array(z.string()),
  ignoredContacts: z.array(z.string()),
  ignoredGroups: z.array(z.string()),
  inspectionAllowlist: z.array(z.string()),
  weights: z.object({
    unreadBadge: z.number(),
    urgentKeywordHit: z.number(),
    urgentKeywordCap: z.number().nonnegative(),
    unreadUrgentBoost: z.number().default(18),
    unreadPriorityContactBoost: z.number().default(18),
    recentWithin2h: z.number(),
    recentWithin24h: z.number(),
    pinned: z.number(),
    muted: z.number(),
    groupPenalty: z.number(),
    priorityGroupPenalty: z.number().default(-2),
    priorityByTier: z.object({
      familia: z.number(),
      cliente: z.number(),
      trabajo: z.number(),
      reclutador: z.number(),
      amigo: z.number(),
    }),
  }),
});

const contactPriorityRuleSchema = z.object({
  tier: priorityTierSchema,
  scoreOverride: z.number().optional(),
});

const legacyContactsPrioritySchema = z.record(contactPriorityRuleSchema);

const groupedContactsPrioritySchema = z
  .object({
    familia: z.array(z.string().min(1)).default([]),
    cliente: z.array(z.string().min(1)).default([]),
    trabajo: z.array(z.string().min(1)).default([]),
    reclutador: z.array(z.string().min(1)).default([]),
    amigo: z.array(z.string().min(1)).default([]),
    overrides: z.record(contactPriorityRuleSchema).default({}),
  })
  .strict();

type ContactsPriorityConfigInput =
  | z.infer<typeof legacyContactsPrioritySchema>
  | z.infer<typeof groupedContactsPrioritySchema>;

async function readJson<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const raw = await readFile(path, "utf8");
  return schema.parse(JSON.parse(raw));
}

export function normalizeContactsPriorityConfig(input: ContactsPriorityConfigInput): ContactsPriorityMap {
  if ("familia" in input || "cliente" in input || "trabajo" in input || "reclutador" in input || "amigo" in input || "overrides" in input) {
    const groupedInput = groupedContactsPrioritySchema.parse(input);
    const normalized: ContactsPriorityMap = {};

    for (const tier of priorityTierSchema.options) {
      for (const pattern of groupedInput[tier]) {
        normalized[pattern] = { tier };
      }
    }

    for (const [pattern, rule] of Object.entries(groupedInput.overrides)) {
      normalized[pattern] = rule;
    }

    return normalized;
  }

  return legacyContactsPrioritySchema.parse(input);
}

async function readContactsPriority(path: string): Promise<ContactsPriorityMap> {
  const raw = await readFile(path, "utf8");
  const parsed = z.union([legacyContactsPrioritySchema, groupedContactsPrioritySchema]).parse(JSON.parse(raw));
  return normalizeContactsPriorityConfig(parsed);
}

async function readContactsPriorityWithFallback(paths: string[]): Promise<ContactsPriorityMap> {
  for (const path of paths) {
    try {
      return await readContactsPriority(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        continue;
      }

      throw error;
    }
  }

  return {};
}

export function getRootDir(): string {
  return rootDir;
}

export function getRuntimePaths(appConfig: AppConfig): RuntimePaths {
  const stateDir = resolve(rootDir, appConfig.stateDir);

  return {
    rootDir,
    reportDir: resolve(rootDir, appConfig.reportDir),
    stateDir,
    processedChatsPath: resolve(stateDir, "processed_chats.json"),
    lastScanPath: resolve(stateDir, "last_scan.json"),
    runSnapshotsDir: resolve(stateDir, "runs"),
    screenshotsDir: resolve(rootDir, appConfig.screenshotDir),
    htmlSnapshotsDir: resolve(rootDir, appConfig.htmlSnapshotDir),
    authProfileDir: resolve(stateDir, "auth", "profile"),
  };
}

export async function ensureRuntimeDirectories(paths: RuntimePaths): Promise<void> {
  await Promise.all([
    mkdir(paths.reportDir, { recursive: true }),
    mkdir(paths.stateDir, { recursive: true }),
    mkdir(paths.runSnapshotsDir, { recursive: true }),
    mkdir(paths.screenshotsDir, { recursive: true }),
    mkdir(paths.htmlSnapshotsDir, { recursive: true }),
    mkdir(paths.authProfileDir, { recursive: true }),
  ]);
}

export async function loadContext(): Promise<TriageContext> {
  const appConfig = await readJson(resolve(rootDir, "config", "app.config.json"), appConfigSchema);
  const rules = await readJson(resolve(rootDir, "config", "triage-rules.json"), triageRulesSchema);
  const contactsPriority = await readContactsPriorityWithFallback([
    resolve(rootDir, "config", "contacts-priority.json"),
    resolve(rootDir, "config", "contacts-priority.example.json"),
  ]);
  const paths = getRuntimePaths(appConfig);

  await ensureRuntimeDirectories(paths);

  return {
    appConfig,
    rules,
    contactsPriority,
    paths,
  };
}

export type { AppConfig, ContactPriorityRule, ContactsPriorityMap, TriageRules } from "./types.js";
