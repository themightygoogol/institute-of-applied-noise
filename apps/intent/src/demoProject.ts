import { addRegion, addTrack, createProject, PPQ } from '@ian/music-core'

export function createDemoProject() {
  let project = createProject({
    id: 'intent-arrangement-demo',
    name: 'INTENT.01 Arrangement',
    bpm: 112,
  })

  project = addTrack(project, {
    id: 'track-drums',
    name: 'Drums',
    regions: [],
    percussion: true,
  })
  project = addTrack(project, {
    id: 'track-harmony',
    name: 'Harmony',
    regions: [],
    program: 48,
  })
  project = addTrack(project, {
    id: 'track-lead',
    name: 'Lead',
    regions: [],
    program: 80,
  })

  project = addRegion(project, 'track-drums', {
    id: 'region-groove-a',
    name: 'Groove A',
    startTick: 0,
    durationTicks: PPQ * 8,
    notes: [],
  })
  project = addRegion(project, 'track-drums', {
    id: 'region-groove-b',
    name: 'Groove B',
    startTick: PPQ * 8,
    durationTicks: PPQ * 4,
    notes: [],
  })
  project = addRegion(project, 'track-harmony', {
    id: 'region-pad-a',
    name: 'Pad A',
    startTick: 0,
    durationTicks: PPQ * 16,
    notes: [],
  })
  project = addRegion(project, 'track-harmony', {
    id: 'region-pad-b',
    name: 'Pad B',
    startTick: PPQ * 16,
    durationTicks: PPQ * 8,
    notes: [],
  })
  project = addRegion(project, 'track-lead', {
    id: 'region-theme',
    name: 'Theme',
    startTick: PPQ * 4,
    durationTicks: PPQ * 8,
    notes: [],
  })
  project = addRegion(project, 'track-lead', {
    id: 'region-answer',
    name: 'Answer',
    startTick: PPQ * 16,
    durationTicks: PPQ * 8,
    notes: [],
  })

  return project
}
