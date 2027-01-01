#!/bin/zsh
# Check, archive and sign the app, ready for $apple-testflight to upload.
#
#   ./run-ipa.sh           # archive and export at the current build number
#   ./run-ipa.sh --bump    # raise the build number first (every upload needs a new one)
#
# Belongs in the root of the project's repo. Set SCHEME and WORKSPACE if the guesses are wrong.

set -e
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
cd "$(dirname "$0")"
fail() { echo "$1" >&2; exit 1; }

# A mistyped --bump would build at the old number, found out only when the upload is refused.
[[ -z "$1" || "$1" == "--bump" ]] || fail "Usage: ./run-ipa.sh [--bump]"

PROJECTS=(*.xcodeproj(N) */*.xcodeproj(N)); PROJECTS=(${PROJECTS:#Pods/*})
[[ ${#PROJECTS} == 1 ]] || fail "Expected one Xcode project, found: ${PROJECTS:-none}"
PROJECT="${PROJECTS[1]}"
SCHEME="${PROJECT:t:r}"
WORKSPACE=""   # e.g. MyApp.xcworkspace, for a project that is opened through one
SETTINGS="$PROJECT/project.pbxproj"
BUILDS="${PROJECT:h}/build"
ARCHIVE="$BUILDS/$SCHEME.xcarchive"
EXPORT="$BUILDS/ipa"

# The project's own tests. Nothing is packaged if they fail.
if [[ -x ./run-checks.sh ]]; then ./run-checks.sh; else echo "No run-checks.sh: packaging without tests"; fi

value() { grep -oE "$1 = [^;]+;" "$SETTINGS" | sed -E 's/.* = "?([^";]*)"?;/\1/' | sort -u; }
OLD=$(value CURRENT_PROJECT_VERSION)
[[ "$OLD" == <-> ]] || fail "CURRENT_PROJECT_VERSION is not one whole number in the project: ${OLD//$'\n'/, }"
[[ "$1" == "--bump" ]] && sed -i '' "s/CURRENT_PROJECT_VERSION = $OLD;/CURRENT_PROJECT_VERSION = $((OLD + 1));/" "$SETTINGS"
TEAM=$(value DEVELOPMENT_TEAM | grep . | head -1)
[[ -n "$TEAM" ]] || fail "No DEVELOPMENT_TEAM: choose a team in Xcode › Signing & Capabilities"
echo "Building $(value MARKETING_VERSION | head -1) ($(value CURRENT_PROJECT_VERSION))"

mkdir -p "$BUILDS"
rm -rf "$ARCHIVE" "$EXPORT"
[[ -n "$WORKSPACE" ]] && FROM=(-workspace "$WORKSPACE") || FROM=(-project "$PROJECT")
xcodebuild $FROM -scheme "$SCHEME" -configuration Release -destination "generic/platform=iOS" \
  -archivePath "$ARCHIVE" -allowProvisioningUpdates -quiet archive

cat > "$BUILDS/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>method</key><string>app-store-connect</string>
    <key>destination</key><string>export</string>
    <key>teamID</key><string>$TEAM</string>
    <key>uploadSymbols</key><true/>
    <key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
PLIST
xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportOptionsPlist "$BUILDS/ExportOptions.plist" \
  -exportPath "$EXPORT" -allowProvisioningUpdates -quiet

IPA=("$EXPORT"/*.ipa)
echo "\n${IPA[1]}  ($(du -h "${IPA[1]}" | cut -f1))"
echo 'Next: $apple-testflight uploads it.'
