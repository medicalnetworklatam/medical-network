import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'

/*
  Two things /video changes outside itself while it is open, and takes
  back when it is left. (The home page's colours, font and header padding
  come from usePageChrome in src/pages/home/callBar.ts, used unchanged.)

  - useNoIndex: <meta name="robots" content="noindex"> in <head>, so
    search engines leave this draft out. public/_headers also sends
    "X-Robots-Tag: noindex" for /video (DECISIONS.md, 11 Dec 2026); this
    tag covers the page when it is reached without a reload too.

  - useVslCallBar: whether the phone's bottom bar with the Calendly button
    shows (below 768px, like the home page's). It shows once the top
    section (the video and its Calendly button) has scrolled away above
    the screen, and hides while the price section or the final call, which
    have their own buttons, are on screen. The same logic as the home
    page's useCallBar, with two sections to hide for instead of one; that
    file stays as it is.
*/

export function useNoIndex(): void {
  useLayoutEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])
}

export function useVslCallBar(
  topRef: RefObject<HTMLElement | null>,
  priceRef: RefObject<HTMLElement | null>,
  finalRef: RefObject<HTMLElement | null>,
  barRef: RefObject<HTMLElement | null>,
): boolean {
  const [topGone, setTopGone] = useState(false)
  const [priceOnScreen, setPriceOnScreen] = useState(false)
  const [finalOnScreen, setFinalOnScreen] = useState(false)

  useEffect(() => {
    const top = topRef.current
    const price = priceRef.current
    const final = finalRef.current
    if (!top || !price || !final || !('IntersectionObserver' in window)) return
    const topIo = new IntersectionObserver(([e]) => {
      // gone = not on screen any more, and above it (not below)
      setTopGone(!e.isIntersecting && e.boundingClientRect.top < 0)
    })
    const priceIo = new IntersectionObserver(([e]) => setPriceOnScreen(e.isIntersecting))
    const finalIo = new IntersectionObserver(([e]) => setFinalOnScreen(e.isIntersecting))
    topIo.observe(top)
    priceIo.observe(price)
    finalIo.observe(final)
    return () => {
      topIo.disconnect()
      priceIo.disconnect()
      finalIo.disconnect()
    }
  }, [topRef, priceRef, finalRef])

  // Phones: room at the bottom for the bar when scrolling to a focused link
  useLayoutEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const html = document.documentElement
    const phone = matchMedia('(max-width: 767px)')
    const update = () => {
      // the bar keeps its size while hidden (only its visibility changes)
      html.style.scrollPaddingBottom = phone.matches ? bar.offsetHeight + 'px' : ''
    }
    update()
    phone.addEventListener('change', update)
    window.addEventListener('resize', update)
    return () => {
      phone.removeEventListener('change', update)
      window.removeEventListener('resize', update)
      html.style.removeProperty('scroll-padding-bottom')
    }
  }, [barRef])

  return topGone && !priceOnScreen && !finalOnScreen
}
