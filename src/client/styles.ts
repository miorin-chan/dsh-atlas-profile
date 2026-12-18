export const CSS = `
[data-atlas-profile] {
  --ap-accent: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary));
  --ap-secondary: var(--dsw-alias-label-secondary);
  --ap-divider: .5px solid var(--dsw-alias-border-l2);
  --ap-inset: 16px;
  container: atlas-profile / inline-size;
  min-width: 0;
  padding-block: 8px;
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: 22px;
  overflow-wrap: anywhere;
}
[data-atlas-profile] :where(h2,h3,p,fieldset,figure,ul) { min-width: 0; margin: 0; padding: 0; border: 0; }
[data-atlas-profile] h2 { margin-bottom: 24px; font-size: 18px; line-height: 28px; font-weight: 500; }
[data-atlas-profile] h3 { font-size: 13px; line-height: 22px; font-weight: 500; }
[data-atlas-profile] :where(p,small,figcaption) { font-size: 12px; line-height: 18px; font-weight: 400; color: var(--ap-secondary); }
[data-atlas-profile] small { display: block; margin-top: 4px; }
[data-atlas-profile] :where(button,summary,input) { scroll-margin-block: 32px 200px; }
[data-atlas-profile] :where(button,summary,label) { overflow-wrap: anywhere; -webkit-tap-highlight-color: transparent; }
[data-atlas-profile] :where(button:not([role]),summary):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--ap-accent));
  outline-offset: 2px;
}
[data-atlas-profile] :is(.ap-row,.ap-message,.ap-add,.ap-changes li,summary,.ap-toggle label) {
  display: flex; align-items: center; gap: 8px;
}
[data-atlas-profile] .ap-row { flex-wrap: wrap; justify-content: space-between; }
[data-atlas-profile] .ap-heading { margin-bottom: 10px; }
[data-atlas-profile] .ap-more { margin-top: 28px; }
[data-atlas-profile] .ap-section {
  --ap-card-radius: var(--dsw-radius-xl, 16px);
  --ap-highlight-inset: 4px;
  padding-inline: var(--ap-inset);
  border: .5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));
  border-radius: var(--ap-card-radius);
  background: var(--dsw-alias-settings-card-fill, transparent);
}
[data-atlas-profile] .ap-item + .ap-item { border-top: var(--ap-divider); }
/* Keep the whole row clickable. Only the highlight and focus ring sit inside the card. */
[data-atlas-profile] :is(.ap-disclosure,.ap-group > summary,.ap-editor summary) {
  box-sizing: border-box; width: calc(100% + 2 * var(--ap-inset)); margin-inline: calc(-1 * var(--ap-inset));
  border: var(--ap-highlight-inset) solid transparent; border-radius: var(--ap-card-radius);
  padding: calc(15px - var(--ap-highlight-inset)) calc(var(--ap-inset) - var(--ap-highlight-inset));
  gap: 10px; height: auto; text-align: start; font-weight: 400; justify-content: flex-start;
}
[data-atlas-profile] .ap-section :is(button.ap-disclosure,summary) {
  background-clip: padding-box; outline-offset: calc(-1 * var(--ap-highlight-inset));
}
[data-atlas-profile] summary {
  list-style: none; cursor: pointer; border-radius: var(--dsw-radius-sm, 8px);
}
[data-atlas-profile] summary::-webkit-details-marker { display: none; }
[data-atlas-profile] .ap-chevron { color: var(--ap-secondary); flex: none; transition: transform .16s ease; }
[data-atlas-profile] :is(summary,.ap-disclosure) .ap-chevron { margin-inline-start: auto; }
[data-atlas-profile] :is([aria-expanded=true],details[open] > summary) > .ap-chevron { transform: rotate(180deg); }
[data-atlas-profile] summary > svg:first-child { flex: none; color: var(--ap-secondary); }
[data-atlas-profile] .ap-scenes { padding-top: 16px; }
[data-atlas-profile] .ap-scene-list { display: grid; gap: 4px; margin: 8px -8px 0; }
[data-atlas-profile] .ap-scene {
  position: relative; padding: 9px 12px; border-radius: var(--dsw-radius-md, 12px);
}
[data-atlas-profile] .ap-scene label { display: flex; align-items: flex-start; gap: 10px; }
[data-atlas-profile] .ap-scene label > :first-child { margin-top: 2px; }
[data-atlas-profile] .ap-scene label::after { content: ''; position: absolute; inset: 0; }
[data-atlas-profile] .ap-scene small { margin-top: 3px; margin-inline-start: 26px; text-wrap: balance; }
[data-atlas-profile] .ap-scene:has(input:disabled) small { color: var(--dsw-alias-label-tertiary); }
[data-atlas-profile] .ap-diagrams {
  display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; padding: 16px 0 2px; align-items: center;
}
[data-atlas-profile] figure { display: grid; align-self: start; gap: 7px; text-align: center; text-wrap: balance; }
[data-atlas-profile] figure svg {
  display: block; box-sizing: border-box; width: 100%; height: auto; color: var(--ap-secondary);
  border: var(--ap-divider); border-radius: var(--dsw-radius-sm, 8px);
}
[data-atlas-profile] .ap-editor { padding-bottom: 10px; }
[data-atlas-profile] .ap-editor > p { margin: 12px 0 4px; }
[data-atlas-profile] .ap-editor summary { padding-block: calc(11px - var(--ap-highlight-inset)); font-size: 13px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-options { display: grid; gap: 6px; }
[data-atlas-profile] .ap-choice {
  width: 100%; height: auto; padding: 11px 14px; gap: 12px;
  justify-content: space-between; text-align: start; background: var(--dsw-alias-bg-module-platform);
}
[data-atlas-profile] .ap-choice > svg, [data-atlas-profile] .ap-add { flex: none; color: var(--ap-accent); }
[data-atlas-profile] .ap-add { gap: 3px; font-size: 12px; max-width: 36%; }
[data-atlas-profile] .ap-add svg { flex: none; }
[data-atlas-profile] :is(.ap-choice[aria-pressed=true],.ap-scene:has(input:is(:checked,:indeterminate):enabled)) {
  background: var(--dsw-alias-appearance-selected-fill, var(--dsw-alias-interactive-bg-active));
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 1px) var(--dsw-alias-appearance-selected-border, var(--ap-secondary));
}
[data-atlas-profile] .ap-toggle { position: relative; display: flex; align-items: center; }
[data-atlas-profile] .ap-toggle label {
  width: 100%; padding-block: 10px; gap: 16px; justify-content: space-between; cursor: pointer;
}
[data-atlas-profile] .ap-toggle label:has(:disabled) { color: var(--ap-secondary); cursor: default; }
[data-atlas-profile] .ap-toggle .ap-icon { position: absolute; inset-inline-end: 44px; }
[data-atlas-profile] .ap-toggle .ap-icon + label .ap-copy { padding-inline-end: 36px; }
[data-atlas-profile] .ap-icon { padding: 0; flex: none; width: 28px; color: var(--ap-secondary); }
[data-atlas-profile] .ap-right { padding-block: 16px; }
[data-atlas-profile] .ap-right p { margin-top: 6px; }
[data-atlas-profile] .ap-segments { display: grid; grid-auto-columns: minmax(0,1fr); margin-top: 10px; }
[data-atlas-profile] .ap-segments > [role=tab] {
  height: auto; min-height: 28px; padding: 4px 8px; white-space: normal; text-wrap: balance;
}
[data-atlas-profile] .ap-group[open] { padding-bottom: 8px; }
[data-atlas-profile] .ap-group .ap-choice { margin-bottom: 4px; }
[data-atlas-profile] .ap-links { justify-content: flex-start; }
[data-atlas-profile] :is(.ap-links,[data-atlas-jump]) { margin-block: 6px; }
[data-atlas-profile] .ap-footer { margin-top: 16px; }
[data-atlas-profile] .ap-bar {
  position: sticky; bottom: 0; z-index: 2; margin-top: 16px; padding: 12px var(--ap-inset);
  border-top: var(--ap-divider); background: var(--dsw-alias-bg-layer-1); max-height: 45dvh; overflow: auto;
  box-shadow: 0 26px 0 0 var(--dsw-alias-bg-layer-1);
}
[data-atlas-profile] .ap-bar :is(button,summary) { scroll-margin-block: 0; }
[data-atlas-profile] [data-atlas-changes] { width: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
[data-atlas-profile] [data-atlas-changes] > :is([role=group],details[open],.ap-scope) { width: 100%; }
[data-atlas-profile] details:not([open]) + .ap-scope { order: -1; }
[data-atlas-profile] .ap-bar summary { padding-block: 4px; font-size: 13px; font-weight: 500; }
[data-atlas-profile] .ap-bar ul { list-style: none; font-size: 12px; }
[data-atlas-profile] .ap-changes { max-height: min(180px, 23dvh); overflow: auto; margin-top: 4px; }
[data-atlas-profile] .ap-changes li { gap: 4px; padding-block: 2px; line-height: 18px; }
[data-atlas-profile] .ap-changes li span:nth-child(2) { margin-inline-start: auto; text-align: end; color: var(--ap-secondary); flex: none; max-width: 52%; }
[data-atlas-profile] .ap-changes strong { color: var(--ap-accent); font-weight: 500; }
[data-atlas-profile] .ap-actions { justify-content: flex-end; margin-inline-start: auto; }
[data-atlas-profile] .ap-feedback { display: flex; align-items: center; gap: 8px; width: 100%; }
[data-atlas-profile] .ap-feedback > .ap-row { flex: 1; min-width: 0; }
[data-atlas-profile] [data-atlas-undo] { margin-inline-start: auto; height: auto; min-height: 28px; padding-block: 4px; }
[data-atlas-profile] .ap-message { font-size: 13px; line-height: 20px; }
[data-atlas-profile] .ap-message > :first-child { flex: none; }
[data-atlas-profile] .ap-error { color: var(--dsw-alias-state-error-primary); }
[data-atlas-profile] .ap-warning { padding-block: 8px; color: var(--dsw-alias-state-warn-primary); }
@media (hover: hover) {
  [data-atlas-profile] :is(summary,.ap-scene:has(input:enabled:not(:checked,:indeterminate))):hover { background-color: var(--dsw-alias-interactive-bg-hover); }
}
[data-atlas-profile] summary:active { background-color: var(--dsw-alias-interactive-bg-active); }
@container atlas-profile (min-width: 520px) {
  [data-atlas-profile] .ap-scene-list { grid-template-columns: 1fr 1fr; gap: 10px 14px; margin: 10px 0 0; }
  [data-atlas-profile] .ap-scene { padding: 12px 14px; background: var(--dsw-alias-bg-module-platform); }
  [data-atlas-profile] .ap-changes:has(li:nth-child(4)) { display: grid; grid-template-columns: 1fr 1fr; column-gap: 20px; }
}
@container atlas-profile (max-width: 440px) {
  [data-atlas-profile] .ap-diagrams { gap: 8px; }
  [data-atlas-profile] .ap-changes { max-height: min(118px, 15dvh); }
  [data-atlas-profile] .ap-segments > [role=tab] { padding-inline: 3px; }
}
@container atlas-profile (max-width: 300px) {
  [data-atlas-profile] :is(.ap-section,.ap-bar) { --ap-inset: 12px; }
  [data-atlas-profile] .ap-scene-list { margin-inline: 0; }
  [data-atlas-profile] :is([data-atlas-changes],.ap-bar summary) { column-gap: 4px; }
  [data-atlas-profile] .ap-actions button { padding-inline: 8px; }
}
@media (pointer: coarse) {
  [data-atlas-profile] :is(.ap-actions button,[data-atlas-scenes],[data-atlas-undo],[data-atlas-jump],.ap-manage,.ap-bar summary,[data-atlas-reveal]) { min-height: 40px; height: auto; }
  [data-atlas-profile] .ap-segments > [role=tab] { min-height: 38px; }
  [data-atlas-profile] .ap-icon { width: 36px; height: 36px; }
  [data-atlas-profile] .ap-toggle label { box-sizing: border-box; min-height: 44px; }
  [data-atlas-profile] .ap-toggle .ap-icon + label .ap-copy { padding-inline-end: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  [data-atlas-profile] .ap-chevron { transition: none; }
}
`
