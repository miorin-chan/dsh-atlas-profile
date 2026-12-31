import { knobTriSwitchCss } from '@miorin/dsh-plugin-knobs-ui'
import { PROFILE_OWNER } from '../lib/contract.js'

const BASE_CSS = `
[data-atlas-profile] {
  --ap-accent: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary));
  --ap-secondary: var(--dsw-alias-label-secondary);
  --ap-divider: .5px solid var(--dsw-alias-border-l2);
  --ap-icon: 28px;
  --ap-card-border: .5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));
  --ap-card-radius: var(--dsw-radius-xl, 16px);
  --ap-on-accent: var(--dsw-alias-label-primary-foreground, #fff);
  --ap-inset: 16px;
  /* A chevron or checkbox and its gap. Whatever belongs to a title starts where the title does. */
  --ap-indent: 22px;
  --ap-check-indent: 26px;
  container: atlas-profile / inline-size;
  min-width: 0;
  padding-top: 8px;
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: 22px;
  overflow-wrap: anywhere;
}
[data-atlas-profile] :where(h2,h3,p,fieldset,figure,ul) { min-width: 0; margin: 0; padding: 0; border: 0; }
[data-atlas-profile] h2 { font-size: 18px; line-height: 28px; font-weight: 500; }
[data-atlas-profile] > :is(h2,.ap-title) { margin-bottom: 24px; }
[data-atlas-profile] .ap-manage {
  color: var(--ap-secondary); margin-inline-start: auto; padding-inline: 6px; height: auto; min-height: 28px;
}
[data-atlas-profile] h3 { font-size: 13px; line-height: 22px; font-weight: 500; }
[data-atlas-profile] :where(p,small,figcaption) { font-size: 12px; line-height: 18px; font-weight: 400; color: var(--ap-secondary); }
[data-atlas-profile] small { display: block; margin-top: 4px; }
[data-atlas-profile] :where(button,input) { scroll-margin-block: 32px 200px; }
[data-atlas-profile] :where(button,label) { overflow-wrap: anywhere; -webkit-tap-highlight-color: transparent; }
[data-atlas-profile] :where(button:not([role])):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--ap-accent));
  outline-offset: 2px;
}
[data-atlas-profile] :is(.ap-row,.ap-message,.ap-changes li,.ap-outcomes li,.ap-toggle label) {
  display: flex; align-items: center; gap: 8px;
}
[data-atlas-profile] .ap-row { flex-wrap: wrap; justify-content: space-between; }
[data-atlas-profile] .ap-heading { margin-bottom: 10px; }
[data-atlas-profile] .ap-more { margin-top: 28px; }
[data-atlas-profile] .ap-section {
  padding-inline: var(--ap-inset);
  border: var(--ap-card-border);
  border-radius: var(--ap-card-radius);
  background: var(--dsw-alias-settings-card-fill, transparent);
}
[data-atlas-profile] .ap-item + .ap-item { border-top: var(--ap-divider); }
[data-atlas-suggestions] .ap-item { padding-block: 8px; }
[data-atlas-suggestions] .ap-item > span { min-width: 0; flex: 1 1 9em; }
[data-atlas-profile] :is(.ap-group,.ap-composite) > summary {
  display: flex; align-items: center; gap: 8px; min-height: 46px; padding-block: 6px; box-sizing: border-box;
  list-style: none; cursor: pointer; scroll-margin-block: 32px 200px;
}
[data-atlas-profile] :is(.ap-group,.ap-composite) > summary::-webkit-details-marker { display: none; }
[data-atlas-profile] .ap-group > summary > small { margin: 0 0 0 auto; text-align: end; max-width: 50%; }
[data-atlas-profile] :is(.ap-group,.ap-composite) > summary:focus-visible { outline: 2px solid var(--ap-accent); outline-offset: -2px; }
[data-atlas-profile] :is(.ap-group,.ap-composite):not([open]) > summary .ap-chevron { transform: rotate(180deg); }
[data-atlas-profile] :is(.ap-feature,.ap-composite,.ap-link) { margin-inline-start: var(--ap-indent); border-top: var(--ap-divider); }
[data-atlas-profile] .ap-section > .ap-composite { margin-inline-start: 0; border-top: 0; }
[data-atlas-profile] .ap-section > .ap-composite + .ap-composite { border-top: var(--ap-divider); }
[data-atlas-profile] .ap-composite > summary { padding-block: 10px; }
[data-atlas-profile] .ap-tweaks-head { margin-bottom: 10px; }
/* A platform's own presets read like the rows beside them, one per line. */
[data-atlas-profile] .ap-group > .ap-scene-list { gap: 4px; margin: 0 -8px 8px 8px; }
[data-atlas-profile] .ap-group > .ap-scene-list .ap-scene:not(:has(input:is(:checked,:indeterminate):enabled)) { border-color: transparent; }
[data-atlas-profile] .ap-tweaks-head p { margin-top: 2px; }
/* The heading of the presets folds them. It keeps the size and place of the other headings. */
[data-atlas-profile] .ap-scenes > summary {
  display: flex; align-items: center; gap: 6px; list-style: none; cursor: pointer; border-radius: 4px; scroll-margin-block: 32px 200px;
}
[data-atlas-profile] .ap-scenes > summary::-webkit-details-marker { display: none; }
[data-atlas-profile] .ap-scenes > summary > small { margin: 0 0 0 auto; text-align: end; }
[data-atlas-profile] .ap-scenes > summary:focus-visible { outline: 2px solid var(--ap-accent); outline-offset: 2px; }
[data-atlas-profile] .ap-scenes[open] > summary { margin-bottom: 10px; }
[data-atlas-profile] .ap-scenes:not([open]) > summary .ap-chevron { transform: rotate(180deg); }
[data-atlas-profile] .ap-caution { text-wrap: pretty; }
[data-atlas-profile] .ap-caution strong { margin-inline-end: 6px; font-weight: 500; color: var(--dsw-alias-label-primary); }
[data-atlas-profile] .ap-link { padding-block: 10px; flex-wrap: nowrap; }
[data-atlas-profile] .ap-composite-switch { display: flex; flex: none; margin-inline-start: auto; }
[data-atlas-profile] .ap-pref { gap: 8px; }
[data-atlas-profile] .ap-wide { padding-block: 8px; }
[data-atlas-profile] .ap-device-status { min-height: 28px; }
[data-atlas-profile] .ap-item-image {
  display: block; width: 88px; max-height: 64px; object-fit: contain; flex: none; box-sizing: border-box;
  background: var(--dsw-alias-bg-base); border: var(--ap-divider); border-radius: var(--dsw-radius-xs, 6px);
}
.ap-install-dialog .ap-install-meta { display: block; margin-top: 2px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
/* Follows the native SegmentedControl, with segments as wide as their own label. */
[data-atlas-profile] .ap-segments { display: flex; flex-wrap: wrap; background: var(--dsw-alias-interactive-bg-hover); padding: 4px; gap: 2px; border-radius: var(--dsw-radius-md,12px); }
[data-atlas-profile] .ap-segments button { border: 0; border-radius: var(--dsw-radius-sm,8px); padding: 4px 12px; flex: 1 0 auto; max-width: 100%;
  font: inherit; font-size: 13px; line-height: 20px; font-weight: 500; background: transparent; color: var(--ap-secondary); cursor: pointer; }
[data-atlas-profile] .ap-segments button[aria-pressed=true] { background: var(--dsw-alias-bg-layer-1); box-shadow: var(--dsw-elevation-soft, 0 0 0 1px var(--dsw-alias-border-l2)); color: var(--dsw-alias-label-primary); }
[data-atlas-profile] .ap-segments button:disabled { cursor: default; opacity: .55; }
[data-atlas-profile] .ap-banner {
  display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; box-sizing: border-box;
  margin-bottom: 20px; padding: 14px var(--ap-inset);
  border-radius: var(--ap-card-radius);
  border: .5px solid color-mix(in srgb, var(--ap-accent) 22%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--ap-accent) 6%, transparent);
}
[data-atlas-profile] .ap-banner-icon, .ap-universe-dialog .ap-banner-icon {
  display: grid; place-items: center; flex: none; box-sizing: border-box; width: 44px; height: 44px;
  border-radius: var(--dsw-radius-lg, 12px); background: var(--dsw-alias-bg-layer-2); border: var(--ap-divider);
}
[data-atlas-profile] .ap-banner-copy, .ap-universe-dialog .ap-banner-copy { flex: 1 1 200px; min-width: 0; }
[data-atlas-profile] .ap-banner-head, .ap-universe-dialog .ap-banner-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
[data-atlas-profile] .ap-banner-head strong, .ap-universe-dialog .ap-banner-head strong {
  font-size: 14px; line-height: 20px; font-weight: 500; color: var(--dsw-alias-label-primary);
}
[data-atlas-profile] .ap-banner-badge, .ap-universe-dialog .ap-banner-badge {
  display: inline-flex; align-items: center; padding: 1px 8px; border-radius: 999px; corner-shape: round;
  font-size: 11px; line-height: 16px; font-weight: 500;
  color: var(--ap-accent);
  background: color-mix(in srgb, var(--ap-accent) 14%, transparent);
}
[data-atlas-profile] .ap-banner-copy p, .ap-universe-dialog .ap-banner-copy p {
  margin-top: 4px; font-size: 12px; line-height: 18px; color: var(--ap-secondary);
}
[data-atlas-profile] .ap-banner-cta { flex: none; display: flex; align-items: center; gap: 4px; margin-inline-end: -4px; }
[data-atlas-profile] .ap-banner-cta button { min-height: 32px; height: auto; }
.ap-universe-dialog.ap-universe-dialog { --ap-accent: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); --ap-secondary: var(--dsw-alias-label-secondary); --ap-divider: .5px solid var(--dsw-alias-border-l2); }
.ap-universe-dialog .ap-universe-intro { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 14px; }
.ap-universe-dialog .ap-universe-facts { display: flex; flex-direction: column; gap: 10px; }
.ap-universe-dialog .ap-message { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 13px; line-height: 20px; }
.ap-universe-dialog .ap-message > :first-child { flex: none; }
.ap-universe-dialog .ap-success { color: var(--dsw-alias-state-success-primary); }
.ap-universe-dialog .ap-error { color: var(--dsw-alias-state-error-primary); }
[data-atlas-profile] .ap-views { flex: none; flex-wrap: nowrap; box-sizing: border-box; width: max-content; min-width: 0; max-width: 100%; overflow: clip; white-space: nowrap; }
/* A search borrows the place of the view switch beside it. The switch stays in the tab order and returns when it gets the focus.
   On a line of its own it stays, since leaving would move the results under the pointer. */
[data-atlas-profile] .ap-toolbar[data-beside]:has(.ap-search input:is(:focus,:not(:placeholder-shown))) > .ap-views:not(:focus-within) {
  width: 0; padding-inline: 0; margin-inline-end: -10px; opacity: 0;
}
/* The bar stays put between short steps. Review has its list inside the bar instead. */
[data-atlas-profile] .ap-guide:not([data-atlas-guide="review"]) { min-height: 330px; }
[data-atlas-profile] .ap-guide h3 { font-size: 16px; line-height: 24px; outline: none; text-wrap: pretty; scroll-margin-block: 96px 200px; }
[data-atlas-profile] .ap-step :is(.ap-feature,.ap-layout-preview) { margin-inline-start: 0; }
[data-atlas-profile] .ap-step .ap-layout-preview { padding-top: 14px; }
[data-atlas-profile] .ap-step .ap-section > .ap-feature:first-child { border-top: 0; }
[data-atlas-profile] .ap-tip { padding-block: 10px; }
[data-atlas-profile] .ap-tip > span { min-width: 0; flex: 1 1 14em; }
[data-atlas-profile] .ap-step > .ap-tip {
  margin-top: 14px; padding: 10px var(--ap-inset); border: 0; border-radius: var(--dsw-radius-md, 12px); background: var(--dsw-alias-bg-module-platform);
}
[data-atlas-profile] .ap-chevron { color: var(--ap-secondary); flex: none; }
[data-atlas-profile] [aria-expanded=true] > .ap-chevron { transform: rotate(180deg); }
[data-atlas-profile] .ap-scene-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
/* Presets, the plugins that change habits and the "not needed" answer are the same kind of card. */
[data-atlas-profile] :is(.ap-scene,.ap-boost,.ap-none-card) {
  box-sizing: border-box; padding: 12px 14px; border: var(--ap-card-border); border-radius: var(--dsw-radius-md, 12px);
}
[data-atlas-profile] .ap-scene { position: relative; display: flex; flex-direction: column; }
[data-atlas-profile] .ap-scene label { display: flex; align-items: flex-start; gap: 10px; font-weight: 500; }
[data-atlas-profile] .ap-scene label > :first-child { margin-top: 2px; }
[data-atlas-profile] .ap-scene label::after { content: ''; position: absolute; inset: 0; }
[data-atlas-profile] .ap-scene > :is(small,.ap-chips,.ap-scene-foot) { margin-inline-start: var(--ap-check-indent); }
[data-atlas-profile] .ap-scene > small { margin-top: 2px; text-wrap: pretty; }
[data-atlas-profile] .ap-scene:has(input:disabled) > small { color: var(--dsw-alias-label-tertiary); }
[data-atlas-profile] .ap-scene-foot { margin-top: 8px; font-size: 12px; line-height: 18px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-scene-foot > :not(:last-child)::after { content: '\\00a0· '; color: var(--ap-secondary); }
/* The state moves to the next line whole. */
[data-atlas-profile] .ap-scene-foot > :last-child { display: inline-block; max-width: 100%; }
[data-atlas-profile] .ap-layout-preview { margin-inline-start: var(--ap-indent); }
[data-atlas-profile] .ap-preview-title { margin-bottom: 8px; }
[data-atlas-profile] .ap-diagrams {
  display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; padding-bottom: 16px; align-items: center;
}
[data-atlas-profile] .ap-diagrams figure { display: grid; align-self: start; gap: 7px; text-align: center; text-wrap: balance; }
[data-atlas-profile] .ap-diagrams svg {
  display: block; box-sizing: border-box; width: 100%; height: auto; color: var(--ap-secondary);
  border: var(--ap-divider); border-radius: var(--dsw-radius-sm, 8px);
}
[data-atlas-profile] .ap-boost { display: flex; align-items: flex-start; gap: 10px; }
[data-atlas-profile] .ap-boost > img { width: 20px; height: 20px; flex: none; margin-top: 1px; }
[data-atlas-profile] .ap-boost > div { flex: 1; min-width: 0; }
[data-atlas-profile] .ap-boost .ap-feature:first-child { border-top: 0; }
[data-atlas-profile] .ap-boost .ap-feature:first-child :is(.ap-toggle .ap-copy,.ap-wide) { padding-top: 0; }
[data-atlas-profile] .ap-boost .ap-feature:last-child :is(.ap-toggle .ap-copy,.ap-wide) { padding-bottom: 0; }
[data-atlas-profile] .ap-boost .ap-layout-preview { padding-block: 4px 0; }
[data-atlas-profile] .ap-boost .ap-diagrams { margin-bottom: 0; padding-bottom: 0; }
[data-atlas-profile] :is(.ap-scene:has(input:is(:checked,:indeterminate):enabled),.ap-boost[data-on],.ap-none-card[aria-pressed="true"]) {
  background: var(--dsw-alias-appearance-selected-fill, var(--dsw-alias-interactive-bg-active));
  border-color: var(--dsw-alias-appearance-selected-border, var(--ap-secondary));
}
[data-atlas-profile] .ap-toggle { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; align-items: center; }
[data-atlas-profile] .ap-toggle label {
  display: contents; cursor: pointer;
}
[data-atlas-profile] .ap-toggle .ap-copy { grid-column: 1; grid-row: 1; padding-block: 10px; }
[data-atlas-profile] .ap-copy { display: flex; align-items: center; min-width: 0; gap: 12px; }
[data-atlas-profile] .ap-copy > span { min-width: 0; }
[data-atlas-profile] .ap-toggle .ap-copy small[hidden] { display: none; }
[data-atlas-profile] .ap-toggle label > :last-child { grid-column: 3; grid-row: 1; }
[data-atlas-profile] .ap-row-tools { display: flex; align-items: center; justify-content: end; grid-column: 2; grid-row: 1; }
[data-atlas-profile] .ap-toggle label:has(:disabled) { color: var(--ap-secondary); cursor: default; }
[data-atlas-profile] .ap-copy small { text-wrap: pretty; }
[data-atlas-profile] .ap-icon { padding: 0; flex: none; width: var(--ap-icon); color: var(--ap-secondary); }
[data-atlas-profile] .ap-state { margin-inline-start: 8px; font-size: 12px; line-height: 18px; white-space: nowrap; color: var(--dsw-alias-label-tertiary); }
[data-atlas-profile] .ap-platforms { display: inline-flex; align-items: center; gap: 4px; flex: none; color: var(--ap-secondary); }
[data-atlas-profile] .ap-platforms[role] { margin-inline-start: 8px; vertical-align: -2px; }
[data-atlas-profile] .ap-pending { color: var(--ap-accent); }
[data-atlas-profile] progress { min-width: 0; height: 4px; flex: 1; }
/* The scroll pane reserves 24px on desktop (16px on narrow sheets). Offset the sticky position and the end equally. */
[data-shortcut-modal="settings"] [data-atlas-profile]:has(> .ap-bar) {
  --ap-bottom-inset: -24px;
  margin-bottom: var(--ap-bottom-inset);
}
@media (max-width: 640px) {
  [data-shortcut-modal="settings"] [data-atlas-profile]:has(> .ap-bar) {
    --ap-bottom-inset: -16px;
  }
}
[data-atlas-profile] .ap-bar {
  position: sticky; bottom: var(--ap-bottom-inset, 0px); z-index: 2; margin-top: 16px;
  display: flex; flex-direction: column; max-height: 48dvh;
  padding-bottom: max(10px, env(safe-area-inset-bottom, 0px));
  border-top: var(--ap-divider); background: var(--dsw-alias-bg-layer-2);
}
[data-atlas-profile] .ap-bar button { scroll-margin-block: 0; }
[data-atlas-profile] :is(.ap-controls,.ap-feedback,.ap-bar > .ap-message) { padding-top: 10px; row-gap: 4px; }
[data-atlas-profile] .ap-bar > .ap-message { min-height: 36px; box-sizing: content-box; }
[data-atlas-profile] [data-atlas-changes] { min-height: 0; display: flex; flex-direction: column; }
[data-atlas-profile] .ap-changes, [data-atlas-profile] .ap-outcomes {
  list-style: none; font-size: 13px; overflow: auto; overscroll-behavior: contain;
  padding-block: 4px; border-bottom: var(--ap-divider);
}
[data-atlas-profile] .ap-changes {
  --ap-list-height: min(246px, 32dvh);
  max-height: var(--ap-list-height); height: calc-size(auto, min(size, var(--ap-list-height)));
}
[data-atlas-profile] .ap-outcomes { max-height: min(220px, 26dvh); }
[data-atlas-profile] .ap-outcomes:last-child { border-bottom: 0; }
[data-atlas-profile] :is(.ap-changes,.ap-outcomes) li { min-height: 32px; padding-block: 5px; line-height: 19px; }
[data-atlas-profile] .ap-outcomes li { flex-wrap: wrap; }
[data-atlas-profile] .ap-changes li { min-height: 38px; padding-block: 6px; }
[data-atlas-profile] :is(.ap-changes,.ap-outcomes) li + li { border-top: var(--ap-divider); }
[data-atlas-profile] :is(.ap-changes,.ap-outcomes) li span:nth-child(2) {
  margin-inline-start: auto; text-align: end; color: var(--ap-secondary); flex: none; max-width: 52%;
}
[data-atlas-profile] .ap-changes strong { color: var(--dsw-alias-label-primary); font-weight: 500; }
[data-atlas-profile] .ap-changes .ap-icon { margin-inline-end: 4px; }
[data-atlas-profile] .ap-controls { flex: none; }
[data-atlas-profile] .ap-bar[data-review] { max-height: 70dvh; }
[data-atlas-profile] .ap-bar[data-review] .ap-changes { --ap-list-height: min(420px, 50dvh); }
[data-atlas-profile] .ap-bar[data-review] .ap-outcomes { max-height: min(300px, 36dvh); }
:is([data-atlas-profile],.ap-install-dialog) .ap-outcome-detail {
  flex-basis: 100%; box-sizing: border-box; margin: 4px 0 0; padding: 6px 10px; max-height: 140px; overflow: auto;
  white-space: pre-wrap; overflow-wrap: anywhere; border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-bg-module-platform);
  border-inline-start: 2px solid var(--dsw-alias-state-error-primary, var(--dsw-alias-state-warn-primary));
  color: var(--dsw-alias-label-secondary); font-family: var(--dsw-font-family-code, ui-monospace, monospace);
  font-size: 12px; line-height: 17px;
}
[data-atlas-profile] :is([data-atlas-details],.ap-back) { margin-inline-start: -6px; padding-inline: 6px; color: var(--ap-secondary); }
:is([data-atlas-profile],.ap-install-dialog) .ap-actions {
  display: flex; gap: 8px; align-items: center; justify-content: flex-end; margin-inline-start: auto; min-width: 0;
}
:is([data-atlas-profile] .ap-bar,.ap-install-dialog .ap-actions) button:not(.ap-icon) {
  min-height: 36px; height: auto; padding-block: 5px; white-space: normal; overflow-wrap: anywhere;
}
[data-atlas-profile] .ap-feedback { flex: none; }
[data-atlas-profile] .ap-feedback .ap-actions { gap: 4px; }
[data-atlas-profile] .ap-feedback .ap-icon { width: 36px; }
[data-atlas-profile] .ap-message { font-size: 13px; line-height: 20px; }
[data-atlas-profile] .ap-message > :first-child { flex: none; }
[data-atlas-profile] .ap-success { color: var(--dsw-alias-state-success-primary); }
[data-atlas-profile] .ap-error { color: var(--dsw-alias-state-error-primary); flex: 1 1 140px; max-height: 18dvh; overflow: auto; }
[data-atlas-profile] .ap-error span { margin-block: auto; }
[data-atlas-profile] .ap-warning { padding-inline-start: 6px; border-inline-start: 2px solid var(--dsw-alias-state-warn-primary); color: var(--dsw-alias-label-primary); }
.ap-install-dialog[role=dialog] { max-height: 100%; overflow-wrap: anywhere; }
.ap-install-dialog .ap-install-content { min-height: 0; overflow: auto; }
.ap-install-dialog .ap-message { display: flex; align-items: center; gap: 8px; margin: 0 0 10px; font-size: 13px; line-height: 20px; }
.ap-install-dialog .ap-message > :first-child { flex: none; }
.ap-install-dialog .ap-success { color: var(--dsw-alias-state-success-primary); }
.ap-install-dialog .ap-error { color: var(--dsw-alias-state-error-primary); }
.ap-install-dialog .ap-warning { padding-inline-start: 6px; border-inline-start: 2px solid var(--dsw-alias-state-warn-primary); color: var(--dsw-alias-label-primary); }
.ap-install-dialog ul { margin: 0; padding: 0; list-style: none; font-size: 13px; line-height: 20px; }
.ap-install-dialog li { padding: 6px 10px; background: var(--dsw-alias-bg-module-platform); border-radius: var(--dsw-radius-sm); }
.ap-install-dialog li + li { margin-top: 4px; }
.ap-install-dialog li button { vertical-align: middle; }
.ap-install-dialog .ap-actions { flex-wrap: wrap; }
/* Two-way locating. The cover takes the clicks of its row, except on the controls above it. */
[data-atlas-profile] :has(> .ap-locate) { position: relative; isolation: isolate; }
[data-atlas-profile] :has(> .ap-locate)::before {
  content: ''; position: absolute; inset: 2px -8px; z-index: -1; border-radius: var(--dsw-radius-md, 12px); pointer-events: none;
}
[data-atlas-profile] .ap-scene:has(> .ap-locate)::before { inset: 0; }
[data-atlas-profile] .ap-locate { position: absolute; inset: 2px -8px; z-index: 1; border: 0; border-radius: var(--dsw-radius-md, 12px); background: none; cursor: pointer; }
[data-atlas-profile] .ap-scene > .ap-locate { inset: 0; }
[data-atlas-profile] .ap-locate:focus-visible { outline-offset: -2px; }
[data-atlas-profile] :has(> .ap-locate) :is(button:not(.ap-locate), label > :first-child:not(.ap-copy)) { position: relative; z-index: 2; }
@media (hover: hover) {
  [data-atlas-profile] :not(.ap-scene):has(> .ap-locate:hover)::before { background: var(--dsw-alias-interactive-bg-hover); }
  [data-atlas-profile] :is(.ap-group,.ap-composite) > summary:hover { color: var(--ap-accent); }
  [data-atlas-profile] :is(.ap-scene:has(input:enabled:not(:checked,:indeterminate)),.ap-none-card:not([aria-pressed="true"],:disabled)):hover { background-color: var(--dsw-alias-interactive-bg-hover); }
  [data-atlas-profile] .ap-steps button:hover { background: var(--dsw-alias-interactive-bg-hover); }
}
@container atlas-profile (min-width: 520px) {
  [data-atlas-profile] .ap-feedback .ap-message { font-size: 14px; }
  [data-atlas-profile] .ap-manage { font-size: 13px; }
}
@container atlas-profile (max-width: 440px) {
  [data-atlas-profile] .ap-banner { padding: 14px; gap: 10px 12px; }
  [data-atlas-profile] .ap-banner-cta { flex-basis: 100%; }
  [data-atlas-profile] .ap-banner-cta button { flex: 1 1 auto; white-space: nowrap; }
  [data-atlas-profile] .ap-copy { gap: 8px; }
  [data-atlas-profile] .ap-diagrams { gap: 8px; }
  [data-atlas-profile] .ap-changes { --ap-list-height: min(240px, 30dvh); }
  [data-atlas-profile] [data-atlas-details] { font-size: 13px; }
}
@container atlas-profile (max-width: 300px) {
  [data-atlas-profile] .ap-section { --ap-inset: 12px; }
  [data-atlas-profile] :is(.ap-title,.ap-controls,.ap-feedback,.ap-feedback .ap-actions) { column-gap: 4px; }
  [data-atlas-profile] .ap-controls .ap-actions button { padding-inline: 10px; }
}
@container atlas-profile (max-width: 440px) {
  [data-atlas-profile] :is(.ap-changes,.ap-outcomes) li {
    display: grid; grid-template-columns: 1fr auto; padding-block: 6px; gap: 1px 6px;
  }
  [data-atlas-profile] :is(.ap-changes,.ap-outcomes) li span:nth-child(2) { margin: 0; text-align: start; max-width: none; font-size: 12px; }
  [data-atlas-profile] .ap-changes .ap-icon { grid-area: 1 / 2 / 3; }
}
@media (pointer: coarse) {
  [data-atlas-profile] .ap-manage,
  :is([data-atlas-profile] .ap-bar,.ap-install-dialog) :is(.ap-actions button,[data-atlas-details],.ap-icon) { min-height: 40px; height: auto; }
  [data-atlas-profile] .ap-bar .ap-icon { width: 40px; }
  [data-atlas-profile] { --ap-icon: 36px; }
  [data-atlas-profile] .ap-icon { height: 36px; }
  [data-atlas-profile] .ap-toggle { min-height: 44px; }
  [data-atlas-profile] :is(.ap-segments button,.ap-steps button,.ap-search,.ap-pill) { min-height: 36px; }
}
/* Folds slide both ways and arriving content fades, at the pace of the native dialogs. Removed content leaves at once. */
@keyframes ap-fade { from { opacity: 0; } }
@keyframes ap-rise { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: no-preference) {
  [data-atlas-profile] {
    --ap-motion: var(--ds-transition-duration, .2s) var(--ds-ease-in-out, cubic-bezier(.4,0,.2,1));
    interpolate-size: allow-keywords;
  }
  [data-atlas-profile] .ap-chevron { transition: transform .16s ease; }
  [data-atlas-profile] :is(.ap-scene,.ap-segments button) { transition: background-color .12s ease, box-shadow .12s ease, color .12s ease; }
  [data-atlas-profile] .ap-views { transition: width var(--ap-motion), padding var(--ap-motion), margin var(--ap-motion), opacity var(--ap-motion); }
  [data-atlas-profile] .ap-filter-bar, [data-atlas-profile] > :is(.ap-banner,.ap-surface-pop,.ap-scenes,.ap-more,.ap-message), :is([data-atlas-suggestions],[data-atlas-tips]) .ap-item, [data-atlas-profile] .ap-step,
  [data-atlas-profile] .ap-bar > :is(.ap-message,.ap-feedback,.ap-outcomes) { animation: ap-fade var(--ap-motion); }
  [data-atlas-profile] .ap-bar { animation: ap-rise var(--ap-motion); }

  [data-atlas-profile] details::details-content {
    block-size: 0; opacity: 0; overflow-y: clip; overflow-clip-margin: 4px;
    transition: block-size var(--ap-motion), opacity var(--ap-motion), content-visibility var(--ap-motion) allow-discrete;
  }
  [data-atlas-profile] details[open]::details-content { block-size: auto; opacity: 1; }
  /* Search opens every group at once. Results should be there with the keystroke, and a jump needs the final height. */
  [data-atlas-profile]:is([data-atlas-still], :has(.ap-search input:not(:placeholder-shown))) details::details-content { transition: none; }

  [data-atlas-profile] .ap-changes {
    transition: height var(--ap-motion), padding var(--ap-motion), opacity var(--ap-motion), display var(--ap-motion) allow-discrete;
  }
  [data-atlas-profile] .ap-changes[hidden] { height: 0; padding-block: 0; opacity: 0; }
  @starting-style {
    [data-atlas-profile] .ap-changes { height: 0; padding-block: 0; opacity: 0; }
    [data-atlas-profile] .ap-pending { opacity: 0; }
  }
  [data-atlas-profile] .ap-pending { transition: opacity var(--ap-motion); }

  /* The previews morph between layouts: shared shapes glide, added ones fade in. */
  [data-atlas-profile] .ap-diagrams svg * {
    animation: ap-fade var(--ap-motion);
    transition: x var(--ap-motion), width var(--ap-motion), cx var(--ap-motion), d var(--ap-motion), transform var(--ap-motion);
  }
  [data-atlas-profile] .ap-map-r { transition: fill .14s ease, stroke .14s ease; }
}

/* ---- DSH Map & Spotlight (exported separately so shell.overlay stays styled after Settings closes) ---- */
`
export const SPOTLIGHT_CSS = `
:is([data-atlas-profile],.ap-spot-root) .ap-map { display: block; width: 100%; height: auto; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-sm { max-width: 220px; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-md { max-width: 290px; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-lg { max-width: 320px; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-frame { fill: var(--dsw-alias-bg-base, Canvas); stroke: var(--dsw-alias-border-l2, color-mix(in srgb, currentColor 20%, transparent)); stroke-width: 1.2; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-pane { fill: var(--dsw-alias-bg-module-platform, color-mix(in srgb, currentColor 5%, transparent)); }
:is([data-atlas-profile],.ap-spot-root) .ap-map-bar { fill: color-mix(in srgb, currentColor 13%, transparent); }
:is([data-atlas-profile],.ap-spot-root) .ap-map-strong { fill: color-mix(in srgb, currentColor 24%, transparent); }
:is([data-atlas-profile],.ap-spot-root) .ap-map-box { fill: var(--dsw-alias-bg-base, Canvas); stroke: var(--dsw-alias-border-l2, color-mix(in srgb, currentColor 22%, transparent)); stroke-width: 1; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-r { fill: transparent; stroke: transparent; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-r.on { fill: color-mix(in srgb, var(--ap-accent, #4d6bfe) 16%, transparent); stroke: var(--ap-accent, #4d6bfe); stroke-width: 1.3; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-r.hint { fill: color-mix(in srgb, var(--ap-accent, #4d6bfe) 6%, transparent); stroke: var(--ap-accent, #4d6bfe); stroke-width: 1.1; stroke-dasharray: 3 2.5; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-r.area { fill: color-mix(in srgb, currentColor 5%, transparent); }
:is([data-atlas-profile],.ap-spot-root) .ap-map-lbl { font-size: 8px; fill: var(--ap-secondary, #6b7280); text-anchor: middle; dominant-baseline: central; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-lbl.on { fill: var(--ap-accent, #4d6bfe); font-weight: 500; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-pin circle { fill: var(--ap-accent, #4d6bfe); stroke: var(--dsw-alias-bg-base, Canvas); stroke-width: 1.5; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-pin text { fill: var(--dsw-alias-label-primary-foreground, #fff); font-size: 7.5px; font-weight: 600; text-anchor: middle; dominant-baseline: central; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-hit { cursor: pointer; outline: none; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-hit:focus-visible .ap-map-r { stroke: var(--ap-accent, #4d6bfe); stroke-width: 1.6; }
@media (hover: hover) {
  :is([data-atlas-profile],.ap-spot-root) .ap-map-hit:hover .ap-map-r:not(.on) { fill: color-mix(in srgb, var(--ap-accent, #4d6bfe) 10%, transparent); }
}
.ap-spot-root {
  position: fixed; inset: 0; z-index: 9990;
  --ap-accent: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4d6bfe));
  --ap-secondary: var(--dsw-alias-label-secondary, #5c5f66);
}
.ap-spot-veil { position: fixed; inset: 0; background: rgba(15, 17, 23, .42); }
.ap-spot-ring {
  position: fixed; border-radius: 12px; pointer-events: none;
  box-shadow: 0 0 0 3px var(--ap-accent), 0 0 0 9px color-mix(in srgb, var(--ap-accent) 26%, transparent);
}
.ap-spot-card {
  position: fixed; z-index: 1; padding: 14px 16px; border-radius: var(--dsw-radius-xl, 16px);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, CanvasText);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0,0,0,.1));
  box-shadow: var(--dsw-elevation-prominent, 0 18px 48px rgba(0,0,0,.24));
}
.ap-spot-fallback { top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(360px, calc(100vw - 32px)); }
.ap-spot-kicker { font-size: 12px; line-height: 18px; font-weight: 500; color: var(--ap-accent); margin-bottom: 4px; }
.ap-spot-card strong { display: block; font-size: 14px; line-height: 20px; font-weight: 500; margin-bottom: 4px; }
.ap-spot-card p { margin: 0 0 8px; font-size: 13px; color: var(--ap-secondary); line-height: 20px; }
.ap-spot-card small { font-size: 12px; line-height: 18px; color: var(--ap-secondary); }
.ap-spot-map { margin: 8px 0; }
.ap-spot-actions { display: flex; align-items: center; gap: 6px; margin-top: 10px; }
.ap-spot-actions small { margin-inline-end: auto; }
`
const PAGE_EXTRA_CSS = `
/* ---- Onboarding welcome, Q&A, review, done & chips ---- */
[data-atlas-profile] .ap-guide p { font-size: 13px; line-height: 20px; }
[data-atlas-profile] .ap-guide :is(.ap-path-copy,.ap-none-copy,.ap-rv-copy,.ap-done-text) strong { display: block; font-size: 14px; line-height: 20px; font-weight: 500; }
[data-atlas-profile] .ap-guide :is(.ap-path-copy,.ap-none-copy,.ap-rv-copy,.ap-done-text) small { margin-top: 2px; text-wrap: pretty; }
[data-atlas-profile] :is(.ap-welcome-hero,.ap-paths,.ap-rv-top,.ap-done-hero,.ap-rv-group,.ap-done-list,.ap-surface-pop) {
  border: var(--ap-card-border); border-radius: var(--ap-card-radius);
}
[data-atlas-profile] :is(.ap-path + .ap-path,.ap-rv-row + .ap-rv-row,.ap-done-row + .ap-done-row) { border-top: var(--ap-divider); }
[data-atlas-profile] .ap-welcome-hero {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(200px, 264px); gap: 16px; align-items: center; padding: var(--ap-inset);
}
[data-atlas-profile] .ap-welcome-copy h3 { margin-bottom: 8px; }
[data-atlas-profile] .ap-guide .ap-already { display: flex; gap: 8px; margin-top: 10px; color: var(--dsw-alias-label-primary); }
[data-atlas-profile] .ap-dot-ok { width: 6px; height: 6px; margin-top: 7px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-state-success-primary, #1f9d55); flex: none; }
[data-atlas-profile] .ap-welcome-map figcaption { margin-top: 8px; text-wrap: pretty; }
[data-atlas-profile] .ap-paths { margin-top: 12px; padding-inline: var(--ap-inset); }
[data-atlas-profile] .ap-path { display: flex; align-items: center; gap: 12px; padding-block: 12px; }
[data-atlas-profile] .ap-path-copy { flex: 1; min-width: 0; }
[data-atlas-profile] .ap-path button { flex: none; min-width: 88px; }
[data-atlas-profile] .ap-guide .ap-assure { margin-top: 12px; font-size: 12px; line-height: 18px; }
[data-atlas-profile] .ap-steps { display: flex; flex-wrap: wrap; gap: 2px 4px; margin: 0 0 12px -8px; }
/* Room for the status under each name, so that answering a question does not move the page. */
[data-atlas-profile] .ap-steps button {
  display: flex; align-items: flex-start; gap: 6px; box-sizing: border-box; min-height: 44px; padding: 4px 8px; text-align: start;
  border: 0; border-radius: var(--dsw-radius-xs,6px); font: inherit; font-size: 13px; line-height: 20px; background: none; color: var(--ap-secondary); cursor: pointer;
}
[data-atlas-profile] .ap-steps button[aria-current] { color: var(--dsw-alias-label-primary); font-weight: 500; }
[data-atlas-profile] :is(.ap-step-num,.ap-pin-badge) {
  display: inline-flex; align-items: center; justify-content: center; flex: none; box-sizing: border-box;
  width: 20px; height: 20px; border-radius: 50%; corner-shape: round; font-size: 11px; line-height: 1; font-weight: 500;
}
[data-atlas-profile] .ap-step-num { border: 1px solid var(--dsw-alias-border-l2); }
[data-atlas-profile] .ap-steps button[aria-current] .ap-step-num { border-color: var(--ap-accent); color: var(--ap-accent); }
[data-atlas-profile] .ap-steps button[data-done] .ap-step-num { background: var(--ap-accent); border-color: var(--ap-accent); color: var(--ap-on-accent); }
[data-atlas-profile] .ap-step-lbl small { margin-top: 0; font-size: 11px; line-height: 16px; }
[data-atlas-profile] .ap-step-head { margin-bottom: 12px; }
[data-atlas-profile] .ap-step-page { margin-inline-start: 8px; font-size: 12px; font-weight: 400; color: var(--ap-secondary); }
[data-atlas-profile] .ap-qgrid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(210px, 260px); gap: 16px; align-items: start; }
/* These cards carry more text, and a page of them is long: the map gives up some width and stays in view. */
[data-atlas-profile] .ap-qgrid:has(> .ap-qleft > .ap-boost) { grid-template-columns: minmax(0, 1fr) 180px; }
[data-atlas-profile] .ap-qgrid:has(> .ap-qleft > .ap-boost) > .ap-qmap { position: sticky; top: 8px; }
[data-atlas-profile] :is(.ap-qleft,.ap-scene-stack) { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
[data-atlas-profile] .ap-qleft > .ap-section { border-radius: var(--dsw-radius-md, 12px); }
[data-atlas-profile] .ap-none-card { display: flex; align-items: flex-start; gap: 10px; width: 100%; font: inherit; text-align: start; background: none; color: inherit; cursor: pointer; }
[data-atlas-profile] .ap-none-card:disabled { cursor: default; }
/* The look of the native Checkbox beside it. */
[data-atlas-profile] .ap-none-box {
  display: inline-flex; align-items: center; justify-content: center; flex: none; box-sizing: border-box; width: 16px; height: 16px; margin-top: 2px;
  border: .5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-xs, 4px); background: var(--dsw-alias-bg-layer-1); color: var(--ap-on-accent);
}
[data-atlas-profile] .ap-none-card[aria-pressed="true"] .ap-none-box { border-color: var(--dsw-alias-button-primary-fill); background: var(--dsw-alias-button-primary-fill); }
[data-atlas-profile] .ap-none-copy { min-width: 0; }
[data-atlas-profile] .ap-qmap { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
/* Two lines from the start: pointing at a card adds the second one without pushing the tip down. */
[data-atlas-profile] .ap-legend { list-style: none; display: grid; align-content: start; gap: 4px; min-height: 40px; font-size: 12px; line-height: 18px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-legend li { display: flex; align-items: flex-start; gap: 6px; }
[data-atlas-profile] .ap-sw { box-sizing: border-box; width: 12px; height: 10px; margin-top: 4px; border: 1px solid var(--ap-accent); border-radius: 2px; flex: none; }
[data-atlas-profile] .ap-sw.on { background: color-mix(in srgb, var(--ap-accent) 20%, transparent); }
[data-atlas-profile] .ap-sw.hint { border-style: dashed; }
[data-atlas-profile] .ap-tip-aside { padding-top: 10px; border-top: var(--ap-divider); font-size: 13px; line-height: 20px; }
[data-atlas-profile] .ap-tip-aside .ap-tip { padding: 0; }
[data-atlas-profile] .ap-tip-aside .ap-tip > span { flex-basis: 100%; }
[data-atlas-profile] .ap-tip-aside .ap-manage { margin-inline: -6px 0; }
[data-atlas-profile] .ap-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
/* Outlined: comes with this choice. Dashed: already coming with another one. Filled: already installed. */
[data-atlas-profile] .ap-chip {
  display: inline-flex; align-items: center; gap: 4px; box-sizing: border-box; min-height: 24px; padding: 2px 8px 2px 5px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-xs, 6px); background: none;
  font: inherit; font-size: 12px; line-height: 18px; color: var(--ap-secondary);
}
[data-atlas-profile] .ap-chip img, [data-atlas-profile] .ap-chip-icon { width: 16px; height: 16px; flex: none; }
[data-atlas-profile] .ap-rv-row .ap-chip-icon, [data-atlas-profile] .ap-done-row .ap-chip-icon { width: 20px; height: 20px; }
[data-atlas-profile] .ap-chip-shared { border-style: dashed; }
[data-atlas-profile] .ap-chip-have { border-color: transparent; background: var(--dsw-alias-interactive-bg-hover); }
[data-atlas-profile] .ap-chip-btn { padding-inline: 8px; cursor: pointer; }
[data-atlas-profile] :is(.ap-chip-btn,.ap-pill).on { border-color: var(--ap-accent); color: var(--ap-accent); background: color-mix(in srgb, var(--ap-accent) 10%, transparent); }
[data-atlas-profile] .ap-loc { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 18px; color: var(--ap-secondary); }
[data-atlas-profile] :is(.ap-rv-top,.ap-done-hero) {
  display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: var(--ap-inset); margin-bottom: 12px;
}
[data-atlas-profile] :is(.ap-rv-summary,.ap-done-copy) { min-width: 0; }
[data-atlas-profile] :is(.ap-rv-summary,.ap-done-copy) h3 { margin-bottom: 4px; }
[data-atlas-profile] :is(.ap-rv-top,.ap-done-hero) .ap-map { flex: 0 1 auto; }
[data-atlas-profile] .ap-stats { display: flex; flex-wrap: wrap; gap: 8px 24px; margin-top: 12px; }
[data-atlas-profile] .ap-stats strong { display: block; font-size: 20px; line-height: 24px; font-weight: 500; }
[data-atlas-profile] .ap-stats small { margin-top: 0; }
[data-atlas-profile] :is(.ap-rv-group,.ap-done-list) { padding: 4px var(--ap-inset); margin-bottom: 12px; }
[data-atlas-profile] .ap-rv-head { padding-top: 6px; font-size: 12px; line-height: 18px; color: var(--ap-secondary); }
[data-atlas-profile] :is(.ap-rv-row,.ap-done-row) { display: flex; align-items: center; gap: 10px; padding-block: 10px; }
[data-atlas-profile] .ap-rv-row .ap-icon { margin-inline-end: -6px; }
/* A row without an undo button keeps its place, so that locations line up. */
[data-atlas-profile] .ap-rv-row > :last-child:not(.ap-icon) { margin-inline-end: calc(var(--ap-icon) + 4px); }
[data-atlas-profile] :is(.ap-rv-copy,.ap-done-text) { flex: 1; min-width: 0; }
[data-atlas-profile] .ap-rv-val { max-width: 40%; text-align: end; font-size: 12px; line-height: 18px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-done-ok { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; font-size: 13px; line-height: 20px; font-weight: 500; color: var(--dsw-alias-state-success-primary, #1f9d55); }
[data-atlas-profile] .ap-pin-badge { background: var(--ap-accent); color: var(--ap-on-accent); }
[data-atlas-profile] .ap-loc .ap-pin-badge { width: 16px; height: 16px; font-size: 10px; }
[data-atlas-profile] .ap-pin-badge[data-empty] { visibility: hidden; }
[data-atlas-profile] .ap-done-row .ap-done-when { max-width: 40%; margin-top: 0; text-align: end; }
[data-atlas-profile] .ap-done-row > button { flex: none; }
[data-atlas-profile] .ap-done-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
[data-atlas-profile] .ap-restore-wrap { margin-inline-start: auto; font-size: 12px; line-height: 18px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-related { margin-top: 16px; padding-top: 12px; border-top: var(--ap-divider); }
[data-atlas-profile] .ap-related > small { margin-top: 0; }
[data-atlas-profile] .ap-link-btn {
  border: 0; background: none; padding: 0; color: var(--ap-accent); font: inherit; text-align: start; cursor: pointer;
}
[data-atlas-profile] .ap-quiet-offer {
  display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 16px; padding-top: 12px; border-top: var(--ap-divider);
}
/* The view switch, then one search field that holds its filters. Without room beside the switch, the field takes the next line. */
[data-atlas-profile] .ap-toolbar { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px 10px; margin-bottom: 20px; }
[data-atlas-profile] .ap-filter-bar {
  display: flex; flex: 1 1 auto; flex-wrap: wrap; align-items: center; gap: 4px; box-sizing: border-box; min-width: 0; padding: 4px;
  border-radius: var(--dsw-radius-md, 12px); background: var(--dsw-alias-interactive-bg-hover);
}
[data-atlas-profile] .ap-filter-bar:has(input:focus) { outline: 1px solid var(--ap-accent); }
[data-atlas-profile] .ap-search { position: relative; display: flex; flex: 1 1 auto; align-items: center; gap: 8px; min-width: 0; min-height: 28px; padding-inline-start: 8px; }
[data-atlas-profile] .ap-search > svg { flex: none; color: var(--ap-secondary); }
[data-atlas-profile] .ap-search input { flex: 1 1 auto; box-sizing: border-box; width: 120px; min-width: 0; padding: 0; border: 0; outline: none; background: none; font: inherit; color: inherit; text-overflow: ellipsis; }
[data-atlas-profile] .ap-search input::-webkit-search-cancel-button { display: none; }
/* The clear button lies over the field, so that typing never moves the filters. */
[data-atlas-profile] .ap-search input:not(:placeholder-shown) { padding-inline-end: 32px; }
[data-atlas-profile] .ap-search button {
  position: absolute; inset-inline-end: 0; display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--dsw-radius-sm, 8px);
  background: none; color: var(--ap-secondary); cursor: pointer;
}
[data-atlas-profile] .ap-filter-controls { display: flex; flex-wrap: wrap; gap: 2px; }
[data-atlas-profile] .ap-pill {
  display: inline-flex; align-items: center; gap: 4px; min-height: 28px; padding: 0 8px; border: 0; border-radius: var(--dsw-radius-sm, 8px);
  background: none; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; cursor: pointer; white-space: nowrap;
}
[data-atlas-profile] .ap-pill[aria-expanded=true]:not(.on) { background: var(--dsw-alias-interactive-bg-active); }
[data-atlas-profile] .ap-surface-pop {
  display: grid; grid-template-columns: minmax(0, 320px) minmax(0, 1fr); gap: 12px 16px; align-items: center; margin: -8px 0 20px; padding: 14px;
}
[data-atlas-profile] .ap-surface-side { display: grid; gap: 10px; justify-items: start; min-width: 0; font-size: 12px; line-height: 18px; }
[data-atlas-profile] .ap-surface-side .ap-chips { margin-top: 0; }
@media (hover: hover) {
  [data-atlas-profile] .ap-chip-btn:not(.on,:disabled):hover { background: var(--dsw-alias-interactive-bg-hover); }
  [data-atlas-profile] :is(.ap-pill:not(.on),.ap-search button):hover { background: var(--dsw-alias-interactive-bg-active); }
  [data-atlas-profile] .ap-link-btn:not(:disabled):hover { text-decoration: underline; text-underline-offset: 3px; }
}
@container atlas-profile (max-width: 480px) {
  [data-atlas-profile] :is(.ap-welcome-hero,.ap-qgrid,.ap-surface-pop) { grid-template-columns: minmax(0, 1fr); }
  [data-atlas-profile] :is(.ap-rv-top,.ap-done-hero) { flex-direction: column; align-items: stretch; }
  [data-atlas-profile] .ap-qgrid:has(> .ap-qleft > .ap-boost) { grid-template-columns: minmax(0, 1fr); }
  [data-atlas-profile] .ap-qgrid:has(> .ap-qleft > .ap-boost) > .ap-qmap { position: static; }
  [data-atlas-profile] .ap-map { max-width: none; }
  /* All steps stay on one line, each number above its name. */
  [data-atlas-profile] .ap-steps { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(min-content, 1fr); gap: 0; margin-inline: 0; }
  /* A long name may take more than its share. The status below it wraps instead. */
  [data-atlas-profile] .ap-step-lbl small { overflow-wrap: anywhere; }
  [data-atlas-profile] .ap-steps button { flex-direction: column; align-items: center; gap: 4px; min-height: 64px; padding: 4px 2px; text-align: center; font-size: 12px; line-height: 16px; }
}
`
const TRANSFER_CSS = `
[data-atlas-profile] .ap-transfer-launch { margin-top: 28px; }
[data-atlas-profile] .ap-transfer-launch button {
  width: 100%; height: auto; min-height: 56px; gap: 10px; justify-content: flex-start; text-align: start;
  padding-block: 12px; font-weight: 500;
}
[data-atlas-profile] .ap-transfer-launch button > svg:last-child { margin-inline-start: auto; color: var(--ap-secondary); }
@media (hover: hover) {
  [data-atlas-profile] .ap-transfer-launch button:hover:enabled { background: var(--dsw-alias-interactive-bg-hover); }
}
.ap-transfer.ap-transfer {
  --line: .5px solid var(--dsw-alias-border-l2);
  position: fixed; inset: 0; width: auto; height: auto; gap: 0; padding: 0; border-radius: 0; box-shadow: none;
  padding-top: max(var(--dsh-frame-overlay-top, 0px), env(safe-area-inset-top));
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  font-size: 14px; line-height: 22px; overflow-wrap: anywhere;
}
.ap-transfer > header {
  display: flex; justify-content: space-between; align-items: center; gap: 10px;
  padding: 12px clamp(12px, 3vw, 48px); background: var(--dsw-alias-bg-layer-1);
}
.ap-transfer > header > button { max-width: 100%; white-space: normal; }
.ap-transfer-navigation {
  margin: 16px auto 0; width: min(1080px, 100% - 64px); border-bottom: .5px solid var(--dsw-alias-border-l3);
}
/* Plugin details use underlined tabs above the columns. SegmentedTabs owns focus and selection. */
.ap-transfer .ap-transfer-tabs {
  display: flex; gap: 28px; padding: 0; height: 38px; background: transparent;
}
.ap-transfer-tabs > [aria-hidden=true] { display: none; }
.ap-transfer .ap-transfer-tabs [role=tab] {
  height: 100%; padding: 0 0 10px; border-radius: 0; border-bottom: 2px solid transparent;
  background: transparent; font-size: 14px; color: var(--dsw-alias-label-secondary);
}
.ap-transfer .ap-transfer-tabs [role=tab][aria-selected=true] {
  border-bottom-color: currentColor; color: var(--dsw-alias-label-primary); font-weight: 500;
}
.ap-transfer .ap-transfer-tabs [role=tab]:focus-visible { outline-offset: -2px; }
@media (hover: hover) {
  .ap-transfer .ap-transfer-tabs [role=tab]:hover { color: var(--dsw-alias-label-primary); }
}
.ap-transfer-scroll { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.ap-transfer-layout {
  display: grid; grid-template-columns: minmax(0,1fr) minmax(0,2fr); gap: clamp(32px,6vw,88px);
  box-sizing: content-box; max-width: 1080px; margin: 0 auto; padding: 28px 32px max(48px,env(safe-area-inset-bottom));
}
.ap-transfer aside { min-width: 0; align-self: start; }
@media (min-width: 761px) and (min-height: 740px) {
  .ap-transfer aside { position: sticky; top: 24px; max-height: calc(100dvh - 160px); overflow-y: auto; }
}
.ap-transfer :is(small,p) { display: block; margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.ap-transfer h2 { margin: 0; font-size: 22px; line-height: 28px; font-weight: 500; }
.ap-transfer aside .ap-transfer-warning { margin-top: 12px; padding-inline-start: 9px; border-inline-start: 2px solid var(--dsw-alias-state-warn-primary); color: inherit; }
.ap-transfer-info { margin: 12px 0 8px; border-bottom: var(--line); padding-bottom: 16px; user-select: text; }
.ap-transfer-info strong { display: block; font-size: 14px; font-weight: 400; white-space: pre-wrap; }
.ap-transfer-info strong.is-done { color: var(--dsw-alias-state-success-primary); }
.ap-transfer-info p, .ap-transfer-info > button, .ap-transfer [data-atlas-transfer-offline] :is(p,button) { margin-top: 6px; }
.ap-transfer-info [role=alert] { white-space: pre-wrap; }
.ap-transfer-cards { min-width: 0; }
.ap-transfer section { margin-bottom: 28px; }
.ap-transfer-card {
  padding-inline: 16px; border: .5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));
  border-radius: var(--dsw-radius-xl); background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1));
}
.ap-transfer h3 { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 10px; font-size: 13px; font-weight: 500; }
.ap-transfer h3 small { text-align: end; font-weight: 400; }
.ap-transfer-row { display: flex; align-items: center; gap: 12px; padding-block: 16px; }
.ap-transfer-row + .ap-transfer-row { border-top: var(--line); }
.ap-transfer-row > svg, .ap-transfer-note > svg { flex: none; color: var(--dsw-alias-label-secondary); }
.ap-transfer-row > div { min-width: 0; }
.ap-transfer-row small { margin-top: 4px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.ap-transfer-row[data-transfer-row=home] .ap-transfer-value {
  display: flex; align-items: center; justify-content: flex-end; gap: 10px; max-width: 58%; flex-wrap: wrap;
}
.ap-transfer-value [data-path-label] { flex: 0 1 auto; max-width: 100%; font-size: 14px; user-select: text; }
.ap-transfer-value [data-path-label] + button { flex: none; }
.ap-transfer-value { flex: none; max-width: 45%; margin-inline-start: auto; text-align: end; font-size: 13px; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary); }
.ap-transfer-profile { display: flex; gap: 4px; align-items: center; }
.ap-transfer-profile .ap-transfer-name { width: 156px; max-width: 100%; min-width: 0; box-sizing: border-box; }
.ap-transfer-profile input { min-width: 0; }
.ap-transfer-profile .ap-transfer-anchor { min-width: 0; max-width: 100%; }
.ap-transfer-profile .ap-transfer-selector { max-width: 100%; gap: 12px; }
.ap-transfer-selector:not(:hover):not(:active) { background: var(--dsw-alias-bg-module-platform); }
.ap-transfer-selector > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ap-transfer-selector > svg { flex: none; }
.ap-transfer-name + .ap-transfer-anchor { flex: none; }
.ap-transfer-name + .ap-transfer-anchor .ap-transfer-selector { padding-inline: 10px; }
.ap-transfer-value > button { max-width: 100%; height: auto; min-height: 28px; white-space: normal; }
.ap-transfer .ap-transfer-note { display: flex; align-items: flex-start; gap: 8px; padding-inline: 4px; }
.ap-transfer-note > svg { margin-top: 2px; }
@media (max-width: 760px) {
  .ap-transfer > header { padding: 10px 12px; }
  .ap-transfer-navigation { width: calc(100% - 32px); }
  .ap-transfer > header button { padding-inline: 8px; }
  .ap-transfer-layout { grid-template-columns: minmax(0,1fr); gap: 18px; padding: 20px 16px max(32px, env(safe-area-inset-bottom)); }
  .ap-transfer h2 { font-size: 18px; line-height: 24px; }
  .ap-transfer-info { margin: 8px 0; padding-bottom: 10px; }
  .ap-transfer section { margin-bottom: 18px; }
  .ap-transfer-row { gap: 8px; padding-block: 12px; }
}
@media (max-width: 350px) { .ap-transfer-row > svg { display: none; } }
`
export const CSS = BASE_CSS + knobTriSwitchCss(PROFILE_OWNER) + SPOTLIGHT_CSS + PAGE_EXTRA_CSS + TRANSFER_CSS
