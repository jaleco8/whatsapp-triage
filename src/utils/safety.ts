import { writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

import type { BrowserContext, Page, Route } from "playwright";

import type { AppConfig } from "../types.js";

import { formatRunId } from "./dates.js";

export interface LoggerLike {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

function tryGetHost(value: string): string | undefined {
  try {
    return new URL(value).host;
  } catch {
    return undefined;
  }
}

export function assertAllowedUrl(url: string, allowedHost: string): void {
  const host = tryGetHost(url);

  if (host && host !== allowedHost) {
    throw new Error(`Blocked navigation to unexpected host: ${url}`);
  }
}

export async function installContextGuards(
  context: BrowserContext,
  appConfig: AppConfig,
  logger: LoggerLike,
): Promise<void> {
  await context.route("**/*", async (route: Route) => {
    const request = route.request();
    const host = tryGetHost(request.url());

    if (request.resourceType() === "document" && host && host !== appConfig.allowedHost) {
      logger.warn(`Blocked document navigation to ${request.url()}`);
      await route.abort();
      return;
    }

    await route.continue();
  });

  context.on("page", (page) => {
    if (page.url() && page.url() !== "about:blank") {
      try {
        assertAllowedUrl(page.url(), appConfig.allowedHost);
      } catch (error) {
        logger.warn(`Closing unexpected page: ${page.url()}`);
        void page.close().catch(() => undefined);
      }
    }

    page.on("download", (download) => {
      logger.warn(`Cancelling download ${download.suggestedFilename()}`);
      void download.cancel().catch(() => undefined);
    });
  });
}

export function attachPageGuards(page: Page, appConfig: AppConfig, logger: LoggerLike): void {
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) {
      try {
        assertAllowedUrl(frame.url(), appConfig.allowedHost);
      } catch (error) {
        logger.error(error instanceof Error ? error.message : String(error));
      }
    }
  });
}

export async function captureFailureArtifacts(
  page: Page,
  appConfig: AppConfig,
  screenshotsDir: string,
  htmlSnapshotsDir: string,
  prefix: string,
): Promise<{ screenshotPath: string; htmlPath: string }> {
  const timestamp = formatRunId(new Date());
  const safePrefix = prefix.replace(/[^a-z0-9_-]+/gi, "-").toLowerCase();
  const screenshotPath = join(screenshotsDir, `${safePrefix}-${timestamp}.png`);
  const htmlPath = join(htmlSnapshotsDir, `${safePrefix}-${timestamp}.html`);

  await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => undefined);
  const content = await page.content().catch(() => "<html></html>");
  await writeFile(htmlPath, content, "utf8");

  return {
    screenshotPath,
    htmlPath,
  };
}

export function describeArtifactPaths(paths: { screenshotPath: string; htmlPath: string }): string {
  return `Artifacts: ${basename(paths.screenshotPath)}, ${basename(paths.htmlPath)}`;
}
