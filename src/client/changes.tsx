import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Button, IconChevronUpOutlineRegular, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { sceneOf, stale, type Change, type Item, type Items, type Result } from '../lib/scenes.js'
import { rowLabel, sources, warning } from './questions.js'
import type { Translate } from './messages.js'

interface PendingProps {
  t: Translate
  items: Items
  changed: Change[]
  plan?: Result
  review?: boolean
  blockedReason?: string
  restoring?: boolean
  onReset: (change: Change) => void
  onCancel: () => void
  onApply: () => void
}

function impact(t: Translate, item: Item) {
  const action = warning(t, item) ?? (item.status === 'install' ? t('install') : item.status === 'start' ? t('enable')
    : item.status === 'stop' ? t('disable') : item.actual === 'running' ? t('continues') : t(item.actual))
  return [action, sources(t, item)].filter(Boolean).join(' · ')
}

function InstallAction({ t, packages, onApply }: { t: Translate; packages: readonly string[]; onApply: () => void }) {
  const [open, setOpen] = useState(false)
  const cancel = () => setOpen(false)
  return <>
    <Button variant="primary" data-action="apply" data-atlas-apply="" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {t('reviewInstall')}
    </Button>
    {open && <Modal open onClose={cancel} title={t('installConfirmTitle')} closeLabel={t('cancel')}
      description={t('installConfirmDesc')} className="ap-install-dialog" contentClassName="ap-install-content"
      footer={<div className="ap-actions">
        <Button variant="outline" data-action="cancel-install" data-atlas-install-cancel="" data-modal-autofocus="" onClick={cancel}>{t('cancel')}</Button>
        <Button variant="primary" data-action="confirm" data-atlas-confirm="" onClick={onApply}>{t('installConfirmButton')}</Button>
      </div>}>
      <ul>{packages.map(pkg => <li key={pkg}><code>{pkg}</code></li>)}</ul>
    </Modal>}
  </>
}

export function PendingChanges({
  t, items, changed, plan, review, blockedReason, restoring, onReset, onCancel, onApply,
}: PendingProps) {
  const listId = useId()
  const list = useRef<HTMLUListElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState(Boolean(restoring || review))
  useLayoutEffect(() => { if (review) setExpanded(true) }, [review])
  const focusRow = useRef<number | undefined>(restoring ? 0 : undefined)
  const count = changed.length
  const packages = plan?.installs ?? []
  const installing = packages.length > 0
  const signature = JSON.stringify([changed, packages, changed.map(change => plan?.items[change.leaf])])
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
    <ul className="ap-changes" hidden={!expanded} id={listId} ref={list} aria-label={t('changes', { count })}>
      {changed.map((change, index) => {
        const { owner, leaf, demand } = change
        const key = `${sceneOf(owner)}:${leaf}`
        const label = rowLabel(t, sceneOf(owner), leaf)
        const valueId = `${listId}-${key}`
        return <li key={key} data-change={key} data-atlas-change={key}>
          <span>{label}</span>
          <span id={valueId}>
            {!stale(items, change) && <>{t(items[leaf].requests[owner] === 'run' ? 'after' : 'before')} → </>}
            <strong>{t(demand === 'run' ? 'after' : 'before')}</strong>
            {stale(items, change) ? <small className="ap-warning" data-stale="">{t('outdated')}</small>
              : plan && <small>{impact(t, plan.items[leaf])}</small>}
          </span>
          <Button variant="ghost" size="sm" data-atlas-reset={key} className="ap-icon" title={t('reset')}
            aria-label={`${t('reset')} · ${label}`} aria-describedby={valueId} onClick={event => {
              if (event.detail === 0) focusRow.current = index
              onReset(change)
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
      <Button variant="ghost" ref={toggle} data-action="preview" data-atlas-details="" aria-expanded={expanded} aria-controls={listId}
        aria-description={blockedReason} onClick={event => {
          if (!expanded && event.detail === 0) focusRow.current = 0
          setExpanded(!expanded)
        }}>
        {disclosure}<IconChevronUpOutlineRegular className="ap-chevron" size={14} />
      </Button>
      <div className="ap-actions" aria-live="polite">
        <Button variant="outline" data-action="cancel" data-atlas-cancel="" title={t('discard')} onClick={onCancel}>{t('cancel')}</Button>
        {/* Replacing the plan or losing access unmounts the dialog and invalidates the pending confirmation. */}
        {installing && !blockedReason
          ? <InstallAction key={signature} t={t} packages={packages} onApply={onApply} />
          : <Button variant="primary" data-action="apply" data-atlas-apply="" title={blockedReason} disabled={Boolean(blockedReason)} onClick={onApply}>
            {installing ? t('reviewInstall') : t('applyCount', { count })}
          </Button>}
      </div>
    </div>
  </div>
}
