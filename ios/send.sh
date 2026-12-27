#!/bin/bash
# Signs the packed app and sends it to App Store Connect. Usage: ios/send.sh <folder archive.sh used>
set -euo pipefail
out=$1
umask 077
key="$out/AuthKey.p8"
trap 'rm -f "$key"' EXIT
printf '%s\n' "$ASC_KEY" > "$key"

options() {
  cat > "$out/$1.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string>
<key>destination</key><string>$1</string>
<key>signingStyle</key><string>automatic</string>
<key>teamID</key><string>$APPLE_TEAM_ID</string>
<key>manageAppVersionAndBuildNumber</key><false/>
<key>uploadSymbols</key><true/>
</dict></plist>
PLIST
  plutil -lint -s "$out/$1.plist"
}

# Apple's certificates have the owner's name in them, and anybody can read this log.
quietly() { grep -E "error|EXPORT|Upload" | sed -E 's/(Apple [A-Za-z]+|iPhone [A-Za-z]+): [^(]*\(/\1: (/g; s/[^ ]+@[^ ]+/(email)/g' | cut -c1-500 | sort -u; }

export_as() {
  options "$1"
  if ! xcodebuild -exportArchive -archivePath "$out/UDG.xcarchive" -exportPath "$out/$1" -exportOptionsPlist "$out/$1.plist" \
    -allowProvisioningUpdates -authenticationKeyPath "$key" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID" > "$out/$1.log" 2>&1; then
    quietly < "$out/$1.log" || true
    grep -q "Cloud signing permission error" "$out/$1.log" && echo "The App Store Connect key has to be made with Admin access."
    return 1
  fi
}

# A copy to look at first, since a build can't be taken back once it's sent.
export_as export
unzip -q "$out/export/UDG.ipa" -d "$out/look"
codesign -d --entitlements - --xml "$out/look/Payload/UDG.app" 2>/dev/null | plutil -convert json -o "$out/can.json" -
node -e '
  const can = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
  const wrong = [];
  if (can["aps-environment"] !== "production") wrong.push("notifications");
  if (![can["com.apple.developer.associated-domains"]].flat().some((name) => name === "applinks:udgbasement.com" || name === "*")) wrong.push("links");
  if (can["get-task-allow"]) wrong.push("a testing signature");
  if (wrong.length) { console.log("error: signed wrong: " + wrong.join(", ")); process.exit(1); }
' "$out/can.json"
echo "signed"

export_as upload
echo "sent"
