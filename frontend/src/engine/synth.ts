import type { DataRow } from '../types/hygiene';
import type { ParsedDataset } from './csv';

// Deterministic Mulberry32 PRNG so sample datasets are reproducible
function createRng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  'Aarav', 'Maya', 'Liam', 'Sophia', 'Noah', 'Elena', 'Ethan', 'Priya',
  'Lucas', 'Zara', 'Mateo', 'Chloe', 'Julian', 'Nadia', 'Caleb', 'Amara',
  'Owen', 'Hana', 'Victor', 'Sienna', 'Rohan', 'Camila', 'Isaac', 'Tessa',
];

const LAST_NAMES = [
  'Patel', 'Mercer', 'Kowalski', 'Chen', 'Alvarez', 'Lindqvist', 'Okonkwo',
  'Sato', 'Bennett', 'Morales', 'Vance', 'Kapoor', 'Reyes', 'Novak', 'Brooks',
  'Hoffman', 'Tanaka', 'Diaz', 'Sullivan', 'Nair', 'Kim', 'Fischer',
];

const SEGMENTS = ['Enterprise', 'enterprise', 'ENTERPRISE', 'Growth', 'growth ', 'Starter', 'starter', 'Pro', 'pro'];
const REGIONS = ['North America', 'north america', 'NA', 'EMEA', 'emea', 'APAC', 'apac', 'LATAM'];
const NULL_TOKENS = ['', 'N/A', 'null', 'NULL', '-', '--', 'unknown', 'n/a', 'NaN'];
const DOMAINS = ['gmail.com', 'outlook.com', 'acme.io', 'company.co', 'proton.me'];

export function generateSampleDataset(rowCount = 3000): ParsedDataset {
  const rng = createRng(42069 + rowCount);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];

  const columns = [
    'Customer ID',
    'Full Name',
    'Email Address',
    'Phone Number',
    'Age',
    'Annual Income',
    'Monthly Spend',
    'Tenure Months',
    'Segment',
    'Region',
    'Signup Date',
    'Is Active',
  ];

  const rows: DataRow[] = [];

  for (let i = 0; i < rowCount; i++) {
    const idNum = 1001 + i;
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);

    // Messy whitespace and casing in Full Name
    let fullName = `${first} ${last}`;
    const nameRoll = rng();
    if (nameRoll < 0.14) fullName = `  ${first.toLowerCase()} ${last.toLowerCase()}  `;
    else if (nameRoll < 0.24) fullName = `${first.toUpperCase()} ${last.toUpperCase()}*`;
    else if (nameRoll < 0.30) fullName = `${first}   ${last} [VIP]`;

    // Email (with occasional missing or malformed)
    let email = `${first.toLowerCase()}.${last.toLowerCase()}${idNum % 97}@${pick(DOMAINS)}`;
    const emailRoll = rng();
    if (emailRoll < 0.04) email = pick(NULL_TOKENS);
    else if (emailRoll < 0.075) email = `${first.toLowerCase()}@${last.toLowerCase()}`; // missing TLD
    else if (emailRoll < 0.12) email = `  ${email.toUpperCase()} `;

    // Phone in varied messy formats
    const area = 200 + Math.floor(rng() * 799);
    const mid = 200 + Math.floor(rng() * 799);
    const end = 1000 + Math.floor(rng() * 8999);
    const phoneRoll = rng();
    let phone = `(${area}) ${mid}-${end}`;
    if (phoneRoll < 0.25) phone = `${area}.${mid}.${end}`;
    else if (phoneRoll < 0.5) phone = `+1 ${area}-${mid}-${end}`;
    else if (phoneRoll < 0.65) phone = `${area}${mid}${end}`;
    else if (phoneRoll < 0.72) phone = pick(NULL_TOKENS);

    // Age with missingness and out-of-range invalid values
    let age: string | number = 21 + Math.floor(rng() * 52);
    const ageRoll = rng();
    if (ageRoll < 0.09) age = pick(NULL_TOKENS);
    else if (ageRoll < 0.115) age = -4;
    else if (ageRoll < 0.13) age = 148;
    else if (ageRoll < 0.16) age = `${age} yrs`;

    // Correlated income & spend for realistic learned imputation
    const baseIncome = 42000 + (Number(typeof age === 'number' ? age : 35) - 20) * 1450 + Math.floor(rng() * 38000);
    let income: string | number = baseIncome;
    const incRoll = rng();
    if (incRoll < 0.11) income = pick(NULL_TOKENS);
    else if (incRoll < 0.145) income = baseIncome * 6.5; // outlier
    else if (incRoll < 0.30) income = `$${baseIncome.toLocaleString('en-US')}`;
    else if (incRoll < 0.38) income = `USD ${baseIncome}`;

    const baseSpend = Math.round(baseIncome * 0.0085 + rng() * 240);
    let spend: string | number = baseSpend;
    const spendRoll = rng();
    if (spendRoll < 0.10) spend = pick(NULL_TOKENS);
    else if (spendRoll < 0.13) spend = baseSpend * 9; // outlier
    else if (spendRoll < 0.28) spend = `$${baseSpend}.00`;

    let tenure: string | number = 1 + Math.floor(rng() * 68);
    if (rng() < 0.08) tenure = pick(NULL_TOKENS);

    let segment = pick(SEGMENTS);
    if (rng() < 0.04) segment = pick(NULL_TOKENS);

    let region = pick(REGIONS);
    if (rng() < 0.03) region = pick(NULL_TOKENS);

    // Signup dates in mixed formats
    const year = 2021 + Math.floor(rng() * 5);
    const month = 1 + Math.floor(rng() * 12);
    const day = 1 + Math.floor(rng() * 28);
    const mm = String(month).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    const dateRoll = rng();
    let signupDate = `${year}-${mm}-${dd}`;
    if (dateRoll < 0.25) signupDate = `${mm}/${dd}/${year}`;
    else if (dateRoll < 0.4) signupDate = `${year}/${mm}/${dd}`;
    else if (dateRoll < 0.44) signupDate = pick(NULL_TOKENS);

    const boolRoll = rng();
    const isActive =
      boolRoll < 0.45 ? 'true' : boolRoll < 0.72 ? 'Yes' : boolRoll < 0.9 ? '0' : boolRoll < 0.96 ? 'False' : '1';

    rows.push({
      'Customer ID': `CUST-${idNum}`,
      'Full Name': fullName,
      'Email Address': email,
      'Phone Number': phone,
      Age: age,
      'Annual Income': income,
      'Monthly Spend': spend,
      'Tenure Months': tenure,
      Segment: segment,
      Region: region,
      'Signup Date': signupDate,
      'Is Active': isActive,
    });

    // Inject ~3% exact duplicates and ~2% fuzzy duplicates
    if (i > 5 && rng() < 0.03 && rows.length < rowCount) {
      rows.push({ ...rows[rows.length - 1] });
    } else if (i > 5 && rng() < 0.02 && rows.length < rowCount) {
      const prev = { ...rows[rows.length - 1] };
      prev['Full Name'] = ` ${String(prev['Full Name']).trim().toUpperCase()} `;
      prev['Email Address'] = String(prev['Email Address']).toUpperCase();
      rows.push(prev);
    }
  }

  return {
    columns,
    rows: rows.slice(0, rowCount),
  };
}
