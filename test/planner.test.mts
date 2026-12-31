import assert from 'node:assert/strict'
import test from 'node:test'
import { parseDeclaration, type SavedPreference } from '../lib/contract.js'
import { exportJson, exportList } from '../lib/settings-export.js'
import { formatChangeFailure, sanitizeDiagnostic } from '@miorin/dsh-plugin-manager-ui/diagnostic'
import {
  buildApplyCommand, cautionKind, commonPresets, evaluatePlan, parseApplyCommand, parseApplyResponse, parseInstallPreviewResponse,
  parseSnapshotResponse, parseUniverseInstallResponse, parseUniversePreviewResponse,
  revertItemDraft, searchPlan, selectItemDraft, suggestable, toggleCollectionDraft, togglePresetDraft,
  type BundleStatus, type ClientPreferencesMap, type DraftState, type SnapshotItem, type StandaloneSnapshot,
} from '../lib/planner.js'
import {
  BUNDLED_PACKAGE_FALLBACKS, builtinCollections, bundledFallbackItems, bundledInstallInfo,
  bundledPresets, fallbackGroupOf, standardGroups,
} from '../lib/presets.js'

function makeSnapshot(installedStates: Record<string, BundleStatus['rowState']> = {}, profileSaved: Record<string, Record<string, SavedPreference>> = {}): StandaloneSnapshot {
  const locale = 'zh-CN'
  const installInfo = bundledInstallInfo(locale)
  const bundles: Record<string, BundleStatus> = {}
  const items: SnapshotItem[] = []
  for (const owner of Object.keys(BUNDLED_PACKAGE_FALLBACKS)) {
    const fallbackItems = bundledFallbackItems(owner, locale)
    const hasPerItem = fallbackItems.some(item => Object.hasOwn(installedStates, item.id))
    const baseState = installedStates[owner] ?? 'absent'
    const itemStates = fallbackItems.map(item => installedStates[item.id] ?? baseState)
    const rowState: BundleStatus['rowState'] = hasPerItem
      ? (itemStates.includes('active') ? 'active' : itemStates.includes('disabled') ? 'disabled' : itemStates.includes('unselected') ? 'unselected' : 'absent')
      : baseState
    const installed = rowState !== 'absent'
    bundles[owner] = {
      owner,
      installed,
      enabled: rowState === 'active' || rowState === 'disabled',
      rowState,
      ...(installed ? { rowId: `row-${owner}`, entryId: `entry-${owner}` } : {}),
      metaTitle: installInfo[owner].title,
      metaDescription: installInfo[owner].description,
    }
    for (const item of fallbackItems) {
      const itemRowState = item.row !== undefined ? (installedStates[item.id] ?? rowState) : undefined
      const saved = profileSaved[item.id] ?? {}
      const writable = Object.fromEntries(Object.keys(saved).map(k => [k, saved[k].state !== 'unavailable']))
      items.push({
        ...item,
        group: item.group ?? fallbackGroupOf(owner),
        ...(item.row !== undefined ? { rowState: itemRowState, ...(itemRowState !== 'absent' ? { rowId: `row-${item.id}` } : {}) } : {}),
        source: installed ? 'installed' : 'preset-fallback',
        profileSaved: saved,
        profileWritable: writable,
      })
    }
  }
  return {
    version: 1,
    locale,
    registries: { expected: 'https://registry.npmjs.org/' },
    bundles,
    installInfo,
    groups: standardGroups(locale),
    collections: builtinCollections(locale),
    presets: bundledPresets(locale),
    items,
    problems: [],
  }
}

test('default views follow row activation and never cross scopes in an existing draft', () => {
  const owner = '@miorin/dsh-session-list-toggle', view = `${owner}#default-view`, toggle = `${owner}#enabled`
  const snap = makeSnapshot({ [owner]: 'disabled' })
  const onlyView = selectItemDraft(snap, {}, {}, view, 'attention')
  assert.deepEqual(evaluatePlan(snap, {}, onlyView).conflicts, [{ kind: 'unavailable', itemId: view, reason: 'inactive' }])
  const enabled = selectItemDraft(snap, {}, onlyView, toggle, 'on')
  assert.deepEqual(evaluatePlan(snap, {}, enabled).changes.map(ch => ch.itemId), [toggle, view])
  const other = '@miorin/dsh-workspace-switcher#enabled'
  const interleaved = [toggle, other, view].reduce((draft, id) => selectItemDraft(snap, {}, draft, id, id === view ? 'all' : 'on'), {})
  assert.deepEqual(evaluatePlan(snap, {}, interleaved).changes.map(ch => ch.itemId), [toggle, view, other])
  const both = selectItemDraft(snap, {}, enabled, `${owner}#hide-list`, 'on')
  assert.deepEqual(selectItemDraft(snap, {}, both, toggle, 'off'), {})

  const old = snap.items.find(i => i.id === view)!
  old.preferences[0].scope = 'device'
  old.scopes = { enabled: false, device: true, profile: false }
  assert.deepEqual(evaluatePlan(snap, {}, enabled).conflicts, [{ kind: 'stale', itemId: view, reason: 'scope-changed:view' }])
})

test('export separates row states from saved preferences and never serializes inventory metadata', () => {
  const sidebar = '@miorin/dsh-aggressive-sidebar', id = `${sidebar}#wide-layout`
  const renderer = '@miorin/dsh-mermaid-render', child = `${renderer}#chat`
  const snap = makeSnapshot({ [sidebar]: 'active', [renderer]: 'active', [child]: 'disabled' },
    { [id]: { mode: { state: 'explicit', value: 'left-sidebar' } } })
  snap.bundles[sidebar].source = 'file:/local/source'
  const { entries, excluded } = exportList(snap, {}, 'macos')
  assert.ok(entries.some(e => e.setting.id === child && 'enabled' in e.setting && !e.setting.enabled))
  assert.ok(excluded.some(e => e.reason === 'missing'))
  const exportedAt = '2026-12-30T00:00:00.000Z'
  const selected = entries.map(e => e.setting).filter(s => s.id === id)
  assert.deepEqual(JSON.parse(exportJson(selected, exportedAt)), {
    format: 'atlas-profile', version: 1, exportedAt, settings: [
      { id, enabled: true }, { id, preference: 'mode', scope: 'profile', value: 'left-sidebar' },
    ],
  })
})

test('inherited, unsupported and unverified settings stay out of the file', () => {
  const owner = '@miorin/dsh-aggressive-sidebar', id = `${owner}#wide-layout`
  const snap = makeSnapshot({ [owner]: 'active' }, { [id]: { mode: { state: 'inherited', value: 'fullscreen' } } })
  const item = snap.items.find(i => i.id === id)!
  const inspect = () => exportList(snap, {}, 'macos')
  assert.deepEqual(inspect().entries.map(e => e.setting), [{ id, enabled: true }])
  assert.ok(inspect().excluded.some(e => e.reason === 'inherited'))
  item.profileSaved.mode = { state: 'explicit', value: '/private/path' }
  item.preferences[0].values.push('/private/path')
  assert.ok(inspect().excluded.some(e => e.reason === 'unsupported' && e.id.includes('mode')))
  item.rowState = 'ambiguous'
  assert.deepEqual(inspect().entries, [])
  assert.ok(inspect().excluded.some(e => e.reason === 'unavailable' && e.id === id))
})

test('shared draft follows DESIGN.md: turning off focus then completing projects never stops the switcher', () => {
  const quick = '@miorin/dsh-workspace-switcher'
  const history = '@miorin/dsh-session-title-history'
  const archived = '@miorin/dsh-archived-session-viewer'
  const badge = '@miorin/dsh-workspace-title-badge'
  const subtitle = '@miorin/dsh-session-workspace-label'

  const snap = makeSnapshot({ [quick]: 'active', [history]: 'active', [archived]: 'active', [badge]: 'active', [subtitle]: 'active' })
  const prefs: ClientPreferencesMap = {}

  const initial = evaluatePlan(snap, prefs, {})
  assert.equal(initial.presets.find(p => p.preset.id === 'focus')!.actualState, 'on')
  assert.equal(initial.presets.find(p => p.preset.id === 'projects')!.actualState, 'on')
  assert.equal(initial.changes.length, 0)

  // Step 1: turn off focus -> quick, history, archived scheduled to disable; projects becomes partial.
  const afterFocusOff = togglePresetDraft(snap, prefs, {}, 'focus', false)
  const plan1 = evaluatePlan(snap, prefs, afterFocusOff)
  assert.equal(plan1.presets.find(p => p.preset.id === 'focus')!.previewState, 'off')
  assert.equal(plan1.presets.find(p => p.preset.id === 'projects')!.previewState, 'partial')
  assert.deepEqual(plan1.changes.map(c => c.owner).sort(), [archived, history, quick])
  const quickChange = plan1.changes.find(c => c.owner === quick)!
  assert.ok(quickChange.affectedPresets.includes('projects'))

  // Step 2: complete projects -> quick returns to active and disappears from changes!
  const afterProjectsOn = togglePresetDraft(snap, prefs, afterFocusOff, 'projects', true)
  const plan2 = evaluatePlan(snap, prefs, afterProjectsOn)
  assert.equal(plan2.presets.find(p => p.preset.id === 'focus')!.previewState, 'partial')
  assert.equal(plan2.presets.find(p => p.preset.id === 'projects')!.previewState, 'on')
  assert.deepEqual(plan2.changes.map(c => c.owner).sort(), [archived, history])
  assert.equal(plan2.canApply, true)

  // Step 3: revert single item (archived) leaves only history.
  const afterRevert = revertItemDraft(afterProjectsOn, `${archived}#enabled`)
  const plan3 = evaluatePlan(snap, prefs, afterRevert)
  assert.deepEqual(plan3.changes.map(c => c.owner), [history])
})

test('missing preset members show a gap, never full on, and deduplicate shared hub installs', () => {
  const quick = '@miorin/dsh-workspace-switcher'
  const archived = '@miorin/dsh-archived-session-viewer'
  const snap = makeSnapshot({ [quick]: 'active', [archived]: 'active' })

  const initial = evaluatePlan(snap, {}, {})
  const focus = initial.presets.find(p => p.preset.id === 'focus')!
  assert.equal(focus.actualState, 'partial')
  assert.deepEqual(focus.missingMembers, ['@miorin/dsh-session-title-history#enabled'])

  // Turning on sidebar-inbox on an empty profile installs 1 bundle (dsh-activity-hub) with 4 rows.
  const draft = togglePresetDraft(snap, {}, {}, 'sidebar-inbox', true)
  const plan = evaluatePlan(snap, {}, draft)
  assert.equal(plan.canApply, true)
  assert.deepEqual(plan.installs.map(i => i.owner), ['@miorin/dsh-activity-hub'])
  // Hub root row (#surface) must be enabled BEFORE the subplugin rows in topological order.
  const hubIndex = plan.changes.findIndex(c => c.itemId === '@miorin/dsh-activity-hub#surface')
  assert.equal(hubIndex, 0)
  assert.equal(plan.changes[0].requiredBy.length, 3)

  // Turning off sidebar-inbox on an empty profile produces zero installs and zero changes.
  const offDraft = togglePresetDraft(snap, {}, {}, 'sidebar-inbox', false)
  const offPlan = evaluatePlan(snap, {}, offDraft)
  assert.equal(offPlan.installs.length, 0)
  assert.equal(offPlan.changes.length, 0)

  // Install modal reasons use localized titles rather than raw qualified IDs.
  const hubInstall = plan.installs.find(i => i.owner === '@miorin/dsh-activity-hub')!
  assert.deepEqual([...hubInstall.reasons].sort(), ['侧栏后台任务', '侧栏待审批', '侧栏待答复'])
})

test('manually installing a drafted missing package recalculates cleanly without phantom stale conflicts or reinstalls', () => {
  const hub = '@miorin/dsh-activity-hub'
  const surface = `${hub}#surface`
  const jobs = `${hub}#background-jobs`
  const approval = `${hub}#approval`
  const question = `${hub}#question`

  const empty = makeSnapshot()
  const draft = togglePresetDraft(empty, {}, {}, 'sidebar-inbox', true)
  assert.equal(evaluatePlan(empty, {}, draft).installs.length, 1)

  // Case 1: user manually installs hub with #surface + #background-jobs active and #approval/#question disabled.
  const afterPartial = makeSnapshot({ [surface]: 'active', [jobs]: 'active', [approval]: 'disabled', [question]: 'disabled' })
  const plan1 = evaluatePlan(afterPartial, {}, draft)
  assert.equal(plan1.canApply, true)
  assert.deepEqual(plan1.conflicts, [])
  assert.deepEqual(plan1.installs, [])
  assert.deepEqual(plan1.changes.map(c => c.itemId).sort(), [approval, question])
  const approvalCh = plan1.changes.find(c => c.itemId === approval)!
  assert.equal(approvalCh.enableChange, 'enable')
  assert.equal(approvalCh.baselineRowState, 'disabled')
  assert.equal(approvalCh.baselineRowId, `row-${approval}`)

  // Case 2: user manually enables #approval as well -> only #question remains.
  const afterApproval = makeSnapshot({ [surface]: 'active', [jobs]: 'active', [approval]: 'active', [question]: 'disabled' })
  const plan2 = evaluatePlan(afterApproval, {}, draft)
  assert.equal(plan2.canApply, true)
  assert.deepEqual(plan2.conflicts, [])
  assert.deepEqual(plan2.changes.map(c => c.itemId), [question])

  // Case 3: installed package unexpectedly adds an extra dependency -> must still mark stale and block apply.
  const withExtraReq: StandaloneSnapshot = {
    ...afterPartial,
    items: afterPartial.items.map(i => i.id !== approval ? i : {
      ...i,
      options: i.options.map(o => o.id !== 'on' ? o : {
        ...o,
        requires: [...o.requires, { item: '@miorin/dsh-collapsed-sidebar-status#enabled', option: 'on' }],
      }),
    }),
  }
  const plan3 = evaluatePlan(withExtraReq, {}, draft)
  assert.equal(plan3.canApply, false)
  assert.ok(plan3.conflicts.some(c => c.kind === 'stale' && c.itemId === approval && c.reason === 'requires-changed'))
})

test('right panel selecting full then native leaves zero writes and detects silent override withdrawal', () => {
  const sidebar = '@miorin/dsh-aggressive-sidebar'
  const itemId = `${sidebar}#wide-layout`
  const unselected = makeSnapshot({ [sidebar]: 'unselected' })

  const draft1 = selectItemDraft(unselected, {}, {}, itemId, 'full')
  assert.equal(evaluatePlan(unselected, {}, draft1).changes.length, 1)
  const draft2 = selectItemDraft(unselected, {}, draft1, itemId, 'native')
  assert.equal(evaluatePlan(unselected, {}, draft2).changes.length, 0)

  // Active with explicit left-sidebar -> select full -> external unset to inherited left-sidebar => stale!
  const active = makeSnapshot(
    { [sidebar]: 'active' },
    { [itemId]: { mode: { state: 'explicit', value: 'left-sidebar' } } },
  )
  const fullDraft = selectItemDraft(active, {}, {}, itemId, 'full')
  assert.equal(evaluatePlan(active, {}, fullDraft).canApply, true)

  const withdrawn = makeSnapshot(
    { [sidebar]: 'active' },
    { [itemId]: { mode: { state: 'inherited', value: 'left-sidebar' } } },
  )
  const stalePlan = evaluatePlan(withdrawn, {}, fullDraft)
  assert.equal(stalePlan.canApply, false)
  assert.ok(stalePlan.conflicts.some(c => c.kind === 'stale' && c.itemId === itemId))
})

test('open collection freezes members at selection time and ignores newly installed collectors', () => {
  const hub = '@miorin/dsh-activity-hub'
  const snap = makeSnapshot({ [hub]: 'disabled' })

  const draft = toggleCollectionDraft(snap, {}, {}, `${hub}#inbox`, true)
  // A 4th collector arrives while the user still holds the draft.
  const fourth = '@community/fourth-inbox'
  const parsed = parseDeclaration({
    version: 1, owner: fourth,
    items: [{
      id: 'inbox', control: 'switch', title: { en: 'Fourth', zh: '第四项' },
      joins: [`${hub}#inbox`],
      options: [
        { id: 'on', label: { en: 'On', zh: '开启' }, target: { enabled: true }, requires: [{ item: `${hub}#surface`, option: 'on' }] },
        { id: 'off', label: { en: 'Off', zh: '关闭' }, target: { enabled: false } },
      ],
    }],
  }, fourth, 'zh-CN')
  const updated: StandaloneSnapshot = {
    ...snap,
    bundles: { ...snap.bundles, [fourth]: { owner: fourth, installed: true, enabled: false, rowState: 'unselected' } },
    items: [...snap.items, { ...parsed.items[0], source: 'installed', profileSaved: {}, profileWritable: {} }],
  }
  const plan = evaluatePlan(updated, {}, draft)
  assert.equal(plan.changes.some(c => c.owner === fourth), false)
  assert.equal(plan.collections[0].members.some(m => m.owner === fourth), true)
})

test('detects dependency cycles, dangling refs, requires-vs-explicit conflicts and order-independent mutual conflicts', () => {
  const aOwner = '@community/a', bOwner = '@community/b'
  const on = { id: 'on', label: { en: 'On' }, target: { enabled: true } }
  const off = { id: 'off', label: { en: 'Off' }, target: { enabled: false } }

  // Mutual conflict between A and B (A declares conflict with B/on)
  const aDecl = parseDeclaration({
    version: 1, owner: aOwner,
    items: [{ id: 'enabled', control: 'switch', title: { en: 'A' }, options: [{ ...on, conflicts: [{ item: `${bOwner}#enabled`, option: 'on' }] }, off] }],
  }, aOwner, 'en')
  const bDecl = parseDeclaration({
    version: 1, owner: bOwner,
    items: [{ id: 'enabled', control: 'switch', title: { en: 'B' }, options: [on, off] }],
  }, bOwner, 'en')

  const snap: StandaloneSnapshot = {
    version: 1, locale: 'en', registries: {},
    bundles: {
      [aOwner]: { owner: aOwner, installed: true, enabled: true, rowState: 'active' },
      [bOwner]: { owner: bOwner, installed: true, enabled: false, rowState: 'unselected' },
    },
    installInfo: {}, groups: [], collections: [], presets: [], problems: [],
    items: [
      { ...aDecl.items[0], source: 'installed', profileSaved: {}, profileWritable: {} },
      { ...bDecl.items[0], source: 'installed', profileSaved: {}, profileWritable: {} },
    ],
  }

  // Enabling B while A is active triggers mutual conflict regardless of order.
  const draft = selectItemDraft(snap, {}, {}, `${bOwner}#enabled`, 'on')
  const plan = evaluatePlan(snap, {}, draft)
  assert.equal(plan.canApply, false)
  assert.ok(plan.conflicts.some(c => c.kind === 'mutual-conflict'))

  // Cycle detection: A requires B, B requires A
  const cycA = parseDeclaration({
    version: 1, owner: aOwner,
    items: [{ id: 'enabled', control: 'switch', title: { en: 'A' }, options: [{ ...on, requires: [{ item: `${bOwner}#enabled`, option: 'on' }] }, off] }],
  }, aOwner, 'en')
  const cycB = parseDeclaration({
    version: 1, owner: bOwner,
    items: [{ id: 'enabled', control: 'switch', title: { en: 'B' }, options: [{ ...on, requires: [{ item: `${aOwner}#enabled`, option: 'on' }] }, off] }],
  }, bOwner, 'en')
  const cycSnap: StandaloneSnapshot = {
    ...snap,
    bundles: {
      [aOwner]: { owner: aOwner, installed: true, enabled: false, rowState: 'unselected' },
      [bOwner]: { owner: bOwner, installed: true, enabled: false, rowState: 'unselected' },
    },
    items: [
      { ...cycA.items[0], source: 'installed', profileSaved: {}, profileWritable: {} },
      { ...cycB.items[0], source: 'installed', profileSaved: {}, profileWritable: {} },
    ],
  }
  const cycDraft = selectItemDraft(cycSnap, {}, {}, `${aOwner}#enabled`, 'on')
  const cycPlan = evaluatePlan(cycSnap, {}, cycDraft)
  assert.equal(cycPlan.canApply, false)
  assert.ok(cycPlan.conflicts.some(c => c.kind === 'cycle'))
})

test('searchPlan matches localized titles, keywords, option labels and package names, and wire parsers reject bad payloads', () => {
  const snap = makeSnapshot()
  assert.ok(searchPlan(snap, '全屏').itemIds.has('@miorin/dsh-aggressive-sidebar#wide-layout'))
  assert.ok(searchPlan(snap, 'dsh-session-title-history').presetIds.has('focus'))
  assert.equal(searchPlan(snap, '布局示意').itemIds.size, 0)
  assert.ok(searchPlan(snap, '布局示意', {
    '@miorin/dsh-aggressive-sidebar#wide-layout': ['布局示意'],
  }).itemIds.has('@miorin/dsh-aggressive-sidebar#wide-layout'))
  assert.equal(searchPlan(snap, 'definitely-no-match-xyz').itemIds.size, 0)

  const draft = togglePresetDraft(snap, {}, {}, 'focus', true)
  const plan = evaluatePlan(snap, {}, draft)
  assert.throws(() => buildApplyCommand(snap, plan), /Missing confirmed install preview/)
  const resolved = Object.fromEntries(plan.installs.map(i => [i.owner, { version: '0.1.0', registry: 'https://registry.npmjs.org/' }]))
  const cmd = buildApplyCommand(snap, plan, 'ticket-1', resolved)
  assert.deepEqual(parseApplyCommand(cmd), cmd)
  assert.throws(() => parseApplyCommand({ ...cmd, ticket: undefined }), /ticket/)
  assert.deepEqual(parseSnapshotResponse(snap), snap)
  assert.throws(() => parseSnapshotResponse({
    ...snap,
    installInfo: {
      '@miorin/dsh-session-draft': { owner: '@miorin/dsh-session-draft', version: '0.1.0', title: 'Draft', description: '' },
    },
  }))

  for (const bad of [null, {}, { version: 1, managed: true }, { version: 2, managed: true }, { version: 1, managed: false }]) {
    assert.throws(() => parseSnapshotResponse(bad))
  }
  assert.throws(() => parseApplyCommand({ ...cmd, operations: [] }))

  assert.equal(parseInstallPreviewResponse({
    version: 1, status: 'failed',
    packages: [{ owner: '@miorin/dsh-session-draft', status: 'failed', reason: 'not-found', detail: '404 Not Found' }],
  }).packages[0].detail, '404 Not Found')
  assert.throws(() => parseInstallPreviewResponse({
    version: 1, status: 'failed',
    packages: [{ owner: '@miorin/dsh-session-draft', status: 'failed', detail: 123 }],
  }))
  assert.equal(parseApplyResponse({
    version: 1, status: 'failed',
    outcomes: [{ itemId: '@miorin/dsh-session-draft#enabled', owner: '@miorin/dsh-session-draft', status: 'failed', detail: 'boom' }],
  }).outcomes[0].detail, 'boom')
  assert.throws(() => parseApplyResponse({
    version: 1, status: 'failed',
    outcomes: [{ itemId: '@miorin/dsh-session-draft#enabled', owner: '@miorin/dsh-session-draft', status: 'failed', detail: false }],
  }))
  assert.equal(parseUniversePreviewResponse({ version: 1, status: 'failed', reason: 'network', detail: 'ECONNRESET' }).detail, 'ECONNRESET')
  assert.throws(() => parseUniversePreviewResponse({ version: 1, status: 'failed', detail: {} }))
  assert.equal(parseUniverseInstallResponse({ version: 1, status: 'failed', reason: 'incompatible-version', detail: 'bad dsh' }).detail, 'bad dsh')
  assert.throws(() => parseUniverseInstallResponse({ version: 1, status: 'failed', detail: [] }))

  const diag = formatChangeFailure({
    changed: false, application: 'failed', stage: 'install', target: '@miorin/dsh-session-draft',
    packageResult: {
      exitCode: 1, truncated: false, logPath: '/tmp/pnpm.log',
      output: [
        'Progress: resolved 1, reused 0, downloaded 0, added 0',
        'dsh: installation rejected: incompatible at /Users/alice/x from https://u:pw@registry.example/',
        'dsh: restored package.json, pnpm-lock.yaml, and node_modules.',
      ].join('\n'),
    },
  })
  assert.equal(diag, 'dsh: installation rejected: incompatible at <local-path> from https://registry.example/')
  assert.equal(
    sanitizeDiagnostic('read /home/alice/My Documents/secret dir/pkg and C:\\Users\\Alice Smith\\AppData\\pkg?'),
    'read <local-path> and <local-path>?',
  )
  assert.equal(
    sanitizeDiagnostic('GET https://u:pw@registry.example/pkg?token=secret&k=v#frag failed'),
    'GET https://registry.example/pkg failed',
  )
  assert.equal(sanitizeDiagnostic('provider timed out at /api/dsh-atlas-profile'), 'provider timed out at /api/dsh-atlas-profile')
  assert.equal(sanitizeDiagnostic('Progress: resolved 1, reused 0'), undefined)
})

test('bundled presets only name packages Profile can install offline, and the phone preset leaves desktop input alone', () => {
  const snap = makeSnapshot()
  const known = new Set(snap.items.map(item => item.id))
  assert.deepEqual(snap.presets.map(p => p.id), ['projects', 'sidebar-inbox', 'background', 'archive', 'focus', 'changes', 'continue', 'session-list', 'models', 'reading', 'notes', 'voice', 'mobile'])
  for (const preset of snap.presets) {
    for (const member of preset.members) assert.ok(known.has(member), member)
    const plan = evaluatePlan(snap, {}, togglePresetDraft(snap, {}, {}, preset.id, true))
    assert.equal(plan.canApply, true, preset.id)
    assert.deepEqual(plan.conflicts, [], preset.id)
  }
  assert.deepEqual(snap.presets.find(p => p.id === 'models')!.members, [
    '@miorin/dsh-model-presets#enabled', '@miorin/dsh-workspace-default-preset#enabled',
  ])
  const phone = evaluatePlan(snap, {}, togglePresetDraft(snap, {}, {}, 'mobile', true))
  assert.deepEqual(phone.changes.map(c => c.itemId).sort(), [
    'full-sidebar', 'ios-top-clearance', 'surface', 'swipe-back',
  ].map(id => `@miorin/dsh-mobile-utilities#${id}`), 'the shared root is needed, both composer changes stay opt-in')

  // Selecting the reading preset pulls in Mermaid's root row alongside chat and file subplugin rows (leaving markdown optional), Iceberg, and Resonance.
  const readingPlan = evaluatePlan(snap, {}, togglePresetDraft(snap, {}, {}, 'reading', true))
  assert.equal(readingPlan.canApply, true)
  assert.deepEqual(readingPlan.changes.map(c => c.itemId).sort(), [
    '@miorin/dsh-iceberg#enabled',
    '@miorin/dsh-mermaid-render#chat',
    '@miorin/dsh-mermaid-render#enabled',
    '@miorin/dsh-mermaid-render#file',
    '@miorin/dsh-resonance#enabled',
  ])
})

test('a caution counts for whatever turns the setting on, including through what it requires', () => {
  const base = '@x/base', user = '@x/user', plain = '@x/plain', phone = '@miorin/dsh-mobile-utilities'
  const declare = (owner: string, flags?: object, requires: string[] = []) => parseDeclaration({
    version: 1, owner, ...(flags ? { flags } : {}),
    items: [{ id: 'enabled', control: 'switch', title: { en: owner }, options: [
      { id: 'on', label: { en: 'On' }, target: { enabled: true }, ...(requires.length ? { requires: requires.map(item => ({ item, option: 'on' })) } : {}) },
      { id: 'off', label: { en: 'Off' }, target: { enabled: false } },
    ] }],
  }, owner, 'en', { strict: true }).items.map((item): SnapshotItem => ({ ...item, source: 'preset-fallback', profileSaved: {}, profileWritable: {} }))
  const shipped = makeSnapshot()
  const withFlags = (flags?: object): StandaloneSnapshot => ({
    ...shipped,
    items: [...shipped.items, ...declare(base, flags), ...declare(user, undefined, [`${base}#enabled`]), ...declare(plain)],
    // `projects` stands for a common preset whose member needs the cautioned package.
    presets: shipped.presets.map(p => p.id === 'projects' ? { ...p, members: [...p.members, `${user}#enabled`] } : p),
  })
  const owners = (snap: StandaloneSnapshot, id: string) => evaluatePlan(snap, {}, {}).items[id].cautioned.map(i => i.owner)
  const common = (snap: StandaloneSnapshot) => commonPresets(snap, 'macos').map(p => p.id)

  const calm = withFlags(), wary = withFlags({ experimental: true, workflowImpact: { en: 'Changes a key' } })
  assert.deepEqual(owners(calm, `${user}#enabled`), [])
  assert.deepEqual(owners(wary, `${user}#enabled`), [base])
  assert.deepEqual(owners(wary, `${plain}#enabled`), [])
  assert.deepEqual(common(calm), ['projects', 'background', 'archive', 'focus'])
  assert.deepEqual(common(wary), ['background', 'archive', 'focus'])
  assert.deepEqual([base, user, plain, '@x/unknown', phone].map(owner => suggestable(wary, owner, 'macos')), [false, false, true, true, false])
  assert.equal(suggestable(calm, base, 'macos'), true)
  assert.equal(suggestable(undefined, base, 'macos'), true)

  // A package with both flags is listed once, under the weightier one.
  assert.equal(cautionKind(evaluatePlan(wary, {}, {}).items[`${base}#enabled`].cautioned), 'experimental')
  assert.equal(cautionKind(evaluatePlan(withFlags({ workflowImpact: { en: 'Changes a key' } }), {}, {}).items[`${user}#enabled`].cautioned), 'impact')
})
