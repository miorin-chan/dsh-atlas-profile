import { useId, useRef, useState } from 'react'
import { ATLAS_BUNDLES, type RightSidebarChoice } from '../lib/catalog.js'
import {
  GROUPS, LIST, MEMBERS, MODES, NAVIGATION, RIGHT, SCENES, keys, matches, toggleScene,
  type Draft, type Feature, type Patch, type Setting, type Settings,
} from '../lib/choices.js'
import type { ProfileSnapshot } from '../lib/planner.js'
import type { ProfileLabelKey, Translate } from './messages.js'
import { Preview } from './preview.js'

export function Chevron({ open }: { open: boolean }) {
  return <svg className="ap-chevron" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path d={open ? 'M3 9l4-4 4 4' : 'M3 5l4 4 4-4'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

function rightModes(t: Translate, choice: RightSidebarChoice, edit: (patch: Patch) => void) {
  const label = RIGHT[choice]
  return <>
    <div className="ap-segments" role="group" aria-label={t('right')}>
      {MODES.map(mode => <button key={mode} type="button" data-atlas-right={mode}
        aria-pressed={mode === choice} onClick={() => edit({ right: mode })}>{t(RIGHT[mode])}</button>)}
    </div>
    <p>{t(`${label}Desc`)}</p>
  </>
}

export function Questions({ t, snapshot, settings, mac, narrow, draft, change, openBundle, installed, layoutStatus }: {
  t: Translate
  snapshot: ProfileSnapshot
  settings: Settings
  mac: boolean
  narrow: boolean
  draft: Draft
  change: (draft: Draft) => void
  openBundle?: (name: string) => void
  installed: ReadonlySet<string>
  layoutStatus: string | undefined
}) {
  const [scenesOpen, setScenesOpen] = useState(false)
  const [question, setQuestion] = useState<'navigation' | 'list'>()
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  const edit = (patch: Patch) => change({ ...draft, edits: { ...draft.edits, ...patch } })
  const hidden = settings.filter && settings.hide
  const navigation = [settings.collapsed ? t('collapsed') : t('browse'), settings.quick && t('quick'),
    settings.quick && settings.history && t('history'), settings.counts && t('counts')].filter(Boolean)
  const list = [hidden && t('hidden'), !settings.filter && !settings.draft && !settings.subtitle && t('original'),
    !hidden && settings.filter && t('attention'), !hidden && settings.draft && t('draft'),
    !hidden && settings.subtitle && t('subtitle'), settings.watched && t('watched'), settings.tree && t('tree'), settings.jobs && t('jobs')].filter(Boolean)

  function toggle(key: Exclude<Setting, 'right'>) {
    const local = key === 'hide' || key === 'countSearch'
    const row = !local ? snapshot.rows.get(MEMBERS[key]) : undefined
    const active = key === 'hide' ? hidden : settings[key]
    const detail = row?.providerBundle
    const extra = (key === 'brand' || key === 'sounds' || key === 'counts' || key === 'watched' || key === 'defaultPreset')
    const disabled = row?.readOnlyReason !== undefined
    return <div className="ap-toggle" key={key}>
      <button type="button" role="switch" aria-checked={active} disabled={disabled} data-atlas-toggle={key}
        onClick={() => edit(key === 'hide' && !active ? { filter: true, hide: true } : { [key]: !active })}>
          <span>{t(key === 'filter' && hidden ? 'listControl' : key)}{local && <small>{t('local')}</small>}{disabled && <small>{t('noticeReadOnly')}</small>}
            {key === 'counts' && active && <small>{t('countsHint')}</small>}
            {key === 'watched' && active && <small>{t('watchedHint')}</small>}
          {row?.error && <small className="ap-error">{row.error}</small>}</span>
        <i aria-hidden="true" />
      </button>
      {openBundle && extra && detail && row?.installed && <button type="button" data-atlas-profile-detail={detail}
        title={`${t('fine')} · ${t(key)}`} aria-label={`${t('fine')} · ${t(key)}`}
        className="ap-external" onClick={() => openBundle(detail)}>↗</button>}
    </div>
  }
  function options<T extends keyof typeof NAVIGATION | keyof typeof LIST>(values: Record<T, Patch>) {
    return <div className="ap-options">
      {keys(values).map(key => <button type="button" key={key} data-atlas-option={key} aria-pressed={matches(settings, values[key])}
        onClick={() => edit(values[key])}>
        <span>{t(key)}<small>{t(`${key}Desc` as ProfileLabelKey)}</small></span>
      </button>)}
    </div>
  }
  const first = question === 'navigation'
  const second = question === 'list'
  return <>
    <div className="ap-row ap-workspace">
      <h3>{t('workspace')}</h3>
      <button type="button" className="ap-button" data-atlas-scenes="" aria-expanded={scenesOpen} aria-controls={`${id}-scenes`}
        onClick={() => setScenesOpen(!scenesOpen)}>{t('scenes')}<Chevron open={scenesOpen} /></button>
    </div>
    {scenesOpen && <div className="ap-scenes" id={`${id}-scenes`}>
      <p>{t('sceneHint')}</p>
      {keys(SCENES).map(key => {
        const chosen = draft.scenes.includes(key)
        const unavailable = key === 'files' && Boolean(layoutStatus)
        const included = !unavailable && matches(settings, SCENES[key])
        return <button type="button" key={key} data-atlas-scene={key} aria-pressed={chosen ? included || 'mixed' : false}
          disabled={!chosen && (included || unavailable)} onClick={() => change(toggleScene(draft, key))}>
          <span>{t(key)}<small>{t(`${key}Desc`)}</small></span>
          <span className="ap-scene-state">{chosen ? (included ? '✓' : '−') : included ? t('satisfied') : `+ ${t('add')}`}</span>
        </button>
      })}
      {mac && draft.scenes.includes('background') && toggle('sounds')}
    </div>}
    <Preview settings={settings} t={t} layoutStatus={layoutStatus} />
    <div className="ap-questions">
      <div>
        <button type="button" className="ap-question" data-atlas-question="navigation" aria-expanded={first}
          aria-controls={`${id}-navigation`} onClick={() => setQuestion(first ? undefined : 'navigation')}>
          <span>{t('navigation')}<small>{navigation.join(' · ')}</small></span>
          <Chevron open={first} />
        </button>
        {first && <div id={`${id}-navigation`} className="ap-editor">
          {options(NAVIGATION)}
          {settings.quick && <p>{t('shortcut', { key: mac ? '⌘ K' : 'Ctrl + K' })}</p>}
          <details><summary>{t('fine')}</summary>
            {toggle('collapsed')}{toggle('quick')}{toggle('history')}{toggle('counts')}
            {settings.counts && settings.quick && toggle('countSearch')}
          </details>
        </div>}
      </div>
      <div>
        <button type="button" className="ap-question" data-atlas-question="list" aria-expanded={second}
          aria-controls={`${id}-list`} onClick={() => setQuestion(second ? undefined : 'list')}>
          <span>{t('list')}<small>{list.join(' · ') || t('original')}</small></span>
          <Chevron open={second} />
        </button>
        {second && <div id={`${id}-list`} className="ap-editor">
          {options(LIST)}
          {hidden && <div className="ap-warning ap-row">{t('hidden')}<button type="button" className="ap-button"
            data-atlas-reveal="" onClick={() => edit({ hide: false })}>{t('reveal')}</button></div>}
          <p>{t('listExtras')}</p>
          {toggle('watched')}{toggle('tree')}{toggle('jobs')}
          <details><summary>{t('fine')}</summary>
            {toggle('filter')}{toggle('draft')}{toggle('subtitle')}{toggle('hide')}
          </details>
        </div>}
      </div>
      <div className="ap-right" ref={panel}>
        <h3>{t('right')}</h3>
        {layoutStatus ? <p role="status">{layoutStatus}</p> : rightModes(t, settings.right, edit)}
        {narrow && <p>{t('narrow')}</p>}
      </div>
    </div>
    <h3 className="ap-more">{t('more')}</h3>
    {GROUPS.map(group => {
      const show = (key: Feature) => (key !== 'sounds' || mac)
        && ((key !== 'swipe' && key !== 'inset') || snapshot.mobileVisible)
      const items = group.items.filter(show)
      return <details key={group.id} className="ap-group" data-atlas-group={group.id}>
        <summary>{t(group.id)}</summary>
        {'action' in group && <button type="button" className="ap-combo" aria-pressed={matches(settings, group.patch)}
          onClick={() => edit(group.patch)}>
          <span>{t(group.action)}<small>{keys(group.patch).map(key => t(key)).join(' · ')}</small></span>
          <span aria-hidden="true">{matches(settings, group.patch) ? '✓' : '+'}</span>
        </button>}
        {items.map(toggle)}
        {group.id === 'review' && !layoutStatus && <button type="button" className="ap-button" onClick={() => {
          panel.current?.scrollIntoView({ block: 'center' })
          panel.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
        }}>{t('right')} · {t(RIGHT[settings.right])} ↑</button>}
        {group.id === 'extras' && openBundle && <div className="ap-row ap-links">
          {installed.has(ATLAS_BUNDLES.plugin) && <button type="button" onClick={() => openBundle(ATLAS_BUNDLES.plugin)}>{t('pluginTools')} ↗</button>}
          {installed.has(ATLAS_BUNDLES.runtime) && <button type="button" onClick={() => openBundle(ATLAS_BUNDLES.runtime)}>{t('runtime')} ↗</button>}
        </div>}
      </details>
    })}
  </>
}
