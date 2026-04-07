# Mission Control

Live tmux session monitor in your browser. Watch multiple terminal sessions in a real-time grid — useful for monitoring Claude Code agents, background jobs, or any tmux sessions.

![Grid View](https://img.shields.io/badge/view-grid-38f0ff) ![Focus View](https://img.shields.io/badge/view-focus-38f0ff)

## Quick Start

```bash
git clone https://github.com/tarsisready/mission-control.git
cd mission-control
npm install
npm run dev
```

Open [http://localhost:3100](http://localhost:3100). All active tmux sessions are detected automatically.

## Configuration

Optionally create `mission-control.config.json` in the project root:

```json
{
  "sessions": ["AGENT-1", "AGENT-2", "AGENT-3"],
  "port": 3100,
  "pollInterval": 5000,
  "title": "My Agents"
}
```

| Field | Default | Description |
|-------|---------|-------------|
| `sessions` | all detected | Whitelist of tmux session names to show |
| `port` | 3100 | Server port |
| `pollInterval` | 5000 | Terminal refresh interval in ms |
| `title` | "Mission Control" | Page title |

If `sessions` is omitted, all running tmux sessions are displayed.

## Features

- **Auto-detection** — discovers all tmux sessions, no config needed
- **Live terminals** — xterm.js with full ANSI color support, 5s polling
- **Smart scroll** — preserves your scroll position during updates
- **Grid + Focus views** — click any terminal to expand full-screen, Esc to go back
- **Dynamic resize** — terminal width matches browser window
- **CRT aesthetic** — scanlines, vignette, monitor bezels, status LEDs

## How It Works

Two API endpoints:

- `GET /api/sessions` — lists available tmux sessions
- `GET /api/tmux?session=NAME&cols=80` — captures terminal content via `tmux capture-pane`

The frontend polls these endpoints and renders output using xterm.js.

## Requirements

- Node.js 18+
- tmux running on the same machine
- Active tmux sessions to monitor

## License

MIT
