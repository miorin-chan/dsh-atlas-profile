import { findMatchingOption } from '../lib/contract.js'
import type { EvaluatedPlan, ItemEvaluation } from '../lib/planner.js'
import { willRun, type Change, type Items, type Leaf } from '../lib/scenes.js'
import type { Translate } from './messages.js'

const accent = 'var(--ap-accent)'
const surface = 'var(--dsw-alias-bg-base)'
const LAYOUT_GROUP = '@miorin/dsh-atlas-profile#layout'
const WIDE_ITEM = '@miorin/dsh-aggressive-sidebar#wide-layout'
const COLLAPSED_ITEM = '@miorin/dsh-subtle-sidebar#enabled'
export const LAYOUT_PREVIEW_ITEMS = [WIDE_ITEM, COLLAPSED_ITEM] as const
type Settings = { collapsed: boolean; quick: boolean; counts: boolean; jobs: boolean; files: boolean; badge: boolean; wide: boolean; full: boolean; hidden: boolean }

function Sidebar({ settings, width }: { settings: Settings; width: number }) {
  const rail = settings.collapsed
  return <g>
    <rect width={width} height="88" fill="currentColor" opacity=".07" />
    <path d={`M${width} 0v88`} stroke="currentColor" opacity=".16" />
    <rect x="5" y="5" width="6" height="6" rx="1.5" fill="none" stroke="currentColor" />
    <path d="M7.5 5.5v5" stroke="currentColor" />
    {settings.quick && <g transform={rail ? 'translate(8 74)' : 'translate(38 8)'} stroke={accent} fill="none" strokeWidth="1.25">
      <circle r="2.4" /><path d="M1.9 1.9l2 2" />
    </g>}
    {rail ? <>
      {settings.counts && <g fill={accent}><circle cx="8" cy="20" r="2.5" /><circle cx="8" cy="28" r="2.5" opacity=".55" /></g>}
      {[40, 51, 62].map(y => <rect key={y} x="5" y={y} width="6" height="5" rx="1.6" opacity=".46" />)}
    </> : <>
      <rect x="15" y="6" width="18" height="4" rx="2" opacity=".48" />
      {!settings.hidden && <g transform="translate(0 18)">
        {Array.from({ length: 4 }, (_, i) => <g key={i} transform={`translate(0 ${i * 8})`}>
          <circle cx="7" cy="2" r="1.7" fill={i === 0 ? accent : 'currentColor'} opacity={i === 0 ? 1 : .46} />
          <rect x="12" y=".5" width={i % 2 ? 17 : 22} height="3" rx="1.5" opacity=".4" />
        </g>)}
      </g>}
      {settings.files && <g fill={accent}><path d="M5 59h3l1 1h3v4H5z" /><rect x="15" y="60" width="20" height="3" rx="1.5" /></g>}
      {settings.jobs && <g fill={accent}><circle cx="7" cy="80" r="2" /><rect x="12" y="78.5" width="18" height="3" rx="1.5" /></g>}
    </>}
  </g>
}

function Chat({ x, width }: { x: number; width: number }) {
  const length = width - 22
  return <g transform={`translate(${x + 11} 0)`}>
    <rect y="6" width={length * .42} height="4" rx="2" opacity=".4" />
    <rect y="20" x={length * .47} width={length * .53} height="12" rx="5" fill={accent} opacity=".18" />
    {[.9, 1, .6].map((n, i) => <rect key={i} y={40 + i * 7} width={length * n} height="3" rx="1.5" opacity=".3" />)}
    <rect y="66" width={length} height="15" rx="6" stroke="currentColor" fill="none" opacity=".4" />
    <circle cx={length - 8} cy="73.5" r="4" fill={accent} />
    <path d={`M${length - 8} 75.5v-4m-1.8 1.8 1.8-1.8 1.8 1.8`} stroke={surface} fill="none" strokeLinecap="round" />
  </g>
}

function WindowPreview({ settings, open, t }: { settings: Settings; open: boolean; t: Translate }) {
  const full = open && settings.wide && settings.full
  const left = full ? 0 : settings.collapsed ? 16 : 45
  const page = open ? settings.wide ? 200 - left : 74 : 0
  const caption = open ? 'open' : 'start'
  const features = full ? [t('wideFull')] : [t(settings.collapsed ? 'collapsed' : 'browse'), settings.quick && t('quick'),
    settings.collapsed ? settings.counts && t('counts') : settings.jobs && t('jobs'),
    !settings.collapsed && settings.files && t('previewFiles'), open && settings.wide && t('aggressive')].filter(Boolean)
  return <figure data-atlas-preview={caption} data-mode={full ? 'full' : open ? settings.wide ? 'wide' : 'split' : settings.collapsed ? 'compact' : 'browse'}
    aria-label={[t(caption), ...features].join(' · ')}>
    <svg viewBox="0 0 200 88" fill="currentColor" aria-hidden="true">
      <rect width="200" height="88" fill={surface} />
      {!full && <Sidebar settings={settings} width={left} />}
      {(!open || !settings.wide) && <>
        <Chat x={left} width={200 - page - left} />
        {settings.badge && <rect x={left + 13 + (178 - page - left) * .42} y="5" width="14" height="6" rx="2" fill={accent} opacity=".6" />}
      </>}
      {open && <g transform={`translate(${200 - page} 0)`}>
        <rect fill={accent} width={page} height="88" opacity=".07" />
        <path d="M0 0v88" stroke={accent} opacity=".3" />
        <path d="M8 4h4l2 2v5H8z" fill={accent} />
        <rect fill={accent} x="17" y="6" width="22" height="3" rx="1.5" opacity=".7" />
        <path d={`M0 15h${page}`} stroke={accent} opacity=".25" />
        <rect x="10" y="24" width={(page - 20) * .58} height="5" rx="2" fill={accent} opacity=".8" />
        {[.96, .88, 1, .61, .8, .93].map((n, i) => <rect key={i} x="10" y={36 + i * 7} width={(page - 20) * n} height="3" rx="1.5" opacity=".34" />)}
      </g>}
    </svg>
    <figcaption>{t(caption)}</figcaption>
  </figure>
}

function Diagrams({ settings, t }: { settings: Settings; t: Translate }) {
  return <div className="ap-diagrams" role="group" aria-label={t('preview')}>
    <WindowPreview settings={settings} open={false} t={t} />
    <WindowPreview settings={settings} open t={t} />
  </div>
}

function optionOf(ev?: ItemEvaluation) {
  return ev && ev.item.control !== 'detail'
    ? ev.previewOption ?? findMatchingOption(ev.item, ev.bundle.rowState === 'active', ev.savedPrefs, false)
    : undefined
}

export function StandaloneLayoutPreview({ groupId, visibleItems, plan, t }: {
  groupId: string; visibleItems: readonly ItemEvaluation[]; plan: EvaluatedPlan; t: Translate
}) {
  if (groupId !== LAYOUT_GROUP || !visibleItems.some(e => e.item.id === WIDE_ITEM || e.item.id === COLLAPSED_ITEM)) return null
  const on = (id: string) => optionOf(plan.items[id])?.target.enabled === true
  const wideEv = plan.items[WIDE_ITEM], wideOpt = optionOf(wideEv)
  const wide = wideOpt ? wideOpt.target.enabled === true : wideEv?.bundle.rowState === 'active'
  return <div className="ap-layout-preview">
    <p className="ap-preview-title">{t('preview')}</p>
    <Diagrams t={t} settings={{
      collapsed: on(COLLAPSED_ITEM),
      quick: on('@miorin/dsh-workspace-switcher#enabled'),
      counts: on('@miorin/dsh-collapsed-sidebar-status#enabled'),
      jobs: on('@miorin/dsh-background-jobs-sidebar#inbox') && on('@miorin/dsh-activity-hub#surface'),
      files: on('@miorin/dsh-preview-file-navigation#enabled'),
      badge: on('@miorin/dsh-workspace-title-badge#enabled'),
      wide,
      full: wide && wideOpt?.target.mode === 'fullscreen',
      hidden: on('@miorin/dsh-session-list-toggle#enabled') && optionOf(plan.items['@miorin/dsh-session-list-toggle#hide-list'])?.target.hidden === true,
    }} />
  </div>
}

export function Preview({ items, changes, t, full, hidden }: { items: Items; changes: Change[]; t: Translate; full: boolean; hidden: boolean }) {
  const active = (leaf: Leaf) => willRun(items[leaf], changes.some(change => change.leaf === leaf))
  return <Diagrams t={t} settings={{
    full, hidden: hidden && active('views'), collapsed: active('collapsed'), quick: active('quick'), counts: active('counts'),
    jobs: active('jobs') && active('activity'), badge: active('badge'), files: active('preview'), wide: active('aggressive'),
  }} />
}
