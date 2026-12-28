import { describe, expect, it } from "vitest";
import { Midi } from "@tonejs/midi";
import { detectKey } from "../analysis/detectKeys";
import { create808Bass } from "../generators/create808Bass";
import { createDrillHiHatTrack } from "../generators/createDrillHiHats";
import { transformToDrillWithLog } from "../transformDrill";
import type { MidiTrackInfo, NoteInfo } from "../types";
import { add808Slides } from "../transforms/add808slides";
import { convertTrackToMinor } from "../transforms/convertToMinor";

const note = (midi: number, time = 0, duration = 0.5): NoteInfo => ({
  midi,
  name: "C4",
  time,
  duration,
  velocity: 0.7,
});

const track = (
  notes: NoteInfo[],
  overrides: Partial<MidiTrackInfo> = {},
): MidiTrackInfo => ({
  trackIndex: 0,
  name: "Piano",
  instrumentName: "acoustic grand piano",
  instrumentFamily: "piano",
  instrumentNumber: 0,
  channel: 0,
  noteCount: notes.length,
  notes,
  ...overrides,
});

describe("key detection", () => {
  it("detects C major and excludes percussion", () => {
    const pitched = track([60, 62, 64, 65, 67, 69, 71, 60].map((n) => note(n)));
    const drums = track(
      [61, 61, 61].map((n) => note(n)),
      {
        channel: 9,
        instrumentFamily: "drums",
      },
    );

    expect(detectKey([pitched, drums]).name).toBe("C major");
  });
});

describe("tonality conversion", () => {
  it("lowers major thirds, sixths, and sevenths while preserving timing", () => {
    const source = track([note(64, 1, 2), note(69), note(71), note(67)]);
    const result = convertTrackToMinor(source, {
      root: 0,
      name: "C major",
      mode: "major",
      score: 1,
    });

    expect(result.notes.map((n) => n.midi)).toEqual([63, 68, 70, 67]);
    expect(result.notes[0]).toMatchObject({
      time: 1,
      duration: 2,
      velocity: 0.7,
    });
    expect(source.notes[0].midi).toBe(64);
  });
});

describe("hi-hat generation", () => {
  it("generates eighth notes with alternating velocities", () => {
    const result = createDrillHiHatTrack(1, 120);

    expect(result.notes.map((n) => n.time)).toEqual([0, 0.25, 0.5, 0.75]);
    expect(result.notes.map((n) => n.velocity)).toEqual([0.85, 0.6, 0.85, 0.6]);
    expect(result.channel).toBe(9);
  });
});

describe("808 bass generation", () => {
  it("is deterministic, shifts toward the target register, and does not mutate input", () => {
    const source = track([note(48, 0, 1), note(50, 1, 1)]);
    const before = structuredClone(source);
    const first = create808Bass(source, 120);

    expect(create808Bass(source, 120)).toEqual(first);
    expect(source).toEqual(before);
    expect(first.notes.every((n) => n.midi < 48)).toBe(true);
    expect(first.noteCount).toBe(first.notes.length);
  });
});

describe("808 slides", () => {
  it("adds deterministic bend events without mutating the source", () => {
    const source = track([note(30, 0, 2), note(34, 2, 2), note(31, 4, 2)]);
    const before = structuredClone(source);
    const result = add808Slides(source, 120);

    expect(result).toEqual(add808Slides(source, 120));
    expect(result.pitchBends?.length).toBeGreaterThan(0);
    expect(source).toEqual(before);
  });
});

describe("Drill transformation and MIDI serialization", () => {
  it("is deterministic and leaves the input untouched", () => {
    const source = [
      track([note(60), note(64, 1, 2), note(67, 3, 2), note(69, 5, 2)]),
      track([note(36, 0, 2), note(38, 2, 2), note(36, 4, 2)], {
        trackIndex: 1,
        name: "Bass",
        instrumentFamily: "bass",
      }),
      track([note(36), note(38)], {
        trackIndex: 2,
        channel: 9,
        instrumentFamily: "drums",
      }),
    ];
    const before = structuredClone(source);
    const first = transformToDrillWithLog(source, 120, "synthetic.mid");
    const second = transformToDrillWithLog(source, 120, "synthetic.mid");

    expect(first.tracks).toEqual(second.tracks);
    expect(first.log.stages.map((s) => s.id)).toEqual([
      "analysis",
      "tonality",
      "percussion",
      "hats",
      "bass",
      "slides",
      "output",
    ]);
    expect(source).toEqual(before);
  });

  it("round-trips synthetic notes and tempo through @tonejs/midi", () => {
    const midi = new Midi();
    midi.header.setTempo(120);
    midi
      .addTrack()
      .addNote({ midi: 60, time: 0, duration: 0.5, velocity: 0.7 });
    const parsed = new Midi(midi.toArray());

    expect(parsed.header.tempos[0]?.bpm).toBeCloseTo(120);
    expect(parsed.tracks[0].notes[0]).toMatchObject({
      midi: 60,
      time: 0,
      duration: 0.5,
    });
  });

  it("documents imported pitch-bend serialization loss", () => {
    const input = new Midi();
    input.addTrack().addPitchBend({ ticks: 1, value: 4096 });
    const parsedValue = new Midi(input.toArray()).tracks[0].pitchBends[0].value;
    const output = new Midi();
    output.addTrack().addPitchBend({ time: 0, value: parsedValue });
    const reparsedValue = new Midi(output.toArray()).tracks[0].pitchBends[0]
      .value;

    expect(parsedValue).toBeCloseTo(0.5);
    expect(reparsedValue).toBe(0);
    expect(reparsedValue).not.toBe(4096);
  });
});
