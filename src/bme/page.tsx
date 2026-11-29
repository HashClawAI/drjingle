import React from "react";
import { tr } from "./locale";
("use client");
import { useEffect, useState } from "react";
import { Chart, Series } from "./chart";
import { refreshFeed } from "./public-api";
import { Labs } from "./research";
import { Row, api, Table, num } from "./shared";
const tabs = [
  tr("网络总览", "Network overview"),
  tr("经济模型", "Economic models"),
  tr("治理政策", "Governance"),
  tr("交易市场", "Markets"),
  tr("预测档案", "Forecast archive"),
  tr("数据校验", "Data integrity"),
];
const en = [
  "Network overview",
  "Economic models",
  "Governance",
  "Market intelligence",
  "Forecast archive",
  "Data integrity",
];
const icons = ["◫", "≋", "⌘", "⌁", "◷", "◎"];
const groups: Record<string, [string, string, string][]> = {
  [tr("铸造与销毁", "Mint and burn")]: [
    ["mint", tr("每日铸造", "Daily mint"), "#65dcc6"],
    ["burn", tr("每日销毁", "Daily burn"), "#edb86c"],
  ],
  [tr("供应量", "Supply")]: [
    ["supply", tr("索引供应量", "Indexed supply"), "#65dcc6"],
    ["registry_supply", tr("注册表供应量", "Registry supply"), "#edb86c"],
  ],
  [tr("奖励池", "Reward pool")]: [
    ["reward_pool", tr("计划奖励总额", "Scheduled rewards"), "#91aef0"],
  ],
  [tr("优惠券费率", "Coupon rate")]: [
    ["coupon_rate", tr("FA 加权费率", "Weighted FA rate"), "#edb86c"],
  ],
};
export default function Page() {
  const [tab, T] = useState(0),
    [range, R] = useState(90),
    [group, G] = useState(tr("铸造与销毁", "Mint and burn")),
    [data, S] = useState<Row>({}),
    [error, E] = useState(""),
    [loading, L] = useState(true),
    [revision, V] = useState(0);
  useEffect(() => {
    let active = true;
    L(true);
    const paths = [
      "history",
      "methods",
      "status",
      "market",
      "policies",
      "forecasts",
    ];
    Promise.allSettled(paths.map((p) => api(p))).then((res) => {
      if (!active) return;
      const out: Row = {},
        errs: string[] = [];
      res.forEach((v, i) => {
        if (v.status === "fulfilled") out[paths[i]] = v.value;
        else errs.push(v.reason.message);
      });
      S(out);
      E(errs.join(" · "));
      L(false);
    });
    return () => {
      active = false;
    };
  }, [revision]);
  const history: Row[] = data.history || [],
    latest = history.at(-1) || {},
    view = history.slice(-range),
    status = data.status || {},
    meta = data.methods || {};
  const plot: Series[] = groups[group].map(([key, name, color]) => ({
    name,
    color,
    values: view.map((r) => (r[key] == null ? null : Number(r[key]))),
  }));
  const [audit, A] = useState<Row[] | null>(null),
    [auditDay, D] = useState("");
  const inspect = async (day: string) => {
    D(day);
    A(null);
    try {
      A(await api("evidence/" + day));
    } catch (e) {
      E(String(e));
    }
  };
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <span className="symbol">◉</span>
          <div>
            Canton<b>Observatory</b>
          </div>
        </div>
        <small>RESEARCH WORKSPACE</small>
        <nav>
          {tabs.map((n, i) => (
            <button
              key={n}
              onClick={() => T(i)}
              className={tab === i ? "active" : ""}
            >
              <span>{icons[i]}</span>
              {n}
            </button>
          ))}
        </nav>
        <div className="sidefoot">
          <i /> Canton MainNet
          <br />
          <em>PROTOCOL RESEARCH</em>
        </div>
      </aside>
      <main>
        <header>
          <span>
            {tr("研究工作台 /", "Research workspace /")}
            <strong>{tabs[tab]}</strong>
          </span>
          <button
            onClick={() => {
              refreshFeed();
              V(revision + 1);
            }}
            disabled={loading}
          >
            {loading
              ? tr("载入中…", "Loading…")
              : tr("↻ 刷新数据", "↻ Refresh data")}
          </button>
        </header>
        <div className="content">
          <div className="title">
            <div>
              <small>CANTON NETWORK　 /　 {en[tab].toUpperCase()}</small>
              <h1>{tabs[tab]}</h1>
            </div>
            <div className="asof">
              {tr("最近链上统计日", "Latest ledger day")}
              <b>{latest.day || "N/A"} UTC</b>
            </div>
          </div>
          {status.fallback && (
            <p className="alert">
              {tr(
                "更新源暂不可用，当前显示随网站发布的快照。",
                "The update feed is unavailable. Showing the bundled release snapshot.",
              )}
            </p>
          )}
          {error && (
            <p role="alert" className="alert">
              {error}
            </p>
          )}
          {tab === 0 && (
            <>
              <div className="kpis">
                {[
                  [tr("索引核算供应量", "Indexed supply"), "supply", "CC"],
                  [tr("每日铸造", "Daily mint"), "mint", "CC"],
                  [tr("每日销毁", "Daily burn"), "burn", "CC"],
                  [tr("销毁 / 铸造", "Burn / mint"), "bme", "×"],
                ].map(([label, k, unit]) => (
                  <article key={k}>
                    <small>{label}</small>
                    <strong>
                      {latest[k] == null
                        ? "N/A"
                        : Intl.NumberFormat("en-US", {
                            notation: "compact",
                            maximumFractionDigits: 3,
                          }).format(+latest[k])}
                      <sub>{unit}</sub>
                    </strong>
                    <em>
                      {meta[k]?.source || "N/A"}
                      {tr("· 衍生", "· Derived")}
                    </em>
                  </article>
                ))}
              </div>
              <section>
                <div className="sectionHead">
                  <div>
                    <small>MONETARY ACTIVITY</small>
                    <h2>{tr("货币活动", "Monetary activity")}</h2>
                  </div>
                  <div className="segments">
                    {[30, 90, 365].map((d) => (
                      <button
                        key={d}
                        className={range === d ? "sel" : ""}
                        onClick={() => R(d)}
                      >
                        {d}D
                      </button>
                    ))}
                  </div>
                </div>
                <div className="plotControls">
                  <select
                    aria-label={tr("图表指标", "Chart metric")}
                    value={group}
                    onChange={(e) => G(e.target.value)}
                  >
                    {Object.keys(groups).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                  <div>
                    {plot.map((s) => (
                      <label key={s.name}>
                        <i style={{ background: s.color }} />
                        {s.name}
                      </label>
                    ))}
                  </div>
                </div>
                <Chart days={view.map((r) => r.day)} series={plot} />
                <footer>
                  {tr("UTC 日度 ·", "Daily UTC ·")}
                  {view.length}
                  {tr("个观测日", "observations")}
                  <span>
                    {view[0]?.day} — {view.at(-1)?.day}
                  </span>
                </footer>
              </section>
              {latest.registry_gap != null &&
                Math.abs(Number(latest.registry_gap)) > 0.01 && (
                  <p className="alert">
                    {tr(
                      "日末供应量对账未通过 · 索引与注册表差额",
                      "Supply reconciliation failed · Index minus registry",
                    )}{" "}
                    {num(latest.registry_gap)} CC　
                    <button onClick={() => T(5)}>
                      {tr("查看对账", "Inspect difference")}
                    </button>
                  </p>
                )}
              <section>
                <div className="sectionHead">
                  <div>
                    <small>DAILY LEDGER</small>
                    <h2>{tr("近期账本", "Recent ledger")}</h2>
                  </div>
                  <button onClick={() => T(5)}>
                    {tr("核验来源 ↗", "Inspect evidence ↗")}
                  </button>
                </div>
                <Table
                  heads={[
                    tr("统计日 · UTC", "Date · UTC"),
                    tr("铸造 CC", "Mint CC"),
                    tr("销毁 CC", "Burn CC"),
                    tr("净变化 CC", "Net CC"),
                    tr("奖励池 CC", "Reward pool CC"),
                    tr("FA 券率", "FA coupon rate"),
                  ]}
                  rows={history
                    .slice(-7)
                    .reverse()
                    .map((r) => [
                      r.day,
                      ...[
                        "mint",
                        "burn",
                        "net",
                        "reward_pool",
                        "coupon_rate",
                      ].map((k) => num(r[k])),
                    ])}
                />
              </section>
            </>
          )}
          {tab > 0 && tab < 5 && (
            <Labs tab={tab} data={data} refresh={() => V((v) => v + 1)} />
          )}
          {tab === 5 && (
            <>
              <section>
                <h2>{tr("供应量对账", "Supply reconciliation")}</h2>
                <p className="alert">
                  {latest.registry_gap == null
                    ? tr(
                        "日末供应量对账 N/A",
                        "Closing supply comparison unavailable",
                      )
                    : Math.abs(Number(latest.registry_gap)) > 0.01
                      ? tr(
                          "日末供应量对账未通过",
                          "Closing supply reconciliation failed",
                        )
                      : tr(
                          "日末供应量在容差内",
                          "Closing supply within tolerance",
                        )}
                  {tr("· 绝对容差 0.01 CC", "· Absolute tolerance 0.01 CC")}
                </p>
                <p>
                  {tr(
                    "双注册表同一时点差额",
                    "Difference between registries at the same instant",
                  )}
                  <b>{num(status.registry_difference, 10)} CC</b>
                </p>
                <Table
                  heads={[
                    tr("主网来源", "Mainnet source"),
                    tr("核算时间", "As of"),
                    tr("供应量 CC", "Supply CC"),
                  ]}
                  rows={(status.registry || []).map((x: Row) => [
                    x.source,
                    x.totalSupplyAsOf,
                    num(x.totalSupply),
                  ])}
                />
                <p>
                  {tr("日末注册表余额", "Closing registry balance")}
                  {num(latest.registry_supply)}
                  {tr("CC · 索引核算余额", "CC · Indexed balance")}
                  {num(latest.supply)} CC
                </p>
                <p>
                  {tr("日末索引与注册表差额", "Closing index minus registry")}
                  {num(latest.registry_gap)}
                  {tr("CC · 索引滚动差额", "CC · Roll-forward residual")}
                  {num(latest.rollforward_error, 8)} CC
                </p>
              </section>
              <section>
                <h2>{tr("采集任务", "Ingestion jobs")}</h2>
                <Table
                  heads={[
                    tr("来源", "Source"),
                    tr("最近尝试", "Last attempt"),
                    tr("状态", "Status"),
                  ]}
                  rows={(status.jobs || []).map((j: Row) => [
                    j.feed,
                    j.updated,
                    j.error || tr("成功", "Success"),
                  ])}
                />
              </section>
              <section>
                <h2>{tr("指标字典", "Metric dictionary")}</h2>
                <Table
                  heads={[
                    tr("指标", "Metric"),
                    tr("公式", "Formula"),
                    tr("来源", "Source"),
                    tr("单位", "Unit"),
                    tr("最近记录更新", "Record updated"),
                  ]}
                  rows={Object.entries(meta).map(([k, m]: [string, any]) => [
                    k,
                    m.formula,
                    m.source,
                    m.unit,
                    m.source === "CCTools"
                      ? latest.record_updated
                      : latest.flow_updated,
                  ])}
                />
              </section>
              <section>
                <h2>{tr("原始证据", "Source evidence")}</h2>
                <input
                  aria-label={tr("核验日期", "Evidence date")}
                  type="date"
                  min="2026-08-01"
                  value={auditDay || latest.day || ""}
                  onChange={(e) => D(e.target.value)}
                />{" "}
                <button onClick={() => inspect(auditDay || latest.day)}>
                  {tr("读取记录", "Read records")}
                </button>
                {audit && <pre>{JSON.stringify(audit, null, 2)}</pre>}
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
