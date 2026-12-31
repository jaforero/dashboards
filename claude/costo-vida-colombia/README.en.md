[Español](README.md) · **English**

# Cost of Living in Colombia

[See the live map](https://dashboards.javierforero.co/claude/costo-vida-colombia/?lang=en)

Interactive map of the cost of a basic basket across **23 cities and metropolitan areas**
in Colombia (44 municipalities). Color = cost index (100 = the year's average city). Circle
size = the domain's urban population. Color covers the full territory of the metro area; the
dot marks the capital. A year filter covers 2021-2025.

![Map view](screenshot.png)

**Cut-off date:** 30 December 2026 · single file: the typeface and the data are embedded;
the only external call is analytics (GA4), which it does not need to work. Spanish and
English, light and dark theme.

## What it measures

DANE's monetary poverty line by geographic domain (2021-2025), in current pesos per capita
per month. It is a **proxy**: the cost of a basic basket for a low-income household, not the
cost of living of an average household. Between extremes there is 62 % in this index (2025);
DANE's Spatial Price Deflator, which compares pure prices, finds 20 %. **Read the ranking,
not the magnitude.**

## Data

| File | Contents |
|---|---|
| `data/archivo_a_nivel_precios_poblacion.csv` | 23 rows: index, pesos, population, coordinates |
| `data/archivo_a_serie_anual.csv` | 115 rows: index and pesos by city, 2021-2025, with a source per row |
| `data/archivo_b_ipc_mensual.csv` | 792 rows: monthly CPI by city, 36 months |
| `data/areas_metropolitanas.csv` | Municipal composition of the 7 metro domains |
| `data/cobertura_cruce.csv` | Price-level ↔ CPI crosswalk by `codigo_divipola` |
| `data/contraste_dep_dane.csv` | Contrast against the Spatial Price Deflator |
| `data/fuentes_inventario.csv` | Source inventory with verdict and URL |
| `data/notas_metodologicas.md` | Assumptions, limits and cut-off date (Spanish) |

## Updating the CPI

Every month, with the two annexes DANE publishes (requires `openpyxl`):

```
python3 claude/costo-vida-colombia/tools/actualizar_ipc.py anex-IPC-CiudadesMensuales-<month>.xlsx anex-IPC-<month>.xlsx
```

The script validates against the official annual change, updates data, text and dates, and stops
without saving if anything does not match. With `--revisar` it only checks.

## Sources

DANE — Monetary poverty 2021-2025 · Municipal population projections by area (2018 census) ·
CPI city annex, November 2026 · DIVIPOLA · National Geostatistical Framework 2018 (simplified
and republished by the `caticoa3/colombia_mapa` repository) · GEIH methodological note for
metro-area composition.
