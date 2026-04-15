import type { Locator, Page } from "playwright";

export const whatsappSelectors = {
  sidebarRoots: [
    "div[aria-label='Chat list']",
    "[data-testid='chat-list']",
    "#pane-side",
    "div[role='grid']",
  ],
  sidebarRows: [
    "#pane-side div[role='listitem']",
    "#pane-side [data-testid='cell-frame-container']",
    "#pane-side div[data-id]",
    "div[role='row'] > div[role='gridcell'][tabindex='0']",
  ],
  mainPanels: [
    "#main",
    "[data-testid='conversation-panel-wrapper']",
  ],
  messageRows: [
    "#main [data-testid='msg-container']",
    "#main [data-testid='message-in']",
    "#main [data-testid='message-out']",
    "#main div[data-id]",
  ],
  loginIndicators: [
    "canvas[aria-label*='Scan']",
    "[data-ref]",
    "div[data-testid='qrcode']",
  ],
  readyIndicators: [
    "#pane-side",
    "div[aria-label='Chat list']",
    "[data-testid='chat-list']",
    "div[role='grid']",
  ],
} as const;

type QueryScope = Page | Locator;

export async function resolveFirstLocator(
  scope: QueryScope,
  selectors: readonly string[],
): Promise<Locator | null> {
  for (const selector of selectors) {
    const locator = scope.locator(selector);
    const count = await locator.count();

    if (count > 0) {
      return locator;
    }
  }

  return null;
}

export async function requireLocator(
  scope: QueryScope,
  selectors: readonly string[],
  label: string,
): Promise<Locator> {
  const locator = await resolveFirstLocator(scope, selectors);

  if (!locator) {
    throw new Error(`Unable to find selector group for ${label}`);
  }

  return locator;
}
