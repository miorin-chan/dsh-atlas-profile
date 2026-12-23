const BASE_CSS = `
[data-atlas-profile] {
  --ap-accent: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary));
  --ap-secondary: var(--dsw-alias-label-secondary);
  --ap-divider: .5px solid var(--dsw-alias-border-l2);
  --ap-inset: 16px;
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
  --ap-card-radius: var(--dsw-radius-xl, 16px);
  padding-inline: var(--ap-inset);
  border: .5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));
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
[data-atlas-profile] .ap-group > summary small { margin: 0 0 0 auto; text-align: end; max-width: 50%; }
[data-atlas-profile] :is(.ap-group,.ap-composite) > summary:focus-visible { outline: 2px solid var(--ap-accent); outline-offset: -2px; }
[data-atlas-profile] :is(.ap-group,.ap-composite):not([open]) > summary .ap-chevron { transform: rotate(180deg); }
[data-atlas-profile] :is(.ap-feature,.ap-composite,.ap-link) { margin-inline-start: 12px; border-top: var(--ap-divider); }
[data-atlas-profile] .ap-section > .ap-composite { margin-inline-start: 0; border-top: 0; }
[data-atlas-profile] .ap-section > .ap-composite + .ap-composite { border-top: var(--ap-divider); }
[data-atlas-profile] .ap-composite > summary { padding-block: 10px; }
[data-atlas-profile] .ap-composite > .ap-feature { margin-inline-start: 22px; }
[data-atlas-profile] .ap-section > .ap-composite > .ap-feature { margin-inline-start: 12px; }
[data-atlas-profile] .ap-tweaks-head { margin-bottom: 10px; }
/* A platform's own presets read like the rows beside them, one per line. */
[data-atlas-profile] .ap-group > .ap-scene-list { grid-template-columns: minmax(0, 1fr); gap: 4px; margin: 0 -12px 8px; }
[data-atlas-profile] .ap-group > .ap-scene-list .ap-scene { background-color: transparent; }
[data-atlas-profile] .ap-tweaks-head p { margin-top: 2px; }
[data-atlas-profile] .ap-link { padding-block: 10px; flex-wrap: nowrap; }
[data-atlas-profile] .ap-search { display: flex; align-items: center; gap: 6px; border-radius: var(--dsw-radius-md,12px);
  padding: 0 10px; background: var(--dsw-alias-bg-module-platform); border: var(--ap-divider); margin-bottom: 20px; }
[data-atlas-profile] .ap-search:focus-within { outline: 1px solid var(--ap-accent); }
[data-atlas-profile] .ap-search input { background: none; border: 0; padding: 8px 2px; font: inherit; color: inherit; min-width: 0; flex: 1; outline: none; }
[data-atlas-profile] .ap-search input::-webkit-search-cancel-button { display: none; }
[data-atlas-profile] .ap-search button { color: var(--ap-secondary); font: inherit; background: none; border: 0; cursor: pointer; font-size: 18px; width: 28px; height: 28px; }
[data-atlas-profile] .ap-composite-switch { display: flex; flex: none; margin-inline-start: auto; }
/* Atlas Dev CollectionSwitch, mixed only. Match Switch.module.css in dsh-client-ui-primitives 0.3.0-rc.4. */
[data-atlas-profile] .ap-tri {
  box-sizing: border-box; position: relative; display: block; width: 52px; height: 20px; margin: 0; padding: 0; border: 0;
  border-radius: 999px; corner-shape: round; background: var(--dsw-alias-border-l3); cursor: pointer;
  touch-action: pan-y; user-select: none; -webkit-user-select: none;
}
[data-atlas-profile] .ap-tri::before {
  content: ''; position: absolute; inset: 0 auto 0 0; border-radius: inherit; corner-shape: round; pointer-events: none;
  width: calc(20px + 32px * var(--ap-pos)); background: var(--dsw-alias-brand-primary); opacity: clamp(0, var(--ap-pos) * 6, 1);
}
[data-atlas-profile] .ap-tri > span {
  position: absolute; top: 2px; left: calc(2px + 32px * var(--ap-pos)); width: 16px; height: 16px;
  border-radius: 50%; corner-shape: round; background: var(--dsw-alias-label-primary-foreground); pointer-events: none;
}
[data-atlas-profile] .ap-tri > span::after {
  content: ''; position: absolute; inset: 7px 5px; border-radius: 1px; background: var(--dsw-alias-brand-primary);
}
[data-atlas-profile] .ap-tri[data-dragging] { cursor: grabbing; }
[data-atlas-profile] .ap-tri:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--ap-accent)); outline-offset: 2px;
}
[data-atlas-profile] .ap-tri:disabled { opacity: .5; cursor: default; }
[data-atlas-profile] .ap-pref { gap: 8px; margin-inline-start: 14px; font-size: 13px; padding: 5px 0 10px; }
[data-atlas-profile] .ap-wide { padding-block: 8px; }
[data-atlas-profile] .ap-device-status { margin-top: 10px; padding-top: 8px; border-top: var(--ap-divider); }
[data-atlas-profile] .ap-wide .ap-pref { font-size: 14px; padding: 0; margin: 0; }
[data-atlas-profile] .ap-item-image {
  display: block; width: 88px; max-height: 64px; object-fit: contain; flex: none; box-sizing: border-box;
  background: var(--dsw-alias-bg-base); border: var(--ap-divider); border-radius: var(--dsw-radius-xs, 6px);
}
.ap-install-dialog .ap-install-meta { display: block; margin-top: 2px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
[data-atlas-profile] .ap-segments { display: flex; flex-wrap: wrap; background: var(--dsw-alias-bg-module-platform); padding: 3px; gap: 2px; border-radius: var(--dsw-radius-sm,8px); }
[data-atlas-profile] .ap-segments button { border: 0; border-radius: var(--dsw-radius-xs,6px); padding: 4px 9px; flex: 1 0 auto; max-width: 100%;
  font: inherit; font-size: 13px; line-height: 20px; background: transparent; color: var(--ap-secondary); cursor: pointer; }
[data-atlas-profile] .ap-segments button[aria-pressed=true] { background: var(--dsw-alias-bg-layer-2); box-shadow: 0 0 0 1px var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
[data-atlas-profile] .ap-segments button:disabled { cursor: default; opacity: .55; }
[data-atlas-profile] .ap-banner {
  display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; box-sizing: border-box;
  margin-bottom: 20px; padding: 16px 18px;
  border-radius: var(--dsw-radius-xl, 16px);
  border: 1px solid color-mix(in srgb, var(--ap-accent) 30%, var(--dsw-alias-border-l2));
  background: linear-gradient(135deg,
    color-mix(in srgb, var(--ap-accent) 11%, var(--dsw-alias-bg-module-platform)),
    color-mix(in srgb, var(--ap-accent) 4%, var(--dsw-alias-bg-layer-2)));
}
[data-atlas-profile] .ap-banner-icon, .ap-universe-dialog .ap-banner-icon {
  display: grid; place-items: center; flex: none; box-sizing: border-box; width: 44px; height: 44px;
  border-radius: var(--dsw-radius-lg, 12px); background: var(--dsw-alias-bg-layer-2); border: var(--ap-divider);
}
[data-atlas-profile] .ap-banner-copy, .ap-universe-dialog .ap-banner-copy { flex: 1 1 200px; min-width: 0; }
[data-atlas-profile] .ap-banner-head, .ap-universe-dialog .ap-banner-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
[data-atlas-profile] .ap-banner-head strong, .ap-universe-dialog .ap-banner-head strong {
  font-size: 15px; line-height: 22px; font-weight: 600; color: var(--dsw-alias-label-primary);
}
[data-atlas-profile] .ap-banner-badge, .ap-universe-dialog .ap-banner-badge {
  display: inline-flex; align-items: center; padding: 1px 8px; border-radius: 999px; corner-shape: round;
  font-size: 11px; line-height: 16px; font-weight: 500;
  color: var(--ap-accent);
  background: color-mix(in srgb, var(--ap-accent) 14%, transparent);
  border: .5px solid color-mix(in srgb, var(--ap-accent) 28%, transparent);
}
[data-atlas-profile] .ap-banner-copy p, .ap-universe-dialog .ap-banner-copy p {
  margin-top: 4px; font-size: 13px; line-height: 19px; color: var(--ap-secondary);
}
[data-atlas-profile] .ap-banner-cta { flex: none; display: flex; align-items: center; }
[data-atlas-profile] .ap-banner-cta button { min-height: 36px; height: auto; padding-inline: 16px; }
.ap-universe-dialog { --ap-accent: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); --ap-secondary: var(--dsw-alias-label-secondary); --ap-divider: .5px solid var(--dsw-alias-border-l2); }
.ap-universe-dialog .ap-universe-intro { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 14px; }
.ap-universe-dialog .ap-universe-facts { display: flex; flex-direction: column; gap: 10px; }
.ap-universe-dialog .ap-message { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 13px; line-height: 20px; }
.ap-universe-dialog .ap-message > :first-child { flex: none; }
.ap-universe-dialog .ap-success { color: var(--dsw-alias-state-success-primary); }
.ap-universe-dialog .ap-error { color: var(--dsw-alias-state-error-primary); }
[data-atlas-profile] .ap-views { width: fit-content; max-width: 100%; margin-bottom: 20px; }
[data-atlas-profile] .ap-steps { display: flex; flex-wrap: wrap; gap: 2px 4px; margin: 0 0 18px -8px; }
[data-atlas-profile] .ap-steps button {
  border: 0; border-radius: var(--dsw-radius-xs,6px); padding: 3px 8px; font: inherit; font-size: 13px; line-height: 20px;
  background: none; color: var(--ap-secondary); cursor: pointer;
}
[data-atlas-profile] .ap-steps button[aria-current] { color: var(--dsw-alias-label-primary); font-weight: 500; }
/* The bar stays put between short steps. Review has its list inside the bar instead. */
[data-atlas-profile] .ap-guide:not([data-atlas-guide="review"]) { min-height: 330px; }
[data-atlas-profile] .ap-step-head { margin-bottom: 12px; }
[data-atlas-profile] .ap-step-head > h3 { font-size: 16px; line-height: 24px; outline: none; scroll-margin-block: 96px 200px; }
[data-atlas-profile] .ap-step > * + .ap-section { margin-top: 12px; }
[data-atlas-profile] .ap-step > .ap-step-head + .ap-section { margin-top: 0; }
[data-atlas-profile] .ap-step .ap-scenes { padding-block: 10px; }
[data-atlas-profile] .ap-step .ap-scene-list { grid-template-columns: minmax(0, 1fr); gap: 4px; margin: 0 -8px; }
[data-atlas-profile] .ap-step .ap-scene { background-color: transparent; }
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
[data-atlas-profile] .ap-scenes { padding-block: 16px; }
[data-atlas-profile] .ap-scene-list { display: grid; gap: 4px; margin: 8px -8px 0; }
[data-atlas-profile] .ap-scene {
  position: relative; padding: 9px 12px; border-radius: var(--dsw-radius-md, 12px);
}
[data-atlas-profile] .ap-scene label { display: flex; align-items: flex-start; gap: 10px; }
[data-atlas-profile] .ap-scene label > :first-child { margin-top: 2px; }
[data-atlas-profile] .ap-scene label::after { content: ''; position: absolute; inset: 0; }
[data-atlas-profile] .ap-scene small { margin-top: 3px; margin-inline-start: 26px; text-wrap: balance; }
[data-atlas-profile] .ap-scene:has(input:disabled) small { color: var(--dsw-alias-label-tertiary); }
[data-atlas-profile] .ap-layout-preview { margin-inline-start: 12px; }
[data-atlas-profile] .ap-preview-title { margin-bottom: 8px; }
[data-atlas-profile] .ap-diagrams {
  display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; padding-bottom: 16px; align-items: center;
}
[data-atlas-profile] .ap-diagrams figure { display: grid; align-self: start; gap: 7px; text-align: center; text-wrap: balance; }
[data-atlas-profile] .ap-diagrams svg {
  display: block; box-sizing: border-box; width: 100%; height: auto; color: var(--ap-secondary);
  border: var(--ap-divider); border-radius: var(--dsw-radius-sm, 8px);
}
[data-atlas-profile] .ap-scene:has(input:is(:checked,:indeterminate):enabled) {
  background: var(--dsw-alias-appearance-selected-fill, var(--dsw-alias-interactive-bg-active));
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 1px) var(--dsw-alias-appearance-selected-border, var(--ap-secondary));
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
[data-atlas-profile] .ap-toggle .ap-copy small { text-wrap: balance; word-break: keep-all; }
[data-atlas-profile] .ap-icon { padding: 0; flex: none; width: 28px; color: var(--ap-secondary); }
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
[data-atlas-profile] .ap-outcomes { max-height: min(132px, 18dvh); }
[data-atlas-profile] .ap-outcomes:last-child { border-bottom: 0; }
[data-atlas-profile] :is(.ap-changes,.ap-outcomes) li { min-height: 32px; padding-block: 5px; line-height: 19px; }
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
  [data-atlas-profile] .ap-scene:has(input:enabled:not(:checked,:indeterminate)):hover { background-color: var(--dsw-alias-interactive-bg-hover); }
  [data-atlas-profile] .ap-steps button:hover { background: var(--dsw-alias-interactive-bg-hover); }
}
@container atlas-profile (min-width: 520px) {
  [data-atlas-profile] .ap-scene-list { grid-template-columns: 1fr 1fr; gap: 10px 14px; margin: 10px 0 0; }
  [data-atlas-profile] .ap-scene { padding: 12px 14px; background: var(--dsw-alias-bg-module-platform); }
  [data-atlas-profile] .ap-feedback .ap-message { font-size: 14px; }
  [data-atlas-profile] .ap-manage { font-size: 13px; }
}
@container atlas-profile (max-width: 440px) {
  [data-atlas-profile] .ap-banner { padding: 14px; gap: 10px 12px; }
  [data-atlas-profile] .ap-banner-cta { flex-basis: 100%; }
  [data-atlas-profile] .ap-banner-cta button { width: 100%; }
  [data-atlas-profile] :is(.ap-feature,.ap-composite,.ap-link,.ap-layout-preview) { margin-inline-start: 0; }
  [data-atlas-profile] .ap-copy { gap: 8px; }
  [data-atlas-profile] .ap-composite > .ap-feature { margin-inline-start: 8px; }
  [data-atlas-profile] .ap-diagrams { gap: 8px; }
  [data-atlas-profile] .ap-changes { --ap-list-height: min(240px, 30dvh); }
  [data-atlas-profile] [data-atlas-details] { font-size: 13px; }
}
@container atlas-profile (max-width: 300px) {
  [data-atlas-profile] .ap-section { --ap-inset: 12px; }
  [data-atlas-profile] .ap-scene-list { margin-inline: 0; }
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
  [data-atlas-profile] .ap-icon { width: 36px; height: 36px; }
  [data-atlas-profile] .ap-toggle { min-height: 44px; }
  [data-atlas-profile] :is(.ap-segments,.ap-steps) button { min-height: 36px; }
}
/* Folds slide both ways and arriving content fades, at the pace of the native dialogs. Removed content leaves at once. */
@keyframes ap-fade { from { opacity: 0; } }
@keyframes ap-rise { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: no-preference) {
  [data-atlas-profile] {
    --ap-motion: var(--ds-transition-duration, .2s) var(--ds-ease-in-out, cubic-bezier(.4,0,.2,1));
    interpolate-size: allow-keywords;
  }
  [data-atlas-profile] .ap-tri:not([data-dragging]) span { transition: left .14s ease; }
  [data-atlas-profile] .ap-tri:not([data-dragging])::before { transition: width .14s ease, opacity .14s ease; }
  [data-atlas-profile] .ap-chevron { transition: transform .16s ease; }
  [data-atlas-profile] :is(.ap-scene,.ap-segments button) { transition: background-color .12s ease, box-shadow .12s ease, color .12s ease; }
  [data-atlas-profile] > :is(.ap-banner,.ap-search,.ap-section,.ap-more,.ap-message), :is([data-atlas-suggestions],[data-atlas-tips]) .ap-item, [data-atlas-profile] .ap-step,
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
  /* A new pending note makes its row taller. Give the rows below time to move. */
  [data-atlas-profile] small.ap-pending {
    overflow: clip; transition: height var(--ap-motion), margin var(--ap-motion), opacity var(--ap-motion);
  }
  @starting-style {
    [data-atlas-profile] .ap-changes { height: 0; padding-block: 0; opacity: 0; }
    [data-atlas-profile] small.ap-pending { opacity: 0; }
    [data-atlas-profile] :is(.ap-feature,.ap-scene) small.ap-pending { height: 0; margin-top: 0; }
  }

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
:is([data-atlas-profile],.ap-spot-root) .ap-map-lbl {
  font-size: 7.4px; fill: var(--ap-secondary, #6b7280); text-anchor: middle;
  paint-order: stroke; stroke: var(--dsw-alias-bg-base, Canvas); stroke-width: 3px; stroke-linejoin: round;
}
:is([data-atlas-profile],.ap-spot-root) .ap-map-lbl.on { fill: var(--ap-accent, #4d6bfe); font-weight: 600; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-pin circle { fill: var(--ap-accent, #4d6bfe); stroke: var(--dsw-alias-bg-base, Canvas); stroke-width: 1.5; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-pin text { fill: #fff; font-size: 7.5px; font-weight: 700; text-anchor: middle; dominant-baseline: central; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-hit { cursor: pointer; outline: none; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-hit:focus-visible .ap-map-r { stroke: var(--ap-accent, #4d6bfe); stroke-width: 1.6; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-pill rect { fill: var(--dsw-alias-bg-base, Canvas); stroke: var(--dsw-alias-border-l2, color-mix(in srgb, currentColor 22%, transparent)); }
:is([data-atlas-profile],.ap-spot-root) .ap-map-pill.on rect { fill: var(--ap-accent, #4d6bfe); stroke: var(--ap-accent, #4d6bfe); }
:is([data-atlas-profile],.ap-spot-root) .ap-map-pill text { font-size: 7.4px; font-weight: 600; fill: var(--ap-secondary, #5c5f66); text-anchor: middle; dominant-baseline: central; }
:is([data-atlas-profile],.ap-spot-root) .ap-map-pill.on text { fill: #fff; }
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
  position: fixed; z-index: 1; padding: 15px 16px 13px; border-radius: 14px;
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, CanvasText);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0,0,0,.1));
  box-shadow: var(--dsw-elevation-prominent, 0 18px 48px rgba(0,0,0,.24));
}
.ap-spot-fallback { top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(360px, calc(100vw - 32px)); }
.ap-spot-kicker { font-size: 11.5px; font-weight: 600; color: var(--ap-accent); margin-bottom: 4px; }
.ap-spot-card strong { display: block; font-size: 14.5px; margin-bottom: 4px; }
.ap-spot-card p { margin: 0 0 8px; font-size: 13px; color: var(--ap-secondary); line-height: 1.55; }
.ap-spot-card small { font-size: 11.5px; color: var(--ap-secondary); }
.ap-spot-map { margin: 8px 0; }
.ap-spot-actions { display: flex; align-items: center; gap: 6px; margin-top: 10px; }
.ap-spot-actions small { margin-inline-end: auto; }
`
const PAGE_EXTRA_CSS = `
/* ---- Onboarding welcome, Q&A, review, done & chips ---- */
[data-atlas-profile] .ap-welcome-hero {
  display: grid; grid-template-columns: 1fr minmax(200px, 280px); gap: 20px; align-items: center;
  padding: 20px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 14px);
  background: var(--dsw-alias-bg-module-platform);
}
[data-atlas-profile] .ap-eyebrow { font-size: 12px; font-weight: 600; color: var(--ap-accent); margin-bottom: 6px; }
[data-atlas-profile] .ap-welcome-copy h3 { font-size: 18px; line-height: 1.35; margin: 0 0 8px; }
[data-atlas-profile] .ap-welcome-copy p { margin: 0; font-size: 13px; color: var(--ap-secondary); line-height: 1.6; }
[data-atlas-profile] .ap-already { display: flex; align-items: center; gap: 7px; margin-top: 10px !important; color: var(--dsw-alias-label-primary) !important; font-size: 12.5px !important; }
[data-atlas-profile] .ap-dot-ok { width: 7px; height: 7px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-state-success-primary, #1f9d55); flex: none; }
[data-atlas-profile] .ap-welcome-map { margin: 0; }
[data-atlas-profile] .ap-welcome-map figcaption { margin-top: 6px; font-size: 11.5px; color: var(--ap-secondary); line-height: 1.45; }
[data-atlas-profile] .ap-paths { margin-top: 14px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 14px); overflow: hidden; }
[data-atlas-profile] .ap-path { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-top: 1px solid var(--dsw-alias-border-l2); }
[data-atlas-profile] .ap-path:first-child { border-top: 0; }
[data-atlas-profile] .ap-path-main { background: color-mix(in srgb, var(--ap-accent) 5%, transparent); }
[data-atlas-profile] .ap-path-num {
  width: 22px; height: 22px; border-radius: 50%; corner-shape: round; border: 1px solid var(--dsw-alias-border-l2);
  display: inline-flex; align-items: center; justify-content: center; font-size: 11.5px; color: var(--ap-secondary); flex: none;
}
[data-atlas-profile] .ap-path-main .ap-path-num { background: var(--ap-accent); border-color: var(--ap-accent); color: #fff; }
[data-atlas-profile] .ap-path-copy { flex: 1; min-width: 0; }
[data-atlas-profile] .ap-path-copy strong { display: block; font-size: 13.5px; }
[data-atlas-profile] .ap-path-copy small { display: block; font-size: 12px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-assure { margin: 12px 2px 0; font-size: 12px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-step-head { margin-bottom: 12px; }
[data-atlas-profile] .ap-step-head h3 { margin: 0 0 2px; font-size: 17px; }
[data-atlas-profile] .ap-step-why { margin: 0; font-size: 13px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-steps button { display: inline-flex; align-items: center; gap: 6px; text-align: start; }
[data-atlas-profile] .ap-step-num {
  width: 18px; height: 18px; border-radius: 50%; corner-shape: round; border: 1px solid var(--dsw-alias-border-l2);
  display: inline-flex; align-items: center; justify-content: center; font-size: 11px; flex: none;
}
[data-atlas-profile] .ap-steps button[aria-current="step"] .ap-step-num { border-color: var(--ap-accent); color: var(--ap-accent); font-weight: 600; }
[data-atlas-profile] .ap-steps button[data-done] .ap-step-num { background: var(--ap-accent); border-color: var(--ap-accent); color: #fff; }
[data-atlas-profile] .ap-step-lbl small { display: block; font-size: 11px; color: var(--ap-secondary); font-weight: 400; line-height: 1.2; }
[data-atlas-profile] .ap-qgrid { display: grid; grid-template-columns: 1fr minmax(210px, 260px); gap: 18px; align-items: start; }
[data-atlas-profile] .ap-qleft { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
[data-atlas-profile] .ap-scene-stack { display: flex; flex-direction: column; gap: 8px; }
[data-atlas-profile] .ap-none-card {
  display: flex; align-items: flex-start; gap: 10px; width: 100%; padding: 12px 14px; text-align: start;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-module-platform); color: inherit; cursor: pointer;
}
[data-atlas-profile] .ap-none-card[aria-pressed="true"] { border-color: var(--ap-accent); box-shadow: inset 0 0 0 1px var(--ap-accent); }
[data-atlas-profile] .ap-none-dot {
  width: 16px; height: 16px; margin-top: 2px; border-radius: 4px; border: 1.4px solid var(--dsw-alias-border-l2);
  display: inline-flex; align-items: center; justify-content: center; font-size: 11px; flex: none;
}
[data-atlas-profile] .ap-none-dot.on { background: var(--ap-accent); border-color: var(--ap-accent); color: #fff; }
[data-atlas-profile] .ap-none-copy strong { display: block; font-size: 13.5px; font-weight: 600; }
[data-atlas-profile] .ap-none-copy small { display: block; font-size: 12px; color: var(--ap-secondary); margin-top: 2px; }
[data-atlas-profile] .ap-qmap { display: flex; flex-direction: column; gap: 10px; }
[data-atlas-profile] .ap-legend { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 12px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-legend li { display: flex; align-items: center; gap: 6px; }
[data-atlas-profile] .ap-sw { width: 12px; height: 9px; border-radius: 2px; flex: none; }
[data-atlas-profile] .ap-sw.on { background: color-mix(in srgb, var(--ap-accent) 20%, transparent); border: 1.2px solid var(--ap-accent); }
[data-atlas-profile] .ap-sw.hint { border: 1.2px dashed var(--ap-accent); }
[data-atlas-profile] .ap-tip-aside { border-inline-start: 2px solid var(--dsw-alias-border-l2); padding-inline-start: 10px; }
[data-atlas-profile] .ap-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
[data-atlas-profile] .ap-chip {
  display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 8px 0 4px; border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base, Canvas); font-size: 12px; color: var(--ap-secondary);
}
[data-atlas-profile] .ap-chip img, [data-atlas-profile] .ap-chip-icon { width: 18px; height: 18px; flex: none; border-radius: 4px; }
[data-atlas-profile] .ap-chip-shared { border-style: dashed; }
[data-atlas-profile] .ap-chip-have { opacity: .82; }
[data-atlas-profile] .ap-chip-btn { cursor: pointer; padding-inline: 8px; }
[data-atlas-profile] .ap-chip-btn.on { border-color: var(--ap-accent); color: var(--ap-accent); background: color-mix(in srgb, var(--ap-accent) 10%, transparent); }
[data-atlas-profile] .ap-scene-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 6px; }
[data-atlas-profile] .ap-tag { display: inline-flex; align-items: center; padding: 1px 7px; border-radius: 6px; font-size: 11.5px; background: var(--dsw-alias-bg-module-platform); color: var(--ap-secondary); }
[data-atlas-profile] .ap-tag-accent { background: color-mix(in srgb, var(--ap-accent) 12%, transparent); color: var(--ap-accent); }
[data-atlas-profile] .ap-loc { font-size: 11.5px; color: var(--ap-accent); }
[data-atlas-profile] .ap-rv-top, [data-atlas-profile] .ap-done-hero {
  display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 16px 18px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 14px); margin-bottom: 12px;
}
[data-atlas-profile] .ap-rv-summary h3, [data-atlas-profile] .ap-done-copy h3 { margin: 0 0 4px; font-size: 17px; }
[data-atlas-profile] .ap-rv-summary p, [data-atlas-profile] .ap-done-copy p { margin: 0; font-size: 13px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-stats { display: flex; flex-wrap: wrap; gap: 18px; margin-top: 12px; }
[data-atlas-profile] .ap-stats strong { display: block; font-size: 20px; line-height: 1.1; }
[data-atlas-profile] .ap-stats small { font-size: 11.5px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-stat-muted { opacity: .45; }
[data-atlas-profile] .ap-rv-group, [data-atlas-profile] .ap-done-list {
  border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md, 12px); padding: 2px 14px; margin-bottom: 10px;
}
[data-atlas-profile] .ap-rv-head { font-size: 12px; color: var(--ap-secondary); padding: 8px 0 4px; }
[data-atlas-profile] .ap-rv-row, [data-atlas-profile] .ap-done-row {
  display: flex; align-items: center; gap: 10px; padding: 9px 0; border-top: 1px solid var(--dsw-alias-border-l2);
}
[data-atlas-profile] .ap-rv-head + .ap-rv-row, [data-atlas-profile] .ap-done-row:first-child { border-top: 0; }
[data-atlas-profile] .ap-rv-copy, [data-atlas-profile] .ap-done-text { flex: 1; min-width: 0; }
[data-atlas-profile] .ap-rv-copy strong, [data-atlas-profile] .ap-done-text strong { display: block; font-size: 13.5px; }
[data-atlas-profile] .ap-rv-copy small, [data-atlas-profile] .ap-done-text small { display: block; font-size: 12px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-rv-val { font-size: 12px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-done-ok { display: inline-flex; align-items: center; gap: 6px; color: var(--dsw-alias-state-success-primary, #1f9d55); font-weight: 600; font-size: 12.5px; margin-bottom: 6px; }
[data-atlas-profile] .ap-pin-badge {
  width: 20px; height: 20px; border-radius: 50%; corner-shape: round; background: var(--ap-accent); color: #fff;
  font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex: none;
}
[data-atlas-profile] .ap-done-when { font-size: 11.5px; color: var(--ap-secondary); white-space: nowrap; }
[data-atlas-profile] .ap-done-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
[data-atlas-profile] .ap-restore-wrap { margin-inline-start: auto; font-size: 12px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-related { margin-top: 16px; padding-top: 12px; border-top: 1px dashed var(--dsw-alias-border-l2); }
[data-atlas-profile] .ap-related small { display: block; font-size: 12px; color: var(--ap-secondary); margin-bottom: 6px; }
[data-atlas-profile] .ap-count-label { font-size: 13px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-link-btn {
  border: 0; background: none; padding: 0; color: var(--ap-accent); font: inherit; cursor: pointer;
  text-decoration: underline; text-underline-offset: 3px;
}
[data-atlas-profile] .ap-quiet-offer {
  display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 14px 2px 0;
  padding-top: 12px; border-top: 1px dashed var(--dsw-alias-border-l2); font-size: 12.5px; color: var(--ap-secondary);
}
[data-atlas-profile] .ap-filter-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; }
[data-atlas-profile] .ap-filter-bar .ap-search { flex: 1 1 180px; margin: 0; }
[data-atlas-profile] .ap-filter-controls { display: flex; gap: 6px; flex-wrap: wrap; }
[data-atlas-profile] .ap-pill {
  height: 34px; padding: 0 11px; border-radius: var(--dsw-radius-md, 10px);
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base, Canvas);
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; cursor: pointer; white-space: nowrap;
}
[data-atlas-profile] .ap-pill.on { border-color: var(--ap-accent); color: var(--ap-accent); background: color-mix(in srgb, var(--ap-accent) 10%, transparent); }
[data-atlas-profile] .ap-surface-pop {
  padding: 12px 14px; margin-bottom: 12px; border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg, 14px); background: var(--dsw-alias-bg-base, Canvas);
}
[data-atlas-profile] .ap-surface-hint { margin: 8px 0 6px; font-size: 12px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-surface-foot { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l2); font-size: 12px; }
@container atlas-profile (max-width: 480px) {
  [data-atlas-profile] .ap-welcome-hero, [data-atlas-profile] .ap-qgrid { grid-template-columns: 1fr; }
  [data-atlas-profile] .ap-rv-top, [data-atlas-profile] .ap-done-hero { flex-direction: column; align-items: stretch; }
}
`
export const CSS = BASE_CSS + SPOTLIGHT_CSS + PAGE_EXTRA_CSS
