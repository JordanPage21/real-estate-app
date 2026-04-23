import pino, { type Logger } from "pino";

declare global {
  // eslint-disable-next-line no-var
  var __logger: Logger | undefined;
}

function buildLogger(): Logger {
  const isDev = process.env.NODE_ENV !== "production";
  return pino({
    level: process.env.LOG_LEVEL ?? (isDev ? "debug" : "info"),
    base: { env: process.env.NODE_ENV },
    ...(isDev
      ? {
          transport: {
            target: "pino-pretty",
            options: { colorize: true, translateTime: "HH:MM:ss.l", ignore: "pid,hostname,env" },
          },
        }
      : {}),
  });
}

export const logger: Logger = globalThis.__logger ?? buildLogger();
if (process.env.NODE_ENV !== "production") globalThis.__logger = logger;
