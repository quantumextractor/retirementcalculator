const currentYear = new Date().getFullYear();
const {
  inflationRate,
  contributionLimitYear,
  standard457bLimit,
  age50CatchUpLimit,
  cityMatchPerPaycheck,
  annualAccountFee,
  glidePath,
  veba: vebaSettings,
  baseMultiplier,
  bonusMultiplier,
  bonusFirstServiceYear,
  bonusLastServiceYear,
  earlyRetirementReductions,
  benefitIndexing,
  taxTableYear,
  federalTaxTables,
} = settings;
// Rounds away floating-point noise, e.g. 0.07 * 100.
const toPercent = (rate) => `${Number((rate * 100).toFixed(2))}%`;
const inflationLabel = toPercent(inflationRate);
const form = document.querySelector("#pension-form");
const hireAgeInput = document.querySelector("#hire-age");
const currentAgeInput = document.querySelector("#current-age");
const plannedAgeInput = document.querySelector("#planned-age");
const fasInput = document.querySelector("#fas");
const results = document.querySelector("#results");
const retirementStatus = document.querySelector("#retirement-status");
const plannedAgeYearHint = document.querySelector("#planned-age-year-hint");
const earlyReductionNote = document.querySelector("#early-reduction-note");
const deferredNote = document.querySelector("#deferred-note");
const deferredNoteText = document.querySelector("#deferred-note-text");
const estimateTag = document.querySelector("#estimate-tag");
const savingsForm = document.querySelector("#savings-form");
const traditionalBalanceInput = document.querySelector("#traditional-balance");
const rothBalanceInput = document.querySelector("#roth-balance");
const traditionalContributionInput = document.querySelector(
  "#traditional-contribution",
);
const rothContributionInput = document.querySelector("#roth-contribution");
const traditionalPastInput = document.querySelector("#traditional-past");
const rothPastInput = document.querySelector("#roth-past");
const returnRateInput = document.getElementById("457-return-rate");
const savingsResults = document.querySelector("#savings-results");
const savingsLimitDetails = document.querySelector("#savings-limit-details");
const savingsLimitWarning = document.querySelector("#savings-limit-warning");
const savingsMaximumContribution = document.querySelector(
  "#savings-maximum-contribution",
);
const savingsAccountRows = document.querySelector("#savings-account-rows");
const retirementForm = document.querySelector("#retirement-form");
const retirementResults = document.querySelector("#retirement-results");
const retirementPlanStatus = document.querySelector("#retirement-plan-status");
const retirementRecommendation = document.querySelector(
  "#retirement-recommendation",
);
const retirementPlanRows = document.querySelector("#retirement-plan-rows");
const retirementBalanceChart = document.querySelector(
  "#retirement-balance-chart",
);
const retirementPlanAgeInput = document.querySelector("#plan-through-age");
const desiredMonthlyIncomeInput = document.querySelector(
  "#desired-monthly-income",
);
const filingStatusInput = document.querySelector("#filing-status");
const volatilityInput = document.querySelector("#return-volatility");
const savingsRange = document.querySelector("#savings-range");
// Share of simulated markets that must meet the goal for each verdict.
const onTrackShare = 0.9;
const uncertainShare = 0.6;
// Per paycheck. The savings suggestion stops looking past this.
const largestSearchedContribution = 50000;
const simulationRuns = 1000;
const marketViewButtons = document.querySelectorAll("[data-market]");
const incomeSummary = document.querySelector("#income-summary");
const projectionAssumption = document.querySelector("#projection-assumption");
const glidePathInput = document.querySelector("#glide-path");
const modeButtons = document.querySelectorAll("[data-mode-button]");
const modeNote = document.querySelector("#mode-note");
const rothIgnoredNote = document.querySelector("#roth-ignored-note");
// Simple mode is the starting view.
let mode = "simple";
const vebaBalanceInput = document.querySelector("#veba-balance");
const vebaDepositInput = document.querySelector("#veba-deposit");
const medicalCostInput = document.querySelector("#medical-cost");
const vebaNote = document.querySelector("#veba-note");
const savingsInputs = [
  glidePathInput,
  volatilityInput,
  traditionalBalanceInput,
  rothBalanceInput,
  traditionalContributionInput,
  rothContributionInput,
  traditionalPastInput,
  rothPastInput,
  returnRateInput,
];
// Roth growth is tax-free from age 59½ (whole ages here, so 60) once the
// first Roth contribution is at least five years old.
const rothQualifiedAge = 60;
const rothHoldingYears = 5;

const firstPaycheckDate = Date.parse(settings.firstPaycheckDate);
const endOfContributionLimitYear = Date.UTC(contributionLimitYear + 1, 0, 1);
const biweeklyInterval = 14 * 24 * 60 * 60 * 1000;
const paychecksPerYear =
  Math.floor(
    (endOfContributionLimitYear - firstPaycheckDate - 1) / biweeklyInterval,
  ) + 1;
const maxEmployeeContributionPerPaycheck = (annualLimit, paychecks) =>
  Math.floor(
    (annualLimit * 100 -
      Math.round(cityMatchPerPaycheck * 100) * paychecks) /
      paychecks,
  ) / 100;
const getAnnualLimit = (age) =>
  standard457bLimit + (age >= 50 ? age50CatchUpLimit : 0);
const getMaxEmployeeContribution = (age) =>
  maxEmployeeContributionPerPaycheck(getAnnualLimit(age), paychecksPerYear);
const getCityContribution = (employeeContribution) =>
  Math.min(employeeContribution, cityMatchPerPaycheck);
const getAnnualContribution = (employeeContribution) =>
  (employeeContribution + getCityContribution(employeeContribution)) *
  paychecksPerYear;
// Return after inflation: (1 + return) / (1 + inflation) - 1.
const getRealReturn = (nominalReturn) =>
  (1 + nominalReturn) / (1 + inflationRate) - 1;
document.querySelectorAll("[data-constant]").forEach((element) => {
  element.textContent = {
    "inflation-rate": inflationLabel,
    "tax-year": taxTableYear,
    "city-match": formatCurrency(cityMatchPerPaycheck, 2),
    "account-fee": formatCurrency(annualAccountFee),
    "paychecks": paychecksPerYear,
    "base-rate": toPercent(baseMultiplier),
    "bonus-total-rate": toPercent(baseMultiplier + bonusMultiplier),
    "years-before-bonus": `1–${bonusFirstServiceYear - 1}`,
    "bonus-years": `${bonusFirstServiceYear}–${bonusLastServiceYear}`,
    "years-after-bonus": bonusLastServiceYear + 1,
    "early-reductions": new Intl.ListFormat("en-US", { type: "disjunction" })
      .format(Object.entries(earlyRetirementReductions)
        .map(([age, rate]) => `${toPercent(rate)} at age ${age}`)),
  }[element.dataset.constant];
});

function formatCurrency(amount, fractionDigits = 0) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(amount);
}

function getBenefitMultiplier(serviceYears) {
  const bonusYears = Math.min(
    Math.max(serviceYears - (bonusFirstServiceYear - 1), 0),
    bonusLastServiceYear - bonusFirstServiceYear + 1,
  );
  return serviceYears * baseMultiplier + bonusYears * bonusMultiplier;
}

function getDirectRetirementType(age, serviceYears) {
  if (age >= 53 && serviceYears >= 5) return "Full";
  if (age >= 50 && age < 53 && serviceYears >= 20) return "Early";
  return null;
}

function getDeferredCollectionAge(serviceYears) {
  if (serviceYears < 5) return null;
  return serviceYears >= 20 ? 50 : 53;
}

function isBenefitIndexed(serviceYears) {
  return serviceYears >= benefitIndexing.minServiceYears;
}

function getPensionEstimate(hireAge, currentAge, plannedAge, fas) {
  const plannedYear = currentYear + plannedAge - currentAge;
  const serviceYears = plannedAge - hireAge;
  const directRetirementType = getDirectRetirementType(
    plannedAge,
    serviceYears,
  );
  const deferred = !directRetirementType && serviceYears >= 5;
  const eligible = Boolean(directRetirementType || deferred);
  const collectionAge = deferred
    ? getDeferredCollectionAge(serviceYears)
    : directRetirementType
      ? plannedAge
      : null;
  const collectionYear = deferred
    ? currentYear + collectionAge - currentAge
    : null;
  const inflationYears = deferred ? collectionAge - plannedAge : 0;
  const indexed = deferred && isBenefitIndexed(serviceYears);
  const reductionAge = deferred ? collectionAge : plannedAge;
  const reductionRate =
    (directRetirementType === "Early" || deferred)
      ? earlyRetirementReductions[reductionAge] || 0
      : 0;
  const retirementType = directRetirementType
    || (deferred ? `Deferred to age ${collectionAge}` : "Not eligible");
  const multiplier = getBenefitMultiplier(serviceYears);
  const annualBenefitBeforeInflation =
    fas * multiplier * (1 - reductionRate);
  const annualBenefit = eligible
    ? deferred
      ? annualBenefitBeforeInflation
        * ((indexed ? 1 + benefitIndexing.annualIncrease : 1) / (1 + inflationRate))
          ** inflationYears
      : annualBenefitBeforeInflation
    : 0;

  return {
    plannedYear,
    serviceYears,
    directRetirementType,
    deferred,
    indexed,
    eligible,
    collectionAge,
    collectionYear,
    inflationYears,
    reductionAge,
    reductionRate,
    retirementType,
    multiplier,
    annualBenefit,
    monthlyBenefit: annualBenefit / 12,
  };
}

function getFederalIncomeTax(grossIncome, filingStatus) {
  const taxTable = federalTaxTables[filingStatus];
  const taxableIncome = Math.max(0, grossIncome - taxTable.standardDeduction);
  let tax = 0;
  let lowerBound = 0;

  for (const bracket of taxTable.brackets) {
    const incomeInBracket =
      Math.min(taxableIncome, bracket.ceiling) - lowerBound;
    if (incomeInBracket > 0) tax += incomeInBracket * bracket.rate;
    if (taxableIncome <= bracket.ceiling) break;
    lowerBound = bracket.ceiling;
  }

  return tax;
}

// Traditional money is withdrawn first, then Roth. rothTaxableShare is the
// part of each Roth dollar that is taxed (growth taken before it qualifies).
function getWithdrawal(grossWithdrawal, pensionIncome, accounts, filingStatus) {
  const traditional = Math.min(grossWithdrawal, accounts.traditional);
  const roth = Math.min(grossWithdrawal - traditional, accounts.roth);
  const estimatedTax = getFederalIncomeTax(
    pensionIncome + traditional + roth * accounts.rothTaxableShare,
    filingStatus,
  );
  return {
    traditional,
    roth,
    estimatedTax,
    netIncome: pensionIncome + traditional + roth - estimatedTax,
  };
}

// Smallest withdrawal that meets the goal, or everything left if it can't.
function getRequiredSavingsWithdrawal(
  pensionIncome,
  desiredNetIncome,
  accounts,
  filingStatus,
) {
  const netAt = (amount) =>
    getWithdrawal(amount, pensionIncome, accounts, filingStatus).netIncome;
  if (netAt(0) >= desiredNetIncome) return 0;

  const available = accounts.traditional + accounts.roth;
  if (netAt(available) <= desiredNetIncome) return available;

  // Tax takes at most 37% of each added dollar, so adding the remaining gap
  // each time closes it quickly without overshooting.
  let amount = 0;
  let gap = desiredNetIncome - netAt(amount);
  while (gap > 0.1) {
    amount = Math.min(amount + gap, available);
    gap = desiredNetIncome - netAt(amount);
  }

  return amount;
}

function simulateRetirementIncome(
  savings,
  pensionEstimate,
  desiredNetIncome,
  filingStatus,
  currentAge,
  retirementAge,
  planThroughAge,
  realReturn,
  medicalCost,
) {
  let vebaBalance = savings.veba;
  let traditionalBalance = savings.traditional.balance;
  let rothBalance = savings.roth.balance;
  let rothBasis = savings.roth.basis;
  const returnForAge = toReturnForAge(realReturn);
  const qualifiedAge = Math.max(
    rothQualifiedAge,
    currentAge + rothHoldingYears,
  );
  const rows = [];

  for (let age = retirementAge; age <= planThroughAge; age += 1) {
    [traditionalBalance, rothBalance] = chargeAccountFee(
      traditionalBalance * (1 + returnForAge(age)),
      rothBalance * (1 + returnForAge(age)),
    );
    // Contributions don't grow with inflation, so shrink them in today's dollars.
    rothBasis /= 1 + inflationRate;
    const pensionIncome =
      pensionEstimate.eligible && age >= pensionEstimate.collectionAge
        ? pensionEstimate.annualBenefit
        : 0;
    vebaBalance *= 1 + returnForAge(age);
    // Only draw what the pension doesn't already cover, so the rest keeps growing.
    const pensionGap = Math.max(
      desiredNetIncome -
        (pensionIncome - getFederalIncomeTax(pensionIncome, filingStatus)),
      0,
    );
    const vebaPayment = Math.min(medicalCost, pensionGap, vebaBalance);
    vebaBalance -= vebaPayment;
    // What the pension and 457(b) still have to provide after the VEBA.
    const remainingGoal = desiredNetIncome - vebaPayment;
    const accounts = {
      traditional: traditionalBalance,
      roth: rothBalance,
      rothTaxableShare:
        age >= qualifiedAge || rothBalance <= 0
          ? 0
          : Math.max(0, 1 - rothBasis / rothBalance),
    };
    const withdrawal = getWithdrawal(
      getRequiredSavingsWithdrawal(
        pensionIncome,
        remainingGoal,
        accounts,
        filingStatus,
      ),
      pensionIncome,
      accounts,
      filingStatus,
    );
    // A Roth withdrawal takes contributions and growth in proportion.
    if (rothBalance > 0) rothBasis *= 1 - withdrawal.roth / rothBalance;
    traditionalBalance = Math.max(
      traditionalBalance - withdrawal.traditional,
      0,
    );
    rothBalance = Math.max(rothBalance - withdrawal.roth, 0);
    rows.push({
      age,
      pensionIncome,
      traditionalWithdrawal: withdrawal.traditional,
      rothWithdrawal: withdrawal.roth,
      estimatedTax: withdrawal.estimatedTax,
      vebaPayment,
      vebaBalance,
      netIncome: withdrawal.netIncome + vebaPayment,
      traditionalBalance,
      rothBalance,
      balance: traditionalBalance + rothBalance,
      shortfall: Math.max(remainingGoal - withdrawal.netIncome, 0),
    });
  }

  return {
    rows,
    enough: rows.every((row) => row.shortfall < 0.5),
  };
}

function getRetirementIncomeScenario({
  startingAccounts,
  contributionForAge,
  currentAge,
  realReturn,
  pensionEstimate,
  desiredNetIncome,
  filingStatus,
  retirementAge,
  planThroughAge,
  veba,
}) {
  const savings = getProjectedSavings(
    startingAccounts,
    contributionForAge,
    realReturn,
    currentAge,
    retirementAge,
  );
  savings.veba = getProjectedVeba(
    veba,
    toReturnForAge(realReturn),
    currentAge,
    retirementAge,
  );
  const projection = simulateRetirementIncome(
    savings,
    pensionEstimate,
    desiredNetIncome,
    filingStatus,
    currentAge,
    retirementAge,
    planThroughAge,
    realReturn,
    veba ? veba.annualCost : 0,
  );

  return { savings, projection };
}

function chargeAccountFee(traditional, roth) {
  const fromTraditional = Math.min(annualAccountFee, traditional);
  const fromRoth = Math.min(annualAccountFee - fromTraditional, roth);
  return [traditional - fromTraditional, roth - fromRoth];
}

function toReturnForAge(rate) {
  return typeof rate === "function" ? rate : () => rate;
}

// Random yearly real returns for many possible market histories. The expected
// return is the typical (median) compound rate, so the single-line projection
// sits near the middle. A fixed seed keeps results the same between clicks.
function createReturnPaths(currentAge, retirementAge, lastAge) {
  let seed = 20270108;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const randomNormal = () =>
    Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const years = Array.from(
    { length: lastAge - currentAge + 1 },
    (_, index) => {
      const { nominalReturn, volatility } =
        getMarketAssumptions(currentAge + index, retirementAge);
      return {
        typical: Math.log(1 + getRealReturn(nominalReturn)),
        spread: volatility / (1 + nominalReturn),
      };
    },
  );

  return Array.from({ length: simulationRuns }, () => {
    const returns = years.map(
      ({ typical, spread }) =>
        Math.exp(typical + spread * randomNormal()) - 1,
    );
    return (age) => returns[age - currentAge];
  });
}

// The value that the given fraction of results fall below.
function getPercentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.round(fraction * (sorted.length - 1))];
}

// "Poor" means 9 in 10 simulated markets did better.
function getMarketSummary(values) {
  return {
    poor: getPercentile(values, 0.1),
    low: getPercentile(values, 0.25),
    typical: getPercentile(values, 0.5),
    high: getPercentile(values, 0.75),
  };
}

// The age savings run out, or Infinity if they last.
function getDepletionAge(scenario) {
  const row = scenario.projection.rows.find((item) => item.balance < 1);
  return row ? row.age : Infinity;
}

// One complete simulated history, so each year's amounts add up. Histories are
// ranked by when savings run out, then by what is left; this matches the
// chart's lines on the age they reach $0.
function pickHistory(simulations, fraction) {
  const endingBalance = ({ projection }) =>
    projection.rows[projection.rows.length - 1].balance;
  const ranked = [...simulations].sort((a, b) =>
    (getDepletionAge(a) === getDepletionAge(b)
      ? endingBalance(a) - endingBalance(b)
      : getDepletionAge(a) - getDepletionAge(b)));
  return ranked[Math.round(fraction * (ranked.length - 1))].projection.rows;
}

// Never rounds up to a verdict that wasn't reached, or a partial result to 0.
function formatShare(share) {
  return share > 0 && share < 0.01 ? "fewer than 1" : Math.floor(share * 100);
}

// All amounts are in today's dollars. The City match goes to Traditional.
function getProjectedSavings(
  startingAccounts,
  contributionForAge,
  realRate,
  currentAge,
  retirementAge,
) {
  const returnForAge = toReturnForAge(realRate);
  const createAccount = ({ balance, past }) =>
    ({ balance, starting: balance, past, own: 0, city: 0 });
  const traditional = createAccount(startingAccounts.traditional);
  const roth = createAccount(startingAccounts.roth);
  // Roth contributions so far, used to tax early withdrawals. If unknown, the
  // whole starting balance is cautiously treated as growth.
  roth.basis = roth.past ?? 0;

  for (let age = currentAge; age < retirementAge; age += 1) {
    const contribution = contributionForAge(age);
    const city = getCityContribution(
      contribution.traditional + contribution.roth,
    );
    const yearRate = returnForAge(age);
    const paycheckRate = (1 + yearRate) ** (1 / paychecksPerYear) - 1;
    // Value at year end of $1 deposited every paycheck during that year.
    const yearlyFactor = paycheckRate === 0
      ? paychecksPerYear
      : yearRate / paycheckRate;
    traditional.balance =
      traditional.balance * (1 + yearRate) +
      (contribution.traditional + city) * yearlyFactor;
    roth.balance =
      roth.balance * (1 + yearRate) + contribution.roth * yearlyFactor;
    [traditional.balance, roth.balance] = chargeAccountFee(
      traditional.balance,
      roth.balance,
    );
    traditional.own += contribution.traditional * paychecksPerYear;
    traditional.city += city * paychecksPerYear;
    roth.own += contribution.roth * paychecksPerYear;
    roth.basis =
      roth.basis / (1 + inflationRate) + contribution.roth * paychecksPerYear;
  }

  [traditional, roth].forEach((account) => {
    account.growth =
      account.balance - account.starting - account.own - account.city;
  });

  return { traditional, roth, balance: traditional.balance + roth.balance };
}

const isSimple = () => mode === "simple";
// Simple mode uses each hidden field's default, never a hidden typed value.
const readAdvanced = (input) =>
  Number(isSimple() ? input.defaultValue : input.value);
const getNominalReturn = () => readAdvanced(returnRateInput) / 100;
const getVolatility = () => readAdvanced(volatilityInput) / 100;
const usesGlidePath = () => isSimple() || glidePathInput.checked;
const getPlanThroughAge = () =>
  isSimple()
    ? Math.max(
      Number(retirementPlanAgeInput.defaultValue),
      Number(plannedAgeInput.value) + 1,
    )
    : Number(retirementPlanAgeInput.value);

// Expected return and market swings for the year the user is a given age.
function getMarketAssumptions(age, retirementAge) {
  const nominalReturn = getNominalReturn();
  const volatility = getVolatility();
  if (!usesGlidePath()) return { nominalReturn, volatility };

  // 0 while fully invested for growth, 1 from the retirement age on.
  const shift = Math.min(
    Math.max((age - retirementAge) / glidePath.yearsBefore + 1, 0),
    1,
  );
  return {
    nominalReturn: nominalReturn - glidePath.returnReduction * shift,
    volatility: volatility -
      Math.max(volatility - glidePath.retirementSwing, 0) * shift,
  };
}

const getVebaContribution = () =>
  vebaSettings.yearlyContribution[filingStatusInput.value];

// Counted in Advanced mode once there are medical costs or money in the VEBA.
function getVeba() {
  const annualCost = isSimple() ? 0 : Number(medicalCostInput.value) * 12;
  const balance = isSimple() ? 0 : Number(vebaBalanceInput.value);
  const deposit = isSimple() ? 0 : Number(vebaDepositInput.value);
  if (!annualCost && !balance && !deposit) return null;
  return {
    annualCost,
    balance,
    contribution: getVebaContribution(),
    deposit,
  };
}

// Value in today's dollars on the day the user leaves service.
function getProjectedVeba(veba, returnForAge, currentAge, retirementAge) {
  if (!veba) return 0;
  const perPaycheck = veba.contribution / paychecksPerYear;
  let balance = veba.balance;

  for (let age = currentAge; age < retirementAge; age += 1) {
    const yearRate = returnForAge(age);
    const paycheckRate = (1 + yearRate) ** (1 / paychecksPerYear) - 1;
    const yearlyFactor = paycheckRate === 0
      ? paychecksPerYear
      : yearRate / paycheckRate;
    balance = balance * (1 + yearRate) + perPaycheck * yearlyFactor;
  }

  return balance + veba.deposit;
}

function updateVebaNote() {
  vebaNote.textContent =
    `The app adds ${formatCurrency(getVebaContribution())} a year until you leave service, which assumes you earn the physical bonus. It is counted once you enter medical costs or a balance, and only pays out toward medical costs.`;
}

function getEnteredContribution() {
  const traditional = Number(traditionalContributionInput.value);
  const roth = isSimple() ? 0 : Number(rothContributionInput.value);
  return { traditional, roth, total: traditional + roth };
}

function getStartingAccounts() {
  const read = (balanceInput, pastInput) => ({
    balance: Number(balanceInput.value),
    past: isSimple() || pastInput.value === "" ? null : Number(pastInput.value),
  });
  return {
    traditional: read(traditionalBalanceInput, traditionalPastInput),
    roth: isSimple()
      ? { balance: 0, past: null }
      : read(rothBalanceInput, rothPastInput),
  };
}

function updateSavingsContributionGuidance() {
  const age50CatchUpAvailable =
    currentAgeInput.value && Number(currentAgeInput.value) >= 50;
  const age = Number(currentAgeInput.value);
  const annualLimit = getAnnualLimit(age);
  const maxEmployeeContribution = getMaxEmployeeContribution(age);
  const ageDescription = age50CatchUpAvailable ? " age 50+" : "";
  savingsMaximumContribution.textContent =
    formatCurrency(maxEmployeeContribution, 2);
  const employeeContribution = getEnteredContribution().total;
  savingsLimitDetails.textContent =
    `${contributionLimitYear} max employee contribution${ageDescription}: ${formatCurrency(maxEmployeeContribution, 2)} per paycheck. The ${formatCurrency(annualLimit)} annual limit includes the City match and is based on ${paychecksPerYear} paychecks.`;

  savingsLimitWarning.hidden = true;
  if (employeeContribution <= 0) return;

  if (getAnnualContribution(employeeContribution) <= annualLimit) return;

  savingsLimitWarning.textContent =
    `This amount plus the City match exceeds your ${contributionLimitYear} annual limit for ${paychecksPerYear} paychecks. That is fine if part of it is a spouse's savings.`;
  savingsLimitWarning.hidden = false;
}

function updateSidebar() {
  const hasAgeInputs =
    hireAgeInput.value && currentAgeInput.value && plannedAgeInput.value;
  if (!hasAgeInputs) {
    earlyReductionNote.hidden = true;
    deferredNote.hidden = true;
    return;
  }

  const hireAge = Number(hireAgeInput.value);
  const currentAge = Number(currentAgeInput.value);
  const plannedAge = Number(plannedAgeInput.value);
  const serviceYears = plannedAge - hireAge;
  const validAges = hireAge <= currentAge && plannedAge >= currentAge;
  if (!validAges) {
    earlyReductionNote.hidden = true;
    deferredNote.hidden = true;
    return;
  }

  const retirementType = getDirectRetirementType(plannedAge, serviceYears);
  const deferred = retirementType === null;
  const collectionAge = getDeferredCollectionAge(serviceYears);

  earlyReductionNote.hidden = retirementType !== "Early";
  deferredNote.hidden = !deferred;
  if (!deferred) return;

  if (collectionAge === null) {
    deferredNoteText.textContent =
      "Fewer than 5 service years: no pension estimate is available.";
    return;
  }

  const reductionRate = earlyRetirementReductions[collectionAge] || 0;
  const reductionText = reductionRate
    ? ` A ${reductionRate * 100}% early-retirement reduction applies.`
    : "";
  const inflationYears = collectionAge - plannedAge;
  const years = `${inflationYears} year${inflationYears === 1 ? "" : "s"}`;
  const indexText = isBenefitIndexed(serviceYears)
    ? ` With ${benefitIndexing.minServiceYears}+ years of service, benefit indexing raises the benefit ${toPercent(benefitIndexing.annualIncrease)} a year for ${years}, offsetting ${inflationLabel} inflation.`
    : ` Buying power reflects ${inflationLabel} annual inflation for ${years}.`;
  deferredNoteText.textContent =
    `Not eligible at age ${plannedAge}. Payments start at age ${collectionAge}.${reductionText}${indexText} The first full year without COLA is not included.`;
}

function updateAgeValidation() {
  const hireAge = Number(hireAgeInput.value);
  const currentAge = Number(currentAgeInput.value);
  const plannedAge = Number(plannedAgeInput.value);

  plannedAgeInput.min = currentAgeInput.value || "1";
  retirementPlanAgeInput.min = plannedAgeInput.value
    ? String(Number(plannedAgeInput.value) + 1)
    : "2";
  hireAgeInput.setCustomValidity(
    hireAgeInput.value && currentAgeInput.value && hireAge > currentAge
      ? "Age when you were hired cannot be greater than your current age."
      : "",
  );
  if (currentAgeInput.value && plannedAgeInput.value) {
    const plannedYear = currentYear + plannedAge - currentAge;
    plannedAgeYearHint.textContent = `(estimated year: ${plannedYear})`;
  } else {
    plannedAgeYearHint.textContent = "(estimated year: —)";
  }

  updateSidebar();
}

hireAgeInput.addEventListener("input", updateAgeValidation);
currentAgeInput.addEventListener("input", updateAgeValidation);
currentAgeInput.addEventListener("input", updateSavingsContributionGuidance);
plannedAgeInput.addEventListener("input", updateAgeValidation);
[traditionalContributionInput, rothContributionInput].forEach((input) => {
  input.addEventListener("input", updateSavingsContributionGuidance);
});
updateSavingsContributionGuidance();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  updateAgeValidation();

  if (!form.reportValidity()) return;

  const hireAge = Number(hireAgeInput.value);
  const currentAge = Number(currentAgeInput.value);
  const plannedAge = Number(plannedAgeInput.value);
  const fas = Number(fasInput.value);
  const pensionEstimate = getPensionEstimate(
    hireAge,
    currentAge,
    plannedAge,
    fas,
  );
  const {
    plannedYear,
    serviceYears,
    directRetirementType,
    deferred,
    indexed,
    eligible,
    collectionAge,
    collectionYear,
    inflationYears,
    reductionAge,
    reductionRate,
    retirementType,
    multiplier,
    annualBenefit,
    monthlyBenefit,
  } = pensionEstimate;

  let statusClass = "is-ineligible";
  let statusTitle;
  let statusDescription;
  if (directRetirementType === "Full") {
    statusClass = "is-full";
    statusTitle = "Full retirement eligible";
    statusDescription =
      "Age 53 or older with at least 5 years of service. The estimate assumes payments start when you leave service.";
  } else if (directRetirementType === "Early") {
    statusClass = "is-early";
    statusTitle = "Early retirement eligible";
    statusDescription =
      `Age 50–52 with at least 20 years of service. Your benefit is reduced by ${(reductionRate * 100).toFixed(0)}%.`;
  } else if (deferred) {
    statusClass = reductionRate ? "is-early" : "is-deferred";
    statusTitle = `Not yet eligible at age ${plannedAge}`;
    statusDescription = inflationYears
      ? `With ${serviceYears} years of service, the estimate defers payments until age ${collectionAge}. ${indexed
        ? `Benefit indexing adds ${toPercent(benefitIndexing.annualIncrease)} a year, and purchasing power is adjusted for ${inflationLabel} annual inflation`
        : `Purchasing power is adjusted for ${inflationLabel} annual inflation`} over ${inflationYears} year${inflationYears === 1 ? "" : "s"} before collection.`
      : `With ${serviceYears} years of service, the estimate assumes payments begin at age ${collectionAge}.`;
  } else {
    statusTitle = "Not eligible";
    statusDescription =
      "At least 5 years of service are required for a pension estimate.";
  }

  retirementStatus.className = `retirement-status ${statusClass}`;
  const statusHeading = document.createElement("strong");
  const statusText = document.createElement("span");
  statusHeading.textContent = statusTitle;
  statusText.textContent = statusDescription;
  retirementStatus.replaceChildren(statusHeading, statusText);

  document.querySelector("#result-title").textContent = deferred
    ? "Monthly purchasing power at collection"
    : eligible
      ? "Your estimated monthly pension"
      : "Pension estimate unavailable";
  document.querySelector("#pension-output").hidden = !eligible;
  estimateTag.hidden = !eligible;
  document.querySelector("#monthly-benefit").textContent =
    eligible ? formatCurrency(monthlyBenefit) : "—";
  document.querySelector("#annual-benefit").textContent = deferred
    ? `${formatCurrency(annualBenefit)} per year in today’s purchasing power at age ${collectionAge}`
    : eligible
      ? `${formatCurrency(annualBenefit)} estimated per year`
      : "At least 5 years of service are required.";
  document.querySelector("#eligibility-type").textContent = retirementType;
  document.querySelector("#service-years-label").textContent = deferred
    ? "Estimated service at separation"
    : "Estimated service at retirement";
  document.querySelector("#service-years").textContent =
    `${serviceYears} years`;
  document.querySelector("#separation-details").hidden = !deferred;
  document.querySelector("#separation-details-value").textContent = deferred
    ? `Age ${plannedAge} (${plannedYear})`
    : "";
  document.querySelector("#pension-start-details").hidden =
    !deferred || !eligible;
  document.querySelector("#pension-start-value").textContent = deferred
    ? `Age ${collectionAge} (${collectionYear})`
    : "";
  document.querySelector("#inflation-details").hidden =
    !deferred || !eligible;
  document.querySelector("#inflation-details-value").textContent = deferred
    ? `${inflationLabel} annually for ${inflationYears} year${inflationYears === 1 ? "" : "s"}${indexed ? `, offset by ${toPercent(benefitIndexing.annualIncrease)} benefit indexing` : ""}`
    : "";
  document.querySelector("#benefit-multiplier").textContent =
    `${(multiplier * 100).toFixed(1)}%`;
  document.querySelector("#early-reduction").textContent = reductionRate
    ? `${(reductionRate * 100).toFixed(0)}% at age ${reductionAge}`
    : "None";
  document.querySelector("#result-fas").textContent = formatCurrency(fas);

  plannedAgeYearHint.textContent = `(estimated year: ${plannedYear})`;
  results.hidden = false;
  setStale(results, false);
  results.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

savingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  updateAgeValidation();

  if (!savingsForm.reportValidity()) return;
  if (!currentAgeInput.reportValidity() || !plannedAgeInput.reportValidity()) {
    return;
  }

  const years = Number(plannedAgeInput.value) - Number(currentAgeInput.value);
  const contribution = getEnteredContribution();
  const cityContribution = getCityContribution(contribution.total);
  const nominalReturn = getNominalReturn();
  const realReturn = getRealReturn(nominalReturn);
  const retirementAge = Number(plannedAgeInput.value);
  const savings = getProjectedSavings(
    getStartingAccounts(),
    () => contribution,
    (age) => getRealReturn(
      getMarketAssumptions(age, retirementAge).nominalReturn),
    Number(currentAgeInput.value),
    Number(plannedAgeInput.value),
  );
  const annualContribution = getAnnualContribution(contribution.total);

  document.querySelector("#savings-result-title").textContent =
    `Projected balance at age ${plannedAgeInput.value}`;
  document.querySelector("#savings-amount").textContent =
    formatCurrency(savings.balance);
  document.querySelector("#savings-amount-caption").textContent =
    "In today’s purchasing power";
  document.querySelector("#savings-years").textContent =
    `${years} year${years === 1 ? "" : "s"}`;
  document.querySelector("#savings-return").textContent =
    usesGlidePath()
      ? `${(nominalReturn * 100).toFixed(1)}%, easing to ${((nominalReturn - glidePath.returnReduction) * 100).toFixed(1)}% by retirement`
      : `${(nominalReturn * 100).toFixed(1)}%`;
  document.querySelector("#savings-real-return").textContent =
    `${(realReturn * 100).toFixed(1)}%`;
  document.querySelector("#savings-employee-contribution").textContent =
    isSimple()
      ? `${formatCurrency(contribution.total, 2)} per paycheck`
      : `${formatCurrency(contribution.total, 2)} per paycheck (${formatCurrency(contribution.traditional, 2)} Traditional, ${formatCurrency(contribution.roth, 2)} Roth)`;
  document.querySelector("#savings-city-match").textContent =
    `${formatCurrency(cityContribution, 2)} per paycheck`;
  document.querySelector("#savings-total-contribution").textContent =
    `${formatCurrency(annualContribution, 2)} per year (${paychecksPerYear} checks)`;

  renderSavingsBreakdown(savings);
  const summary = getMarketSummary(
    createReturnPaths(
      Number(currentAgeInput.value),
      retirementAge,
      retirementAge,
    ).map((returnForAge) =>
      getProjectedSavings(
        getStartingAccounts(),
        () => contribution,
        returnForAge,
        Number(currentAgeInput.value),
        Number(plannedAgeInput.value),
      ).balance),
  );
  savingsRange.textContent =
    `Poor market: ${formatCurrency(summary.poor)} (9 in 10 simulations did better). Middle half: ${formatCurrency(summary.low)} to ${formatCurrency(summary.high)}.`;

  savingsResults.hidden = false;
  setStale(savingsResults, false);
  savingsResults.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

let incomeData = null;
let marketView = "poor";

function describeIncome(rows, desiredNetIncome, marketName) {
  const last = rows[rows.length - 1];
  const firstShort = rows.find((row) => row.shortfall >= 0.5);
  if (!firstShort) {
    return `In a ${marketName} market, your goal is met every year through age ${last.age}, with ${formatCurrency(last.balance)} left.`;
  }
  const monthlyGoal = formatCurrency(desiredNetIncome / 12);
  const start = firstShort.balance < 1
    ? `In a ${marketName} market, your savings run out at age ${firstShort.age}.`
    : `In a ${marketName} market, your income first falls short at age ${firstShort.age}.`;
  return `${start} At age ${last.age} you would have about ${formatCurrency(last.netIncome / 12)} of your ${monthlyGoal} monthly goal.`;
}

function renderIncomeView() {
  marketViewButtons.forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.market === marketView),
    );
  });
  if (!incomeData) return;

  const rows = incomeData[marketView];
  const atRetirement = incomeData.atRetirement[marketView];
  document.querySelector("#retirement-balance-at-retirement").textContent =
    formatCurrency(atRetirement.savings);
  document.querySelector("#veba-at-retirement-value").textContent =
    formatCurrency(atRetirement.veba);
  incomeSummary.textContent = describeIncome(
    rows,
    incomeData.desiredNetIncome,
    marketView,
  );
  if (incomeData.medicalCost) {
    const emptied = rows.find((row) => row.vebaBalance < 1);
    const last = rows[rows.length - 1];
    incomeSummary.textContent += emptied
      ? ` Your VEBA runs out at age ${emptied.age}.`
      : ` Your VEBA still has ${formatCurrency(last.vebaBalance)} at age ${last.age}.`;
  }
  projectionAssumption.textContent = marketView === "poor"
    ? "One simulated history that 9 in 10 others beat. Yearly amounts in today’s dollars."
    : "One middle-of-the-road simulated history: half did better, half worse. Yearly amounts in today’s dollars.";
  renderRetirementProjection(rows, incomeData.metShares);
}

marketViewButtons.forEach((button) => {
  button.addEventListener("click", () => {
    marketView = button.dataset.market;
    renderIncomeView();
  });
});

function renderSavingsBreakdown({ traditional, roth }) {
  const anyPastKnown = traditional.past !== null || roth.past !== null;
  const anyPastUnknown = traditional.past === null || roth.past === null;
  const rows = [];
  if (anyPastKnown) {
    rows.push(
      ["Past contributions", (account) => account.past],
      ["Past growth", (account) =>
        account.past === null ? null : account.starting - account.past],
    );
  }
  if (anyPastUnknown) {
    rows.push(["Balance today", (account) =>
      account.past === null ? account.starting : null]);
  }
  rows.push(
    ["Your new contributions", (account) => account.own],
    ["City contributions", (account) => account.city],
    ["Future growth after fees", (account) => account.growth],
    ["Total at retirement", (account) => account.balance],
  );

  savingsAccountRows.replaceChildren(...rows.map(([label, getAmount]) => {
    const tableRow = document.createElement("tr");
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = label;
    tableRow.append(heading);
    const amounts = [getAmount(traditional), getAmount(roth)];
    amounts.push((amounts[0] ?? 0) + (amounts[1] ?? 0));
    amounts.forEach((amount) => {
      const cell = document.createElement("td");
      cell.textContent = amount === null ? "—" : formatCurrency(amount);
      tableRow.append(cell);
    });
    return tableRow;
  }));
}

function renderRetirementProjection(rows, metShares) {
  const maxGrossIncome = Math.max(
    1,
    ...rows.map((row) =>
      row.pensionIncome + row.traditionalWithdrawal + row.rothWithdrawal +
      row.vebaPayment + row.shortfall),
  );
  const fragment = document.createDocumentFragment();
  // Leave Roth out of the view entirely when there is none.
  const hasRoth = rows.some(
    (row) => row.rothWithdrawal > 0 || row.rothBalance > 0,
  );
  document.querySelector("#roth-legend").hidden = !hasRoth;
  const hasVeba = rows.some(
    (row) => row.vebaPayment > 0 || row.vebaBalance > 0,
  );
  document.querySelector("#veba-legend").hidden = !hasVeba;
  document.querySelector("#traditional-legend").textContent =
    hasRoth ? "Traditional 457(b)" : "457(b)";

  rows.forEach((row, rowIndex) => {
    const tableRow = document.createElement("tr");
    const ageCell = document.createElement("th");
    ageCell.scope = "row";
    ageCell.textContent = row.age;
    tableRow.append(ageCell);

    const incomeCell = document.createElement("td");
    incomeCell.className = "income-cell";
    const incomeStack = document.createElement("div");
    incomeStack.className = "income-stack";
    incomeStack.setAttribute("aria-hidden", "true");
    [
      ["income-bar-pension", row.pensionIncome],
      ["income-bar-traditional", row.traditionalWithdrawal],
      ["income-bar-roth", row.rothWithdrawal],
      ["income-bar-veba", row.vebaPayment],
      ["income-bar-gap", row.shortfall < 0.5 ? 0 : row.shortfall],
    ].forEach(([className, amount]) => {
      const bar = document.createElement("span");
      bar.className = className;
      bar.style.width = `${(amount / maxGrossIncome) * 100}%`;
      incomeStack.append(bar);
    });
    const incomeAmounts = document.createElement("div");
    incomeAmounts.className = "income-amounts";
    incomeAmounts.textContent =
      hasRoth
        ? `Pension ${formatCurrency(row.pensionIncome)} / Trad. ${formatCurrency(row.traditionalWithdrawal)} / Roth ${formatCurrency(row.rothWithdrawal)}`
        : `Pension ${formatCurrency(row.pensionIncome)} / 457(b) ${formatCurrency(row.traditionalWithdrawal)}`;
    if (hasVeba) {
      incomeAmounts.textContent +=
        ` / VEBA ${formatCurrency(row.vebaPayment)}`;
    }
    incomeCell.append(incomeStack, incomeAmounts);
    tableRow.append(incomeCell);

    [
      row.estimatedTax,
      row.netIncome,
      row.balance,
      row.shortfall,
    ].forEach((amount, index) => {
      const cell = document.createElement("td");
      cell.textContent = index === 3 && amount < 0.5
        ? "—"
        : formatCurrency(amount);
      if (index === 3 && amount >= 0.5) {
        cell.className = "projection-shortfall";
      }
      if (index === 2 && hasRoth) {
        const split = document.createElement("div");
        split.className = "balance-split";
        split.textContent =
          `Trad. ${formatCurrency(row.traditionalBalance)} / Roth ${formatCurrency(row.rothBalance)}`;
        cell.append(split);
      }
      if (index === 2 && hasVeba) {
        const vebaLine = document.createElement("div");
        vebaLine.className = "balance-split";
        vebaLine.textContent = `VEBA ${formatCurrency(row.vebaBalance)}`;
        cell.append(vebaLine);
      }
      tableRow.append(cell);
    });

    const oddsCell = document.createElement("td");
    oddsCell.textContent = `${formatShare(metShares[rowIndex])} of 100`;
    tableRow.append(oddsCell);

    fragment.append(tableRow);
  });

  retirementPlanRows.replaceChildren(fragment);
}

let chartData = null;

function renderBalanceChart() {
  const width = retirementBalanceChart.clientWidth;
  if (!chartData || !width) return;
  const { rows, summaries } = chartData;
  const balances = summaries.map((summary) => summary.typical);
  const namespace = "http://www.w3.org/2000/svg";
  const createSvgElement = (name, attributes, text = "") => {
    const element = document.createElementNS(namespace, name);
    Object.entries(attributes).forEach(([attribute, value]) => {
      element.setAttribute(attribute, value);
    });
    element.textContent = text;
    return element;
  };
  const plot = { left: 48, right: width - 8, top: 14, bottom: 164 };
  // The best markets can dwarf the expected line, so limit the chart's height.
  const typicalMax = Math.max(1000, ...balances, summaries[0].high);
  const bandMax = Math.max(...summaries.map((summary) => summary.high));
  const maxBalance = Math.max(typicalMax, Math.min(bandMax, typicalMax * 2));
  const isClipped = bandMax > maxBalance;
  const x = (index) =>
    plot.left +
    (index / (balances.length - 1)) * (plot.right - plot.left);
  const y = (balance) =>
    plot.top +
    ((maxBalance - balance) / maxBalance) * (plot.bottom - plot.top);

  retirementBalanceChart.replaceChildren();
  retirementBalanceChart.setAttribute("viewBox", `0 0 ${width} 208`);
  retirementBalanceChart.setAttribute(
    "aria-describedby",
    "balance-chart-description",
  );
  retirementBalanceChart.append(
    createSvgElement(
      "desc",
      { id: "balance-chart-description" },
      `Balance in today's dollars. At age ${rows[0].age}: typically ${formatCurrency(balances[0])}, or ${formatCurrency(summaries[0].poor)} in a poor market. After age ${rows[rows.length - 1].age}: typically ${formatCurrency(balances[balances.length - 1])}, or ${formatCurrency(summaries[summaries.length - 1].poor)} in a poor market.`,
    ),
  );

  [0, 0.5, 1].forEach((fraction) => {
    const balance = maxBalance * fraction;
    const lineY = y(balance);
    retirementBalanceChart.append(
      createSvgElement("line", {
        x1: plot.left,
        y1: lineY,
        x2: plot.right,
        y2: lineY,
        class: "balance-chart-grid",
      }),
      createSvgElement(
        "text",
        {
          x: plot.left - 9,
          y: lineY + 3,
          class: "balance-chart-label",
          "text-anchor": "end",
        },
        formatCompactCurrency(balance) +
          (isClipped && fraction === 1 ? "+" : ""),
      ),
    );
  });

  const points = balances
    .map((balance, index) => `${x(index)},${y(balance)}`)
    .join(" ");
  const toPoints = (values) =>
    values.map((value, index) =>
      `${x(index)},${y(Math.min(value, maxBalance))}`);
  const bandOutline = [
    ...toPoints(summaries.map((summary) => summary.high)),
    ...toPoints(summaries.map((summary) => summary.low)).reverse(),
  ].join(" ");
  const emptyIndex = summaries.findIndex((summary) => summary.poor < 1);
  const marker = emptyIndex > 0
    ? [
        createSvgElement("circle", {
          cx: x(emptyIndex),
          cy: y(0),
          r: 4,
          class: "balance-chart-marker",
        }),
        createSvgElement(
          "text",
          {
            x: x(emptyIndex),
            y: y(0) + 17,
            class: "balance-chart-marker-label",
            "text-anchor": x(emptyIndex) > width / 2 ? "end" : "start",
          },
          `Poor market: $0 at age ${rows[emptyIndex - 1].age}`,
        ),
      ]
    : [];
  retirementBalanceChart.append(
    createSvgElement("polygon", {
      points: bandOutline,
      class: "balance-chart-band",
    }),
    createSvgElement("polyline", {
      points: toPoints(summaries.map((summary) => summary.poor)).join(" "),
      class: "balance-chart-poor-line",
    }),
    createSvgElement("polyline", {
      points,
      class: "balance-chart-line",
    }),
    createSvgElement(
      "text",
      {
        x: plot.left,
        y: plot.bottom + 36,
        class: "balance-chart-label",
        "text-anchor": "start",
      },
      `Age ${rows[0].age}`,
    ),
    ...marker,
    createSvgElement(
      "text",
      {
        x: plot.right,
        y: plot.bottom + 36,
        class: "balance-chart-label",
        "text-anchor": "end",
      },
      `End of age ${rows[rows.length - 1].age}`,
    ),
  );
}

function formatCompactCurrency(amount) {
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (amount >= 1_000) {
    return `$${Math.round(amount / 1_000)}K`;
  }
  return formatCurrency(amount);
}

function updateRetirementRecommendation({
  share,
  meetsTarget,
  contribution,
  currentAge,
  retirementAge,
  planThroughAge,
}) {
  const employeeContribution = contribution.total;
  // Extra savings keep the entered Traditional/Roth mix.
  const rothShare = employeeContribution > 0
    ? contribution.roth / employeeContribution
    : 0;
  const splitContribution = (total) => ({
    traditional: total * (1 - rothShare),
    roth: total * rothShare,
  });
  const annualLimit = getAnnualLimit(currentAge);
  const currentTotalAnnualContribution =
    getAnnualContribution(employeeContribution);
  const target = formatShare(onTrackShare);

  const [verdict, className] = share >= onTrackShare
    ? ["On track", "is-funded"]
    : share >= uncertainShare
      ? ["Uncertain", "is-uncertain"]
      : ["At risk", "is-shortfall"];
  retirementPlanStatus.className = `retirement-plan-status ${className}`;
  retirementPlanStatus.textContent =
    `${verdict}: your goal is met through age ${planThroughAge} in ${formatShare(share)} of 100 simulated markets.`;

  if (share >= onTrackShare) {
    retirementRecommendation.textContent =
      currentTotalAnnualContribution > annualLimit
        ? `This projection uses a contribution above the ${contributionLimitYear} limit. The current input plus the City match totals ${formatCurrency(currentTotalAnnualContribution)} per year; the limit is ${formatCurrency(annualLimit)}.`
        : `Your current contributions reach the target of ${target} in 100.`;
    return;
  }

  if (retirementAge <= currentAge) {
    retirementRecommendation.textContent =
      "There are no paychecks left before your planned age, so extra savings can't be projected.";
    return;
  }

  // The search ignores the contribution limit, so household savings such as a
  // spouse's 457(b) can cover the part above it.
  const reachesTarget = (total) =>
    meetsTarget(() => splitContribution(total));
  let low = employeeContribution;
  let high = Math.max(employeeContribution * 2, 500);
  while (!reachesTarget(high)) {
    if (high >= largestSearchedContribution) {
      retirementRecommendation.textContent =
        `Saving more from each paycheck is not enough to reach ${target} in 100. A lower income goal or a later retirement age would improve the odds.`;
      return;
    }
    low = high;
    high *= 2;
  }
  // Stop once the answer is known to within five dollars.
  while (high - low > 5) {
    const midpoint = (low + high) / 2;
    if (reachesTarget(midpoint)) {
      high = midpoint;
    } else {
      low = midpoint;
    }
  }

  const extra = Math.ceil((high - employeeContribution) / 5) * 5;
  const total = employeeContribution + extra;
  retirementRecommendation.textContent =
    `To reach ${target} in 100, save an extra ${formatCurrency(extra, 2)} per paycheck, for a total of ${formatCurrency(total, 2)}.`;
  if (rothShare > 0) {
    const roth = Math.round(total * rothShare * 100) / 100;
    retirementRecommendation.textContent +=
      ` Keeping your current mix, that total is ${formatCurrency(total - roth, 2)} Traditional and ${formatCurrency(roth, 2)} Roth. Roth dollars are taxed now, so they lower take-home pay more.`;
  }
  // The limit that applies now, and the higher one once catch-up starts.
  const currentMax = getMaxEmployeeContribution(currentAge);
  const laterMax = getMaxEmployeeContribution(
    Math.max(currentAge, retirementAge - 1),
  );
  if (total > currentMax) {
    const laterText = laterMax > currentMax
      ? ` (${formatCurrency(laterMax, 2)} from age 50)`
      : "";
    retirementRecommendation.textContent +=
      ` Your own 457(b) limit is ${formatCurrency(currentMax, 2)} per paycheck${laterText}. Anything above that has to be saved elsewhere, such as a spouse's 457(b).`;
  }
}

retirementForm.addEventListener("submit", (event) => {
  event.preventDefault();
  updateAgeValidation();

  const pensionFormIsValid = form.reportValidity();
  const savingsFormIsValid = savingsForm.reportValidity();
  const retirementFormIsValid = retirementForm.reportValidity();
  if (!pensionFormIsValid || !savingsFormIsValid || !retirementFormIsValid) {
    return;
  }

  const hireAge = Number(hireAgeInput.value);
  const currentAge = Number(currentAgeInput.value);
  const plannedAge = Number(plannedAgeInput.value);
  const fas = Number(fasInput.value);
  const planThroughAge = getPlanThroughAge();
  const desiredNetIncome = Number(desiredMonthlyIncomeInput.value) * 12;
  const contribution = getEnteredContribution();
  const startingAccounts = getStartingAccounts();
  const pensionEstimate = getPensionEstimate(
    hireAge,
    currentAge,
    plannedAge,
    fas,
  );
  const veba = getVeba();
  const scenarioInputs = {
    veba,
    startingAccounts,
    currentAge,
    pensionEstimate,
    desiredNetIncome,
    filingStatus: filingStatusInput.value,
    retirementAge: plannedAge,
    planThroughAge,
  };
  // The same simulated markets are reused for every contribution amount.
  const returnPaths = createReturnPaths(
    currentAge,
    plannedAge,
    planThroughAge,
  );
  const simulate = (contributionForAge) =>
    returnPaths.map((returnForAge) =>
      getRetirementIncomeScenario({
        ...scenarioInputs,
        contributionForAge,
        realReturn: returnForAge,
      }));
  const getSuccessShare = (simulations) =>
    simulations.filter(({ projection }) => projection.enough).length /
    simulations.length;
  const meetsTarget = (contributionForAge) => {
    let failuresAllowed = Math.floor(
      returnPaths.length * (1 - onTrackShare) + 1e-9,
    );
    return returnPaths.every((returnForAge) =>
      getRetirementIncomeScenario({
        ...scenarioInputs,
        contributionForAge,
        realReturn: returnForAge,
      }).projection.enough || failuresAllowed-- > 0);
  };

  const simulations = simulate(() => contribution);
  const summaries = [
    getMarketSummary(simulations.map(({ savings }) => savings.balance)),
    ...simulations[0].projection.rows.map((_, index) =>
      getMarketSummary(simulations.map(({ projection }) =>
        projection.rows[index].balance))),
  ];

  document.querySelector("#retirement-income-goal").textContent =
    `${formatCurrency(desiredNetIncome / 12)} per month`;
  document.querySelector("#veba-at-retirement").hidden = !veba;
  document.querySelector("#retirement-planning-period").textContent =
    `Ages ${plannedAge}–${planThroughAge} (${planThroughAge - plannedAge + 1} years)`;
  // Balances on the day of leaving service, for each market view.
  const getAtRetirement = (fraction) => ({
    savings: getPercentile(
      simulations.map(({ savings }) => savings.balance),
      fraction,
    ),
    veba: getPercentile(simulations.map(({ savings }) => savings.veba), fraction),
  });
  incomeData = {
    atRetirement: {
      poor: getAtRetirement(0.1),
      typical: getAtRetirement(0.5),
    },
    desiredNetIncome,
    medicalCost: veba ? veba.annualCost : 0,
    poor: pickHistory(simulations, 0.1),
    typical: pickHistory(simulations, 0.5),
    metShares: simulations[0].projection.rows.map((_, index) =>
      simulations.filter(({ projection }) =>
        projection.rows[index].shortfall < 0.5).length / simulations.length),
  };
  renderIncomeView();
  updateRetirementRecommendation({
    share: getSuccessShare(simulations),
    meetsTarget,
    contribution,
    currentAge,
    retirementAge: plannedAge,
    planThroughAge,
  });

  // Unhide before drawing so the chart can measure its width.
  retirementResults.hidden = false;
  setStale(retirementResults, false);
  chartData = {
    rows: simulations[0].projection.rows,
    summaries,
  };
  renderBalanceChart();
  retirementResults.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

function setStale(section, stale) {
  section.querySelector(".stale-note").hidden = !stale;
}

// Flag results that depend on an input the user has changed since calculating.
[
  [[hireAgeInput, currentAgeInput, plannedAgeInput, fasInput], results],
  [[currentAgeInput, plannedAgeInput, ...savingsInputs], savingsResults],
  [
    [
      hireAgeInput,
      currentAgeInput,
      plannedAgeInput,
      fasInput,
      ...savingsInputs,
      desiredMonthlyIncomeInput,
      medicalCostInput,
      vebaBalanceInput,
      vebaDepositInput,
      filingStatusInput,
      retirementPlanAgeInput,
    ],
    retirementResults,
  ],
].forEach(([inputs, section]) => {
  inputs.forEach((input) => {
    input.addEventListener("input", () => setStale(section, true));
  });
});

new ResizeObserver(renderBalanceChart).observe(retirementBalanceChart);

filingStatusInput.addEventListener("input", updateVebaNote);
updateVebaNote();

function setMode(newMode) {
  mode = newMode;
  document.body.dataset.mode = mode;
  modeButtons.forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.modeButton === mode),
    );
  });
  // Disabled fields are skipped by form validation.
  [
    rothBalanceInput,
    rothContributionInput,
    traditionalPastInput,
    rothPastInput,
    returnRateInput,
    volatilityInput,
    glidePathInput,
    retirementPlanAgeInput,
    vebaBalanceInput,
    vebaDepositInput,
    medicalCostInput,
  ].forEach((input) => {
    input.disabled = isSimple();
  });
  modeNote.textContent = isSimple()
    ? `Simple mode assumes an expected return of ${returnRateInput.defaultValue}%, shifting to safer investments near retirement, and plans through age ${retirementPlanAgeInput.defaultValue}.`
    : "Advanced mode adds Roth, your VEBA, your own market assumptions and more detail.";
  rothIgnoredNote.hidden = !isSimple() ||
    !(Number(rothBalanceInput.value) || Number(rothContributionInput.value));
  updateSavingsContributionGuidance();
  [savingsResults, retirementResults].forEach((section) => {
    if (!section.hidden) setStale(section, true);
  });
  // The chart may need redrawing at a new width.
  renderBalanceChart();
}

modeButtons.forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.modeButton));
});
setMode(mode);
