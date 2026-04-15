import OpenAI from "openai";

import type { AIProvider, DraftRequest, SummaryRequest, SummaryResponse } from "../types.js";

function safeJsonParse<T>(value: string): T | undefined {
  try {
    return JSON.parse(value) as T;
  } catch {
    return undefined;
  }
}

export class OpenAIProvider implements AIProvider {
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(apiKey: string, model = process.env.OPENAI_MODEL ?? "gpt-4.1-mini") {
    this.client = new OpenAI({ apiKey });
    this.model = model;
  }

  async summarize(request: SummaryRequest): Promise<SummaryResponse> {
    const completion = await this.client.chat.completions.create({
      model: this.model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "Return valid JSON with keys summaryText, priorityReason, language. Keep the summary concise, factual and safe for a human triage report.",
        },
        {
          role: "user",
          content: JSON.stringify(request),
        },
      ],
    });

    const raw = completion.choices[0]?.message?.content ?? "{}";
    const parsed = safeJsonParse<SummaryResponse>(raw);

    if (!parsed?.summaryText || !parsed.priorityReason || !parsed.language) {
      throw new Error("OpenAI summary response was not valid JSON");
    }

    return {
      ...parsed,
      provider: "openai",
    };
  }

  async draftReply(request: DraftRequest): Promise<string> {
    const completion = await this.client.chat.completions.create({
      model: this.model,
      temperature: 0.4,
      messages: [
        {
          role: "system",
          content:
            "Draft a short WhatsApp reply. Stay concise, human, action-oriented and do not invent facts. Return plain text only.",
        },
        {
          role: "user",
          content: JSON.stringify(request),
        },
      ],
    });

    return completion.choices[0]?.message?.content?.trim() ?? "";
  }
}

export function getOptionalOpenAIProvider(): AIProvider | undefined {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return undefined;
  }

  return new OpenAIProvider(apiKey);
}
