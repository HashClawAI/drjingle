import React from "react";
import { tr } from "./locale";
export type Row = Record<string, any>;
export { publicApi as api } from "./public-api";
export function num(v: unknown, d = 3) {
  return v == null
    ? "N/A"
    : Number(v).toLocaleString("en-US", { maximumFractionDigits: d });
}
export function Table({
  heads,
  rows,
}: {
  heads: string[];
  rows: React.ReactNode[][];
}) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <p className="empty">{tr("N/A · 暂无记录", "N/A · No records")}</p>
      )}
    </div>
  );
}
