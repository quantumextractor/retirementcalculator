// Values that may change from year to year. Edit the numbers, save the file,
// then reload the page. Enter dollars without "$" or commas, and rates as
// decimals (0.03 means 3%).
const settings = {
  inflationRate: 0.03,

  // 457(b)
  contributionLimitYear: 2027,
  firstPaycheckDate: "2027-01-08", // year-month-day, in the year above
  standard457bLimit: 25500, // includes the City match
  age50CatchUpLimit: 8500, // added to the limit at age 50 and older
  cityMatchPerPaycheck: 230.33,
  annualAccountFee: 75, // flat plan fee per year; fund fees are separate

  // Shift toward safer investments before leaving service. Over the last
  // yearsBefore years, market swings ease down to retirementSwing and the
  // expected return drops by returnReduction, then both stay there.
  glidePath: {
    yearsBefore: 10,
    retirementSwing: 0.1,
    returnReduction: 0.015,
  },

  // VEBA medical account: yearly amount going in while employed.
  veba: {
    // By filing status. Includes the $500 bonus for the yearly physical.
    yearlyContribution: { single: 3500, joint: 7000 },
  },

  // LEOFF 2 pension. The bonus rate is added to the base rate for the
  // service years listed (first and last year included).
  baseMultiplier: 0.02,
  bonusMultiplier: 0.005,
  bonusFirstServiceYear: 16,
  bonusLastServiceYear: 25,
  earlyRetirementReductions: { 50: 0.09, 51: 0.06, 52: 0.03 }, // by age

  // Benefit indexing: a member who leaves with at least minServiceYears and
  // defers the pension has the benefit raised by annualIncrease each year
  // between leaving service and the first payment.
  benefitIndexing: { minServiceYears: 20, annualIncrease: 0.03 },

  // Federal income tax. Each ceiling is the top of that bracket in taxable
  // income. Infinity marks the highest bracket.
  taxTableYear: 2026,
  federalTaxTables: {
    single: {
      standardDeduction: 16100,
      brackets: [
        { ceiling: 12400, rate: 0.1 },
        { ceiling: 50400, rate: 0.12 },
        { ceiling: 105700, rate: 0.22 },
        { ceiling: 201775, rate: 0.24 },
        { ceiling: 256225, rate: 0.32 },
        { ceiling: 640600, rate: 0.35 },
        { ceiling: Infinity, rate: 0.37 },
      ],
    },
    joint: {
      standardDeduction: 32200,
      brackets: [
        { ceiling: 24800, rate: 0.1 },
        { ceiling: 100800, rate: 0.12 },
        { ceiling: 211400, rate: 0.22 },
        { ceiling: 403550, rate: 0.24 },
        { ceiling: 512450, rate: 0.32 },
        { ceiling: 768700, rate: 0.35 },
        { ceiling: Infinity, rate: 0.37 },
      ],
    },
  },
};
