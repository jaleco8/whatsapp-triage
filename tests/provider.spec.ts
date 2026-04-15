import { describe, expect, it, vi } from "vitest";

import { getOptionalOpenAIProvider } from "../src/providers/openai.js";
import { generateSummary } from "../src/summarizer.js";
import type { AIProvider, SummaryRequest } from "../src/types.js";

describe("provider contract", () => {
  it("returns undefined when OPENAI_API_KEY is missing", () => {
    const original = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    expect(getOptionalOpenAIProvider()).toBeUndefined();

    if (original) {
      process.env.OPENAI_API_KEY = original;
    }
  });

  it("accepts a mock AI provider through the summary contract", async () => {
    const provider: AIProvider = {
      summarize: vi.fn(async () => ({
        summaryText: "Mock summary",
        priorityReason: "Mock reason",
        language: "es",
        provider: "openai" as const,
      })),
      draftReply: vi.fn(async () => "Mock draft"),
    };

    const request: SummaryRequest = {
      title: "Mama",
      category: "urgente",
      confidence: "high",
      reasons: ["Tiene mensajes no leídos."],
      preview: "Necesito confirmar el pago hoy",
      summarySource: "sidebar",
      summaryMaxSentences: 3,
    };

    const result = await generateSummary(provider, request);
    expect(result.summaryText).toBe("Mock summary");
    expect(provider.summarize).toHaveBeenCalledOnce();
  });
});
