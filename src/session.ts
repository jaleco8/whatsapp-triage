import type { BrowserContext, Locator, Page } from "playwright";
import { chromium } from "playwright";

import type { TriageContext } from "./types.js";

import { whatsappSelectors } from "./selectors.js";
import { attachPageGuards, captureFailureArtifacts, installContextGuards } from "./utils/safety.js";
import type { LoggerLike } from "./utils/safety.js";

const SESSION_POLL_INTERVAL_MS = 500;
const DEFAULT_SESSION_READY_TIMEOUT_MS = 180_000;

export interface SessionDomState {
  hasReadyIndicator: boolean;
  hasVisibleSidebarRow: boolean;
  hasLoginIndicator: boolean;
}

function isElementVisible(element: Element | null): boolean {
  if (!element) {
    return false;
  }

  const htmlElement = element as HTMLElement;
  const ariaHidden = htmlElement.getAttribute("aria-hidden");
  const view = htmlElement.ownerDocument.defaultView;
  const style = view?.getComputedStyle(htmlElement);

  if (htmlElement.hidden || ariaHidden === "true") {
    return false;
  }

  if (!style) {
    return true;
  }

  return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
}

export function inspectSessionDocument(document: Document): SessionDomState {
  const hasReadyIndicator = whatsappSelectors.readyIndicators.some((selector) => {
    return Array.from(document.querySelectorAll(selector)).some((element) => isElementVisible(element));
  });
  const hasVisibleSidebarRow = whatsappSelectors.sidebarRows.some((selector) => {
    return Array.from(document.querySelectorAll(selector)).some((element) => isElementVisible(element));
  });
  const hasLoginIndicator = whatsappSelectors.loginIndicators.some((selector) => {
    return Array.from(document.querySelectorAll(selector)).some((element) => isElementVisible(element));
  });

  return {
    hasReadyIndicator,
    hasVisibleSidebarRow,
    hasLoginIndicator,
  };
}

export function isSessionReadyState(state: SessionDomState): boolean {
  return state.hasReadyIndicator && state.hasVisibleSidebarRow && !state.hasLoginIndicator;
}

async function getSessionDomState(page: Page): Promise<SessionDomState> {
  const hasVisibleMatch = async (selectors: readonly string[]): Promise<boolean> => {
    for (const selector of selectors) {
      const locator = page.locator(selector);
      const count = await locator.count();

      for (let index = 0; index < count; index += 1) {
        const candidate = locator.nth(index);

        if (await candidate.isVisible().catch(() => false)) {
          return true;
        }
      }
    }

    return false;
  };

  const [hasReadyIndicator, hasVisibleSidebarRow, hasLoginIndicator] = await Promise.all([
    hasVisibleMatch(whatsappSelectors.readyIndicators),
    hasVisibleMatch(whatsappSelectors.sidebarRows),
    hasVisibleMatch(whatsappSelectors.loginIndicators),
  ]);

  return {
    hasReadyIndicator,
    hasVisibleSidebarRow,
    hasLoginIndicator,
  };
}

export async function launchSession(contextConfig: TriageContext, logger: LoggerLike): Promise<{ context: BrowserContext; page: Page }> {
  const context = await chromium.launchPersistentContext(contextConfig.paths.authProfileDir, {
    headless: contextConfig.appConfig.headless,
    viewport: { width: 1440, height: 960 },
    args: ["--disable-notifications"],
  });

  await installContextGuards(context, contextConfig.appConfig, logger);

  const page = context.pages()[0] ?? (await context.newPage());
  attachPageGuards(page, contextConfig.appConfig, logger);
  await page.goto(contextConfig.appConfig.baseUrl, { waitUntil: "domcontentloaded" });

  return { context, page };
}

export async function isSessionActive(page: Page): Promise<boolean> {
  return isSessionReadyState(await getSessionDomState(page));
}

export async function waitForSessionReady(page: Page, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await isSessionActive(page)) {
      return true;
    }

    await page.waitForTimeout(SESSION_POLL_INTERVAL_MS);
  }

  return false;
}

export async function ensureSessionActive(contextConfig: TriageContext, page: Page): Promise<void> {
  if (await waitForSessionReady(page, contextConfig.appConfig.sessionReadyTimeoutMs ?? DEFAULT_SESSION_READY_TIMEOUT_MS)) {
    return;
  }

  const artifacts = await captureFailureArtifacts(
    page,
    contextConfig.appConfig,
    contextConfig.paths.screenshotsDir,
    contextConfig.paths.htmlSnapshotsDir,
    "session-missing",
  );

  throw new Error(
    `WhatsApp Web session is not active. Run "npm run login" first. Artifacts: ${artifacts.screenshotPath}, ${artifacts.htmlPath}`,
  );
}
