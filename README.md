# dsh-atlas-profile

[简体中文](README.zh.md)

Install and enable this plugin on its own, then open **Settings → Atlas**
to configure independent DeepSeek Harness plugins by experience:

- **Follow the guide**: a first visit asks six questions about projects, tracking and reading,
  writing and voice, wrapping up, agents, and the window, then lets you review.
  A last step, **Speed up**, introduces the plugins that change your habits, with none of them chosen for you.
  Skip any step, or use **Select common presets** to stage the common presets that suit this device in one click.
  Plugins only change when you apply at the end.
  Afterwards this device opens **All settings** first, and you can return to the guide at any time.
- **Browse 13 bundled presets and 59 plugins offline**.
  Search and combine thirteen bundled presets, such as **Switch projects**,
  **Understand this turn’s changes**, **Read diagrams, code size, and papers**,
  **Jot notes and assist replies**, **Voice dictation and text polish**, and **Trim the session list**,
  organized across nine unified purpose groups (including **Voice and text processing**) shared with Atlas Universe.
  Filter by DSH Map location or **Tweaks only**, toggle entire groups with tri-state switches,
  and install or toggle standalone tools individually (kept out of group tri-state switches).
  Choosing **Review installation** checks compatible versions for the current DSH release line
  in a native confirmation dialog; choosing **Install and apply** installs and enables each package directly,
  saving staged profile and device preferences in the same pass.
- **Turn settings on without second thoughts**: settings that change familiar actions
  or are still experimental wait in **Read before turning on**, each with the notice its plugin wrote.
  Common presets and group switches skip them, and the guide keeps them to its **Speed up** step.
- **Fold the presets**: select the **Your workspace** heading to fold the cards at the top.
  This device remembers your choice.
- **Show only plugins that suit this device**: settings and presets whose plugins declare `flags.platforms`
  in `atlas/settings.json` (such as `mobile` or `macos`) appear directly in their purpose groups
  with platform icons when they match this device, and stay hidden on other devices across the guide,
  purpose groups, search, DSH Map counts, two-way locate, and Universe suggestions.
  Use Atlas Universe to browse plugins made for other platforms.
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
- **Choose default views for the session list and watched sessions.** Applying a new default switches
  this page immediately and saves the choice for new pages using this profile.
  Other open pages show the new saved value in Settings and keep their temporary views.
  If the plugin stops while you are editing, revert the draft for that view and choose again after it restarts.
  **Hide session list** stays on this device.
  Older plugins may also store their default views on this device.

DSH's native plugin switches always remain the source of truth.
After applying, you can continue adjusting plugins anywhere; disabling, refreshing,
or removing this plugin keeps your configuration intact.
Select **Open Plugins** next to the heading to jump directly to DSH's native plugin manager.
With Atlas Universe enabled, this link moves between Settings and Universe instead.

## Profile and data

Open **Profile and data** at the bottom of **All settings**.
Select the local `DSH_HOME` directory containing `profiles` and `storages`,
then enter the profile name, such as `desktop` or `web`.
For personal glossaries, add the folders containing `.dsh/glossary-extract/plan.json` in order.
Download the JSON archive to save the profile, global patch, notes and attachments, voice preferences,
personal glossaries and this browser’s custom Whale post image.

Import only archives you trust.
They can contain private text, attachments, local paths and settings that DSH interprets on startup.
Stop the target DSH instance first.
From another instance select **Import**, the destination home, profile name and archive.
Supply glossary roots in the same order. Browser assets go to the current browser.
Resolve reported conflicts yourself before retrying.
Reinstall plugin dependencies separately and check local links and glossary paths.

For browsers without folder access, run these commands in the built plugin directory with Node.js 22.18 or newer.
Start with empty destination directories. Repeat `--glossary ROOT` for each personal glossary.
To include browser assets, export the local asset file in the panel, pass `--client FILE`
as input on export and a new `--client FILE` as output on import, then load that file in the destination browser.

```sh
node lib/transfer-cli.js export --home ./source --profile web --file profile.json
node lib/transfer-cli.js import --home ./destination --profile web --file profile.json
```

The archive covers the default JSON storage layout.
It excludes installed code, saved grants, credential stores, sessions and projects.
Known sensitive settings stop the transfer.
Free text can still contain secrets.

## Export settings

Select **Export settings** at the bottom of **All settings** to review saved switches and preferences in full screen.
Device preferences are opt-in. Expand **File preview** to inspect your selection, then choose **Download JSON**.
Press `Esc` to return with your draft intact.
This selection cannot be imported as a full archive.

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
