# dsh-atlas-profile

[简体中文](README.zh.md)

Open **Settings → Atlas** in DeepSeek Harness to choose how to switch sessions,
organize the left sidebar and open the right panel.
Change one setting or combine tasks, then preview the layout before applying.

Requires DeepSeek Harness `0.2.2-rc.5` or newer. This plugin comes with `@miorin/dsh-atlas-atlas`.
If you do not use the manager, run `pnpm install` in this directory and link the directory from **Plugins**.
Choose one installation method. Both provide the same settings section.

## Try combining two tasks

1. Open **Start with a task** and choose **Make room for chat**.
   The left sidebar starts collapsed.
   You can still see session counts and use quick search to find a session by an earlier title.
2. Add **Read several files in a row**. Expand the left sidebar when you need a file.
   On wide screens, the preview covers the conversation and leaves the file list in reach.
3. Compare the layout at startup with the layout when the right panel opens.
   Adjust the sections for watched sessions, workspace files or background jobs,
   then review the list and select **Apply changes**.

Discarding a draft leaves your settings unchanged.
**Hide the regular session list** and **Open quick search from counts** apply only on this device.

Atlas changes only the selected features in active bundles.
It asks separately before installing new bundles from npm.
When Atlas enables or re-enables a bundle, its default features may load briefly
before Atlas turns off the ones you didn’t select.

Select **×** to dismiss the current message without changing your settings or draft.
After a successful update, **Restore previous settings** remains available at the bottom
of the page even after you dismiss the message.
Select it to load the previous values into a draft.
Apply that draft to restore the settings. Installed bundles stay in place.
Refreshing the page or disabling this plugin clears the saved values for that last change.

Select **Manage all modules** at the bottom to manage individual features, upload brand images or remove bundles.
If the module manager is missing, the link opens the plugin list.
Disabling **Profile Modular Improvement Plan** in **Plugins** removes the settings section.
Other modules keep their existing settings and continue running.

[Project documentation](docs/README.md)
