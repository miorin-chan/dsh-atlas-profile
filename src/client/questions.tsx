import { useId } from 'react'
import { Button, Checkbox, IconChevronUpOutlineRegular, IconRightUpOutlineRegular, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import {
  HABITS, SCENES, edit, scenarios, selected, selection, sources as requestSources, topics, willRun,
  type Change, type Item, type Items, type Leaf, type Scene, type Source,
} from '../lib/scenes.js'
import type { Translate } from './messages.js'
import { Preview } from './preview.js'

function sourceTitle(t: Translate, scene: Source, leaf: Leaf) {
  return t(leaf === 'collapsed' ? 'startup' : scene)
}

export function rowLabel(t: Translate, scene: Source, leaf: Leaf) {
  return `${sourceTitle(t, scene, leaf)} · ${t(leaf === 'preview' ? 'previewFiles' : leaf)}`
}

export function sources(t: Translate, item: Item) {
  const active = requestSources.filter(scene => item.requests[`scenario:${scene}`] === 'run')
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

export function Questions({ t, items, draft, preview, change, openBundle }: {
  t: Translate
  items: Items
  draft: Change[]
  preview?: Items
  change: (changes: Change[]) => void
  openBundle?: (name: string) => void
}) {
  const id = useId()
  const active = (leaf: Leaf) => preview ? willRun(preview[leaf], draft.some(c => c.leaf === leaf)) : items[leaf].actual === 'running'
  const needsActivity = active('jobs') && !active('activity')
  function row(scene: Source, leaf: Leaf) {
    const item = items[leaf]
    const label = rowLabel(t, scene, leaf)
    const pending = draft.find(change => change.owner === `scenario:${scene}` && change.leaf === leaf)
    const planned = preview?.[leaf]
    const continues = pending?.demand === 'release' && planned?.status === 'satisfied' && planned.actual === 'running'
    const issue = warning(t, item) ?? (['install', 'start', 'stop'].includes(item.status) ? t('noticeUnconfirmed') : undefined)
    return <div className="ap-toggle ap-item" key={leaf} data-member={`${scene}:${leaf}`} data-actual={item.actual}
      data-status={item.status} data-owners={Object.keys(item.requests).join(',')}>
      {openBundle && item.actual !== 'absent' && <Button variant="ghost" size="sm" className="ap-icon"
        title={item.packageName} aria-label={`${t('pluginList')} · ${label}`} onClick={() => openBundle(item.packageName)}>
        <IconRightUpOutlineRegular size={16} />
      </Button>}
      <label>
        <span className="ap-copy">{t(leaf === 'preview' ? 'previewFiles' : leaf)}
          {leaf === 'collapsed' && <small>{t('collapseHint')}</small>}
          <small>{[t('current'), t(item.actual), sources(t, item)].filter(Boolean).join(' · ')}</small>
          {pending && <small className="ap-pending">
            {[t('pending'), t(pending.demand === 'run' ? 'after' : 'before'), continues && t('continues')].filter(Boolean).join(' · ')}
          </small>}
          {issue && <small className="ap-warning">{issue}</small>}
        </span>
        <Switch label={label} checked={selected(item, scene, draft)}
          onChange={next => change(edit(items, draft, scene, next, leaf))} />
      </label>
    </div>
  }
  function group(key: keyof typeof HABITS | Scene, scene: Source, leaves: readonly Leaf[]) {
    const count = leaves.filter(leaf => selected(items[leaf], scene, draft)).length
    const pending = draft.some(c => c.owner === `scenario:${scene}` && leaves.includes(c.leaf))
    return <details className="ap-group ap-item" key={key} data-group={key} open={key === 'focus' || undefined}>
      <summary><span>{t(key)}</span>
        <small className={pending ? 'ap-pending' : undefined}>
          {pending && `${t('pending')} · `}{t('selectedCount', { count, total: leaves.length })}
        </small>
        <IconChevronUpOutlineRegular className="ap-chevron" size={14} />
      </summary>
      {leaves.map(leaf => row(scene, leaf))}
    </details>
  }
  return <>
    <h3 className="ap-heading" id={id}>{t('workspaceHeading')}</h3>
    <div className="ap-section" role="group" aria-labelledby={id}>
      <div className="ap-scenes">
        <p>{t('sceneHint')}</p>
        <div className="ap-scene-list">
          {scenarios.map(scene => {
            const state = selection(items, scene, draft)
            return <div key={scene} className="ap-scene" data-scenario={scene} data-atlas-scene={scene}>
              <Checkbox label={t(scene)} checked={state === 'all'} indeterminate={state === 'some'}
                onChange={() => change(edit(items, draft, scene, state !== 'all'))} />
              <small>{t(`${scene}Desc`)}</small>
            </div>
          })}
        </div>
      </div>
      <p className="ap-preview-title">{t('preview')}</p>
      <Preview items={preview ?? items} changes={preview ? draft : []} t={t} />
    </div>
    <h3 className="ap-heading ap-more" id={`${id}-gentle`}>{t('gentle')}</h3>
    <p className="ap-hint">{t('fineHint')}</p>
    {needsActivity && <p className="ap-hint ap-warning" role="status">{t('needsActivity')}</p>}
    <div className="ap-section" role="group" aria-labelledby={`${id}-gentle`}>
      {scenarios.map(scene => group(scene, scene, SCENES[scene]))}
    </div>
    <h3 className="ap-heading ap-more" id={`${id}-habits`}>{t('habits')}</h3>
    <div className="ap-section" role="group" aria-labelledby={`${id}-habits`}>
      {(['resume', 'conversation', 'extras'] as const).map(key => group(key, 'habits', HABITS[key]))}
    </div>
    <h3 className="ap-heading ap-more" id={`${id}-advanced`}>{t('advanced')}</h3>
    <p className="ap-hint">{t('advancedHint')}</p>
    <div className="ap-section" role="group" aria-labelledby={`${id}-advanced`}>
      {HABITS.advanced.map(leaf => row('habits', leaf))}
      {row('focus', 'collapsed')}
    </div>
  </>
}
