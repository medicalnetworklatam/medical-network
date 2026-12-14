import { COLORS } from '../theme.ts'

/** The mouse pointer: an arrow whose tip is at (x, y), a little smaller
    while pressed, and a ring that grows from the tip when it clicks
    (ripple goes from 0 to 1; below 0 or above 1 there is no ring) */
export function Pointer({ x, y, opacity, pressed, ripple }: {
  x: number; y: number; opacity: number; pressed: number; ripple: number
}) {
  const scale = 1 - 0.12 * pressed
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, opacity, pointerEvents: 'none' }}>
      {ripple >= 0 && ripple <= 1 && (
        <div
          style={{
            position: 'absolute', left: x, top: y, width: 90, height: 90, borderRadius: '50%',
            border: `5px solid ${COLORS.mint}`, transform: `translate(-50%, -50%) scale(${0.2 + ripple * 0.9})`,
            opacity: 1 - ripple,
          }}
        />
      )}
      <svg
        width={44} height={56} viewBox="0 0 22 28"
        style={{ position: 'absolute', left: x - 3, top: y - 2, transform: `scale(${scale})`, transformOrigin: '3px 2px', filter: 'drop-shadow(0 4px 6px rgb(0 0 0 / .35))' }}
      >
        <path d="M2 1.5 L2 22 L7.2 17.2 L10.6 25.2 L14.2 23.7 L10.9 15.9 L18 15.9 Z" fill={COLORS.white} stroke={COLORS.black} strokeWidth={1.6} strokeLinejoin="round" />
      </svg>
    </div>
  )
}
