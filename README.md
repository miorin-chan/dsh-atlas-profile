# dsh-atlas-profile

[简体中文](README.zh.md)

## Standalone development build

Install this plugin on its own with an Atlas-compatible build of **Three sidebar list modes**.
In **Settings → Atlas**, choose **All**, **Collapsed** or **Needs attention** and apply.
The list switches immediately on this page and opens in that view next time on this device.
When you see **Using default**, you can select **Needs attention** again to save it explicitly.
If another window changes the setting, cancel the conflicting draft and review the saved view.
Canceling keeps any changes already saved.

If Atlas Universe is enabled and reports that the list plugin is incompatible with your DSH version,
select **View in Universe** beside the default view.
Reopen Settings in the same client to review your draft.

## Discover more improvements in Settings

This development build supports Universe suggestions in both standalone and grouped settings.
In grouped settings, suggestions appear below the last group and above the action bar.
When Universe has suggestions, **More improvements to try** shows up to three features,
even if you have no settings to edit yet.
Select **Show others** for another group or **View** to see one feature in Universe.
Reopening Settings in the same client keeps your draft and the current suggestions in order.
Installed features drop out. Refreshing the page clears the in-memory suggestion order.
Browsing suggestions uses the local catalog and never checks the registry,
installs or enables plugins, or changes versions.
Suggestion controls pause while settings are being applied.

## Version bundled with the manager

Install and enable `@miorin/dsh-atlas-atlas` 0.2.12 in DeepSeek Harness, then open **Settings → Atlas**.
The manager includes this settings plugin (0.1.5).
Both use Atlas request protocol 2.
If requests cannot be read, use **Open Plugins** to check that the matching manager is enabled.

## Start with everyday tasks

Choose **Find sessions quickly** to search by previous titles or **Work in the background**
to follow jobs in Activity hub.
Both use the session counter. Removing either request keeps the other one active.
**Switch between projects** adds workspace labels and list views.
**Review files and changes** brings together file browsing and version history.

Browse ten groups under **Customize how you work** or search by activity, task, plugin title or package name.
Try selecting only approvals in the sidebar. The switch moves to the middle.
Move it right to request all three items or left to clear them.
You can restore your previous selection.
**Collapse on launch** is off by default and stays independent of all four tasks.
If a previous task enabled it, you can turn it off here.
Its source is **Startup layout**.

Under **Voice and proofreading**, choose local transcription, dictation refinement,
draft glossary checks, and local instruct models separately.
You can check typed or pasted terms with voice input off.
Any speech engine works with dictation refinement.
Choose a model and decide whether to share custom terms in the refinement plugin,
and download local weights only when you ask inside Local Instruct Models.

Select a task or adjust its switches individually.
The checkbox shows a partial selection after a manual edit.
Each row shows the current state and saved requests separately from your draft.
Manual stops in **Plugins → Installed** take priority.
Check both bundle and component switches there.

## Review, apply and restore

- Open **Appearance and layout** to compare startup with the right pane open.
  Illustrations beside individual settings show how they work.
  List and counter examples follow your draft.
- Expand **Show changes** to see what will be installed, started or stopped.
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

Settings covers 55 plugins. Request 54 directly and find a link to shortcut swapping under **Miscellaneous**.
You can stage the two default list views, list visibility and counter action on this device.
Once the wide panel plugin is running and its configuration is writable, you can also choose a layout mode.
Embedded plugin panels with a separate save notice keep their own changes when you cancel or restore a draft.

Legacy aggregate bundles are incompatible.
The settings page neither manages them nor imports their settings.

## Build from source

Use Node.js 22.18 or newer and pnpm.
Run `pnpm install --frozen-lockfile`, `npm test` and `npm run check`.

[Project documentation](docs/README.md)
