import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface MissionControlConfig {
  sessions?: string[];
  port?: number;
  pollInterval?: number;
  title?: string;
}

export function readConfig(): MissionControlConfig {
  try {
    const raw = readFileSync(
      join(process.cwd(), "mission-control.config.json"),
      "utf-8"
    );
    return JSON.parse(raw);
  } catch {
    return {};
  }
}
