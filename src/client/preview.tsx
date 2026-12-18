import { RIGHT, type Settings } from '../lib/choices.js'
import type { Translate } from './messages.js'

const accent = 'var(--ap-accent)'
const surface = 'var(--dsw-alias-bg-base)'

function Sidebar({ settings, width }: { settings: Settings; width: number }) {
  const rail = settings.collapsed
  const hidden = settings.filter && settings.hide
  const rows = hidden ? 0 : settings.filter ? 2 : 4
  return <g>
    <rect width={width} height="88" fill="currentColor" opacity=".07" />
    <path d={`M${width} 0v88`} stroke="currentColor" opacity=".16" />
    <rect x="5" y="5" width="6" height="6" rx="1.5" fill="none" stroke="currentColor" />
    <path d="M7.5 5.5v5" stroke="currentColor" />
    {settings.quick && <g transform={rail ? 'translate(8 74)' : 'translate(38 8)'} stroke={accent} fill="none" strokeWidth="1.25">
      <circle r="2.4" /><path d="M1.9 1.9l2 2" />
    </g>}
    {rail ? <>
      {settings.counts && <g fill={accent}><circle cx="8" cy="20" r="2.5" /><circle cx="8" cy="28" r="2.5" opacity=".55" /></g>}
      {[40, 51, 62].map(y => <rect key={y} x="5" y={y} width="6" height="5" rx="1.6" opacity=".46" />)}
    </> : <>
      <rect x="15" y="6" width="18" height="4" rx="2" opacity=".48" />
      {settings.watched && <path d="M6 19h30" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />}
      <g transform={`translate(0 ${settings.watched ? 27 : 18})`}>
        {Array.from({ length: rows }, (_, i) => <g key={i} transform={`translate(0 ${i * 8})`}>
          <circle cx="7" cy="2" r="1.7" fill={i === 0 ? accent : 'currentColor'} opacity={i === 0 ? 1 : .46} />
          <rect x="12" y=".5" width={i % 2 ? 17 : 22} height="3" rx="1.5" opacity=".4" />
          {settings.subtitle && <rect x="12" y="4.5" width="12" height="1.5" rx=".75" fill={accent} opacity=".65" />}
          {settings.draft && i === 1 && <path d="M32 4l4-4" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />}
        </g>)}
      </g>
      {settings.tree && <g fill={accent}>
        <path d="M5 60h3l1 1h3v5H5z" /><path d="M16 63h17M10 70h17" stroke={accent} strokeWidth="2.5" strokeLinecap="round" opacity=".7" />
      </g>}
      {settings.jobs && <g fill={accent}><circle cx="7" cy="80" r="2" /><rect x="12" y="78.5" width="18" height="3" rx="1.5" /></g>}
    </>}
  </g>
}

function Chat({ x, width }: { x: number; width: number }) {
  const length = width - 22
  return <g transform={`translate(${x + 11} 0)`}>
    <rect y="6" width={length * .42} height="4" rx="2" opacity=".4" />
    <rect y="20" x={length * .47} width={length * .53} height="12" rx="5" fill={accent} opacity=".18" />
    {[.9, 1, .6].map((n, i) => <rect key={i} y={40 + i * 7} width={length * n} height="3" rx="1.5" opacity=".3" />)}
    <rect y="66" width={length} height="15" rx="6" stroke="currentColor" fill="none" opacity=".4" />
    <circle cx={length - 8} cy="73.5" r="4" fill={accent} />
    <path d={`M${length - 8} 75.5v-4m-1.8 1.8 1.8-1.8 1.8 1.8`} stroke={surface} fill="none" strokeLinecap="round" />
  </g>
}

function WindowPreview({ settings, open, t }: { settings: Settings; open: boolean; t: Translate }) {
  const reopened = open && settings.tree && settings.collapsed && settings.right === 'left-sidebar'
  const left = open && settings.right === 'fullscreen' ? 0 : settings.collapsed && !reopened ? 16 : 45
  const page = !open ? 0 : settings.right === 'split' ? 74 : 200 - left
  const caption = reopened ? 'fileView' : open ? 'open' : 'start'
  const layout = open ? RIGHT[settings.right] : settings.collapsed ? 'collapsed' : 'browse'
  return <figure data-atlas-preview={open ? 'open' : 'start'} data-mode={open ? settings.right : settings.collapsed ? 'compact' : 'browse'}
    aria-label={`${t(caption)} · ${t(layout)}`}>
    <svg viewBox="0 0 200 88" fill="currentColor" aria-hidden="true">
      <rect width="200" height="88" fill={surface} />
      {left > 0 && <Sidebar settings={reopened ? { ...settings, collapsed: false } : settings} width={left} />}
      {page + left < 200 && <Chat x={left} width={200 - page - left} />}
      {open && <g transform={`translate(${200 - page} 0)`}>
        <rect fill={accent} width={page} height="88" opacity=".07" />
        <path d="M0 0v88" stroke={accent} opacity=".3" />
        <path d="M8 4h4l2 2v5H8z" fill={accent} />
        <rect fill={accent} x="17" y="6" width="22" height="3" rx="1.5" opacity=".7" />
        <path d={`M0 15h${page}`} stroke={accent} opacity=".25" />
        <rect x="10" y="24" width={(page - 20) * .58} height="5" rx="2" fill={accent} opacity=".8" />
        {[.96, .88, 1, .61, .8, .93].map((n, i) => <rect key={i} x="10" y={36 + i * 7} width={(page - 20) * n} height="3" rx="1.5" opacity=".34" />)}
      </g>}
    </svg>
    <figcaption>{t(caption)}</figcaption>
  </figure>
}

export function Preview({ settings, t, layoutStatus }: { settings: Settings; t: Translate; layoutStatus: string | undefined }) {
  return <div className="ap-diagrams" role="group" aria-label={t('preview')}>
    <WindowPreview settings={settings} open={false} t={t} />
    {layoutStatus ? <p>{t('layout')} · {layoutStatus}</p> : <WindowPreview settings={settings} open t={t} />}
  </div>
}
