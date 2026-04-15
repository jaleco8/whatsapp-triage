import type { ChatCandidate, TriageDecision, TriageRunSnapshot } from "./types.js";

import { classifyCandidate } from "./classifier.js";
import { loadContext } from "./config.js";
import { applyInspection, inspectChat } from "./inspect.js";
import { getOptionalOpenAIProvider } from "./providers/openai.js";
import { writeDailyReport } from "./report.js";
import { scanSidebar } from "./scanner.js";
import { ensureSessionActive, launchSession, waitForSessionReady } from "./session.js";
import { buildDecisionFingerprint, isDuplicateDecision, loadProcessedChats, markProcessedChats, persistLastScan, persistRunSnapshot } from "./state.js";
import { buildSuggestedAction, generateDraft, shouldDraft } from "./suggestions.js";
import { buildSummaryRequest, generateSummary } from "./summarizer.js";
import type { Logger } from "./utils/logger.js";
import { formatRunId, toIsoString } from "./utils/dates.js";

function isIgnored(title: string, values: string[]): boolean {
  const normalizedTitle = title.toLowerCase();
  return values.some((value) => normalizedTitle.includes(value.toLowerCase()));
}

function shouldInspect(candidate: ChatCandidate, inspectionAllowlist: string[]): boolean {
  return inspectionAllowlist.some((value) => candidate.title.toLowerCase().includes(value.toLowerCase()));
}

function createInitialDecision(candidate: ChatCandidate, classification: ReturnType<typeof classifyCandidate>): TriageDecision {
  return {
    ...candidate,
    ...classification,
    status: "processed",
    duplicate: false,
    dedupeKey: buildDecisionFingerprint(candidate),
    summarySource: candidate.inspectedMessages?.length ? "inspection" : "sidebar",
    previewSummary: undefined,
    conversationSummary: undefined,
    priorityReason: classification.reasons.join(" "),
    suggestedAction: "",
    draftIfConfident: undefined,
    language: "es",
    provider: "rules",
  };
}

export async function runLogin(logger: Logger): Promise<void> {
  const contextConfig = await loadContext();
  const { context, page } = await launchSession(contextConfig, logger);

  try {
    if (await waitForSessionReady(page, 300_000)) {
      logger.info("WhatsApp Web session is ready.");
      return;
    }

    throw new Error("Timed out waiting for manual WhatsApp Web login.");
  } finally {
    await context.close();
  }
}

export async function runTriage(logger: Logger): Promise<{ snapshot: TriageRunSnapshot; reportPath: string }> {
  const contextConfig = await loadContext();
  const provider = getOptionalOpenAIProvider();
  const runStarted = new Date();
  const runId = formatRunId(runStarted);
  const processed = await loadProcessedChats(contextConfig.paths);
  const limitations: string[] = [];
  const errors: string[] = [];

  const { context, page } = await launchSession(contextConfig, logger);

  try {
    await ensureSessionActive(contextConfig, page);

    const scanned = await scanSidebar(page, contextConfig.appConfig.maxSidebarRows);
    const filtered = scanned.filter((candidate) => {
      if (isIgnored(candidate.title, contextConfig.rules.ignoredChats)) {
        return false;
      }

      if (!candidate.isGroup && isIgnored(candidate.title, contextConfig.rules.ignoredContacts)) {
        return false;
      }

      if (candidate.isGroup && isIgnored(candidate.title, contextConfig.rules.ignoredGroups)) {
        return false;
      }

      return true;
    });

    const ranked = filtered
      .map((candidate) => {
        const initial = classifyCandidate(candidate, contextConfig.rules, contextConfig.contactsPriority);
        return createInitialDecision(candidate, initial);
      })
      .sort((left, right) => right.score - left.score)
      .slice(0, contextConfig.rules.maxChatsPerRun);

    const decisions: TriageDecision[] = [];

    for (const initialDecision of ranked) {
      let workingCandidate: ChatCandidate = {
        stableId: initialDecision.stableId,
        title: initialDecision.title,
        normalizedTitle: initialDecision.normalizedTitle,
        preview: initialDecision.preview,
        timestampLabel: initialDecision.timestampLabel,
        recencyHours: initialDecision.recencyHours,
        unreadCount: initialDecision.unreadCount,
        isUnread: initialDecision.isUnread,
        isGroup: initialDecision.isGroup,
        pinned: initialDecision.pinned,
        muted: initialDecision.muted,
        rowIndex: initialDecision.rowIndex,
        rowFingerprint: initialDecision.rowFingerprint,
        rawText: initialDecision.rawText,
        source: initialDecision.source,
        openedForInspection: initialDecision.openedForInspection,
        inspectionReason: initialDecision.inspectionReason,
        inspectedMessages: initialDecision.inspectedMessages,
        inspectedMessagesHash: initialDecision.inspectedMessagesHash,
        postInspectionUnreadCount: initialDecision.postInspectionUnreadCount,
        limitations: [...initialDecision.limitations],
      };
      let classification = classifyCandidate(workingCandidate, contextConfig.rules, contextConfig.contactsPriority);

      const allowInspectionByMode =
        contextConfig.rules.inspectionMode === "open_when_needed" ||
        (contextConfig.rules.inspectionMode === "allowlist_only" &&
          shouldInspect(workingCandidate, contextConfig.rules.inspectionAllowlist));
      const needsInspection =
        allowInspectionByMode &&
        classification.score >= contextConfig.rules.inspectionThreshold &&
        classification.confidence !== "high";

      if (needsInspection) {
        workingCandidate.inspectionReason = `Confidence ${classification.confidence} with score ${classification.score}`;
        const inspection = await inspectChat(page, workingCandidate, contextConfig.rules.maxMessagesOnInspect);
        workingCandidate = {
          ...applyInspection(workingCandidate, inspection),
          inspectionReason: workingCandidate.inspectionReason,
        };
        classification = classifyCandidate(workingCandidate, contextConfig.rules, contextConfig.contactsPriority);
        limitations.push(...inspection.limitations);
      }

      const duplicateInfo = isDuplicateDecision(processed, workingCandidate);
      const decision: TriageDecision = {
        ...workingCandidate,
        ...classification,
        status: duplicateInfo.duplicate ? "skipped_duplicate" : "processed",
        duplicate: duplicateInfo.duplicate,
        dedupeKey: duplicateInfo.dedupeKey,
        summarySource: workingCandidate.inspectedMessages?.length ? "inspection" : "sidebar",
        previewSummary: undefined,
        conversationSummary: undefined,
        priorityReason: classification.reasons.join(" "),
        suggestedAction: "",
        draftIfConfident: undefined,
        language: "es",
        provider: "rules",
      };

      if (duplicateInfo.duplicate) {
        decision.priorityReason = "Ya se registró una entrada equivalente en una corrida previa.";
        decision.suggestedAction = "Sin cambios relevantes; omitir del reporte.";
        decisions.push(decision);
        continue;
      }

      const summary = await generateSummary(provider, buildSummaryRequest(decision, contextConfig.rules.summaryMaxSentences));
      decision.language = summary.language;
      decision.provider = summary.provider;
      decision.priorityReason = summary.priorityReason;

      if (decision.summarySource === "inspection") {
        decision.conversationSummary = summary.summaryText;
      } else {
        decision.previewSummary = summary.summaryText;
      }

      decision.suggestedAction = buildSuggestedAction(decision);
      decisions.push(decision);
    }

    const reportable = decisions.filter((decision) => decision.status === "processed");

    for (const [index, decision] of reportable.entries()) {
      if (!shouldDraft(decision, index, contextConfig.rules)) {
        decision.draftIfConfident = decision.confidence === "low" ? "revisar manualmente" : undefined;
        continue;
      }

      decision.draftIfConfident = await generateDraft(provider, decision);
    }

    const snapshot: TriageRunSnapshot = {
      runId,
      startedAt: toIsoString(runStarted),
      finishedAt: toIsoString(new Date()),
      stats: {
        scanned: scanned.length,
        considered: ranked.length,
        inspected: decisions.filter((decision) => decision.openedForInspection).length,
        duplicates: decisions.filter((decision) => decision.duplicate).length,
        reported: reportable.length,
      },
      decisions,
      errors,
      limitations: Array.from(new Set(limitations)),
    };

    await persistRunSnapshot(contextConfig.paths, snapshot);
    await persistLastScan(contextConfig.paths, snapshot);
    await markProcessedChats(contextConfig.paths, processed, decisions);
    const reportPath = await writeDailyReport(contextConfig.paths, snapshot);

    logger.info(`Triage completed. Report written to ${reportPath}`);

    return { snapshot, reportPath };
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
    throw error;
  } finally {
    await context.close();
  }
}
