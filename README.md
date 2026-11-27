# dsh-atlas-profile

[简体中文](README.zh.md)

Manage Modular Improvement Plan experience profiles
and high-level preferences directly inside DeepSeek Harness native Settings.

Requires DeepSeek Harness `0.2.2-rc.5` or newer.
Usually installed together with `@miorin/dsh-atlas-atlas`, or installed standalone
from this directory (`pnpm install` first when loading from source).

Open **Settings** → **Atlas** (directly below **General**) to pick one of four experience profiles (**Native**,
**Balanced**, **Workbench**, **Immersive**) or toggle high-level capabilities
without drilling into individual plugin detail pages.
Missing official Atlas bundles are installed from npm only after explicit confirmation,
and turning features off preserves existing per-member settings without uninstalling packages.
For fine-grained per-plugin switches, custom brand images, or uninstalling bundles,
use the footer button to jump straight to the full module manager.

Disabling **Profile Modular Improvement Plan** in **Plugins** removes the Settings tab and icon immediately
while leaving all active Atlas modules untouched.

[Project documentation](docs/README.md)
