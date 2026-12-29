import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { addTrack } from '@ian/music-core'
import { createDemoProject } from '../demoProject'
import { ArrangementWorkspace } from './ArrangementWorkspace'

describe('ArrangementWorkspace', () => {
  it('renders deterministic track and region snapshots on the aligned timeline grid', () => {
    const project = createDemoProject()
    const markup = renderToString(
      createElement(ArrangementWorkspace, { project }),
    )

    expect(createDemoProject()).toEqual(project)
    expect(markup).toContain('Drums')
    expect(markup).toContain('Harmony')
    expect(markup).toContain('Lead')
    expect(markup).toContain('data-region-id="region-theme"')
    expect(markup).toContain('data-region-id="region-answer"')
    expect(markup).toContain('style="left:0;right:2112px"')
    expect(markup).toContain('style="left:704px;right:1760px"')
    expect(markup).toContain('--beat-width:88px')
    expect(markup).toContain('--bar-width:352px')
    expect(markup).toContain('step="any"')
  })

  it('keeps each header beside its lane with enough tracks to require vertical scrolling', () => {
    let project = createDemoProject()
    for (let index = 0; index < 16; index += 1) {
      project = addTrack(project, {
        id: `track-extra-${index}`,
        name: `Extra ${index + 1}`,
        regions: [],
      })
    }
    const markup = renderToString(
      createElement(ArrangementWorkspace, { project }),
    )

    const headerIndex = markup.indexOf(
      'class="track-header" data-track-id="track-extra-15"',
    )
    const laneIndex = markup.indexOf(
      'class="arrangement-lane" data-track-id="track-extra-15"',
    )

    expect(headerIndex).toBeGreaterThanOrEqual(0)
    expect(laneIndex).toBeGreaterThan(headerIndex)
  })
})
