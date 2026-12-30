[Español](README.md) · **English**

# AI Dashboards · Javier Forero

Two portfolios of **decision dashboards** built with AI under a single analytical direction: one with **Claude**, the other with **ChatGPT Work**. They don't just plot: they interpret, diagnose and turn data into decisions.

**▶️ Home (pick one of the two AIs):** `https://dashboards.javierforero.co/`

The whole site is **bilingual ES/EN** with a single switcher in the top bar. The chosen language persists across dashboards (`localStorage`) and is reflected in the URL (`?lang=en`), so a shared link keeps its language.

## Structure
```
/                            → selector: choose a portfolio (Claude · ChatGPT)
/claude/                     → hub for the portfolio built with Claude
/claude/sla-operaciones/     → SLA Compliance · B2B Operations
/claude/pulso-financiero/    → Financial Pulse · Corporate Finance
/claude/desempeno-comercial/ → Sales Performance · B2B Leadership
/claude/desempeno-comercial/multipais/ → Multi-country variant · 1,150 opportunities across 8 countries (demo data)
/claude/grafo-conocimiento/  → Knowledge graph · Markdown notes as a navigable network (GitHub, WordPress or local folder)
/claude/costo-vida-colombia/ → Explainer · Cost of living by city in Colombia (DANE 2025)
/ia-compute/                 → Explainer · The acceleration of AI compute (1958–2026)
/tasas-cambio/               → Explainer · Official central-bank exchange rates (Mexico, Colombia, Argentina, Brazil, Chile, Uruguay, Peru)
/poblacion-latam/            → Explainer · Official population of Latin America (20 countries, series and projections)
/inflacion-latam/            → Explainer · Inflation in Latin America 2007–2025 (18 countries, official figures and a corrections log)
/adopcion-ia/                → Template · Enterprise AI adoption: four questions, eight metrics (illustrative case with hypothetical data)
/longevidad/                 → Personal tool · Biological and physiological age calculator (entry page with consent-only GA4; the calculator at /longevidad/calculadora/ does not track)
```
The **ChatGPT Work** portfolio lives on an external site: `https://javier-dashboards.jforero.chatgpt.site/` (its English version at `/en`).

> The old URLs `/(sla-operaciones|pulso-financiero)/` redirect automatically to their new path under `/claude/`, so shared links don't break.

## Two kinds of content — don't conflate them

This repository hosts two things with different purposes, data and quality bars. The distinction is deliberate and must stay visible to the visitor.

| | **Consulting demo** | **Public explainer** |
|---|---|---|
| **Location** | `/claude/<case>/` | root: `/<piece>/` |
| **Data** | Fictional or anonymised, built for the case | Public, real, with a cited and verifiable source |
| **Purpose** | Demonstrate analytical and product capability to a prospective client | Explain a phenomenon and circulate openly (LinkedIn, POVs) |
| **Interaction** | Filters, bring-your-own-data, Q&A, decision governance | Exploring a single narrative; no data upload |
| **Quality bar** | That the dashboard's mechanics are credible and the decision actionable | That **every figure is traceable** to its source and its uncertainty is stated |
| **Risk if conflated** | A reader takes fictional data for real | A client judges it an incomplete demo because it has no filters |

## Claude portfolio · consulting demos
Demonstration data, except where stated otherwise. No figure corresponds to a real client.

| Dashboard | Description | Link |
|---|---|---|
| **SLA Compliance · B2B Operations** | 8 layers, alerts, breakpoint diagnosis, governance, conversational Q&A and an exportable brief. **Upload your own SLA data (CSV/XLSX)**: automatic breakpoint detection, monthly continuity validation and a full recalculation in the browser. | [`/claude/sla-operaciones/`](./claude/sla-operaciones/) |
| **Financial Pulse · Corporate Finance** | Growth, margin, cash and liquidity with a price-volume bridge. **Four forecasting models compared blind** (decomposition, Holt-Winters, Fourier regression and SARIMA) with rolling-origin validation and a naïve benchmark. Smart KPIs, governance and an exportable brief. **Three data sources** (simulated demo · real company · your own data), **monthly and quarterly** support, and results export to Excel/CSV. | [`/claude/pulso-financiero/`](./claude/pulso-financiero/) |
| **Sales Performance · B2B Leadership** | Revenue vs. target by rep and region, a funnel diagnosis that isolates the bottleneck at Proposal, a pipeline weighted by empirical close probability, backtested forecasting and deterministic conversational Q&A, with decision governance. | [`/claude/desempeno-comercial/`](./claude/desempeno-comercial/) |
| **Multi-country pipeline · how much is real and where deals are won** | A variant of Sales Performance on a different dataset: **1,150 opportunities across 8 countries** (Jan 2025 to Nov 2026). It sets 33 stalled opportunities aside to give an honest pipeline range and compares win rate by lead source, country, rep and sector with 95% Wilson intervals and χ². Accepts your own CSV (16 columns), processed only in the browser. | [`/claude/desempeno-comercial/multipais/`](./claude/desempeno-comercial/multipais/) |
| **Knowledge graph · notes as a navigable network** | Paste a GitHub repository, type the address of a WordPress blog or pick a folder: every Markdown note is a node and every link a relationship (inline links, wikilinks, `prerequisites`, `related_chapters`). Backlinks with the sentence that connects them, a 2-hop local graph, filters by link type, status, tag and language, and a diagnosis of broken links and orphan notes. **Live demo with the Health Insurance Reserving Handbook**, refreshed daily by a GitHub Action; files from a local folder never leave the browser. | [`/claude/grafo-conocimiento/`](./claude/grafo-conocimiento/) |

## Explainers · verifiable public data

> **Stated exception.** By the rule above an explainer would live at the root. *Cost of Living in Colombia* sits under `/claude/` as an editorial decision: it was built with Claude and published in that hub. Its data is still public and traceable, and the hub card shows it in the explainers section, separate from the demos.
Real data from cited sources. Every figure states its level of evidence.

| Piece | Description | Source | Link |
|---|---|---|---|
| **Cost of Living in Colombia · 23 cities** | How expensive the basic basket is in each city against the average city. A georeferenced map over the National Geostatistical Framework: color covers the territory actually measured —the municipality or the full metro area— and circle size the urban population; the department's soft tone is context only, and the nine departments with no measured city stay grey. Tooltip with 36 months of CPI. **It states its own limit**: the index is a proxy built on the monetary poverty line and spreads 62 % between extremes against 20 % for DANE's Spatial Price Deflator, so it communicates ranking, not magnitude. | [DANE](https://www.dane.gov.co/files/operaciones/PM/pres-PM-2025.pdf) · Monetary poverty 2025, CPI, 2018 census, DIVIPOLA, MGN 2018 | [`/claude/costo-vida-colombia/`](./claude/costo-vida-colombia/) |
| **The acceleration of AI compute · 1958–2026** | 68 years of training compute, from Rosenblatt's artificial neuron to the frontier models of 2026. 72 models, each with its **stated level of evidence** (published · confirmed · likely · speculative · trend). Logarithmic scale, the EU AI Act systemic-risk threshold (10²⁶ FLOP) and an explicit contrast with Moore's Law. | [Epoch AI](https://epoch.ai/data/ai-models) · CC BY | [`/ia-compute/`](./ia-compute/) |
| **Official exchange rates · Mexico, Colombia, Argentina, Brazil, Chile, Uruguay and Peru** | How much is each currency worth against the others today, and how far is it from its recent behaviour? A list with flags and the latest official value of each series, next to the history of the chosen rate, full daily history with weekends and holidays flagged, a base-100 comparison, changes and a converter. **No server:** it reads the data repository's JSON files live (raw.githubusercontent with a jsDelivr fallback), and every figure carries its date and source. Cross rates between MXN, COP, ARS, BRL, CLP, UYU and PEN are labelled **calculated**. **Resources (in Spanish):** [YouTube video «Hice este Dashboard con Claude Design (Sin Ser Diseñador)»](https://youtu.be/zOTZKeb0lCs) · [article «Claude Dashboards no reemplaza tus tableros: pone a prueba tus datos»](https://javierforero.co/2026/10/10/claude-dashboards-analitica-conversacional/). | [Bank of Mexico](https://www.banxico.org.mx/SieAPIRest/service/v1/) (FIX) · [Banco de la República](https://suameca.banrep.gov.co/estadisticas-economicas/) (TRM) · [BCRA](https://www.bcra.gob.ar/archivos/Catalogo/Content/files/pdf/estadisticascambiarias-v1.pdf) (A 3500) · [BCB](https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/documentacao) (PTAX) · [BCCh](https://si3.bcentral.cl/estadisticas/Principal1/Web_Services/documentacion.html) (observed dollar) · [BCU](https://www.bcu.gub.uy/Estadisticas-e-Indicadores/Paginas/Cotizaciones.aspx) (interbank rate) · [BCRP](https://estadisticas.bcrp.gob.pe/estadisticas/series/ayuda/api) (interbank selling rate) · processed in [`fx-bancos-centrales`](https://github.com/jaforero/fx-bancos-centrales) | [`/tasas-cambio/`](./tasas-cambio/) |
| **Official population of Latin America · series and projections** | How many people live in the region, according to those mandated to count them? In tabs: **the regional total of the 20 countries as a reference**, a map with a year selector, a country series with visible breaks, **population pyramids of each country against the region**, the aging index, a base-100 index, growth and peak-population year. **No server:** it reads the data repository's JSON files live (raw.githubusercontent with jsDelivr backup). Every figure carries its institution, vintage and raw file; the UN serves only as a declared fallback, and countries without a verifiable source stay **pending, never filled in**. | National institutes · [UN WPP 2024](https://population.un.org/wpp/) 2024 Rev. as fallback · processed in [`latam-population-official`](https://github.com/jaforero/latam-population-official) | [`/poblacion-latam/`](./poblacion-latam/) |
| **Inflation in Latin America · 2007–2025** | In which countries does inflation force you to review your prices, and how often? Annual inflation to December in 18 countries across five tabs: map and ranking by year, **19 years in one heat table**, each country's story against the regional median, and a decision tab with level and direction, how many months a fixed price holds, and a calculator to update an amount. **Corrections in view:** 27 dataset values corrected and 2 withdrawn after checking against national sources, each with its original and its link. No external dependencies. **Resource:** [article “Inflación en América Latina 2025” (in Spanish)](https://javierforero.co/2026/06/15/inflacion-america-latina-2025/). | Statistics institutes and central banks of each country · own dataset on [Kaggle](https://www.kaggle.com/datasets/jaforero/inflation-ipc-in-latam) (CC BY-SA 4.0) | [`/inflacion-latam/`](./inflacion-latam/) |
| **AI adoption · four questions, eight metrics** | Does your company have AI, use it, build it into its processes and get results? Eight metrics computed from system records, never from surveys: access, activation, habitual use, process coverage, workflow integration, outcome against a comparison group, quality and net time. Every card opens its formula, its rows and an aggregated download. **It is also a template:** five CSV files the reader fills in and loads; they are processed in the browser and never sent or stored. No composite index, no traffic lights, no per-person data. **Resource:** [article «Medir la adopción de IA: no es un porcentaje, son cuatro preguntas»](https://javierforero.co/2026/11/14/medir-adopcion-ia-kpis/) (Spanish and English on the same page). | **Illustrative case with hypothetical data** (Northgate Supply, a distributor that does not exist) · author's own framework, not a standard | [`/adopcion-ia/`](./adopcion-ia/) |

## Forecasting methodology (Financial Pulse)

There is no model that is good for every series: there is the one that gets it least wrong on *yours*. That is why the dashboard **compares four models on each series** instead of fixing one:

| Model | What it assumes | When it wins |
|---|---|---|
| **Decomposition** | Linear trend + a stable seasonal index | Series with a clean trend and regular seasonality |
| **Holt-Winters** | Level, trend and seasonality that adapt | When the business changes pace |
| **Seasonal regression (Fourier)** | The annual cycle as a sum of harmonics; K chosen by AICc | Short or noisy history; few parameters |
| **SARIMA (p,1,q)(P,1,Q)ₘ** | Memory left in the errors after differencing | Series with inertia and carry-over |

**Validation protocol.** Each model is retrained at several splits in time (rolling origin) and forecasts the following periods blind; the errors (MAPE, MAE, RMSE) are averaged and contrasted against a **seasonal naïve method**. A model that cannot beat that benchmark adds no value, and the dashboard says so.

**Stated limitation.** With short histories every selection criterion is noisy: if two models sit within ~0.5 MAPE points, the difference may not be real. The min-max range across splits makes that fragility visible.

## How to add new content

**Consulting demo** (an explorable business case):
1. Create a sibling folder inside `claude/` (e.g. `claude/inventory/`) with its own `index.html`.
2. Duplicate a card in `claude/index.html`; change the title, description, chips and link.
3. Add the URL to `sitemap.xml` and a row to the demos table.
4. Mark translatable text with `data-i18n` and add its pairs to the `TR` dictionary.
5. Commit + push. It goes live at `https://dashboards.javierforero.co/claude/<folder>/`.

**Explainer** (one argument, public data):
1. Create the folder at the **root** (e.g. `ia-compute/`) with its own `index.html`.
2. Link it from `claude/index.html` in its own section, **visually separated from the demos**, so nobody mistakes real data for demonstration data.
3. Add the URL to `sitemap.xml` and a row to the explainers table.
4. Check that `canonical`, `og:url`, `hreflang` and the GA4 `content_group` point to the root path.
5. Every published figure must carry a cited source **on the page itself**, not only in the README.

## Technical conventions
- **Bilingual**: one ES→EN map per page, with Spanish as the key. The switcher writes `jf-lang` and `iac_lang` to `localStorage` so the language persists across the whole portfolio. Every page declares `hreflang` es/en/x-default.
- **Typography**: the only font available in the repo is `IgraSans.otf`, duplicated in `assets/fonts/` and `fonts/`. There are no `.woff` or `.woff2` versions. New pages must declare `@font-face` with `format('opentype')` and all four paths, or embed the font as base64.
- **No `rel=preload` for fonts**: it doesn't accept a fallback list and produces a 404 in the console if the path changes.
- **Social image**: `og-image.png` (1200×630) lives at the root and is generic to the site.
- **Analytics**: GA4 `G-MQ3K8EVKV0` on every published page, each with its own `content_group` so they can be separated in reports. Offline versions exclude it on purpose.
- **Zero metric hallucination**: every published figure must be traceable to a cited source. A target is never presented as an achievement.

## Automated tests
Every push to `main` (and every pull request, every Monday or by hand from *Actions*) runs `.github/workflows/smoke-dashboards.yml`: it opens each page in Chromium and checks JavaScript errors, charts that don't fit their card after switching tabs or resizing, horizontal overflow on mobile, Spanish left in the English version, links, the offline versions without a network, and `sitemap.xml`. If anything fails, the run turns red and GitHub sends an email. When you add a page, add it to the `PAGES` array in `.github/smoke/smoke.js`. Details (in Spanish) in [`.github/smoke/README.md`](.github/smoke/README.md).

## Publishing (GitHub Pages)
Settings → Pages → *Deploy from a branch* → `main` / `/ (root)`. The `CNAME` is at the root. **There is no `.nojekyll`**: it isn't needed today because no path starts with `_`, but add it before creating one that does.

## Author
**Javier Forero** — [javierforero.co](https://javierforero.co) · [LinkedIn](https://www.linkedin.com/in/jforero/) · [GitHub](https://github.com/jaforero)

## Licence
MIT (code). The IgraSans typeface belongs to its owner and is not covered by the licence. The Epoch AI data used in `/ia-compute/` is distributed under Creative Commons BY.
