[Español](README.md) · **English**

# Inflation in Latin America, 2007–2025

An explainer built on real public data: [dashboards.javierforero.co/inflacion-latam/?lang=en](https://dashboards.javierforero.co/inflacion-latam/?lang=en).

The question it answers: **in which Latin American countries does inflation force you to review your prices, and how often?** It shows the annual change in the consumer price index to December in 18 countries, in five tabs with direct links:

| Tab | What it answers |
|---|---|
| `#panorama` | Where each country stands in the year you pick: map, ranking and regional median |
| `#historia` | All 19 years for the 18 countries in a heat table |
| `#pais` | One country's story against the region or another country (`?pais=COL`) |
| `#decidir` | Level and direction, how often to review a fixed price, and what an old price is worth today |
| `#fuentes` | What was corrected, where each country comes from, and the limits of the comparison |

## Data
The starting point is Javier Forero's Kaggle dataset, [*19 Years of Inflation (IPC) in Latino America*](https://www.kaggle.com/datasets/jaforero/inflation-ipc-in-latam), version 16: 338 rows with an institution and link per row, CC BY-SA 4.0 license.

Before publishing, it was compared with the IMF end-of-period series (`PCPIEPCH`), **only to spot differences**. Where there was one, the national institution's release decided. The result is in `data/correcciones.csv`, with the original value, the published value, the source and the reason:

| Type | Cells | Meaning |
|---|---|---|
| `corregido` | 12 | The value did not match the official figure. Includes Mexico 2007–2010, which repeated Panama's values |
| `unificado` | 15 | The same measure is used across the series: December on December for Panama, Metropolitan Lima for Peru |
| `retirado` | 2 | Argentina 2015 and 2016: INDEC did not publish the figure |
| `promedio` | 3 | Panama 2014, 2017 and 2019: the annual average is kept, and marked, because the December change was not found |

Nicaragua and the Dominican Republic have no 2007 or 2008 in the dataset. The [Central American Monetary Council](https://www.secmca.org/wp-content/uploads/2019/02/MacroAnual2009.pdf) (table 3.1) does publish them: 16.9 and 13.8 for Nicaragua; 8.9 and 4.5 for the Dominican Republic. They were not added because they are not in the dataset.

## Files
| File | Role |
|---|---|
| `index.html` | Structure and styles |
| `app.js` | Logic and charts in plain SVG, no external dependencies |
| `inflation-data.js` | Data for the browser. **Generated**, not edited |
| `i18n-en.js` | ES→EN dictionary (Spanish is the key) |
| `latam-map.js` | [Natural Earth](https://www.naturalearthdata.com/) geometry (public domain), the same as `/poblacion-latam/` |
| `data/fuente_kaggle_v16.csv` | The original 338 rows. Kaggle's preview trims long links and texts, so here they end in "..." |
| `data/correcciones.csv` | Every cell that changes, and why |
| `data/inflacion_latam.csv` | The series the dashboard shows, with status, institution and link per cell |
| `tools/build_data.py` | Joins the two inputs and generates the two outputs |

## How to update it
1. Add the new year's rows to the source and, if needed, to `correcciones.csv`.
2. Change `YEARS` and the expected row count in `tools/build_data.py`, then run `python3 inflacion-latam/tools/build_data.py`. The script stops if a declared original value does not match the dataset.
3. Check the texts that name a year (`grep -n 2025 index.html app.js i18n-en.js`) and raise the `?v=` of the `<script>` tags in `index.html`.

## How it is calculated
- **Median and middle half:** quartiles with linear interpolation over the countries with data that year.
- **Months to lose a share *p*:** `12 · ln(1/(1−p)) / ln(1+inflation)`. It assumes the same pace every month. It is not a forecast.
- **Updated amount:** product of `1 + inflation` for each year in between. If a year is missing, it is not calculated.

Javier Forero · [javierforero.co](https://javierforero.co)
