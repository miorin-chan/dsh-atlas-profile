import type { Leaf } from '../lib/scenes.js'
import type { PrefKey, PrefValue } from '../lib/preferences.js'
import { chatArt } from './chat-art.js'
import { sessionArt } from './session-art.js'

const accent = 'var(--ap-accent)'
const surface = 'var(--dsw-alias-bg-base)'

function Lines({ d, color = 'currentColor', opacity = .45 }: { d: string; color?: string; opacity?: number }) {
  return <path d={d} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" opacity={opacity} />
}

function Sidebar() {
  return <>
    <rect width="40" height="54" opacity=".08" />
    <Lines d="M7 20h22 M7 27h17 M7 34h25 M49 10h25 M49 23h42 M49 30h30" />
    <rect x="48" y="39" width="45" height="9" rx="4" fill="none" stroke="currentColor" opacity=".4" />
  </>
}

function Menu({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`}>
    <rect width="45" height="28" rx="5" fill={surface} stroke="currentColor" strokeOpacity=".4" />
    <rect x="3" y="14" width="39" height="11" rx="3" fill={accent} opacity=".14" />
    <Lines d="M8 8h19" /><Lines d="M8 19.5h16" color={accent} opacity={1} />
    <path d="M31 19l2 2 5-5" fill="none" stroke={accent} strokeWidth="1.8" />
  </g>
}

function Wave() {
  return <path d="M9 27v1m5-7v13m5-19v25m5-19v12m5-16v20m5-12v5" stroke={accent} strokeWidth="3" strokeLinecap="round" />
}

function toolArt(leaf: Leaf) {
  switch (leaf) {
    case 'preset': return <><Sidebar />
      <rect x="3" y="4" width="34" height="11" rx="3" fill={accent} opacity=".15" />
      <path d="M7 6h4l2 2h5v5H7Z" fill={accent} /><Lines d="M22 10h9" color={accent} opacity={1} />
      <Menu x={24} y={14} /></>
    case 'agentPreset': return <>
      <Lines d="M8 10h32M8 28h33M8 36h28M8 44h18" />
      <Lines d="M53 10h24" color={accent} opacity={1} />
      <path d="M83 8l4 4 4-4" fill="none" stroke={accent} strokeWidth="2" /><Menu x={47} y={18} /></>
    case 'modelPresets': return <>
      <Lines d="M11 11h35M11 42h20M40 42h16" />
      <path d="M12 26H87" stroke="currentColor" opacity=".3" strokeWidth="3" />
      <path d="M12 26H62" stroke={accent} strokeWidth="3" />
      {[12,37,62,87].map(x => <circle key={x} cx={x} cy="26" r={x === 62 ? 6 : 3} fill={x <= 62 ? accent : 'currentColor'} />)}
      <circle cx="62" cy="26" r="2.5" fill={surface} /></>
    case 'acp': return <>
      <rect x="7" y="15" width="30" height="23" rx="6" opacity=".12" /><Lines d="M14 23h16M14 30h10" />
      <path d="M37 26H51V13H64M51 26v15h13" stroke={accent} strokeWidth="1.8" fill="none" />
      {[5,33].map(y => <g key={y} transform={`translate(64 ${y})`}>
        <rect width="29" height="16" rx="4" fill={accent} opacity=".15" />
        <path d="M6 5l4 3-4 3m8 0h8" stroke={accent} fill="none" strokeWidth="1.8" />
      </g>)}</>
    case 'byo': return <>
      <rect x="9" y="6" width="82" height="42" rx="5" fill="none" stroke="currentColor" strokeOpacity=".5" />
      <path d="M9 17h82" stroke="currentColor" opacity=".4" />
      {[16,22,28].map(x => <circle key={x} cx={x} cy="12" r="1.5" opacity=".6" />)}
      <path d="M18 25l6 5-6 5m11 0h10" stroke={accent} strokeWidth="2.5" fill="none" />
      <path d="M53 33h7l4-9 6 16 4-7h8" fill="none" stroke={accent} strokeWidth="2" /></>
    case 'qwen': return <><Wave />
      <path d="M41 27h11m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="2" fill="none" />
      <rect x="60" y="13" width="31" height="23" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <Lines d="M58 40h35" /><Lines d="M66 20h19M66 27h12" color={accent} opacity={1} /></>
    case 'dictation': return <>
      <Lines d="M9 12h29M47 12h18M9 20h13M31 20h17" />
      <path d="M79 7q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11M90 4l2 4 4 2-4 1-2 4-1-4-4-1 4-2Z" fill={accent} />
      <Lines d="M9 34h47M66 34h23M9 42h33" color={accent} opacity={.95} /></>
    case 'glossary': return <>
      <Lines d="M9 11h54M72 11h18M9 23h18M36 23h26M71 23h19M9 40h17" />
      <path d="M34 28h30" stroke={accent} strokeWidth="2" />
      <rect x="32" y="32" width="52" height="16" rx="4" fill={accent} opacity=".15" />
      <Lines d="M39 40h22" color={accent} opacity={1} />
      <path d="m68 40 3 3 6-7" fill="none" stroke={accent} strokeWidth="2" /></>
    case 'localModels': return <>
      <path d="M21 9v5m8-5v5m8-5v5M21 40v5m8-5v5m8-5v5M10 20h5m-5 7h5m-5 7h5m28-14h5m-5 7h5m-5 7h5"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".55" />
      <rect x="15" y="14" width="28" height="26" rx="5" fill={accent} opacity=".15" stroke={accent} strokeWidth="2" />
      <Lines d="M22 23h14M22 30h9" color={accent} opacity={1} />
      <path d="M53 27h9m-4-4 4 4-4 4" stroke="currentColor" strokeWidth="2" fill="none" />
      <Lines d="M68 18h23M68 27h19M68 36h13" color={accent} opacity={.9} /></>
    case 'brand': return <><Sidebar />
      <rect x="5" y="4" width="30" height="12" rx="2" fill={accent} opacity=".14" />
      <path d="M7 14l6-6 5 4 5-6 9 8Z" fill={accent} /><circle cx="29" cy="8" r="1.7" fill={accent} /></>
    case 'hideAccount': return <><Sidebar />
      <rect x="5" y="40" width="29" height="10" rx="4" stroke="currentColor" strokeDasharray="3 2" fill="none" />
      <path d="M21 45h17q6 0 6-7t6-7h10m-5-5 5 5-5 5" fill="none" stroke={accent} strokeWidth="2" />
      <rect x="64" y="25" width="29" height="12" rx="5" fill={accent} /><circle cx="71" cy="31" r="3" fill={surface} />
      <path d="M78 31h9" stroke={surface} strokeWidth="2" /></>
    case 'skin': return <>
      {/* The artwork samples the paper and clay palette of dsh-claudelike-ui. */}
      <rect width="100" height="54" fill="light-dark(#faf9f5, #262624)" />
      <rect x="49" y="6" width="44" height="10" rx="5" fill="light-dark(#e9e5d9, #3d3d3a)" />
      <Lines d="M9 24h68M9 31h45" color="light-dark(#3d3d3a, #c2c0b6)" opacity={.65} />
      <rect x="7" y="37" width="86" height="12" rx="5" fill="light-dark(white, #30302e)" stroke="light-dark(#cccbc8, #4a4843)" />
      <rect x="81" y="39" width="9" height="8" rx="2" fill="light-dark(#ad4e32, #c6613f)" /></>
    case 'swipe': case 'clearance': return <>
      <rect x="23" y="4" width="54" height="60" rx="8" fill="none" stroke="currentColor" strokeWidth="2" opacity=".5" />
      <rect x="42" y="7" width="16" height="3" rx="1.5" />
      <Lines d="M31 22h25M31 33h36M31 40h31M31 47h24" />
      {leaf === 'clearance' ? <><rect x="24" y="12" width="52" height="5" fill={accent} opacity=".25" />
        <path d="M65 14v10m-4-4 4 4 4-4" fill="none" stroke={accent} strokeWidth="2" /></>
        : <><circle cx="23" cy="33" r="8" fill={accent} opacity=".22" />
          <path d="M20 33h31m-8-8 8 8-8 8" stroke={accent} strokeWidth="3" fill="none" /></>}
    </>
    case 'entry': case 'tabOrder': return <>
      <rect x="32" y="6" width="28" height="13" rx="5" fill={accent} opacity=".16" />
      <Lines d="M8 12h16M68 12h19M9 32h58M9 41h34" /><Lines d="M39 12h14" color={accent} opacity={1} />
      {leaf === 'entry' ? <path d="M48 21l14 9-7 1 4 7-4 2-4-7-5 5Z" fill={accent} /> :
        <path d="M17 19v4h24l-4-4m4 4-4 4m42-8v4H54l4-4m-4 4 4 4" transform="translate(0 2)" fill="none" stroke={accent} strokeWidth="2" />}
    </>
    case 'pluginSearch': return <>
      <rect x="7" y="6" width="86" height="15" rx="6" fill={accent} opacity=".12" />
      <circle cx="17" cy="13" r="3.5" fill="none" stroke={accent} strokeWidth="2" />
      <path d="M20 16l3 3" stroke={accent} strokeWidth="2" /><Lines d="M29 14h24" color={accent} opacity={1} />
      {[27,39].map(y => <rect key={y} x="9" y={y} width="9" height="9" rx="3" opacity=".42" />)}
      <Lines d="M25 31h51M25 43h37" /></>
    case 'audit': return <>
      <rect x="8" y="6" width="16" height="16" rx="4" opacity=".2" /><Lines d="M31 10h49M31 18h30" />
      <rect x="8" y="29" width="45" height="17" rx="6" fill={accent} opacity=".14" />
      <path d="M14 34l5-2 5 2v4q0 4-5 6-5-2-5-6Z" stroke={accent} strokeWidth="1.5" fill="none" />
      <Lines d="M30 38h16" color={accent} opacity={1} /><rect x="59" y="29" width="33" height="17" rx="6" opacity=".65" /></>
    case 'clock': return <>
      <Lines d="M9 9h40M9 16h28M24 43h35" /><circle cx="13" cy="43" r="5" opacity=".5" />
      <path d="M8 29h42" stroke="var(--dsw-alias-state-warn-primary)" strokeWidth="3" /><path d="M50 29h42" stroke={accent} strokeWidth="3" />
      <rect x="37" y="23" width="26" height="12" rx="6" fill={surface} stroke={accent} strokeWidth="1.7" />
      <path d="M43 29h5m4 0h5" stroke={accent} strokeWidth="2.5" /></>
    case 'resonance': return <>
      <rect x="9" y="5" width="38" height="44" rx="3" stroke="currentColor" strokeOpacity=".42" fill="none" />
      <Lines d="M16 13h18M16 22h23M16 30h21M16 38h15" />
      <rect x="14" y="18" width="28" height="8" rx="2" fill={accent} opacity=".35" />
      <path d="M42 22C56 22 50 13 62 13M42 22C56 22 50 38 62 38" stroke={accent} strokeWidth="1.6" fill="none" />
      {[5,30].map(y => <g key={y} transform={`translate(62 ${y})`}><rect width="30" height="18" rx="4" fill={accent} opacity=".14" />
        <Lines d="M6 6h17M6 12h11" color={accent} opacity={.9} /></g>)}</>
    default: return null
  }
}

// The label already describes the feature. Illustrations add no focus stop or user data.
export function Example({ leaf, pref }: { leaf: Leaf; pref: (key: PrefKey) => PrefValue | undefined }) {
  const art = sessionArt(leaf, pref) ?? chatArt(leaf) ?? toolArt(leaf)
  return art && <svg data-atlas-example={leaf} viewBox="0 0 100 54" fill="currentColor" aria-hidden="true" focusable="false">{art}</svg>
}
