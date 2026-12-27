#!/bin/bash
# Builds the app the way the App Store gets it. Usage: ios/archive.sh <folder> <build number>
# There's no Apple phone or certificate on GitHub's Mac, so it's packed without one here and signed later, when it's sent.
set -euo pipefail
cd "$(dirname "$0")"
out=$1 build=$2 archive="$1/UDG.xcarchive"

xcodebuild archive -project UDG.xcodeproj -scheme UDG -configuration Release -destination "generic/platform=iOS" \
  -archivePath "$archive" -derivedDataPath "$out/derived" CODE_SIGNING_ALLOWED=NO CURRENT_PROJECT_VERSION="$build" -quiet

app="$archive/Products/Applications/UDG.app"
# Signing later copies what the app is allowed to do from here. Without this, notifications and links would go missing.
codesign --force --sign - --entitlements Config/UDG.entitlements "$app"

has() { codesign -d --entitlements - --xml "$app" 2>/dev/null | plutil -convert json -o - - | grep -q "$1" || { echo "error: the packed app is missing $1"; exit 1; }; }
has aps-environment
has applinks:udgbasement.com
info() { /usr/libexec/PlistBuddy -c "Print :$1" "$app/Info.plist"; }
[ "$(info CFBundleVersion)" = "$build" ] || { echo "error: the build number is $(info CFBundleVersion), not $build"; exit 1; }
[ -f "$app/PrivacyInfo.xcprivacy" ] || { echo "error: the privacy file is missing"; exit 1; }
echo "packed $(info CFBundleIdentifier) $(info CFBundleShortVersionString) ($build)"
