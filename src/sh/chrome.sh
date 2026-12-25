#!/usr/bin/env bash

detect_chrome() {
  local candidate
  for candidate in \
    "${CHROME_PATH:-}" \
    $(ls -d "$HOME"/.cache/ms-playwright/chromium-*/chrome-linux*/chrome 2>/dev/null | sort -V -r) \
    $(ls -d "$HOME"/.cache/puppeteer/chrome/*/chrome-linux*/chrome 2>/dev/null | sort -V -r) \
    /usr/bin/google-chrome /usr/bin/chromium /usr/bin/chromium-browser
  do
    [[ -n "${candidate}" && -x "${candidate}" && "${candidate}" != *.exe ]] || continue
    if "${candidate}" --version >/dev/null 2>&1; then
      echo "${candidate}"
      return 0
    fi
  done
  return 1
}

require_chrome() {
  if ! CHROME_PATH="$(detect_chrome)"; then
    echo "✗ nessun Chrome/Chromium per Linux utilizzabile." >&2
    echo "  Installane uno con: pnpm dlx playwright@latest install chromium" >&2
    echo "  Oppure indica il binario davanti allo stesso comando: CHROME_PATH=/percorso/di/chrome …" >&2
    exit 1
  fi
  export CHROME_PATH
  echo "✓ chrome: ${CHROME_PATH} ($("${CHROME_PATH}" --version 2>/dev/null))"
}
