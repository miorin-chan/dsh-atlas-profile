# dsh-atlas-profile

[简体中文](README.zh.md)

Install and enable this plugin on its own, then open **Settings → Atlas**
to configure independent DeepSeek Harness plugins by experience:

- **Follow the guide**: a first visit asks six questions about projects, tracking and reading,
  writing and voice, wrapping up, agents, and the window, then lets you review.
  A last step, **Pick one by one**, introduces plugins that change default actions, with none chosen for you.
  Skip any step, or use **Select common presets** to stage the common presets that suit this device in one click.
  Plugins only change when you apply at the end.
  Afterwards this device opens **All settings** first, and you can return to the guide at any time.
- **Browse 13 bundled presets and 60 plugins offline**.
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
  Common presets and group switches skip them, and the guide keeps them to its **Pick one by one** step.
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

Select the **Import and export ↗** row at the bottom of **All settings**.
The **Export** and **Import** tabs keep their selections until you leave the page.
Press `Esc` to return without losing your settings draft.

**Export** previews the running DSH home folder and current profile automatically, including a custom `DSH_HOME`.
Choose another profile from the list, or click **Change** to use another folder containing `profiles`.
For personal glossaries, add the folders containing `.dsh/glossary-extract/plan.json` in order.
Review the summary and size, then click **Export** at the top right to save `atlas-profile.zip`.
Select **Refresh preview** first to include more recent changes.
Unzip it to browse the original files. Keep the file private.
It may contain personal text, attachments, local paths and settings that DSH interprets on startup.

To **import**, choose a trusted ZIP archive and review its contents.
Stop the destination DSH instance. From another instance, select the destination home folder.
Keep the original profile name or choose a new one.
Supply glossary roots in the original order. Browser assets go to the current browser.
Resolve any conflicts and select **Check again**, then click **Import** at the top right to write the data.
Reinstall plugin dependencies separately and check local links and glossary paths.

Browsers without a folder picker can still export profiles from the running DSH home folder.
In those browsers, use the following commands to import a profile or include separate glossary folders.
Run them in the built plugin directory with Node.js 22.18 or newer.
Omit `--home` on export to use `DSH_HOME` or `~/.dsh`.
Import always requires an explicit destination. Start with empty destination directories.
Repeat `--glossary ROOT` for each personal glossary.
To include browser assets, export `atlas-client.zip` in the panel, pass `--client FILE` as input on export
and a new `--client FILE` as output on import, then load that file in the destination browser.

```sh
node lib/transfer-cli.js export --home ./source --profile web --file profile.zip
node lib/transfer-cli.js import --home ./destination --profile web --file profile.zip
```

The archive covers the default JSON storage layout.
It excludes installed code, saved grants, credential stores, sessions and projects.
Known sensitive settings stop the transfer.
Free text can still contain secrets.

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
