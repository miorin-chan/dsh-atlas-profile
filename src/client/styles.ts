export const CSS = `
[data-atlas-profile] {
  container-type: inline-size;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 4px 0 8px;
  color: var(--dsw-alias-label-primary);
}

.dsh-atlas-profile-header {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dsh-atlas-profile-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.dsh-atlas-profile-title {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-atlas-profile-subtitle {
  margin: 0;
  font-size: 13px;
  line-height: 19px;
  color: var(--dsw-alias-label-tertiary);
}

.dsh-atlas-profile-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
}

.dsh-atlas-profile-pill[data-exact] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);
  color: var(--dsw-alias-state-business-primary);
}

.dsh-atlas-profile-activity {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}

.dsh-atlas-profile-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 10px 12px;
  border-radius: var(--dsw-radius-lg, 10px);
  border: 0.5px solid var(--dsw-alias-border-l2);
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent);
  font-size: 12.5px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}

.dsh-atlas-profile-notice[data-tone='error'] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-atlas-profile-notice[data-tone='warning'] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 35%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 8%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-atlas-profile-section-head {
  margin: 0 0 8px;
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}

.dsh-atlas-profile-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@container (max-width: 480px) {
  .dsh-atlas-profile-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.dsh-atlas-profile-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 12px 14px;
  border: 0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));
  border-radius: var(--dsw-radius-xl, 12px);
  background: var(--dsw-alias-settings-card-fill, transparent);
  text-align: left;
  font: inherit;
  color: inherit;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease;
}

@media (hover: hover) {
  .dsh-atlas-profile-card:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}

.dsh-atlas-profile-card:active:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-active);
}

.dsh-atlas-profile-card:disabled {
  opacity: 0.6;
  cursor: default;
}

.dsh-atlas-profile-card[data-active='true'] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 55%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent);
}

.dsh-atlas-profile-card:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}

.dsh-atlas-profile-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dsh-atlas-profile-card-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.dsh-atlas-profile-card-title {
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-atlas-profile-badge {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}

.dsh-atlas-profile-badge[data-active='true'] {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);
  color: var(--dsw-alias-state-business-primary);
}

.dsh-atlas-profile-card-desc {
  margin: 0;
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}

.dsh-atlas-profile-group {
  display: flex;
  flex-direction: column;
}

.dsh-atlas-profile-rows {
  display: flex;
  flex-direction: column;
}

.dsh-atlas-profile-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px 14px;
  padding: 12px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}

.dsh-atlas-profile-row:last-child {
  border-bottom: 0;
  padding-bottom: 4px;
}

.dsh-atlas-profile-row[data-muted='true'] .dsh-atlas-profile-row-copy {
  opacity: 0.65;
}

.dsh-atlas-profile-row-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dsh-atlas-profile-row-title-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.dsh-atlas-profile-row-title {
  font-size: 13.5px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}

.dsh-atlas-profile-row-desc {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}

.dsh-atlas-profile-row-error {
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-state-error-primary);
  overflow-wrap: anywhere;
}

.dsh-atlas-profile-row-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.dsh-atlas-profile-partial {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-state-business-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);
}

.dsh-atlas-profile-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 24px;
  padding: 0 7px;
  border: 0;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}

@media (hover: hover) {
  .dsh-atlas-profile-link-btn:hover {
    color: var(--dsw-alias-state-business-primary);
    background: var(--dsw-alias-interactive-bg-hover);
  }
}

.dsh-atlas-profile-link-btn:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}

@container (max-width: 520px) {
  .dsh-atlas-profile-row[data-control-kind='segmented'] {
    grid-template-columns: minmax(0, 1fr);
  }
  .dsh-atlas-profile-row[data-control-kind='segmented'] .dsh-atlas-profile-row-control {
    justify-self: start;
  }
}

@container (max-width: 440px) {
  .dsh-atlas-profile-row {
    grid-template-columns: minmax(0, 1fr);
  }
  .dsh-atlas-profile-row-control {
    justify-self: start;
  }
}

.dsh-atlas-profile-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
  padding-top: 14px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
}

.dsh-atlas-profile-footer-hint {
  flex: 1 1 240px;
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}

.dsh-atlas-profile-install-list {
  margin: 8px 0 0;
  padding-left: 18px;
  font-size: 12.5px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
  font-family: var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
}

.dsh-atlas-profile-status-msg {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
}

.dsh-atlas-profile-retry {
  align-self: flex-start;
  margin-top: 8px;
}

@media (prefers-reduced-motion: reduce) {
  .dsh-atlas-profile-card {
    transition: none;
  }
}
`
