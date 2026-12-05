import { tr } from "./locale";
type Data = Record<string, any>;
const feed =
  "https://raw.githubusercontent.com/HashClawAI/drjingle/bme-feed/terminal.json.gz";
let pending: Promise<Data> | undefined;
export function refreshFeed() {
  pending = undefined;
}
async function load(url: string) {
  const r = await fetch(url, {
    cache: "no-cache",
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error("HTTP " + r.status);
  const bytes = await r.arrayBuffer();
  const blob = new Blob([bytes]);
  const decoded =
    new Uint8Array(bytes)[0] === 31
      ? await new Response(
          blob.stream().pipeThrough(new DecompressionStream("gzip")),
        ).text()
      : await blob.text();
  const data = JSON.parse(decoded);
  if (!data.history?.length || !data.baseline?.length)
    throw Error("Incomplete release");
  return data;
}
function snapshot() {
  return (pending ??= (async () => {
    try {
      return await load(feed);
    } catch {
      const d = await load("/bme-data/terminal.json.gz");
      d.status.fallback = true;
      return d;
    }
  })().catch((e) => {
    pending = undefined;
    throw e;
  }));
}
const digest = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
function local(key: string): Data[] {
  return JSON.parse(localStorage.getItem("drjingle.bme." + key) || "[]");
}
async function save(key: string, body: Data) {
  const canonical = JSON.stringify(body),
    id = await digest(canonical),
    saved = local(key);
  const entry = saved.find((x) => x.id === id) || {
    id,
    canonical,
    issued: new Date().toISOString(),
  };
  if (!saved.some((x) => x.id === id))
    localStorage.setItem(
      "drjingle.bme." + key,
      JSON.stringify([entry, ...saved]),
    );
  return unpack(entry);
}
function unpack(x: Data): Data {
  return {
    ...JSON.parse(x.canonical),
    id: x.id,
    issued: x.issued,
    updated: x.issued,
  };
}
function valid(ok: boolean) {
  if (!ok)
    throw Error(
      tr(
        "请检查数值、非负金额与份额之和。",
        "Check numeric inputs, non-negative amounts and total shares.",
      ),
    );
}
function economic(s: Data) {
  const shares = [s.fa_share, s.issuer_share, s.validator_share],
    cost = [s.fa_cost_share, s.issuer_cost_share, s.validator_cost_share];
  for (const v of [shares, cost]) v.push(1 - v.reduce((a, b) => a + b, 0));
  valid(
    Object.values(s).every((v) => Number.isFinite(v) && v >= 0) &&
      s.price_usdt > 0 &&
      [...shares, ...cost, s.lock_fraction, s.sell_fraction].every(
        (v) => v >= 0 && v <= 1,
      ),
  );
  const unlocked = s.mint_cc * (1 - s.lock_fraction),
    sold = unlocked * s.sell_fraction,
    buy = s.buy_budget_usdt / s.price_usdt;
  const roles = Object.fromEntries(
    ["FA", "Issuer", "Validator", "SV"].map((k, i) => [
      k,
      {
        reward_cc: s.mint_cc * shares[i],
        locked_cc: s.mint_cc * s.lock_fraction * shares[i],
        profit_usdt:
          unlocked * s.price_usdt * shares[i] - s.operating_cost_usdt * cost[i],
      },
    ]),
  );
  const balance = (a: number, b: number) =>
    a + b ? 1 - Math.abs(a - b) / (a + b) : null;
  return {
    kind: "simulation",
    updated: new Date().toISOString(),
    source: tr("浏览器中的每日情景参数", "Daily assumptions in this browser"),
    roles,
    bme_net_cc: s.mint_cc - s.burn_cc,
    mfe_net_cc: buy - sold,
    see_surplus_usdt: unlocked * s.price_usdt - s.operating_cost_usdt,
    health: {
      profitable_role_fraction:
        Object.values(roles).filter((v) => v.profit_usdt >= 0).length / 4,
      monetary_balance: balance(s.mint_cc, s.burn_cc),
      flow_balance: balance(buy, sold),
      cost_coverage: s.operating_cost_usdt
        ? (unlocked * s.price_usdt) / s.operating_cost_usdt
        : null,
    },
    locked_cc: s.mint_cc * s.lock_fraction,
    reward_sell_cc: sold,
    buy_cc: buy,
    bme_price: s.mint_cc ? (s.burn_cc * s.price_usdt) / s.mint_cc : null,
    mfe_price: sold ? s.buy_budget_usdt / sold : null,
    formulas: {
      BME: "mint − burn",
      MFE: "buy budget / spot − unlocked rewards × sell fraction",
      SEE: "Σ (liquid reward value − allocated costs)",
      balance: "1 − |a−b| / (a+b)",
      BME_price: "burn × spot / mint",
      MFE_price: "buy budget / reward sales",
    },
  };
}
const daysBetween = (a: string, b: string) =>
  (Date.parse(b) - Date.parse(a)) / 86400000;
function forecast(d: Data, p: Data) {
  valid(
    Number.isFinite(p.annual_log_drift) &&
      Math.abs(p.annual_log_drift) <= 2 &&
      p.volatility_multiplier >= 0.1 &&
      p.volatility_multiplier <= 4,
  );
  const base = unpack(d.baseline[0]),
    rows: [string, number][] = base.training_closes,
    last = rows.length - 1;
  function quantiles(i: number, h: number) {
    if (i < 60 || daysBetween(rows[i - 60][0], rows[i][0]) !== 60) return null;
    const returns = rows
      .slice(i - 59, i + 1)
      .map((r, j) => Math.log(r[1] / rows[i - 60 + j][1]));
    const mean = returns.reduce((a, b) => a + b, 0) / 60,
      sd = Math.sqrt(returns.reduce((a, b) => a + (b - mean) ** 2, 0) / 59);
    // Positive affine transforms preserve sample quantiles of the engine's 4,000 seeded normal draws.
    return d.normals[h].map(
      (q: number) =>
        rows[i][1] *
        Math.exp(
          (p.annual_log_drift * h) / 365 +
            Math.log(q) * sd * p.volatility_multiplier,
        ),
    );
  }
  const results = base.results.map((r: Data) => {
    const h = r.days,
      q = quantiles(last, h);
    if (!q) throw Error("N/A · 61 consecutive closes required");
    const folds: Data[] = [];
    for (let j = 60; j + h <= last; j += h) {
      const v = quantiles(j, h);
      if (!v || daysBetween(rows[j][0], rows[j + h][0]) !== h) continue;
      const actual = rows[j + h][1];
      folds.push({
        origin: rows[j][0],
        target: rows[j + h][0],
        actual,
        p50: v[1],
        ae: Math.abs(v[1] - actual),
        ape: Math.abs(v[1] / actual - 1),
        covered: v[0] <= actual && actual <= v[2],
        baseline_ae: Math.abs(rows[j][1] - actual),
      });
    }
    const avg = (k: string) =>
      folds.length
        ? folds.reduce((a, f) => a + Number(f[k]), 0) / folds.length
        : null;
    return {
      ...r,
      p10: q[0],
      p50: q[1],
      p90: q[2],
      tests: folds.length,
      folds,
      mae: avg("ae"),
      mape: avg("ape"),
      interval_coverage: avg("covered"),
      baseline_mae: avg("baseline_ae"),
    };
  });
  return {
    model: base.model,
    source: base.source,
    kind: "simulation",
    as_of: base.as_of,
    spot: base.spot,
    paths: 4000,
    window: 60,
    unit: base.unit,
    parameters: p,
    training_closes: rows,
    results,
    formula: base.formula,
  };
}
export async function publicApi(path: string, body?: Data): Promise<any> {
  const d = await snapshot();
  if (path === "economics" || path === "market/equilibrium")
    return economic(body!);
  if (path === "policies/rules") return d.rules;
  if (path.startsWith("evidence/")) return d.evidence[path.slice(9)] || [];
  if (path === "policies/scenarios") {
    if (!body) return local("policies").map(unpack);
    const p = body;
    valid(
      p.revision === d.policies.data.revision &&
        p.spot_usdt > 0 &&
        p.tbar_budget_cc >= 0 &&
        p.additional_fee_usdt >= 0 &&
        [p.eligible_traffic_fraction, p.lock_fraction].every(
          (v) => v >= 0 && v <= 1,
        ),
    );
    const reward = p.tbar_budget_cc * p.eligible_traffic_fraction;
    return save("policies", {
      parameters: p,
      kind: "simulation",
      source: "Browser scenario / Foundation revision",
      tbar_reward_cc: reward,
      additional_burn_cc: p.additional_fee_usdt / p.spot_usdt,
      locked_reward_cc: reward * p.lock_fraction,
      formulas: {
        TBAR: "budget × eligible share",
        burn: "extra fees / spot",
        lock: "TBAR × lock fraction",
      },
    });
  }
  if (path === "forecasts" && body) return save("forecasts", forecast(d, body));
  if (path.startsWith("forecasts")) {
    const all = [...local("forecasts"), ...d.baseline];
    if (path === "forecasts")
      return all
        .map(unpack)
        .sort((a, b) => Date.parse(b.issued) - Date.parse(a.issued));
    const entry = all.find((x) => x.id === path.slice(10));
    if (!entry) throw Error("N/A");
    return {
      ...unpack(entry),
      verified: (await digest(entry.canonical)) === entry.id,
    };
  }
  return d[path];
}
