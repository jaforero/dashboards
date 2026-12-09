# Multi-country pipeline: how much is real and where deals are won

[Español](README.md) · [Live demo](https://dashboards.javierforero.co/claude/desempeno-comercial/multipais/?lang=en) · [Original dashboard](../)

A variant of the [B2B Sales Performance](../) dashboard on a different dataset: **1,150 opportunities across 8 countries** (January 2025 to November 2026), with B2B/B2C segment, sector, sale type, lead source and loss reason. The original dashboard is unchanged.

> **Demo data.** The opportunities are simulated and do not belong to real clients.

## What it answers
1. **How much of the open pipeline can you trust?** The CRM weights it at $1.84M (average probability 54%), but the historical win rate is 27.6%. There are **33 stalled opportunities** ($495K nominal, $367K weighted, 32 in Negotiation): open longer than any closed deal of their type. Without them, the honest range is **$799K to $1.48M** (3.7 to 6.9 months of sales).
2. **Where does sales effort pay off?** Only the lead source separates won from lost deals: **Referral 52.9%** (95% CI: 45.1–60.7) versus 23.0% for the rest. Differences by country (p = 0.84), rep (p = 0.98) and sector (p = 0.62) are within chance.

## What this file cannot tell you
There are no targets and no stage-at-loss, so attainment, stage funnel and CRM probability calibration are not computed. The original dashboard has that data.

## Method
- Cut-off date: the latest date in the file (2026-11-30), not today.
- Win rate = won ÷ closed, 95% Wilson interval. Group differences: χ² test of independence without Yates correction.
- Stalled: open longer than the longest closed deal of its sale type (70, 117 and 180 days).
- Everything is computed in the browser (`calc.js`). Figures checked against pandas/scipy.

**Use your data:** in “Data and method”, load a CSV with the same 16 columns. It is processed only in your browser and analytics are switched off before reading it.
