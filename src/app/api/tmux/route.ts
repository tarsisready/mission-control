import { NextRequest, NextResponse } from "next/server";
import { execSync } from "child_process";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = request.nextUrl.searchParams.get("session") || "";
  const cols = Math.max(
    20,
    Math.min(
      300,
      parseInt(request.nextUrl.searchParams.get("cols") || "80", 10) || 80
    )
  );

  if (!session) {
    return NextResponse.json({ content: null, session, error: "Missing session parameter" });
  }

  try {
    // Only resize when width actually changed — avoids SIGWINCH on every poll
    try {
      const currentWidth = parseInt(
        execSync(`tmux display-message -t ${session} -p '#{window_width}'`, {
          encoding: "utf-8",
          timeout: 5000,
        }).trim(),
        10
      );
      if (currentWidth !== cols) {
        execSync(`tmux resize-window -t ${session} -x ${cols}`, { timeout: 5000 });
      }
    } catch {
      // ignore resize errors (e.g., minimum size constraints)
    }

    const content = execSync(
      `tmux capture-pane -t ${session} -p -e -S -500`,
      { encoding: "utf-8", timeout: 5000 }
    );

    return NextResponse.json({ content, session, cols, timestamp: new Date().toISOString() });
  } catch {
    return NextResponse.json({ content: null, session, error: "Session not found" });
  }
}
