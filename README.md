# Constellation

**What is over Penang right now, whose is it, and how did the sky get this way?**

The objects in orbit around the Earth, where each one is this second, seen from Penang. The page draws those with public orbit data, counts the rest, and says how many of each.

Status: in development. Nothing here is released yet.

## Working in this repository

| To                                    | Run                                   |
| ------------------------------------- | ------------------------------------- |
| Install                               | `npm ci`, then `npm run setup:python` |
| Start the site on this machine only   | `npm run dev`                         |
| Run everything a deployment must pass | `npm run check`                       |

Where things are and why, and what is proven so far: `docs/architecture.md`. The contracts between the parts: `docs/interfaces.md`. The data pipeline: `docs/data.md`. The orbit code and its verification: `docs/orbit.md`. The space station comparison: `docs/station.md`. The dashboard: `docs/dashboard.md`. The rules for contributors: `docs/conventions.md`. Why things are the way they are: `docs/decisions.md`. Third-party material and its terms: `NOTICE.md`.
