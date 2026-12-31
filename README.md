# Lowpoint MRR

Forecast your subscription revenue inside a note. Write a few lines in an `mrr` code block and see MRR and ARR month by month, where churn caps your growth, LTV, LTV:CAC, CAC payback and the month you reach your revenue goal. Add what if scenarios (lower churn, a price change, more new customers) and compare them on one chart.

![Lowpoint MRR](images/screenshot.png)

## Quick start

Run the command **Lowpoint MRR: Insert an MRR forecast**, or write:

````
```mrr
currency: USD
start: 2027-01
months: 24
mrr: 4200
customers: 60
new customers: 12
new growth: 4%
churn: 3%
expansion: 0.5%
price: 70
cac: 350
gross margin: 80%
goal: 10000
scenario | Lower churn | churn 2%
scenario | Price up | price 89, new customers -10%
```
````

## Block format

| Line | Meaning |
| --- | --- |
| `mrr: 4200` | Monthly recurring revenue today |
| `customers: 60` | Paying customers today |
| `new customers: 12` | New customers per month |
| `new growth: 4%` | Monthly growth of new customers (optional) |
| `churn: 3%` | Share of customers (and their MRR) lost each month |
| `expansion: 0.5%` | Net upgrades minus downgrades on the MRR that stays (can be negative) |
| `price: 70` | Monthly price paid by new customers (default: mrr / customers) |
| `cac: 350` | Cost to acquire one customer (optional, for LTV:CAC and payback) |
| `gross margin: 80%` | Used for LTV and payback (default 100%) |
| `goal: 10000` | MRR goal; shows the month you reach it |
| `months: 24` | Forecast length, 1 to 120 |
| `start: 2027-01` | First month (default: this month) |
| `scenario \| name \| changes` | Comma separated changes: `churn 2%` sets, `churn -1%` adds points, `price 89` sets, `price +10%` scales, `new customers +5` adds |

Lines starting with `#` and text after ` #` are comments.

## How it calculates

Each month churn removes its share of customers and MRR, expansion grows the MRR that stays, and new customers join at the price. LTV = price x gross margin / churn. CAC payback = CAC / (price x gross margin), using the price new customers pay. Quick ratio = (new + expansion MRR) / churned MRR in the first month. With flat new customers, growth stalls near new customers / churn.

## Lowpoint Pro (optional, paid)

The forecast is free and complete. [Lowpoint Pro](https://machinebout.gumroad.com/l/lowpoint-pro-obsidian) (US$12, one time) adds two buttons under each block: **Copy as Markdown** (summary and scenario table, ready to paste into an investor update or a monthly review) and **Export CSV** (saves the month by month table next to your note for Excel or Google Sheets). The same key works in Lowpoint Cash Flow, Runway, Break Even, Rate and Hire, and includes 6 ready money notes. Without a key the buttons only explain Pro.

To turn Pro on, paste your key in Settings > Lowpoint MRR and press Verify.

## Privacy and network use

Everything is calculated in your vault. The plugin collects nothing, has no telemetry and needs no account. It makes exactly one kind of network request: when YOU press Verify for a Lowpoint Pro license key, the key and the product id are sent to Gumroad's license API (`https://api.gumroad.com/v2/licenses/verify`) to confirm the purchase. Nothing else is ever sent.

## Related

New: [Lowpoint Price](https://community.obsidian.md/plugins/lowpoint-price) (what a price increase or a discount does to profit), [Lowpoint Sales Goal](https://community.obsidian.md/plugins/lowpoint-sales-goal) (leads and deals needed for a revenue goal) and [Lowpoint Cash Cycle](https://community.obsidian.md/plugins/lowpoint-cash-cycle) (cash tied up in unpaid invoices and stock). The same Lowpoint Pro key works in all of them.

Other free Lowpoint plugins: [Lowpoint Cash Flow](https://community.obsidian.md/plugins/lowpoint-cash-flow) (13 week cash forecast), [Lowpoint Runway](https://community.obsidian.md/plugins/lowpoint-runway) (runway and burn rate), [Lowpoint Break Even](https://community.obsidian.md/plugins/lowpoint-break-even) (break even and pricing), [Lowpoint Rate](https://community.obsidian.md/plugins/lowpoint-rate) (freelance rate), [Lowpoint Hire](https://community.obsidian.md/plugins/lowpoint-hire) (hiring cost).

## License

MIT

## Support

This plugin is free and stays free. If it saves you time, you can leave a tip of any amount here: https://machinebout.gumroad.com/l/support-obsidian-plugins . A tip unlocks nothing; it helps pay for fixes and new features.
