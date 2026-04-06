import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, Legend
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState } from "react";
import { TrendingUp, Award, Target, Clock } from "lucide-react";

interface RepMetrics {
  id: number;
  repId: number;
  date: string;
  doorsKnocked: number;
  contactsMade: number;
  appointmentsSet: number;
  qualifiedLeads: number;
  avgLeadScore: number;
  contactRate: number;
  apptConversionRate: number;
}

interface User {
  id: number;
  name: string;
  role: string;
  email: string;
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function metricColor(value: number, high: number, low: number) {
  if (value >= high) return "text-green-600 dark:text-green-400";
  if (value >= low) return "text-amber-600 dark:text-amber-400";
  return "text-red-500";
}

export default function RepPerformance() {
  const [selectedRep, setSelectedRep] = useState<string>("all");

  const { data: metrics = [], isLoading: metricsLoading } = useQuery<RepMetrics[]>({
    queryKey: ["/api/rep-metrics"],
    queryFn: () => apiRequest("GET", "/api/rep-metrics").then(r => r.json()),
  });

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const reps = users.filter(u => u.role === "canvasser");

  // Aggregate per-rep totals
  const repSummaries = reps.map(rep => {
    const repMetrics = metrics.filter(m => m.repId === rep.id);
    if (repMetrics.length === 0) return null;
    const totals = repMetrics.reduce(
      (acc, m) => ({
        doorsKnocked: acc.doorsKnocked + m.doorsKnocked,
        contactsMade: acc.contactsMade + m.contactsMade,
        appointmentsSet: acc.appointmentsSet + m.appointmentsSet,
        qualifiedLeads: acc.qualifiedLeads + m.qualifiedLeads,
        avgLeadScore: acc.avgLeadScore + m.avgLeadScore,
      }),
      { doorsKnocked: 0, contactsMade: 0, appointmentsSet: 0, qualifiedLeads: 0, avgLeadScore: 0 }
    );
    const count = repMetrics.length;
    return {
      rep,
      doorsKnocked: totals.doorsKnocked,
      contactsMade: totals.contactsMade,
      appointmentsSet: totals.appointmentsSet,
      qualifiedLeads: totals.qualifiedLeads,
      avgLeadScore: Math.round(totals.avgLeadScore / count),
      contactRate: totals.doorsKnocked > 0 ? (totals.contactsMade / totals.doorsKnocked) * 100 : 0,
      apptRate: totals.contactsMade > 0 ? (totals.appointmentsSet / totals.contactsMade) * 100 : 0,
    };
  }).filter(Boolean) as NonNullable<ReturnType<typeof reps[0] extends infer T ? T extends User ? {
    rep: User; doorsKnocked: number; contactsMade: number; appointmentsSet: number;
    qualifiedLeads: number; avgLeadScore: number; contactRate: number; apptRate: number;
  } : never : never>>[];

  // Per-rep trend data
  const trendData = (() => {
    const byDate: Record<string, any> = {};
    const filteredMetrics = selectedRep === "all"
      ? metrics
      : metrics.filter(m => m.repId === Number(selectedRep));

    filteredMetrics.forEach(m => {
      const rep = users.find(u => u.id === m.repId);
      if (!byDate[m.date]) byDate[m.date] = { date: formatDate(m.date), knocked: 0, contacts: 0, appts: 0 };
      byDate[m.date].knocked += m.doorsKnocked;
      byDate[m.date].contacts += m.contactsMade;
      byDate[m.date].appts += m.appointmentsSet;
    });
    return Object.values(byDate).sort((a: any, b: any) => a.date.localeCompare(b.date));
  })();

  // Comparative bar chart data
  const compareData = repSummaries.map(s => ({
    name: s.rep.name.split(" ")[0],
    "Doors": s.doorsKnocked,
    "Contacts": s.contactsMade,
    "Appts": s.appointmentsSet,
  }));

  const topByApptRate = [...repSummaries].sort((a, b) => b.apptRate - a.apptRate);

  return (
    <div className="p-6 space-y-6 max-w-[1200px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-base font-bold font-display">Rep Performance</h2>
          <p className="text-xs text-muted-foreground">Quality-adjusted metrics — admin and manager view only</p>
        </div>
        <Select value={selectedRep} onValueChange={setSelectedRep}>
          <SelectTrigger className="h-8 w-40 text-xs" data-testid="rep-filter">
            <SelectValue placeholder="All Reps" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Reps</SelectItem>
            {reps.map(r => (
              <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Rep cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {metricsLoading ? (
          [...Array(4)].map((_, i) => <div key={i} className="h-36 skeleton rounded-lg" />)
        ) : repSummaries.slice(0, 4).map((s, i) => (
          <div key={s.rep.id} className="bg-card border rounded-lg p-4 space-y-3" data-testid={`rep-card-${s.rep.id}`}>
            <div className="flex items-start gap-2">
              <div className="relative">
                <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs font-bold">
                  {s.rep.name.split(" ").map(n => n[0]).join("").slice(0, 2)}
                </div>
                {i === 0 && <Award size={12} className="absolute -top-1 -right-1 text-amber-500" />}
              </div>
              <div>
                <p className="text-sm font-semibold">{s.rep.name}</p>
                <p className="text-xs text-muted-foreground">Canvasser</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <div className="text-muted-foreground">Doors</div>
                <div className="font-bold tabular">{s.doorsKnocked}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Contact Rate</div>
                <div className={`font-bold tabular ${metricColor(s.contactRate, 50, 35)}`}>
                  {s.contactRate.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Appt Rate</div>
                <div className={`font-bold tabular ${metricColor(s.apptRate, 15, 10)}`}>
                  {s.apptRate.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Avg Score</div>
                <div className={`font-bold tabular ${metricColor(s.avgLeadScore, 65, 50)}`}>
                  {s.avgLeadScore}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Activity trend */}
        <div className="bg-card border rounded-lg p-4">
          <h3 className="text-sm font-semibold mb-3">Activity Trend</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6, border: "1px solid hsl(var(--border))" }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="knocked" name="Knocked" fill="#2563eb" radius={[3, 3, 0, 0]} />
              <Bar dataKey="contacts" name="Contacts" fill="#16a34a" radius={[3, 3, 0, 0]} />
              <Bar dataKey="appts" name="Appts" fill="#d97706" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Rep comparison */}
        <div className="bg-card border rounded-lg p-4">
          <h3 className="text-sm font-semibold mb-3">Rep Comparison</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={compareData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6, border: "1px solid hsl(var(--border))" }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Doors" fill="#2563eb" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Contacts" fill="#16a34a" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Appts" fill="#d97706" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Detailed table */}
      <div className="bg-card border rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b">
          <h3 className="text-sm font-semibold">Quality-Adjusted Metrics</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Coaching and assignment view — not visible in field app</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b bg-muted/30">
                {["Rep", "Doors Knocked", "Contact Rate", "Appt Rate", "Qualified Leads", "Avg Score", "Rank"].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 font-semibold text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {topByApptRate.map((s, i) => (
                <tr key={s.rep.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors" data-testid={`rep-table-${s.rep.id}`}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold">
                        {s.rep.name[0]}
                      </div>
                      <span className="font-medium">{s.rep.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 tabular font-medium">{s.doorsKnocked}</td>
                  <td className="px-4 py-3">
                    <span className={`tabular font-semibold ${metricColor(s.contactRate, 50, 35)}`}>
                      {s.contactRate.toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`tabular font-semibold ${metricColor(s.apptRate, 15, 10)}`}>
                      {s.apptRate.toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-4 py-3 tabular">{s.qualifiedLeads}</td>
                  <td className="px-4 py-3">
                    <span className={`tabular font-semibold ${metricColor(s.avgLeadScore, 65, 50)}`}>
                      {s.avgLeadScore}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {i === 0 ? (
                      <span className="flex items-center gap-1 text-amber-600 font-semibold">
                        <Award size={11} />#{i + 1}
                      </span>
                    ) : (
                      <span className="text-muted-foreground tabular">#{i + 1}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
