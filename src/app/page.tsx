"use client";

import { useState, useEffect, useRef, useCallback } from "react";

type Session = { name: string; online: boolean };

// ─── XtermMonitor ───────────────────────────────────────────────────────────

function XtermMonitor({
  content,
  onColsChange,
}: {
  content: string | null;
  onColsChange?: (cols: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<unknown>(null);
  const onColsChangeRef = useRef(onColsChange);
  onColsChangeRef.current = onColsChange;
  const lastColsRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined" || !containerRef.current) return;

    let disposed = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let term: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let resizeObserver: ResizeObserver;

    (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import("@xterm/xterm"),
        import("@xterm/addon-fit"),
      ]);
      // @ts-expect-error — CSS import handled by bundler
      await import("@xterm/xterm/css/xterm.css");

      if (disposed || !containerRef.current) return;

      term = new Terminal({
        fontSize: 9,
        fontFamily: "Menlo, monospace",
        theme: {
          background: "#080b12",
          foreground: "#38f0ff",
          cursor: "transparent",
          selectionBackground: "#38f0ff30",
        },
        scrollback: 1000,
        disableStdin: true,
        cursorBlink: false,
        cursorStyle: "bar",
        cursorInactiveStyle: "none",
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(containerRef.current);
      fitAddon.fit();
      if (term.cols !== lastColsRef.current) {
        lastColsRef.current = term.cols;
        onColsChangeRef.current?.(term.cols);
      }

      termRef.current = term;

      resizeObserver = new ResizeObserver(() => {
        fitAddon.fit();
        if (term.cols !== lastColsRef.current) {
          lastColsRef.current = term.cols;
          onColsChangeRef.current?.(term.cols);
        }
      });
      resizeObserver.observe(containerRef.current);
    })();

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      term?.dispose();
    };
  }, []);

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const term = termRef.current as any;
    if (!term || content == null) return;

    // Preserve scroll position
    const buf = term.buffer.active;
    const linesFromBottom = buf.baseY - buf.viewportY;

    term.reset();
    term.write(content.replace(/\n/g, "\r\n"), () => {
      if (linesFromBottom === 0) {
        term.scrollToBottom();
      } else {
        const newBaseY = term.buffer.active.baseY;
        term.scrollToLine(Math.max(0, newBaseY - linesFromBottom));
      }
    });
  }, [content]);

  return <div ref={containerRef} className="h-full w-full pl-2" />;
}

// ─── Main Page ──────────────────────────────────────────────────────────────

export default function MissionControlPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [title, setTitle] = useState("Mission Control");
  const [pollInterval, setPollInterval] = useState(5000);
  const [terminals, setTerminals] = useState<Record<string, string | null>>({});
  const [focusedSession, setFocusedSession] = useState<string | null>(null);
  const [gridCols, setGridCols] = useState(80);
  const [focusCols, setFocusCols] = useState(80);
  const gridIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const focusIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch session list
  useEffect(() => {
    fetch("/api/sessions")
      .then((res) => res.json())
      .then((data) => {
        setSessions(data.sessions || []);
        setTitle(data.title || "Mission Control");
        setPollInterval(data.pollInterval || 5000);
      })
      .catch(() => {});
  }, []);

  // Grid polling — all sessions
  const fetchAllTerminals = useCallback(() => {
    sessions.forEach((s) => {
      fetch(`/api/tmux?session=${encodeURIComponent(s.name)}&cols=${gridCols}`)
        .then((res) => res.json())
        .then((data) => {
          setTerminals((prev) => ({ ...prev, [s.name]: data.content }));
        })
        .catch(() => {
          setTerminals((prev) => ({ ...prev, [s.name]: null }));
        });
    });
  }, [sessions, gridCols]);

  useEffect(() => {
    if (gridIntervalRef.current) {
      clearInterval(gridIntervalRef.current);
      gridIntervalRef.current = null;
    }
    if (focusedSession === null && sessions.length > 0) {
      fetchAllTerminals();
      gridIntervalRef.current = setInterval(fetchAllTerminals, pollInterval);
    }
    return () => {
      if (gridIntervalRef.current) {
        clearInterval(gridIntervalRef.current);
        gridIntervalRef.current = null;
      }
    };
  }, [focusedSession, sessions, fetchAllTerminals, pollInterval]);

  // Focus polling — single session
  const fetchFocusTerminal = useCallback(() => {
    if (!focusedSession) return;
    fetch(`/api/tmux?session=${encodeURIComponent(focusedSession)}&cols=${focusCols}`)
      .then((res) => res.json())
      .then((data) => {
        setTerminals((prev) => ({ ...prev, [focusedSession]: data.content }));
      })
      .catch(() => {
        setTerminals((prev) => ({ ...prev, [focusedSession]: null }));
      });
  }, [focusedSession, focusCols]);

  useEffect(() => {
    if (focusIntervalRef.current) {
      clearInterval(focusIntervalRef.current);
      focusIntervalRef.current = null;
    }
    if (focusedSession) {
      fetchFocusTerminal();
      focusIntervalRef.current = setInterval(fetchFocusTerminal, pollInterval);
    }
    return () => {
      if (focusIntervalRef.current) {
        clearInterval(focusIntervalRef.current);
        focusIntervalRef.current = null;
      }
    };
  }, [focusedSession, fetchFocusTerminal, pollInterval]);

  // Keyboard: Escape to go back to grid
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocusedSession(null);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const activeCount = sessions.length;

  // ─── Focus View ───────────────────────────────────────────────────────

  if (focusedSession) {
    const content = terminals[focusedSession];
    return (
      <div className="min-h-screen flex flex-col">
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--panel-border)] bg-[var(--panel-bg)]">
          <button
            onClick={() => setFocusedSession(null)}
            className="mc-btn px-3 py-1.5 rounded text-[10px] font-bold tracking-wider"
          >
            GRID VIEW
          </button>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-[var(--cyan)] mc-led-online" />
            <span className="text-sm font-bold tracking-wider uppercase glow-cyan">
              {focusedSession}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <span className="mc-rec flex items-center gap-1">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500" />
              <span className="text-[8px] font-mono text-red-400 tracking-wider">REC</span>
            </span>
          </div>
        </div>

        {/* Terminal */}
        <div className="flex-1 bg-[#080b12]">
          {content != null ? (
            <XtermMonitor content={content} onColsChange={setFocusCols} />
          ) : (
            <div className="flex items-center justify-center h-full mc-offline-static">
              <span className="text-sm font-mono text-[#2a3a4a] tracking-widest relative z-[4]">
                SESSION OFFLINE
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ─── Grid View ────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex flex-col">
      <div className="mc-panel mx-4 mt-4 mb-4 flex flex-col flex-1">
        {/* Header accent */}
        <div className="mc-header-accent" />

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[var(--panel-border)]">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-5 w-5 text-[var(--cyan)]"
          >
            <path d="M15.5 2A1.5 1.5 0 0014 3.5v13a1.5 1.5 0 001.5 1.5h1a1.5 1.5 0 001.5-1.5v-13A1.5 1.5 0 0016.5 2h-1zM9.5 6A1.5 1.5 0 008 7.5v9A1.5 1.5 0 009.5 18h1a1.5 1.5 0 001.5-1.5v-9A1.5 1.5 0 0010.5 6h-1zM3.5 10A1.5 1.5 0 002 11.5v5A1.5 1.5 0 003.5 18h1A1.5 1.5 0 006 16.5v-5A1.5 1.5 0 004.5 10h-1z" />
          </svg>
          <span className="text-base font-bold tracking-widest uppercase glow-cyan">
            {title}
          </span>
          <div className="flex items-center gap-2 ml-auto">
            {activeCount > 0 && (
              <span className="mc-live flex items-center gap-1.5 text-[10px] font-mono text-[var(--cyan)]">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--cyan)]" />
                LIVE
              </span>
            )}
            <span className="text-[10px] text-[#4a5a6a] font-mono">
              {activeCount} {activeCount === 1 ? "SESSION" : "SESSIONS"}
            </span>
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 py-20">
              <span className="text-sm font-mono text-[#2a3a4a] tracking-widest">
                NO TMUX SESSIONS DETECTED
              </span>
              <span className="text-xs text-[#1a2a3a]">
                Start a tmux session and refresh, or configure sessions in mission-control.config.json
              </span>
            </div>
          ) : (
            <div className="mc-grid">
              {sessions.map((session, idx) => {
                const content = terminals[session.name];
                return (
                  <button
                    key={session.name}
                    onClick={() => setFocusedSession(session.name)}
                    className="mc-monitor text-left rounded-lg border overflow-hidden border-[var(--cyan-dim)] bg-[var(--panel-bg)]"
                  >
                    {/* Monitor bezel */}
                    <div className="flex items-center gap-2 px-3 py-2 border-b border-[var(--panel-border)] bg-[#050810] shadow-[inset_0_-1px_3px_rgba(0,0,0,0.4)]">
                      <div className="h-2 w-2 rounded-full shrink-0 bg-[var(--cyan)] mc-led-online" />
                      <span className="text-[10px] font-bold tracking-wider uppercase text-[var(--cyan)]">
                        {session.name}
                      </span>
                      <div className="flex items-center gap-2 ml-auto">
                        <span className="mc-rec flex items-center gap-1">
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500" />
                          <span className="text-[8px] font-mono text-red-400 tracking-wider">
                            REC
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Monitor body */}
                    <div className="mc-monitor-body h-[280px] bg-[#080b12] overflow-hidden relative">
                      <div className="mc-scanlines" />
                      <div className="mc-vignette" />
                      {content != null ? (
                        <div className="h-full w-full relative z-[4]">
                          <XtermMonitor
                            content={content}
                            onColsChange={idx === 0 ? setGridCols : undefined}
                          />
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center h-full mc-offline-static">
                          <span className="text-[11px] font-mono text-[#2a3a4a] tracking-[0.3em] relative z-[4]">
                            SESSION OFFLINE
                          </span>
                          <div className="mt-2 flex gap-1 relative z-[4]">
                            {[0, 1, 2].map((i) => (
                              <div
                                key={i}
                                className="h-0.5 w-4 bg-[#1a2a3a] rounded"
                                style={{ opacity: 0.3 + i * 0.15 }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                      {/* Expand hint */}
                      <div className="mc-expand-hint absolute bottom-2 right-2 z-[5] flex items-center gap-1 bg-[#0a0f18cc] rounded px-1.5 py-0.5 border border-[var(--panel-border)]">
                        <span className="text-[8px] font-mono text-[var(--cyan)] tracking-wider">
                          OPEN
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
