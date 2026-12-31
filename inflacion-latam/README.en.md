[Español](README.md) · **English**

# Inflation in Latin America, 2007–2025

An explainer built on real public data: [dashboards.javierforero.co/inflacion-latam/?lang=en](https://dashboards.javierforero.co/inflacion-latam/?lang=en).

The question it answers: **in which Latin American countries does inflation force you to review your prices, and how often?** It shows annual inflation (consumer price index) in 18 countries, in five tabs with direct links:

| Tab | What it answers |
|---|---|
| `#panorama` | Where each country stands in the year you pick: map, ranking and regional median |
| `#historia` | All 19 years for the 18 countries in a heat table |
| `#pais` | One country's story against the region or another country (`?pais=COL`) |
| `#decidir` | Level and direction, how often to review a fixed price, and what an old price is worth today |
| `#fuentes` | Where each country comes from, and the limits of the comparison |

## Data
**Single source:** Javier Forero's Kaggle dataset, [*19 Years of Inflation (IPC) in Latino America*](https://www.kaggle.com/datasets/jaforero/inflation-ipc-in-latam), version 18. It has 342 rows (18 countries by 19 years; Argentina 2015 and 2016 are empty because there is no official annual change) taken from each country's official institution, with an institution and link per row, under a CC BY-SA 4.0 license.

The dashboard shows those values **unchanged** and does not fill them in or mix them with other sources. If a figure must change, it changes in the dataset first. `tools/build_data.py` checks that the output is identical to the CSV and stops if anything differs.

## Files
| File | Role |
|---|---|
| `index.html` | Structure and styles |
| `app.js` | Logic and charts in plain SVG, no external dependencies |
| `inflation-data.js` | Data for the browser. **Generated**, not edited |
| `i18n-en.js` | ES→EN dictionary (Spanish is the key) |
| `latam-map.js` | [Natural Earth](https://www.naturalearthdata.com/) geometry (public domain), the same as `/poblacion-latam/` |
| `data/Inflation.csv` | The Kaggle file, byte for byte (SHA-256 `60989ece…f00170`) |
| `tools/build_data.py` | Turns the CSV into `inflation-data.js` and checks that they are identical |

## How to update it
1. Publish the new version on Kaggle and replace the CSV in `data/`.
2. Change `ROWS` and `YEARS` in `tools/build_data.py`, then run `python3 inflacion-latam/tools/build_data.py`.
3. Check the texts that name a year (`grep -n 2025 index.html app.js i18n-en.js`) and raise the `?v=` of the `<script>` tags in `index.html`.

## How it is calculated
- **Median and middle half:** quartiles with linear interpolation over the countries with data that year.
- **Months to lose a share *p*:** `12 · ln(1/(1−p)) / ln(1+inflation)`. It assumes the same pace every month. It is not a forecast.
- **Updated amount:** product of `1 + inflation` for each year in between. If a year is missing, it is not calculated.

Javier Forero · [javierforero.co](https://javierforero.co)
