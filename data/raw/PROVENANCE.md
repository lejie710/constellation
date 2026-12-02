# Raw inputs: what was downloaded, from where and when

Written by `python -m pipeline raw --record` from `sources.json` and the files in this folder. Do not edit it by hand: `python -m pipeline raw --check` fails if it differs from what that command would write.

Every file here is kept exactly as it was received. Times are UTC. Each address was requested with no key, no account and nothing in the request but the address.

To check the files without this project's code: `cd data/raw && sha256sum -c SHA256SUMS`.

## CelesTrak

No licence is stated on the publisher's pages for the element sets or the catalogue. The element sets are republished from data issued through Space-Track.org; the catalogue is the publisher's own compilation, and its terms are not stated either. Both are used with credit: CelesTrak, from data published through Space-Track.org. That this use is allowed is this project's reading of those pages, not a permission the publisher has stated. The publisher asks for one download per data update per network address; each file below was requested once.

| File | Address | Downloaded | Status | Bytes | SHA-256 | What it is |
|---|---|---|---|---|---|---|
| `celestrak/gp_active.csv` | `https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv` | 2026-12-01T01:56:06Z | 200 | 2,531,343 | `d91108091f02686be20609657590601b0f788c8929a0d736f6d9b633f05fe361` | Orbit element sets of the group the publisher calls active |
| `celestrak/gp_name_deb.csv` | `https://celestrak.org/NORAD/elements/gp.php?NAME=DEB&FORMAT=csv` | 2026-12-01T01:40:33Z | 200 | 1,536,892 | `6a6e99c815d6d0d9b27cc44624d37c1053b139fa5ecc9aac70aa5cd9ddf832cb` | Orbit element sets of every object whose name contains DEB |
| `celestrak/gp_name_rb.csv` | `https://celestrak.org/NORAD/elements/gp.php?NAME=R%2FB&FORMAT=csv` | 2026-12-01T01:40:21Z | 200 | 317,174 | `906313978a3428bd517c7d147c28b7cfaefaa4d77432b879f1e4604a2a9765ff` | Orbit element sets of every object whose name contains R/B |
| `celestrak/pages/satcat-format.html` | `https://celestrak.org/satcat/satcat-format.php` | 2026-12-01T01:38:25Z | 200 | 19,010 | `076e80bd71871e7337619b5a0f5b35cf5f536a6c13db3ab16bbd389d381d64d8` | Documentation of the catalogue's columns and of four of its code lists |
| `celestrak/pages/sources.html` | `https://celestrak.org/satcat/sources.php` | 2026-12-01T01:38:28Z | 200 | 16,617 | `98e711db8fba3e162cbc05e96937743fcd3c2aa558d793cc262c5da937829fd2` | Documentation of the owner codes |
| `celestrak/pages/status.html` | `https://celestrak.org/satcat/status.php` | 2026-12-01T01:38:27Z | 200 | 8,370 | `f1fa74898bbe11f28e5807df9db8c1ac126b29502044b2297b6b0e1e157314e8` | Documentation of the operational status codes |
| `celestrak/satcat.csv` | `https://celestrak.org/pub/satcat.csv` | 2026-12-01T01:39:17Z | 200 | 6,812,699 | `1494b40da6a82e11254cf65a94182e7d879a8b5aa7a7ab9a677e667302374858` | The satellite catalogue: one row for every object catalogued since 1957 |

Response headers as received, saved beside the file: `celestrak/gp_active.headers.txt`, `celestrak/gp_name_deb.headers.txt`, `celestrak/gp_name_rb.headers.txt`, `celestrak/satcat.headers.txt`, `celestrak/pages/satcat-format.headers.txt`, `celestrak/pages/sources.headers.txt`, `celestrak/pages/status.headers.txt`.

- `celestrak/gp_name_deb.csv`: A search by name, not a list of debris. What each object is comes from the catalogue, never from its name. The server named the file `DEB.csv`.
- `celestrak/gp_name_rb.csv`: A search by name, not a list of rocket bodies. What each object is comes from the catalogue, never from its name. The server named the file `R/B.csv`.
- `celestrak/satcat.csv`: The response header gives the file's own date: Last-Modified Mon, 30 Nov 2026 19:13:37 GMT.

## NASA Earth Observatory

Published by NASA for public use, with credit to NASA Earth Observatory. The NASA name and insignia are not used and no endorsement is implied.

| File | Address | Downloaded | Status | Bytes | SHA-256 | What it is |
|---|---|---|---|---|---|---|
| `nasa/BlackMarble_2016_3km.jpg` | `https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg` | 2026-12-01T01:59:38Z | 200 | 8,106,233 | `230aac448ae68c358be433dd518888cccb3a85ccf66f7b44326441c324ad6725` | Earth at Night (Black Marble) 2016 colour map at 3 km a pixel, 13500 by 6750 pixels |
| `nasa/world.topo.bathy.200412.3x5400x2700.jpg` | `https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/december/world.topo.bathy.200412.3x5400x2700.jpg` | 2026-12-01T01:59:36Z | 200 | 2,566,770 | `a9f0088972dee0254610af851c4d6838ca3f2cf79176987e0a5713e2c15ec042` | Blue Marble Next Generation with topography and bathymetry, December 2004, 5400 by 2700 pixels |

- `nasa/BlackMarble_2016_3km.jpg`: The link was read from https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/. The response headers were not saved.
- `nasa/world.topo.bathy.200412.3x5400x2700.jpg`: The link was read from https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/. The response headers were not saved.

## Natural Earth

Public domain. Taken from Natural Earth's own repository, which publishes the GeoJSON form of its files.

| File | Address | Downloaded | Status | Bytes | SHA-256 | What it is |
|---|---|---|---|---|---|---|
| `naturalearth/ne_110m_coastline.geojson` | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_coastline.geojson` | 2026-12-01T01:59:39Z | 200 | 139,907 | `851f581ff5ffb844deed8ae1a9ce22e3c4bb3d74fa342cadb5d8e39b41ae7c3c` | Coastlines at 1:110 million |
| `naturalearth/ne_50m_admin_0_countries.geojson` | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson` | 2026-12-02T08:48:35Z | 200 | 3,083,490 | `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb` | Country outlines at 1:50 million |
| `naturalearth/ne_50m_coastline.geojson` | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_coastline.geojson` | 2026-12-01T01:59:40Z | 200 | 1,640,858 | `271f1c4c1908312bac6b29d158ea1356544beafc129f260005300913aa5ea283` | Coastlines at 1:50 million |
| `naturalearth/ne_50m_geography_marine_polys.geojson` | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_geography_marine_polys.geojson` | 2026-12-02T08:48:37Z | 200 | 1,163,418 | `6fe58083e0cc5c7fad9e396970e28a8580bbd8770cfa4d1d7b5a34423e912f97` | Outlines of oceans, seas, bays and straits at 1:50 million |
| `naturalearth/ne_50m_populated_places_simple.geojson` | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_populated_places_simple.geojson` | 2026-12-01T08:56:55Z | 200 | 850,767 | `8e70756b39fae9bcdc1e332bfc510c024c5edd3a13203ffd20092ee37b61d978` | Cities and towns at 1:50 million, with population |

Response headers as received, saved beside the file: `naturalearth/ne_50m_populated_places_simple.headers.txt`, `naturalearth/ne_50m_admin_0_countries.headers.txt`, `naturalearth/ne_50m_geography_marine_polys.headers.txt`.

- `naturalearth/ne_110m_coastline.geojson`: The response headers were not saved.
- `naturalearth/ne_50m_coastline.geojson`: The response headers were not saved.
