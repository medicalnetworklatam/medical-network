import type { ReactNode } from 'react'
import { WINDOW } from '../layout.ts'
import { COLORS, FONT } from '../theme.ts'

/** A simple browser window, drawn in code: a bar with three dots and the
    address, and the page area (1440 × 900) for the screenshots */
export function BrowserWindow({ address, children, translateY = 0, opacity = 1 }: {
  address: string; children: ReactNode; translateY?: number; opacity?: number
}) {
  return (
    <div
      style={{
        position: 'absolute', left: WINDOW.x, top: WINDOW.y, width: WINDOW.width,
        height: WINDOW.barHeight + WINDOW.height, borderRadius: 16, overflow: 'hidden',
        background: COLORS.cream, boxShadow: '0 24px 60px -12px rgb(0 0 0 / .6)',
        transform: `translateY(${translateY}px)`, opacity,
      }}
    >
      <div
        style={{
          height: WINDOW.barHeight, background: '#e7e1d0', display: 'flex', alignItems: 'center',
          gap: 18, padding: '0 18px', borderBottom: '1px solid rgb(17 59 64 / .14)',
        }}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          {[0, 1, 2].map((k) => (
            <span key={k} style={{ width: 13, height: 13, borderRadius: '50%', background: COLORS.muted, opacity: 0.55 }} />
          ))}
        </div>
        <div
          style={{
            flex: 1, maxWidth: 760, margin: '0 auto', height: 30, borderRadius: 999, background: COLORS.white,
            display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', fontFamily: FONT, fontSize: 17,
            color: COLORS.teal,
          }}
        >
          <svg width={13} height={15} viewBox="0 0 13 15" aria-hidden="true">
            <rect x={1} y={6} width={11} height={8} rx={2} fill={COLORS.muted} />
            <path d="M3.5 6V4.2a3 3 0 0 1 6 0V6" fill="none" stroke={COLORS.muted} strokeWidth={1.6} />
          </svg>
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{address}</span>
        </div>
        <div style={{ width: 75 }} />
      </div>
      <div style={{ position: 'relative', width: WINDOW.width, height: WINDOW.height, overflow: 'hidden' }}>
        {children}
      </div>
    </div>
  )
}
