# Codex Skills

User-level Codex skills for iOS projects, adapted from [Claude Skills](https://github.com/michaelxu-dev/claude-skills).

- `$apple-testflight check` inspects the local archive. A full run builds, pushes and uploads to TestFlight.
- `$apple-release status` reads App Store Connect. A release run previews notes, screenshots and build selection before updating an editable draft. It stops before review.

## Installation on macOS

From the repository root, link each skill into Codex. Back up existing directories before replacing them.

```sh
dest="${CODEX_HOME:-$HOME/.codex}/skills"
mkdir -p "$dest"
for name in apple-testflight apple-release; do
  if [ ! -e "$dest/$name" ] && [ ! -L "$dest/$name" ]; then
    ln -s "$PWD/skills/$name" "$dest/$name"
  fi
done
```

Start a new Codex session. TestFlight uses Xcode signing. Release uses Node.js and macOS Keychain, sharing the existing local App Store Connect configuration with Claude Skills. Credentials stay outside Git. See each SKILL.md for setup and scope.
