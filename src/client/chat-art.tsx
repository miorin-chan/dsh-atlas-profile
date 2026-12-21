import type { ReactNode } from 'react'
import type { Leaf } from '../lib/scenes.js'

const accent = 'var(--ap-accent)'
const surface = 'var(--dsw-alias-bg-base)'

function lines(d: string, opacity = .4, stroke = 'currentColor') {
  return <path d={d} fill="none" stroke={stroke} opacity={opacity} strokeWidth="3.5" strokeLinecap="round" />
}

function icon(d: string, stroke = accent) {
  return <path d={d} fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
}

function Composer({ children, queued = false }: { children: ReactNode; queued?: boolean }) {
  return <g>
    <rect x="6" y="28" width="88" height="21" rx="8" fill={surface} stroke="currentColor" strokeOpacity=".35" />
    {children}
    <circle cx="83" cy="38.5" r="8" fill={queued ? accent : 'currentColor'} opacity={queued ? 1 : .4} />
    {icon(queued ? 'M83 38v-4m-3 3 3-3 3 3m-7 3.5h8m-6 3h4' : 'M83 42v-7m-3 3 3-3 3 3', surface)}
  </g>
}

export function chatArt(leaf: Leaf) {
  switch (leaf) {
    case 'mobileFocus': return <>
      <rect x="50" y="5" width="44" height="10" rx="5" fill={accent} opacity=".16" />
      {lines('M9 21h42')}
      <Composer>
        {lines('M15 38.5h21', .25)}
        <circle cx="49" cy="36" r="9" fill={accent} opacity=".14" />
        <circle cx="49" cy="36" r="5" fill="none" stroke={accent} strokeWidth="1.5" />
        <path d="M49 36l4 13 3-4 5 4 2-2-5-5 5-2z" fill={accent} stroke={surface} strokeLinejoin="round" />
      </Composer>
    </>
    case 'queue': return <>
      <rect x="11" y="6" width="78" height="26" rx="6" opacity=".1" />
      {icon('M17 13h9v6h-5l-3 3v-3h-1z')}
      {lines('M33 16h31')}
      {icon('M79 20v-8m-4 4 4-4 4 4', 'currentColor')}
      <Composer queued>{lines('M15 38.5h36', .65)}</Composer>
    </>
    case 'nextActions': return <>
      {lines('M9 7h76M9 14h46')}
      <rect x="6" y="21" width="88" height="28" rx="6" fill={surface} stroke="currentColor" strokeOpacity=".3" />
      <path d="M16 24q1 4 5 5-4 1-5 5-1-4-5-5 4-1 5-5" fill={accent} />
      {lines('M26 29h40', .55)}
      {[12, 39, 66].map((x, i) => <g key={x} transform={`translate(${x} 36)`}>
        <rect width="22" height="9" rx="4.5" fill={accent} opacity={i ? .12 : 1} />
        {lines('M6 4.5h10', i ? .65 : 1, i ? accent : surface)}
      </g>)}
    </>
    case 'translate': return <>
      <rect x="9" y="5" width="84" height="13" rx="6" opacity=".12" />
      {lines('M17 11.5h21m8 0h12m8 0h16', .55)}
      {icon('M78 22h13l-3-3m3 8H78l3 3')}
      <rect x="21" y="32" width="72" height="17" rx="5" fill={surface} stroke={accent} strokeOpacity=".55" />
      {lines('M28 37h56M28 44h37', .8, accent)}
    </>
    case 'notes': return <>
      {lines('M9 7h22', .7)}
      <rect x="60" y="4" width="34" height="7" rx="3.5" opacity=".12" />
      <rect x="74" y="4" width="20" height="7" rx="3.5" fill={accent} opacity=".75" />
      <rect x="6" y="15" width="88" height="13" rx="4" fill={surface} stroke="currentColor" strokeOpacity=".35" />
      {lines('M12 21.5h25', .26)}
      {icon('M87 19v4h-8m2.5-2.5L79 23l2.5 2.5')}
      {[35, 45].map((y, i) => <g key={y} transform={`translate(9 ${y})`}>
        {icon('M3 3H0v-6h7v2M5 4l4-4')}
        {lines(`M15 0h${i ? 31 : 42}`, .55)}
        {lines('M71 0h11', .26)}
      </g>)}
    </>
    case 'caesura': return <>
      {lines('M9 7h44M9 14h25')}
      <rect x="40" y="16" width="54" height="17" rx="6" fill={accent} opacity=".15" />
      {lines('M47 21h39M47 28h25', .75, accent)}
      <rect x="6" y="37" width="88" height="12" rx="6" fill={surface} stroke="currentColor" strokeOpacity=".3" />
      {lines('M13 43h28', .23)}
      {icon('M85 39l3 3-3 2 3 3q-5-2-4 1')}
    </>
    case 'mention': return <>
      {lines('M9 6h66M9 13h42')}
      <path d="M9 18h5v4l-3 3H9l2-3H9zm8 0h5v4l-3 3h-2l2-3h-2z" fill={accent} />
      <Composer>
        <rect x="11" y="32" width="51" height="13" rx="5" fill={accent} opacity=".14" />
        {icon('M16 35h9v6h-5l-3 2v-2h-1z')}
        {lines('M31 38.5h24', .85, accent)}
        {icon('M66 35v7')}
      </Composer>
    </>
    case 'distill': return <>
      <rect x="6" y="5" width="35" height="44" rx="5" fill={surface} stroke="currentColor" strokeOpacity=".32" />
      {[8, 29].map(y => <g key={y} transform={`translate(12 ${y})`}>
        <rect x="7" width="17" height="6" rx="3" opacity=".23" />
        {lines('M0 10h22M0 16h12')}
      </g>)}
      {icon('M46 27h10m-4-4 4 4-4 4')}
      <rect x="61" y="10" width="33" height="34" rx="5" fill={accent} opacity=".12" />
      {lines('M68 17h12M68 26h19M68 34h15', .85, accent)}
    </>
    case 'rewind': return <>
      <rect x="39" y="6" width="55" height="14" rx="7" fill={accent} opacity=".15" />
      {lines('M47 13h38', .75, accent)}
      {icon('M33 13H20q-9 0-9 9v2m-5-5 5 5 5-5')}
      <Composer>
        {lines('M15 38.5h38', .75, accent)}
        {icon('M58 34v9')}
      </Composer>
    </>
    case 'preview': return <>
      <rect x="5" y="5" width="37" height="44" rx="4" opacity=".08" />
      <path d="M9 10h5l2 2h5v6H9z" fill={accent} />
      {lines('M26 15h10', .7)}
      <rect x="7" y="31" width="33" height="10" rx="3" fill={accent} opacity=".16" />
      {[25, 36, 45].map((y, i) => <g key={y} transform={`translate(13 ${y})`}>
        <circle r="2" stroke={accent} strokeWidth="1.5" fill={i === 1 ? accent : 'none'} />
        {lines(`M7 0h${i ? 12 : 16}`, i === 1 ? .9 : .4, i === 1 ? accent : 'currentColor')}
      </g>)}
      <path d="M49 5v44" stroke="currentColor" opacity=".24" />
      <path d="M56 7h6l3 3v7h-9z" fill={accent} />
      {lines('M71 13h17', .85, accent)}
      {lines('M57 23h33M57 30h24M57 37h35M57 44h17')}
    </>
    case 'atelier': return <>
      {icon('M10 9v36m0-36c0 8 12 4 12 12v12c0 8-12 4-12 12')}
      {[[10, 9], [22, 21], [10, 33], [10, 45]].map(([x, y]) =>
        <circle key={y} cx={x} cy={y} r="3" fill={y === 21 ? accent : surface} stroke={accent} strokeWidth="2" />)}
      {lines('M31 9h15M31 33h12M31 45h17')}
      {lines('M31 21h18', .85, accent)}
      <path d="M56 5v44" stroke="currentColor" opacity=".24" />
      <rect x="61" y="15" width="34" height="10" rx="3" opacity=".12" />
      <rect x="61" y="27" width="34" height="10" rx="3" fill={accent} opacity=".16" />
      {icon('M64 20h6', 'currentColor')}
      {icon('M64 32h6m-3-3v6')}
      {lines('M65 9h17M75 20h11M65 43h24')}
      {lines('M75 32h15', .8, accent)}
    </>
    case 'iceberg': return <>
      <rect x="7" y="6" width="48" height="7" rx="2" fill={accent} />
      <rect x="57" y="6" width="23" height="7" rx="2" fill={accent} opacity=".46" />
      <rect x="82" y="6" width="11" height="7" rx="2" opacity=".4" />
      <path d="M8 19h5l2 2h6v6H8z" opacity=".65" />
      {lines('M27 23h26M32 34h34M32 45h21', .55)}
      <path d="M14 30v15h7M14 34h7" stroke="currentColor" fill="none" strokeWidth="1.5" opacity=".4" />
      <circle cx="25" cy="34" r="2.5" fill={accent} />
      <circle cx="25" cy="45" r="2.5" fill={accent} opacity=".46" />
      {lines('M75 23h16M79 34h12M83 45h8', .85, accent)}
    </>
    default: return null
  }
}
