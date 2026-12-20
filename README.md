# dsh-atlas-profile

[简体中文](README.zh.md)

Open **Settings → Atlas** in DeepSeek Harness.
This source revision requires the matching `@miorin/dsh-atlas-atlas` manager and its request service.
The manager includes this settings plugin.
If the service is unavailable, open **Plugins** to check the manager.

## Combine two tasks

**Make room for chat** collapses the sidebar on launch and requests quick search,
previous title lookup and session counts.
**Work in the background** requests background jobs and the same session counts.
Both tasks share one counter. Removing either request keeps the other one active.

Every plugin in these tasks can also be enabled from a topic.
The Workspace Modular Improvement Plan provides quick search, and the Visual Modular Improvement Plan can collapse
the sidebar on launch. The Session Modular Improvement Plan offers previous title lookup.
The List Modular Improvement Plan includes counts and background jobs.
Each task keeps its own selection even if a topic already runs the plugin.
When you restore settings, expand the changes to see which plugins will keep running and who still needs them.

Select a task or adjust its switches individually.
The checkbox shows a partial selection after a manual edit.
Each row shows the current state and saved requests separately from your draft.
Manual stops in **Plugins → Installed** take priority.
Check both bundle and component switches there.

## Review, apply and restore

- Preview the layout and expand **Show changes** to see what will be installed, started or stopped.
  A new request for a running plugin counts as a change.
  Use the curved arrow to reset one row.
- **Cancel** discards the draft. If installation is needed, **Review installation** lists the packages.
  Canceling this dialog keeps the draft.
  Only **Install and apply** authorizes installation.
- If another window changed the same request, reset the affected row or cancel the draft and select again.
  If a shared plugin would now stop, review the revised plan before applying.
- **Restore previous settings** opens an editable draft for the last saved requests in this window.
  Review it and apply again. Other sources keep their requests.
  Installed plugins stay installed.

Closing Settings keeps the draft in memory.
Refreshing the page or disabling this plugin clears the draft and restore record.
Saved requests and independent plugins remain in place.

The two tasks cover five independent plugins. Other tasks and device preferences are still pending.
The settings page does not install or change legacy aggregate bundles.

## Build from source

Use Node.js 22.18 or newer and pnpm.
Keep `@miorin/dsh-session-list` at `../../packages/dsh-session-list` for the development dependency.
Run `pnpm install --frozen-lockfile`, `npm test` and `npm run check`.

[Project documentation](docs/README.md)
