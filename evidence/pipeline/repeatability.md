# Repeatability of the data pipeline

Written by `python -m pipeline repeat`. It ran the build twice, each in a new Python process with a different hash seed and into its own new temporary folder, and compared the SHA-256 of every output file between the two runs and with `data/snapshot`.

Declared before measuring: two runs on the same raw files give output files with identical SHA-256 hashes, with no difference allowed.

- Measured: 2026-12-04T13:31:36Z
- System: Windows 11, x86-64; Python 3.12.10; SQLite 3.49.1
- Exit status of the two runs: 0 and 0
- Files compared: 10
- Differences between the two runs: 0
- Differences from `data/snapshot`: 0
- Result: **pass**

| File | Bytes | SHA-256, run 1 | Same in run 2 | Same in `data/snapshot` |
|---|---|---|---|---|
| `accounting.json` | 3,307 | `9625d62096dec16f37c1d26e513d8dd60238d6c370bf10cd1068fc72888d29ac` | yes | yes |
| `answers.json` | 4,701 | `604ff1abde26a9e1158bc1b92fbf174e65dacb503c46a572ea29f407b0ea6628` | yes | yes |
| `catalogue.csv` | 5,922,160 | `b064a4f08b4e93335e01704c45b93bb466bd8e2eb4ca5bf4ffcaaa4b18e6556d` | yes | yes |
| `cities.csv` | 53,473 | `83dbd573aafe09ad4a57ccb6a02add277b878296dee00034feffb6626d6e7e26` | yes | yes |
| `drawn.csv` | 811,124 | `197311991cd1f78d19944d758083e2d2759a2b46142f3cf7500879fff6f78f1d` | yes | yes |
| `elements.columns.txt` | 4,350,154 | `f5e8309ea091e22d12e735c686f6f96897cdc11a68662fddeb1271e134f38005` | yes | yes |
| `elements.csv` | 4,350,154 | `f2b6fa3a150b7dda0c51139cd2608da14e4dbdb4de8ae374615b9d4fba958e39` | yes | yes |
| `history.csv` | 2,380 | `09b048059b9554222a8b822a9bf445383303776e6112a9fc633b5e23d1b2c85d` | yes | yes |
| `meta.json` | 4,225 | `6aba83d9b6a525446e965c529a067cb2b8592b62d40a648056afee53106d2ffa` | yes | yes |
| `places.json` | 444,361 | `7f3d9b3e15e2911c10784614f00b4d2f7bcfdf043d83f89b88aaa9d381368556` | yes | yes |

Not shown by this file: the same comparison on a second operating system or with another SQLite version. Both runs here were on one machine, from one working folder. The same command run in a clean copy of the repository, with the SHA-256 of each file it found, is recorded in `evidence/clean-copy/report.json`.
