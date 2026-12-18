import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Button, IconChevronUpOutlineRegular, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { ATLAS_BUNDLES } from '../lib/catalog.js'
import { RIGHT, type Setting, type Settings } from '../lib/choices.js'
import type { MutationPlan } from '../lib/planner.js'
import type { Translate } from './messages.js'

interface PendingProps {
  t: Translate
  base: Settings
  settings: Settings
  changed: readonly Setting[]
  layoutStatus?: string
  plan: MutationPlan
  signature: string
  blockedReason?: string
  restoring?: boolean
  onReset: (key: Setting) => void
  onCancel: () => void
  onApply: () => void
}

function valueLabel(t: Translate, value: Settings[Setting]) {
  return typeof value === 'boolean' ? t(value ? 'after' : 'before') : t(RIGHT[value])
}

function InstallAction({ t, packages, onApply }: { t: Translate; packages: readonly string[]; onApply: () => void }) {
  const [open, setOpen] = useState(false)
  const cancel = () => setOpen(false)
  return <>
    <Button variant="primary" data-atlas-apply="" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {t('reviewInstall')}
    </Button>
    {open && <Modal open onClose={cancel} title={t('installConfirmTitle')} closeLabel={t('cancel')}
      description={t('installConfirmDesc')} className="ap-install-dialog" contentClassName="ap-install-content"
      footer={<div className="ap-actions">
        <Button variant="outline" data-atlas-install-cancel="" data-modal-autofocus="" onClick={cancel}>{t('cancel')}</Button>
        <Button variant="primary" data-atlas-confirm="" onClick={onApply}>{t('installConfirmButton')}</Button>
      </div>}>
      <ul>{packages.map(pkg => <li key={pkg}><code>{pkg}</code></li>)}</ul>
      <p>{t('activate')}</p>
    </Modal>}
  </>
}

export function PendingChanges({
  t, base, settings, changed, layoutStatus, plan, signature, blockedReason, restoring, onReset, onCancel, onApply,
}: PendingProps) {
  const listId = useId()
  const list = useRef<HTMLUListElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState(Boolean(restoring))
  const focusRow = useRef<number | undefined>(restoring ? 0 : undefined)
  const count = changed.length
  const installing = plan.installBundles.length > 0
  const activating = plan.bundleEnable.filter(name => !plan.installBundles.includes(name)
    && Object.values(ATLAS_BUNDLES).some(pkg => name === pkg))
  const disclosure = installing ? t(expanded ? 'hideCount' : 'showCount', { count }) : t(expanded ? 'hideChanges' : 'showChanges')

  // The list opens above its button. Keyboard users enter at the first row and keep their place after a reset.
  useLayoutEffect(() => {
    const index = focusRow.current
    focusRow.current = undefined
    if (expanded && index !== undefined) {
      list.current?.children[Math.min(index, count - 1)]?.querySelector('button')?.focus({ preventScroll: index === 0 })
    }
  }, [expanded, count])

  return <div data-atlas-changes="" onKeyDown={event => {
    if (expanded && event.key === 'Escape' && event.currentTarget.contains(event.target as Node)) {
      event.preventDefault()
      setExpanded(false)
      toggle.current?.focus({ preventScroll: true })
    }
  }}>
    {activating.length > 0 && <p className="ap-scope">{t('activate')} {activating.join(', ')}</p>}
    <ul className="ap-changes" hidden={!expanded} id={listId} ref={list} aria-label={t('changes', { count })}>
      {changed.map((key, index) => {
        const label = t(key === 'right' ? 'layout' : key === 'filter' && settings.hide ? 'listControl' : key)
        const valueId = `${listId}-${key}`
        return <li key={key} data-atlas-change={key}>
          <span>{label}</span>
          <span id={valueId}>{key === 'right' && layoutStatus ? layoutStatus : valueLabel(t, base[key])} → <strong>{valueLabel(t, settings[key])}</strong></span>
          <Button variant="ghost" size="sm" data-atlas-reset={key} className="ap-icon" title={t('reset')}
            aria-label={`${t('reset')} · ${label}`} aria-describedby={valueId} onClick={event => {
              if (event.detail === 0) focusRow.current = index
              onReset(key)
            }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 3 2 6l3 3M2 6h8a3.5 3.5 0 0 1 0 7H7" />
            </svg>
          </Button>
        </li>
      })}
    </ul>
    <div className="ap-row ap-controls">
      <Button variant="ghost" ref={toggle} data-atlas-details="" aria-expanded={expanded} aria-controls={listId}
        aria-description={blockedReason} onClick={event => {
          if (!expanded && event.detail === 0) focusRow.current = 0
          setExpanded(!expanded)
        }}>
        {disclosure}<IconChevronUpOutlineRegular className="ap-chevron" size={14} />
      </Button>
      <div className="ap-actions" aria-live="polite">
        <Button variant="outline" data-atlas-cancel="" title={t('discard')} onClick={onCancel}>{t('cancel')}</Button>
        {/* Replacing the plan or losing access unmounts the dialog and invalidates the pending confirmation. */}
        {installing && !blockedReason
          ? <InstallAction key={signature} t={t} packages={plan.installBundles} onApply={onApply} />
          : <Button variant="primary" data-atlas-apply="" title={blockedReason} disabled={Boolean(blockedReason)} onClick={onApply}>
            {installing ? t('reviewInstall') : t('applyCount', { count })}
          </Button>}
      </div>
    </div>
  </div>
}
