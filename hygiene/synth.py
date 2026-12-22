import numpy as np
import pandas as pd

FIRST = ["Aarav", "Priya", "Rohan", "Sneha", "Vikram", "Ananya", "Karan", "Neha", "Arjun", "Isha", "John", "Emily", "Michael", "Sarah", "David", "Emma", "Liam", "Olivia", "Noah", "Ava"]
LAST = ["Sharma", "Verma", "Singh", "Patel", "Gupta", "Mehta", "Reddy", "Nair", "Smith", "Johnson", "Brown", "Taylor", "Wilson", "Clark", "Lewis", "Walker", "Hall", "Young", "King", "Wright"]
DOMAINS = ["gmail.com", "yahoo.com", "outlook.com", "company.org", "mail.net"]
COUNTRIES = ["India", "United States", "United Kingdom", "Canada", "Australia"]
VARIANTS = {
    "India": ["india", "INDIA", "IND", "Bharat", "Indai"],
    "United States": ["USA", "U.S.A.", "united states", "US", "United States of America", "Untied States"],
    "United Kingdom": ["UK", "u.k.", "united kingdom", "England", "United Kingdon"],
    "Canada": ["canada", "CANADA", "Canda"],
    "Australia": ["australia", "AUSTRALIA", "Austrlia"],
}


def typo(s, r):
    if len(s) < 4:
        return s
    i = int(r.integers(1, len(s) - 1))
    return s[:i] + s[i + 1:] if r.random() < 0.5 else s[:i] + s[i + 1] + s[i] + s[i + 2:]


def generate(rows=2000, seed=42):
    r = np.random.default_rng(seed)
    n = rows
    first = r.choice(FIRST, n)
    last = r.choice(LAST, n)
    name = [f"{f} {l}" for f, l in zip(first, last)]
    email = [f"{f.lower()}.{l.lower()}{r.integers(1, 9999)}@{r.choice(DOMAINS)}" for f, l in zip(first, last)]
    phone = [f"9{r.integers(0, 10**9):09d}" for _ in range(n)]
    country = r.choice(COUNTRIES, n, p=[0.4, 0.25, 0.15, 0.1, 0.1])
    age = r.integers(18, 75, n).astype(object)
    signup = pd.to_datetime("2022-01-01") + pd.to_timedelta(r.integers(0, 1000, n), unit="D")
    spend = np.round(r.lognormal(8, 0.6, n), 2).astype(object)
    active = r.choice(["Yes", "No"], n).astype(object)
    df = pd.DataFrame(
        {
            "Customer ID": [f"C{100000 + i}" for i in range(n)],
            " Full Name ": name,
            "E-mail": email,
            "Phone Number": phone,
            "Age": age,
            "Country": country.astype(object),
            "Signup Date": signup.strftime("%Y-%m-%d").astype(object),
            "Annual Spend": spend,
            "Is Active": active,
        }
    ).astype(object)

    def pick(p):
        return r.random(n) < p

    m = pick(0.10)
    df.loc[m, " Full Name "] = [v.upper() if r.random() < 0.5 else v.lower() for v in df.loc[m, " Full Name "]]
    m = pick(0.08)
    df.loc[m, " Full Name "] = ["  " + v + " " for v in df.loc[m, " Full Name "]]
    m = pick(0.04)
    df.loc[m, "E-mail"] = [r.choice(["john.doe#mail.com", "abc@", "no-email", "@gmail.com", "a b@x.com"]) for _ in range(m.sum())]
    m = pick(0.05)
    df.loc[m, "E-mail"] = [v.upper() for v in df.loc[m, "E-mail"]]
    df.loc[pick(0.03), "E-mail"] = "N/A"
    df.loc[pick(0.02), "Customer ID"] = ""
    ph = df["Phone Number"].astype(str)
    for p, fmt in ((0.2, lambda v: f"+91 {v[:5]} {v[5:]}"), (0.15, lambda v: f"+91-{v[:5]}-{v[5:]}"), (0.1, lambda v: f"0{v}"), (0.1, lambda v: f"+91{v}")):
        m = pick(p)
        df.loc[m, "Phone Number"] = [fmt(v) for v in ph[m]]
    df.loc[pick(0.04), "Phone Number"] = "12345"
    df.loc[pick(0.03), "Phone Number"] = "null"
    df.loc[pick(0.03), "Age"] = "N/A"
    df.loc[pick(0.01), "Age"] = -5
    df.loc[pick(0.01), "Age"] = [int(x) for x in r.integers(150, 999, int(pick(0.01).sum()) or 1)][0]
    df.loc[pick(0.02), "Age"] = "twenty-five"
    m = pick(0.25)
    df.loc[m, "Country"] = [r.choice(VARIANTS[c]) for c in country[m]]
    df.loc[pick(0.02), "Country"] = ""
    dates = pd.Series(signup)
    for p, fmt in ((0.25, "%d/%m/%Y"), (0.15, "%d-%m-%Y"), (0.15, "%b %d, %Y")):
        m = pick(p)
        df.loc[m, "Signup Date"] = dates[m].dt.strftime(fmt).to_numpy()
    df.loc[pick(0.02), "Signup Date"] = "not a date"
    df.loc[pick(0.01), "Signup Date"] = "31/02/2023"
    df.loc[pick(0.01), "Signup Date"] = "2099-01-01"
    df.loc[pick(0.03), "Signup Date"] = ""
    m = pick(0.03)
    df.loc[m, "Annual Spend"] = [f"${v:,.2f}" for v in spend[m].astype(float)]
    m = pick(0.01)
    df.loc[m, "Annual Spend"] = (spend[m].astype(float) * 50).round(2)
    df.loc[pick(0.03), "Annual Spend"] = "-"
    m = pick(0.4)
    df.loc[m, "Is Active"] = [{"Yes": r.choice(["yes", "Y", "TRUE", "1"]), "No": r.choice(["no", "N", "false", "0"])}[v] for v in df.loc[m, "Is Active"]]
    df.loc[pick(0.03), "Is Active"] = "unknown"
    exact_dups = df.sample(frac=0.03, random_state=seed).copy()
    exact_dups["E-mail"] = [str(v).upper() for v in exact_dups["E-mail"]]
    exact_dups[" Full Name "] = [" " + str(v) + "  " for v in exact_dups[" Full Name "]]
    fuzzy_dups = df.sample(frac=0.02, random_state=seed + 1).copy()
    fuzzy_dups[" Full Name "] = [typo(str(v).strip(), r) for v in fuzzy_dups[" Full Name "]]
    fuzzy_dups["E-mail"] = [f"alt{r.integers(1, 99)}@mail.net" for _ in range(len(fuzzy_dups))]
    fuzzy_dups["Customer ID"] = [f"C{900000 + i}" for i in range(len(fuzzy_dups))]
    return pd.concat([df, exact_dups, fuzzy_dups]).sample(frac=1, random_state=seed).reset_index(drop=True).astype(str)
