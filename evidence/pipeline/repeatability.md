# Repeatability of the data pipeline

Written by `python -m pipeline repeat`. It ran the build twice, each in a new Python process with a different hash seed and into its own new temporary folder, and compared the SHA-256 of every output file between the two runs and with `data/snapshot`.

Declared before measuring: two runs on the same raw files give output files with identical SHA-256 hashes, with no difference allowed.

- Measured: 2026-12-04T15:52:54Z
- System: Windows 11, x86-64; Python 3.12.10; SQLite 3.49.1
- Exit status of the two runs: 0 and 0
- Files compared: 11
- Differences between the two runs: 0
- Differences from `data/snapshot`: 0
- Result: **pass**

| File | Bytes | SHA-256, run 1 | Same in run 2 | Same in `data/snapshot` |
|---|---|---|---|---|
| `accounting.json` | 3,307 | `91d3d3fc42e8a81717208272f429e45220fda2d621223047de5684fd730bcd6f` | yes | yes |
| `answers.json` | 4,701 | `fd50f61043eaee0d791f66b28684af38d72e75ad1a73b73077abe88d55e659e6` | yes | yes |
| `catalogue.csv` | 5,922,160 | `b064a4f08b4e93335e01704c45b93bb466bd8e2eb4ca5bf4ffcaaa4b18e6556d` | yes | yes |
| `cities.csv` | 53,473 | `83dbd573aafe09ad4a57ccb6a02add277b878296dee00034feffb6626d6e7e26` | yes | yes |
| `drawn.csv` | 811,124 | `197311991cd1f78d19944d758083e2d2759a2b46142f3cf7500879fff6f78f1d` | yes | yes |
| `elements.csv` | 4,350,154 | `f2b6fa3a150b7dda0c51139cd2608da14e4dbdb4de8ae374615b9d4fba958e39` | yes | yes |
| `elements.orbit.txt` | 3,289,915 | `b6687077da544df0e6b536b99a0fc62124e7c2a4ccc0c5538175124fa4347af2` | yes | yes |
| `elements.other.txt` | 1,060,239 | `62b3ae573dc6071c6175f912124271cd47141c134c48f1fdb64a31e51a232452` | yes | yes |
| `history.csv` | 2,380 | `09b048059b9554222a8b822a9bf445383303776e6112a9fc633b5e23d1b2c85d` | yes | yes |
| `meta.json` | 4,386 | `9fcfc06ed570356c1753bf277f5344e813192eaa775f607a3f1dd1e8b4410d34` | yes | yes |
| `places.json` | 444,361 | `7f3d9b3e15e2911c10784614f00b4d2f7bcfdf043d83f89b88aaa9d381368556` | yes | yes |

Not shown by this file: the same comparison on a second operating system or with another SQLite version. Both runs here were on one machine, from one working folder. The same command run in a clean copy of the repository, with the SHA-256 of each file it found, is recorded in `evidence/clean-copy/report.json`.
