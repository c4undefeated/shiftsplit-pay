# ShiftSplit Pay

A 100% free, client-side **paycheck tax estimator, bill allocator and savings planner**.
No backend, no accounts, no paid APIs — everything runs in the browser.

## Features

- **Home / landing view** for first-time visitors: hero, a 4-tab "Pick Your Money Struggle" widget (Always Low Between Checks · Working Extra & Still Behind · Hours Swing Every Week · Trying to Save Without Going Broke) with sliders and Panic Way vs ShiftSplit Way comparisons built on the app's own bill-slice and living-floor math, a one-tap "Load These Numbers Into My Calculator", feature grid, 3-step payday reset and install callout. Returning users (saved paycheck/bill data), sync links and the installed app open straight into the calculator; the header's Home / How It Works button brings the landing page back.

- **Two income modes**
  - *I Know My Take-Home*, three modes:
    - **Fixed / Steady** — same check every payday (Weekly, Biweekly, Semi-Monthly, Monthly).
    - **Alternating** — Week A / Week B checks with your own labels (e.g. "36-Hr Week" / "48-Hr Week").
    - **Swing / Rotating** — 2-2-3, 4-on/4-off (simulated against the real calendar) or a custom short/long pattern, on weekly or biweekly pay.
    - Plus a one-off "this check" override and extra side/gig income.
  - *Estimate My Check*: hourly or annual salary for a Weekly / Biweekly / Semi-Monthly / Monthly pay session. Enter total hours and **overtime auto-splits** after 40 hrs/week (biweekly: after 80 per check, or after 40 in each week), with a 1.5× / 2.0× / custom multiplier — or enter regular + OT hours manually. A breakdown line shows regular and overtime pay, then 2026 Federal, FICA and **all 50 states + DC** tax, pre-tax 401(k)/health deductions, optional local tax %, and a paystub card.
- **2026 tax engine** (annualized paycheck method): federal standard deduction ($16,100 / $32,200 / $24,150) and 10–37% brackets; Social Security 6.2% to $184,500 + Medicare 1.45% (+0.9% over $200k); state flat/progressive tables with deductions, exemptions, credits and employee payroll taxes (CA SDI, NY/NJ/WA/OR/RI programs).
- **Mixed-frequency bill builder**: weekly / biweekly / semi-monthly / monthly / yearly bills normalized to an exact per-paycheck set-aside, plus a rounded "cushion" override showing the buffer built per month and year.
- **Savings strategies** with an automatic "Best Plan For Your Numbers" recommendation: Bills-First Leftover Split (with living-cash floor), Hill & Valley baseline, 50/30/20, 60/20/20, 70/20/10, 80/20 Pay Yourself First, and a Zero-Based allocator.
- **Payday Action Plan** checklist with a daily safe-to-spend budget, a **4-week cash-flow** view (alternating A/B aware), annual projections and an allocation donut.
- **Pay Calendar** (inside Your Paycheck): a "Next Payday: Fri, Dec 4 • 3 days away" countdown and a month grid with 48px date cells. Tap any day (or use the date picker) to set your next payday; every payday after it is filled in for weekly, biweekly, semi-monthly, monthly, alternating Week A/B and swing rotations, color-coded by check. Tap a payday to add **extra hours** (rate × 1.5/2.0 minus tax — exact 2026 tax math when using the hourly estimator) or a **one-time exact check**; the date gets a gold +OT / $ badge and the Payday Action Plan switches to that check while every other payday stays on schedule. Wishlist and purchase targets show the real payday they land on ("Ready by Fri, Apr 30").
- **Can I Afford This?**
  - *New Recurring Bill*: weekly impact, a Comfortable / Pushing It / Over Budget verdict tested against every check in your cycle (short and long weeks) and your minimum living floor, the exact monthly/weekly reduction needed to make it comfortable, and a before/after split.
  - *One-Time Purchase*: buy-now vs. dips-your-cushion vs. not-yet, with a safe weekly save plan (10–100% of your weekly savings slice), weeks to go and a target payday.
- **Minimum Weekly Living Floor (Auto / Custom)**: auto-set to 35% of the cash left after bills on your smallest check (min $50, max 75% of it, −40% if food/gas is already a bill), or type your own and tap Reset to Auto to go back. Every savings rule and every affordability/goal calculation protects it.
- **Save Fresh or Use Existing Savings**: purchases and wishlist items can be funded fresh from future paychecks (default — your main savings balance is never counted or touched, with an optional "already set aside" amount) or from current savings minus a safety cushion.
- **"When do I want it?" goals**: pick a target date (or 2 Weeks / 1 Month / 6 Weeks / 2 Months / 3 Months) on a mini calendar that highlights each payday until then. A comfort-weighted plan takes a small slice on short weeks (≤ 25% of that check's savings transfer) and more on long weeks, never below the living floor, rated Comfortable (≤ 35% of your savings capacity), Pushing It (≤ 75%) or Too Soon — with a one-tap switch to the earliest comfortable payday. Wishlist cards show the target, "Set aside $X on short weeks / $Y on long weeks", the comfort badge, and a Log Progress button (with undo) for each payday.
- **My Private Wishlist**: camera or photo-library images compressed on-device (600px, JPEG 0.75) into IndexedDB, price, priority, % funded bar, safe weekly save and ready-in estimate per item, and one-tap "Check Affordability".
- **Privacy**: savings balance, wishlist and photos are stored only on the device (separate localStorage key + IndexedDB), with a show/hide eye toggle, and are never included in sync links or JSON exports.
- **Installable app (PWA)**: web app manifest, iOS standalone meta tags, Home Screen icons (192/512/maskable/180 apple-touch), and an offline-first service worker — after the first visit it launches instantly and works with no connection. A dismissible install card offers a one-tap install on Android/Chrome and step-by-step "Add to Home Screen" instructions on iPhone/iPad; it hides when already installed, and an Install icon in the header reopens the instructions.
- **Mobile-first UX**: native-style bottom tab bar (Paycheck · Bills · Savings Plan · Can I Afford? · Wishlist), a sticky payday pill with this check's Bills / Save / Live amounts, 44px+ tap targets, 16px inputs (no iOS auto-zoom) with numeric keypads, safe-area padding for the notch and home bar, and no sideways scrolling from 375px phones up.
- **Persistence & sync**: auto-saves to `localStorage`; **Copy Sync Link** puts the whole setup into a compressed `#state=` URL to open on another device; JSON export/import; reset.
- Sample presets: Alternating Shift Worker, Swing Shift (2-2-3), Hourly Overtime Worker, Biweekly Salaried.
- Saved data and sync links from earlier versions are migrated automatically.

## Develop

```bash
npm install
npm run dev      # local dev server
npm test         # tax / bill / allocation unit tests
npm run build    # type-check + production build to dist/
```

The build uses a relative base path, so `dist/` can be hosted on any static host.
On Vercel use the **Vite** preset (build `npm run build`, output `dist`); `vercel.json` makes sure `sw.js` is never cached so app updates roll out.
The service worker only registers in production builds (`npm run build && npm run preview` to test offline locally).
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
