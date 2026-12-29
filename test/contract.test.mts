import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { parseDeclaration, validateSvgContent } from '../lib/contract.js'
import { readBundleAsset, readDeclaration } from '../lib/declaration.js'

const owner = '@community/sample'
const enZh = (en: string, zh: string) => ({ en, zh })
const onOpt = { id: 'on', label: enZh('On', '开启'), target: { enabled: true } }
const offOpt = { id: 'off', label: enZh('Off', '关闭'), target: { enabled: false } }

test('parses generic switches, choices, details, preferences, keywords, group, image and conflicts', () => {
  const raw = {
    version: 1,
    owner,
    preferences: [
      { id: 'density', scope: 'device', values: ['compact', 'comfortable'] },
      { id: 'compact-header', scope: 'profile', values: [false, true] },
    ],
    items: [
      {
        id: 'enabled',
        control: 'switch',
        title: enZh('Sample', '示例'),
        description: enZh('Enable sample plugin', '启用示例插件'),
        keywords: { en: ['sample', 'demo'], zh: ['示例', '演示'] },
        group: '@miorin/dsh-atlas-profile#layout',
        image: 'atlas/preview.svg',
        joins: ['@miorin/dsh-activity-hub#inbox'],
        options: [
          {
            ...onOpt,
            requires: [{ item: '@community/core#base', option: 'on' }],
            conflicts: [{ item: '@community/other#legacy', option: 'on' }],
          },
          offOpt,
        ],
      },
      {
        id: 'density',
        control: 'choice',
        title: enZh('Density', '密度'),
        options: [
          { id: 'compact', label: enZh('Compact', '紧凑'), target: { density: 'compact' } },
          { id: 'comfortable', label: enZh('Comfortable', '舒展'), target: { density: 'comfortable' } },
        ],
      },
      {
        id: 'header',
        control: 'choice',
        title: enZh('Header', '顶栏'),
        options: [
          { id: 'off', label: enZh('Default', '默认'), target: { enabled: false } },
          { id: 'normal', label: enZh('Normal', '常规'), target: { enabled: true, 'compact-header': false } },
          { id: 'slim', label: enZh('Slim', '精简'), target: { enabled: true, 'compact-header': true } },
        ],
      },
      {
        id: 'about',
        control: 'detail',
        title: enZh('Advanced', '高级'),
      },
    ],
  }

  const parsed = parseDeclaration(raw, owner, 'zh-CN', { strict: true })
  // Package flags reach every setting of the package. Without one, the field stays absent.
  const flags = { experimental: true, workflowImpact: enZh('Change', '变化'), platforms: ['macos', 'linux'] }
  const cautions = [{ kind: 'impact', text: '变化' }, { kind: 'experimental' }]
  assert.deepEqual(parseDeclaration({ ...raw, flags }, owner, 'zh-CN', { strict: true }), {
    ...parsed, items: parsed.items.map(item => ({ ...item, cautions, platforms: ['macos', 'linux'] })),
  })
  assert.deepEqual(parseDeclaration({ ...raw, flags: { experimental: true } }, owner).items[0].cautions, [{ kind: 'experimental' }])
  assert.deepEqual(parseDeclaration({ ...raw, flags: {} }, owner, 'zh-CN', { strict: true }), parsed)
  for (const [bad, reason] of [
    [true, /flags/],
    [{ experimental: false }, /Invalid flags\.experimental/],
    ...['mobile', [], ['ios'], ['macos', 'macos'], ['linux', 'macos']].map(platforms => [{ platforms }, /Invalid flags\.platforms/] as const),
    [{ workflowImpact: '' }, /flags\.workflowImpact/],
    [{ experimental: true, retired: true }, /Unsupported flags field: retired/],
  ] as const) assert.throws(() => parseDeclaration({ ...raw, flags: bad }, owner), reason)
  assert.throws(() => parseDeclaration({ ...raw, flag: flags }, owner), /Unsupported settings field: flag/)
  assert.equal(parsed.owner, owner)
  assert.equal(parsed.problems.length, 0)
  assert.equal(parsed.items.length, 4)

  const [sw, density, header, detail] = parsed.items
  assert.equal(sw.title, '示例')
  assert.equal(sw.description, '启用示例插件')
  assert.deepEqual(sw.keywords.sort(), ['demo', 'sample', '演示', '示例'])
  assert.equal(sw.group, '@miorin/dsh-atlas-profile#layout')
  assert.equal(sw.image, 'atlas/preview.svg')
  assert.deepEqual(sw.joins, ['@miorin/dsh-activity-hub#inbox'])
  assert.deepEqual(sw.options[0].requires, [{ item: '@community/core#base', option: 'on' }])
  assert.deepEqual(sw.options[0].conflicts, [{ item: '@community/other#legacy', option: 'on' }])
  assert.deepEqual(sw.scopes, { enabled: true, profile: false, device: false })

  assert.deepEqual(density.scopes, { enabled: false, profile: false, device: true })
  assert.deepEqual(header.scopes, { enabled: true, profile: true, device: false })
  assert.deepEqual(detail.scopes, { enabled: false, profile: false, device: false })
})

test('parses surface and landmark declarations, degrades unknown surfaces to none, and rejects bad shapes', () => {
  const doc = {
    version: 1, owner,
    items: [{
      id: 'enabled', control: 'switch', title: enZh('Demo', '示例'),
      surface: ['sidebar-bottom', 'future-spot', 'sidebar-bottom'],
      landmark: { text: enZh('Bottom of sidebar', '侧栏底部'), anchor: 'demo-hub', when: enZh('When open', '展开后可见') },
      options: [onOpt, offOpt],
    }],
  }
  const parsed = parseDeclaration(doc, owner, 'zh', { strict: true })
  assert.deepEqual(parsed.items[0].surface, ['sidebar-bottom', 'none'])
  assert.deepEqual(parsed.items[0].landmark, { text: '侧栏底部', anchor: 'demo-hub', when: '展开后可见' })

  const base = { id: 'enabled', control: 'switch', title: enZh('S', 'S'), options: [onOpt, offOpt] }
  for (const bad of [
    { ...base, surface: [] },
    { ...base, surface: [''] },
    { ...base, landmark: { anchor: 'only-anchor' } },
    { ...base, landmark: { text: enZh('Hi', '你好'), anchor: 'Bad Anchor!' } },
  ]) {
    assert.throws(() => parseDeclaration({ version: 1, owner, items: [bad] }, owner, 'en', { strict: true }))
  }
})

test('rejects invalid contracts, ambiguous choice targets, self-references and contradictory requires/conflicts', () => {
  const pref = { id: 'mode', scope: 'profile', values: ['a', 'b'] }
  const goodSwitch = { id: 'enabled', control: 'switch', title: enZh('S', 'S'), options: [onOpt, offOpt] }
  const badDocs = [
    { version: 2, owner, items: [goodSwitch] },
    { version: 1, owner: '@other/pkg', items: [goodSwitch] },
    { version: 1, owner, items: [] },
    { version: 1, owner, extra: true, items: [goodSwitch] },
    { version: 1, owner, preferences: [{ id: 'enabled', scope: 'profile', values: [true, false] }], items: [goodSwitch] },
    { version: 1, owner, preferences: [{ id: 'mode', scope: 'global', values: ['a', 'b'] }], items: [goodSwitch] },
    { version: 1, owner, preferences: [{ id: 'mode', scope: 'profile', values: ['only-one'] }], items: [goodSwitch] },
    // Disjoint targets on choice are ambiguous
    {
      version: 1, owner, preferences: [pref],
      items: [{
        id: 'bad-choice', control: 'choice', title: enZh('C', 'C'),
        options: [
          { id: 'off', label: enZh('Off', '关'), target: { enabled: false } },
          { id: 'a', label: enZh('A', 'A'), target: { mode: 'a' } },
        ],
      }],
    },
    // Overlapping targets on choice are ambiguous
    {
      version: 1, owner, preferences: [pref],
      items: [{
        id: 'overlap', control: 'choice', title: enZh('C', 'C'),
        options: [
          { id: 'off', label: enZh('Off', '关'), target: { enabled: false } },
          { id: 'off-a', label: enZh('Off A', '关A'), target: { enabled: false, mode: 'a' } },
        ],
      }],
    },
    // Self reference in requires
    {
      version: 1, owner,
      items: [{
        ...goodSwitch,
        options: [{ ...onOpt, requires: [{ item: `${owner}#enabled`, option: 'on' }] }, offOpt],
      }],
    },
    // Same target in both requires and conflicts
    {
      version: 1, owner,
      items: [{
        ...goodSwitch,
        options: [{
          ...onOpt,
          requires: [{ item: '@other/x#a', option: 'on' }],
          conflicts: [{ item: '@other/x#a', option: 'on' }],
        }, offOpt],
      }],
    },
    // Unsafe image paths
    { version: 1, owner, items: [{ ...goodSwitch, image: '../outside.svg' }] },
    { version: 1, owner, items: [{ ...goodSwitch, image: '/etc/passwd.svg' }] },
    { version: 1, owner, items: [{ ...goodSwitch, image: 'atlas/page.html' }] },
  ]

  for (const bad of badDocs) {
    assert.throws(() => parseDeclaration(bad, owner, 'en', { strict: true }), Error, JSON.stringify(bad))
  }
})

test('non-strict runtime parsing isolates broken preferences and sibling items without hiding valid switches', () => {
  const doc = {
    version: 1,
    owner,
    preferences: [{ id: 'view', scope: 'invalid', values: ['a', 'b'] }],
    items: [
      { id: 'enabled', control: 'switch', title: enZh('Switch', '开关'), options: [onOpt, offOpt] },
      {
        id: 'view', control: 'choice', title: enZh('View', '视图'),
        options: [
          { id: 'a', label: enZh('A', 'A'), target: { view: 'a' } },
          { id: 'b', label: enZh('B', 'B'), target: { view: 'b' } },
        ],
      },
    ],
  }
  const parsed = parseDeclaration(doc, owner, 'zh')
  assert.deepEqual(parsed.items.map(i => i.id), [`${owner}#enabled`])
  assert.ok(parsed.problems.length >= 1)

  const itemFlagsDoc = {
    version: 1,
    owner,
    items: [
      { id: 'surface', control: 'switch', row: '.', title: enZh('Surface', '主体'), options: [onOpt, offOpt] },
      { id: 'bad-row', control: 'switch', row: '../x', title: enZh('Bad', '坏'), options: [onOpt, offOpt] },
      { id: 'bad-flag', control: 'switch', row: './sub', flags: { unknown: true }, title: enZh('Bad', '坏'), options: [onOpt, offOpt] },
    ],
  }
  const isolated = parseDeclaration(itemFlagsDoc, owner, 'zh')
  assert.deepEqual(isolated.items.map(i => [i.id, i.row]), [[`${owner}#surface`, '.']])
  assert.equal(isolated.problems.length, 2)
})

test('parses row bindings and merges per-item flags with package flags while rejecting invalid values', () => {
  const doc = {
    version: 1,
    owner,
    flags: {
      workflowImpact: enZh('Package notice', '包级说明'),
      experimental: true,
      platforms: ['macos', 'linux'],
    },
    items: [
      { id: 'root', control: 'switch', row: '.', title: enZh('Root', '根行'), options: [onOpt, offOpt] },
      {
        id: 'approval', control: 'switch', row: './approval', title: enZh('Approval', '审批'),
        flags: { workflowImpact: enZh('Item notice', '条目说明'), platforms: ['macos'] },
        options: [onOpt, offOpt],
      },
      { id: 'info', control: 'detail', title: enZh('Info', '详情') },
    ],
  }
  const parsed = parseDeclaration(doc, owner, 'zh', { strict: true })
  assert.equal(parsed.items[0].row, '.')
  assert.deepEqual(parsed.items[0].cautions, [{ kind: 'impact', text: '包级说明' }, { kind: 'experimental' }])
  assert.deepEqual(parsed.items[0].platforms, ['macos', 'linux'])
  assert.equal(parsed.items[1].row, './approval')
  assert.deepEqual(parsed.items[1].cautions, [{ kind: 'impact', text: '条目说明' }, { kind: 'experimental' }])
  assert.deepEqual(parsed.items[1].platforms, ['macos'])
  assert.equal(parsed.items[2].row, undefined)

  // Unflagged root and flagged subpath sibling without package flags
  const mixed = parseDeclaration({
    version: 1, owner,
    items: [
      { id: 'jobs', control: 'switch', row: './background-jobs', title: enZh('Jobs', '任务'), options: [onOpt, offOpt] },
      { id: 'ask', control: 'switch', row: './question', flags: { workflowImpact: enZh('Ask', '提问') }, title: enZh('Ask', '提问'), options: [onOpt, offOpt] },
    ],
  }, owner, 'zh', { strict: true })
  assert.equal(mixed.items[0].cautions, undefined)
  assert.deepEqual(mixed.items[1].cautions, [{ kind: 'impact', text: '提问' }])

  for (const bad of [
    { id: 'info', control: 'detail', row: '.', title: enZh('Info', '详情') },
    { id: 'a', control: 'switch', row: '../x', title: enZh('A', 'A'), options: [onOpt, offOpt] },
    { id: 'b', control: 'switch', row: '@other/pkg', title: enZh('B', 'B'), options: [onOpt, offOpt] },
    { id: 'c', control: 'switch', row: './Bad', title: enZh('C', 'C'), options: [onOpt, offOpt] },
    { id: 'd', control: 'switch', row: './ok', flags: { extra: true }, title: enZh('D', 'D'), options: [onOpt, offOpt] },
    { id: 'e', control: 'switch', row: './ok', flags: { experimental: false }, title: enZh('E', 'E'), options: [onOpt, offOpt] },
  ]) {
    assert.throws(() => parseDeclaration({ version: 1, owner, items: [bad] }, owner, 'zh', { strict: true }), Error, JSON.stringify(bad))
  }
})

function tempDir(t: TestContext) {
  const base = realpathSync(tmpdir()), root = mkdtempSync(join(base, 'atlas-contract-'))
  t.after(() => {
    assert.equal(dirname(root), base)
    rmSync(root, { recursive: true })
  })
  return root
}

test('validates safe bundle assets and blocks scripts, external references, symlinks and oversized files', async t => {
  const root = tempDir(t)
  mkdirSync(join(root, 'atlas'))
  const goodSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24"/></svg>'
  writeFileSync(join(root, 'atlas/ok.svg'), goodSvg)
  const svgAsset = await readBundleAsset(root, 'atlas/ok.svg')
  assert.equal(svgAsset.contentType, 'image/svg+xml; charset=utf-8')
  assert.equal(svgAsset.bytes.toString('utf8'), goodSvg)

  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
  writeFileSync(join(root, 'atlas/ok.png'), pngMagic)
  assert.equal((await readBundleAsset(root, 'atlas/ok.png')).contentType, 'image/png')

  writeFileSync(join(root, 'atlas/bad.png'), Buffer.from('not a png'))
  await assert.rejects(readBundleAsset(root, 'atlas/bad.png'), /Invalid PNG/)

  const badSvgs = [
    '<svg><script>alert(1)</script></svg>',
    '<svg onload="alert(1)"></svg>',
    '<svg><a href="javascript:alert(1)"></a></svg>',
    '<svg><image href="https://evil.example/x.png"/></svg>',
    '<svg><rect style="fill:url(https://evil.example/a)"/></svg>',
    '<svg><style>@import url(x.css);</style></svg>',
    '<svg><foreignObject><div>x</div></foreignObject></svg>',
  ]
  for (const svg of badSvgs) {
    assert.throws(() => validateSvgContent(svg), Error, svg)
  }

  const outside = tempDir(t)
  writeFileSync(join(outside, 'leak.svg'), goodSvg)
  symlinkSync(join(outside, 'leak.svg'), join(root, 'atlas/link.svg'))
  await assert.rejects(readBundleAsset(root, 'atlas/link.svg'), /Linked/)

  writeFileSync(join(root, 'atlas/settings.json'), Buffer.alloc(256 * 1024 + 1))
  await assert.rejects(readDeclaration(root), /Oversized/)
})
