/**
 * TeamDashboard — Team Lead view
 * Shows the team lead's own team members, their stats, team appointments,
 * and recent team activity. No org-wide data, no admin controls.
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Users, DoorOpen, CalendarCheck, TrendingUp, Award, MapPin, Clock, Grid3X3, CheckCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface TeamStats {
  team: any;
  members: any[];
  totals: {
    doorsKnocked: number;
    contactsMade: number;
    appointmentsSet: number;
    qualifiedLeads: number;
    avgLeadScore: number;
  };
  recentActivity: any[];
  upcomingAppointments: any[];
}

const DISP_LABELS: Record<string, string> = {
  appointment_set: "Appt Set", owner_answered: "Owner Answered",
  tenant_answered: "Tenant Answered", no_answer: "No Answer",
  not_interested: "Not Interested", inspection_requested: "Inspection Req.",
};

function metricColor(val: number, high: number, mid: number) {
  if (val >= high) return "text-green-600 dark:text-green-400";
  if (val >= mid) return "text-amber-600 dark:text-amber-400";
  return "text-red-500";
}

export default function TeamDashboard() {
  const { user } = useAuth();

  const { data: stats, isLoading } = useQuery<TeamStats>({
    queryKey: ["/api/my/team-stats"],
    queryFn: () => apiRequest("GET", "/api/my/team-stats").then(r => r.json()),
    refetchInterval: 60000,
  });

  const { data: myStats } = useQuery<any>({
    queryKey: ["/api/my/stats"],
    queryFn: () => apiRequest("GET", "/api/my/stats").then(r => r.json()),
  });

  const { data: properties = [] } = useQuery<any[]>({
    queryKey: ["/api/properties"],
    queryFn: () => apiRequest("GET", "/api/properties").then(r => r.json()),
  });

  if (isLoading || !stats) {
    return (
      <div className="p-6 space-y-4">
        {[...Array(3)].map((_, i) => <div key={i} className="h-28 skeleton rounded-lg" />)}
      </div>
    );
  }

  const teamName = stats.team?.name || "My Team";
  const sortedMembers = [...stats.members].sort((a, b) => b.appointmentsSet - a.appointmentsSet);

  return (
    <div className="p-6 space-y-5 max-w-[1100px] mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-lg font-bold font-display">{teamName}</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Team lead: {user?.name} · {stats.members.length} active reps
        </p>
      </div>

      {/* Team KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-primary text-primary-foreground rounded-lg border p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium uppercase tracking-wide text-primary-foreground/70">Team Doors</span>
            <DoorOpen size={15} className="text-primary-foreground/60" />
          </div>
          <div className="text-2xl font-bold tabular font-display">{stats.totals.doorsKnocked.toLocaleString()}</div>
        </div>
        {[
          { label: "Team Contacts", value: stats.totals.contactsMade, icon: Users },
          { label: "Team Appts",    value: stats.totals.appointmentsSet, icon: CalendarCheck },
          { label: "Qualified Leads",value: stats.totals.qualifiedLeads, icon: TrendingUp },
        ].map(k => (
          <div key={k.label} className="bg-card border rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{k.label}</span>
              <k.icon size={15} className="text-muted-foreground" />
            </div>
            <div className="text-2xl font-bold tabular font-display">{k.value}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {/* Team member leaderboard */}
        <div className="lg:col-span-2 bg-card border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center gap-2">
            <Users size={14} className="text-primary" />
            <h3 className="text-sm font-semibold">Team Leaderboard</h3>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b bg-muted/30">
                {["#", "Rep", "Doors", "Contact Rate", "Appts Set"].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 font-semibold text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedMembers.map((m, i) => (
                <tr key={m.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3 font-bold text-muted-foreground">
                    {i === 0 ? <Award size={13} className="text-amber-500" /> : `#${i + 1}`}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                        {m.name[0]}
                      </div>
                      <div>
                        <span className="font-medium">{m.name}</span>
                        {m.id === user?.id && <span className="ml-1 text-muted-foreground">(you)</span>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 tabular font-medium">{m.doorsKnocked}</td>
                  <td className="px-4 py-3">
                    <span className={`tabular font-semibold ${metricColor(parseFloat(m.contactRate), 50, 35)}`}>
                      {m.contactRate}%
                    </span>
                  </td>
                  <td className="px-4 py-3 tabular font-semibold">{m.appointmentsSet}</td>
                </tr>
              ))}
              {stats.members.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground text-xs">
                    No team members assigned yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Upcoming team appointments */}
        <div className="bg-card border rounded-lg p-4">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <CalendarCheck size={14} className="text-primary" />
            Team Appointments
          </h3>
          {stats.upcomingAppointments.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No upcoming appointments.
            </div>
          ) : (
            <div className="space-y-2">
              {stats.upcomingAppointments.slice(0, 6).map((a: any) => {
                const prop = properties.find((p: any) => p.id === a.propertyId);
                const rep = stats.members.find((m: any) => m.id === a.repId);
                return (
                  <div key={a.id} className="p-2.5 rounded-lg bg-muted/30 text-xs">
                    <div className="font-medium truncate">{prop?.address || `Property #${a.propertyId}`}</div>
                    <div className="flex items-center gap-2 mt-0.5 text-muted-foreground">
                      <span>{new Date(a.scheduledAt).toLocaleDateString([], { month: "short", day: "numeric" })}</span>
                      <span>·</span>
                      <span>{new Date(a.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      {rep && <span>· {rep.name.split(" ")[0]}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Today's Block Coverage */}
      <BlockCoverageSection />

      {/* Recent team activity feed */}
      <div className="bg-card border rounded-lg p-4">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <Clock size={14} className="text-primary" />
          Team Activity Feed
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
        </h3>
        {stats.recentActivity.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-6">No recent activity from your team.</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-1.5">
            {stats.recentActivity.slice(0, 10).map((v: any) => {
              const prop = properties.find((p: any) => p.id === v.propertyId);
              const rep = stats.members.find((m: any) => m.id === v.repId);
              return (
                <div key={v.id} className="flex items-center gap-2 text-xs p-2 rounded bg-muted/20">
                  <div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold flex-shrink-0">
                    {rep?.name?.[0] || "?"}
                  </div>
                  <span className={`disp-${v.disposition} px-1.5 py-0 rounded flex-shrink-0`}>
                    {DISP_LABELS[v.disposition] || v.disposition.replace(/_/g, " ")}
                  </span>
                  <span className="truncate text-muted-foreground flex-1">
                    {prop?.address || `#${v.propertyId}`}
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
  );
}

function BlockCoverageSection() {
  const today = new Date().toISOString().slice(0, 10);

  const { data: assignments = [] } = useQuery<any[]>({
    queryKey: ["/api/block-assignments", today],
    queryFn: () => apiRequest("GET", `/api/block-assignments?date=${today}`).then(r => r.json()),
  });

  const { data: blocks = [] } = useQuery<any[]>({
    queryKey: ["/api/blocks"],
    queryFn: () => apiRequest("GET", "/api/blocks").then(r => r.json()),
  });

  const { data: users = [] } = useQuery<any[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const totalAssigned = assignments.length;
  const completedCount = assignments.filter((a: any) => a.status === "completed").length;
  const totalAppts = assignments.reduce((s: number, a: any) => s + (a.appointmentsSet ?? 0), 0);

  function getBlockName(id: number) {
    return blocks.find((b: any) => b.id === id)?.name ?? `Block #${id}`;
  }

  function getUserInitials(id?: number | null) {
    if (!id) return "?";
    const u = users.find((u: any) => u.id === id);
    if (!u) return "?";
    return u.name.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase();
  }

  function getUserName(id?: number | null) {
    if (!id) return "—";
    return users.find((u: any) => u.id === id)?.name ?? `#${id}`;
  }

  const STATUS_CLS: Record<string, string> = {
    pending: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    in_progress: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
    completed: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  };

  return (
    <div className="bg-card border rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Grid3X3 size={14} className="text-primary" />
          Today's Block Coverage
        </h3>
        <span className="text-xs text-muted-foreground">
          {completedCount}/{totalAssigned} blocks completed · {totalAppts} appts set
        </span>
      </div>

      {assignments.length === 0 ? (
        <p className="text-xs text-muted-foreground text-center py-6">No blocks assigned today.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-muted-foreground border-b">
                <th className="text-left py-2 pr-4 font-medium">Block</th>
                <th className="text-left py-2 pr-4 font-medium">Pair</th>
                <th className="text-left py-2 pr-4 font-medium">Status</th>
                <th className="text-right py-2 pr-4 font-medium">Knocked</th>
                <th className="text-right py-2 font-medium">Appts</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {assignments.map((a: any) => (
                <tr key={a.id} className="hover:bg-muted/30">
                  <td className="py-2 pr-4 font-medium">{getBlockName(a.blockId)}</td>
                  <td className="py-2 pr-4">
                    <div className="flex items-center gap-1.5">
                      <div className="flex -space-x-1">
                        <div className="w-5 h-5 rounded-full bg-blue-500 text-white text-[10px] flex items-center justify-center font-bold ring-1 ring-background">
                          {getUserInitials(a.rep1Id)}
                        </div>
                        {a.rep2Id && (
                          <div className="w-5 h-5 rounded-full bg-emerald-500 text-white text-[10px] flex items-center justify-center font-bold ring-1 ring-background">
                            {getUserInitials(a.rep2Id)}
                          </div>
                        )}
                      </div>
                      <span className="text-muted-foreground truncate max-w-[100px]">
                        {getUserName(a.rep1Id).split(" ")[0]}{a.rep2Id ? ` + ${getUserName(a.rep2Id).split(" ")[0]}` : ""}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 pr-4">
                    <Badge className={STATUS_CLS[a.status] ?? STATUS_CLS.pending} variant="secondary">
                      {a.status === "in_progress" ? (
                        <span className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                          Active
                        </span>
                      ) : a.status}
                    </Badge>
                  </td>
                  <td className="py-2 pr-4 text-right tabular-nums">{a.completedHomes}</td>
                  <td className="py-2 text-right tabular-nums">
                    {a.appointmentsSet > 0 ? (
                      <span className="text-green-600 dark:text-green-400 font-semibold">{a.appointmentsSet}</span>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
