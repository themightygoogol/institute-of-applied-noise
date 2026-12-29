# Institute of Applied Noise

The Institute of Applied Noise (IAN) is an independent, grassroots music research and software engineering initiative founded by Forest Li. Its purpose is to make the science and creation of music accessible through software, interactive experimentation and scientific research.

The Institute and Department names describe how the initiative organizes its work. They carry no claim of academic accreditation. The research directions below are open questions.

## Department of Music

The Department of Music is IAN’s research division. Its work should be reproducible, scientifically rigorous and useful to artists wherever possible.

| Research areas                                                | Questions to investigate                                                                    |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Computational musicology and music information retrieval      | How reliably can software identify a bass part across different arrangements?               |
| Music cognition and perception                                | When do listeners hear a change in tonal center?                                            |
| Network science and information theory                        | Which relationships between musical events help describe repetition and surprise?           |
| Machine learning and digital signal processing                | When does a learned method improve on an interpretable baseline enough to justify its cost? |
| Human-computer interaction and creative workflow optimization | Where do musicians lose time or context while editing a phrase?                             |

A useful research result might be an interactive comparison, a documented limitation or a tool that helps an artist make a decision. Publish the conditions under which a result holds. Follow the [evidence standards](PRINCIPLES.md#research-and-evidence) when describing it.

## INTENT

**Make something with intent.**

INTENT is a planned professional browser-based digital audio workstation. Its long-term ambition is to compete with professional desktop DAWs while eliminating financial barriers to getting started with music production.

The central engineering question is how to minimize the distance between musical intention and execution. Consider a musician who wants to shorten a note, hear the edit in context and undo it without losing their place. Each mode change, interruption and uncertain action along that path is worth investigating.

Study existing DAW workflows with musicians, identify bottlenecks, prototype alternatives and test them iteratively. Evaluate whether musicians can achieve the intended musical result while retaining control and recovering easily from mistakes.

Public names for major product generations follow **INTENT.01**, **INTENT.02** and so on. These names describe future generations and make no release commitment.

## Where the work begins

MIDI Shift is the original working prototype. It lets musicians inspect, transform, preview and export MIDI in the browser. Its Drill pipeline gives IAN a concrete starting point for investigating how to explain musical changes and let artists compare results.

Preserve MIDI Shift as a usable application throughout the migration. Its algorithms and interface offer starting points for investigation. Their effectiveness and suitability for INTENT remain to be evaluated.
