import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { MapPin, Plus, Users, CheckCircle, Pause, Activity, Search, MapPinned } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Territory {
  id: number;
  name: string;
  description: string | null;
  assignedRepId: number | null;
  assignedTeamId: number | null;
  status: string;
  completionPct: number;
  totalProperties: number;
  knockedProperties: number;
  division: string;
  createdAt: string;
}

interface User { id: number; name: string; role: string; }
interface Team { id: number; name: string; division: string; }

const DIVISION_LABELS: Record<string, string> = {
  roofing: "Roofing", siding: "Siding",
  windows_doors: "Windows & Doors", multifamily: "Multi-Family",
};

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; cls: string }> = {
  active:    { label: "Active",     icon: Activity,     cls: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  completed: { label: "Completed",  icon: CheckCircle,  cls: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
  paused:    { label: "Paused",     icon: Pause,        cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400" },
};

const DIVISION_DOT: Record<string, string> = {
  roofing: "bg-blue-500", siding: "bg-green-500",
  windows_doors: "bg-amber-500", multifamily: "bg-purple-500",
};

interface TerritoryKnockSummary {
  territoryId: number;
  total: number;
  knocked: number;
  dncApproved: number;
  dncPending: number;
  existingCustomers: number;
  appointmentsSet: number;
  notKnocked: number;
}

function CoverageSummary({ territoryId }: { territoryId: number }) {
  const { data: summary } = useQuery<TerritoryKnockSummary>({
    queryKey: ["/api/territory-knock-summary", territoryId],
    queryFn: () => apiRequest("GET", `/api/territory-knock-summary/${territoryId}`).then(r => r.json()),
    staleTime: 60_000,
  });

  if (!summary || summary.total === 0) return null;

  const total = summary.total;
  const segments = [
    { key: "existingCustomers", value: summary.existingCustomers, color: "bg-purple-500", label: "Customers" },
    { key: "dncApproved",       value: summary.dncApproved,       color: "bg-red-500",    label: "DNC" },
    { key: "dncPending",        value: summary.dncPending,        color: "bg-amber-400",  label: "Pending" },
    { key: "appointmentsSet",   value: summary.appointmentsSet,   color: "bg-green-500", label: "Appt" },
    { key: "knocked",           value: Math.max(0, summary.knocked - summary.existingCustomers - summary.dncApproved - summary.dncPending - summary.appointmentsSet), color: "bg-blue-400", label: "Knocked" },
    { key: "notKnocked",        value: summary.notKnocked,        color: "bg-zinc-200 dark:bg-zinc-700", label: "Not Knocked" },
  ];

  const chips = [
    { label: "Knocked",   value: summary.knocked,           color: "text-blue-600 dark:text-blue-400" },
    { label: "DNC",       value: summary.dncApproved,       color: "text-red-600 dark:text-red-400" },
    { label: "Customers", value: summary.existingCustomers, color: "text-purple-600 dark:text-purple-400" },
    { label: "Pending",   value: summary.dncPending,        color: "text-amber-600 dark:text-amber-400" },
  ];

  return (
    <div className="mt-3 pt-3 border-t">
      <div className="flex items-center gap-1.5 mb-2">
        <MapPinned size={12} className="text-muted-foreground" />
        <span className="text-xs text-muted-foreground font-medium">Knock Coverage</span>
        <span className="text-xs text-muted-foreground ml-auto tabular">{summary.total} tracked</span>
      </div>
      {/* Stacked bar */}
      <div className="flex h-2 rounded-full overflow-hidden gap-px">
        {segments.map(seg => {
          const pct = total > 0 ? (seg.value / total) * 100 : 0;
          if (pct <= 0) return null;
          return (
            <div
              key={seg.key}
              className={seg.color}
              style={{ width: `${pct}%` }}
              title={`${seg.label}: ${seg.value}`}
            />
          );
        })}
      </div>
      {/* Stat chips */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2">
        {chips.map(c => (
          <span key={c.label} className="text-xs tabular">
            <span className={`font-semibold ${c.color}`}>{c.value}</span>
            <span className="text-muted-foreground ml-0.5">{c.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function Territories() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [showAdd, setShowAdd] = useState(false);

  const { data: territories = [], isLoading } = useQuery<Territory[]>({
    queryKey: ["/api/territories"],
    queryFn: () => apiRequest("GET", "/api/territories").then(r => r.json()),
  });

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
    queryFn: () => apiRequest("GET", "/api/teams").then(r => r.json()),
  });

  const form = useForm({
    defaultValues: {
      name: "", description: "", division: "roofing",
      assignedRepId: "", assignedTeamId: "", status: "active",
      totalProperties: 100, completionPct: 0, knockedProperties: 0,
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/territories", {
      ...data,
      assignedRepId: data.assignedRepId ? Number(data.assignedRepId) : null,
      assignedTeamId: data.assignedTeamId ? Number(data.assignedTeamId) : null,
      totalProperties: Number(data.totalProperties),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/territories"] });
      setShowAdd(false);
      form.reset();
      toast({ title: "Territory created" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) =>
      apiRequest("PATCH", `/api/territories/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/territories"] });
      toast({ title: "Territory updated" });
    },
  });

  const filtered = territories.filter(t => {
    const q = search.toLowerCase();
    if (q && !t.name.toLowerCase().includes(q)) return false;
    if (statusFilter !== "all" && t.status !== statusFilter) return false;
    if (divisionFilter !== "all" && t.division !== divisionFilter) return false;
    return true;
  });

  const reps = users.filter(u => u.role === "canvasser" || u.role === "canvassing_manager");

  const stats = {
    active: territories.filter(t => t.status === "active").length,
    completed: territories.filter(t => t.status === "completed").length,
    paused: territories.filter(t => t.status === "paused").length,
    totalProperties: territories.reduce((s, t) => s + t.totalProperties, 0),
    knocked: territories.reduce((s, t) => s + t.knockedProperties, 0),
  };

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      {/* Summary bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Active", value: stats.active, color: "text-blue-600 dark:text-blue-400" },
          { label: "Completed", value: stats.completed, color: "text-green-600 dark:text-green-400" },
          { label: "Paused", value: stats.paused, color: "text-amber-600 dark:text-amber-400" },
          { label: "Total Properties", value: stats.totalProperties.toLocaleString(), color: "text-foreground" },
        ].map(s => (
          <div key={s.label} className="bg-card rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">{s.label}</div>
            <div className={`text-xl font-bold tabular font-display ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <div className="flex flex-wrap gap-2 flex-1">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search territories..."
              className="pl-8 h-8 w-52 text-xs"
              value={search}
              onChange={e => setSearch(e.target.value)}
              data-testid="territory-search"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-32 text-xs" data-testid="status-filter">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="paused">Paused</SelectItem>
            </SelectContent>
          </Select>
          <Select value={divisionFilter} onValueChange={setDivisionFilter}>
            <SelectTrigger className="h-8 w-40 text-xs" data-testid="division-filter">
              <SelectValue placeholder="Division" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Divisions</SelectItem>
              <SelectItem value="roofing">Roofing</SelectItem>
              <SelectItem value="siding">Siding</SelectItem>
              <SelectItem value="windows_doors">Windows & Doors</SelectItem>
              <SelectItem value="multifamily">Multi-Family</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button size="sm" className="h-8 gap-1 text-xs" onClick={() => setShowAdd(true)} data-testid="add-territory-btn">
          <Plus size={13} />
          New Territory
        </Button>
      </div>

      {/* Territory cards */}
      {isLoading ? (
        <div className="grid gap-3">
          {[...Array(4)].map((_, i) => <div key={i} className="h-32 skeleton rounded-lg" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <MapPin size={32} className="text-muted-foreground mb-3" />
          <p className="font-medium">No territories found</p>
          <p className="text-sm text-muted-foreground mt-1">Try adjusting your filters or create a new territory.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map(t => {
            const sc = STATUS_CONFIG[t.status] || STATUS_CONFIG.active;
            const StatusIcon = sc.icon;
            const assignedRep = reps.find(r => r.id === t.assignedRepId);
            const assignedTeam = teams.find(t2 => t2.id === t.assignedTeamId);
            return (
              <div key={t.id} className="bg-card border rounded-lg p-4 space-y-0" data-testid={`territory-card-${t.id}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${DIVISION_DOT[t.division] || "bg-zinc-400"}`} />
                    <div>
                      <h3 className="font-semibold text-sm">{t.name}</h3>
                      {t.description && <p className="text-xs text-muted-foreground mt-0.5">{t.description}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${sc.cls}`}>
                      <StatusIcon size={11} />
                      {sc.label}
                    </span>
                    <Badge variant="outline" className="text-xs">{DIVISION_LABELS[t.division] || t.division}</Badge>
                    <Select
                      value={t.status}
                      onValueChange={val => updateMutation.mutate({ id: t.id, data: { status: val } })}
                    >
                      <SelectTrigger className="h-6 w-28 text-xs border-dashed" data-testid={`status-select-${t.id}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="paused">Paused</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="mt-3 grid sm:grid-cols-3 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs text-muted-foreground">Completion</span>
                      <span className="text-xs font-bold tabular">{Math.round(t.completionPct)}%</span>
                    </div>
                    <Progress value={t.completionPct} className="h-1.5" />
                    <div className="text-xs text-muted-foreground mt-1 tabular">
                      {t.knockedProperties} / {t.totalProperties} properties
                    </div>
                  </div>

                  <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <Users size={12} className="mt-0.5 flex-shrink-0" />
                    <div>
                      {assignedRep ? (
                        <span className="text-foreground font-medium">{assignedRep.name}</span>
                      ) : (
                        <span className="italic">No rep assigned</span>
                      )}
                      {assignedTeam && (
                        <div className="text-muted-foreground mt-0.5">{assignedTeam.name}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <MapPin size={12} className="mt-0.5 flex-shrink-0" />
                    <div>
                      <div>Denver Metro Area</div>
                      <div className="mt-0.5">Added {new Date(t.createdAt).toLocaleDateString()}</div>
                    </div>
                  </div>
                </div>
                <CoverageSummary territoryId={t.id} />
              </div>
            );
          })}
        </div>
      )}

      {/* Add Territory Modal */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Territory</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(d => createMutation.mutate(d))} className="space-y-3">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Name</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="e.g. Stapleton North" className="h-8 text-sm" data-testid="territory-name-input" />
                  </FormControl>
                </FormItem>
              )} />
              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Description (optional)</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Brief notes" className="h-8 text-sm" />
                  </FormControl>
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="division" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Division</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="h-8 text-xs" data-testid="division-select">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="roofing">Roofing</SelectItem>
                        <SelectItem value="siding">Siding</SelectItem>
                        <SelectItem value="windows_doors">Windows & Doors</SelectItem>
                        <SelectItem value="multifamily">Multi-Family</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
                <FormField control={form.control} name="totalProperties" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Total Properties</FormLabel>
                    <FormControl>
                      <Input {...field} type="number" className="h-8 text-sm" />
                    </FormControl>
                  </FormItem>
                )} />
              </div>
              <FormField control={form.control} name="assignedRepId" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Assigned Rep</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="h-8 text-xs" data-testid="rep-select">
                      <SelectValue placeholder="Select rep..." />
                    </SelectTrigger>
                    <SelectContent>
                      {reps.map(r => (
                        <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={createMutation.isPending} data-testid="create-territory-btn">
                  {createMutation.isPending ? "Creating..." : "Create"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
