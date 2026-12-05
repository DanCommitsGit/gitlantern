#!/usr/bin/env bash
# Checks the Mac apps that electron-builder wrote to dist/: each signature is valid,
# and each app holds git built for its own architecture.
set -euo pipefail

included_git=Contents/Resources/app.asar.unpacked/node_modules/dugite/git/bin/git

codesign --verify --deep --strict --verbose=2 dist/mac/GitLantern.app
codesign --verify --deep --strict --verbose=2 dist/mac-arm64/GitLantern.app
lipo "dist/mac/GitLantern.app/$included_git" -verify_arch x86_64
lipo "dist/mac-arm64/GitLantern.app/$included_git" -verify_arch arm64
