/**
 * MyDashboard — Marketer view
 * Shows ONLY the logged-in rep's own stats, their territory, and their appointments.
 * No team data, no org-wide numbers, no scoring models visible.
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { DoorOpen, CalendarCheck, Users, TrendingUp, MapPin, Clock, CheckCircle, Grid3X3, ArrowRight, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface PropertyFlag {
  id: number; propertyId: number; flagType: string; reason: string;
  status: string; reviewerNotes?: string | null; createdAt: string;
}

interface MyStats {
  userId: number;
  doorsKnocked: number;
  contactsMade: number;
  appointmentsSet: number;
  qualifiedLeads: number;
  avgLeadScore: number;
  contactRate: string;
  apptRate: string;
  recentActivity: any[];
  upcomingAppointments: any[];
  dailyMetrics: any[];
}

const DISP_LABELS: Record<string, string> = {
  appointment_set: "Appt Set", owner_answered: "Owner Answered",
  tenant_answered: "Tenant Answered", no_answer: "No Answer",
  not_interested: "Not Interested", come_back_later: "Come Back Later",
  inspection_requested: "Inspection Req.", needs_manager_review: "Needs Review",
  bad_address: "Bad Address", vacant: "Vacant",
};

const APPT_STATUS_CLS: Record<string, string> = {
  scheduled: "appt-scheduled", confirmed: "appt-confirmed",
  completed: "appt-completed", cancelled: "appt-cancelled",
  no_show: "appt-no_show",
};

export default function MyDashboard() {
  const { user } = useAuth();

  const { data: stats, isLoading } = useQuery<MyStats>({
    queryKey: ["/api/my/stats"],
    queryFn: () => apiRequest("GET", "/api/my/stats").then(r => r.json()),
    refetchInterval: 60000,
  });

  const { data: territories = [] } = useQuery<any[]>({
    queryKey: ["/api/territories"],
    queryFn: () => apiRequest("GET", "/api/territories").then(r => r.json()),
  });

  const { data: properties = [] } = useQuery<any[]>({
    queryKey: ["/api/properties"],
    queryFn: () => apiRequest("GET", "/api/properties").then(r => r.json()),
  });

  const { data: todayAssignments = [] } = useQuery<any[]>({
    queryKey: ["/api/block-assignments/today"],
    queryFn: () => apiRequest("GET", "/api/block-assignments/today").then(r => r.json()),
  });

  const { data: myEstimates = [] } = useQuery<any[]>({
    queryKey: ["/api/estimate-appointments/my"],
    queryFn: () => apiRequest("GET", "/api/estimate-appointments/my").then(r => r.json()),
  });

  const { data: allBlocks = [] } = useQuery<any[]>({
    queryKey: ["/api/blocks"],
    queryFn: () => apiRequest("GET", "/api/blocks").then(r => r.json()),
  });

  const { data: myFlags = [] } = useQuery<PropertyFlag[]>({
    queryKey: ["/api/property-flags", user?.id],
    queryFn: () => apiRequest("GET", `/api/property-flags?submittedById=${user?.id}`).then(r => r.json()),
    enabled: !!user?.id,
  });

  // My assigned territory
  const myTerritory = territories.find(t => t.assignedRepId === user?.id);

  // Block stats
  const totalBlocksToday = todayAssignments.length;
  const completedBlocksToday = todayAssignments.filter((a: any) => a.status === "completed").length;
  const blockProgress = totalBlocksToday > 0 ? Math.round((completedBlocksToday / totalBlocksToday) * 100) : 0;
  const estimatesCount = myEstimates.length;

  if (isLoading || !stats) {
    return (
      <div className="p-6 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => <div key={i} className="h-24 skeleton rounded-lg" />)}
        </div>
      </div>
    );
  }

  const chartData = [...stats.dailyMetrics].reverse().map(m => ({
    date: new Date(m.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    Knocked: m.doorsKnocked,
    Contacts: m.contactsMade,
    Appts: m.appointmentsSet,
  }));

  return (
    <div className="p-6 space-y-5 max-w-[960px] mx-auto">
      {/* Welcome */}
      <div>
        <h2 className="text-lg font-bold font-display">
          {getGreeting()}, {user?.name.split(" ")[0]}
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">Your personal performance snapshot</p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3" data-testid="my-kpi-grid">
        <KPICard label="Doors Knocked" value={stats.doorsKnocked} icon={DoorOpen} accent />
        <KPICard label="Contact Rate" value={`${stats.contactRate}%`} icon={Users} />
        <KPICard label="Appts Set" value={stats.appointmentsSet} icon={CalendarCheck} />
        <KPICard label="Qualified Leads" value={stats.qualifiedLeads} icon={TrendingUp} />
        <KPICard label="Estimates Set" value={estimatesCount} icon={Grid3X3} />
      </div>

      {/* Two-column: chart + territory */}
      <div className="grid sm:grid-cols-2 gap-5">
        {/* Daily activity chart */}
        <div className="bg-card border rounded-lg p-4">
          <h3 className="text-sm font-semibold mb-3">Your Activity — Last 7 Days</h3>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
                <Bar dataKey="Knocked" fill="#2563eb" radius={[3,3,0,0]} />
                <Bar dataKey="Contacts" fill="#16a34a" radius={[3,3,0,0]} />
                <Bar dataKey="Appts" fill="#d97706" radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState message="No activity recorded yet. Start knocking!" />
          )}
        </div>

        {/* Today's Blocks */}
        <div className="bg-card border rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Grid3X3 size={14} className="text-primary" />
              Today's Blocks
            </h3>
            <a href="#/field" className="text-xs text-primary flex items-center gap-1 hover:underline">
              Field App <ArrowRight size={11} />
            </a>
          </div>
          {todayAssignments.length === 0 ? (
            <EmptyState message="No blocks assigned today. Check with your team lead." />
          ) : (
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-muted-foreground">{completedBlocksToday} of {totalBlocksToday} blocks completed</span>
                  <span className="font-bold tabular">{blockProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${blockProgress}%` }} />
                </div>
              </div>
              <div className="space-y-1.5">
                {todayAssignments.slice(0, 4).map((a: any) => {
                  const block = allBlocks.find((b: any) => b.id === a.blockId);
                  return (
                    <div key={a.id} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        {a.status === "completed" && <CheckCircle className="h-3 w-3 text-green-500" />}
                        {a.status === "in_progress" && <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />}
                        {a.status === "pending" && <span className="w-2 h-2 rounded-full bg-zinc-300 dark:bg-zinc-600" />}
                        <span className="text-muted-foreground">{block?.name ?? `Block #${a.blockId}`}</span>
                      </div>
                      {a.appointmentsSet > 0 && (
                        <Badge variant="secondary" className="text-[10px] py-0 bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300">
                          {a.appointmentsSet} appt{a.appointmentsSet > 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>
                  );
                })}
                {todayAssignments.length > 4 && (
                  <p className="text-xs text-muted-foreground">+{todayAssignments.length - 4} more blocks</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Two-column: upcoming appts + recent activity */}
      <div className="grid sm:grid-cols-2 gap-5">
        {/* Upcoming appointments */}
        <div className="bg-card border rounded-lg p-4">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <CalendarCheck size={14} className="text-primary" />
            My Upcoming Appointments
          </h3>
          {stats.upcomingAppointments.length === 0 ? (
            <EmptyState message="No upcoming appointments yet." />
          ) : (
            <div className="space-y-2">
              {stats.upcomingAppointments.map((a: any) => {
                const prop = properties.find((p: any) => p.id === a.propertyId);
                return (
                  <div key={a.id} className="flex items-start gap-3 p-2.5 rounded-lg bg-muted/30">
                    <div className="text-center flex-shrink-0 w-12">
                      <div className="text-sm font-bold tabular">
                        {new Date(a.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(a.scheduledAt).toLocaleDateString([], { month: "short", day: "numeric" })}
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">{prop?.address || `Property #${a.propertyId}`}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={`${APPT_STATUS_CLS[a.status] || ""} px-1.5 py-0 rounded text-xs`}>
                          {a.status}
                        </span>
                        <Badge variant="outline" className="text-xs h-4 capitalize">{a.division.replace("_", " ")}</Badge>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent activity */}
        <div className="bg-card border rounded-lg p-4">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Clock size={14} className="text-primary" />
            Recent Activity
          </h3>
          {stats.recentActivity.length === 0 ? (
            <EmptyState message="No activity logged yet. Open the Field App to start." />
          ) : (
            <div className="space-y-1.5">
              {stats.recentActivity.slice(0, 8).map((v: any) => {
                const prop = properties.find((p: any) => p.id === v.propertyId);
                return (
                  <div key={v.id} className="flex items-center gap-2 text-xs">
                    <span className={`disp-${v.disposition} px-1.5 py-0.5 rounded flex-shrink-0`}>
                      {DISP_LABELS[v.disposition] || v.disposition.replace(/_/g, " ")}
                    </span>
                    <span className="truncate text-muted-foreground flex-1">
                      {prop?.address || `Property #${v.propertyId}`}
                    </span>
                    <span className="text-muted-foreground flex-shrink-0">
                      {new Date(v.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* My DNC Flag Requests */}
      {myFlags.length > 0 && (
        <div className="bg-card border rounded-lg p-4">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <ShieldAlert size={14} className="text-amber-600" /> My DNC Flag Requests
          </h3>
          <div className="space-y-2">
            {myFlags.slice(0, 5).map((f: PropertyFlag) => {
              const statusStyle = f.status === "pending"
                ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                : f.status === "approved"
                ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                : "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300";
              return (
                <div key={f.id} className="flex items-start gap-2 text-xs">
                  <Badge className={statusStyle} variant="secondary">
                    {f.status === "pending" ? "Pending" : f.status === "approved" ? "Approved" : "Denied"}
                  </Badge>
                  <div className="flex-1 min-w-0">
                    <span className="text-muted-foreground truncate block">Property #{f.propertyId} · {f.reason.slice(0, 60)}{f.reason.length > 60 ? "..." : ""}</span>
                    {f.status === "denied" && f.reviewerNotes && (
                      <span className="text-red-600 dark:text-red-400 block mt-0.5">Manager: {f.reviewerNotes}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function KPICard({ label, value, icon: Icon, accent }: any) {
  return (
    <div className={`rounded-lg border p-4 ${accent ? "bg-primary text-primary-foreground" : "bg-card"}`}>
      <div className="flex items-center justify-between mb-2">
        <span className={`text-xs font-medium uppercase tracking-wide ${accent ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
          {label}
        </span>
        <Icon size={15} className={accent ? "text-primary-foreground/60" : "text-muted-foreground"} />
      </div>
      <div className={`text-2xl font-bold tabular font-display ${accent ? "text-primary-foreground" : ""}`}>
        {value}
      </div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <CheckCircle size={24} className="text-muted-foreground/30 mb-2" />
      <p className="text-xs text-muted-foreground">{message}</p>
    </div>
  );
}
