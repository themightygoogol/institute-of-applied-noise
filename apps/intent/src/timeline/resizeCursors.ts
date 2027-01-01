function cursorData(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 12 12, ew-resize`
}

const leftBrace =
  'M15 3 C9 3 12 8 8 12 C12 16 9 21 15 21 M7 12 H2 M5 9 L2 12 L5 15'
const rightBrace =
  'M9 3 C15 3 12 8 16 12 C12 16 15 21 9 21 M17 12 H22 M19 9 L22 12 L19 15'

function svgCursor(path: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="${path}" fill="none" stroke="#171613" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="#f3e5cc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}

export const RESIZE_START_CURSOR = cursorData(svgCursor(leftBrace))
export const RESIZE_END_CURSOR = cursorData(svgCursor(rightBrace))
