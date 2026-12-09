const currentYear = new Date().getFullYear();
const {
  inflationRate,
  contributionLimitYear,
  standard457bLimit,
  age50CatchUpLimit,
  cityMatchPerPaycheck,
  baseMultiplier,
  bonusMultiplier,
  bonusFirstServiceYear,
  bonusLastServiceYear,
  earlyRetirementReductions,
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
const savingsInputs = [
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
      ? annualBenefitBeforeInflation / (1 + inflationRate) ** inflationYears
      : annualBenefitBeforeInflation
    : 0;

  return {
    plannedYear,
    serviceYears,
    directRetirementType,
    deferred,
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

  let low = 0;
  let high = accounts.traditional + accounts.roth;
  if (netAt(high) < desiredNetIncome) return high;

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const midpoint = (low + high) / 2;
    if (netAt(midpoint) >= desiredNetIncome) {
      high = midpoint;
    } else {
      low = midpoint;
    }
  }

  return high;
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
) {
  let traditionalBalance = savings.traditional.balance;
  let rothBalance = savings.roth.balance;
  let rothBasis = savings.roth.basis;
  const qualifiedAge = Math.max(
    rothQualifiedAge,
    currentAge + rothHoldingYears,
  );
  const rows = [];

  for (let age = retirementAge; age <= planThroughAge; age += 1) {
    traditionalBalance *= 1 + realReturn;
    rothBalance *= 1 + realReturn;
    // Contributions don't grow with inflation, so shrink them in today's dollars.
    rothBasis /= 1 + inflationRate;
    const pensionIncome =
      pensionEstimate.eligible && age >= pensionEstimate.collectionAge
        ? pensionEstimate.annualBenefit
        : 0;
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
        desiredNetIncome,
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
      netIncome: withdrawal.netIncome,
      traditionalBalance,
      rothBalance,
      balance: traditionalBalance + rothBalance,
      shortfall: Math.max(desiredNetIncome - withdrawal.netIncome, 0),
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
}) {
  const savings = getProjectedSavings(
    startingAccounts,
    contributionForAge,
    realReturn,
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
  );

  return { savings, projection };
}

// All amounts are in today's dollars. The City match goes to Traditional.
function getProjectedSavings(
  startingAccounts,
  contributionForAge,
  realRate,
  currentAge,
  retirementAge,
) {
  const paycheckRate = (1 + realRate) ** (1 / paychecksPerYear) - 1;
  // Value at year end of $1 deposited every paycheck during that year.
  const yearlyFactor = paycheckRate === 0
    ? paychecksPerYear
    : realRate / paycheckRate;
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
    traditional.balance =
      traditional.balance * (1 + realRate) +
      (contribution.traditional + city) * yearlyFactor;
    roth.balance =
      roth.balance * (1 + realRate) + contribution.roth * yearlyFactor;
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

function getEnteredContribution() {
  const traditional = Number(traditionalContributionInput.value);
  const roth = Number(rothContributionInput.value);
  return { traditional, roth, total: traditional + roth };
}

function getStartingAccounts() {
  const read = (balanceInput, pastInput) => ({
    balance: Number(balanceInput.value),
    past: pastInput.value === "" ? null : Number(pastInput.value),
  });
  return {
    traditional: read(traditionalBalanceInput, traditionalPastInput),
    roth: read(rothBalanceInput, rothPastInput),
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
    `This amount plus the City match exceeds the ${contributionLimitYear} annual limit for ${paychecksPerYear} paychecks.`;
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
  deferredNoteText.textContent =
    `Not eligible at age ${plannedAge}. Payments start at age ${collectionAge}.${reductionText} Buying power reflects ${inflationLabel} annual inflation for ${inflationYears} year${inflationYears === 1 ? "" : "s"}. The first full year without COLA is not included.`;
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
      ? `With ${serviceYears} years of service, the estimate defers payments until age ${collectionAge}. Purchasing power is adjusted for ${inflationLabel} annual inflation over ${inflationYears} year${inflationYears === 1 ? "" : "s"} before collection.`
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
    ? `${inflationLabel} annually for ${inflationYears} year${inflationYears === 1 ? "" : "s"}`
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
  const nominalReturn = Number(returnRateInput.value) / 100;
  const realReturn = getRealReturn(nominalReturn);
  const savings = getProjectedSavings(
    getStartingAccounts(),
    () => contribution,
    realReturn,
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
    `${(nominalReturn * 100).toFixed(1)}%`;
  document.querySelector("#savings-real-return").textContent =
    `${(realReturn * 100).toFixed(1)}%`;
  document.querySelector("#savings-employee-contribution").textContent =
    `${formatCurrency(contribution.total, 2)} per paycheck (${formatCurrency(contribution.traditional, 2)} Traditional, ${formatCurrency(contribution.roth, 2)} Roth)`;
  document.querySelector("#savings-city-match").textContent =
    `${formatCurrency(cityContribution, 2)} per paycheck`;
  document.querySelector("#savings-total-contribution").textContent =
    `${formatCurrency(annualContribution, 2)} per year (${paychecksPerYear} checks)`;

  renderSavingsBreakdown(savings);

  savingsResults.hidden = false;
  setStale(savingsResults, false);
  savingsResults.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
    ["Future growth", (account) => account.growth],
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

function renderRetirementProjection(rows) {
  const maxGrossIncome = Math.max(
    1,
    ...rows.map((row) =>
      row.pensionIncome + row.traditionalWithdrawal + row.rothWithdrawal),
  );
  const fragment = document.createDocumentFragment();

  rows.forEach((row) => {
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
    ].forEach(([className, amount]) => {
      const bar = document.createElement("span");
      bar.className = className;
      bar.style.width = `${(amount / maxGrossIncome) * 100}%`;
      incomeStack.append(bar);
    });
    const incomeAmounts = document.createElement("div");
    incomeAmounts.className = "income-amounts";
    incomeAmounts.textContent =
      `Pension ${formatCurrency(row.pensionIncome)} / Trad. ${formatCurrency(row.traditionalWithdrawal)} / Roth ${formatCurrency(row.rothWithdrawal)}`;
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
      if (index === 2) {
        const split = document.createElement("div");
        split.className = "balance-split";
        split.textContent =
          `Trad. ${formatCurrency(row.traditionalBalance)} / Roth ${formatCurrency(row.rothBalance)}`;
        cell.append(split);
      }
      tableRow.append(cell);
    });

    fragment.append(tableRow);
  });

  retirementPlanRows.replaceChildren(fragment);
}

let chartData = null;

function renderBalanceChart() {
  const width = retirementBalanceChart.clientWidth;
  if (!chartData || !width) return;
  const { startingBalance, rows } = chartData;
  const balances = [startingBalance, ...rows.map((row) => row.balance)];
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
  const maxBalance = Math.max(1000, ...balances);
  const x = (index) =>
    plot.left +
    (index / (balances.length - 1)) * (plot.right - plot.left);
  const y = (balance) =>
    plot.top +
    ((maxBalance - balance) / maxBalance) * (plot.bottom - plot.top);

  retirementBalanceChart.replaceChildren();
  retirementBalanceChart.setAttribute("viewBox", `0 0 ${width} 190`);
  retirementBalanceChart.setAttribute(
    "aria-describedby",
    "balance-chart-description",
  );
  retirementBalanceChart.append(
    createSvgElement(
      "desc",
      { id: "balance-chart-description" },
      `Balance in today's dollars starts at ${formatCurrency(startingBalance)} at age ${rows[0].age} and ends at ${formatCurrency(balances[balances.length - 1])} after age ${rows[rows.length - 1].age}.`,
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
        formatCompactCurrency(balance),
      ),
    );
  });

  const points = balances
    .map((balance, index) => `${x(index)},${y(balance)}`)
    .join(" ");
  retirementBalanceChart.append(
    createSvgElement("polyline", {
      points,
      class: "balance-chart-line",
    }),
    createSvgElement(
      "text",
      {
        x: plot.left,
        y: plot.bottom + 25,
        class: "balance-chart-label",
        "text-anchor": "start",
      },
      `Age ${rows[0].age}`,
    ),
    createSvgElement(
      "text",
      {
        x: plot.right,
        y: plot.bottom + 25,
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
  currentScenario,
  createScenario,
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
  const exceedsLimit = currentTotalAnnualContribution > annualLimit;
  retirementPlanStatus.className = "retirement-plan-status";

  if (currentScenario.projection.enough) {
    retirementPlanStatus.classList.add("is-funded");
    retirementPlanStatus.textContent =
      `Projected income meets your goal through age ${planThroughAge}.`;
    retirementRecommendation.textContent = exceedsLimit
      ? `This projection uses a contribution above the ${contributionLimitYear} limit. The current input plus the City match totals ${formatCurrency(currentTotalAnnualContribution)} per year; the limit is ${formatCurrency(annualLimit)}.`
      : "Based on these assumptions, the projected pension and 457(b) withdrawals cover your income goal.";
    return;
  }

  retirementPlanStatus.classList.add("is-shortfall");
  retirementPlanStatus.textContent =
    `The projection shows years when income falls below your goal through age ${planThroughAge}.`;

  // Each working year is capped at that age's limit, so catch-up room counts
  // from age 50 even if the user is younger today.
  const currentMax = getMaxEmployeeContribution(currentAge);
  const maxEmployeeContribution = getMaxEmployeeContribution(
    Math.max(currentAge, retirementAge - 1),
  );
  const createCappedScenario = (target) =>
    createScenario((age) =>
      splitContribution(Math.min(target, getMaxEmployeeContribution(age))));
  const catchUpApplies = maxEmployeeContribution > currentMax;
  const maxDescription = catchUpApplies
    ? `${formatCurrency(currentMax, 2)} per paycheck before age 50 and ${formatCurrency(maxEmployeeContribution, 2)} from age 50`
    : `${formatCurrency(maxEmployeeContribution, 2)} per paycheck`;
  const maxContributionScenario =
    createCappedScenario(maxEmployeeContribution);
  if (!maxContributionScenario.projection.enough) {
    retirementRecommendation.textContent =
      `The goal is not fully covered even at the ${contributionLimitYear} maximum employee contribution of ${maxDescription}, including the City match.`;
    return;
  }

  let low = Math.min(employeeContribution, maxEmployeeContribution);
  let high = maxEmployeeContribution;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const midpoint = (low + high) / 2;
    if (createCappedScenario(midpoint).projection.enough) {
      high = midpoint;
    } else {
      low = midpoint;
    }
  }

  const recommendedContribution = Math.min(
    maxEmployeeContribution,
    Math.ceil(high * 100) / 100,
  );
  const increase = Math.max(0, recommendedContribution - employeeContribution);
  retirementRecommendation.textContent =
    `Estimated employee contribution to meet the goal: about ${formatCurrency(recommendedContribution, 2)} per paycheck, or ${formatCurrency(increase, 2)} more than entered. This is only an estimate and remains within the ${contributionLimitYear} limit.`;
  if (rothShare > 0) {
    const roth = Math.round(recommendedContribution * rothShare * 100) / 100;
    retirementRecommendation.textContent +=
      ` Keeping your current mix, that is ${formatCurrency(recommendedContribution - roth, 2)} Traditional and ${formatCurrency(roth, 2)} Roth. Roth dollars are taxed now, so they lower take-home pay more.`;
  }
  if (catchUpApplies && recommendedContribution > currentMax) {
    retirementRecommendation.textContent +=
      ` Before age 50 the limit is ${formatCurrency(currentMax, 2)}, so this assumes you contribute that until 50 and the higher amount afterward.`;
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
  const planThroughAge = Number(retirementPlanAgeInput.value);
  const desiredNetIncome = Number(desiredMonthlyIncomeInput.value) * 12;
  const contribution = getEnteredContribution();
  const startingAccounts = getStartingAccounts();
  const realReturn = getRealReturn(Number(returnRateInput.value) / 100);
  const pensionEstimate = getPensionEstimate(
    hireAge,
    currentAge,
    plannedAge,
    fas,
  );
  const createScenario = (contributionForAge) =>
    getRetirementIncomeScenario({
      startingAccounts,
      contributionForAge,
      currentAge,
      realReturn,
      pensionEstimate,
      desiredNetIncome,
      filingStatus: filingStatusInput.value,
      retirementAge: plannedAge,
      planThroughAge,
    });
  const currentScenario = createScenario(() => contribution);

  document.querySelector("#retirement-income-goal").textContent =
    `${formatCurrency(desiredNetIncome / 12)} per month`;
  document.querySelector("#retirement-balance-at-retirement").textContent =
    formatCurrency(currentScenario.savings.balance);
  document.querySelector("#retirement-planning-period").textContent =
    `Ages ${plannedAge}–${planThroughAge} (${planThroughAge - plannedAge + 1} years)`;
  renderRetirementProjection(currentScenario.projection.rows);
  updateRetirementRecommendation({
    currentScenario,
    createScenario,
    contribution,
    currentAge,
    retirementAge: plannedAge,
    planThroughAge,
  });

  // Unhide before drawing so the chart can measure its width.
  retirementResults.hidden = false;
  setStale(retirementResults, false);
  chartData = {
    startingBalance: currentScenario.savings.balance,
    rows: currentScenario.projection.rows,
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
