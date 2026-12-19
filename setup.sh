#!/usr/bin/env bash
# Synapse setup for macOS and Linux: installs everything Synapse needs and builds it.
#
#   ./setup.sh                 from a copy of the repository
#   curl -fsSL https://raw.githubusercontent.com/JoasASantos/synapse/main/setup.sh | bash
#
# What it does:
#   1. Node.js: uses yours if it is new enough (>= 22.18), otherwise installs the latest stable release
#      (Homebrew on macOS if you have it, else the official build from nodejs.org into ~/.synapse/node —
#      no sudo, checksum verified).
#   2. Gets Synapse (when run outside a copy of it): git clone, or the latest release archive.
#   3. Installs the dependencies and builds the web app.
#   4. Optionally installs the Claude Code / Codex CLIs and starts Synapse.
#
# Options: --dir <path> (where to put Synapse, default ~/synapse) · --yes (no questions) · --start ·
#          --with-clis · --no-node (never install Node) · --force-node (install the latest Node anyway)
set -euo pipefail

REPO="JoasASantos/synapse"
MIN_NODE="22.18.0"
NODE_HOME="${SYNAPSE_NODE_HOME:-$HOME/.synapse/node}"
TARGET_DIR="${SYNAPSE_DIR:-$HOME/synapse}"
YES=0 START=0 CLIS=0 NO_NODE=0 FORCE_NODE=0

while [ $# -gt 0 ]; do
  case "$1" in
    --dir) TARGET_DIR="$2"; shift ;;
    --yes|-y) YES=1 ;;
    --start) START=1 ;;
    --with-clis) CLIS=1 ;;
    --no-node) NO_NODE=1 ;;
    --force-node) FORCE_NODE=1 ;;
    -h|--help) sed -n '2,19p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1 (see --help)"; exit 2 ;;
  esac
  shift
done

if [ -t 1 ]; then B=$'\033[1m'; G=$'\033[32m'; Y=$'\033[33m'; R=$'\033[31m'; D=$'\033[2m'; N=$'\033[0m'; else B= G= Y= R= D= N=; fi
step() { printf '\n%s==>%s %s\n' "$B" "$N" "$*"; }
ok()   { printf '  %s✓%s %s\n' "$G" "$N" "$*"; }
warn() { printf '  %s!%s %s\n' "$Y" "$N" "$*"; }
die()  { printf '  %s✗ %s%s\n' "$R" "$*" "$N" >&2; exit 1; }
# Questions read from the terminal even when the script itself comes from a pipe (curl | bash).
ask() {
  local q="$1" def="${2:-n}" a=""
  if [ "$YES" = 1 ]; then [ "$def" = y ]; return; fi
  if [ -r /dev/tty ]; then printf '  %s [%s] ' "$q" "$([ "$def" = y ] && echo Y/n || echo y/N)"; read -r a </dev/tty || a=""; fi
  a="${a:-$def}"
  [[ "$a" =~ ^[Yy] ]]
}
need() { command -v "$1" >/dev/null 2>&1; }

# "22.18.0" >= "22.18.0"?
version_ge() {
  local IFS=.
  local -a a=($1) b=($2)
  for i in 0 1 2; do
    local x="${a[$i]:-0}" y="${b[$i]:-0}"
    if ((10#$x > 10#$y)); then return 0; fi
    if ((10#$x < 10#$y)); then return 1; fi
  done
  return 0
}

OS="$(uname -s)"; ARCH="$(uname -m)"
case "$OS" in Darwin) PLAT=darwin ;; Linux) PLAT=linux ;; *) die "Unsupported system: $OS (use setup.bat on Windows)" ;; esac
case "$ARCH" in x86_64|amd64) CPU=x64 ;; arm64|aarch64) CPU=arm64 ;; armv7l) CPU=armv7l ;; *) die "Unsupported CPU: $ARCH" ;; esac
need curl || die "curl is required. Install it with your package manager and run this again."

printf '%sSynapse setup%s %s(%s %s)%s\n' "$B" "$N" "$D" "$PLAT" "$CPU" "$N"

# ---------------------------------------------------------------- 1. Node.js
step "Node.js"
[ -x "$NODE_HOME/bin/node" ] && export PATH="$NODE_HOME/bin:$PATH"
current=""
if need node; then current="$(node -p 'process.versions.node' 2>/dev/null || true)"; fi

install_node_tarball() {
  local base="https://nodejs.org/dist/latest" sums file ext tmp
  sums="$(curl -fsSL "$base/SHASUMS256.txt")" || die "Could not reach nodejs.org"
  ext=$([ "$PLAT" = darwin ] && echo tar.gz || echo tar.xz)
  file="$(printf '%s\n' "$sums" | awk '{print $2}' | grep -E "^node-v[0-9.]+-$PLAT-$CPU\.$ext$" | head -1)"
  [ -n "$file" ] || die "No Node.js build for $PLAT-$CPU on nodejs.org"
  echo "  Downloading $file"
  tmp="$(mktemp -d)"
  curl -fL --progress-bar "$base/$file" -o "$tmp/$file"
  # Check it against the official checksum before running anything from it.
  local want got
  want="$(printf '%s\n' "$sums" | awk -v f="$file" '$2==f{print $1}')"
  got="$( (need sha256sum && sha256sum "$tmp/$file" || shasum -a 256 "$tmp/$file") | awk '{print $1}')"
  [ "$want" = "$got" ] || die "Checksum mismatch for $file — not installing it"
  rm -rf "$NODE_HOME.new" && mkdir -p "$NODE_HOME.new"
  tar -xf "$tmp/$file" -C "$NODE_HOME.new" --strip-components=1
  rm -rf "$NODE_HOME" && mv "$NODE_HOME.new" "$NODE_HOME"
  rm -rf "$tmp"
  export PATH="$NODE_HOME/bin:$PATH"
  # Keep it on PATH for new terminals.
  [ -n "${SYNAPSE_NO_PROFILE:-}" ] && return
  local line="export PATH=\"$NODE_HOME/bin:\$PATH\"  # Synapse: Node.js"
  for rc in "$HOME/.zshrc" "$HOME/.bashrc" "$HOME/.profile"; do
    if [ -f "$rc" ] || [ "$rc" = "$HOME/.profile" ]; then grep -qF "$NODE_HOME/bin" "$rc" 2>/dev/null || printf '\n%s\n' "$line" >> "$rc"; fi
  done
}

if [ "$FORCE_NODE" = 0 ] && [ -n "$current" ] && version_ge "$current" "$MIN_NODE"; then
  ok "Node $current ($(command -v node))"
elif [ "$NO_NODE" = 1 ]; then
  die "Node ${current:-is not installed} — Synapse needs $MIN_NODE or newer (--no-node was given)"
else
  [ -n "$current" ] && warn "Node $current is too old (Synapse needs $MIN_NODE+)" || warn "Node.js is not installed"
  if [ "$FORCE_NODE" = 0 ] && [ "$PLAT" = darwin ] && need brew; then
    echo "  Installing the latest Node.js with Homebrew"
    brew install node >/dev/null 2>&1 || brew upgrade node
    hash -r
  else
    install_node_tarball
  fi
  current="$(node -p 'process.versions.node')"
  version_ge "$current" "$MIN_NODE" || die "Node $current is still too old"
  ok "Node $current ($(command -v node))"
fi
need npm || die "npm was not found next to node"

# ---------------------------------------------------------------- 2. Synapse itself
step "Synapse"
here="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || pwd)"
is_repo() { [ -f "$1/package.json" ] && grep -q '"workspaces"' "$1/package.json" 2>/dev/null && [ -d "$1/server" ] && [ -d "$1/web" ]; }
if is_repo "$here"; then
  APP="$here"
  ok "Using this copy: $APP"
elif is_repo "$TARGET_DIR"; then
  APP="$TARGET_DIR"
  ok "Found Synapse in $APP"
  if [ -d "$APP/.git" ] && need git && ask "Update it to the latest version (git pull)?" y; then git -C "$APP" pull --ff-only || warn "Could not pull; keeping the current version"; fi
else
  APP="$TARGET_DIR"
  [ -e "$APP" ] && [ -n "$(ls -A "$APP" 2>/dev/null)" ] && die "$APP exists and is not empty: pass --dir <another folder>"
  if need git; then
    echo "  Cloning github.com/$REPO into $APP"
    git clone --depth 1 "https://github.com/$REPO.git" "$APP"
  else
    echo "  Downloading the latest release into $APP"
    tag="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -1)"
    [ -n "$tag" ] || die "Could not find the latest release"
    mkdir -p "$APP"
    curl -fL --progress-bar "https://github.com/$REPO/archive/refs/tags/$tag.tar.gz" | tar -xz -C "$APP" --strip-components=1
  fi
  ok "Synapse is in $APP"
fi
cd "$APP"

# ---------------------------------------------------------------- 3. Dependencies and build
step "Dependencies"
if [ -f package-lock.json ]; then npm ci --no-audit --no-fund --loglevel=error; else npm install --no-audit --no-fund --loglevel=error; fi
ok "Installed"
step "Building the web app"
npm run build --silent >/dev/null
ok "Built (web/dist)"

# ---------------------------------------------------------------- 4. Optional extras
step "Optional"
# `docker info` can hang (a stuck daemon or CLI plugin): give it a few seconds at most.
docker_ok() {
  need docker || return 1
  docker info >/dev/null 2>&1 & local pid=$!
  ( sleep 8; kill "$pid" 2>/dev/null ) & local guard=$!
  wait "$pid" 2>/dev/null; local code=$?
  kill "$guard" 2>/dev/null; wait "$guard" 2>/dev/null
  return $code
}
if docker_ok; then ok "Docker is running (used for project checks and run_command)"; else warn "Docker is not running — optional: project checks and sandboxed commands need it (https://docs.docker.com/get-docker/)"; fi
for c in claude codex; do need "$c" && ok "$c CLI found ($(command -v "$c"))"; done
if [ "$CLIS" = 1 ] || { { ! need claude || ! need codex; } && ask "Install the Claude Code and Codex CLIs (to use your subscriptions)?" n; }; then
  if ! need claude; then curl -fsSL https://claude.ai/install.sh | bash && ok "Claude Code installed — sign in with: claude auth login" || warn "Claude Code install failed"; fi
  if ! need codex; then npm i -g @openai/codex --no-audit --no-fund --loglevel=error && ok "Codex installed — sign in with: codex login" || warn "Codex install failed"; fi
fi

# ---------------------------------------------------------------- done
step "Ready"
cat <<EOF
  Start Synapse:   cd "$APP" && npm start
  Then open:       http://127.0.0.1:8787
  The first start prints the admin email and password in this terminal.
EOF
if [ "$START" = 1 ] || { [ "$YES" = 0 ] && ask "Start Synapse now?" y; }; then
  ( sleep 4; if need open; then open http://127.0.0.1:8787; elif need xdg-open; then xdg-open http://127.0.0.1:8787 >/dev/null 2>&1; fi ) &
  exec npm start
fi
