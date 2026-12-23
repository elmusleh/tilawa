#!/usr/bin/env bash
# Interactive CLI to start, stop, monitor, and open the local Tilawa web app.
# Works from any working directory: run `./cli.sh` for the interactive menu,
# or pass a command directly (`./cli.sh start`, `./cli.sh stop`, `./cli.sh status`, etc.).

set -euo pipefail

SCRIPT_PATH="${BASH_SOURCE[0]}"
while [[ -L "$SCRIPT_PATH" ]]; do
  SCRIPT_DIR="$(cd -P "$(dirname "$SCRIPT_PATH")" && pwd)"
  SCRIPT_PATH="$(readlink "$SCRIPT_PATH")"
  [[ "$SCRIPT_PATH" != /* ]] && SCRIPT_PATH="$SCRIPT_DIR/$SCRIPT_PATH"
done
REPO_DIR="$(cd -P "$(dirname "$SCRIPT_PATH")" && pwd)"
CORE_DIR="$REPO_DIR/packages/tilawa-core"
FRONTEND_DIR="$REPO_DIR/web/frontend"

PORT="${TILAWA_PORT:-5173}"
HOST="${TILAWA_HOST:-localhost}"
STATE_DIR="${XDG_RUNTIME_DIR:-/tmp}/tilawa-cli"
mkdir -p "$STATE_DIR"
PID_FILE="$STATE_DIR/tilawa-${PORT}.pid"
MODE_FILE="$STATE_DIR/tilawa-${PORT}.mode"
LOG_FILE="$STATE_DIR/tilawa-${PORT}.log"

# Colors (disabled automatically when not writing to a terminal)
if [[ -t 1 ]]; then
  C_RESET=$'\033[0m'
  C_BOLD=$'\033[1m'
  C_DIM=$'\033[2m'
  C_GREEN=$'\033[32m'
  C_YELLOW=$'\033[33m'
  C_RED=$'\033[31m'
  C_CYAN=$'\033[36m'
else
  C_RESET="" C_BOLD="" C_DIM="" C_GREEN="" C_YELLOW="" C_RED="" C_CYAN=""
fi

url_en() { printf "http://%s:%s/" "$HOST" "$PORT"; }
url_ar() { printf "http://%s:%s/ar/" "$HOST" "$PORT"; }

info()  { printf "%s%s%s\n" "$C_CYAN" "$*" "$C_RESET"; }
ok()    { printf "%s%s%s\n" "$C_GREEN" "$*" "$C_RESET"; }
warn()  { printf "%s%s%s\n" "$C_YELLOW" "$*" "$C_RESET"; }
err()   { printf "%s%s%s\n" "$C_RED" "$*" "$C_RESET" >&2; }

read_pid() {
  [[ -f "$PID_FILE" ]] || return 1
  local pid
  pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null || return 1
  printf "%s" "$pid"
}

port_responding() {
  curl -fsS --max-time 1 "http://${HOST}:${PORT}/" >/dev/null 2>&1
}

find_external_tilawa_pids() {
  # Match Vite/Node processes running strictly inside this repo's web/frontend directory.
  local p cwd cmd
  for p in /proc/[0-9]*; do
    p="${p##*/}"
    [[ -r "/proc/$p/cwd" && -r "/proc/$p/cmdline" ]] || continue
    cwd="$(readlink "/proc/$p/cwd" 2>/dev/null || true)"
    [[ "$cwd" == "$FRONTEND_DIR" ]] || continue
    cmd="$(tr '\0' ' ' < "/proc/$p/cmdline" 2>/dev/null || true)"
    if [[ "$cmd" == *vite* ]]; then
      printf "%s\n" "$p"
    fi
  done
}

is_running() {
  if read_pid >/dev/null 2>&1; then
    return 0
  fi
  port_responding
}

ensure_prereqs() {
  if ! command -v npm >/dev/null 2>&1; then
    err "npm is not installed or not in PATH."
    return 1
  fi
  if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
    warn "Frontend dependencies not found. Run 'Setup / prepare assets' first."
    return 1
  fi
  if [[ ! -d "$FRONTEND_DIR/dist/v3" ]]; then
    warn "Model assets ($FRONTEND_DIR/dist/v3) not found. Recitation needs v3 assets (run Setup)."
  fi
  return 0
}

open_browser() {
  local target="${1:-$(url_en)}"
  if command -v xdg-open >/dev/null 2>&1; then
    nohup xdg-open "$target" >/dev/null 2>&1 &
    ok "Opened $target in your browser."
  else
    info "Open this URL in your browser: $target"
  fi
}

cmd_status() {
  local pid mode=""
  if pid="$(read_pid 2>/dev/null)"; then
    mode="$(cat "$MODE_FILE" 2>/dev/null || echo "normal")"
    if [[ "$mode" == "awake" ]]; then
      ok "● Running (PID $pid · keep-awake ON)"
    else
      ok "● Running (PID $pid · normal sleep)"
    fi
    printf "  English: %s\n  Arabic:  %s\n  Logs:    %s\n" "$(url_en)" "$(url_ar)" "$LOG_FILE"
    return 0
  fi
  rm -f "$PID_FILE" "$MODE_FILE"
  if port_responding; then
    warn "● Running externally on $(url_en) (started outside cli.sh)"
    return 0
  fi
  printf "%s○ Stopped%s\n" "$C_DIM" "$C_RESET"
  return 1
}

cmd_start() {
  local awake=1
  local auto_open=1
  local foreground=0

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --awake) awake=1 ;;
      --no-awake|--normal) awake=0 ;;
      --open) auto_open=1 ;;
      --no-open) auto_open=0 ;;
      --fg|--foreground) foreground=1 ;;
      *) err "Unknown start option: $1"; return 1 ;;
    esac
    shift
  done

  ensure_prereqs || return 1

  if is_running; then
    warn "Tilawa is already running at $(url_en)."
    [[ "$auto_open" -eq 1 ]] && open_browser "$(url_en)"
    return 0
  fi

  local use_inhibit=0
  if [[ "$awake" -eq 1 ]]; then
    if command -v systemd-inhibit >/dev/null 2>&1; then
      use_inhibit=1
    else
      warn "systemd-inhibit not found; starting normally (browser Awake lock still works)."
    fi
  fi

  if [[ "$foreground" -eq 1 ]]; then
    info "Starting Tilawa in foreground on $(url_en) (press Ctrl+C to stop)..."
    cd "$FRONTEND_DIR"
    if [[ "$use_inhibit" -eq 1 ]]; then
      exec systemd-inhibit --what=idle:sleep --why="Reading Quran on Tilawa" npx vite --port "$PORT" --strictPort
    else
      exec npx vite --port "$PORT" --strictPort
    fi
  fi

  : > "$LOG_FILE"
  if [[ "$use_inhibit" -eq 1 ]]; then
    (
      cd "$FRONTEND_DIR"
      setsid systemd-inhibit --what=idle:sleep --why="Reading Quran on Tilawa" \
        npx vite --port "$PORT" --strictPort >"$LOG_FILE" 2>&1 </dev/null &
      printf "%s" "$!" > "$PID_FILE"
    )
    printf "awake" > "$MODE_FILE"
  else
    (
      cd "$FRONTEND_DIR"
      setsid npx vite --port "$PORT" --strictPort >"$LOG_FILE" 2>&1 </dev/null &
      printf "%s" "$!" > "$PID_FILE"
    )
    printf "normal" > "$MODE_FILE"
  fi

  local pid
  pid="$(cat "$PID_FILE")"
  info "Starting Tilawa (PID $pid)..."

  local i
  for i in $(seq 1 40); do
    if ! kill -0 "$pid" 2>/dev/null; then
      err "Tilawa failed to start. Recent logs:"
      tail -n 25 "$LOG_FILE" >&2 || true
      rm -f "$PID_FILE" "$MODE_FILE"
      return 1
    fi
    if port_responding; then
      if [[ "$use_inhibit" -eq 1 ]]; then
        ok "Tilawa is ready at $(url_en) (laptop sleep/lock inhibited while running)."
      else
        ok "Tilawa is ready at $(url_en)"
      fi
      [[ "$auto_open" -eq 1 ]] && open_browser "$(url_en)"
      return 0
    fi
    sleep 0.25
  done

  warn "Server is taking longer than expected. Check logs: $LOG_FILE"
  return 0
}

cmd_stop() {
  local pid stopped=0
  if pid="$(read_pid 2>/dev/null)"; then
    info "Stopping Tilawa (PID $pid)..."
    # Kill the whole process group (systemd-inhibit + vite + child workers).
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    local i
    for i in $(seq 1 20); do
      if ! kill -0 "$pid" 2>/dev/null; then
        break
      fi
      sleep 0.15
    done
    if kill -0 "$pid" 2>/dev/null; then
      kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
    fi
    stopped=1
  fi
  rm -f "$PID_FILE" "$MODE_FILE"

  # Also stop any stray Vite process started manually from this repo's web/frontend.
  local ext_pids
  ext_pids="$(find_external_tilawa_pids || true)"
  if [[ -n "$ext_pids" ]]; then
    info "Stopping Tilawa Vite process(es) started outside cli.sh..."
    while read -r ep; do
      [[ -n "$ep" ]] && kill -TERM "$ep" 2>/dev/null || true
    done <<< "$ext_pids"
    sleep 0.4
    stopped=1
  fi

  if [[ "$stopped" -eq 1 ]]; then
    ok "Tilawa stopped (normal laptop sleep restored)."
  elif port_responding; then
    warn "Another service is still listening on port $PORT (not owned by Tilawa)."
    return 1
  else
    info "Tilawa is already stopped."
  fi
}

cmd_restart() {
  local mode="awake"
  [[ -f "$MODE_FILE" ]] && mode="$(cat "$MODE_FILE" 2>/dev/null || echo "awake")"
  cmd_stop || true
  if [[ "$mode" == "normal" ]]; then
    cmd_start --normal "$@"
  else
    cmd_start --awake "$@"
  fi
}

cmd_logs() {
  if [[ ! -f "$LOG_FILE" ]]; then
    info "No log file yet ($LOG_FILE)."
    return 0
  fi
  printf "%s--- Last 40 lines of %s ---%s\n" "$C_DIM" "$LOG_FILE" "$C_RESET"
  tail -n 40 "$LOG_FILE"
}

cmd_setup() {
  info "1/3 Building @tilawa/core..."
  (cd "$CORE_DIR" && npm ci && npm run build)
  info "2/3 Installing web frontend dependencies..."
  (cd "$FRONTEND_DIR" && npm ci)
  info "3/3 Preparing v3 models & WASM assets..."
  (cd "$FRONTEND_DIR" && npm run assets:v3 -- --models-url https://tilawa.dev/v3)
  ok "Setup complete!"
}

cmd_help() {
  cat <<EOF
${C_BOLD}Tilawa Local CLI${C_RESET} (${REPO_DIR})

Usage:
  ./cli.sh                          Open interactive menu
  ./cli.sh start [options]          Start Tilawa in background (default: keep-awake ON)
    --awake                         Prevent laptop sleep/lock while running (default)
    --normal                        Allow normal laptop sleep
    --no-open                       Do not auto-open the browser
    --fg                            Run in foreground (stop with Ctrl+C)
  ./cli.sh stop                     Stop Tilawa cleanly
  ./cli.sh restart                  Restart Tilawa
  ./cli.sh status                   Show running status and URLs
  ./cli.sh open [ar]                Open Tilawa in your browser (pass 'ar' for Arabic)
  ./cli.sh logs                     Show recent server logs
  ./cli.sh setup                    Install dependencies & fetch v3 models

Environment overrides:
  TILAWA_PORT=5173   (current: $PORT)
  TILAWA_HOST=localhost
EOF
}

pause_enter() {
  [[ -t 0 ]] || return 0
  printf "\n%sPress Enter to continue...%s" "$C_DIM" "$C_RESET"
  read -r _ || true
}

interactive_menu() {
  while true; do
    printf "\n%s========================================%s\n" "$C_BOLD" "$C_RESET"
    printf "%s  Tilawa — Local Quran Reader Control%s\n" "$C_BOLD" "$C_RESET"
    printf "%s========================================%s\n" "$C_BOLD" "$C_RESET"
    cmd_status || true
    printf "\n"
    printf "  %s1)%s Start Tilawa %s(keep laptop awake + open browser)%s\n" "$C_BOLD" "$C_RESET" "$C_DIM" "$C_RESET"
    printf "  %s2)%s Start Tilawa %s(normal sleep)%s\n" "$C_BOLD" "$C_RESET" "$C_DIM" "$C_RESET"
    printf "  %s3)%s Stop Tilawa\n" "$C_BOLD" "$C_RESET"
    printf "  %s4)%s Restart Tilawa\n" "$C_BOLD" "$C_RESET"
    printf "  %s5)%s Open in browser (English)\n" "$C_BOLD" "$C_RESET"
    printf "  %s6)%s Open in browser (Arabic / العربية)\n" "$C_BOLD" "$C_RESET"
    printf "  %s7)%s View server logs\n" "$C_BOLD" "$C_RESET"
    printf "  %s8)%s Setup / update dependencies & v3 models\n" "$C_BOLD" "$C_RESET"
    printf "  %s0)%s Exit menu\n" "$C_BOLD" "$C_RESET"
    printf "\nChoose an option [0-8]: "

    local choice
    if ! read -r choice; then
      printf "\n"
      break
    fi
    printf "\n"

    case "$choice" in
      1) cmd_start --awake --open || true; pause_enter ;;
      2) cmd_start --normal --open || true; pause_enter ;;
      3) cmd_stop || true; pause_enter ;;
      4) cmd_restart --no-open || true; pause_enter ;;
      5)
        if ! is_running; then
          warn "Tilawa is not running yet. Starting it first..."
          cmd_start --awake --open || true
        else
          open_browser "$(url_en)"
        fi
        pause_enter
        ;;
      6)
        if ! is_running; then
          warn "Tilawa is not running yet. Starting it first..."
          cmd_start --awake --no-open || true
        fi
        is_running && open_browser "$(url_ar)"
        pause_enter
        ;;
      7) cmd_logs || true; pause_enter ;;
      8) cmd_setup || true; pause_enter ;;
      0|q|Q|exit)
        if is_running; then
          info "Tilawa is still running in the background at $(url_en). Run './cli.sh stop' anytime to stop it."
        fi
        break
        ;;
      *) warn "Invalid choice: '$choice'. Please enter 0–8." ;;
    esac
  done
}

main() {
  if [[ $# -eq 0 ]]; then
    interactive_menu
    return 0
  fi

  local cmd="$1"
  shift
  case "$cmd" in
    start)   cmd_start "$@" ;;
    stop)    cmd_stop "$@" ;;
    restart) cmd_restart "$@" ;;
    status)  cmd_status "$@" ;;
    open)
      if [[ "${1:-}" == "ar" || "${1:-}" == "--ar" ]]; then
        open_browser "$(url_ar)"
      else
        open_browser "$(url_en)"
      fi
      ;;
    logs)    cmd_logs ;;
    setup)   cmd_setup ;;
    -h|--help|help) cmd_help ;;
    *)
      err "Unknown command: $cmd"
      cmd_help
      return 1
      ;;
  esac
}

main "$@"
