export const CSS = `
[data-atlas-profile] {
  --ap-accent: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary));
  --ap-tint: color-mix(in srgb, var(--ap-accent) 9%, transparent);
  --ap-rule: .5px solid var(--dsw-alias-border-l1);
  --ap-label: var(--dsw-alias-label-secondary);
  --ap-fill: var(--dsw-alias-bg-layer-1);
  container: atlas-profile / inline-size;
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.5;
  padding: 4px 0 12px;
}
[data-atlas-profile] * { box-sizing: border-box; min-width: 0; }
[data-atlas-profile] :where(h2,h3,p,fieldset,figure,ul) { margin: 0; padding: 0; border: 0; }
[data-atlas-profile] h2 { font-size: 16px; font-weight: 600; line-height: 24px; margin-bottom: 14px; }
[data-atlas-profile] h3 { font-size: 14px; font-weight: 500; line-height: 20px; }
[data-atlas-profile] :is(p,small,figcaption) { display: block; font-size: 12px; line-height: 18px; font-weight: 400; color: var(--ap-label); }
[data-atlas-profile] small { margin-top: 3px; }
[data-atlas-profile] :is(button,summary) {
  min-height: 30px; margin: 0; padding: 0; background: transparent; color: inherit; border: 0;
  font: inherit; cursor: pointer; border-radius: 7px; text-align: start; overflow-wrap: anywhere;
  -webkit-tap-highlight-color: transparent; transition: background-color .14s ease;
}
[data-atlas-profile] :is(button,summary):active:not(:disabled) { opacity: .8; }
[data-atlas-profile] :is(button,summary):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--ap-accent));
  outline-offset: 2px;
}
[data-atlas-profile] :is(button:disabled,fieldset:disabled summary) { opacity: .64; cursor: default; }
[data-atlas-profile] :is(.ap-row,.ap-question,.ap-combo,.ap-scenes > button,.ap-toggle,.ap-toggle button:first-child,.ap-changes li) {
  display: flex; align-items: center; justify-content: space-between; gap: 6px 12px;
}
[data-atlas-profile] .ap-row { flex-wrap: wrap; }
[data-atlas-profile] .ap-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 4px 10px;
  font-size: 12.5px; font-weight: 500; line-height: 19px; border: 1px solid var(--dsw-alias-border-l2);
}
[data-atlas-profile] .ap-chevron { flex: none; color: var(--ap-label); }
[data-atlas-profile] .ap-workspace { margin-bottom: 12px; }
[data-atlas-profile] .ap-scenes { margin: 0 0 14px; }
[data-atlas-profile] .ap-scenes > p { margin-bottom: 6px; }
[data-atlas-profile] :is(.ap-scenes > button,.ap-combo) { width: 100%; padding: 9px 10px; font-weight: 500; }
[data-atlas-profile] .ap-scenes > button + button { margin-top: 3px; }
[data-atlas-profile] :is(.ap-scene-state,.ap-combo > span:last-child) { flex: none; max-width: 30%; color: var(--ap-accent); font-size: 12px; }
[data-atlas-profile] .ap-diagrams { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; margin-bottom: 6px; }
[data-atlas-profile] figure { display: grid; justify-items: center; align-content: start; gap: 6px; text-align: center; }
[data-atlas-profile] figure svg {
  display: block; width: 100%; height: auto; max-width: 265px; color: var(--ap-label);
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px;
}
[data-atlas-profile] .ap-questions > div + div, [data-atlas-profile] .ap-group + .ap-group { border-top: var(--ap-rule); }
[data-atlas-profile] .ap-question { width: 100%; padding: 13px 0; font-size: 13.5px; font-weight: 500; line-height: 20px; }
[data-atlas-profile] .ap-question small { text-wrap: pretty; }
[data-atlas-profile] .ap-editor { padding: 0 0 12px; }
[data-atlas-profile] .ap-editor > p { margin: 9px 0 3px; }
[data-atlas-profile] .ap-options { display: grid; gap: 3px; margin-bottom: 6px; }
[data-atlas-profile] .ap-options > button { display: flex; align-items: flex-start; gap: 9px; padding: 8px 10px; font-weight: 500; }
[data-atlas-profile] .ap-options > button::before {
  content: ''; width: 14px; height: 14px; margin-top: 3px; border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 50%; flex: none; box-sizing: border-box;
}
[data-atlas-profile] .ap-options > [aria-pressed=true]::before { border: 4px solid var(--ap-accent); background: var(--ap-fill); }
[data-atlas-profile] :is(.ap-options,.ap-scenes,.ap-group) > [aria-pressed=true] { background: var(--ap-tint); }
[data-atlas-profile] .ap-toggle { gap: 3px; }
[data-atlas-profile] .ap-toggle button:first-child { flex: 1; padding: 7px 0; }
[data-atlas-profile] [role=switch] i { flex: none; width: 30px; border-radius: 12px; padding: 2px; background: var(--dsw-alias-state-idle-primary); }
[data-atlas-profile] [role=switch] i::before { content: ''; display: block; width: 14px; height: 14px; border-radius: 50%; background: var(--dsw-alias-bg-base); }
[data-atlas-profile] [aria-checked=true] i { background: var(--ap-accent); }
[data-atlas-profile] [aria-checked=true] i::before { margin-left: auto; }
[data-atlas-profile] .ap-external { width: 30px; flex: none; text-align: center; font-size: 16px; color: var(--ap-label); }
[data-atlas-profile] .ap-right { padding: 14px 0 4px; }
[data-atlas-profile] .ap-segments {
  display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); padding: 3px; margin: 10px 0 6px; gap: 2px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); border-radius: 10px;
}
[data-atlas-profile] .ap-segments > button { text-align: center; font-size: 12.5px; padding: 5px; color: var(--ap-label); }
[data-atlas-profile] .ap-segments > [aria-pressed=true] {
  background: var(--ap-fill); box-shadow: 0 1px 3px var(--dsw-alias-border-l1); font-weight: 500; color: var(--dsw-alias-label-primary);
}
[data-atlas-profile] .ap-more { font-weight: 600; margin: 22px 0 6px; }
[data-atlas-profile] summary { padding: 8px 0; font-weight: 500; }
[data-atlas-profile] summary::marker { font-size: 11px; color: var(--ap-label); }
[data-atlas-profile] .ap-editor summary { font-size: 12px; color: var(--ap-label); }
[data-atlas-profile] .ap-group > summary { padding: 11px 0; }
[data-atlas-profile] .ap-group[open] { padding-bottom: 10px; }
[data-atlas-profile] .ap-links { justify-content: start; color: var(--ap-accent); }
[data-atlas-profile] .ap-manage { margin-top: 14px; }
[data-atlas-profile] .ap-bar {
  position: sticky; bottom: 0; z-index: 1; margin-top: 10px; padding: 9px 0;
  border-top: 1px solid var(--dsw-alias-border-l2); background: var(--ap-fill); max-height: 45dvh; overflow: auto;
  box-shadow: 0 26px 0 0 var(--ap-fill);
}
[data-atlas-profile] :is(button,summary) { scroll-margin-block: 36px 190px; }
[data-atlas-profile] .ap-bar :is(button,summary) { scroll-margin-block: 0; }
[data-atlas-profile] .ap-scope { margin: 5px 0; }
[data-atlas-profile] .ap-bar ul { list-style: none; font-size: 12px; }
[data-atlas-profile] .ap-changes { max-height: min(180px, 23dvh); overflow: auto; }
[data-atlas-profile] .ap-changes li { gap: 8px; }
[data-atlas-profile] .ap-changes li span:nth-child(2) { margin-left: auto; text-align: end; color: var(--ap-label); flex-shrink: 0; max-width: 55%; }
[data-atlas-profile] .ap-changes strong { color: var(--ap-accent); font-weight: 500; }
@container atlas-profile (min-width: 520px) {
  [data-atlas-profile] .ap-changes:has(li:nth-child(4)) { display: grid; grid-template-columns: 1fr 1fr; column-gap: 24px; }
  [data-atlas-profile] .ap-changes li { gap: 6px; }
  [data-atlas-profile] .ap-changes .ap-external { width: 22px; }
}
[data-atlas-profile] .ap-actions { justify-content: end; gap: 8px; margin-top: 7px; }
[data-atlas-profile] .ap-primary { background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); border-color: transparent; }
[data-atlas-profile] :is(.ap-warning,.ap-error,.ap-ok) { font-size: 12px; padding: 5px 0; }
[data-atlas-profile] .ap-error { color: var(--dsw-alias-state-error-primary); }
[data-atlas-profile] .ap-warning { color: var(--dsw-alias-state-warn-primary); }
[data-atlas-profile] .ap-ok { display: inline-block; margin-right: 12px; }
[data-atlas-profile] .ap-ok::before { content: '✓'; color: var(--dsw-alias-state-success-primary); margin-inline-end: 5px; }
@media (hover:hover) {
  [data-atlas-profile] :is(button:not(:disabled,.ap-primary,[aria-pressed=true]),summary):hover { background: var(--dsw-alias-interactive-bg-hover); }
  [data-atlas-profile] button.ap-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
}
[data-atlas-profile] button:not(:disabled,.ap-primary):active { background: var(--dsw-alias-interactive-bg-active); }
@container atlas-profile (max-width: 440px) {
  [data-atlas-profile] .ap-diagrams { gap: 8px; }
  [data-atlas-profile] .ap-changes { max-height: min(98px, 15dvh); }
  [data-atlas-profile] .ap-segments > button { padding-inline: 3px; }
}
@container atlas-profile (max-width: 280px) {
  [data-atlas-profile] .ap-segments { grid-template-columns: 1fr; }
}
@media (pointer: coarse) {
  [data-atlas-profile] :is(button,summary) { min-height: 40px; }
  [data-atlas-profile] .ap-external { width: 36px; }
}
@media (prefers-reduced-motion: reduce) {
  [data-atlas-profile] * { transition: none; }
}
`
