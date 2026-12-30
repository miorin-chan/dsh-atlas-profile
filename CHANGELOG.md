# Changelog

## 0.2.11 — 2026-12-30

- Recognize `@miorin/dsh-shortcut-swap` in shortcut settings.

## 0.2.10 — 2026-12-30

- Group mobile and plugin page controls into two bundles and retire the agent switch.
  Keep both composer options opt-in.

## 0.2.9 — 2026-12-29

- Offer Workspace commands as a standalone switch with a workflow notice and a link to the commands menu.
- Keep the independent developer recovery tool outside the Profile categories.

## 0.2.8 — 2026-12-29

- Remove embedded leaf package versions and unticketed install fallbacks from the offline catalog snapshot.
- Refresh catalog metadata and icons for the finalized DSH `0.4.0` lineup.

## 0.2.7 — 2026-12-29

- Support bundle sub-plugin row bindings and item-level `flags` in the Atlas settings contract and planner.
- Switch activity presets and landmarks to the built-in sub-plugins
  of `@miorin/dsh-activity-hub` `0.1.4` (`./background-jobs`, `./approval`, and `./question`)
  and retire the three standalone activity collector packages from the bundled catalog (`68 -> 65`).
- Refresh `@miorin/dsh-plugin-search` to `0.1.4` in the bundled catalog so retired activity collector names route
  to `@miorin/dsh-activity-hub`.

## 0.2.6 — 2026-12-29

- Remove retired **Local Instruct Models** (`@miorin/dsh-local-instruct-models`) from the surface mappings
  and refresh **Draft glossary** (`@miorin/dsh-draft-glossary`) copy in the bundled catalog.
- Mark **Close shortcuts** (`@miorin/dsh-close-shortcuts`) as macOS-only and sync its DSH version range
  in the bundled catalog.

## 0.2.5 — 2026-12-28

- Include **Desktop input** (`@miorin/dsh-desktop-input` `0.1.3`) in the bundled catalog
  under **Writing and dictation**, **Read before turning on**, and the guide **Speed up** step.
- Adopt shared client micro-UI and diagnostic formatting helpers from `@miorin/dsh-client-micro-ui` `0.1.1`
  and `@miorin/dsh-plugin-manager-ui` `0.1.1`.

## 0.2.4 — 2026-12-28

- Refresh the bundled catalog with the new patch versions of 48 plugins.

## 0.2.3 — 2026-12-28

- Move settings that change familiar actions or are still experimental into **Read before turning on**,
  each with the notice its plugin wrote.
  Common presets and group switches skip them, so everything else can be turned on without second thoughts.
- Add a last step to the guide, **Speed up**, for plugins that change your habits.
  None is chosen for you.
- Fold the preset cards by selecting the **Your workspace** heading.
  This device remembers your choice.
- Show platform icons, and keep settings made for other devices in **Platform-specific settings** with their notices.
- Show in the installation review which plugins significantly change how you work.
- Accept package-wide `flags` in Atlas declarations.
  Earlier versions reject a declaration that carries them, so update Atlas Profile before the plugins it configures.
- Follow the rename of **Swipe back** to `@miorin/dsh-mobile-swipe-back`.
- Load the settings page from its own file on first opening, so DSH starts with less to load.
- Redact more kinds of file paths in diagnostics, and stop showing raw error text.

## 0.2.2 — 2026-12-26

- Install missing preset plugins, DSH tweaks, and Atlas Universe by the exact version shown in preview,
  so package-manager release-age filters cannot substitute an older incompatible release.
- Surface sanitized host and package-manager error details on failed preview, apply, direct-enable,
  and Atlas Universe install items.

## 0.2.1 — 2026-12-26

- Fold **Session menu** into **Sidebar list**, where the menu of a session opens.
  **Session title history** and **View archived chats** now count as sidebar features on the DSH map
  and in the location filter.
- **Take me there** now rings the sidebar list for features that live in it, instead of falling back
  to the map or pointing at the unrelated ⋯ menu in the title bar.
- Include **Compact top bar** in the bundled catalog under **Layout and appearance**.

- Add four presets. **Understand this turn’s changes** lists the files of this turn beside diffs, commits and branches.
  **Carry context over** restarts from a message, mentions a past session or distills a long one.
  **Trim the session list** keeps sessions that need attention, with drafts and unread ones among them.
  **Switch models and agents** covers models, the agent preset of a session and the default of each workspace.
- Give presets short names that state what they are for, and leave the how to their descriptions: **Switch projects**,
  **Find sessions**, and **Handle approvals and questions** (earlier **Handle pending tasks in the sidebar**).
- **Switch projects** now includes Workspace Switcher, which does the switching,
  and **Find sessions** can read archived sessions.
- **Work in the background** now plays a sound when a reply is done or needs you.
- **Select common presets** keeps to the presets it had.
  The new ones are chosen one by one.
- Explain the shortcuts of Workspace Switcher after it is applied, instead of pointing at DSH's own search button.
  The DSH map no longer places it in the title bar, where it only appears on request.
- Generate the bundled Profile catalog from workspace plugin manifests at release time instead
  of syncing a hand-maintained tweak list; installed plugins still override it with their own declarations.
- Share the partly-on group switch with Atlas Dev; its look and gestures stay the same.
- Credit the native DSH controls that the switch follows in `THIRD-PARTY-NOTICES.md`.
- Add the DSH map to the guide, and collect settings for one platform in a section of their own.
- Stop offering Atlas Universe when another plugin already includes it.
- Tidy the spacing, borders, type sizes and line breaks of the guide and All settings, on wide and narrow screens.
  Regions of the DSH map carry their names inside, and numbered pins stay clear of its frame.
- Quiet both views: plain text replaces the location pills, repeated counts and headings are gone,
  and an uninstalled or pending plugin says so beside its title.
- Stack the workspace presets in one column at every width.
- Put the view switch and the search field on one line, with both filters inside the field.
  The switch makes room while a search is under way.
- Include **Last interaction time** in the bundled catalog under **Sessions**.
- Mark a guide step as done only when it was answered.
- Reword install counts and the welcome summary so that they read correctly for one item in every language.
- Reword the archive preset (“After a session is archived” / 「当会话归档之后」) and the wrap-up guide step subtitle.

## 0.2.0 — 2026-12-22

- Replace the legacy `@miorin/dsh-atlas-atlas` managed path with standalone Atlas settings discovery,
  shared draft planning, per-item apply outcomes, and cross-plugin layout previews.
- Add a five-question guided setup with quick-select and habit tips, presets for archiving and phone use,
  and a DSH tweaks section with a direct-enable install flow.
- Integrate with `@miorin/dsh-atlas-universe` via an install banner, optional suggestions and compatibility notices,
  and two-way navigation between Profile settings and Universe.
- Sync bundled preset, fallback, and tweak metadata across all released `dsh-0.3.0` member plugins,
  shorten the plugin detail page, and align eight-locale copy with host terminology.

## 0.1.5 — 2026-12-20

- Search ten groups by activity, scenario, localized plugin title or package name.
  All 55 members have one home. Settings can request 54 and links to management for the other one.
  Local plugin reload is gone. Plugin search lists local bundles and uninstalls disabled ones.
- Select Draft glossary and Local Instruct Models independently of Qwen3-ASR and Dictation refinement
  under Voice and proofreading.
- Choose a mix of inbox items, workspace labels or file tools.
  Review shared requests before applying.
- Compare layouts under Appearance and layout.
  See examples beside individual settings and preview list and counter changes.
- Stage list, counter and wide layout preferences alongside plugin requests.
  Open a running plugin's own controls with a separate save notice.
- Pair with `@miorin/dsh-atlas-atlas` 0.2.12 using request protocol 2.

## 0.1.4 — 2026-12-20

- Use the page fetch when the DSH Desktop transport object has no `fetch` method,
  so the Settings section can read Atlas requests in the desktop app.
- Combine four tasks and adjust work habits across 32 independent plugins.
  Keep startup collapse as a separate opt-in, preserving existing choices when tasks change.
  Include Activity hub so background jobs have a place to appear.
- Pair Settings with `@miorin/dsh-atlas-atlas` 0.2.11 using Atlas request protocol 1.
  Legacy aggregate bundles are incompatible.
- Reject incompatible responses and mismatched package names before approving changes.
  Keep the draft when a preview fails and require fresh confirmation after recovery.
- Update the eight localized descriptions and details, remove the local development dependency,
  and check for obsolete generated modules during builds.

## 0.1.3 — 2026-12-19

- Compose Atlas settings with live previews, scoped changes, a compact native action bar, direct links
  to sidebar view settings, and clean reconciliation after plugin changes without spurious override warnings.
- Sync member catalogs for List Atlas (`@miorin/dsh-approval-inbox`),
  Mobile Atlas (`@miorin/dsh-mobile-composer-focus`), Workspace Atlas (`@miorin/dsh-workspace-after-archive`),
  and Session Atlas (`@miorin/dsh-agent-preset-switch`, `@miorin/dsh-model-presets`).

## 0.1.2 — 2026-12-17

- Follow the Continuity Atlas VCS member package rename from `@miorin/dsh-vcs-panel`
  to `@miorin/dsh-repo-atelier` (row ID `dsh-vcs-panel` unchanged).

## 0.1.1 — 2026-12-15

- Pass an options object to pluginManager.listBundles on DSH 0.3.0.
