# dsh-atlas-profile

[简体中文](README.zh.md)

Install and enable this plugin on its own, then open **Settings → Atlas**
to configure independent DeepSeek Harness plugins by experience:

- **Follow the guide**: a first visit asks a few questions about projects,
  waiting and wrapping up, then lets you review.
  A phone gets one more, about the window.
  A last step, **Speed up**, introduces the plugins that change your habits, with none of them chosen for you.
  Skip any step, or use **Select common presets** to stage the common presets that suit this device in one click.
  Plugins only change when you apply at the end.
  Afterwards this device opens **All settings** first, and you can return to the guide at any time.
- **Browse bundled presets and DSH tweaks offline**: search and combine ten bundled presets,
  such as **Switch projects**, **Handle approvals and questions**,
  **Understand this turn’s changes**, **Carry context over**, and **Trim the session list**,
  plus a dedicated **DSH tweaks** section grouping lightweight DSH interaction, session, appearance,
  shortcut, preset, and plugin-management tweaks with per-group tri-state toggles.
  Choosing **Review installation** checks compatible versions for the current DSH release line
  in a native confirmation dialog; choosing **Install and apply** installs and enables each package directly,
  saving staged device preferences in the same pass.
- **Turn settings on without second thoughts**: settings that change familiar actions
  or are still experimental wait in **Read before turning on**, each with the notice its plugin wrote.
  Common presets and group switches skip them, and the guide keeps them to its **Speed up** step.
- **Fold the presets**: select the **Your workspace** heading to fold the cards at the top.
  This device remembers your choice.
- **Keep platform-specific settings out of the way**: settings whose plugin declares a `platform`
  in `atlas/settings.json`, such as `mobile` or `macos`, wait in **Platform-specific settings**
  at the bottom of the page, one folded section per platform.
  The section for this device comes first and unfolds.
  On a computer, the guide and **Select common presets** leave out **Use DSH on a phone**.
- **Discover settings from installed plugins automatically**: read `atlas/settings.json` directly
  from each installed package (without activating the plugin first) and present single-row switches,
  open-collection tri-state controls, `profile`- and `device`-scoped preference choices,
  and read-only detail links in one unified page.
- **Live layout preview and shared draft**: compare startup and right-panel layouts
  under **Appearance and layout** (searchable via `layout preview`), expand **Show changes** to inspect installations,
  toggles, preferences, and affected presets, revert individual items, or cancel the whole draft.
- **Pick up a habit**: each tip explains one way of working, such as keeping conclusions
  in the workspace before archiving a session.
  **Ask the assistant to add it to AGENTS.md** prepares a prompt in a new session for you to review and send.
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

- When reviewing an installation, look for a notice icon next to plugins that significantly change how you work.
  Select the icon to see what changes.
- Confirmed DSH-incompatible plugins display **View in Universe** beside the affected setting;
  returning in the same client keeps your draft.
- **More improvements to try** at the bottom of Settings lists up to three uninstalled features
  with **Show others** and **View**.
  Browsing suggestions uses only the local catalog and never queries registries, installs plugins,
  or modifies pending drafts.
- Inside Universe, the list button beside a setting unfolds its plugin in the list without leaving the page.
- With **Two-way locate** on in Universe, click a setting or preset to find its plugins
  in the list, or click a plugin there to find its settings here.
  Click again for the next match.
- When Universe is absent or disabled, these hints and suggestions collapse cleanly without affecting other settings.

## Build from source

Use Node.js 22.18 or newer and pnpm.
Run `pnpm install --frozen-lockfile`, `npm test`, and `npm run check`.

[Product design](DESIGN.md) · [Project documentation](docs/README.md)
