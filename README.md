# dsh-atlas-profile

[简体中文](README.zh.md)

Install and enable this plugin on its own, then open **Settings → Atlas**
to configure independent DeepSeek Harness plugins by experience:

- **Browse and preview bundled default presets offline**: search and combine bundled presets such
  as **Find sessions quickly**, **Work in the background**, **Switch between projects**,
  and **Handle pending tasks in the sidebar** in one shared in-memory draft.
  Missing plugins are flagged and listed with package name, version, and expected registry
  in a native confirmation dialog; installation runs only when you choose **Install and apply**.
- **Discover settings from installed plugins automatically**: read `atlas/settings.json` directly
  from each installed package (without activating the plugin first) and present single-row switches,
  open-collection tri-state controls, `profile`- and `device`-scoped preference choices,
  and read-only detail links in one unified page.
- **Live layout preview and shared draft**: compare startup and right-panel layouts
  under **Appearance and layout** (searchable via `layout preview`), expand **Show changes** to inspect installations,
  toggles, preferences, and affected presets, revert individual items, or cancel the whole draft.
- **Edit device-scoped preferences**: changes such as **Default session list view**, **Hide session list**,
  and **Default watched sessions view** switch the current page immediately and persist on this device.
  Same-origin changes or plugin remounts keep your draft visible and ask you to review before overwriting.

DSH's native plugin switches always remain the source of truth.
After applying, you can continue adjusting plugins anywhere; disabling, refreshing,
or removing this plugin keeps your configuration intact.
Select **Open Plugins** next to the heading to jump directly to DSH's native plugin manager.
With Atlas Universe enabled, this link moves between Settings and Universe instead.

## Optional Atlas Universe integration

When **Atlas Universe** (`@miorin/dsh-atlas-universe`) is enabled:

- Confirmed DSH-incompatible plugins display **View in Universe** beside the affected setting;
  returning in the same client keeps your draft.
- **More improvements to try** at the bottom of Settings lists up to three uninstalled features
  with **Show others** and **View**.
  Browsing suggestions uses only the local catalog and never queries registries, installs plugins,
  or modifies pending drafts.
- When Universe is absent or disabled, these hints and suggestions collapse cleanly without affecting other settings.

## Build from source

Use Node.js 22.18 or newer and pnpm.
Run `pnpm install --frozen-lockfile`, `npm test`, and `npm run check`.

[Product design](DESIGN.md) · [Project documentation](docs/README.md)
