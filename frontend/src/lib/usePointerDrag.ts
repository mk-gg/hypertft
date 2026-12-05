import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

export type DragPayload = { kind: 'unit'; key: string } | { kind: 'hex'; from: number }
export type DragState = { payload: DragPayload; key: string; x: number; y: number; over: number | null }

const LONG_PRESS_MS = 220
const MOUSE_SLOP = 5
const TOUCH_SLOP = 8

function hexAt(x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-hex]')
  return el ? Number(el.dataset.hex) : null
}

/**
 * Drag and drop on pointer events, so it works with touch as well as a mouse
 * (HTML5 drag and drop doesn't fire on touch screens).
 *
 * Mouse: drag starts after a few pixels of movement. Touch and pen: drag
 * starts after a short long-press, so a normal swipe still scrolls the page
 * and a tap is still a tap. Drop targets are elements with `data-hex`.
 */
type HoldHandlers = {
  /** Touch press-and-hold without moving (e.g. open a detail card). */
  onHold?: (key: string, el: Element) => void
  /** The hold turned into a drag. */
  onHoldDrag?: () => void
}

export function usePointerDrag(onDrop: (payload: DragPayload, hex: number | null) => void, hold: HoldHandlers = {}) {
  const [drag, setDrag] = useState<DragState | null>(null)
  const suppress = useRef(false)
  const dropRef = useRef(onDrop)
  const holdRef = useRef(hold)
  const cleanupRef = useRef<(() => void) | null>(null)
  useEffect(() => { dropRef.current = onDrop; holdRef.current = hold })
  useEffect(() => () => cleanupRef.current?.(), [])

  const begin = useCallback((e: ReactPointerEvent, payload: DragPayload, key: string) => {
    if (e.button !== 0) return
    cleanupRef.current?.()
    const id = e.pointerId
    const sx = e.clientX
    const sy = e.clientY
    const touch = e.pointerType !== 'mouse'
    const el = e.currentTarget as Element
    let active = false
    let held = false

    const activate = (x: number, y: number) => {
      active = true
      setDrag({ payload, key, x, y, over: hexAt(x, y) })
    }
    // Touch: holding still opens details; moving after the hold starts a drag.
    const timer = touch
      ? window.setTimeout(() => {
          held = true
          navigator.vibrate?.(8)
          if (holdRef.current.onHold) holdRef.current.onHold(key, el)
          else activate(sx, sy)
        }, LONG_PRESS_MS)
      : undefined

    // Once a touch drag is live, stop the page from scrolling under it.
    const blockScroll = (ev: TouchEvent) => { if (active) ev.preventDefault() }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return
      if (!active) {
        const dist = Math.hypot(ev.clientX - sx, ev.clientY - sy)
        if (touch) {
          if (!held) { if (dist > TOUCH_SLOP) cleanup() } // it's a scroll
          else if (dist > TOUCH_SLOP) { holdRef.current.onHoldDrag?.(); activate(ev.clientX, ev.clientY) }
        }
        else if (dist > MOUSE_SLOP) activate(ev.clientX, ev.clientY)
        return
      }
      const x = ev.clientX
      const y = ev.clientY
      setDrag((d) => d && { ...d, x, y, over: hexAt(x, y) })
    }
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return
      if (active) {
        // The click that follows a drag must not also count as a tap.
        suppress.current = true
        window.setTimeout(() => (suppress.current = false), 80)
        dropRef.current(payload, hexAt(ev.clientX, ev.clientY))
      } else if (held) {
        suppress.current = true
        window.setTimeout(() => (suppress.current = false), 400)
      }
      cleanup()
    }
    const cancel = (ev: PointerEvent) => { if (ev.pointerId === id) cleanup() }
    const key_ = (ev: KeyboardEvent) => { if (ev.key === 'Escape') cleanup() }

    function cleanup() {
      window.clearTimeout(timer)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('touchmove', blockScroll)
      window.removeEventListener('keydown', key_)
      cleanupRef.current = null
      active = false
      setDrag(null)
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('touchmove', blockScroll, { passive: false })
    window.addEventListener('keydown', key_)
    cleanupRef.current = cleanup
  }, [])

  const wasDrag = useCallback(() => suppress.current, [])
  return { drag, begin, wasDrag }
}
