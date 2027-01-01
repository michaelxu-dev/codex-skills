---
name: apple-release
description: Get an iOS app version ready on App Store Connect after its build is on TestFlight - make the version, fill in What's New in every language, upload changed screenshots, choose the build, check nothing is missing - and stop before Submit for Review, which the user presses. Use when the user types $apple-release, asks to prepare a version for the App Store or fill in App Store Connect, or asks where a version stands in review. Not for uploading a build (that is apple-testflight), and never for submitting, releasing, prices, subscriptions or privacy answers.
---

# Get a version ready on the App Store

`$apple-testflight` sends the build; this does the App Store Connect pages after it.
Work on the project this session is in; if that is not clear, ask which app.
Run from the project root with Keychain and network access. Read applicable AGENTS.md and CLAUDE.md instructions. Answer in
the user's language, short, keeping App Store Connect names in English.

Use the arguments in the user request. Set `SKILL_DIR="${CODEX_HOME:-$HOME/.codex}/skills/apple-release"` in the shell.

The script is `"$SKILL_DIR/release.mjs"`, run with `node`. It cannot submit
or release, and must not be made to. Nor use the key for it any other way.

- `status`: run `release.mjs status` and say what it means. Change nothing.
- `setup`, or the script says there is no key: see The key, below.
- Anything else, or nothing: the steps below. Text given says what is new.

## Steps

1. **Look.** `release.mjs status`, `git status --short`, and what changed since
   the version now on the App Store. The version is the project's own
   `MARKETING_VERSION`; raising it is the user's choice.
   - The build is not on TestFlight yet: say so, and offer `$apple-testflight`.
   - Another version is open or in review: say so and stop.
   - Something in this version is waiting for a test by the user (their project
     notes or this conversation say so): remind them before going on.
2. **Write What's New** in `store/release/<version>.json` (`docs/` or the root in
   a project without `store/`; the format is at the top of the script), in every
   language the app has. Only what users will notice, as short bullets in the
   manner of the last version. Nothing about the server or tests, and nothing
   that is not in the build.
3. **Screenshots** only if the screens shown have changed or a new device needs
   them (an app on iPad needs `APP_IPAD_PRO_3GEN_129`, 2064 × 2752 or 2752 × 2064).
   Made by the project's own scripts, with real screens. Look at each one. Those
   not named in the file are carried over by Apple.
   Compare the plan to the latest draft before applying. If screenshots were intentionally removed, do not restore them from a stale manifest. Reconcile differences with the user first. The helper supports existing locales only. It does not edit names, descriptions, keywords or categories.
4. **Show the user** the output of `release.mjs prepare`: What's New in each
   language and, if there are any, the new pictures. Wait for their OK.
5. **`release.mjs prepare --apply`.** It can be run again if it stops midway. It
   reads everything back; only "Ready, not submitted" means it is done. `STOP`:
   show the reason. Do not work around a refusal by Apple.
6. When authorized, commit and push only the approved manifest and assets. Preserve the configured author and include the requested Codex co-author trailer.
7. **Report**: the version, the build, what was filled in, and what is left for
   the user: open the link, look, **Add for Review**, **Submit for Review**. Say
   whether it goes out by itself once Apple approves or waits for them to press
   Release. If by itself, whatever must happen first (a server deploy, a website
   text) is said now, before they submit.

## The key

An App Store Connect API key, once on each Mac. The user makes it: Users and
Access › Integrations › App Store Connect API › Team Keys, role **App Manager**,
then downloads the `.p8` file (Apple gives it only once). Then:

    node "$SKILL_DIR/release.mjs" setup ~/Downloads/AuthKey_XXXXXXXXXX.p8 <Issuer ID>

It goes in the Keychain (service `appstoreconnect-api`). Never print it, read the
file aloud, copy it into a project or ask for it in chat; the Issuer ID and Key ID
are not secret. If Apple answers 401, the key was revoked: a new one is needed.

To choose how versions go out, ask the user and set `"release"` to `"automatic"` or
`"manual"` in `~/.config/claude-skills/app-store-connect.json`. Without it, each
version goes out the way the last one did.
