# CardWise - Credit Card Rewards Optimizer

A web platform for credit card rewards enthusiasts to manage cards, track benefits, find the best card for every purchase, and maximize cashback/points value.

## Features

### Dashboard
- Rewards-focused overview: active cards, annual fees vs benefits net value, unused benefits count
- **Signup bonus progress** — click progress bar to update spend, auto-marks complete
- **Upcoming payments** — next due dates with amounts
- **Unused benefits** — one-click "Use" toggle + "hide" for benefits you don't care about
- **Which Card to Use** — top categories with best card, customizable category selection
- Draggable module ordering, show/hide modules via edit mode
- Dark/light theme toggle

### My Cards
- Cards grouped by issuer with draggable company groups
- Drag to reorder cards within each group
- Click any card to open detail popup (Esc to close)
- Batch select & delete via "Manage" mode
- **Show points/miles as %** toggle — converts multipliers to effective cashback % globally
- 58 pre-built card templates (Chase, Amex, Capital One, Citi, Discover, Wells Fargo, US Bank, BofA, Bilt, Alaska Airlines) with auto-fill on creation

### Card Detail (Popup)
- **Inline editable stats** — click Statement, Due Day, or Annual Fee to edit in place
- **Reward program info** with cents-per-point valuation (美卡论坛 source)
- **Relationship multiplier** — click to set (e.g. BofA Preferred Rewards 1.75x), affects effective rate display
- **Cashback rules** with base rate + bonus rate model: `effective = base × multiplier + bonus`
- Draggable rule/benefit ordering, click any row to edit
- Edit mode with checkboxes for batch delete
- **Benefits** with Used/Unused/Hidden/Always On status, auto-reset on schedule
- **Signup bonus** with progress tracking and completion toggle
- Full card edit modal for all fields

### Best Card Finder
- All spending categories with top 3 cards ranked by **effective value** (accounts for point valuations + relationship multiplier)
- Draggable category panels, order persisted
- Shows effective % or ¢/$ with base rate breakdown

### Benefits Page
- All benefits across all cards, grouped by category
- Monthly used/total stats + annual totals
- Per-period values ($/mo, $/qtr) alongside annual
- Click to toggle Used/Unused, passive perks show "Always On"
- Hidden benefits displayed but clearly marked

### Payments Timeline
- Chronological vertical timeline with "Today" marker
- Date markers at 15th and end of month
- Summary buckets: due in 3d, 7d, by 15th, by end of month
- Click any payment to open card detail
- Auto-clears statement balance to "Pending" on due date (once per cycle)

## Data Model

### Reward Programs
- 17 programs with 美卡论坛 valuations (Chase UR 1.6cpp, Amex MR 1.6cpp, Hyatt 1.6cpp, etc.)
- User can override valuations per program

### Cards
- `relationship_multiplier` — BofA Preferred Rewards, etc.
- `balance_status` — "current" or "pending" (auto-clears on due date)
- Linked to reward programs for effective value calculations

### Cashback Rules
- `reward_rate` (base, affected by multiplier) + `bonus_rate` (not affected)
- Rotating quarterly support with per-quarter caps
- `sort_order` for custom ordering

### Benefits
- `is_actionable` — true for claimable credits, false for passive perks (insurance, warranty)
- `is_hidden` — hidden from dashboard but visible in detail/benefits page
- `reset_period` — monthly/quarterly/semi_annual/annual/none
- Auto-reset: `is_used` flips back to false when `reset_date` passes, date advances to next period

## Tech Stack

- **Frontend**: React 19 + TypeScript (Vite), dnd-kit, lucide-react
- **Backend**: Python FastAPI
- **Database**: PostgreSQL

## Setup

### Prerequisites
- Node.js 18+
- Python 3.10+
- PostgreSQL running locally

### 1. Database
```bash
createdb cardwise
```

### 2. Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env

# Seed sample data (5 cards + 17 reward programs)
python -m seed

# Start server
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Card Templates

58 pre-built templates sourced from 美卡论坛 (uscreditcardguide.com):

- **Chase** (11): Sapphire Preferred/Reserve, Freedom/Flex/Unlimited, Freedom (legacy), Ink Business Preferred/Cash/Unlimited, World of Hyatt, IHG Premier, Marriott Boundless, United Explorer/Gateway, Southwest Priority
- **American Express** (14): Gold, Platinum, Green, Graphite, EveryDay, Blue Cash Preferred/Everyday, Business Gold/Platinum, Delta Gold/Platinum/Reserve, Hilton Honors/Surpass/Aspire, Marriott Bonvoy/Brilliant/Bevy/Business
- **Capital One** (4): Venture X, Venture, VentureOne, SavorOne, Quicksilver
- **Citi** (5): Double Cash, Custom Cash, Strata Premier, Strata Elite, AAdvantage Platinum Select
- **Others**: Discover it, Wells Fargo Active Cash/Autograph/Autograph Journey, US Bank Altitude Go/Connect/Reserve/Cash+, BofA Customized Cash/Premium Rewards/Unlimited Cash/Alaska Atmos Ascent/Summit, Bilt Mastercard
