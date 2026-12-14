import { COLORS, FONT } from '../theme.ts'

/** The MNL wordmark, as text: "MNL" with a mint bar, and the full name.
    `size` is the height of the letters "MNL" in pixels. */
export function Wordmark({ size, subtitle = 'Medical Network LATAM' }: { size: number; subtitle?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'stretch', gap: size * 0.28, fontFamily: FONT, color: COLORS.cream }}>
      <span style={{ width: Math.max(4, size * 0.09), background: COLORS.mint, borderRadius: 2 }} />
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <span style={{ fontSize: size, fontWeight: 700, lineHeight: 0.95, letterSpacing: '-0.01em' }}>MNL</span>
        {subtitle && (
          <span style={{ fontSize: size * 0.3, fontWeight: 500, lineHeight: 1.3, marginTop: size * 0.12, opacity: 0.85, whiteSpace: 'nowrap' }}>
            {subtitle}
          </span>
        )}
      </div>
    </div>
  )
}
