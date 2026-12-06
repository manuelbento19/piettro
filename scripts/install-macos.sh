#!/usr/bin/env bash
set -euo pipefail

REPO="manuelbento19/piettro"
APP_BUNDLE="piettro.app"
DEST_DIR="${PIETTRO_INSTALL_DIR:-/Applications}"
DEST="${DEST_DIR%/}/${APP_BUNDLE}"
TMP_DIR=""
MOUNT_POINT=""

usage() {
  cat <<'EOF'
Install Piettro on macOS.

Usage:
  install-macos.sh [--version <x.y.z>] [--dry-run]

Options:
  --version <x.y.z>  Install a specific version (default: latest release).
  --dry-run          Download and verify, but do not install.
  -h, --help         Show this help.

Environment:
  PIETTRO_VERSION      Same as --version.
  PIETTRO_INSTALL_DIR  Install directory (default: /Applications).
  PIETTRO_NO_OPEN=1    Do not open the app after installing.
EOF
}

log() { printf '%s\n' "$*"; }
die() { printf 'Error: %s\n' "$*" >&2; exit 1; }

cleanup() {
  if [ -n "${MOUNT_POINT:-}" ] && [ -d "$MOUNT_POINT" ]; then
    hdiutil detach "$MOUNT_POINT" >/dev/null 2>&1 || true
  fi
  if [ -n "${TMP_DIR:-}" ] && [ -d "$TMP_DIR" ]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT

VERSION="${PIETTRO_VERSION:-}"
DRY_RUN=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --version)
      [ "$#" -ge 2 ] || die "--version requires a value."
      VERSION="$2"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "Unknown option: $1"
      ;;
  esac
done

[ "$(uname -s)" = "Darwin" ] || die "This installer only supports macOS."

if [ -n "$VERSION" ]; then
  VERSION="${VERSION#v}"
  TAG="v${VERSION}"
else
  TAG="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/${REPO}/releases/latest" | sed -n 's#.*/tag/##p')"
  [ -n "$TAG" ] || die "Could not determine the latest release."
  VERSION="${TAG#v}"
fi

DMG="piettro_${VERSION}_universal.dmg"
BASE_URL="https://github.com/${REPO}/releases/download/${TAG}"
DMG_URL="${BASE_URL}/${DMG}"
SUMS_URL="${BASE_URL}/SHA256SUMS"

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/piettro.XXXXXX")"
DMG_PATH="${TMP_DIR}/${DMG}"

log "Downloading Piettro ${VERSION}..."
curl -fL --progress-bar --retry 3 --retry-delay 2 --proto '=https' --tlsv1.2 -o "$DMG_PATH" "$DMG_URL"

log "Verifying checksum..."
curl -fsSL --retry 3 --retry-delay 2 --proto '=https' --tlsv1.2 -o "${TMP_DIR}/SHA256SUMS" "$SUMS_URL" \
  || die "Could not download SHA256SUMS; refusing to install an unverified download."

EXPECTED="$(awk -v file="$DMG" '{
  name = $2
  sub(/^\*/, "", name)
  sub(/^\.\//, "", name)
  if (name == file) { print $1; exit }
}' "${TMP_DIR}/SHA256SUMS")"
[ -n "$EXPECTED" ] || die "SHA256SUMS does not list ${DMG}."
ACTUAL="$(shasum -a 256 "$DMG_PATH" | awk '{ print $1 }')"
[ "$EXPECTED" = "$ACTUAL" ] || die "Checksum mismatch for ${DMG}."

if [ "$DRY_RUN" -eq 1 ]; then
  log "Dry run: ${DMG} downloaded and verified; nothing was installed."
  exit 0
fi

log "Mounting ${DMG}..."
MOUNT_POINT="$(hdiutil attach -nobrowse -readonly "$DMG_PATH" | awk -F'\t' '/\/Volumes\// { print $NF; exit }')"
[ -n "$MOUNT_POINT" ] || die "Could not mount ${DMG}."
[ -d "${MOUNT_POINT}/${APP_BUNDLE}" ] || die "Could not find ${APP_BUNDLE} in ${DMG}."

mkdir -p "$DEST_DIR" 2>/dev/null || true
if [ ! -d "$DEST_DIR" ] || [ ! -w "$DEST_DIR" ]; then
  die "${DEST_DIR} is not writable. Re-run with sudo or set PIETTRO_INSTALL_DIR to a writable directory."
fi

log "Installing to ${DEST}..."
rm -rf "$DEST"
ditto "${MOUNT_POINT}/${APP_BUNDLE}" "$DEST"
xattr -dr com.apple.quarantine "$DEST" 2>/dev/null || true

log "Installed Piettro ${VERSION}."

if [ "${PIETTRO_NO_OPEN:-0}" != "1" ]; then
  if [ "$(id -u)" -eq 0 ] && [ -n "${SUDO_USER:-}" ]; then
    sudo -u "$SUDO_USER" open "$DEST" || true
  else
    open "$DEST" || true
  fi
fi
