import {
  cloneElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import type { FocusEvent, ReactElement } from 'react'
import { createPortal } from 'react-dom'

export const INTENT_DRAG_STATE_EVENT = 'intent:drag-state'

interface TooltipProps {
  label: string
  children: ReactElement<{ 'aria-describedby'?: string }>
}

interface TooltipPosition {
  readonly left: number
  readonly top: number
}

const TOOLTIP_WIDTH = 264
const VIEWPORT_GAP = 8

export function Tooltip({ label, children }: TooltipProps) {
  const tooltipId = useId()
  const anchor = useRef<HTMLSpanElement>(null)
  const tooltip = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [visible, setVisible] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [position, setPosition] = useState<TooltipPosition>({ left: 8, top: 8 })

  const anchorBounds = useCallback((): DOMRect | undefined => {
    return anchor.current?.firstElementChild?.getBoundingClientRect()
  }, [])

  const updatePosition = useCallback(() => {
    const bounds = anchorBounds()
    if (!bounds) return
    const width = Math.min(TOOLTIP_WIDTH, window.innerWidth - VIEWPORT_GAP * 2)
    const left = Math.max(
      VIEWPORT_GAP,
      Math.min(
        window.innerWidth - width - VIEWPORT_GAP,
        bounds.left + bounds.width / 2 - width / 2,
      ),
    )
    const estimatedHeight = tooltip.current?.offsetHeight ?? 48
    const below =
      bounds.bottom + estimatedHeight + 8 <= window.innerHeight - VIEWPORT_GAP
    setPosition({
      left,
      top: below
        ? bounds.bottom + 8
        : Math.max(VIEWPORT_GAP, bounds.top - estimatedHeight - 8),
    })
  }, [anchorBounds])

  const dismiss = useCallback(() => {
    if (timer.current !== undefined) clearTimeout(timer.current)
    timer.current = undefined
    setVisible(false)
  }, [])

  const schedule = useCallback(() => {
    dismiss()
    if (dragging) return
    timer.current = setTimeout(() => {
      updatePosition()
      setVisible(true)
      timer.current = undefined
    }, 300)
  }, [dismiss, dragging, updatePosition])

  useEffect(() => {
    function onDragState(event: Event) {
      if (!(event instanceof CustomEvent)) return
      const active = event.detail === true
      setDragging(active)
      if (active) dismiss()
    }
    window.addEventListener(INTENT_DRAG_STATE_EVENT, onDragState)
    return () => {
      window.removeEventListener(INTENT_DRAG_STATE_EVENT, onDragState)
      if (timer.current !== undefined) clearTimeout(timer.current)
    }
  }, [dismiss])

  useEffect(() => {
    if (!visible) return
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [updatePosition, visible])

  function onBlur(event: FocusEvent<HTMLSpanElement>) {
    if (
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    )
      return
    dismiss()
  }

  const describedBy = children.props['aria-describedby']
  const trigger = cloneElement(children, {
    'aria-describedby': [describedBy, tooltipId].filter(Boolean).join(' '),
  })

  return (
    <>
      <span
        ref={anchor}
        className="intent-tooltip-anchor"
        onPointerEnter={schedule}
        onPointerLeave={dismiss}
        onFocusCapture={schedule}
        onBlurCapture={onBlur}
      >
        {trigger}
      </span>
      <span id={tooltipId} className="intent-visually-hidden">
        {label}
      </span>
      {visible &&
        createPortal(
          <div
            id={`${tooltipId}-visible`}
            aria-hidden="true"
            ref={tooltip}
            role="tooltip"
            className="intent-tooltip"
            style={{ left: position.left, top: position.top }}
          >
            {label}
          </div>,
          document.body,
        )}
    </>
  )
}
