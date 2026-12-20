# dsh-atlas-profile

[简体中文](README.zh.md)

Open **Settings → Atlas** in DeepSeek Harness to choose how to switch sessions,
organize the left sidebar and open the right panel.
Change one setting or combine tasks, then preview the layout before applying.

Requires DeepSeek Harness `0.2.2-rc.5` or newer. This plugin comes with `@miorin/dsh-atlas-atlas`.
If you do not use the manager, link the built plugin directory from **Plugins**.
Choose one installation method. Both provide the same settings section.

## Try combining two tasks

1. Open **Start with a task** and choose **Make room for chat**.
   The left sidebar starts collapsed.
   You can still see session counts and use quick search to find a session by an earlier title.
2. Add **Read several files in a row**. Expand the left sidebar when you need a file.
   On wide screens, the preview covers the conversation and leaves the file list in reach.
3. Compare the layout at startup with the layout when the right panel opens.
   Adjust the sections for watched sessions, workspace files or background jobs.

**Hide the regular session list** and **Open quick search from counts** apply only on this device.

Under **What should the expanded sidebar show?**, use the arrows beside watched sessions,
files or background jobs to open the plugin details and set how each section starts.
Find **Session list views** under **Fine-tune**, or choose the default list view in **Settings → General**.
For ACP sessions, open the Runtime Modular Improvement Plan from **External runtimes**.
Each section uses its own default on the next page load.
Changing tasks preserves these preferences.

## Review and apply changes

The action bar appears only when you have a draft or a message.
It sits flush with the bottom of the settings pane.
Buttons can wrap to another line on touchscreens or when labels are long.

The list of changes starts collapsed. Select **Show changes** on the left to expand it above the bar.
The single-column list pairs each setting’s current value with its proposed value.
Use the curved arrow in a row to revert just that change or **Hide changes** to collapse the list.

The **Apply changes** button on the right shows how many settings will change.
Select it to save your changes or select **Cancel** to discard your draft and leave your settings unchanged.

If your changes require new bundles, the count moves to **Show changes**.
Select **Review installation** on the right. The DSH confirmation dialog lists the npm package names
and explains that restoring settings keeps the bundles installed.
Select **Install and apply** to proceed.
Canceling the dialog keeps your draft.

Atlas changes only the selected features in active bundles.
Before enabling or re-enabling a bundle, Atlas warns that default features may load briefly.
Atlas then turns off the ones you didn’t select.

After a successful update, Atlas shows how many changes it applied.
If some changes are still unconfirmed, select **Check again** to read the latest settings without saving again.
Atlas removes confirmed changes from the list.
Select **×** to dismiss a message without changing your settings or draft.
Dismissed messages stay hidden when you reopen Settings.

## Restore settings or manage modules

**Restore previous settings** remains available at the bottom of the page after you dismiss the message.
Select it to load the previous values into a draft and expand the list for review.
Apply that draft to restore the settings. Installed bundles stay in place.
Refreshing the page or disabling this plugin clears the saved values for that last change.

Select **Manage all modules** beside the page title to manage individual features,
upload brand images or remove bundles.
If the module manager is missing, **Open Plugins** takes you to the plugin list.
Disabling **Profile Modular Improvement Plan** in **Plugins** removes the settings section.
Other modules keep their existing settings and continue running.

## Build from source

Use Node.js 22.18 or newer and pnpm. Keep `@miorin/dsh-session-list` at `../../packages/dsh-session-list`.
From this plugin directory, run `pnpm --dir ../../packages/dsh-session-list install --frozen-lockfile`
and then `pnpm install --frozen-lockfile`.
The build includes the shared device preference helpers.
Users need no separate installation of the library.

[Project documentation](docs/README.md)
