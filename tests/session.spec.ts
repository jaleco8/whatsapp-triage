import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { inspectSessionDocument, isSessionReadyState } from "../src/session.js";

describe("session readiness", () => {
  it("does not treat the splash screen as an active session", () => {
    const dom = new JSDOM(`
      <html>
        <body>
          <div id="pane-side" style="display: none"></div>
          <div id="splash">WhatsApp</div>
        </body>
      </html>
    `);

    const state = inspectSessionDocument(dom.window.document);

    expect(state.hasReadyIndicator).toBe(false);
    expect(state.hasVisibleSidebarRow).toBe(false);
    expect(isSessionReadyState(state)).toBe(false);
  });

  it("requires a visible sidebar row before declaring the session ready", () => {
    const dom = new JSDOM(`
      <html>
        <body>
          <div id="pane-side">
            <div role="listitem">Mama</div>
          </div>
        </body>
      </html>
    `);

    const state = inspectSessionDocument(dom.window.document);

    expect(state.hasReadyIndicator).toBe(true);
    expect(state.hasVisibleSidebarRow).toBe(true);
    expect(state.hasLoginIndicator).toBe(false);
    expect(isSessionReadyState(state)).toBe(true);
  });

  it("blocks readiness while a visible login indicator is present", () => {
    const dom = new JSDOM(`
      <html>
        <body>
          <div id="pane-side">
            <div role="listitem">Mama</div>
          </div>
          <canvas aria-label="Scan code"></canvas>
        </body>
      </html>
    `);

    const state = inspectSessionDocument(dom.window.document);

    expect(state.hasLoginIndicator).toBe(true);
    expect(isSessionReadyState(state)).toBe(false);
  });
});
