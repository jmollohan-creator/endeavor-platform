import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, Legend
} from "recharts";
import { DollarSign, TrendingUp, Target, Award, AlertTriangle } from "lucide-react";

interface TerritoryRoi {
  id: number;
  territoryId: number;
  period: string;
  doorsKnocked: number;
  contactsMade: number;
  appointmentsSet: number;
  closedDeals: number;
  revenue: number;
  estimatedCost: number;
  costPerAcquisition: number;
  revenuePerDoor: number;
  saturationPct: number;
  division: string;
}

interface Territory {
  id: number;
  name: string;
  division: string;
}

const DIVISION_COLORS: Record<string, string> = {
  roofing: "#2563eb",
  siding: "#16a34a",
  windows_doors: "#d97706",
  multifamily: "#7c3aed",
};

const DIVISION_LABELS: Record<string, string> = {
  roofing: "Roofing",
  siding: "Siding",
  windows_doors: "Windows & Doors",
  multifamily: "Multi-Family",
};

function formatCurrency(n: number) {
  if (n >= 1000) return `$${(n / 1000).toFixed(0)}k`;
  return `$${n.toFixed(0)}`;
}

function formatPct(n: number) {
  return `${n.toFixed(0)}%`;
}

export default function TerritoryROI() {
  const [period, setPeriod] = useState("2026-04");

  const { data: roi = [], isLoading: roiLoading } = useQuery<TerritoryRoi[]>({
    queryKey: ["/api/territory-roi"],
    queryFn: () => apiRequest("GET", "/api/territory-roi").then(r => r.json()),
  });

  const { data: territories = [] } = useQuery<Territory[]>({
    queryKey: ["/api/territories"],
    queryFn: () => apiRequest("GET", "/api/territories").then(r => r.json()),
  });

  const terrMap = Object.fromEntries(territories.map(t => [t.id, t]));

  const periodData = roi.filter(r => r.period === period).map(r => ({
    ...r,
    name: terrMap[r.territoryId]?.name || `Territory #${r.territoryId}`,
  }));

  const allPeriods = Array.from(new Set(roi.map(r => r.period))).sort().reverse();

  const totalRevenue = periodData.reduce((s, r) => s + r.revenue, 0);
  const totalDeals = periodData.reduce((s, r) => s + r.closedDeals, 0);
  const bestRow = periodData.slice().sort((a, b) => b.revenue - a.revenue)[0];
  const avgCpa = periodData.filter(r => r.costPerAcquisition > 0)
    .reduce((s, r, _, arr) => s + r.costPerAcquisition / arr.length, 0);

  return (
    <div className="p-6 space-y-6 max-w-[1400px] mx-auto">
      {/* Admin Disclaimer */}
      <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
        <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
        Revenue data and ROI analytics are admin-layer only — not visible in the field app.
      </div>

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-base font-bold font-display">Territory ROI Analytics</h2>
          <p className="text-xs text-muted-foreground">Revenue performance by territory and division</p>
        </div>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-36 h-8 text-xs" data-testid="period-selector">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {allPeriods.map(p => (
              <SelectItem key={p} value={p}>{p}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          {
            label: "Total Revenue",
            value: formatCurrency(totalRevenue),
            icon: DollarSign,
            color: "text-green-600",
            sub: `${period}`
          },
          {
            label: "Best Territory",
            value: bestRow?.name || "—",
            icon: Award,
            color: "text-blue-600",
            sub: bestRow ? formatCurrency(bestRow.revenue) : "—"
          },
          {
            label: "Avg Cost Per Acq.",
            value: formatCurrency(avgCpa),
            icon: Target,
            color: "text-amber-500",
            sub: "per closed deal"
          },
          {
            label: "Total Closed Deals",
            value: totalDeals,
            icon: TrendingUp,
            color: "text-purple-600",
            sub: `across ${periodData.length} territories`
          },
        ].map(s => (
          <div key={s.label} className="rounded-lg border bg-card p-4 space-y-1" data-testid={`roi-kpi-${s.label.toLowerCase().replace(/[\s.]+/g, "-")}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground uppercase tracking-wide font-medium">{s.label}</span>
              <s.icon size={15} className={s.color} />
            </div>
            <div className="text-xl font-bold font-display">{s.value}</div>
            <div className="text-xs text-muted-foreground">{s.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Revenue by Territory</CardTitle>
          </CardHeader>
          <CardContent>
            {roiLoading ? (
              <div className="h-48 skeleton rounded" />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={periodData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={45} />
                  <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} />
                  <Tooltip
                    formatter={(v: number) => [`$${v.toLocaleString()}`, "Revenue"]}
                    contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid hsl(var(--border))" }}
                  />
                  <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                    {periodData.map(row => (
                      <Cell key={row.id} fill={DIVISION_COLORS[row.division] || "#6b7280"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Cost Per Acquisition by Territory</CardTitle>
          </CardHeader>
          <CardContent>
            {roiLoading ? (
              <div className="h-48 skeleton rounded" />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={periodData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={45} />
                  <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `$${v.toFixed(0)}`} />
                  <Tooltip
                    formatter={(v: number) => [`$${v.toLocaleString()}`, "CPA"]}
                    contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid hsl(var(--border))" }}
                  />
                  <Bar dataKey="costPerAcquisition" radius={[4, 4, 0, 0]}>
                    {periodData.map(row => (
                      <Cell
                        key={row.id}
                        fill={row.costPerAcquisition > 4000 ? "#ef4444" : row.costPerAcquisition > 2500 ? "#f59e0b" : "#16a34a"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Division Legend */}
      <div className="flex flex-wrap gap-3 text-xs">
        {Object.entries(DIVISION_LABELS).map(([key, label]) => (
          <span key={key} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: DIVISION_COLORS[key] }} />
            {label}
          </span>
        ))}
      </div>

      {/* Detailed Table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Detailed Breakdown — {period}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Territory</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Division</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">Doors</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">Contact %</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">Appts</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">Closed</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">Revenue</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">Est. Cost</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">CPA</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">Rev/Door</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">Saturation</th>
                </tr>
              </thead>
              <tbody>
                {roiLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b">
                      <td colSpan={11} className="px-4 py-3"><div className="h-4 skeleton rounded" /></td>
                    </tr>
                  ))
                ) : periodData.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center text-muted-foreground">No data for this period.</td>
                  </tr>
                ) : periodData.map(row => {
                  const contactRate = row.doorsKnocked > 0 ? (row.contactsMade / row.doorsKnocked * 100).toFixed(0) : "0";
                  return (
                    <tr key={row.id} className="border-b hover:bg-muted/20 transition-colors" data-testid={`roi-row-${row.id}`}>
                      <td className="px-4 py-2.5 font-medium text-foreground">{row.name}</td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium" style={{ background: DIVISION_COLORS[row.division] + "22", color: DIVISION_COLORS[row.division] }}>
                          {DIVISION_LABELS[row.division] || row.division}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular">{row.doorsKnocked}</td>
                      <td className="px-4 py-2.5 text-right tabular">{contactRate}%</td>
                      <td className="px-4 py-2.5 text-right tabular">{row.appointmentsSet}</td>
                      <td className="px-4 py-2.5 text-right tabular font-medium">{row.closedDeals}</td>
                      <td className="px-4 py-2.5 text-right tabular font-medium text-green-700 dark:text-green-400">${row.revenue.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right tabular text-muted-foreground">${row.estimatedCost.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right tabular">
                        <span className={row.costPerAcquisition > 4000 ? "text-red-600 dark:text-red-400" : row.costPerAcquisition > 2500 ? "text-amber-600 dark:text-amber-400" : "text-green-700 dark:text-green-400"}>
                          ${row.costPerAcquisition.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular">${row.revenuePerDoor.toFixed(0)}</td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(row.saturationPct, 100)}%`,
                                background: row.saturationPct >= 90 ? "#ef4444" : row.saturationPct >= 60 ? "#f59e0b" : "#2563eb"
                              }}
                            />
                          </div>
                          <span className="tabular w-8">{formatPct(row.saturationPct)}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
