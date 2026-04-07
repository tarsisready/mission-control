import { NextResponse } from "next/server";
import { execSync } from "child_process";
import { readConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = readConfig();

  try {
    const raw = execSync("tmux list-sessions -F '#{session_name}'", {
      encoding: "utf-8",
      timeout: 5000,
    }).trim();

    const allSessions = raw ? raw.split("\n") : [];

    // Filter to whitelist if configured
    const sessions = config.sessions
      ? allSessions.filter((s) => config.sessions!.includes(s))
      : allSessions;

    return NextResponse.json({
      sessions: sessions.map((name) => ({ name, online: true })),
      title: config.title || "Mission Control",
      pollInterval: config.pollInterval || 5000,
    });
  } catch {
    // tmux not running
    return NextResponse.json({
      sessions: [],
      title: config.title || "Mission Control",
      pollInterval: config.pollInterval || 5000,
    });
  }
}
