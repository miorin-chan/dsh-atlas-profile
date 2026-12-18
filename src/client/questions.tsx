import { useId, useRef, useState } from 'react'
import {
  Button, Checkbox, SegmentedControl, Switch,
  IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconChevronUpOutlineRegular,
  IconChecklistOutlineRegular, IconFilesDiffOutlineRegular, IconLayersOutlineRegular,
  IconListPenOutlineRegular, IconNewChatOutlineRegular, IconPersonalizationOutlineRegular,
  IconPlusOutlineRegular, IconRightUpOutlineRegular, IconSlidersTwoOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { ATLAS_BUNDLES } from '../lib/catalog.js'
import {
  GROUPS, LIST, MEMBERS, MODES, NAVIGATION, RIGHT, SCENES, keys, matches, toggleScene,
  type Draft, type Feature, type Patch, type Setting, type Settings,
} from '../lib/choices.js'
import type { ProfileSnapshot } from '../lib/planner.js'
import type { ProfileLabelKey, Translate } from './messages.js'
import { Preview } from './preview.js'

const groupIcons = {
  progress: IconChecklistOutlineRegular, review: IconFilesDiffOutlineRegular,
  resume: IconListPenOutlineRegular, conversation: IconNewChatOutlineRegular,
  appearance: IconPersonalizationOutlineRegular, extras: IconLayersOutlineRegular,
}

const detailFeatures = new Set<Setting>(['brand', 'sounds', 'counts', 'defaultPreset', 'filter', 'watched', 'tree', 'jobs'])

function Chevron() {
  return <IconChevronDownOutlineRegular className="ap-chevron" size={14} />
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
    !hidden && settings.filter && t('filter'), !hidden && settings.draft && t('draft'),
    !hidden && settings.subtitle && t('subtitle'), settings.watched && t('watched'), settings.tree && t('tree'), settings.jobs && t('jobs')].filter(Boolean)

  function toggle(key: Exclude<Setting, 'right'>) {
    const local = key === 'hide' || key === 'countSearch'
    const row = !local ? snapshot.rows.get(MEMBERS[key]) : undefined
    const active = key === 'hide' ? hidden : settings[key]
    const detail = row?.providerBundle
    const disabled = row?.readOnlyReason !== undefined
    const label = t(key === 'filter' && hidden ? 'listControl' : key)
    return <div className="ap-toggle" key={key} data-atlas-toggle={key}>
      {openBundle && detailFeatures.has(key) && detail && row?.installed && <Button variant="ghost" size="sm" data-atlas-profile-detail={detail}
        title={`${t('fine')} · ${label}`} aria-label={`${t('fine')} · ${label}`}
        className="ap-icon" onClick={() => openBundle(detail)}><IconRightUpOutlineRegular size={16} /></Button>}
      <label>
        <span className="ap-copy">{label}
          {local && <small>{t('local')}</small>}{disabled && <small>{t('noticeReadOnly')}</small>}
          {key === 'counts' && active && <small>{t('countsHint')}</small>}
          {key === 'watched' && active && <small>{t('watchedHint')}</small>}
          {row?.error && <small className="ap-error">{row.error}</small>}
        </span>
        <Switch label={label} checked={active} disabled={disabled}
          onChange={next => edit(key === 'hide' && next ? { filter: true, hide: true } : { [key]: next })} />
      </label>
    </div>
  }

  function options<T extends keyof typeof NAVIGATION | keyof typeof LIST>(values: Record<T, Patch>) {
    return <div className="ap-options">
      {keys(values).map(key => {
        const selected = matches(settings, values[key])
        return <Button className="ap-choice" key={key} data-atlas-option={key} aria-pressed={selected}
          onClick={() => edit(values[key])}>
          <span>{t(key)}<small>{t(`${key}Desc` as ProfileLabelKey)}</small></span>
          {selected && <IconCheckOutlineRegular size={18} />}
        </Button>
      })}
    </div>
  }

  function prompt(key: 'navigation' | 'list', summary: string) {
    const expanded = question === key
    return <Button className="ap-disclosure" data-atlas-question={key} aria-expanded={expanded}
      aria-controls={expanded ? `${id}-${key}` : undefined} onClick={() => setQuestion(expanded ? undefined : key)}>
      <span>{t(key)}<small>{summary}</small></span><Chevron />
    </Button>
  }

  return <>
    <div className="ap-row ap-heading">
      <h3 id={`${id}-workspace`}>{t('workspace')}</h3>
      <Button variant="outline" size="sm" data-atlas-scenes="" aria-expanded={scenesOpen}
        aria-controls={scenesOpen ? `${id}-scenes` : undefined} onClick={() => setScenesOpen(!scenesOpen)}>
        {t('scenes')}<Chevron />
      </Button>
    </div>
    <div className="ap-section" role="group" aria-labelledby={`${id}-workspace`}>
      {scenesOpen && <div className="ap-scenes" id={`${id}-scenes`}>
        <p>{t('sceneHint')}</p>
        <div className="ap-scene-list">
          {keys(SCENES).map(key => {
            const chosen = draft.scenes.includes(key)
            const unavailable = key === 'files' && Boolean(layoutStatus)
            const included = !unavailable && matches(settings, SCENES[key])
            const satisfied = !chosen && included
            const description = unavailable ? layoutStatus : t(`${key}Desc`)
            return <div key={key} className="ap-scene" data-atlas-scene={key}>
              <Checkbox label={t(key)} checked={chosen || included} indeterminate={chosen && !included}
                disabled={satisfied || (!chosen && unavailable)} onChange={() => change(toggleScene(draft, key))} />
              <small>{satisfied && `${t('satisfied')} · `}{description}</small>
            </div>
          })}
        </div>
        {mac && draft.scenes.includes('background') && toggle('sounds')}
      </div>}
      <Preview settings={settings} t={t} layoutStatus={layoutStatus} />
      <div className="ap-item">
        {prompt('navigation', navigation.join(' · '))}
        {question === 'navigation' && <div id={`${id}-navigation`} className="ap-editor">
          {options(NAVIGATION)}
          {settings.quick && <p>{t('shortcut', { key: mac ? '⌘ K' : 'Ctrl + K' })}</p>}
          <details><summary><IconSlidersTwoOutlineRegular size={16} />{t('fine')}<Chevron /></summary>
            {toggle('collapsed')}{toggle('quick')}{toggle('history')}{toggle('counts')}
            {settings.counts && settings.quick && toggle('countSearch')}
          </details>
        </div>}
      </div>
      <div className="ap-item">
        {prompt('list', list.join(' · ') || t('original'))}
        {question === 'list' && <div id={`${id}-list`} className="ap-editor">
          {options(LIST)}
          {hidden && <div className="ap-warning ap-row">{t('hidden')}<Button variant="outline" size="sm"
            data-atlas-reveal="" onClick={() => edit({ hide: false })}>{t('reveal')}</Button></div>}
          <p>{t('listExtras')}</p>
          {toggle('watched')}{toggle('tree')}{toggle('jobs')}
          <details><summary><IconSlidersTwoOutlineRegular size={16} />{t('fine')}<Chevron /></summary>
            {toggle('filter')}{toggle('draft')}{toggle('subtitle')}{toggle('hide')}
          </details>
        </div>}
      </div>
      <div className="ap-item ap-right" ref={panel} data-atlas-layout="">
        <div>{t('right')}</div>
        {layoutStatus ? <p role="status">{layoutStatus}</p> : <>
          <SegmentedControl id={`${id}-layout`} label={t('right')} value={settings.right} className="ap-segments"
            options={MODES.map(value => ({ value, label: t(RIGHT[value]) }))} onChange={right => edit({ right })} />
          {MODES.map(mode => <p key={mode} role="tabpanel" id={`${id}-layout-${mode}-panel`}
            aria-labelledby={`${id}-layout-${mode}`} hidden={settings.right !== mode}>{t(`${RIGHT[mode]}Desc`)}</p>)}
        </>}
        {narrow && <p>{t('narrow')}</p>}
      </div>
    </div>
    <h3 id={`${id}-habits`} className="ap-heading ap-more">{t('more')}</h3>
    <div className="ap-section" role="group" aria-labelledby={`${id}-habits`}>
      {GROUPS.map(group => {
        const Icon = groupIcons[group.id]
        const show = (key: Feature) => (key !== 'sounds' || mac)
          && ((key !== 'swipe' && key !== 'inset') || snapshot.mobileVisible)
        const selected = 'action' in group && matches(settings, group.patch)
        return <details key={group.id} className="ap-item ap-group" data-atlas-group={group.id}>
          <summary><Icon size={18} />{t(group.id)}<Chevron /></summary>
          {'action' in group && <Button className="ap-choice" aria-pressed={selected} onClick={() => edit(group.patch)}>
            <span>{t(group.action)}<small>{keys(group.patch).map(key => t(key)).join(' · ')}</small></span>
            {selected ? <IconCheckOutlineRegular size={18} /> : <span className="ap-add"><IconPlusOutlineRegular size={14} />{t('add')}</span>}
          </Button>}
          {group.items.filter(show).map(toggle)}
          {group.id === 'review' && !layoutStatus && <Button variant="outline" size="sm" data-atlas-jump="" onClick={() => {
            panel.current?.scrollIntoView({ block: 'center' })
            panel.current?.querySelector<HTMLButtonElement>('[role=tab][aria-selected=true]')?.focus({ preventScroll: true })
          }}>{t('layout')} · {t(RIGHT[settings.right])}<IconChevronUpOutlineRegular size={14} /></Button>}
          {group.id === 'extras' && openBundle && <div className="ap-row ap-links">
            {installed.has(ATLAS_BUNDLES.plugin) && <Button variant="outline" size="sm" onClick={() => openBundle(ATLAS_BUNDLES.plugin)}>
              {t('pluginTools')}<IconRightUpOutlineRegular size={14} /></Button>}
            {installed.has(ATLAS_BUNDLES.runtime) && <Button variant="outline" size="sm" onClick={() => openBundle(ATLAS_BUNDLES.runtime)}>
              {t('runtime')}<IconRightUpOutlineRegular size={14} /></Button>}
          </div>}
        </details>
      })}
    </div>
  </>
}
