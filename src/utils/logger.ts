import { appendFile } from "node:fs/promises";

import { formatHumanTimestamp } from "./dates.js";

type LogLevel = "INFO" | "WARN" | "ERROR";

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export function createLogger(logPath?: string): Logger {
  async function write(level: LogLevel, message: string): Promise<void> {
    const line = `[${formatHumanTimestamp(new Date())}] [${level}] ${message}`;

    if (level === "ERROR") {
      console.error(line);
    } else if (level === "WARN") {
      console.warn(line);
    } else {
      console.log(line);
    }

    if (logPath) {
      await appendFile(logPath, `${line}\n`, "utf8").catch(() => undefined);
    }
  }

  return {
    info(message: string) {
      void write("INFO", message);
    },
    warn(message: string) {
      void write("WARN", message);
    },
    error(message: string) {
      void write("ERROR", message);
    },
  };
}
