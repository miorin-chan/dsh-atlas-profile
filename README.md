# dsh-atlas-profile

[简体中文](README.zh.md)

Install and enable `@miorin/dsh-atlas-atlas` 0.2.11 in DeepSeek Harness, then open **Settings → Atlas**.
The manager includes this settings plugin (0.1.4).
Both use Atlas request protocol 1.
If requests cannot be read, use **Open Plugins** to check that the matching manager is enabled.

## Start with everyday tasks

Choose **Find sessions quickly** to search by previous titles or **Work in the background**
to follow jobs in Activity hub.
Both use the session counter. Removing either request keeps the other one active.
**Switch between projects** adds workspace labels and list views.
**Review files and changes** brings together file browsing and version history.

Expand a task to adjust its selection.
Under **Work habits**, mark drafts, save follow-ups or translate messages.
Choose layout changes individually at the bottom of the page.
**Collapse on launch** is off by default and stays independent of all four tasks.
If a previous task enabled it, you can turn it off here.
Its source is **Startup layout**.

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

Settings covers 32 independent plugins. Choose the wide panel mode in its plugin details.
The illustration shows the mode that keeps the left sidebar visible.
Adjust device preferences such as hiding the regular list or clicking counters in their original plugins.

Legacy aggregate bundles are incompatible.
The settings page neither manages them nor imports their settings.

## Build from source

Use Node.js 22.18 or newer and pnpm.
Run `pnpm install --frozen-lockfile`, `npm test` and `npm run check`.

[Project documentation](docs/README.md)
