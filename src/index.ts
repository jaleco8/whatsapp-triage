import { createLogger } from "./utils/logger.js";
import { runLogin, runTriage } from "./triage.js";

async function main(): Promise<void> {
  const command = process.argv[2];
  const logger = createLogger();

  if (command === "login") {
    await runLogin(logger);
    return;
  }

  if (command === "triage") {
    await runTriage(logger);
    return;
  }

  console.error('Usage: tsx src/index.ts <login|triage>');
  process.exitCode = 1;
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
