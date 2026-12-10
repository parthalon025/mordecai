// The program's log: one JSON line per entry with allowlisted fields only (time, event, operation key, status,
// code, duration). Never a URL, query, header, parameter, body, token, cache content, proxy credential or launch
// code: anything that doesn't fit a field's shape is dropped, so a caller cannot leak a value through it
// (docs/specs/local-route.md, threat 8). The file rotates at 1 MB and keeps one older file.
import fs from "node:fs";

export interface LogEntry {
  /** A short event name: "op", "shell", "fullProfilesRefused". */
  event: string;
  /** "<tableName>.<operationName>". */
  op?: string;
  status?: number;
  code?: string;
  /** Duration in milliseconds. */
  ms?: number;
}

export interface Log {
  write(entry: LogEntry): void;
}

export const LOG_MAX_BYTES = 1024 * 1024;

const NAME = /^[A-Za-z][A-Za-z0-9]{0,47}$/;
const OP_KEY = /^[A-Za-z0-9_]{1,64}\.[A-Za-z0-9_]{1,64}$/;

/** The line written for an entry: only the allowlisted fields, each only when it has its expected shape. */
export function logLine(entry: LogEntry, time: number): string {
  const line: Record<string, string | number> = { time: new Date(time).toISOString(), event: NAME.test(entry.event) ? entry.event : "unnamed" };
  if (typeof entry.op === "string" && OP_KEY.test(entry.op)) line.op = entry.op;
  if (Number.isInteger(entry.status) && entry.status! >= 100 && entry.status! <= 599) line.status = entry.status!;
  if (typeof entry.code === "string" && NAME.test(entry.code)) line.code = entry.code;
  if (typeof entry.ms === "number" && Number.isFinite(entry.ms) && entry.ms >= 0) line.ms = Math.round(entry.ms);
  return JSON.stringify(line);
}

/** Appends to `file` (program.log in the data folder); at `maxBytes` the file becomes `<file>.1`. A failed write is ignored. */
export function createFileLog(opts: { file: string; now(): number; maxBytes?: number }): Log {
  const max = opts.maxBytes ?? LOG_MAX_BYTES;
  return {
    write(entry) {
      try {
        let size = 0;
        try {
          size = fs.statSync(opts.file).size;
        } catch {
          size = 0;
        }
        if (size >= max) fs.renameSync(opts.file, `${opts.file}.1`);
        fs.appendFileSync(opts.file, `${logLine(entry, opts.now())}\n`);
      } catch {
        // A log that can't be written never stops the program.
      }
    },
  };
}
