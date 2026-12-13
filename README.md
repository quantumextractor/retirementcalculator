# Spokane Firefighters Retirement Planner
A retirement planning tool for Spokane Firefighters with LEOFF 2 pension and 457(b) savings estimates.
I will have inputs for people to estimate their pension benefit and forecast their 457b plan as well as their financial needs for retirement.
The goal is to have the app tell users how much more they may need to save to meet their retirement goals.

## Run the app

Open `index.html` in a browser. The app is a standalone HTML, CSS, and JavaScript page; no install or build step is required.

## Pension estimate

Enter age at hire, current age, planned age to leave service, and estimated annual final average salary (FAS). The app automatically chooses when payments begin based on the entered age and estimated service:

- Full retirement is estimated for age 53 or older with at least 5 service years. Early retirement is estimated for ages 50–52 with at least 20 service years. In either case, payments are assumed to start when the member leaves service.
- If not eligible at the age entered but with at least 5 service years, the estimate assumes the member leaves service and collects later: age 50 for 20+ service years, or age 53 for 5–19 service years.
- With fewer than 5 service years, no pension estimate is shown.

Estimated service is the planned age to leave service minus age at hire. The estimated calendar year is the current year plus the difference between planned age and current age.

The initial multiplier applies 2% to each service year, with an additional 0.5% for each service year from 16 through 25. Years 26 and onward use 2% per year. The estimated annual pension is FAS multiplied by this rate and adjusted by any early-retirement reduction; the monthly estimate is the annual amount divided by 12.

Early retirement has a 9% reduction at age 50, 6% at age 51, and 3% at age 52. These reductions apply both to direct early retirement and deferred collection at the corresponding ages.

For deferred benefits, the app estimates purchasing power at collection by applying a fixed 3% annual inflation assumption to the period from separation to collection. With at least 20 years of service at separation, benefit indexing raises the deferred benefit 3% a year until collection (set in `settings.js`), which offsets the inflation assumption; with fewer years the benefit is not indexed and loses buying power. This does not include the first full year without a COLA or project COLAs after collection. FAS is used in today's dollars, and future salary growth is not projected. This is a preliminary planning estimate, not an official LEOFF 2 benefit quote; it uses whole-year ages and does not yet account for additional plan rules or adjustments.

## 457(b) balance projection

Enter your Traditional and Roth balances, your contribution to each per paycheck, and the expected annual return. Past contributions are optional; when entered, the breakdown splits today's balance into contributions and growth. The projection period is the number of years from current age to planned age to leave service. The City matches employee contributions dollar-for-dollar up to $230.33 per paycheck (assumed to go into Traditional; the match and contribution limit apply to Traditional and Roth combined), and the app reports the projected balance in today's purchasing power.

The projection assumes 26 biweekly paychecks each year, contributions deposited at the end of each pay period, and employee and City contributions that rise with inflation to keep their purchasing power constant. The estimate excludes fees, taxes, and withdrawals; returns are not guaranteed.

For 2027, the app uses the department-provided $25,500 annual contribution limit and adds an $8,500 catch-up limit for users whose current age is 50 or older. It includes the City's $230.33 contribution in the total. The first paycheck is January 8, 2027, resulting in 26 biweekly paychecks that year. The maximum employee contribution is $750.43 per paycheck under the standard limit or $1,077.36 at age 50 or older. Review the limit, match, and first paycheck date with HR when updating the calculator for a new year.

## Updating yearly values

Inflation, contribution limits, the City match, the yearly plan fee, pension multipliers, early-retirement reductions and federal tax brackets are in `settings.js`. Edit the numbers there, save, and reload the page. Keep `settings.js` in the same folder as the other files.

## Simple and Advanced modes

The app opens in Simple mode, which asks for a Traditional 457(b) balance and per-paycheck contribution only. It uses the default return, market swings, safer-investment shift and plan-through age, ignores anything entered in Advanced-only fields, and shows the verdict, savings suggestion, balance chart and year-by-year view. Advanced mode adds Roth, past contributions, your own market assumptions and the balance breakdown.

By default, over the last 10 years before leaving service the yearly market swing eases from 15% to 10% and the expected return drops by 1.5 points, then both stay there through retirement. These values are in `glidePath` in `settings.js`. Advanced users can turn this off.

## VEBA

Advanced mode can count a VEBA medical account once monthly medical costs are entered. The app adds $3,500 a year (single) or $7,000 (married filing jointly), (including the $500 physical bonus) until the user leaves service, plus any one-time deposit entered. Amounts are treated as keeping pace with inflation. The VEBA is invested like the 457(b), with the same simulated markets and safer-investment shift. In retirement, medical costs are part of the income goal. When the after-tax pension doesn't cover the goal, the VEBA pays toward medical costs first, tax-free, before any 457(b) withdrawal. It is not drawn in years the pension already covers the goal. No VEBA fees are modeled. These amounts are in `settings.js`; confirm them with the plan.

## Market simulations

The app runs 1,000 simulated market histories using the expected return (8% by default) and a yearly standard deviation (15% by default). Each year's return is random and independent, and the expected return is treated as the typical compound rate.

The plan's verdict is based on how many simulations meet the income goal: "On track" at 90 in 100 or more, "Uncertain" from 60, and "At risk" below that. The suggestion is the extra amount per paycheck needed to reach 90 in 100. It is not capped at the contribution limit, and it notes when the total is above it, so a household can count a spouse's 457(b). The City match is counted only once, up to its per-paycheck maximum. The chart shows the typical (middle) result, a poor-market result that 9 in 10 simulations beat, and the middle half of results. The year-by-year view shows one complete simulated history, either a poor one (9 in 10 did better; shown first) or a typical one, with any shortfall in red and the share of all simulations that meet the goal at each age. The chart marks the age the poor-market line reaches $0. A flat yearly plan fee (`annualAccountFee` in `settings.js`) is included; fund expense fees are not. Simulations are illustrations, not predictions.

## Retirement income plan

Enter an after-tax monthly income goal, choose a federal filing status, and select the age through which to plan. The projection starts at the planned age to leave service and covers each age through the selected end age. It shows estimated LEOFF 2 pension income, Traditional 457(b) withdrawals, federal income tax, after-tax income, any income gap, and the remaining account balances.

Traditional money is withdrawn first, then Roth. Roth withdrawals are treated as tax-free from age 60 (a whole-year stand-in for 59½) and at least five years from today. Before that, the growth share of each Roth withdrawal is taxed. If past Roth contributions are left blank, today's whole Roth balance is treated as growth, which is the cautious choice. Contribution amounts used for this tax calculation are adjusted down for inflation. Confirm with the plan provider that withdrawals can be taken from Traditional first.

The planner estimates the 457(b) withdrawal needed to meet the after-tax income goal after accounting for pension income and federal income tax. It grows the projected 457(b) balances by the entered return adjusted for 3% inflation, (1 + return) / 1.03 − 1,, then calculates that year's withdrawal. A suggested higher contribution keeps the entered Traditional/Roth mix. Pension payments are treated as taxable income and are assumed to keep pace with inflation once collection begins. Deferred pension amounts use the existing pension estimate, including its inflation adjustment before collection.

The tax estimate uses 2026 federal tax brackets and the standard deduction in today's dollars, based on the [IRS 2026 tax inflation adjustments](https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill). It excludes state and local taxes, spouse or other household income, Social Security, credits, and special deductions. Married filing jointly uses the joint brackets and standard deduction but does not include any spouse income. The Roth rule for higher earners' catch-up contributions and the larger limit at ages 60–63 are not modeled.

If the goal is not on track, the planner estimates the extra savings per paycheck that would get it there, as described under Market simulations. These are simplified planning estimates, not tax, investment, or retirement advice; future returns, tax rules, pension adjustments, and actual benefits may differ.