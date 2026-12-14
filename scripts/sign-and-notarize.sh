#!/bin/zsh
set -euo pipefail

# Sign, Apple-notarize, staple, and package Frankie Goal.app into a notarized macOS .dmg.
# Mirrors the LeftOpen Developer ID + notarytool workflow.

project_dir="${0:A:h:h}"
app_identity="${FRANKIE_APP_IDENTITY:-Developer ID Application: songhai fan (3XYUL6YP53)}"
notary_profile="${FRANKIE_NOTARY_PROFILE:-leftopen-notary}"
bundle_id="${FRANKIE_BUNDLE_ID:-com.frankie.goal}"
version="${FRANKIE_VERSION:-$(node -p "require('${project_dir}/package.json').version")}"
arch="$(uname -m)"
[[ "$arch" == "arm64" ]] && dmg_arch="aarch64" || dmg_arch="$arch"

bundle_dir="${project_dir}/src-tauri/target/release/bundle"
app_path="${bundle_dir}/macos/Frankie Goal.app"
dmg_dir="${bundle_dir}/dmg"
dmg_path="${dmg_dir}/Frankie Goal_${version}_${dmg_arch}.dmg"
work_dir="$(mktemp -d /tmp/frankie-goal-notarize.XXXXXX)"
trap 'rm -rf "$work_dir"' EXIT

if [[ ! -d "$app_path" ]]; then
  print -u2 "App bundle not found: $app_path"
  print -u2 "Run \`npm run desktop:build\` first."
  exit 1
fi

actual_bundle_id="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "${app_path}/Contents/Info.plist")"
if [[ "$actual_bundle_id" != "$bundle_id" ]]; then
  print -u2 "Bundle ID mismatch: built ${actual_bundle_id}, expected ${bundle_id}."
  exit 1
fi

print "[sign] Signing nested Mach-O binaries inside Contents/Resources..."
while IFS= read -r -d '' bin; do
  if file -b "$bin" | grep -q "Mach-O"; then
    print "  • ${bin#${app_path}/}"
    codesign --force --options runtime --timestamp --sign "$app_identity" "$bin"
  fi
done < <(find "${app_path}/Contents/Resources" -type f -print0)

print "[sign] Signing main executable and Frankie Goal.app with Hardened Runtime..."
codesign --force --options runtime --timestamp --sign "$app_identity" "${app_path}/Contents/MacOS/frankie-goal"
codesign --force --options runtime --timestamp --sign "$app_identity" "$app_path"

print "[verify] Checking strict code signature..."
codesign --verify --deep --strict --verbose=2 "$app_path"

if [[ "${FRANKIE_SIGN_ONLY:-0}" == "1" ]]; then
  print "[done] Signed app verified (FRANKIE_SIGN_ONLY=1, skipping notarization)."
  exit 0
fi

notary_args=(--keychain-profile "$notary_profile")
if [[ -n "${FRANKIE_NOTARY_KEYCHAIN:-}" ]]; then
  notary_args+=(--keychain "$FRANKIE_NOTARY_KEYCHAIN")
fi

# 1. Notarize & staple the .app bundle so dragged-out copies work offline.
app_zip="${work_dir}/Frankie-Goal-app.zip"
print "[notarize] Archiving and submitting Frankie Goal.app to Apple..."
ditto -c -k --keepParent "$app_path" "$app_zip"
xcrun notarytool submit "$app_zip" "${notary_args[@]}" --wait

print "[staple] Stapling and validating Frankie Goal.app..."
xcrun stapler staple "$app_path"
xcrun stapler validate "$app_path"
spctl --assess --type execute --verbose=2 "$app_path"

# 2. Rebuild a clean DMG containing the signed & stapled .app + Applications link,
#    then sign, notarize, and staple the DMG itself.
print "[dmg] Packaging notarized Frankie Goal.app into DMG..."
hdiutil detach "/Volumes/Frankie Goal" -force 2>/dev/null || true
stage_dir="${work_dir}/dmg-root"
mkdir -p "$stage_dir" "$dmg_dir"
ditto "$app_path" "${stage_dir}/Frankie Goal.app"
ln -s /Applications "${stage_dir}/Applications"
rm -f "$dmg_path"
hdiutil create -volname "Frankie Goal" -srcfolder "$stage_dir" -ov -format UDZO "$dmg_path"

print "[sign] Signing DMG..."
codesign --force --timestamp --sign "$app_identity" "$dmg_path"

print "[notarize] Submitting DMG to Apple..."
xcrun notarytool submit "$dmg_path" "${notary_args[@]}" --wait

print "[staple] Stapling and validating DMG..."
xcrun stapler staple "$dmg_path"
xcrun stapler validate "$dmg_path"
spctl --assess --type open --context context:primary-signature --verbose=2 "$dmg_path"

print "[done] Apple-notarized DMG ready:"
print "  ${dmg_path}"
shasum -a 256 "$dmg_path"
