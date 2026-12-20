import { useId } from 'react'
import { Button, Checkbox, IconRightUpOutlineRegular, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { SCENES, edit, scenarios, selected, selection, topics, type Change, type Item, type Items } from '../lib/scenes.js'
import type { Translate } from './messages.js'
import { Preview } from './preview.js'

export function sources(t: Translate, item: Item) {
  const active = scenarios.filter(scene => item.requests[`scenario:${scene}`] === 'run').map(scene => t(scene))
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
      <Preview items={preview ?? items} changes={preview ? draft : []} t={t} />
    </div>
    {scenarios.map(scene => <div key={scene}>
      <h3 className="ap-heading ap-more" id={`${id}-${scene}`}>{t(scene)}</h3>
      <div className="ap-section" role="group" aria-labelledby={`${id}-${scene}`}>
        {SCENES[scene].map(leaf => {
          const item = items[leaf]
          const label = `${t(scene)} · ${t(leaf)}`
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
              <span className="ap-copy">{t(leaf)}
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
        })}
      </div>
    </div>)}
  </>
}
