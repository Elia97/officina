#!/usr/bin/env bash
set -euo pipefail

# shellcheck source=src/sh/chrome.sh
source "$(dirname "${BASH_SOURCE[0]}")/chrome.sh"
require_chrome

PROFILE_ROOT=''

group_alive() { kill -0 -- "-$1" 2>/dev/null; }

close_launch() {
  local pid="$1" windows_dir="$2" dir
  kill -KILL -- "-${pid}" 2>/dev/null || true
  for _ in $(seq 1 50); do
    group_alive "${pid}" || break
    sleep 0.1
  done
  dir="$(wslpath -u "${windows_dir}" 2>/dev/null)" || return 0
  if [[ "${dir##*/}" == lighthouse.* ]]; then rm -rf "${dir}" || true; fi
}

cleanup() {
  local pid windows_dir
  [[ -n "${PROFILE_ROOT}" ]] || return 0
  if [[ -f "${PROFILE_ROOT}/launches" ]]; then
    while IFS=$'\t' read -r pid windows_dir; do
      close_launch "${pid}" "${windows_dir}"
    done <"${PROFILE_ROOT}/launches"
  fi
  rm -rf "${PROFILE_ROOT}" || true
}
trap cleanup EXIT

# Chrome mette in TMPDIR il socket del profilo, e un socket Unix ha un percorso di 107 caratteri al massimo.
PROFILE_ROOT="$(mktemp -d /tmp/officina-lhci.XXXXXX)"

# Sotto WSL chrome-launcher passa `--user-data-dir=C:\Users\…` (wslpath -w): un Chrome per Linux lo crea come percorso relativo.
# Se Chrome non risponde, chrome-launcher 1.2.3 non chiude il processo né cancella quella cartella.
{
  # shellcheck disable=SC2016
  printf '#!/usr/bin/env bash\ncd %q || exit 1\nexport TMPDIR="${PWD}"\n' "${PROFILE_ROOT}"
  # shellcheck disable=SC2016
  printf '%s\n' 'for arg; do' \
    '  if [[ "${arg}" == --user-data-dir=* ]]; then printf "%s\t%s\n" "$$" "${arg#*=}" >>launches; fi' \
    'done'
  printf 'exec %q "$@"\n' "${CHROME_PATH}"
} >"${PROFILE_ROOT}/chrome"
chmod +x "${PROFILE_ROOT}/chrome"
CHROME_PATH="${PROFILE_ROOT}/chrome"

"$@"
