/** DSH has no icons for devices and operating systems. Atlas Universe keeps an identical copy of this file. */

import type { ReactNode } from 'react'
import type { Platform } from '../lib/platform.js'

// Same 24-unit grid and optical size, drawn in the color of the surrounding text.
const GLYPHS: Readonly<Record<Platform, ReactNode>> = {
  mobile: <path fillRule="evenodd" d="M8 1.5h8A2.5 2.5 0 0 1 18.5 4v16a2.5 2.5 0 0 1-2.5 2.5H8A2.5 2.5 0 0 1 5.5 20V4A2.5 2.5 0 0 1 8 1.5Zm0 2a.5.5 0 0 0-.5.5v16a.5.5 0 0 0 .5.5h8a.5.5 0 0 0 .5-.5V4a.5.5 0 0 0-.5-.5ZM10 17h4v1.75h-4Z" />,
  macos: <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />,
  windows: <path d="M2 2h9.5v9.5H2ZM12.5 2H22v9.5h-9.5ZM2 12.5h9.5V22H2ZM12.5 12.5H22V22h-9.5Z" />,
  linux: <path fillRule="evenodd" d="M12 .5c-2.9 0-4.6 2.1-4.6 5 0 1.5.1 2.6-.4 3.7-.7 1.5-2.5 3.6-3 6-.2 1-.2 1.9 0 2.6-1 .6-2.2 1.5-2.2 2.7 0 1.6 3 3 5.2 3 1.4 0 2.3-.7 2.7-1.5h4.6c.4.8 1.3 1.5 2.7 1.5 2.2 0 5.2-1.4 5.2-3 0-1.2-1.2-2.1-2.2-2.7.2-.7.2-1.6 0-2.6-.5-2.4-2.3-4.5-3-6-.5-1.1-.4-2.2-.4-3.7 0-2.9-1.7-5-4.6-5ZM10.2 4.7a1 1.3 0 1 1 0 2.6 1 1.3 0 0 1 0-2.6Zm3.6 0a1 1.3 0 1 1 0 2.6 1 1.3 0 0 1 0-2.6ZM12 7.6l2.3 1.2L12 10.4 9.7 8.8ZM12 11.6c2.5 0 4.3 2.5 4.3 5.2 0 1.3-.4 2.4-1 3.2H8.7c-.6-.8-1-1.9-1-3.2 0-2.7 1.8-5.2 4.3-5.2Z" />,
}

export function PlatformIcon({ platform, size }: { platform: Platform; size: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">{GLYPHS[platform]}</svg>
}
