# iOS Release Automation for Codex

**Two Codex skills that take an iOS app from Xcode to TestFlight to a draft
App Store Connect page. You approve the plan, and you press Submit.**

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Codex](https://img.shields.io/badge/Codex-2%20skills-087F68)](#install)
[![macOS only](https://img.shields.io/badge/macOS-only-000000?logo=apple&logoColor=white)](#requirements)
[![Xcode](https://img.shields.io/badge/Xcode-147EFB?logo=xcode&logoColor=white)](#requirements)
[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-5FA04E?logo=nodedotjs&logoColor=white)](#requirements)
[![dependencies: none](https://img.shields.io/badge/dependencies-none-brightgreen.svg)](skills)

```
$apple-testflight      run checks, bump the build, archive, commit, push, upload
$apple-release         prepare the App Store version, then stop before Submit
```

```mermaid
flowchart LR
    A["$apple-testflight<br/>checks, builds,<br/>uploads"] --> B["You test<br/>the build"]
    B --> C["$apple-release<br/>shows its plan"]
    C --> D["You<br/>approve"]
    D --> E["It applies<br/>and verifies"]
    E --> F["You press<br/>Submit"]
    F ~~~ G[" "]
    classDef skill fill:#087F68,stroke:#087F68,color:#fff
    classDef space fill:none,stroke:none
    class A,C,E skill
    class G space
```

## The two skills

| | [`apple-testflight`](skills/apple-testflight) | [`apple-release`](skills/apple-release) |
| --- | --- | --- |
| **Use it to** | Send a build to TestFlight | Prepare a version on App Store Connect |
| **It handles** | Checks, build number, archive, commit, push, upload | Version, What's New, screenshots, build selection |
| **You decide** | When to send, and who tests it | Whether the plan is right, and when to submit |
| **Signs in with** | The Apple account in Xcode | An App Store Connect API key, kept in the Keychain |

## Requirements

Use macOS with Codex, Git, Xcode and Node.js 20 or later. Both skills use built-in tools and require no npm packages.

## Install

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

Adapted from [Claude Skills](https://github.com/michaelxu-dev/claude-skills).
