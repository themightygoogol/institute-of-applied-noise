export interface TrackColor {
  readonly id: string
  readonly name: string
  readonly value: string
  readonly region: string
  readonly selected: string
  readonly text: string
}

export const TRACK_PALETTE: readonly TrackColor[] = [
  {
    id: 'blue',
    name: 'Blue',
    value: '#577c98',
    region: '#344c5b',
    selected: '#668eaa',
    text: '#f1f6f8',
  },
  {
    id: 'amber',
    name: 'Amber',
    value: '#ad8050',
    region: '#59442f',
    selected: '#c4955e',
    text: '#fff5e8',
  },
  {
    id: 'rose',
    name: 'Rose',
    value: '#a96872',
    region: '#583a40',
    selected: '#bd7b85',
    text: '#fff0f1',
  },
  {
    id: 'green',
    name: 'Green',
    value: '#66876c',
    region: '#394d3e',
    selected: '#789e7e',
    text: '#f0f8f0',
  },
  {
    id: 'violet',
    name: 'Violet',
    value: '#82709b',
    region: '#494056',
    selected: '#9884b3',
    text: '#f6f0fc',
  },
  {
    id: 'terracotta',
    name: 'Terracotta',
    value: '#aa7055',
    region: '#594033',
    selected: '#c18061',
    text: '#fff3eb',
  },
  {
    id: 'cyan',
    name: 'Cyan',
    value: '#5c9292',
    region: '#345454',
    selected: '#70aaaa',
    text: '#effafa',
  },
  {
    id: 'slate',
    name: 'Slate',
    value: '#718092',
    region: '#3d4854',
    selected: '#8396aa',
    text: '#f1f4f8',
  },
  {
    id: 'olive',
    name: 'Olive',
    value: '#8b8958',
    region: '#4d4b34',
    selected: '#a19f69',
    text: '#fbfaed',
  },
  {
    id: 'teal',
    name: 'Teal',
    value: '#588274',
    region: '#324b43',
    selected: '#6a9b88',
    text: '#eff9f4',
  },
  {
    id: 'plum',
    name: 'Plum',
    value: '#986e8a',
    region: '#553d4e',
    selected: '#ad809e',
    text: '#fff1fa',
  },
  {
    id: 'neutral',
    name: 'Neutral',
    value: '#858079',
    region: '#494641',
    selected: '#9a958d',
    text: '#f5f3ef',
  },
]

const FAMILY_COLOR_IDS = [
  'blue',
  'cyan',
  'slate',
  'amber',
  'rose',
  'green',
  'teal',
  'terracotta',
  'olive',
  'cyan',
  'violet',
  'plum',
  'slate',
  'amber',
  'terracotta',
  'neutral',
]

export function colorForFamily(familyIndex: number): TrackColor {
  const id = FAMILY_COLOR_IDS[familyIndex] ?? 'neutral'
  return TRACK_PALETTE.find((color) => color.id === id) ?? TRACK_PALETTE[11]!
}

export function colorForTrack(
  program: number | undefined,
  percussion: boolean | undefined,
  preference:
    | { readonly mode: 'auto' }
    | { readonly mode: 'manual'; readonly paletteId: string }
    | undefined,
): TrackColor {
  if (preference?.mode === 'manual') {
    return (
      TRACK_PALETTE.find((color) => color.id === preference.paletteId) ??
      TRACK_PALETTE[11]!
    )
  }
  return colorForFamily(
    percussion ? 14 : program === undefined ? 15 : Math.floor(program / 8),
  )
}
