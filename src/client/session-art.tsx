import type { PrefKey, PrefValue } from '../lib/preferences.js'
import type { Leaf } from '../lib/scenes.js'

const accent = 'var(--ap-accent)'
const surface = 'var(--dsw-alias-bg-base)'
const pen = { fill: 'none', stroke: accent, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function line(x: number, y: number, width: number, opacity = .5, fill = 'currentColor') {
  return <rect x={x} y={y - 1.75} width={width} height="3.5" rx="1.75" opacity={opacity} fill={fill} />
}

function folder(x: number, y: number, stroke = accent) {
  return <path {...pen} stroke={stroke} transform={`translate(${x} ${y})`}
    d="M0 3V1Q0 0 1 0h3l2 2h5q1 0 1 1v6q0 1-1 1H1Q0 10 0 9ZM0 4h8" />
}

function pencil(x: number, y: number) {
  return <path {...pen} transform={`translate(${x} ${y})`} d="M0 10l1-3 6.5-6.5a2 2 0 0 1 2.8 2.8L4 10l-4 1Zm6-8 3 3" />
}

function pin(x: number, y: number) {
  return <g transform={`translate(${x} ${y}) rotate(36)`} fill={accent}>
    <path d="M-4-6h8L3-1l2 2v1H-5V1l2-2Z" /><path {...pen} d="M0 2v4" />
  </g>
}

function search(x: number, width: number) {
  return <g transform={`translate(${x} 0)`}>
    <rect x="1" y="5" width={width - 2} height="44" rx="6" fill={surface} stroke="currentColor" strokeOpacity=".3" />
    <g {...pen}><circle cx="13" cy="14" r="4" /><path d="M16 17l3 3" /></g>
    {line(25, 15, width * .35, .8, accent)}
    <path d={`M2 24h${width - 4}`} stroke="currentColor" opacity=".2" />
    <rect x="5" y="27" width={width - 10} height="10" rx="3" fill={accent} opacity=".13" />
    {[32, 42].map((y, i) => <g key={y}>
      <circle cx="12" cy={y} r="2.4" fill={i ? 'currentColor' : accent} opacity={i ? .4 : 1} />
      {line(20, y, width * (i ? .31 : .46))}{line(width - 19, y, 10, .25)}
    </g>)}
  </g>
}

// Flat sidebar rows have a leading status slot and a separate trailing pin slot.
function sessionRows(feature: 'autoPin' | 'drafts' | 'unread') {
  const marked = feature === 'autoPin' ? 0 : 1
  return <g>
    {folder(9, 5, 'currentColor')}{line(27, 10, 30)}
    {[25, 42].map((y, i) => <g key={y}>
      {i === marked && <rect x="5" y={y - 7.5} width="90" height="15" rx="4" fill={accent} opacity=".1" />}
      {line(26, y, i ? 37 : 30, i === marked ? .85 : .4)}
      {line(feature === 'autoPin' && !i ? 66 : 79, y, 11, .28)}
    </g>)}
    {feature === 'autoPin' ? pin(87, 25) : feature === 'drafts' ? pencil(9, 36)
      : <circle cx="15" cy="42" r="4" fill={accent} />}
  </g>
}

function list(watched: boolean, mode: PrefValue | undefined, hidden: boolean) {
  const collapsed = mode === 'viewCollapsed'
  const attention = mode === 'viewAttention' || (!watched && !mode)
  const rows = collapsed ? [] : attention ? [32] : [32, 44]
  // Keep the surrounding navigation visible even when the regular list loses its header.
  return <g>
    {!watched && <g opacity=".55">
      <path {...pen} stroke="currentColor" d="M8 9h8m-4-4v8" />{line(23, 9, 24)}
    </g>}
    {!hidden && <g transform={watched ? 'translate(0 -12)' : undefined}>
      {line(8, 20, watched ? 32 : 24, .9, accent)}
      <path transform={`translate(${watched ? 46 : 38} 18)`} fill={attention ? 'none' : accent}
        stroke={accent} strokeWidth="1.5" strokeLinejoin="round" d={collapsed ? 'M0-1l5 3-5 3Z' : 'M0 0h7L3.5 5Z'} />
      {!watched && <g {...pen} stroke="currentColor" opacity=".65">
        <circle cx="73" cy="19" r="3.5" /><path d="M76 22l3 3m6-7h8m-6 4h4" />
      </g>}
      {rows.map((y, i) => <g key={y}>
        {!i && <circle cx="12" cy={y} r="2.8" fill={accent} />}
        {line(22, y, i ? 31 : 44, i ? .4 : .72)}{line(79, y, 12, .3)}
      </g>)}
      {attention && !watched && line(22, 44, 25, .25)}
    </g>}
    {watched && <g transform={`translate(0 ${14 + rows.length * 12})`} opacity=".52">
      <path d="M7 0h86" stroke="currentColor" opacity=".4" />{line(8, 8, 24)}
      {rows.length < 2 && line(22, 20, 37)}
    </g>}
    {!watched && (hidden || collapsed) && <g opacity=".55">
      <path d="M7 37h86" stroke="currentColor" opacity=".4" />
      <circle cx="12" cy="44" r="4" />{line(23, 44, 31)}
    </g>}
  </g>
}

function counts(quick: boolean) {
  return <g>
    <rect x="4" y="4" width="20" height="46" rx="4" opacity=".09" />
    <g {...pen} stroke="currentColor">
      <rect x="9" y="8" width="10" height="9" rx="2" /><path d="M13 9v7" />
    </g>
    <circle cx="10" cy="26" r="2.6" fill={accent} />{line(15, 26, 6, .85, accent)}
    <circle cx="10" cy="36" r="2.6" opacity=".6" />{line(15, 36, 6)}
    {quick ? search(27, 69) : <g>
      <rect x="28" y="9" width="67" height="36" rx="5" fill={surface} stroke="currentColor" strokeOpacity=".3" />
      {line(35, 16, 29, .75)}{line(81, 16, 7, .35)}
      <path d="M32 22h59" stroke="currentColor" opacity=".22" />
      {line(35, 28, 20, .7, accent)}{pin(40, 37)}{line(51, 37, 27)}
    </g>}
  </g>
}

function hub(feature: 'activity' | 'jobs' | 'approvals' | 'questions') {
  const panel = feature === 'approvals' || feature === 'questions'
  const jobs = feature === 'jobs'
  const tag = (y: number, width: number) => <g transform={`translate(${93 - width} ${y})`}>
    <rect y="-5" width={width} height="10" rx="3" fill={jobs ? accent : 'currentColor'} opacity=".13" />
    {line(5, 0, width - 10, .85, jobs ? accent : 'currentColor')}
    {jobs ? line(width - 18, 7, 18, .75, accent) : line(width - 11, 7, 11, .35)}
  </g>
  return <g>
    {line(8, 8, 23, .8, feature === 'activity' ? accent : 'currentColor')}
    <path d="M36 6h8l-4 5Z" />
    {[22, 40].map((y, i) => <g key={y}>
      <rect x="8" y={y - 3} width="6" height="6" rx="2" fill={accent} opacity={!jobs && i ? .4 : 1} />
      {line(20, y, i ? 28 : 36, .75)}{line(20, y + 7, i ? 18 : 23, .3)}
      {!panel && tag(y, jobs ? 31 : i ? 25 : 19)}
    </g>)}
    {panel && <g>
      <rect x="44" y="9" width="51" height="38" rx="5" fill={surface} stroke="currentColor" strokeOpacity=".35" />
      {line(51, 17, 34, .8)}
      {feature === 'approvals' ? <g>
        {line(51, 24, 22, .4)}
        <rect x="51" y="30" width="16" height="12" rx="4" opacity=".16" />
        <rect x="71" y="30" width="17" height="12" rx="4" fill={accent} />
        <path {...pen} stroke="currentColor" d="M56 33l6 6m0-6-6 6" />
        <path {...pen} stroke={surface} d="M75 36l3 3 6-6" />
      </g> : <g>
        <circle cx="55" cy="28" r="4" fill={accent} /><circle cx="55" cy="28" r="1.5" fill={surface} />
        <circle cx="55" cy="39" r="3.3" {...pen} stroke="currentColor" opacity=".55" />
        {line(64, 28, 23, .85, accent)}{line(64, 39, 16)}
      </g>}
    </g>}
  </g>
}

export function sessionArt(leaf: Leaf, pref: (key: PrefKey) => PrefValue | undefined) {
  switch (leaf) {
    case 'quick': return search(6, 88)
    case 'history': return <g>
      {pencil(79, 5)}{line(10, 10, 48, .82)}
      {[27, 43].map((y, i) => <g key={y}>
        <path d={`M8 ${y - 8}h84`} stroke="currentColor" opacity=".2" />
        {line(10, y, i ? 29 : 37)}{line(54, y, 16, .25)}
        <path {...pen} d={`M80 ${y + 4}l9-9m-8 0h8v8`} />
      </g>)}
    </g>
    case 'archive': return <g>
      {line(8, 11, 38, .8)}
      <rect x="52" y="5" width="39" height="13" rx="4" fill={accent} opacity=".12" />
      <path {...pen} d="M58 10V9h10v2H58Zm1 2v3h8v-3" />{line(73, 11, 13, .9, accent)}
      <path d="M6 22h88" stroke="currentColor" opacity=".22" />
      <rect x="57" y="26" width="34" height="10" rx="5" opacity=".19" />
      {line(9, 40, 54)}{line(9, 47, 36, .35)}
    </g>
    case 'afterArchive': return <g>
      {folder(8, 6)}{line(27, 11, 30, .9, accent)}
      <path {...pen} stroke="currentColor" d="M10 28h19v5H10Zm2 5v11h15V33m-10 5h5" />
      <path {...pen} d="M37 36h16m-5-5 5 5-5 5" />
      <rect x="62" y="24" width="29" height="22" rx="6" fill={accent} opacity=".12" />
      <path {...pen} d="M71 35h11m-5.5-5.5v11" />
    </g>
    case 'badge': return <g>
      {line(8, 27, 37, .85)}{folder(51, 22)}{line(69, 27, 23, .9, accent)}
      {line(8, 10, 51, .22)}{line(8, 44, 32, .22)}
    </g>
    case 'workspaceLabel': return <g>
      {[9, 33].map((y, i) => <g key={y}>
        {line(13, y, i ? 45 : 57, .8)}{line(13, y + 10, i ? 26 : 34, .9, accent)}{line(74, y + 10, 15, .3)}
      </g>)}
    </g>
    case 'views': return list(false, pref('viewMode'), pref('hideList') === 'onLabel')
    case 'watched': return list(true, pref('watchedView'), false)
    case 'drafts': case 'autoPin': case 'unread': return sessionRows(leaf)
    case 'approvals': case 'questions': case 'jobs': case 'activity': return hub(leaf)
    case 'counts': return counts(pref('clickCounts') === 'countQuick')
    case 'sounds': return <g>
      <rect x="8" y="8" width="38" height="11" rx="5" opacity=".16" />
      {line(8, 29, 42)}{line(8, 37, 28, .35)}
      <path fill={accent} d="M58 22h6l8-7v24l-8-7h-6Z" />
      <path {...pen} strokeWidth="2.5" d="M78 21q6 6 0 12m6-18q12 12 0 24" />
    </g>
    case 'whale': return <g>
      {line(7, 12, 38, .32)}{line(7, 20, 26, .32)}
      <rect x="47" y="5" width="42" height="14" rx="7" fill={surface} stroke={accent} strokeOpacity=".6" />
      {line(55, 12, 26, .8, accent)}
      <circle cx="52" cy="23" r="2" fill={accent} />
      <ellipse cx="62" cy="44" rx="31" ry="5" {...pen} opacity=".45" />
      <path fill={accent} d="M30 26q9 0 12 6 1-7 9-8-1 7-7 11c5 5 10 3 14-2 10-13 29-6 29 9-12 5-34 5-43-2l-5-6q-8-1-9-8Z" />
      <circle cx="76" cy="35" r="2" fill={surface} />
      <path {...pen} stroke={surface} d="M60 39q5 6 10 0" />
    </g>
    default: return null
  }
}
