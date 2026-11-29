import React from "react";
import { tr } from "./locale";
("use client");
import { useEffect, useState } from "react";
import { api, num, Row, Table } from "./shared";
import { Chart } from "./chart";
const labels: Record<string, string> = {
  mint_cc: tr("每日铸造 CC", "Daily mint CC"),
  burn_cc: tr("每日销毁 CC", "Daily burn CC"),
  price_usdt: tr("现货价格 USDT", "Spot price USDT"),
  buy_budget_usdt: tr("每日购币预算 USDT", "Daily buy budget USDT"),
  sell_fraction: tr("可出售奖励的出售比例", "Share of unlocked rewards sold"),
  lock_fraction: tr("奖励锁仓比例", "Reward lock fraction"),
  operating_cost_usdt: tr("每日运营成本 USDT", "Daily operating costs USDT"),
  fa_share: tr("FA 奖励份额", "FA reward share"),
  fa_cost_share: tr("FA 成本份额", "FA cost share"),
  issuer_cost_share: tr("Issuer 成本份额", "Issuer cost share"),
  validator_cost_share: tr("Validator 成本份额", "Validator cost share"),
  issuer_share: tr("Issuer 奖励份额", "Issuer reward share"),
  validator_share: tr("Validator 奖励份额", "Validator reward share"),
  tbar_budget_cc: tr("TBAR 预算 CC", "TBAR budget CC"),
  eligible_traffic_fraction: tr("合资格流量份额", "Eligible traffic share"),
  additional_fee_usdt: tr(
    "额外可销毁费用 USDT",
    "Additional burnable fees USDT",
  ),
  spot_usdt: tr("价格 USDT", "Price USDT"),
  annual_log_drift: tr("条件年对数漂移", "Annual log drift"),
  volatility_multiplier: tr("波动率倍数", "Volatility multiplier"),
};
function Inputs({
  values,
  set,
}: {
  values: Record<string, number>;
  set: (v: Record<string, number>) => void;
}) {
  return (
    <div className="inputs">
      {Object.keys(values).map((k) => (
        <label key={k}>
          {labels[k]}
          <input
            required
            type="number"
            step="any"
            value={Number.isNaN(values[k]) ? "" : values[k]}
            onChange={(e) => set({ ...values, [k]: e.target.valueAsNumber })}
          />
        </label>
      ))}
    </div>
  );
}
function Result({ rows }: { rows: [string, any][] }) {
  return (
    <div className="results">
      {rows.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{num(v, 6)}</strong>
        </div>
      ))}
    </div>
  );
}
export function Labs({
  tab,
  data,
  refresh,
}: {
  tab: number;
  data: Row;
  refresh: () => void;
}) {
  const [rules, setRules] = useState<Row[]>([]);
  useEffect(() => {
    if (tab === 2)
      api("policies/rules")
        .then(setRules)
        .catch((e) => E(String(e)));
  }, [tab]);
  const last = data.history?.at(-1) || {},
    market = data.market || {},
    book = market.latest?.data || {},
    ticker = book.ticker || {},
    candles: Row[] = market.candles || [],
    pol = data.policies?.data || {};
  const [s, S] = useState({
    mint_cc: Number(last.mint || 0),
    burn_cc: Number(last.burn || 0),
    price_usdt: Number(ticker.last || 1),
    buy_budget_usdt: 1000000,
    sell_fraction: 0.5,
    lock_fraction: 0.25,
    operating_cost_usdt: 250000,
    fa_share: 0.55,
    issuer_share: 0.05,
    validator_share: 0.2,
    fa_cost_share: 0.25,
    issuer_cost_share: 0.25,
    validator_cost_share: 0.25,
  } as Record<string, number>);
  const [p, P] = useState({
    tbar_budget_cc: 100000,
    eligible_traffic_fraction: 0.5,
    additional_fee_usdt: 1000,
    lock_fraction: 0.25,
    spot_usdt: Number(ticker.last || 1),
  } as Record<string, number>);
  const [c, C] = useState({
      annual_log_drift: 0,
      volatility_multiplier: 1,
    } as Record<string, number>),
    [result, Q] = useState<Row | null>(null),
    [equil, U] = useState<Row | null>(null),
    [filter, F] = useState(tr("全部", "All")),
    [search, H] = useState(""),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [archive, J] = useState<Row[]>([]),
    [saved, Y] = useState<Row[]>([]);
  useEffect(() => {
    Q(null);
    E("");
    U(null);
    if (tab === 2)
      api("policies/scenarios")
        .then(Y)
        .catch((e) => E(String(e)));
    if (tab === 4) J(data.forecasts || []);
  }, [tab, data.forecasts]);
  async function run() {
    B(true);
    E("");
    try {
      if (tab === 1) {
        const [economics, prices] = await Promise.all([
          api("economics", s),
          api("market/equilibrium", s),
        ]);
        Q(economics);
        U(prices);
      }
      if (tab === 2) {
        Q(await api("policies/scenarios", { ...p, revision: pol.revision }));
        Y(await api("policies/scenarios"));
      }
      if (tab === 4) {
        Q(await api("forecasts", c));
        J(await api("forecasts"));
      }
    } catch (e) {
      E(String(e));
    } finally {
      B(false);
    }
  }
  const submit = (name: string) => (
    <button type="submit" className="primary" disabled={busy}>
      {busy ? tr("计算中…", "Calculating…") : name + "　→"}
    </button>
  );
  const form = (e: React.FormEvent) => {
    e.preventDefault();
    void run();
  };
  const forecast = result?.results ? result : archive[0];
  return (
    <>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {tab === 1 && (
        <>
          <section>
            <small>CONDITIONAL INPUTS</small>
            <h2>{tr("参与方收益模拟", "Participant economics")}</h2>
            <p>
              {tr(
                "输入为每日情景假设。分别设置奖励和成本份额，SV 承担各自的剩余份额。",
                "Set daily reward and cost shares separately. SV receives each remaining share.",
              )}
            </p>
            <form onSubmit={form}>
              <Inputs values={s} set={S} />
              {submit(tr("计算经济均衡", "Calculate equilibrium"))}
            </form>
          </section>
          {result?.roles && (
            <section>
              <h2>{tr("情景结果", "Scenario results")}</h2>
              <Result
                rows={Object.entries({
                  [tr("货币净增量_CC", "Net issuance · CC")]: result.bme_net_cc,
                  [tr("市场净需求_CC", "Net market demand · CC")]:
                    result.mfe_net_cc,
                  [tr("非负收益角色占比", "Roles breaking even")]:
                    result.health.profitable_role_fraction,
                  [tr("利益盈余_USDT", "Participant surplus · USDT")]:
                    result.see_surplus_usdt,
                  [tr("BME价格_USDT", "BME price · USDT")]: equil?.bme_price,
                  [tr("MFE价格_USDT", "MFE price · USDT")]: equil?.mfe_price,
                  [tr("奖励出售_CC", "Reward sales · CC")]:
                    equil?.reward_sell_cc,
                  [tr("锁仓_CC", "Locked rewards · CC")]: equil?.locked_cc,
                  [tr("购币需求_CC", "Buy demand · CC")]: equil?.buy_cc,
                  [tr("货币平衡度", "Monetary balance")]:
                    result.health.monetary_balance,
                  [tr("资金流平衡度", "Flow balance")]:
                    result.health.flow_balance,
                  [tr("成本覆盖倍数", "Cost coverage")]:
                    result.health.cost_coverage,
                })}
              />
              <Table
                heads={[
                  tr("参与方", "Role"),
                  tr("奖励 CC", "Rewards CC"),
                  tr("锁仓 CC", "Locked CC"),
                  tr("可变现收益扣成本 USDT", "Liquid surplus USDT"),
                ]}
                rows={Object.entries(result.roles).map(
                  ([k, v]: [string, any]) => [
                    k,
                    num(v.reward_cc),
                    num(v.locked_cc),
                    num(v.profit_usdt),
                  ],
                )}
              />
              <details>
                <summary>
                  {tr(
                    "公式、来源与计算时间",
                    "Formulas, sources and calculation time",
                  )}
                </summary>
                <pre>
                  {JSON.stringify(
                    [
                      result.formulas,
                      equil?.formulas,
                      result.source,
                      result.updated,
                    ],
                    null,
                    2,
                  )}
                </pre>
              </details>
            </section>
          )}
        </>
      )}
      {tab === 2 && (
        <>
          <section>
            <div className="sectionHead">
              <div>
                <small>FOUNDATION REGISTER</small>
                <h2>{tr("CIP 政策索引", "CIP register")}</h2>
              </div>
              <code>{pol.revision?.slice(0, 9) || "N/A"}</code>
            </div>
            <div className="filters">
              <input
                placeholder={tr("搜索编号或标题", "Search ID or title")}
                aria-label={tr("搜索 CIP", "Search CIPs")}
                value={search}
                onChange={(e) => H(e.target.value)}
              />
              <select
                aria-label={tr("政策状态", "Policy status")}
                value={filter}
                onChange={(e) => F(e.target.value)}
              >
                {Array.from(
                  new Set([
                    tr("全部", "All"),
                    "Proposed",
                    "Approved",
                    "Active",
                    ...(pol.policies || []).map((x: Row) => x.status),
                  ]),
                ).map((v: any) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </div>
            <div className="list">
              <Table
                heads={[
                  tr("提案", "Proposal"),
                  tr("政策名称", "Title"),
                  tr("状态", "Status"),
                ]}
                rows={(pol.policies || [])
                  .filter(
                    (x: Row) =>
                      (filter === tr("全部", "All") || filter === x.status) &&
                      (x.id + x.title)
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                  )
                  .map((x: Row) => [
                    <a href={x.url} target="_blank" rel="noreferrer">
                      {x.id}
                    </a>,
                    x.title,
                    x.status,
                  ])}
              />
            </div>
            <footer>
              {tr(
                "来源 Canton Foundation · GitHub",
                "Source: Canton Foundation · GitHub",
              )}
              <span>{pol.committed}</span>
            </footer>
          </section>
          <section>
            <h2>{tr("主网政策配置", "Mainnet policy configuration")}</h2>
            <p>
              {tr(
                "已观测到的 AmuletRules 合约版本与配置计划。未采集的历史版本显示为空。",
                "Observed AmuletRules contracts and their configuration schedules. Earlier unobserved versions have no records.",
              )}
            </p>
            {rules.length ? (
              rules.map((v) => (
                <details key={v.sha256}>
                  <summary>
                    {v.created_at} · {v.sha256.slice(0, 12)}
                  </summary>
                  <pre>{JSON.stringify(v, null, 2)}</pre>
                </details>
              ))
            ) : (
              <p>N/A</p>
            )}
          </section>
          <section>
            <h2>{tr("政策参数版本", "Policy scenarios")}</h2>
            <p>
              {tr(
                "TBAR、Universal Burn 与锁仓的简化敏感度分析。每个参数组合绑定上游提交，保存在此浏览器。",
                "Model TBAR, Universal Burn and locking. Each scenario is linked to a Foundation commit and saved in this browser.",
              )}
            </p>
            <form onSubmit={form}>
              <Inputs values={p} set={P} />
              {submit(tr("保存并模拟", "Save scenario"))}
            </form>
            {result?.parameters && (
              <>
                <Result
                  rows={[
                    [
                      tr("TBAR 奖励 CC", "TBAR rewards CC"),
                      result.tbar_reward_cc,
                    ],
                    [
                      tr("新增销毁 CC", "Additional burn CC"),
                      result.additional_burn_cc,
                    ],
                    [
                      tr("新增锁仓 CC", "Additional locks CC"),
                      result.locked_reward_cc,
                    ],
                  ]}
                />
                <pre>{JSON.stringify(result.formulas, null, 2)}</pre>
              </>
            )}
            <details>
              <summary>
                {tr("已保存参数版本（", "Saved parameter sets (")}
                {saved.length}）
              </summary>
              <pre>{JSON.stringify(saved, null, 2)}</pre>
            </details>
          </section>
        </>
      )}
      {tab === 3 && (
        <>
          <section>
            <small>OKX SPOT　 /　 CC–USDT</small>
            <h2>{tr("交易所行情", "Exchange activity")}</h2>
            <Result
              rows={[
                [tr("最新成交 USDT", "Last trade USDT"), ticker.last],
                [tr("买卖价差 bps", "Spread bps"), book.spread_bps],
                [tr("24h 成交量 CC", "24h volume CC"), ticker.vol24h],
                [tr("24h 成交额 USDT", "24h turnover USDT"), ticker.volCcy24h],
              ]}
            />
            <Chart
              days={candles.map((r) => r.day)}
              series={[
                {
                  name: tr("CC / USDT 收盘价", "CC / USDT close"),
                  color: "#65dcc6",
                  values: candles.map((r) => +r.data.close),
                },
              ]}
            />
            <footer>
              {tr("已确认 UTC 收盘价 · OKX", "Confirmed UTC closes · OKX")}
              <span>
                {tr("行情时间", "Ticker time")}{" "}
                {ticker.ts ? new Date(+ticker.ts).toISOString() : "N/A"}
              </span>
            </footer>
          </section>
          <section>
            <h2>{tr("订单簿与流动性", "Order book and liquidity")}</h2>
            <Result
              rows={[
                [
                  tr(
                    "买方 1% 可见深度 USDT",
                    "Visible bid depth within 1% · USDT",
                  ),
                  book.bid_depth_usdt,
                ],
                [
                  tr(
                    "卖方 1% 可见深度 USDT",
                    "Visible ask depth within 1% · USDT",
                  ),
                  book.ask_depth_usdt,
                ],
              ]}
            />
            <p>
              {tr("覆盖完整 1% 价格带 买方", "Full 1% band covered · Bid")}{" "}
              {book.bid_band_complete
                ? tr("是", "Yes")
                : tr("否 / N/A", "No / N/A")}
              {tr("卖方", "Ask")}{" "}
              {book.ask_band_complete
                ? tr("是", "Yes")
                : tr("否 / N/A", "No / N/A")}
            </p>
            <Table
              heads={[
                tr("买量 CC", "Bid size CC"),
                tr("买价 USDT", "Bid USDT"),
                tr("卖价 USDT", "Ask USDT"),
                tr("卖量 CC", "Ask size CC"),
              ]}
              rows={(book.book?.bids || [])
                .slice(0, 10)
                .map((b: string[], i: number) => [
                  b[1],
                  b[0],
                  book.book?.asks[i]?.[0],
                  book.book?.asks[i]?.[1],
                ])}
            />
            <details>
              <summary>
                {tr("计算方法与订单簿时间", "Method and order book timestamp")}
              </summary>
              <pre>
                {JSON.stringify(
                  [
                    market.formulas,
                    book.book?.ts
                      ? new Date(+book.book.ts).toISOString()
                      : null,
                  ],
                  null,
                  2,
                )}
              </pre>
            </details>
          </section>
        </>
      )}
      {tab === 4 && (
        <>
          <section>
            <small>MONTE CARLO　 /　 CC–USDT</small>
            <h2>{tr("条件价格推演", "Conditional price scenarios")}</h2>
            <p>
              {tr(
                "每个期限抽样 4,000 次，以最近 60 个日收益估计波动率。误差来自互不重叠的前向测试窗口。",
                "Each horizon uses 4,000 draws and 60 daily returns to estimate volatility. Error metrics use non-overlapping forward test windows.",
              )}
            </p>
            <form onSubmit={form}>
              <Inputs values={c} set={C} />
              {submit(tr("计算并存档", "Calculate and save"))}
            </form>
          </section>
          {forecast && (
            <section>
              <h2>
                {tr("预测区间与历史误差", "Intervals and backtest errors")}
              </h2>
              <p>
                {tr("观测截止", "Data through")}
                {forecast.as_of}
                {tr("· 模型", "· Model")}
                {forecast.model}
                {tr("· 单位 USDT/CC", "· Unit USDT/CC")}
              </p>
              <Table
                heads={[
                  tr("期限", "Horizon"),
                  "P10",
                  "P50",
                  "P90",
                  tr("回测期数", "Test windows"),
                  "MAE",
                  "MAPE",
                  tr("区间覆盖率", "Interval coverage"),
                  tr("状态", "Status"),
                ]}
                rows={forecast.results.map((x: Row) => [
                  x.days + tr("天", "days"),
                  num(x.p10, 5),
                  num(x.p50, 5),
                  num(x.p90, 5),
                  x.tests,
                  num(x.mae, 5),
                  x.mape == null ? "N/A" : num(x.mape * 100) + "%",
                  x.interval_coverage == null
                    ? "N/A"
                    : num(x.interval_coverage * 100) + "%",
                  x.tests
                    ? tr("回测样本有限", "Limited backtest sample")
                    : tr("未经回测的情景推演", "Unbacktested scenario"),
                ])}
              />
              <details>
                <summary>
                  {tr(
                    "条件、公式与逐期回测",
                    "Assumptions, formula and test folds",
                  )}
                </summary>
                <pre>
                  {JSON.stringify(
                    [forecast.parameters, forecast.formula, forecast.results],
                    null,
                    2,
                  )}
                </pre>
              </details>
            </section>
          )}
          <section>
            <h2>
              {tr(
                "基准预测与本机情景记录",
                "Issued baseline and browser scenarios",
              )}
            </h2>
            <Table
              heads={[
                tr("签发时间", "Issued"),
                tr("数据截止", "Data through"),
                tr("内容摘要", "Content digest"),
                tr("检查", "Verify"),
              ]}
              rows={archive.map((x) => [
                x.issued,
                x.as_of,
                x.id.slice(0, 16),
                <button
                  disabled={busy}
                  onClick={() =>
                    api("forecasts/" + x.id)
                      .then(Q)
                      .catch((e) => E(String(e)))
                  }
                >
                  {tr("查看", "Inspect")}
                </button>,
              ])}
            />
            {result?.verified && (
              <p>
                {tr("SHA-256 已验证 ·", "SHA-256 verified ·")}
                {result.id}
              </p>
            )}
            {result?.verified === false && (
              <p role="alert">
                {tr("归档摘要校验失败 ·", "Archive checksum failed ·")}
                {result.id}
              </p>
            )}
          </section>
        </>
      )}
    </>
  );
}
