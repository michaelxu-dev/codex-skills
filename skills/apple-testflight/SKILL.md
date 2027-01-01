---
name: apple-testflight
description: Build, commit, push and upload an iOS project to Apple TestFlight, retry a failed upload or list recorded builds. Use for $apple-testflight, 上传 TestFlight, 重试上传, or 查看上传记录. Excludes local-only packaging, store listing preparation and App Review submission.
---

# Apple TestFlight

Work at the current Git project root. Read applicable AGENTS.md and the project's CLAUDE.md when present. Follow its build and signing conventions. Resolve the active project before acting. Respond in the user's language.

Resolve `SKILL_DIR` to the directory containing this SKILL.md. The installed default is
`SKILL_DIR="${CODEX_HOME:-$HOME/.codex}/skills/apple-testflight"`.
Run the bundled upload helper from the project root, even when a project script prints an old Claude path.

## Choose the requested mode

- `list` or a history question: read only the first existing record in `store/uploads.md`, `docs/uploads.md`, `uploads.md`. Show recent rows newest first, distinguishing failed and duplicate attempts. If absent, report no local record. Do not build, write, commit, push or upload.
- `check` or a preflight request: inspect the local state and run `"$SKILL_DIR/upload.sh" --check` only. This reads the archive and local log. It does not query Apple or verify signing access.
- `retry`: identify the failed attempt and verify the exact archive, app, version, build, commit and local record. Resolve an ambiguous previous outcome against App Store Connect first. Only retry the same failed build, once, from the upload step. Do not bump, rebuild or resend a successful build. For a failed Git push alone, resume that push only.
- An explicit full TestFlight run, including a bare `$apple-testflight` invocation, authorizes the normal package, commit, push, upload and record sequence below. Respect narrower user instructions. Discussion, installation and requests for instructions are not runs. Use supplied notes or infer a short factual summary from relevant changes since the last upload.

Never include App Review submission, tester group assignment, public release, listing edits, pricing, server deployment or live database changes in this workflow.

## Preflight and build

1. Inspect `git status --short --branch`, staged and unstaged diffs, untracked files, upstream, recent commits, last upload rows, project version, scheme, bundle ID and signing team. Run the helper with `--check`. A missing or stale archive can be expected before building. Stop on an ambiguous project or destination. Flag dependencies on undeployed services.
2. Ask before including unapproved work from outside this conversation or making another build when the app has not changed. Preserve unrelated changes, including staged ones. If the marketing version is closed or released, ask for the new version unless already specified. Never infer a marketing version bump.
3. Inspect the project's `run-ipa.sh`. If missing, offer to adapt [the template](templates/run-ipa.sh) to the scheme, workspace and checks. Obtain agreement before adding it. Do not upload until ready.
4. Use `./run-ipa.sh --bump` for a new build. Reuse a current unsent archive only with evidence that the source, checks, build and version match. Stop on failed checks, build or signing. Preserve diagnostic output without exposing secrets. Run `"$SKILL_DIR/upload.sh" --check` again and verify the intended archive, including bundle ID and both version numbers. A matching build number alone does not establish source identity.
5. Update an existing project version history when customary. Stage only the authorized changes. Inspect the staged diff, commit using project conventions such as `1.1.0 (18): <summary>`, and push to the intended upstream. Verify the push before uploading. Never force push. Preserve the configured Michael Xu authorship and append the requested trailer on both commits:

```text
Co-Authored-By: OpenAI Codex (GPT-6) <noreply@openai.com>
```

## Upload and record

Run `"$SKILL_DIR/upload.sh" "$summary"` with a single line of plain text using Xcode's signed-in account. Inspect the exit status and the new log row even if the command fails.

- `uploaded` means the upload command succeeded. Distinguish processing from readiness for testers.
- `already there` means Apple has this number. Confirm the artifact identity before treating it as this build. Otherwise a fresh number is needed. Never loop uploads.
- `FAILED` means report the actionable error. For expired login, ask the user to sign back into Xcode on the Mac. Never request passwords or switch accounts. If outcome or logging is uncertain, reconcile with Apple before retrying.

Keep all previous log rows intact. If the helper appended a row, commit only that row as `Uploads: <version> (<build>)` with the same trailer and push. Report any log or push failure separately from the Apple result. Summarize app, version/build, changes, both commits, push and upload status, and any remaining processing or group assignment. Leave any version in review untouched.
