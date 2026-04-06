import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Plus, Building2, Hammer, Home, DollarSign, Calendar, ChevronDown,
  Search, Filter, X
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
interface WorkHistory {
  id: number; propertyId: number; division: string; jobType: string;
  completedDate: string; contractValue?: number; addedById: number;
  projectNotes?: string; createdAt: string;
}
interface Property {
  id: number; address: string; city: string; state: string; zip?: string;
  territoryId?: number;
}
interface User { id: number; name: string; }

// ─── Config ───────────────────────────────────────────────────────────────────
const DIVISION_CONFIG: Record<string, { label: string; badge: string; dot: string }> = {
  roofing:       { label: "Roofing",         badge: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",     dot: "bg-blue-500" },
  siding:        { label: "Siding",          badge: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300", dot: "bg-green-500" },
  windows_doors: { label: "Windows & Doors", badge: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300", dot: "bg-amber-500" },
  multifamily:   { label: "Multi-Family",    badge: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300", dot: "bg-orange-500" },
};

const JOB_TYPE_LABELS: Record<string, string> = {
  replacement: "Replacement", repair: "Repair", inspection: "Inspection", warranty: "Warranty",
};

function formatDate(s: string) {
  return new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ─── Record Job Dialog ─────────────────────────────────────────────────────────
function RecordJobDialog({
  properties, onClose, onSubmit, isLoading,
}: {
  properties: Property[]; onClose: () => void;
  onSubmit: (data: any) => void; isLoading: boolean;
}) {
  const [propertyId, setPropertyId] = useState<string>("");
  const [division, setDivision] = useState("roofing");
  const [jobType, setJobType] = useState("replacement");
  const [completedDate, setCompletedDate] = useState(new Date().toISOString().slice(0, 10));
  const [contractValue, setContractValue] = useState("");
  const [projectNotes, setProjectNotes] = useState("");
  const [propSearch, setPropSearch] = useState("");

  const filteredProps = properties.filter(p =>
    p.address.toLowerCase().includes(propSearch.toLowerCase()) ||
    p.city.toLowerCase().includes(propSearch.toLowerCase())
  ).slice(0, 10);

  const valid = propertyId && completedDate;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Hammer size={16} className="text-purple-600" />
            Record Completed Job
          </DialogTitle>
          <DialogDescription>
            Adding a job marks the property as an existing customer and removes it from canvassing routes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Property selector */}
          <div>
            <label className="text-xs font-medium mb-1.5 block">Property <span className="text-destructive">*</span></label>
            <Input
              placeholder="Search address..."
              value={propSearch}
              onChange={e => { setPropSearch(e.target.value); setPropertyId(""); }}
              className="mb-2"
            />
            {propSearch && !propertyId && (
              <div className="border rounded-lg overflow-hidden max-h-40 overflow-y-auto">
                {filteredProps.length === 0 ? (
                  <p className="text-xs text-muted-foreground p-3">No properties found</p>
                ) : (
                  filteredProps.map(p => (
                    <button
                      key={p.id}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-muted transition-colors border-b last:border-b-0"
                      onClick={() => { setPropertyId(String(p.id)); setPropSearch(p.address); }}
                    >
                      <span className="font-medium">{p.address}</span>
                      <span className="text-muted-foreground ml-1">{p.city}, {p.state}</span>
                    </button>
                  ))
                )}
              </div>
            )}
            {propertyId && (
              <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1 mt-1">
                ✓ Property selected
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium mb-1.5 block">Division <span className="text-destructive">*</span></label>
              <Select value={division} onValueChange={setDivision}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="roofing">Roofing</SelectItem>
                  <SelectItem value="siding">Siding</SelectItem>
                  <SelectItem value="windows_doors">Windows & Doors</SelectItem>
                  <SelectItem value="multifamily">Multi-Family</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium mb-1.5 block">Job Type <span className="text-destructive">*</span></label>
              <Select value={jobType} onValueChange={setJobType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="replacement">Replacement</SelectItem>
                  <SelectItem value="repair">Repair</SelectItem>
                  <SelectItem value="inspection">Inspection</SelectItem>
                  <SelectItem value="warranty">Warranty</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium mb-1.5 block">Completed Date <span className="text-destructive">*</span></label>
              <Input type="date" value={completedDate} onChange={e => setCompletedDate(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium mb-1.5 block">Contract Value ($)</label>
              <Input
                type="number"
                placeholder="e.g. 18500"
                value={contractValue}
                onChange={e => setContractValue(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block">Project Notes</label>
            <Textarea
              placeholder="Brief description of the completed project..."
              value={projectNotes}
              onChange={e => setProjectNotes(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>Cancel</Button>
          <Button
            disabled={!valid || isLoading}
            onClick={() => onSubmit({
              propertyId: Number(propertyId),
              division,
              jobType,
              completedDate,
              contractValue: contractValue ? parseFloat(contractValue) : null,
              projectNotes: projectNotes || null,
            })}
            className="bg-purple-600 hover:bg-purple-700 text-white"
          >
            {isLoading ? "Saving..." : "Record Job & Mark Customer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Work History Card ─────────────────────────────────────────────────────────
function WorkHistoryCard({ record, property, addedBy }: {
  record: WorkHistory; property?: Property; addedBy?: User;
}) {
  const divConfig = DIVISION_CONFIG[record.division] ?? DIVISION_CONFIG.roofing;

  return (
    <div className="bg-card border rounded-lg p-4 hover:shadow-sm transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className={`w-3 h-3 rounded-full mt-1 flex-shrink-0 ${divConfig.dot}`} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h3 className="text-sm font-semibold truncate">
                {property?.address ?? `Property #${record.propertyId}`}
              </h3>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${divConfig.badge}`}>
                {divConfig.label}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                {JOB_TYPE_LABELS[record.jobType] ?? record.jobType}
              </span>
            </div>

            {property && (
              <p className="text-xs text-muted-foreground mb-1.5">
                {property.city}, {property.state} {property.zip ?? ""}
              </p>
            )}

            {record.projectNotes && (
              <p className="text-sm text-muted-foreground">{record.projectNotes}</p>
            )}
          </div>
        </div>

        <div className="text-right flex-shrink-0">
          <div className="text-sm font-bold text-foreground">
            {formatDate(record.completedDate)}
          </div>
          {record.contractValue && (
            <div className="text-sm font-semibold text-green-600 dark:text-green-400">
              ${record.contractValue.toLocaleString()}
            </div>
          )}
          {addedBy && (
            <div className="text-xs text-muted-foreground mt-0.5">Added by {addedBy.name}</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function WorkHistory() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const isManager = ["admin", "marketing_manager"].includes(user?.role ?? "");

  const [showDialog, setShowDialog] = useState(false);
  const [filterDivision, setFilterDivision] = useState("all");
  const [filterJobType, setFilterJobType] = useState("all");
  const [search, setSearch] = useState("");

  const { data: workHistory = [], isLoading: whLoading } = useQuery<WorkHistory[]>({
    queryKey: ["/api/property-work-history"],
  });
  const { data: properties = [] } = useQuery<Property[]>({
    queryKey: ["/api/properties"],
  });
  const { data: users = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
  });

  const propMap = new Map(properties.map(p => [p.id, p]));
  const userMap = new Map(users.map(u => [u.id, u]));

  // Stats
  const stats = useMemo(() => {
    const uniqueProps = new Set(workHistory.map(w => w.propertyId)).size;
    const totalRevenue = workHistory.reduce((sum, w) => sum + (w.contractValue ?? 0), 0);
    const byDivision: Record<string, number> = {};
    workHistory.forEach(w => {
      byDivision[w.division] = (byDivision[w.division] ?? 0) + 1;
    });
    return { uniqueProps, totalRevenue, totalJobs: workHistory.length, byDivision };
  }, [workHistory]);

  // Filtered records
  const filtered = useMemo(() => {
    return workHistory.filter(w => {
      if (filterDivision !== "all" && w.division !== filterDivision) return false;
      if (filterJobType !== "all" && w.jobType !== filterJobType) return false;
      if (search) {
        const prop = propMap.get(w.propertyId);
        const q = search.toLowerCase();
        if (!prop?.address.toLowerCase().includes(q) && !prop?.city.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [workHistory, filterDivision, filterJobType, search, propMap]);

  const addMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/property-work-history", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/property-work-history"] });
      qc.invalidateQueries({ queryKey: ["/api/property-knock-status"] });
      qc.invalidateQueries({ queryKey: ["/api/properties"] });
      setShowDialog(false);
      toast({ title: "Job recorded. Property marked as existing customer." });
    },
    onError: () => toast({ title: "Failed to record job", variant: "destructive" }),
  });

  if (whLoading) {
    return (
      <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
        <div className="h-8 bg-muted rounded animate-pulse w-48" />
        <div className="grid grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-20 bg-muted rounded-lg animate-pulse" />)}
        </div>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-20 bg-muted rounded-lg animate-pulse" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Work History</h2>
        {isManager && (
          <Button
            onClick={() => setShowDialog(true)}
            className="bg-purple-600 hover:bg-purple-700 text-white gap-2"
          >
            <Plus size={15} /> Record Completed Job
          </Button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-card border rounded-lg p-4">
          <div className="text-2xl font-bold text-purple-600">{stats.uniqueProps}</div>
          <div className="text-xs text-muted-foreground mt-0.5">Properties with Work</div>
        </div>
        <div className="bg-card border rounded-lg p-4">
          <div className="text-2xl font-bold">{stats.totalJobs}</div>
          <div className="text-xs text-muted-foreground mt-0.5">Total Jobs</div>
        </div>
        <div className="bg-card border rounded-lg p-4">
          <div className="text-2xl font-bold text-green-600">
            {stats.totalRevenue > 0 ? `$${(stats.totalRevenue / 1000).toFixed(0)}k` : "—"}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">Revenue Tracked</div>
        </div>
        <div className="bg-card border rounded-lg p-4">
          <div className="flex flex-wrap gap-1">
            {Object.entries(stats.byDivision).map(([div, count]) => {
              const cfg = DIVISION_CONFIG[div];
              return cfg ? (
                <span key={div} className={`text-xs px-1.5 py-0.5 rounded-full ${cfg.badge}`}>
                  {cfg.label}: {count}
                </span>
              ) : null;
            })}
          </div>
          <div className="text-xs text-muted-foreground mt-1">Divisions</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8 h-8 text-sm w-48"
            placeholder="Search address..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <Select value={filterDivision} onValueChange={setFilterDivision}>
          <SelectTrigger className="h-8 text-sm w-44">
            <SelectValue placeholder="All Divisions" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Divisions</SelectItem>
            {Object.entries(DIVISION_CONFIG).map(([key, cfg]) => (
              <SelectItem key={key} value={key}>{cfg.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filterJobType} onValueChange={setFilterJobType}>
          <SelectTrigger className="h-8 text-sm w-40">
            <SelectValue placeholder="All Job Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Job Types</SelectItem>
            {Object.entries(JOB_TYPE_LABELS).map(([key, label]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {(filterDivision !== "all" || filterJobType !== "all" || search) && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs gap-1"
            onClick={() => { setFilterDivision("all"); setFilterJobType("all"); setSearch(""); }}
          >
            <X size={12} /> Clear filters
          </Button>
        )}

        <span className="text-xs text-muted-foreground ml-auto">
          {filtered.length} of {workHistory.length} records
        </span>
      </div>

      {/* Job List */}
      {filtered.length === 0 ? (
        <div className="bg-card border rounded-lg p-12 text-center">
          <Hammer size={32} className="mx-auto text-muted-foreground mb-3 opacity-40" />
          <h3 className="font-medium text-muted-foreground">
            {workHistory.length === 0 ? "No work history yet" : "No records match your filters"}
          </h3>
          {workHistory.length === 0 && isManager && (
            <p className="text-sm text-muted-foreground mt-1">
              Use "Record Completed Job" to add a job and mark a property as an existing customer.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(record => (
            <WorkHistoryCard
              key={record.id}
              record={record}
              property={propMap.get(record.propertyId)}
              addedBy={userMap.get(record.addedById)}
            />
          ))}
        </div>
      )}

      {showDialog && isManager && (
        <RecordJobDialog
          properties={properties}
          onClose={() => setShowDialog(false)}
          onSubmit={addMutation.mutate}
          isLoading={addMutation.isPending}
        />
      )}
    </div>
  );
}
