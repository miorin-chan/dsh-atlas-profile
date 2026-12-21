import { useId, useRef, useState } from 'react'
import { Button, Checkbox, IconChevronUpOutlineRegular, IconRightUpOutlineRegular, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import {
  edit, scenarios, SCENES, selected, selection, sources as requestSources, topics, willRun,
  type Change, type Item, type Items, type Leaf, type Source,
} from '../lib/scenes.js'
import { choose, chooseSet, chosen, compositeNames, composites, directory, groupNames, hubUsers, type Composite, type Group } from '../lib/directory.js'
import { editPreference, PREF_OPTIONS, type PrefChange, type Preferences, type PrefKey, type PrefValue } from '../lib/preferences.js'
import { MemberSettings, type MemberSettingsRuntime } from './member-settings.js'
import type { ProfileLabelKey, Translate } from './messages.js'
import { pluginTitles } from './plugin-titles.js'
import { Preview } from './preview.js'
import { Example } from './example.js'
import { CompositeSummary } from './composite-switch.js'

function sourceTitle(t: Translate, scene: Source, leaf: Leaf) {
  return t(leaf === 'collapsed' ? 'startup' : scene)
}

export function rowLabel(t: Translate, scene: Source, leaf: Leaf) {
  return `${sourceTitle(t, scene, leaf)} · ${t(leaf === 'preview' ? 'previewFiles' : leaf)}`
}

export function sources(t: Translate, item: Item, omit?: Change['owner']) {
  const active = requestSources.filter(scene => `scenario:${scene}` !== omit && item.requests[`scenario:${scene}`] === 'run')
    .map(scene => sourceTitle(t, scene, item.leaf))
  for (const topic of topics) if (item.requests[`topic:${topic}`] === 'run') active.push(t(topic))
  if (item.requests.user === 'run') active.push(t('direct'))
  return [active.length && t('requested', { names: active.join(' / ') }), item.requests.user === 'keep' && t('keep')]
    .filter(Boolean).join(' · ')
}

export function warning(t: Translate, item: Item) {
  switch (item.status) {
    case 'external-start': return t('manualOn')
    case 'external-stop': return t('manualOff')
    case 'source-changed': return t('replaced')
    case 'removed': return t('removed')
    case 'conflict': return t('conflict')
    case 'unverified': return t('noticeUnconfirmed')
  }
}

const originalSources: Partial<Record<Leaf, Source>> = {
  quick: 'focus', history: 'focus', collapsed: 'focus', counts: 'focus', activity: 'background',
  badge: 'projects', workspaceLabel: 'projects', views: 'projects', preview: 'files', atelier: 'files',
}
const prefKeys: Partial<Record<Leaf, PrefKey[]>> = {
  views: ['viewMode', 'hideList'], aggressive: ['wideMode'], watched: ['watchedView'], counts: ['clickCounts'],
}
const settings = new Set<Leaf>(['activity', 'unread', 'sounds', 'whale', 'translate', 'modelPresets', 'acp', 'byo',
  'qwen', 'dictation', 'glossary', 'localModels', 'brand', 'clock', 'hideAccount', 'skin', 'entry', 'tabOrder', 'preview', 'atelier', 'notes', 'iceberg'])
const terms: Partial<Record<Leaf, string>> = {
  activity: '自动展开 无内容时隐藏 默认展开 auto expand hide empty', unread: '已读 停留 滚到底部 mark read',
  dictation: '原文 听写 口述整理 润色 Apple refine', glossary: '术语表 词库 词条 校对 拼写 粘贴 glossary proofreading',
  localModels: '本地模型 离线 小模型 GGUF warm 预热 local instruct offline',
  counts: '计数 分组列表',
  clock: '峰时 谷时 倒计时', swap: '交换 改键 恢复默认', whale: '鲸鱼 动画', resonance: '论文 批注 共读',
  views: '普通列表 常规列表', aggressive: '全屏 保留左栏 右侧栏', modelPresets: '推理等级 滑块 slider',
}
const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s_-]/gu, '')
function labelKey(leaf: Leaf): ProfileLabelKey {
  return leaf === 'preview' ? 'previewFiles' : leaf
}

interface Props extends MemberSettingsRuntime {
  t: Translate
  items: Items
  draft: Change[]
  preview?: Items
  change: (changes: Change[], prefs?: PrefChange[]) => void
  openBundle?: (name: string) => void
  prefs: Preferences
  prefDraft: PrefChange[]
}

export function Questions({ t, items, draft, preview, change, openBundle, renderSlot, prefs, prefDraft }: Props) {
  const id = useId()
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<Partial<Record<Leaf, boolean>>>({})
  const [saved, setSaved] = useState<Partial<Record<Composite, Leaf[]>>>({})
  const input = useRef<HTMLInputElement>(null)
  const query = normalize(search)
  const active = (leaf: Leaf) => preview ? willRun(preview[leaf], draft.some(c => c.leaf === leaf)) : items[leaf].actual === 'running'
  const pref = (key: PrefKey) => prefDraft.find(c => c.key === key)?.after ?? prefs[key]
  const source = (leaf: Leaf) => originalSources[leaf] ?? 'habits'
  const selectedBy = (leaf: Leaf, owner = source(leaf)) => selected(items[leaf], owner, draft)
  const changed = (leaf: Leaf) => draft.some(c => c.leaf === leaf) || prefKeys[leaf]?.some(k => prefDraft.some(c => c.key === k))
  const match = (leaf: Leaf) => normalize([t(labelKey(leaf)), items[leaf].packageName, pluginTitles[leaf], terms[leaf],
    ...(leaf === 'collapsed' || leaf === 'aggressive'
      ? [t('preview'), t(leaf === 'collapsed' ? 'start' : 'open'), '布局预览 示意图'] : []),
    ...scenarios.filter(scene => SCENES[scene].some(key => key === leaf)).map(scene => t(scene)),
    ...(prefKeys[leaf] ?? []).flatMap(k => [t(k), ...PREF_OPTIONS[k].map(v => t(v))])].join(' ')).includes(query)

  function detail(leaf: Leaf) {
    const item = items[leaf]
    if (!openBundle) return null
    const installed = item.actual !== 'absent'
    const label = `${t(installed ? 'options' : 'manageModule')} · ${t(labelKey(leaf))}`
    return <Button variant="ghost" size="sm" className="ap-icon" data-atlas-profile-detail={leaf}
      title={label} aria-label={label} onClick={() => openBundle(installed ? item.packageName : '@miorin/dsh-atlas-atlas')}>
      <IconRightUpOutlineRegular size={16} />
    </Button>
  }

  function preference(leaf: Leaf, key: PrefKey) {
    const value = pref(key)
    if (!value) return null
    const wide = key === 'wideMode'
    const owner = source(leaf)
    const current = wide && !active(leaf) && !selectedBy(leaf) ? 'wideDefault' : value
    const options: readonly (PrefValue | 'wideDefault')[] = wide ? ['wideDefault', 'wideLeft', 'wideFull'] : PREF_OPTIONS[key]
    function select(next: PrefValue | 'wideDefault') {
      if (next === current && !(wide && draft.some(c => c.leaf === leaf && c.demand === 'release'))) return
      if (next === 'wideDefault') {
        change(edit(items, draft, owner, false, leaf), prefDraft.filter(c => c.key !== key))
        return
      }
      let nextDraft = wide && (!active(leaf) || draft.some(c => c.leaf === leaf)) ? edit(items, draft, owner, true, leaf) : draft
      if (key === 'clickCounts' && (active('counts') || selectedBy('quick', 'habits'))) {
        nextDraft = edit(items, nextDraft, 'habits', next === 'countQuick', 'quick')
      }
      change(nextDraft, editPreference(prefs, prefDraft, key, next))
    }
    return <div key={key} data-pref={key} className="ap-row ap-pref">
      <span>{t(key)}{prefDraft.some(c => c.key === key) && <small className="ap-pending">{t('pending')}</small>}</span>
      {key === 'hideList' ? <Switch label={t(key)} checked={value === 'onLabel'} onChange={on => select(on ? 'onLabel' : 'offLabel')} />
        : <div role="group" className="ap-segments" aria-label={t(key)}>{options.map(option =>
          <button type="button" key={option} data-choice={option} aria-pressed={current === option}
            disabled={option === 'wideDefault' && !selectedBy(leaf) && active(leaf)}
            onClick={() => select(option)}>{t(option)}</button>)}</div>}
    </div>
  }

  function hasOptions(leaf: Leaf) {
    return settings.has(leaf) || (leaf !== 'counts' && prefKeys[leaf]?.some(key => !prefs[key]))
  }

  function tools(leaf: Leaf, title: string) {
    if (items[leaf].actual === 'absent') return null
    return <div className="ap-row-tools">
      {hasOptions(leaf) && items[leaf].actual === 'running' && <button type="button" className="ap-disclose" aria-label={`${t('options')} · ${title}`}
        data-options={leaf} aria-expanded={!!expanded[leaf]} aria-controls={`${id}-${leaf}`}
        onClick={() => setExpanded(s => ({ ...s, [leaf]: !s[leaf] }))}>
        {t('options')}<IconChevronUpOutlineRegular className="ap-chevron" size={13} />
      </button>}
      {detail(leaf)}
    </div>
  }

  function requestRow(leaf: Leaf, owner: Source, title: string, actions = false) {
    const item = items[leaf]
    const pending = draft.find(c => c.owner === `scenario:${owner}` && c.leaf === leaf)
    const planned = preview?.[leaf]
    const continues = pending?.demand === 'release' && planned?.status === 'satisfied' && planned.actual === 'running'
    const issue = warning(t, item) ?? (item.needsVoiceInput ? t('needsVoice')
      : ['install', 'start', 'stop'].includes(item.status) ? t('noticeUnconfirmed') : undefined)
    const chosenHere = selectedBy(leaf, owner)
    const info = [t('current'), t(item.actual), sources(t, item)].filter(Boolean).join(' · ')
    const label = rowLabel(t, owner, leaf)
    const showInfo = issue || pending || (item.actual === 'running') !== chosenHere || Object.keys(item.requests).length > 1
    return <div className="ap-toggle" key={owner} data-member={`${owner}:${leaf}`} data-actual={item.actual}
      data-status={item.status} data-owners={Object.keys(item.requests).join(',')}>
      {actions && tools(leaf, title)}
      <label>
        <span className="ap-copy" title={info}>
          {actions && <Example leaf={leaf} pref={pref} />}
          <span>{title}
            {leaf === 'collapsed' && <small>{t('collapseHint')}</small>}
            <small hidden={!showInfo}>{info}</small>
            {pending && <small className="ap-pending">{[t('pending'), t(pending.demand === 'run' ? 'after' : 'before'), continues && t('continues')].filter(Boolean).join(' · ')}</small>}
            {issue && <small className="ap-warning">{issue}</small>}
          </span>
        </span>
        <Switch label={label} checked={chosenHere} onChange={on => change(choose(items, draft, owner, leaf, on))} />
      </label>
    </div>
  }

  const needsHub = hubUsers.filter(leaf => selectedBy(leaf, 'habits'))
  const missingHub = needsHub.length > 0 && !selectedBy('activity', 'habits') && !active('activity')
  function hub() {
    const item = items.activity
    const needed = needsHub.map(leaf => t(labelKey(leaf))).join(' · ')
    return <div className="ap-pair">
      <div className="ap-row"><span className="ap-copy"><Example leaf="activity" pref={pref} /><span>{t('hubSettings')}
        <small>{[t(item.actual), sources(t, item), changed('activity') && t('pending')].filter(Boolean).join(' · ')}</small>
        {needed && <small className={missingHub ? 'ap-warning' : undefined}>{needed} · {t('requiresHub')}</small>}
      </span></span>{tools('activity', t('activity'))}</div>
      {missingHub && <Button size="sm" variant="outline" data-repair="activity"
        onClick={() => change(edit(items, draft, 'habits', true, 'activity'))}>{t('enable')} · {t('activity')}</Button>}
      <details className="ap-secondary-row" open={selectedBy('activity', 'background')}>
        <summary>{t('moreInfo')}</summary>
        {requestRow('activity', 'background', t('background'))}
        {!needed && selectedBy('activity', 'habits') && requestRow('activity', 'habits', t('habits'))}
      </details>
    </div>
  }

  function row(leaf: Leaf) {
    const item = items[leaf]
    const title = t(labelKey(leaf))
    const keys = prefKeys[leaf] ?? []
    const customWide = leaf === 'aggressive' && !!prefs.wideMode && !warning(t, item)
    const otherQuick = leaf === 'quick' && (selectedBy('quick', 'habits') || draft.some(c => c.owner === 'scenario:habits' && c.leaf === 'quick'))
    if (leaf === 'swap') return <div key={leaf} className="ap-row ap-link" data-leaf={leaf}>
      <span>{title}<small>{t('swapHint')}</small></span>{detail(leaf)}
    </div>
    return <div key={leaf} data-leaf={leaf} className="ap-feature">
      {customWide ? <div className="ap-wide">
        {preference(leaf, 'wideMode')}
        {!selectedBy(leaf) && active(leaf) && <div className="ap-row"><small>{sources(t, preview?.[leaf] ?? item) || t('shared')}</small>{detail(leaf)}</div>}
      </div> : leaf === 'counts' ? <div className="ap-pair">
        <div className="ap-row"><span className="ap-copy"><Example leaf={leaf} pref={pref} />{t('sharedCounts')}</span>{item.actual !== 'absent' && detail(leaf)}</div>
        {requestRow(leaf, 'focus', t('focus'))}{requestRow(leaf, 'background', t('background'))}
      </div> : leaf === 'activity' ? hub() : requestRow(leaf, source(leaf), title, true)}
      {leaf === 'jobs' && <details className="ap-secondary-row" open={selectedBy(leaf, 'background') || draft.some(c => c.leaf === leaf && c.owner === 'scenario:background')}>
        <summary>{t('moreInfo')}</summary>{requestRow(leaf, 'background', t('background'))}
      </details>}
      {otherQuick && <div className="ap-secondary-row">{requestRow('quick', 'habits', t('clickCounts'))}</div>}
      {!customWide && leaf !== 'aggressive' && keys.map(key => preference(leaf, key))}
      {leaf === 'aggressive' && !prefs.wideMode && item.actual !== 'running' && <small className="ap-hint">
        {t('wideLeft')} / {t('wideFull')} · {t('missing')}
      </small>}
      {hasOptions(leaf) && item.actual === 'running' && <div id={`${id}-${leaf}`} hidden={!expanded[leaf]} className="ap-settings">
        {expanded[leaf] && <MemberSettings packageName={item.packageName} renderSlot={renderSlot} t={t} openBundle={openBundle} />}
      </div>}
    </div>
  }

  function composite(key: Composite) {
    const choices = composites[key].choices
    const enabled = chosen(items, draft, key)
    const state = !enabled.length ? 'none' : enabled.length === choices.length ? 'all' : 'some'
    const previous = saved[key]
    const issue = enabled.some(leaf => warning(t, items[leaf]) || !active(leaf) && !changed(leaf))
      || (key === 'inbox' && enabled.length > 0 && !active('activity') && !changed('activity'))
    const shared = choices.some(leaf => !enabled.includes(leaf) && active(leaf))
    const description = `${id}-composite-${key}`
    return <details className="ap-composite" key={key} data-composite={key} open={!!query}>
      <CompositeSummary state={state} label={t(key)} describedBy={description} onChange={all => {
        if (!all && state === 'some') setSaved(old => ({ ...old, [key]: enabled }))
        change(chooseSet(items, draft, key, all ? choices : []))
      }}>
        <IconChevronUpOutlineRegular className="ap-chevron" size={14} />
        <span>{t(key)}<small id={description} className={issue ? 'ap-warning' : undefined}>
          {issue ? t('noticeUnconfirmed') : state === 'some' ? enabled.map(leaf => t(labelKey(leaf))).join(' · ')
            : state === 'all' ? t('allOn') : shared ? t('shared') : t('allOff')}
        </small></span>
      </CompositeSummary>
      {state === 'none' && previous && <Button variant="ghost" size="sm" data-mix={key} onClick={() => change(chooseSet(items, draft, key, previous))}>{t('restoreSelection')}</Button>}
      {choices.map(row)}
      {key === 'inbox' && row('activity')}
    </details>
  }

  function group(name: Group) {
    const leaves: readonly Leaf[] = directory[name]
    const all = !query || normalize(t(name)).includes(query)
    const visible = leaves.filter(leaf => all || match(leaf))
    const rows = leaves.map(leaf => {
      const key = compositeNames.find(k => composites[k].choices.some(l => l === leaf))
      if (key) {
        if (composites[key].choices[0] !== leaf) return null
        return composites[key].choices.some(l => visible.includes(l)) || normalize(t(key)).includes(query)
          || (key === 'inbox' && visible.includes('activity')) ? composite(key) : null
      }
      return leaf !== 'activity' && visible.includes(leaf) ? row(leaf) : null
    }).filter(Boolean)
    if (!rows.length) return null
    const pending = leaves.some(changed)
    const count = leaves.filter(leaf => requestSources.some(owner => selectedBy(leaf, owner))).length
    return <details key={name} className="ap-group ap-item" data-group={name} open={!!query}>
      <summary><span>{t(name)}</span><small className={pending ? 'ap-pending' : ''}>
        {pending ? t('pending') : count ? t('selectedCount', { count, total: leaves.filter(l => l !== 'swap').length }) : ''}
      </small><IconChevronUpOutlineRegular className="ap-chevron" size={14} /></summary>
      {name === 'layoutGroup' && (visible.includes('aggressive') || visible.includes('collapsed')) &&
        <div className="ap-layout-preview">
          <p className="ap-preview-title">{t('preview')}</p>
          <Preview items={preview ?? items} changes={preview ? draft : []} t={t}
            full={pref('wideMode') === 'wideFull'} hidden={pref('hideList') === 'onLabel'} />
        </div>}
      {rows}
    </details>
  }

  const groups = groupNames.map(group).filter(Boolean)
  return <>
    <div className="ap-search"><input type="search" data-atlas-search="" aria-label={t('searchSettings')} placeholder={t('searchSettings')}
      ref={input} value={search} onChange={event => setSearch(event.currentTarget.value)}
      onKeyDown={event => { if (event.key === 'Escape' && search) { event.stopPropagation(); event.preventDefault(); setSearch('') } }} />
      {search && <button type="button" aria-label={t('clearSearch')} onClick={() => { setSearch(''); input.current?.focus() }}>×</button>}
    </div>
    {!query && <><h3 className="ap-heading" id={id}>{t('workspaceHeading')}</h3>
      <div className="ap-section" role="group" aria-labelledby={id}>
        <div className="ap-scenes"><p>{t('sceneHint')}</p>
          <div className="ap-scene-list">{scenarios.map(scene => {
            const state = selection(items, scene, draft)
            return <div key={scene} className="ap-scene" data-scenario={scene} data-atlas-scene={scene}>
              <Checkbox label={t(scene)} checked={state === 'all'} indeterminate={state === 'some'}
                onChange={() => change(edit(items, draft, scene, state !== 'all'))} />
              <small>{t(`${scene}Desc`)}</small>
            </div>
          })}</div>
        </div>
      </div></>}
    <h3 className={`ap-heading${query ? '' : ' ap-more'}`} id={`${id}-adjust`}>{t('adjust')}</h3>
    <p className="ap-hint">{t('fineHint')}</p>
    {active('jobs') && !active('activity') && <p className="ap-hint ap-warning" role="status">{t('needsActivity')}</p>}
    {missingHub && <p className="ap-hint ap-warning" role="status">{needsHub.map(l => t(labelKey(l))).join(' · ')} · {t('requiresHub')}
      <Button size="sm" variant="ghost" onClick={() => change(edit(items, draft, 'habits', true, 'activity'))}>{t('enable')} · {t('activity')}</Button>
    </p>}
    {groups.length ? <div className="ap-section" role="group" aria-labelledby={`${id}-adjust`}>{groups}</div>
      : <p role="status">{t('noMatches')}</p>}
  </>
}
