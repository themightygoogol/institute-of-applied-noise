import { describe, expect, it } from 'vitest'
import { addRegion, addTrack, createProject, PPQ } from '@ian/music-core'
import { createDemoProject } from '../demoProject'
import { createProjectStore } from '../state/projectStore'
import { createEditorStore } from '../state/editorStore'
import {
  commitRegionMove,
  deleteRegionSelection,
  describeTickDelta,
  duplicateRegionSelection,
  previewRegionPlacement,
  previewRegionMove,
  regionCreationInterval,
  regionResizeBoundaryAt,
  resizeRegion,
  resizeRegionBoundary,
  snapTick,
  ticksPerSnap,
} from './editing'

describe('arrangement editing calculations', () => {
  it('snaps bars by meter, beats by denominator, and note values by fixed PPQ subdivisions', () => {
    const project = {
      ...createDemoProject(),
      timeSignature: { numerator: 7, denominator: 8 },
    }

    expect(ticksPerSnap(project, 'bar')).toBe(PPQ * 3.5)
    expect(ticksPerSnap(project, 'beat')).toBe(PPQ / 2)
    expect(ticksPerSnap(project, 'eighth')).toBe(PPQ / 2)
    expect(ticksPerSnap(project, 'sixteenth')).toBe(PPQ / 4)
    expect(snapTick(project, 700, 'beat')).toBe(480)
    expect(snapTick(project, 121, 'off')).toBe(121)
    expect(
      Number.isSafeInteger(
        snapTick(
          { ...project, timeSignature: { numerator: 4, denominator: 2048 } },
          7,
          'beat',
        ),
      ),
    ).toBe(true)
    expect(describeTickDelta(project, 720)).toBe('+1 beat 240 ticks')
  })

  it('calculates forward and reverse drag-to-create intervals with a valid minimum duration', () => {
    const project = createDemoProject()

    expect(regionCreationInterval(project, PPQ * 4, PPQ * 7, 'beat')).toEqual({
      startTick: PPQ * 4,
      durationTicks: PPQ * 3,
    })
    expect(regionCreationInterval(project, PPQ * 7, PPQ * 4, 'beat')).toEqual({
      startTick: PPQ * 4,
      durationTicks: PPQ * 3,
    })
    expect(
      regionCreationInterval(project, PPQ * 4, PPQ * 4, 'sixteenth'),
    ).toEqual({
      startTick: PPQ * 4,
      durationTicks: PPQ / 4,
    })
    expect(
      Number.isSafeInteger(
        regionCreationInterval(project, 0, 0, 'off').durationTicks,
      ),
    ).toBe(true)
  })

  it('moves a multi-track selection by one delta, clamps it at zero, and preserves notes arrays', () => {
    const project = createDemoProject()
    const refs = [
      { trackId: 'track-drums', regionId: 'region-groove-b' },
      { trackId: 'track-lead', regionId: 'region-theme' },
    ]
    const notes = project.tracks[0]!.regions[1]!.notes
    const preview = previewRegionMove(project, refs, -PPQ * 5)
    const next = commitRegionMove(project, preview)

    expect(preview.deltaTicks).toBe(-PPQ * 4)
    expect(preview.destinations.map((item) => item.startTick)).toEqual([
      PPQ * 4,
      0,
    ])
    expect(next.tracks[0]!.regions[1]!.notes).toBe(notes)
    expect(next.tracks[2]!.regions[0]!.startTick).toBe(0)
    expect(project.tracks[2]!.regions[0]!.startTick).toBe(PPQ * 4)
  })

  it('previews and commits right-edge overlap trimming without changing stored notes', () => {
    const project = addRegion(createDemoProject(), 'track-drums', {
      id: 'region-tail',
      name: 'Tail',
      startTick: PPQ * 3,
      durationTicks: PPQ * 5,
      notes: [
        {
          id: 'hidden-note',
          pitch: 60,
          velocity: 0.8,
          startTick: PPQ * 7,
          durationTicks: PPQ,
        },
      ],
    })
    const tail = project.tracks[0]!.regions.find(
      (region) => region.id === 'region-tail',
    )!
    const preview = previewRegionMove(
      project,
      [{ trackId: 'track-drums', regionId: 'region-groove-b' }],
      -PPQ * 4,
    )
    const trim = preview.trims.find(
      (item) => item.reference.regionId === 'region-tail',
    )
    const next = commitRegionMove(project, preview)
    const shortened = next.tracks[0]!.regions.find(
      (region) => region.id === 'region-tail',
    )!

    expect(trim?.durationTicks).toBe(PPQ)
    expect(trim?.edge).toBe('right')
    expect(shortened.durationTicks).toBe(PPQ)
    expect(shortened.notes).toBe(tail.notes)
    expect(shortened.notes[0]?.startTick).toBe(PPQ * 7)
    expect(
      resizeRegion(
        next,
        { trackId: 'track-drums', regionId: tail.id },
        PPQ * 5,
      ).tracks[0]!.regions.find((region) => region.id === tail.id)?.notes,
    ).toBe(tail.notes)
  })

  it('trims the left boundary symmetrically while preserving note timing and stored notes', () => {
    let project = addTrack(createProject({ id: 'p', name: 'Project' }), {
      id: 'track',
      name: 'Track',
      regions: [],
    })
    project = addRegion(project, 'track', {
      id: 'stationary',
      name: 'Stationary',
      startTick: PPQ * 4,
      durationTicks: PPQ * 4,
      notes: [
        {
          id: 'note',
          pitch: 64,
          velocity: 0.8,
          startTick: PPQ * 2,
          durationTicks: PPQ,
        },
      ],
    })
    project = addRegion(project, 'track', {
      id: 'moving',
      name: 'Moving',
      startTick: 0,
      durationTicks: PPQ * 5,
      notes: [],
    })
    const stationary = project.tracks[0]!.regions[0]!
    const preview = previewRegionMove(
      project,
      [{ trackId: 'track', regionId: 'moving' }],
      0,
    )
    const trim = preview.trims[0]!
    const next = commitRegionMove(project, preview)
    const trimmed = next.tracks[0]!.regions.find(
      (region) => region.id === 'stationary',
    )!
    const originalAbsoluteNoteTick =
      stationary.startTick + stationary.notes[0]!.startTick
    const trimmedAbsoluteNoteTick =
      trimmed.startTick +
      stationary.notes[0]!.startTick -
      (trimmed.sourceOffsetTicks ?? 0)

    expect(trim.edge).toBe('left')
    expect(trim.startTick).toBe(PPQ * 5)
    expect(trim.sourceOffsetTicks).toBe(PPQ)
    expect(trimmed.durationTicks).toBe(PPQ * 3)
    expect(trimmed.notes).toBe(stationary.notes)
    expect(trimmedAbsoluteNoteTick).toBe(originalAbsoluteNoteTick)

    const movedAway = commitRegionMove(
      next,
      previewRegionMove(
        next,
        [{ trackId: 'track', regionId: 'moving' }],
        PPQ * 8,
      ),
    )
    expect(
      movedAway.tracks[0]!.regions.find((region) => region.id === 'stationary')
        ?.durationTicks,
    ).toBe(PPQ * 3)
    expect(
      movedAway.tracks[0]!.regions.find((region) => region.id === 'stationary')
        ?.notes,
    ).toBe(stationary.notes)
  })

  it('rejects full coverage and containment without changing the project', () => {
    const project = createDemoProject()
    const preview = previewRegionMove(
      project,
      [{ trackId: 'track-drums', regionId: 'region-groove-a' }],
      PPQ * 7,
    )

    expect(preview.error).toContain('full coverage')
    expect(() => commitRegionMove(project, preview)).toThrow(RangeError)
  })

  it('resizes both boundaries without changing stored notes or their absolute timing', () => {
    let project = addTrack(createProject({ id: 'p', name: 'Project' }), {
      id: 'track',
      name: 'Track',
      regions: [],
    })
    project = addRegion(project, 'track', {
      id: 'region',
      name: 'Region',
      startTick: PPQ * 10,
      durationTicks: PPQ * 4,
      sourceOffsetTicks: PPQ * 2,
      notes: [
        {
          id: 'note',
          pitch: 64,
          velocity: 0.8,
          startTick: PPQ,
          durationTicks: PPQ,
        },
      ],
    })
    const original = project.tracks[0]!.regions[0]!
    const noteAbsoluteTick =
      original.startTick +
      original.notes[0]!.startTick -
      original.sourceOffsetTicks!
    expect(
      resizeRegionBoundary(
        project,
        { trackId: 'track', regionId: 'region' },
        'left',
        original.startTick,
      ),
    ).toBe(project)
    expect(
      resizeRegionBoundary(
        project,
        { trackId: 'track', regionId: 'region' },
        'right',
        original.startTick + original.durationTicks,
      ),
    ).toBe(project)
    const leftExtended = resizeRegionBoundary(
      project,
      { trackId: 'track', regionId: 'region' },
      'left',
      PPQ * 8,
    )
    const leftRegion = leftExtended.tracks[0]!.regions[0]!
    const fartherExtended = resizeRegionBoundary(
      leftExtended,
      { trackId: 'track', regionId: 'region' },
      'left',
      PPQ * 7,
    )
    const rightShortened = resizeRegionBoundary(
      fartherExtended,
      { trackId: 'track', regionId: 'region' },
      'right',
      PPQ * 12,
    )
    const rightExtended = resizeRegionBoundary(
      rightShortened,
      { trackId: 'track', regionId: 'region' },
      'right',
      PPQ * 14,
    )

    expect(leftRegion.sourceOffsetTicks).toBe(0)
    expect(leftRegion.durationTicks).toBe(PPQ * 6)
    expect(
      leftRegion.startTick +
        leftRegion.notes[0]!.startTick -
        leftRegion.sourceOffsetTicks!,
    ).toBe(noteAbsoluteTick)
    expect(fartherExtended.tracks[0]!.regions[0]!.sourceOffsetTicks).toBe(-PPQ)
    expect(rightShortened.tracks[0]!.regions[0]!.durationTicks).toBe(PPQ * 5)
    expect(rightExtended.tracks[0]!.regions[0]!.durationTicks).toBe(PPQ * 7)
    expect(rightExtended.tracks[0]!.regions[0]!.notes).toBe(original.notes)
    expect(
      resizeRegion(project, { trackId: 'track', regionId: 'region' }, PPQ * 3)
        .tracks[0]!.regions[0]!.notes,
    ).toBe(original.notes)
  })

  it('previews creation overlaps and rejects unsupported containment', () => {
    let project = addTrack(createProject({ id: 'p', name: 'Project' }), {
      id: 'track',
      name: 'Track',
      regions: [],
    })
    project = addRegion(project, 'track', {
      id: 'stationary',
      name: 'Stationary',
      startTick: PPQ * 4,
      durationTicks: PPQ * 4,
      notes: [],
    })
    const trimPreview = previewRegionPlacement(project, 'track', {
      id: 'created',
      name: 'Created',
      startTick: PPQ * 2,
      durationTicks: PPQ * 3,
      notes: [],
    })
    const rejected = previewRegionPlacement(project, 'track', {
      id: 'contained',
      name: 'Contained',
      startTick: PPQ * 5,
      durationTicks: PPQ,
      notes: [],
    })

    expect(trimPreview.trims[0]?.edge).toBe('left')
    expect(trimPreview.trims[0]?.startTick).toBe(PPQ * 5)
    expect(rejected.error).toContain('containment')
  })

  it('allows a region to resize into empty timeline space without requiring an overlap trim', () => {
    let project = addTrack(createProject({ id: 'p', name: 'Project' }), {
      id: 'track',
      name: 'Track',
      regions: [],
    })
    project = addRegion(project, 'track', {
      id: 'region',
      name: 'Region',
      startTick: PPQ,
      durationTicks: PPQ,
      notes: [],
    })
    project = addRegion(project, 'track', {
      id: 'distant',
      name: 'Distant',
      startTick: PPQ * 6,
      durationTicks: PPQ,
      notes: [],
    })
    const preview = previewRegionPlacement(project, 'track', {
      ...project.tracks[0]!.regions[0]!,
      durationTicks: PPQ * 4,
    })
    const resized = commitRegionMove(
      resizeRegionBoundary(
        project,
        { trackId: 'track', regionId: 'region' },
        'right',
        PPQ * 5,
      ),
      preview,
    )

    expect(preview.error).toBeUndefined()
    expect(preview.trims).toHaveLength(0)
    expect(resized.tracks[0]!.regions[0]!.durationTicks).toBe(PPQ * 4)
    expect(resized.tracks[0]!.regions[1]!.startTick).toBe(PPQ * 6)
  })

  it('keeps forgiving resize zones at fixed CSS sizes and resolves narrow regions by midpoint', () => {
    expect(regionResizeBoundaryAt(10, 60, 80, 64)).toBe('left')
    expect(regionResizeBoundaryAt(70, 60, 80, 64)).toBe('right')
    expect(regionResizeBoundaryAt(40, 60, 80, 64)).toBe('move')
    expect(regionResizeBoundaryAt(5, 60, 24, 64)).toBe('left')
    expect(regionResizeBoundaryAt(20, 60, 24, 64)).toBe('right')
    expect(regionResizeBoundaryAt(5, 20, 24, 64)).toBe('move')
  })

  it('keeps previews and cancelled gestures out of project snapshots and history', () => {
    const project = createDemoProject()
    const store = createProjectStore(project)
    const preview = previewRegionMove(
      store.getSnapshot(),
      [{ trackId: 'track-lead', regionId: 'region-theme' }],
      PPQ,
    )
    const creationPreview = previewRegionPlacement(
      store.getSnapshot(),
      'track-drums',
      {
        id: 'not-committed',
        name: 'Preview',
        startTick: PPQ * 20,
        durationTicks: PPQ,
        notes: [],
      },
    )

    expect(store.getSnapshot()).toBe(project)
    expect(store.canUndo()).toBe(false)
    expect(preview.destinations[0]?.startTick).toBe(PPQ * 5)
    expect(creationPreview.destinations[0]?.startTick).toBe(PPQ * 20)
  })

  it('restores region boundaries and selection when an overlap transaction is undone and redone', () => {
    let project = addTrack(createProject({ id: 'p', name: 'Project' }), {
      id: 'track',
      name: 'Track',
      regions: [],
    })
    project = addRegion(project, 'track', {
      id: 'stationary',
      name: 'Stationary',
      startTick: PPQ * 4,
      durationTicks: PPQ * 4,
      notes: [],
    })
    project = addRegion(project, 'track', {
      id: 'moving',
      name: 'Moving',
      startTick: 0,
      durationTicks: PPQ * 5,
      notes: [],
    })
    const store = createProjectStore(project)
    const editor = createEditorStore()
    store.bindSelection(editor.getSnapshot, editor.restore)
    const before = editor.getSnapshot()
    const after = {
      activeTrackId: 'track',
      selectedRegions: [{ trackId: 'track', regionId: 'moving' }],
    }
    const preview = previewRegionMove(project, after.selectedRegions, 0)
    editor.restore(after)
    const changed = store.update(
      (current) => commitRegionMove(current, preview),
      { before, after },
    )

    store.undo()
    expect(store.getSnapshot()).toBe(project)
    expect(editor.getSnapshot()).toEqual(before)
    store.redo()
    expect(store.getSnapshot()).toBe(changed)
    expect(store.getSnapshot().tracks[0]!.regions[0]!.sourceOffsetTicks).toBe(
      PPQ,
    )
    expect(editor.getSnapshot()).toEqual(after)
  })

  it('duplicates and deletes cross-track region selections through reusable musical operations', () => {
    const project = createDemoProject()
    const references = [
      { trackId: 'track-drums', regionId: 'region-groove-b' },
      { trackId: 'track-lead', regionId: 'region-theme' },
    ]
    const duplicate = duplicateRegionSelection(project, references, [
      'groove-copy',
      'theme-copy',
    ])
    const deleted = deleteRegionSelection(duplicate.project, references)

    expect(duplicate.references).toEqual([
      { trackId: 'track-drums', regionId: 'groove-copy' },
      { trackId: 'track-lead', regionId: 'theme-copy' },
    ])
    expect(
      duplicate.project.tracks[0]!.regions.find(
        (region) => region.id === 'groove-copy',
      )?.startTick,
    ).toBe(PPQ * 16)
    expect(
      duplicate.project.tracks[2]!.regions.find(
        (region) => region.id === 'theme-copy',
      )?.startTick,
    ).toBe(PPQ * 12)
    expect(
      deleted.tracks[0]!.regions.some(
        (region) => region.id === 'region-groove-b',
      ),
    ).toBe(false)
    expect(
      deleted.tracks[2]!.regions.some((region) => region.id === 'region-theme'),
    ).toBe(false)
    expect(
      deleted.tracks[0]!.regions.some((region) => region.id === 'groove-copy'),
    ).toBe(true)
  })
})
