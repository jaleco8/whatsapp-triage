export type PriorityCategory = "urgente" | "importante" | "puede_esperar" | "informativo";
export type Confidence = "high" | "medium" | "low";
export type SummarySource = "sidebar" | "inspection";
export type SummaryProviderKind = "rules" | "openai";
export type ContactTier = "familia" | "cliente" | "trabajo" | "reclutador" | "amigo";
export type InspectionMode = "sidebar_only" | "open_when_needed" | "allowlist_only";
export type DecisionStatus = "processed" | "skipped_duplicate" | "skipped_ignored";
export type MessageDirection = "incoming" | "outgoing" | "system" | "unknown";

export interface AppConfig {
  baseUrl: string;
  headless: boolean;
  allowedHost: string;
  reportDir: string;
  stateDir: string;
  screenshotDir: string;
  htmlSnapshotDir: string;
  maxSidebarRows: number;
  sessionReadyTimeoutMs?: number;
}

export interface WeightConfig {
  unreadBadge: number;
  urgentKeywordHit: number;
  urgentKeywordCap: number;
  unreadUrgentBoost?: number;
  unreadPriorityContactBoost?: number;
  recentWithin2h: number;
  recentWithin24h: number;
  pinned: number;
  muted: number;
  groupPenalty: number;
  priorityGroupPenalty?: number;
  priorityByTier: Record<ContactTier, number>;
}

export interface TriageRules {
  inspectionMode: InspectionMode;
  inspectionThreshold: number;
  maxMessagesOnInspect: number;
  allowMediaOpen: boolean;
  allowDeepScroll: boolean;
  urgentKeywords: string[];
  recentHours: number;
  maxChatsPerRun: number;
  generateDrafts: boolean;
  summaryMaxSentences: number;
  ignoredChats: string[];
  ignoredContacts: string[];
  ignoredGroups: string[];
  inspectionAllowlist: string[];
  weights: WeightConfig;
}

export interface ContactPriorityRule {
  tier: ContactTier;
  scoreOverride?: number;
}

export type ContactsPriorityMap = Record<string, ContactPriorityRule>;

export interface SidebarRowExtract {
  stableId?: string;
  title: string;
  preview: string;
  timestampLabel: string;
  unreadCount: number;
  pinned: boolean;
  muted: boolean;
  isGroup: boolean;
  rawText: string;
}

export interface InspectedMessage {
  sender?: string;
  text: string;
  timestampLabel?: string;
  direction: MessageDirection;
}

export interface ChatCandidate {
  stableId?: string;
  title: string;
  normalizedTitle: string;
  preview: string;
  timestampLabel: string;
  recencyHours?: number;
  unreadCount: number;
  isUnread: boolean;
  isGroup: boolean;
  pinned: boolean;
  muted: boolean;
  rowIndex: number;
  rowFingerprint: string;
  rawText: string;
  source: "sidebar";
  openedForInspection: boolean;
  inspectionReason?: string;
  inspectedMessages?: InspectedMessage[];
  inspectedMessagesHash?: string;
  postInspectionUnreadCount?: number;
  limitations: string[];
}

export interface ClassificationResult {
  score: number;
  category: PriorityCategory;
  confidence: Confidence;
  matchedKeywords: string[];
  detectedTier?: ContactTier;
  reasons: string[];
  scoreBreakdown: Record<string, number>;
}

export interface SummaryRequest {
  title: string;
  category: PriorityCategory;
  confidence: Confidence;
  reasons: string[];
  preview: string;
  inspectedMessages?: InspectedMessage[];
  summarySource: SummarySource;
  summaryMaxSentences: number;
}

export interface SummaryResponse {
  summaryText: string;
  priorityReason: string;
  language: string;
  provider: SummaryProviderKind;
}

export interface DraftRequest {
  title: string;
  preview: string;
  inspectedMessages?: InspectedMessage[];
  category: PriorityCategory;
  confidence: Confidence;
  suggestedAction: string;
  language: string;
}

export interface AIProvider {
  summarize(request: SummaryRequest): Promise<SummaryResponse>;
  draftReply(request: DraftRequest): Promise<string>;
}

export interface TriageDecision extends ChatCandidate, ClassificationResult {
  status: DecisionStatus;
  duplicate: boolean;
  dedupeKey: string;
  summarySource: SummarySource;
  previewSummary?: string;
  conversationSummary?: string;
  priorityReason: string;
  suggestedAction: string;
  draftIfConfident?: string;
  language: string;
  provider: SummaryProviderKind;
}

export interface ProcessedChatEntry {
  fingerprint: string;
  title: string;
  category: PriorityCategory;
  score: number;
  openedForInspection: boolean;
  inspectionReason?: string;
  updatedAt: string;
}

export interface ProcessedChatsState {
  version: 1;
  entries: Record<string, ProcessedChatEntry>;
}

export interface RunStats {
  scanned: number;
  considered: number;
  inspected: number;
  duplicates: number;
  reported: number;
}

export interface TriageRunSnapshot {
  runId: string;
  startedAt: string;
  finishedAt: string;
  stats: RunStats;
  decisions: TriageDecision[];
  errors: string[];
  limitations: string[];
}

export interface RuntimePaths {
  rootDir: string;
  reportDir: string;
  stateDir: string;
  processedChatsPath: string;
  lastScanPath: string;
  runSnapshotsDir: string;
  screenshotsDir: string;
  htmlSnapshotsDir: string;
  authProfileDir: string;
}

export interface TriageContext {
  appConfig: AppConfig;
  rules: TriageRules;
  contactsPriority: ContactsPriorityMap;
  paths: RuntimePaths;
}

export interface InspectionResult {
  messages: InspectedMessage[];
  postInspectionUnreadCount?: number;
  limitations: string[];
}
