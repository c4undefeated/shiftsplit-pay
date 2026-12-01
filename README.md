# ShiftSplit Pay

A 100% free, client-side **paycheck tax estimator, bill allocator and savings planner**.
No backend, no accounts, no paid APIs — everything runs in the browser.

## Features

- **Two income modes**
  - *I Know My Take-Home*: Weekly, Biweekly, Semi-Monthly, Monthly, or **Alternating Week A / Week B** checks, a one-off "this check" override, and extra side/gig income.
  - *Estimate My Check*: hourly (regular + overtime with editable multiplier, days worked) or annual salary, with 2026 Federal, FICA and **all 50 states + DC** income tax, pre-tax 401(k) and health deductions ($ or %), optional local tax %, and a paystub summary card.
- **2026 tax engine** (annualized paycheck method): federal standard deduction ($16,100 / $32,200 / $24,150) and 10–37% brackets; Social Security 6.2% to $184,500 + Medicare 1.45% (+0.9% over $200k); state flat/progressive tables with deductions, exemptions, credits and employee payroll taxes (CA SDI, NY/NJ/WA/OR/RI programs).
- **Mixed-frequency bill builder**: weekly / biweekly / semi-monthly / monthly / yearly bills normalized to an exact per-paycheck set-aside, plus a rounded "cushion" override showing the buffer built per month and year.
- **Savings strategies** with an automatic "Best Plan For Your Numbers" recommendation: Bills-First Leftover Split (with living-cash floor), Hill & Valley baseline, 50/30/20, 60/20/20, 70/20/10, 80/20 Pay Yourself First, and a Zero-Based allocator.
- **Payday Action Plan** checklist with a daily safe-to-spend budget, a **4-week cash-flow** view (alternating A/B aware), annual projections and an allocation donut.
- **Persistence & sync**: auto-saves to `localStorage`; **Copy Sync Link** puts the whole setup into a compressed `#state=` URL to open on another device; JSON export/import; reset.
- Sample presets: Alternating Shift Worker, Hourly Overtime Worker, Biweekly Salaried.

## Develop

```bash
npm install
npm run dev      # local dev server
npm test         # tax / bill / allocation unit tests
npm run build    # type-check + production build to dist/
```

The build uses a relative base path, so `dist/` can be hosted on any static host.
A GitHub Actions workflow (`.github/workflows/deploy.yml`) publishes to GitHub Pages on pushes to `main`
(enable Pages → "GitHub Actions" in the repository settings).

## Project layout

```
src/lib/tax/engine.ts   federal, FICA, state & paycheck calculations
src/lib/tax/states.ts   2026 state tax table (50 states + DC)
src/lib/frequency.ts    pay/bill frequency normalization
src/lib/plan.ts         strategies, recommendation, projections
src/lib/storage.ts      defaults, presets, localStorage, sync link, sanitizing imports
src/components/         UI sections
```

## Disclaimer

Tax figures are **estimates for budgeting**. Actual withholding depends on your W-4, credits, local taxes and employer payroll settings.
