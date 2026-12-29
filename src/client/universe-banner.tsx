import { Button, IconCheckCircleOutlineRegular, IconRightUpOutlineRegular, Modal, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useId, useRef, useState } from 'react'
import { formatErrorDetail, sanitizeDiagnostic } from '@miorin/dsh-plugin-manager-ui/diagnostic'
import { UNIVERSE_OWNER } from '../lib/planner.js'
import type { createStandaloneStore } from '../lib/standalone-store.js'
import type { ProfileLabelKey, Translate } from './messages.js'

type Store = ReturnType<typeof createStandaloneStore>
type Phase =
  | { kind: 'loading' }
  | { kind: 'ready'; ticket: string; version: string; registry?: string }
  | { kind: 'installing' }
  | { kind: 'done' }
  | { kind: 'restart' }
  | { kind: 'error'; messageKey: ProfileLabelKey; detail?: string }

/** Universe's own emblem, scoped with per-instance gradient/mask IDs. */
function UniverseIcon() {
  const id = useId(), planet = `${id}-planet`, orbit = `${id}-orbit`
  return <svg width="32" height="32" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={planet} x1="15" y1="8" x2="19" y2="28" gradientUnits="userSpaceOnUse">
        <stop stopColor="#93A9F6" /><stop offset="1" stopColor="#5252CE" />
      </linearGradient>
      <mask id={orbit} maskUnits="userSpaceOnUse" x="0" y="0" width="36" height="36">
        <circle cx="18" cy="18" r="10.5" fill="white" />
        <path d="M3 18a15 4.5 0 0 0 30 0" stroke="black" strokeWidth="4.6" />
      </mask>
    </defs>
    <g transform="rotate(-30 18 18)">
      <path d="M3 18a15 4.5 0 0 1 30 0" stroke="#5571DA" strokeWidth="2.2" />
      <circle cx="18" cy="18" r="10.5" fill={`url(#${planet})`} mask={`url(#${orbit})`} />
      <path d="M3 18a15 4.5 0 0 0 30 0" stroke="#57ACDE" strokeWidth="2.2" />
    </g>
    <circle cx="8" cy="8" r="2" fill="#57ACDE" />
  </svg>
}

function errorKey(status: string, reason?: string): ProfileLabelKey {
  if (status === 'unavailable' || reason === 'not-found') return 'universeUnavailable'
  if (reason === 'scripts') return 'universeScripts'
  if (status === 'stale' || status === 'conflict') return 'noticeChanged'
  return 'universeFailed'
}

export function UniverseBanner({ show, variant = 'banner', onDismiss, store, t, canInstall, locked, openUniverse, openPlugins }: {
  show: boolean; variant?: 'banner' | 'quiet'; onDismiss?: () => void
  store: Store; t: Translate; canInstall: boolean; locked: boolean
  openUniverse?: () => void; openPlugins?: () => void
}) {
  const [modalOpen, setModalOpen] = useState(false)
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const turn = useRef(0)
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (modalOpen && phase.kind === 'ready') cancelRef.current?.focus()
  }, [modalOpen, phase.kind])

  async function lookup() {
    const current = ++turn.current
    setPhase({ kind: 'loading' })
    try {
      const res = await store.previewUniverse()
      if (turn.current !== current) return
      if (res.status === 'ready' && res.ticket && res.packageVersion) {
        setPhase({ kind: 'ready', ticket: res.ticket, version: res.packageVersion, registry: res.registry })
      } else if (res.status === 'already-installed') {
        setPhase({ kind: 'done' })
      } else {
        setPhase({ kind: 'error', messageKey: errorKey(res.status, res.reason), detail: res.detail ? sanitizeDiagnostic(res.detail) : undefined })
      }
    } catch (err) {
      if (turn.current === current) setPhase({ kind: 'error', messageKey: 'universeFailed', detail: formatErrorDetail(err) })
    }
  }

  async function confirmInstall(ticket: string) {
    const current = ++turn.current
    setPhase({ kind: 'installing' })
    try {
      const res = await store.installUniverse(ticket)
      if (turn.current !== current) return
      if (res.status === 'applied' || res.status === 'already-installed') setPhase({ kind: 'done' })
      else if (res.status === 'restart-required') setPhase({ kind: 'restart' })
      else setPhase({ kind: 'error', messageKey: errorKey(res.status, res.reason), detail: res.detail ? sanitizeDiagnostic(res.detail) : undefined })
    } catch (err) {
      if (turn.current === current) setPhase({ kind: 'error', messageKey: 'universeFailed', detail: formatErrorDetail(err) })
    }
  }

  const openModal = () => { setModalOpen(true); void lookup() }
  const closeModal = () => {
    if (phase.kind === 'installing') return
    turn.current++
    setModalOpen(false)
  }

  if (!show && !modalOpen) return null
  const showCard = show && variant === 'banner'
  const showQuiet = show && variant === 'quiet'
  return <>
    {showCard && <section className="ap-banner" data-atlas-companion-banner="universe" aria-label={t('universeBannerTitle')}>
      <div className="ap-banner-icon" aria-hidden="true"><UniverseIcon /></div>
      <div className="ap-banner-copy">
        <div className="ap-banner-head">
          <strong>{t('universeBannerTitle')}</strong>
          <span className="ap-banner-badge">{t('universeBannerTag')}</span>
        </div>
        <p>{t('universeBannerDesc')}</p>
      </div>
      <div className="ap-banner-cta">
        <Button variant="primary" data-atlas-companion-install="universe" disabled={locked || !canInstall}
          title={!canInstall ? t('noticeReadOnly') : undefined} onClick={openModal}>
          {t('universeBannerAction')}
        </Button>
        {onDismiss && <Button variant="ghost" size="sm" data-action="dismiss-universe-banner" onClick={onDismiss}>
          {t('dontShowAgain')}
        </Button>}
      </div>
    </section>}
    {showQuiet && <p className="ap-quiet-offer" data-atlas-companion-quiet="universe">
      <span>{t('universeQuietHint')}</span>
      <button type="button" className="ap-link-btn" data-atlas-companion-install="universe" disabled={locked || !canInstall}
        title={!canInstall ? t('noticeReadOnly') : undefined} onClick={openModal}>
        {t('universeQuietAction')}
      </button>
    </p>}
    {modalOpen && <Modal open onClose={closeModal} title={t('universeModalTitle')} closeLabel={t('cancel')}
      className="ap-install-dialog ap-universe-dialog" contentClassName="ap-install-content"
      footer={<div className="ap-actions">
        {phase.kind === 'ready' && <>
          <Button ref={cancelRef} variant="outline" data-action="cancel-universe" data-modal-autofocus="" onClick={closeModal}>{t('cancel')}</Button>
          <Button variant="primary" data-action="confirm-universe" onClick={() => void confirmInstall(phase.ticket)}>{t('install')}</Button>
        </>}
        {(phase.kind === 'loading' || phase.kind === 'installing') &&
          <Button variant="outline" data-action="cancel-universe" data-modal-autofocus="" disabled={phase.kind === 'installing'} onClick={closeModal}>{t('cancel')}</Button>}
        {phase.kind === 'done' && <>
          <Button variant="outline" data-action="close-universe" onClick={closeModal}>{t('close')}</Button>
          {openUniverse && <Button variant="primary" data-action="open-universe" onClick={() => { closeModal(); openUniverse() }}>
            {t('openUniverse')}<IconRightUpOutlineRegular size={14} />
          </Button>}
        </>}
        {phase.kind === 'restart' &&
          <Button variant="primary" data-action="close-universe" onClick={closeModal}>{t('close')}</Button>}
        {phase.kind === 'error' && <>
          {openPlugins && <Button variant="outline" data-action="open-plugins" onClick={() => { closeModal(); openPlugins() }}>
            {t('pluginList')}<IconRightUpOutlineRegular size={14} />
          </Button>}
          <Button variant="outline" data-action="close-universe" onClick={closeModal}>{t('close')}</Button>
          <Button variant="primary" data-action="retry-universe" onClick={() => void lookup()}>{t('retry')}</Button>
        </>}
      </div>}>
      <div className="ap-universe-intro">
        <div className="ap-banner-icon" aria-hidden="true"><UniverseIcon /></div>
        <div className="ap-banner-copy">
          <div className="ap-banner-head">
            <strong>{t('universeBannerTitle')}</strong>
            <span className="ap-banner-badge">{t('universeBannerTag')}</span>
          </div>
          <span className="ap-install-meta"><code>{UNIVERSE_OWNER}</code></span>
          <p>{t('universeBannerDesc')}</p>
        </div>
      </div>
      {phase.kind === 'loading' && <p className="ap-message" role="status"><StateDot state="ongoing" />{t('universeChecking')}</p>}
      {phase.kind === 'installing' && <p className="ap-message" role="status"><StateDot state="ongoing" />{t('progressInstalling')}</p>}
      {phase.kind === 'ready' && <div className="ap-universe-facts">
        <ul><li>
          <span className="ap-install-meta">{t('universeVersion', { version: phase.version })}</span>
          {phase.registry && <span className="ap-install-meta">{t('expectedSource', { source: phase.registry })}</span>}
        </li></ul>
        <p className="ap-install-meta">{t('universeInstallNotice')}</p>
      </div>}
      {phase.kind === 'done' && <p className="ap-message" role="status"><IconCheckCircleOutlineRegular className="ap-success" size={18} />{t('universeInstalled')}</p>}
      {phase.kind === 'restart' && <p className="ap-message" role="status"><StateDot state="warning" />{t('noticeRestart')}</p>}
      {phase.kind === 'error' && <>
        <p className="ap-message ap-error" role="alert"><StateDot state="error" appearance="step" size={16} /><span>{t(phase.messageKey)}</span></p>
        {phase.detail && <pre className="ap-outcome-detail" data-atlas-error-detail="">{phase.detail}</pre>}
      </>}
    </Modal>}
  </>
}
