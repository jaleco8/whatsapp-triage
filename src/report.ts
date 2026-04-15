import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { RuntimePaths, TriageDecision, TriageRunSnapshot } from "./types.js";

import { formatDayKey, formatHumanTimestamp } from "./utils/dates.js";

const categoryOrder = ["urgente", "importante", "puede_esperar", "informativo"] as const;

function renderDecision(decision: TriageDecision): string {
  const summary = decision.summarySource === "inspection"
    ? decision.conversationSummary
    : decision.previewSummary;

  return [
    `### ${decision.title}`,
    `- Score: ${decision.score}`,
    `- Confidence: ${decision.confidence}`,
    `- Source: ${decision.summarySource === "inspection" ? "inspección parcial" : "preview"}`,
    `- Reason: ${decision.priorityReason}`,
    `- Summary: ${summary ?? "Sin resumen"}`,
    `- Suggested action: ${decision.suggestedAction}`,
    `- Draft: ${decision.draftIfConfident ?? "revisar manualmente"}`,
    ...(decision.limitations.length > 0 ? [`- Limitations: ${decision.limitations.join(" | ")}`] : []),
  ].join("\n");
}

function renderRunSection(snapshot: TriageRunSnapshot): string {
  const reported = snapshot.decisions.filter((decision) => decision.status === "processed");

  const lines = [
    `## Run ${formatHumanTimestamp(new Date(snapshot.startedAt))}`,
    "",
    `- Total candidates scanned: ${snapshot.stats.scanned}`,
    `- Considered for triage: ${snapshot.stats.considered}`,
    `- Opened for inspection: ${snapshot.stats.inspected}`,
    `- Duplicates skipped: ${snapshot.stats.duplicates}`,
    `- Reported entries: ${snapshot.stats.reported}`,
    "",
    "### Resumen ejecutivo",
  ];

  const top = reported.slice(0, 5).map((decision) => `- ${decision.title}: ${decision.category} (${decision.score})`);
  lines.push(...(top.length > 0 ? top : ["- Sin novedades importantes."]));

  for (const category of categoryOrder) {
    const entries = reported.filter((decision) => decision.category === category);
    lines.push("", `## ${category.replace("_", " ")}`);
    lines.push(...(entries.length > 0 ? entries.map(renderDecision).flatMap((block) => [block, ""]) : ["Sin entradas.", ""]));
  }

  lines.push("## Errores y degradaciones");
  lines.push(...(snapshot.errors.length > 0 ? snapshot.errors.map((error) => `- ${error}`) : ["- Ninguno."]));

  if (snapshot.limitations.length > 0) {
    lines.push("", "## Limitaciones conocidas");
    lines.push(...snapshot.limitations.map((limitation) => `- ${limitation}`));
  }

  return lines.join("\n").trim();
}

export async function writeDailyReport(paths: RuntimePaths, snapshot: TriageRunSnapshot): Promise<string> {
  const reportPath = join(paths.reportDir, `${formatDayKey(new Date(snapshot.startedAt))}.md`);
  const existing = await readFile(reportPath, "utf8").catch(() => "");
  const header = existing ? existing : `# WhatsApp Triage ${formatDayKey(new Date(snapshot.startedAt))}\n`;
  const content = `${header.trimEnd()}\n\n${renderRunSection(snapshot)}\n`;

  await writeFile(reportPath, content, "utf8");
  return reportPath;
}
