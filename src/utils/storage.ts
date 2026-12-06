import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';

function filePath(name: string): string {
  return path.join(config.dataDir, `${name}.json`);
}

export function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(filePath(name), 'utf8')) as T;
  } catch {
    return structuredClone(fallback);
  }
}

// Atomic write via temp file + rename to prevent corruption on unexpected shutdown.
export function writeJson(name: string, data: unknown): void {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const target = filePath(name);
  const temp = `${target}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2));
  fs.renameSync(temp, target);
}
