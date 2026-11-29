import React from "react";
import { tr } from "./locale";
("use client");
import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { LineChart, BarChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  CanvasRenderer,
]);
export type Series = {
  name: string;
  values: (number | null)[];
  color: string;
  type?: "bar" | "line";
};
export function Chart({ days, series }: { days: string[]; series: Series[] }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    const c = echarts.init(el.current);
    c.setOption({
      animation: false,
      textStyle: { fontFamily: "monospace" },
      tooltip: {
        trigger: "axis",
        backgroundColor: "#15242c",
        borderColor: "#355059",
        textStyle: { color: "#eef6f4" },
      },
      grid: { left: 62, right: 18, top: 18, bottom: 35 },
      xAxis: {
        type: "category",
        data: days,
        boundaryGap: false,
        axisLine: { lineStyle: { color: "#31414a" } },
        axisLabel: { color: "#96a7af", formatter: (s: string) => s.slice(5) },
      },
      yAxis: {
        type: "value",
        scale: true,
        splitNumber: 4,
        axisLabel: {
          color: "#96a7af",
          formatter: (v: number) =>
            Intl.NumberFormat("en", {
              notation: "compact",
              maximumFractionDigits: 3,
            }).format(v),
        },
        splitLine: { lineStyle: { color: "#25333b", type: "dashed" } },
      },
      series: series.map((s) => ({
        name: s.name,
        data: s.values,
        type: s.type || "line",
        showSymbol: false,
        lineStyle: { width: 2 },
        itemStyle: { color: s.color },
        areaStyle: s.type === "bar" ? undefined : { opacity: 0.065 },
        connectNulls: false,
      })),
    });
    const obs = new ResizeObserver(() => c.resize());
    obs.observe(el.current);
    return () => {
      obs.disconnect();
      c.dispose();
    };
  }, [days, series]);
  return (
    <div
      ref={el}
      className="chart"
      role="img"
      aria-label={
        series.map((x) => x.name).join("、") + tr("历史走势图", "history")
      }
    />
  );
}
