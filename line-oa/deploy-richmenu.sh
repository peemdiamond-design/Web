#!/usr/bin/env bash
set -euo pipefail

# Deploy a permanent (no-expiration) default Rich Menu to LINE Messaging API.
# Usage:
#   LINE_CHANNEL_ACCESS_TOKEN="<your-long-lived-token>" ./line-oa/deploy-richmenu.sh

if [[ -z "${LINE_CHANNEL_ACCESS_TOKEN:-}" ]]; then
  echo "Error: Please set LINE_CHANNEL_ACCESS_TOKEN environment variable." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JSON_FILE="${SCRIPT_DIR}/rich-menu.json"
IMG_FILE="${SCRIPT_DIR}/rich-menu-cn25.png"

if [[ ! -f "$JSON_FILE" || ! -f "$IMG_FILE" ]]; then
  echo "Error: Missing rich-menu.json or rich-menu-cn25.png in ${SCRIPT_DIR}" >&2
  exit 1
fi

echo "1/3 Creating Rich Menu object..."
CREATE_RES=$(curl -sS -X POST https://api.line.me/v2/bot/richmenu \
  -H "Authorization: Bearer ${LINE_CHANNEL_ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d @"${JSON_FILE}")

RICH_MENU_ID=$(python3 -c 'import json,sys; d=json.loads(sys.stdin.read()); print(d.get("richMenuId",""))' <<< "$CREATE_RES")
if [[ -z "$RICH_MENU_ID" ]]; then
  echo "Failed to create Rich Menu: $CREATE_RES" >&2
  exit 1
fi
echo "    Created richMenuId: ${RICH_MENU_ID}"

echo "2/3 Uploading Rich Menu image (${IMG_FILE})..."
UPLOAD_CODE=$(curl -sS -o /dev/null -w "%{http_code}" -X POST \
  "https://api-data.line.me/v2/bot/richmenu/${RICH_MENU_ID}/content" \
  -H "Authorization: Bearer ${LINE_CHANNEL_ACCESS_TOKEN}" \
  -H "Content-Type: image/png" \
  --data-binary @"${IMG_FILE}")

if [[ "$UPLOAD_CODE" != "200" ]]; then
  echo "Failed to upload image (HTTP ${UPLOAD_CODE})" >&2
  exit 1
fi
echo "    Image uploaded (HTTP 200)"

echo "3/3 Setting as permanent default Rich Menu for all users..."
DEFAULT_CODE=$(curl -sS -o /dev/null -w "%{http_code}" -X POST \
  "https://api.line.me/v2/bot/user/all/richmenu/${RICH_MENU_ID}" \
  -H "Authorization: Bearer ${LINE_CHANNEL_ACCESS_TOKEN}" \
  -H "Content-Length: 0")

if [[ "$DEFAULT_CODE" != "200" ]]; then
  echo "Failed to set default Rich Menu (HTTP ${DEFAULT_CODE})" >&2
  exit 1
fi
echo "    Done! Permanent default Rich Menu is now live (${RICH_MENU_ID})."
