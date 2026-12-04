# Orbit model: the published verification cases

Written by `node verification/sgp4/write-evidence.ts`. Do not edit by hand.

Measured 2026-12-02T17:41:35Z on win32-x64, Node v24.22.0, satellite.js 7.2.0.

## The measure

For every case in the published test set, at every listed time, the computed position is within 1 metre and the velocity within 1 millimetre a second of the published value; a case the reference ends in an error also ends in an error.

This tolerance was fixed before the first run. A result outside it is a miss.

## The reference

Vallado, D. A., Crawford, P., Hujsak, R., Kelso, T. S., "Revisiting Spacetrack Report #3", AIAA/AAS Astrodynamics Specialist Conference, Keystone, Colorado, 21-24 August 2006, AIAA 2006-6753.

Code archive: https://celestrak.org/publications/AIAA/2006-6753/AIAA-2006-6753.zip, downloaded 2026-12-02T15:32:53Z, SHA-256 `3642043b706c76be87cf012db3f22e04da6b80498d00f515e51879e0ffadc115`. Two files of it are kept in `verification/sgp4/reference/`:

| File | Bytes | SHA-256 | Form found at this run |
|---|---|---|---|
| `SGP4-VER.TLE` | 8616 | `d246d1d9d768ace445a38a965713fa9ba52d80fd8a41a0502ff83d7acffe2881` | as downloaded |
| `tforverf.out` | 142427 | `cbe6f3ed115de11e0fe0a803910a3f99d41ccf2bb678881836b1cb5fee1efec7` | as downloaded |

The expected output was produced by the paper's FORTRAN test program with the WGS 72 constants and operation mode `a`.

## Result through the code the site uses

Each element set rewritten as one row of the published CSV form (verification/sgp4/tle-to-omm.ts), then parseElementsCsv, buildRecord and propagateTeme of src/orbit: the functions the worker calls.

Operation mode `a`.

**32 of 33 cases pass.** 666 of 667 listed times were compared. The reference ends 7 cases in an error; 7 of them end in an error here at the same time.

Misses: case 31. The cause of each is in `docs/orbit.md`, section 5.

| # | Object | Times listed | Times compared | Largest position difference (m) | Largest velocity difference (mm/s) | Error where the reference lists a state | Reference ends in an error | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 13 | 13 | 6.82e-6 | 7.70e-4 | 0 | no | pass |
| 2 | 4632 | 5 | 5 | 5.97e-6 | 6.52e-4 | 0 | no | pass |
| 3 | 6251 | 25 | 25 | 7.27e-6 | 6.89e-4 | 0 | no | pass |
| 4 | 8195 | 25 | 25 | 6.27e-6 | 6.70e-4 | 0 | no | pass |
| 5 | 9880 | 25 | 25 | 7.04e-6 | 8.53e-4 | 0 | no | pass |
| 6 | 9998 | 14 | 14 | 7.89e-6 | 7.54e-4 | 0 | no | pass |
| 7 | 11801 | 5 | 5 | 6.88e-6 | 5.39e-4 | 0 | no | pass |
| 8 | 14128 | 25 | 25 | 6.96e-6 | 6.78e-4 | 0 | no | pass |
| 9 | 16925 | 13 | 13 | 8.10e-6 | 6.66e-4 | 0 | no | pass |
| 10 | 20413 | 26 | 26 | 7.81e-6 | 7.35e-4 | 0 | no | pass |
| 11 | 21897 | 25 | 25 | 7.59e-6 | 6.63e-4 | 0 | no | pass |
| 12 | 22312 | 23 | 23 | 1.43e-4 | 8.06e-4 | 0 | at 494.2028672 min; error 1 here | pass |
| 13 | 22674 | 25 | 25 | 7.24e-6 | 7.65e-4 | 0 | no | pass |
| 14 | 23177 | 13 | 13 | 7.12e-6 | 7.50e-4 | 0 | no | pass |
| 15 | 23333 | 15 | 15 | 8.02e-5 | 6.87e-4 | 0 | no | pass |
| 16 | 23599 | 37 | 37 | 7.68e-6 | 7.11e-4 | 0 | no | pass |
| 17 | 24208 | 13 | 13 | 6.53e-6 | 6.55e-4 | 0 | no | pass |
| 18 | 25954 | 26 | 26 | 7.55e-6 | 7.37e-4 | 0 | no | pass |
| 19 | 26900 | 4 | 4 | 5.36e-6 | 4.56e-4 | 0 | no | pass |
| 20 | 26975 | 25 | 25 | 7.61e-6 | 8.02e-4 | 0 | no | pass |
| 21 | 28057 | 25 | 25 | 6.77e-6 | 6.89e-4 | 0 | no | pass |
| 22 | 28129 | 13 | 13 | 7.33e-6 | 6.58e-4 | 0 | no | pass |
| 23 | 28350 | 13 | 13 | 6.34e-6 | 6.85e-4 | 0 | at 1560 min; error 1 here | pass |
| 24 | 28623 | 13 | 13 | 6.16e-6 | 6.28e-4 | 0 | no | pass |
| 25 | 28626 | 13 | 13 | 7.00e-6 | 7.09e-4 | 0 | no | pass |
| 26 | 28872 | 11 | 11 | 7.31e-6 | 6.71e-4 | 0 | at 55 min; error 6 here | pass |
| 27 | 29141 | 22 | 22 | 6.67e-6 | 7.78e-4 | 0 | at 440 min; error 6 here | pass |
| 28 | 29238 | 13 | 13 | 7.09e-6 | 7.70e-4 | 0 | no | pass |
| 29 | 88888 | 13 | 13 | 6.39e-6 | 7.08e-4 | 0 | no | pass |
| 30 | 33333 | 5 | 5 | 7.09e-6 | 6.64e-4 | 0 | at 25 min; error 4 here | pass |
| 31 | 33334 | 1 | 0 | - | - | 1 (error 3) | at 1 min; error 3 here | MISS |
| 32 | 33335 | 73 | 73 | 8.12e-6 | 7.67e-4 | 0 | no | pass |
| 33 | 20413 | 70 | 70 | 7.31e-5 | 7.62e-4 | 0 | at 1844345 min; error 6 here | pass |

## Second column: the library called directly on the two lines

The orbit library's own reader of two-line element sets and its propagation function, called directly. For comparison only: the site does not use this path.

Operation mode `i`, which the library fixes for this path.

31 of 33 cases pass; 666 of 667 listed times were compared.

| # | Object | Times listed | Times compared | Largest position difference (m) | Largest velocity difference (mm/s) | Error where the reference lists a state | Reference ends in an error | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 13 | 13 | 6.82e-6 | 7.70e-4 | 0 | no | pass |
| 2 | 4632 | 5 | 5 | 5.97e-6 | 6.52e-4 | 0 | no | pass |
| 3 | 6251 | 25 | 25 | 7.27e-6 | 6.89e-4 | 0 | no | pass |
| 4 | 8195 | 25 | 25 | 6.27e-6 | 6.70e-4 | 0 | no | pass |
| 5 | 9880 | 25 | 25 | 7.02e-6 | 8.53e-4 | 0 | no | pass |
| 6 | 9998 | 14 | 14 | 7.89e-6 | 7.54e-4 | 0 | no | pass |
| 7 | 11801 | 5 | 5 | 6.88e-6 | 5.39e-4 | 0 | no | pass |
| 8 | 14128 | 25 | 25 | 6.96e-6 | 6.78e-4 | 0 | no | pass |
| 9 | 16925 | 13 | 13 | 8.10e-6 | 6.66e-4 | 0 | no | pass |
| 10 | 20413 | 26 | 26 | 7.81e-6 | 7.35e-4 | 0 | no | pass |
| 11 | 21897 | 25 | 25 | 7.59e-6 | 6.63e-4 | 0 | no | pass |
| 12 | 22312 | 23 | 23 | 6.47e-6 | 6.75e-4 | 0 | at 494.2028672 min; error 1 here | pass |
| 13 | 22674 | 25 | 25 | 7.24e-6 | 7.65e-4 | 0 | no | pass |
| 14 | 23177 | 13 | 13 | 7.12e-6 | 7.50e-4 | 0 | no | pass |
| 15 | 23333 | 15 | 15 | 8.02e-5 | 6.87e-4 | 0 | no | pass |
| 16 | 23599 | 37 | 37 | 9.64e+2 | 3.89e+2 | 0 | no | MISS |
| 17 | 24208 | 13 | 13 | 6.52e-6 | 6.55e-4 | 0 | no | pass |
| 18 | 25954 | 26 | 26 | 7.55e-6 | 7.37e-4 | 0 | no | pass |
| 19 | 26900 | 4 | 4 | 5.41e-6 | 4.56e-4 | 0 | no | pass |
| 20 | 26975 | 25 | 25 | 7.62e-6 | 8.02e-4 | 0 | no | pass |
| 21 | 28057 | 25 | 25 | 6.77e-6 | 6.89e-4 | 0 | no | pass |
| 22 | 28129 | 13 | 13 | 7.33e-6 | 6.58e-4 | 0 | no | pass |
| 23 | 28350 | 13 | 13 | 6.34e-6 | 6.85e-4 | 0 | at 1560 min; error 1 here | pass |
| 24 | 28623 | 13 | 13 | 6.16e-6 | 6.28e-4 | 0 | no | pass |
| 25 | 28626 | 13 | 13 | 7.00e-6 | 7.09e-4 | 0 | no | pass |
| 26 | 28872 | 11 | 11 | 7.31e-6 | 6.71e-4 | 0 | at 55 min; error 6 here | pass |
| 27 | 29141 | 22 | 22 | 6.67e-6 | 7.78e-4 | 0 | at 440 min; error 6 here | pass |
| 28 | 29238 | 13 | 13 | 7.09e-6 | 7.70e-4 | 0 | no | pass |
| 29 | 88888 | 13 | 13 | 6.39e-6 | 7.08e-4 | 0 | no | pass |
| 30 | 33333 | 5 | 5 | 7.09e-6 | 6.64e-4 | 0 | at 25 min; error 4 here | pass |
| 31 | 33334 | 1 | 0 | - | - | 1 (error 3) | at 1 min; error 3 here | MISS |
| 32 | 33335 | 73 | 73 | 8.12e-6 | 7.67e-4 | 0 | no | pass |
| 33 | 20413 | 70 | 70 | 7.32e-5 | 7.62e-4 | 0 | at 1844345 min; error 6 here | pass |

## Third column: the same rows in operation mode `i`

The orbit library's reader of the CSV fields with operation mode `i`, called directly on the same rewritten rows. For diagnosis only: it differs from the site's path in the operation mode alone.

31 of 33 cases pass; 666 of 667 listed times were compared.

| # | Object | Times listed | Times compared | Largest position difference (m) | Largest velocity difference (mm/s) | Error where the reference lists a state | Reference ends in an error | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 13 | 13 | 6.82e-6 | 7.70e-4 | 0 | no | pass |
| 2 | 4632 | 5 | 5 | 5.97e-6 | 6.52e-4 | 0 | no | pass |
| 3 | 6251 | 25 | 25 | 7.27e-6 | 6.89e-4 | 0 | no | pass |
| 4 | 8195 | 25 | 25 | 6.27e-6 | 6.70e-4 | 0 | no | pass |
| 5 | 9880 | 25 | 25 | 7.02e-6 | 8.53e-4 | 0 | no | pass |
| 6 | 9998 | 14 | 14 | 7.89e-6 | 7.54e-4 | 0 | no | pass |
| 7 | 11801 | 5 | 5 | 6.88e-6 | 5.39e-4 | 0 | no | pass |
| 8 | 14128 | 25 | 25 | 6.96e-6 | 6.78e-4 | 0 | no | pass |
| 9 | 16925 | 13 | 13 | 8.10e-6 | 6.66e-4 | 0 | no | pass |
| 10 | 20413 | 26 | 26 | 7.81e-6 | 7.35e-4 | 0 | no | pass |
| 11 | 21897 | 25 | 25 | 7.59e-6 | 6.63e-4 | 0 | no | pass |
| 12 | 22312 | 23 | 23 | 6.47e-6 | 6.75e-4 | 0 | at 494.2028672 min; error 1 here | pass |
| 13 | 22674 | 25 | 25 | 7.24e-6 | 7.65e-4 | 0 | no | pass |
| 14 | 23177 | 13 | 13 | 7.12e-6 | 7.50e-4 | 0 | no | pass |
| 15 | 23333 | 15 | 15 | 8.02e-5 | 6.87e-4 | 0 | no | pass |
| 16 | 23599 | 37 | 37 | 9.64e+2 | 3.89e+2 | 0 | no | MISS |
| 17 | 24208 | 13 | 13 | 6.52e-6 | 6.55e-4 | 0 | no | pass |
| 18 | 25954 | 26 | 26 | 7.55e-6 | 7.37e-4 | 0 | no | pass |
| 19 | 26900 | 4 | 4 | 5.41e-6 | 4.56e-4 | 0 | no | pass |
| 20 | 26975 | 25 | 25 | 7.62e-6 | 8.02e-4 | 0 | no | pass |
| 21 | 28057 | 25 | 25 | 6.77e-6 | 6.89e-4 | 0 | no | pass |
| 22 | 28129 | 13 | 13 | 7.33e-6 | 6.58e-4 | 0 | no | pass |
| 23 | 28350 | 13 | 13 | 6.34e-6 | 6.85e-4 | 0 | at 1560 min; error 1 here | pass |
| 24 | 28623 | 13 | 13 | 6.16e-6 | 6.28e-4 | 0 | no | pass |
| 25 | 28626 | 13 | 13 | 7.00e-6 | 7.09e-4 | 0 | no | pass |
| 26 | 28872 | 11 | 11 | 7.31e-6 | 6.71e-4 | 0 | at 55 min; error 6 here | pass |
| 27 | 29141 | 22 | 22 | 6.67e-6 | 7.78e-4 | 0 | at 440 min; error 6 here | pass |
| 28 | 29238 | 13 | 13 | 7.09e-6 | 7.70e-4 | 0 | no | pass |
| 29 | 88888 | 13 | 13 | 6.39e-6 | 7.08e-4 | 0 | no | pass |
| 30 | 33333 | 5 | 5 | 7.09e-6 | 6.64e-4 | 0 | at 25 min; error 4 here | pass |
| 31 | 33334 | 1 | 0 | - | - | 1 (error 3) | at 1 min; error 3 here | MISS |
| 32 | 33335 | 73 | 73 | 8.12e-6 | 7.67e-4 | 0 | no | pass |
| 33 | 20413 | 70 | 70 | 7.32e-5 | 7.62e-4 | 0 | at 1844345 min; error 6 here | pass |

## What each case is

The authors' own comments from the verification file.

| # | Object | Comment |
|---|---|---|
| 1 | 5 | TEME example |
| 2 | 4632 | fig show lyddane fix error with gsfc ver |
| 3 | 6251 | DELTA 1 DEB near earth normal drag equation; perigee = 377.26km, so moderate drag case |
| 4 | 8195 | MOLNIYA 2-14 12h resonant ecc in 0.65 to 0.7 range |
| 5 | 9880 | MOLNIYA 1-36 fig 12h resonant ecc in 0.7 to 0.715 range |
| 6 | 9998 | SMS 1 AKM show the integrator problem with gsfc ver |
| 7 | 11801 | Original STR 3 SDP4 test |
| 8 | 14128 | EUTELSAT 1-F1 (ECS1) fig lyddane choice in GSFC at 2080 min |
| 9 | 16925 | SL-6 R/B(2) Deep space, perigee = 82.48 (<98) for; s4 > 20 mod |
| 10 | 20413 | SL-12 R/B Shows Lyddane choice at 1860 and 4700 min |
| 11 | 21897 | MOLNIYA 1-83 12h resonant, ecc > 0.715 (negative BSTAR) |
| 12 | 22312 | SL-6 R/B(2) last tle given, decayed 2006-04-04, day 94 |
| 13 | 22674 | SL-6 R/B(2) 12h resonant ecc in the > 0.715 range |
| 14 | 23177 | ARIANE 44L+ R/B Lyddane bug at <= 70 min for atan2(),; no quadrant fix |
| 15 | 23333 | WIND STR 3 Kepler failes past about 200 min |
| 16 | 23599 | ARIANE 42P+3 R/B fig Lyddane bug at > 280.5 min for AcTan() |
| 17 | 24208 | ITALSAT 2 24h resonant GEO, inclination > 3 deg |
| 18 | 25954 | AMC-4 fig low incl, show incl shift with; gsfc version from 240 to 1440 min |
| 19 | 26900 | INTELSAT 902 negative incl at 9313 min then; 270 deg Lyddane bug at 37606 min |
| 20 | 26975 | COSMOS 1024 DEB 12h resonant ecc in 0.5 to 0.65 range |
| 21 | 28057 | CBERS 2 Near Earth, ecc = 8.84E-5 (< 1.0e-4); drop certain normal drag terms |
| 22 | 28129 | NAVSTAR 53 (USA 175) 12h non-resonant GPS (ecc < 0.5 ecc) |
| 23 | 28350 | COSMOS 2405 Near Earth, perigee = 127.20 (< 156) s4 mod |
| 24 | 28623 | H-2 R/B Deep space, perigee = 135.75 (<156) s4 mod |
| 25 | 28626 | XM-3 24h resonant geo, incl < 3 deg goes; negative around 1130 min |
| 26 | 28872 | MINOTAUR R/B Sub-orbital case - Decayed 2005-11-29; (perigee = -51km), lost in 50 minutes |
| 27 | 29141 | SL-14 DEB Last stage of decay - lost in under 420 min |
| 28 | 29238 | SL-12 DEB Near Earth, perigee = 212.24 < 220; simplified drag eq |
| 29 | 88888 | Original STR 3 SGP4 test |
| 30 | 33333 | check error code 4 |
| 31 | 33334 | try and check error code 2 but this |
| 32 | 33335 | try to check error code 3 looks like ep never goes below zero, tied close to ecc |
| 33 | 20413 | SL-12 R/B Shows Lyddane choice at 1860 and 4700 min |
