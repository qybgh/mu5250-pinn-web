#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
# Template script for syncing the built static demo (`dist/`) to a domestic CDN / OSS / COS bucket.
# Supply credentials exclusively via your local CLI profile or environment variables; NEVER commit keys here.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DIST_DIR="${DIST_DIR:-${ROOT_DIR}/dist}"
MIRROR_PROVIDER="${MIRROR_PROVIDER:-oss}"
MIRROR_TARGET="${MIRROR_TARGET:-}"
SITE_BASE_PATH="${SITE_BASE_PATH:-./}"

if [[ -z "${MIRROR_TARGET}" ]]; then
  echo "Usage: MIRROR_PROVIDER=oss|cos|rclone MIRROR_TARGET=oss://your-bucket/pinn/ $0" >&2
  exit 2
fi

node "${ROOT_DIR}/scripts/build-demo.mjs" --base-path "${SITE_BASE_PATH}"

case "${MIRROR_PROVIDER}" in
  oss)
    command -v ossutil >/dev/null 2>&1 || { echo "ossutil not found in PATH" >&2; exit 1; }
    ossutil cp -r -f "${DIST_DIR}/" "${MIRROR_TARGET%/}/"
    ;;
  cos)
    command -v coscmd >/dev/null 2>&1 || { echo "coscmd not found in PATH" >&2; exit 1; }
    COS_PREFIX="${MIRROR_TARGET}"
    if [[ "${COS_PREFIX}" == cos://* ]]; then
      COS_PREFIX="${COS_PREFIX#cos://}"
      if [[ "${COS_PREFIX}" == */* ]]; then
        COS_PREFIX="/${COS_PREFIX#*/}"
      else
        COS_PREFIX=""
      fi
    fi
    if [[ -z "${COS_PREFIX}" ]]; then
      if [[ "${SITE_BASE_PATH}" == "./" || "${SITE_BASE_PATH}" == "." || -z "${SITE_BASE_PATH}" ]]; then
        COS_PREFIX="/"
      else
        COS_PREFIX="${SITE_BASE_PATH}"
      fi
    fi
    COS_PREFIX="/${COS_PREFIX#/}"
    [[ "${COS_PREFIX}" != "/" ]] && COS_PREFIX="${COS_PREFIX%/}/"
    coscmd upload -r -f "${DIST_DIR}/" "${COS_PREFIX}"
    ;;
  rclone)
    command -v rclone >/dev/null 2>&1 || { echo "rclone not found in PATH" >&2; exit 1; }
    rclone sync "${DIST_DIR}" "${MIRROR_TARGET}" --transfers 8
    ;;
  *)
    echo "Unsupported MIRROR_PROVIDER: ${MIRROR_PROVIDER} (expected oss|cos|rclone)" >&2
    exit 2
    ;;
esac

echo "Synced ${DIST_DIR} -> ${MIRROR_TARGET} (${MIRROR_PROVIDER})"
