import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const stylesheet = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')

const reducedMotionMarker = '@media (prefers-reduced-motion: reduce)'

function cssBlockAfter(marker: string, startAt = 0): string {
  const markerIndex = stylesheet.indexOf(marker, startAt)
  const openBrace = stylesheet.indexOf('{', markerIndex)
  if (markerIndex < 0 || openBrace < 0) return ''

  let depth = 0
  for (let index = openBrace; index < stylesheet.length; index += 1) {
    if (stylesheet[index] === '{') depth += 1
    if (stylesheet[index] === '}') {
      depth -= 1
      if (depth === 0) return stylesheet.slice(openBrace + 1, index)
    }
  }
  return ''
}

function reducedMotionBlockContaining(selector: string): string {
  let searchAt = 0
  let found = ''
  let markerIndex = stylesheet.indexOf(reducedMotionMarker, searchAt)

  while (markerIndex >= 0) {
    const block = cssBlockAfter(reducedMotionMarker, markerIndex)
    if (block.includes(selector)) found = block
    searchAt = markerIndex + reducedMotionMarker.length
    markerIndex = stylesheet.indexOf(reducedMotionMarker, searchAt)
  }

  return found
}

const initialReducedMotionBlock = cssBlockAfter(reducedMotionMarker)
const feedbackReducedMotionBlock = reducedMotionBlockContaining('.score-float')
const overtakeReducedMotionBlock = reducedMotionBlockContaining('.track-overtake-flash')
const speedBannerRule = stylesheet.match(/\.speed-up-banner\s*\{([^}]*)\}/)?.[1] ?? ''
const lockGateRule = stylesheet.match(/\.gate-row-lock \.gate-open\s*\{([^}]*)\}/)?.[1] ?? ''
const precisionGateRule = stylesheet.match(/\.gate-row-precision \.gate-open\s*\{([^}]*)\}/)?.[1] ?? ''

describe('reduced-motion feedback styles', () => {
  it('does not shorten score, impact, or speed-up feedback to an instant', () => {
    expect(initialReducedMotionBlock).not.toMatch(/\.score-float|\.arena-impact|\.speed-up-banner/)
  })

  it('hides superseded lane feedback only in reduced motion', () => {
    expect(feedbackReducedMotionBlock).toContain('.score-float[data-superseded] { display: none; }')
  })

  it('holds feedback visibly with opacity-only animations', () => {
    const feedbackKeyframes = cssBlockAfter('@keyframes reduced-feedback-hold')
    const impactKeyframes = cssBlockAfter('@keyframes reduced-impact-hold')

    expect(feedbackReducedMotionBlock).toMatch(/\.score-float\s*\{\s*animation:\s*reduced-feedback-hold\s+1\.4s\s+linear\s+forwards\s*!important;/)
    expect(feedbackReducedMotionBlock).toMatch(/\.arena-impact\s*\{\s*animation:\s*reduced-impact-hold\s+\.6s\s+linear\s+forwards\s*!important;/)
    expect(feedbackReducedMotionBlock).toMatch(/\.speed-up-banner\s*\{\s*animation:\s*reduced-feedback-hold\s+1\.25s\s+linear\s+forwards\s*!important;/)
    expect(feedbackKeyframes).toContain('0%, 92% { opacity: 1; }')
    expect(impactKeyframes).toContain('0%, 92% { opacity: .55; }')
    expect(feedbackKeyframes).not.toMatch(/transform\s*:/)
    expect(impactKeyframes).not.toMatch(/transform\s*:/)
    expect(feedbackReducedMotionBlock).toMatch(/\.speed-up-banner\s*\{[^}]*transform:\s*translateX\(-50%\);/)
  })

  it('keeps the finish celebration static and briefly visible with reduced motion', () => {
    const finishReducedMotionBlock = reducedMotionBlockContaining('.arena-impact.impact-finish')

    expect(finishReducedMotionBlock).toMatch(/\.arena-impact\.impact-finish\s*\{\s*animation:\s*reduced-feedback-hold\s+1\.4s\s+linear\s+forwards\s*!important;/)
    expect(finishReducedMotionBlock).toMatch(/\.impact-finish::before\s*\{[^}]*transform:\s*none;/)
    expect(finishReducedMotionBlock).toMatch(/\.impact-finish::before\s*\{\s*animation:\s*reduced-feedback-hold\s+1\.4s\s+linear\s+forwards\s*!important;/)
  })

  it('keeps overtake feedback static and visible briefly with reduced motion', () => {
    expect(overtakeReducedMotionBlock).toMatch(/\.track-overtake-flash\s*\{\s*animation:\s*reduced-feedback-hold\s+\.85s\s+linear\s+forwards\s*!important;/)
    expect(cssBlockAfter('@keyframes reduced-feedback-hold')).toMatch(/0%, 92% \{ opacity: 1; \}/)
    expect(cssBlockAfter('@keyframes reduced-feedback-hold')).not.toMatch(/transform\s*:/)
  })

  it('positions speed-up announcements as overlays instead of track content', () => {
    expect(speedBannerRule).toMatch(/position:\s*absolute;/)
    expect(speedBannerRule).toMatch(/pointer-events:\s*none;/)
  })
})

describe('physical gate shapes', () => {
  it('distinguishes Lock and Precision gates by silhouette as well as color', () => {
    const lockShape = lockGateRule.match(/clip-path:\s*(polygon\([^;]+\));/)?.[1]
    const precisionShape = precisionGateRule.match(/clip-path:\s*(polygon\([^;]+\));/)?.[1]

    expect(lockShape).toBeTruthy()
    expect(precisionShape).toBeTruthy()
    expect(lockShape).not.toBe(precisionShape)
    expect(lockGateRule).toContain('border-color: #c49aff;')
    expect(precisionGateRule).toContain('border-color: #ffe16b;')
  })
})