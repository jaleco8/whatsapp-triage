import { describe, expect, it } from "vitest";

import { normalizeContactsPriorityConfig } from "../src/config.js";

describe("contacts priority config", () => {
  it("accepts the simple grouped format", () => {
    const result = normalizeContactsPriorityConfig({
      familia: ["Mama", "Papá"],
      trabajo: ["Jefe", "Daily"],
      cliente: [],
      reclutador: [],
      amigo: [],
      overrides: {
        "Grupo VIP": { tier: "trabajo", scoreOverride: 30 },
      },
    });

    expect(result.Mama).toEqual({ tier: "familia" });
    expect(result["Daily"]).toEqual({ tier: "trabajo" });
    expect(result["Grupo VIP"]).toEqual({ tier: "trabajo", scoreOverride: 30 });
  });

  it("keeps supporting the legacy flat map format", () => {
    const result = normalizeContactsPriorityConfig({
      Mama: { tier: "familia" },
      Recruiter: { tier: "reclutador", scoreOverride: 22 },
    });

    expect(result.Mama).toEqual({ tier: "familia" });
    expect(result.Recruiter).toEqual({ tier: "reclutador", scoreOverride: 22 });
  });
});
