import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Tooltip } from './Tooltip'

describe('Tooltip', () => {
  it('provides an accessible description without a native title attribute', () => {
    const markup = renderToString(
      createElement(Tooltip, {
        label: 'Additional control information',
        children: createElement(
          'button',
          { type: 'button', 'aria-describedby': undefined },
          'Action',
        ),
      }),
    )

    expect(markup).toContain('aria-describedby=')
    expect(markup).toContain('intent-visually-hidden')
    expect(markup).toContain('Additional control information')
    expect(markup).not.toContain('title=')
  })
})
