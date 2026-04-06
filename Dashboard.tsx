import { useQuery } from "@tanstack/react-query";
import type { PipelineStats } from "../../../server/storage";
import { apiRequest } from "@/lib/queryClient";
import { Link } from "wouter";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend
} from "recharts";
import {
  DoorOpen, Users, CalendarCheck, Star, MapPin, Home,
  TrendingUp, AlertTriangle, ArrowUpRight, ArrowDownRight,
  Brain, Bell, Copy, ShieldOff, DollarSign, Award
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface IntelligenceSummary {
  highRentalRisk: number;
  ownerConfirmed: number;
  needsReview: number;
  pendingFollowUps: number;
  urgentFollowUps: number;
  overdueFollowUps: number;
  pendingDuplicates: number;
  suppressedProperties: number;
  totalRoiRevenue: number;
  bestTerritoryName: string;
  bestTerritoryRevenue: number;
  avgCostPerAcquisition: number;
}

interface DashboardStats {
  totalDoorsKnocked: number;
  contactsMade: number;
  appointmentsSet: number;
  qualifiedLeads: number;
  avgLeadScore: number;
  activeTerritoriesCount: number;
  rentalsDetected: number;
  duplicatesFound: number;
  activeReps: number;
  divisionBreakdown: { division: string; count: number }[];
  leadQualityDistribution: { band: string; count: number }[];
  topReps: { repId: number; name: string; doorsKnocked: number; apptRate: number }[];
  weeklyActivity: { date: string; knocked: number; contacts: number; appts: number }[];
  occupancyBreakdown: { status: string; count: number }[];
}

const DIVISION_COLORS = {
  roofing: "#2563eb",
  siding: "#16a34a",
  windows_doors: "#d97706",
  multifamily: "#7c3aed",
};

const BAND_COLORS = {
  high: "#16a34a",
  active: "#2563eb",
  nurture: "#d97706",
  low: "#9ca3af",
};

const OCC_COLORS: Record<string, string> = {
  owner_occupied: "#16a34a",
  likely_owner: "#4ade80",
  unknown: "#9ca3af",
  likely_rental: "#f59e0b",
  confirmed_rental: "#ef4444",
  needs_review: "#8b5cf6",
};

function KPICard({
  title, value, sub, icon: Icon, trend, trendLabel, accent = false
}: {
  title: string;
  value: string | number;
  sub?: string;
  icon: React.ElementType;
  trend?: "up" | "down" | "neutral";
  trendLabel?: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-lg p-4 border flex flex-col gap-2 ${accent ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border"}`}
      data-testid={`kpi-${title.toLowerCase().replace(/\s+/g, "-")}`}
    >
      <div className="flex items-center justify-between">
        <span className={`text-xs font-medium uppercase tracking-wide ${accent ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
          {title}
        </span>
        <Icon size={16} className={accent ? "text-primary-foreground/60" : "text-muted-foreground"} />
      </div>
      <div className={`text-2xl font-bold tabular font-display ${accent ? "text-primary-foreground" : ""}`}>
        {value}
      </div>
      {(sub || trendLabel) && (
        <div className="flex items-center gap-1.5">
          {trend && trend !== "neutral" && (
            trend === "up"
              ? <ArrowUpRight size={13} className={accent ? "text-primary-foreground/70" : "text-green-600"} />
              : <ArrowDownRight size={13} className="text-red-500" />
          )}
          <span className={`text-xs ${accent ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
            {trendLabel || sub}
          </span>
        </div>
      )}
    </div>
  );
}

function SkeletonKPI() {
  return <div className="rounded-lg h-28 skeleton" />;
}

const DIVISION_LABELS: Record<string, string> = {
  roofing: "Roofing",
  siding: "Siding",
  windows_doors: "Windows & Doors",
  multifamily: "Multi-Family",
};

const BAND_LABELS: Record<string, string> = {
  high: "High Priority (75-100)",
  active: "Active (50-74)",
  nurture: "Nurture (25-49)",
  low: "Low (0-24)",
};

const OCC_LABELS: Record<string, string> = {
  owner_occupied: "Owner Occupied",
  likely_owner: "Likely Owner",
  unknown: "Unknown",
  likely_rental: "Likely Rental",
  confirmed_rental: "Confirmed Rental",
  needs_review: "Needs Review",
};

function formatDate(d: string) {
  const date = new Date(d);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function Dashboard() {
  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard/stats"],
    queryFn: () => apiRequest("GET", "/api/dashboard/stats").then(r => r.json()),
    refetchInterval: 60000,
  });

  const { data: intel } = useQuery<IntelligenceSummary>({
    queryKey: ["/api/intelligence/summary"],
    queryFn: () => apiRequest("GET", "/api/intelligence/summary").then(r => r.json()),
    refetchInterval: 60000,
  });

  if (isLoading || !stats) {
    return (
      <div className="p-6 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => <SkeletonKPI key={i} />)}
        </div>
      </div>
    );
  }

  const contactRate = stats.totalDoorsKnocked > 0
    ? ((stats.contactsMade / stats.totalDoorsKnocked) * 100).toFixed(1)
    : "0";
  const apptRate = stats.contactsMade > 0
    ? ((stats.appointmentsSet / stats.contactsMade) * 100).toFixed(1)
    : "0";

  return (
    <div className="p-6 space-y-6 max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold font-display">Executive Overview</h2>
          <p className="text-xs text-muted-foreground">Last 3 days — refreshes every 60s</p>
        </div>
        <Badge variant="outline" className="text-xs gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
          Live
        </Badge>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" data-testid="kpi-grid">
        <KPICard
          title="Doors Knocked"
          value={stats.totalDoorsKnocked.toLocaleString()}
          icon={DoorOpen}
          trendLabel="+12% vs last week"
          trend="up"
          accent
        />
        <KPICard
          title="Contact Rate"
          value={`${contactRate}%`}
          icon={Users}
          trendLabel={`${stats.contactsMade} contacts made`}
          trend="up"
        />
        <KPICard
          title="Appt. Conversion"
          value={`${apptRate}%`}
          icon={CalendarCheck}
          trendLabel={`${stats.appointmentsSet} appointments set`}
          trend="up"
        />
        <KPICard
          title="Avg Lead Score"
          value={stats.avgLeadScore}
          icon={Star}
          trendLabel="out of 100"
          trend="neutral"
        />
      </div>

      {/* Secondary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          title="Active Territories"
          value={stats.activeTerritoriesCount}
          icon={MapPin}
          trendLabel="zones in progress"
        />
        <KPICard
          title="Rentals Detected"
          value={stats.rentalsDetected}
          icon={Home}
          trendLabel="auto-flagged"
          trend="neutral"
        />
        <KPICard
          title="Qualified Leads"
          value={stats.qualifiedLeads}
          icon={TrendingUp}
          trendLabel="scored & routed"
          trend="up"
        />
        <KPICard
          title="Active Reps"
          value={stats.activeReps}
          icon={Users}
          trendLabel="in the field"
          trend="neutral"
        />
      </div>

      {/* Charts row */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* Weekly Activity */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Weekly Field Activity</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={stats.weeklyActivity.map(d => ({ ...d, date: formatDate(d.date) }))}>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid hsl(var(--border))" }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="knocked" stroke="#2563eb" strokeWidth={2} dot={false} name="Doors Knocked" />
                <Line type="monotone" dataKey="contacts" stroke="#16a34a" strokeWidth={2} dot={false} name="Contacts" />
                <Line type="monotone" dataKey="appts" stroke="#d97706" strokeWidth={2} dot={false} name="Appointments" />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Division Breakdown */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Leads by Division</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={stats.divisionBreakdown}
                  dataKey="count"
                  nameKey="division"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                >
                  {stats.divisionBreakdown.map((entry) => (
                    <Cell
                      key={entry.division}
                      fill={DIVISION_COLORS[entry.division as keyof typeof DIVISION_COLORS] || "#6b7280"}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v, name) => [v, DIVISION_LABELS[name as string] || name]}
                  contentStyle={{ fontSize: 12, borderRadius: 8 }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-1 mt-1">
              {stats.divisionBreakdown.map(d => (
                <div key={d.division} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ background: DIVISION_COLORS[d.division as keyof typeof DIVISION_COLORS] || "#6b7280" }}
                    />
                    <span className="text-muted-foreground">{DIVISION_LABELS[d.division] || d.division}</span>
                  </div>
                  <span className="font-medium tabular">{d.count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Phase 2: Intelligence Signals */}
      {intel && (
        <>
          <div>
            <h3 className="text-sm font-semibold font-display mb-3">Intelligence Signals</h3>
            <div className="grid lg:grid-cols-3 gap-4">
              {/* Property Intelligence */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
                    <Brain size={13} className="text-blue-600" /> Property Intelligence
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-red-500" />High Rental Risk</span>
                    <span className="font-bold tabular text-red-600 dark:text-red-400">{intel.highRentalRisk}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-green-500" />Owner Confirmed</span>
                    <span className="font-bold tabular text-green-700 dark:text-green-400">{intel.ownerConfirmed}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-purple-500" />Needs Review</span>
                    <span className="font-bold tabular text-purple-700 dark:text-purple-400">{intel.needsReview}</span>
                  </div>
                  <div className="pt-1">
                    <Link href="/intelligence" className="text-xs text-primary hover:underline">View Intelligence →</Link>
                  </div>
                </CardContent>
              </Card>

              {/* Follow-Up Queue */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
                    <Bell size={13} className="text-amber-500" /> Follow-Up Queue
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-blue-500" />Pending</span>
                    <span className="font-bold tabular text-blue-600 dark:text-blue-400">{intel.pendingFollowUps}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-red-500" />Urgent</span>
                    <span className="font-bold tabular text-red-600 dark:text-red-400">{intel.urgentFollowUps}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-orange-500" />Overdue</span>
                    <span className="font-bold tabular text-orange-600 dark:text-orange-400">{intel.overdueFollowUps}</span>
                  </div>
                  <div className="pt-1">
                    <Link href="/follow-ups" className="text-xs text-primary hover:underline">View Queue →</Link>
                  </div>
                </CardContent>
              </Card>

              {/* Duplicate & Suppression */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
                    <Copy size={13} className="text-amber-600" /> Duplicate & Suppression
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-amber-500" />Pending Duplicates</span>
                    <span className="font-bold tabular text-amber-600 dark:text-amber-400">{intel.pendingDuplicates}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-gray-400" />Suppressed Props.</span>
                    <span className="font-bold tabular">{intel.suppressedProperties}</span>
                  </div>
                  <div className="pt-1">
                    <Link href="/duplicates" className="text-xs text-primary hover:underline">Review Duplicates →</Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Territory ROI Card */}
          <Card className="border-green-200 dark:border-green-900">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-semibold flex items-center justify-between">
                <span className="flex items-center gap-1.5"><DollarSign size={13} className="text-green-600" /> Territory ROI — Current Month</span>
                <Link href="/roi" className="text-xs font-normal text-primary hover:underline">View All →</Link>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-6">
                <div>
                  <div className="text-xs text-muted-foreground">Total Revenue</div>
                  <div className="text-base font-bold font-display text-green-700 dark:text-green-400">
                    ${intel.totalRoiRevenue.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Best Territory</div>
                  <div className="text-sm font-semibold flex items-center gap-1">
                    <Award size={12} className="text-blue-600" />
                    {intel.bestTerritoryName}
                  </div>
                  <div className="text-xs text-muted-foreground">${intel.bestTerritoryRevenue.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Avg. Cost / Acquisition</div>
                  <div className="text-base font-bold font-display">${intel.avgCostPerAcquisition.toLocaleString()}</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Bottom row */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* Lead Quality Distribution */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Lead Quality Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={150}>
              <BarChart data={stats.leadQualityDistribution} layout="vertical">
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis
                  dataKey="band"
                  type="category"
                  tick={{ fontSize: 11 }}
                  width={55}
                  tickFormatter={b => BAND_LABELS[b]?.split(" ")[0] || b}
                />
                <Tooltip
                  formatter={(v, n) => [v, "Leads"]}
                  contentStyle={{ fontSize: 12, borderRadius: 8 }}
                />
                <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                  {stats.leadQualityDistribution.map(d => (
                    <Cell key={d.band} fill={BAND_COLORS[d.band as keyof typeof BAND_COLORS] || "#9ca3af"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="space-y-1 mt-2">
              {["high","active","nurture","low"].map(band => {
                const d = stats.leadQualityDistribution.find(x => x.band === band);
                return d ? (
                  <div key={band} className="flex items-center justify-between text-xs">
                    <span className={`band-${band} px-1.5 py-0.5 rounded text-xs font-medium`}>
                      {BAND_LABELS[band].split(" ")[0]}
                    </span>
                    <span className="tabular font-medium">{d.count} leads</span>
                  </div>
                ) : null;
              })}
            </div>
          </CardContent>
        </Card>

        {/* Occupancy Breakdown */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Property Occupancy Intel</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stats.occupancyBreakdown.map(o => (
                <div key={o.status} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ background: OCC_COLORS[o.status] || "#6b7280" }}
                    />
                    <span className="text-muted-foreground">{OCC_LABELS[o.status] || o.status}</span>
                  </div>
                  <span className="font-medium tabular">{o.count}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 p-3 rounded-md bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
              <div className="flex items-start gap-2">
                <AlertTriangle size={13} className="text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  {stats.rentalsDetected} properties flagged as likely or confirmed rentals — excluded from active outreach.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Top Reps */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Rep Leaderboard</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stats.topReps.map((rep, i) => (
                <div key={rep.repId} className="flex items-center gap-3" data-testid={`rep-row-${rep.repId}`}>
                  <span className="text-xs font-bold text-muted-foreground w-4 tabular">{i + 1}</span>
                  <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs font-bold flex-shrink-0">
                    {rep.name.split(" ").map(n => n[0]).join("").slice(0, 2)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium truncate">{rep.name}</div>
                    <div className="text-xs text-muted-foreground tabular">{rep.doorsKnocked} doors</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold tabular">{(rep.apptRate * 100).toFixed(1)}%</div>
                    <div className="text-xs text-muted-foreground">appt rate</div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pipeline Intelligence — Admin Layer */}
      <PipelineVelocity />
    </div>
  );
}

function PipelineVelocity() {
  const { data: stats } = useQuery<PipelineStats>({ queryKey: ["/api/pipeline/stats"] });

  if (!stats) return null;

  const FUNNEL_STAGES = [
    { key: "inspection", label: "Inspection", color: "bg-blue-500 dark:bg-blue-600" },
    { key: "scoping", label: "Scoping", color: "bg-amber-500 dark:bg-amber-600" },
    { key: "proposal", label: "Proposal", color: "bg-green-500 dark:bg-green-600" },
    { key: "negotiation", label: "Negotiation", color: "bg-purple-500 dark:bg-purple-600" },
    { key: "closed_won", label: "Closed Won", color: "bg-emerald-600 dark:bg-emerald-700" },
  ];

  const maxCount = Math.max(
    ...FUNNEL_STAGES.map(s => stats.byStage.find(b => b.stage === s.key)?.count ?? 0),
    1
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <TrendingUp size={15} className="text-primary" />
        <h2 className="text-base font-semibold font-display">Pipeline Intelligence — Admin Layer</h2>
      </div>

      {/* Callout numbers */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Pipeline Value", value: `$${(stats.totalPipelineValue ?? 0).toLocaleString()}`, color: "text-blue-500" },
          { label: "Avg Deal Size", value: `$${(stats.avgDealSize ?? 0).toLocaleString()}`, color: "text-amber-500" },
          { label: "Win Rate", value: `${stats.winRate ?? 0}%`, color: "text-green-500" },
          { label: "Pending SF Sync", value: String(stats.pendingSync ?? 0), color: "text-purple-500" },
        ].map(s => (
          <div key={s.label} className="bg-card rounded-lg border p-3">
            <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Funnel visualization */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Stage Funnel</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {FUNNEL_STAGES.map(s => {
            const stageData = stats.byStage.find(b => b.stage === s.key);
            const count = stageData?.count ?? 0;
            const value = stageData?.value ?? 0;
            const width = maxCount > 0 ? Math.round((count / maxCount) * 100) : 0;
            return (
              <div key={s.key} className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground w-24 text-right">{s.label}</span>
                <div className="flex-1 bg-muted rounded-full h-4 overflow-hidden">
                  <div
                    className={`h-4 rounded-full transition-all duration-300 ${s.color}`}
                    style={{ width: `${width}%` }}
                  />
                </div>
                <span className="text-xs font-medium w-6 text-center">{count}</span>
                <span className="text-xs text-muted-foreground w-20 text-right">${value.toLocaleString()}</span>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Velocity days */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Knock → Appt", value: stats.velocityDays.knockToAppt },
          { label: "Appt → Inspect", value: stats.velocityDays.apptToInspect },
          { label: "Inspect → Close", value: stats.velocityDays.inspectToClose },
        ].map(v => (
          <div key={v.label} className="bg-card border rounded-lg p-3 text-center">
            <div className="text-xl font-bold text-primary">{v.value}d</div>
            <div className="text-xs text-muted-foreground">{v.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
