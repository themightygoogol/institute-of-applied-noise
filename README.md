# Institute of Applied Noise

**Music should be accessible to anyone with the desire to create it.**

The Institute of Applied Noise (IAN) is an independent research and software development initiative dedicated to reducing the knowledge and technological barriers to music creation.

Learning music theory, composition, and production is a substantial undertaking. Learning to navigate the software required to put that knowledge into practice introduces an additional layer of complexity. These challenges should not unnecessarily restrict someone's ability to explore music or express themselves creatively.

IAN is founded on the belief that learning should be effective, intuitive, and accessible. Musical knowledge should not be unnecessarily difficult to acquire, and creative software should not require extensive external instruction before meaningful experimentation can begin.

Through applied research, computational methods, and experimental software, IAN explores new ways to integrate learning, musical understanding, and creative expression into the process of making music itself.

The objective is not to eliminate the depth or complexity of music, but to make that depth more accessible while preserving creative freedom, technical precision, and professional capabilities.

## Department of Music

The Department of Music is IAN's research and development division, focused on computational music systems and interactive creative environments.

Its work explores how technology can support musical intention without replacing creative agency.

## Products

### INTENT

_Make something with intent._

INTENT is an experimental, browser-based digital audio workstation designed around musical intention, direct manipulation, and research-informed creative tools.

Rather than treating computational assistance as a separate workflow, INTENT aims to integrate it directly into the music production environment.

**Status:** Early development — INTENT.01

Current foundations include:

- Framework-independent musical data model
- Tick-based musical timing and coordinate system
- Immutable project editing operations
- Project state management with undo and redo
- React integration with explicit project store ownership

Planned capabilities include:

- Interactive arrangement and piano roll editors
- Real-time audio and MIDI playback
- Context-aware musical transformations
- Interactive musical analysis and visualization
- Integrated computational and machine learning tools

[Application source](apps/intent/)

### MIDI Shift

MIDI Shift is a browser-based experimental music transformation application and the original working prototype of IAN.

It explores how genre-specific musical characteristics can be represented computationally and applied to existing MIDI compositions.

Its capabilities include:

- MIDI parsing and musical analysis
- Rule-based genre transformation
- Melodic and harmonic modification
- Rhythmic pattern generation
- Bassline generation and pitch-bend manipulation
- Interactive visualization and MIDI export

[Launch MIDI Shift](https://midi-shift.vercel.app/) · [Application source](apps/midi-shift/)

## Research Directions

IAN is interested in investigating:

- **Computational musicology** — representing, analyzing, and transforming musical structures.
- **Human-computer interaction** — reducing unnecessary cognitive and operational friction in music production.
- **Network science** — exploring relationships between musical elements through interactive graph-based representations.
- **Machine learning** — developing context-aware systems that complement musical decision-making.
- **Audio engineering** — investigating real-time processing, synthesis, and digital signal processing.
- **Music cognition** — understanding how musical information is perceived, interpreted, and manipulated.

These represent research directions rather than claims of completed research or validated findings.

## Engineering Principles

- Preserve creative agency.
- Separate musical data from its visual representation.
- Prefer non-destructive and reversible editing.
- Maintain clear architectural boundaries.
- Keep real-time audio processing independent of interface rendering.
- Prioritize accessibility without sacrificing professional capabilities.
- Evaluate design and performance decisions through empirical evidence.
- Build for the web while preserving future platform flexibility.

## Repository Structure

```text
institute-of-applied-noise/
├── apps/
│   ├── intent/          # Experimental DAW
│   └── midi-shift/      # MIDI transformation application
├── packages/
│   └── music-core/      # Shared musical domain and editing logic
├── docs/                # Architecture, principles, and roadmap
├── .github/workflows/   # Continuous integration
└── AGENTS.md            # Development and agent guidelines
```

The repository uses npm workspaces to maintain independently developed applications alongside shared, framework-independent packages.

## Getting Started

### Prerequisites

- Node.js 22.24.0
- npm

### Installation

```bash
git clone https://github.com/themightygoogol/institute-of-applied-noise.git
cd institute-of-applied-noise
nvm use
npm ci
```

### Run INTENT

```bash
npm run dev:intent
```

### Run MIDI Shift

```bash
npm run dev:midi-shift
```

### Development Checks

```bash
npm test
npm run lint
npm run build
```

The repository uses TypeScript, Vitest, ESLint, Prettier, and GitHub Actions to support consistent development practices and automated validation.

## Documentation

| Document                             | Description                                                         |
| ------------------------------------ | ------------------------------------------------------------------- |
| [Vision](docs/VISION.md)             | Long-term direction and purpose                                     |
| [Principles](docs/PRINCIPLES.md)     | Engineering and product philosophy                                  |
| [Architecture](docs/ARCHITECTURE.md) | System architecture, design decisions, alternatives, and trade-offs |
| [Roadmap](docs/ROADMAP.md)           | Development phases and planned capabilities                         |
| [Baseline](docs/BASELINE.md)         | Historical MIDI Shift baseline                                      |
| [Agent Guidelines](AGENTS.md)        | Repository development conventions                                  |

## Project Status

IAN is an independent, early-stage research and software development initiative.

MIDI Shift is an existing experimental application. INTENT is under active development and is not yet a production-ready digital audio workstation.

---

**Institute of Applied Noise**

Department of Music
