#!/bin/zsh
# Send the archive a project's ./run-ipa.sh made to App Store Connect, for
# TestFlight, and note it in that project's uploads.md. Not submitted for review.
#
#   upload.sh --check             # what would be sent, and where it is noted; sends nothing
#   upload.sh "what is new"       # send it
#
# Run from the project's root. Uses the account Xcode is signed in to. Apple
# takes a build number only once: sending one again is refused and does no harm.

set -e
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
fail() { echo "$1" >&2; exit 1; }

WHAT="$1"
[[ -n "$WHAT" ]] || fail 'Usage: upload.sh --check | upload.sh "what is new"'
cd "$(git rev-parse --show-toplevel)"
[[ -f run-ipa.sh ]] || fail "No run-ipa.sh here: this project cannot be packaged yet."

# The one archive run-ipa.sh leaves, in build/ beside the Xcode project.
PROJECTS=(*.xcodeproj(N) */*.xcodeproj(N)); PROJECTS=(${PROJECTS:#Pods/*})
[[ ${#PROJECTS} == 1 ]] || fail "Expected one Xcode project, found: ${PROJECTS:-none}"
BUILDS="${PROJECTS[1]:h}/build"
ARCHIVES=($BUILDS/*.xcarchive(N))
[[ ${#ARCHIVES} == 1 ]] || fail "Expected one archive in $BUILDS, found: ${ARCHIVES:-none}. Run ./run-ipa.sh first."
ARCHIVE="${ARCHIVES[1]}"
OPTIONS="$BUILDS/ExportOptions.plist"
[[ -f "$OPTIONS" ]] || fail "No $OPTIONS: run ./run-ipa.sh first."

read_info() { /usr/libexec/PlistBuddy -c "Print ApplicationProperties:$1" "$ARCHIVE/Info.plist"; }
NUMBER="$(read_info CFBundleVersion)"
BUILD="$(read_info CFBundleShortVersionString) ($NUMBER)"

# The archive may be older than the project: send what was meant.
WANTED=$(grep -m1 "CURRENT_PROJECT_VERSION" "${PROJECTS[1]}/project.pbxproj" | sed -E 's/.*= *([0-9]+);.*/\1/')
[[ "$NUMBER" == "$WANTED" ]] || fail "The archive is $BUILD but the project is at build $WANTED: run ./run-ipa.sh first."

# The record: the one there is, or a new one where the project keeps such notes.
LOG=""
for f in store/uploads.md docs/uploads.md uploads.md; do [[ -f "$f" ]] && { LOG="$f"; break; }; done
if [[ -z "$LOG" ]]; then
  if [[ -d store ]]; then LOG=store/uploads.md; elif [[ -d docs ]]; then LOG=docs/uploads.md; else LOG=uploads.md; fi
fi
SENT=""
grep -F "| $BUILD |" "$LOG" 2>/dev/null | grep -qE "\| (uploaded|already there) \|" && SENT=1

if [[ "$WHAT" == "--check" ]]; then
  echo "app:     $(read_info CFBundleIdentifier)"
  echo "build:   $BUILD, archived $(stat -f '%Sm' -t '%Y-%m-%d %H:%M' "$ARCHIVE")"
  echo "record:  $LOG$([[ -f "$LOG" ]] || echo ' (new)')"
  echo "sent:    $([[ -n "$SENT" ]] && echo yes || echo 'not in the record')"
  exit 0
fi
[[ "$WHAT" != -* ]] || fail "Unknown option: $WHAT"
[[ -z "$SENT" ]] || fail "$BUILD is in $LOG as sent already."

WORK=$(mktemp -d)
cp "$OPTIONS" "$WORK/options.plist"
/usr/libexec/PlistBuddy -c "Set destination upload" "$WORK/options.plist"

echo "Uploading $(read_info CFBundleIdentifier) $BUILD"
if xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportOptionsPlist "$WORK/options.plist" \
     -exportPath "$WORK/out" -allowProvisioningUpdates > "$WORK/log" 2>&1; then
  RESULT="uploaded"
elif grep -q "value that has already been used" "$WORK/log"; then
  RESULT="already there"
else
  RESULT="FAILED: $(grep -m1 -E "error:" "$WORK/log" | sed -E 's/.*error: *//; s/\|/\//g' | cut -c1-300)"
fi

[[ -f "$LOG" ]] || cat > "$LOG" <<'MD'
# Builds sent to App Store Connect

Written by the `$apple-testflight` skill. "uploaded": Apple has the file and is
processing it. "already there": it had been sent before, by Transporter for
example. App Store Connect › TestFlight has the last word.

## Uploads

| Time (this Mac) | Build | Result | What is new | Commit |
| --- | --- | --- | --- | --- |
MD
echo "| $(date '+%Y-%m-%d %H:%M') | $BUILD | $RESULT | ${WHAT//|//} | $(git rev-parse --short HEAD) |" >> "$LOG"
tail -1 "$LOG"
[[ "$RESULT" != FAILED* ]] || fail "Full output: $WORK/log"
rm -r "$WORK"
