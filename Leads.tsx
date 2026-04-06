import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Search, Filter, MapPin, Clock, User, ChevronRight, AlertCircle, Home } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Lead {
  id: number;
  propertyId: number;
  contactId: number | null;
  repId: number;
  division: string;
  status: string;
  qualityScore: number;
  qualityBand: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Visit {
  id: number;
  propertyId: number;
  repId: number;
  disposition: string;
  notes: string | null;
  timestamp: string;
}

const DIVISION_LABELS: Record<string, string> = {
  roofing: "Roofing", siding: "Siding",
  windows_doors: "Windows & Doors", multifamily: "Multi-Family",
};

const LEAD_STATUS: Record<string, { label: string; cls: string }> = {
  new:             { label: "New",            cls: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400" },
  qualified:       { label: "Qualified",      cls: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  appointment_set: { label: "Appt Set",       cls: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
  sold:            { label: "Sold",           cls: "bg-green-200 text-green-900 dark:bg-green-900/50 dark:text-green-300" },
  lost:            { label: "Lost",           cls: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" },
  duplicate:       { label: "Duplicate",      cls: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400" },
  needs_review:    { label: "Needs Review",   cls: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400" },
};

const DISP_LABELS: Record<string, string> = {
  appointment_set: "Appointment Set",
  owner_answered: "Owner Answered",
  tenant_answered: "Tenant Answered",
  no_answer: "No Answer",
  not_interested: "Not Interested",
  come_back_later: "Come Back Later",
  inspection_requested: "Inspection Requested",
  needs_manager_review: "Needs Review",
  bad_address: "Bad Address",
  vacant: "Vacant",
  do_not_knock: "Do Not Knock",
  language_barrier: "Language Barrier",
  referral: "Referral",
};

function ScoreBar({ score, band }: { score: number; band: string }) {
  const colorMap: Record<string, string> = {
    high: "#16a34a", active: "#2563eb", nurture: "#d97706", low: "#9ca3af"
  };
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${score}%`, background: colorMap[band] || "#9ca3af" }}
        />
      </div>
      <span className={`band-${band} px-1.5 py-0.5 rounded text-xs font-semibold tabular w-7 text-center`}>
        {score}
      </span>
    </div>
  );
}

export default function Leads() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [bandFilter, setBandFilter] = useState("all");
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  const { data: leads = [], isLoading } = useQuery<Lead[]>({
    queryKey: ["/api/leads"],
    queryFn: () => apiRequest("GET", "/api/leads").then(r => r.json()),
    refetchInterval: 30000,
  });

  const { data: recentVisits = [] } = useQuery<Visit[]>({
    queryKey: ["/api/visits/recent"],
    queryFn: () => apiRequest("GET", "/api/visits/recent").then(r => r.json()),
    refetchInterval: 30000,
  });

  const { data: users = [] } = useQuery<any[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const { data: properties = [] } = useQuery<any[]>({
    queryKey: ["/api/properties"],
    queryFn: () => apiRequest("GET", "/api/properties").then(r => r.json()),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) =>
      apiRequest("PATCH", `/api/leads/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({ title: "Lead updated" });
    },
  });

  const filtered = leads.filter(l => {
    if (statusFilter !== "all" && l.status !== statusFilter) return false;
    if (divisionFilter !== "all" && l.division !== divisionFilter) return false;
    if (bandFilter !== "all" && l.qualityBand !== bandFilter) return false;
    if (search) {
      const prop = properties.find((p: any) => p.id === l.propertyId);
      const rep = users.find((u: any) => u.id === l.repId);
      const q = search.toLowerCase();
      if (
        !(prop?.address?.toLowerCase().includes(q)) &&
        !(rep?.name?.toLowerCase().includes(q)) &&
        !(l.notes?.toLowerCase().includes(q))
      ) return false;
    }
    return true;
  });

  const needsReview = leads.filter(l => l.status === "needs_review" || l.qualityBand === "high").length;

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      {/* Alert banner for high-priority items */}
      {needsReview > 0 && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-sm">
          <AlertCircle size={15} className="text-amber-600 dark:text-amber-400 flex-shrink-0" />
          <span className="text-amber-900 dark:text-amber-300">
            <strong>{needsReview}</strong> leads require manager attention — high-priority or flagged for review.
          </span>
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Leads", value: leads.length },
          { label: "Needs Review", value: leads.filter(l => l.status === "needs_review").length },
          { label: "Appt Set", value: leads.filter(l => l.status === "appointment_set").length },
          { label: "High Priority", value: leads.filter(l => l.qualityBand === "high").length },
        ].map(s => (
          <div key={s.label} className="bg-card rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">{s.label}</div>
            <div className="text-xl font-bold tabular font-display">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Two-column layout: leads + activity feed */}
      <div className="grid lg:grid-cols-3 gap-5">
        {/* Lead queue */}
        <div className="lg:col-span-2 space-y-3">
          {/* Filters */}
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search leads..."
                className="pl-8 h-8 w-48 text-xs"
                value={search}
                onChange={e => setSearch(e.target.value)}
                data-testid="lead-search"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 w-32 text-xs" data-testid="lead-status-filter">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                {Object.entries(LEAD_STATUS).map(([v, { label }]) => (
                  <SelectItem key={v} value={v}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={divisionFilter} onValueChange={setDivisionFilter}>
              <SelectTrigger className="h-8 w-36 text-xs">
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
            <Select value={bandFilter} onValueChange={setBandFilter}>
              <SelectTrigger className="h-8 w-32 text-xs">
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priority</SelectItem>
                <SelectItem value="high">High (75+)</SelectItem>
                <SelectItem value="active">Active (50-74)</SelectItem>
                <SelectItem value="nurture">Nurture (25-49)</SelectItem>
                <SelectItem value="low">Low (0-24)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Lead list */}
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => <div key={i} className="h-24 skeleton rounded-lg" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-center">
              <Filter size={28} className="text-muted-foreground mb-2" />
              <p className="font-medium text-sm">No leads match these filters</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map(l => {
                const prop = properties.find((p: any) => p.id === l.propertyId) as any;
                const rep = users.find((u: any) => u.id === l.repId) as any;
                const sc = LEAD_STATUS[l.status] || LEAD_STATUS.new;
                return (
                  <div
                    key={l.id}
                    className="bg-card border rounded-lg p-3 cursor-pointer hover:border-primary/40 transition-colors"
                    onClick={() => setSelectedLead(l)}
                    data-testid={`lead-row-${l.id}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm truncate">
                            {prop?.address || `Property #${l.propertyId}`}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded-full text-xs font-medium ${sc.cls}`}>
                            {sc.label}
                          </span>
                          <Badge variant="outline" className="text-xs h-4">
                            {DIVISION_LABELS[l.division] || l.division}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-3">
                          <span className="flex items-center gap-1">
                            <User size={10} />
                            {rep?.name || `Rep #${l.repId}`}
                          </span>
                          {prop?.occupancyStatus && (
                            <span className={`occ-${prop.occupancyStatus} px-1.5 py-0 rounded text-xs`}>
                              {prop.occupancyStatus.replace(/_/g, " ")}
                            </span>
                          )}
                        </div>
                        {l.notes && (
                          <p className="text-xs text-muted-foreground mt-1 truncate">{l.notes}</p>
                        )}
                      </div>
                      <div className="flex-shrink-0 w-28">
                        <ScoreBar score={l.qualityScore} band={l.qualityBand} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live activity feed */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
            Recent Field Activity
          </h3>
          <div className="space-y-2">
            {recentVisits.slice(0, 12).map(v => {
              const rep = users.find((u: any) => u.id === v.repId) as any;
              const prop = properties.find((p: any) => p.id === v.propertyId) as any;
              return (
                <div key={v.id} className="bg-card border rounded-lg p-2.5" data-testid={`visit-feed-${v.id}`}>
                  <div className="flex items-start gap-2">
                    <div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-xs font-bold text-primary">
                        {rep?.name?.[0] || "?"}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-medium">{rep?.name || "Unknown"}</span>
                        <span className={`disp-${v.disposition} px-1.5 py-0 rounded text-xs`}>
                          {DISP_LABELS[v.disposition] || v.disposition.replace(/_/g, " ")}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                        <MapPin size={9} />
                        <span className="truncate">{prop?.address || `#${v.propertyId}`}</span>
                      </div>
                      {v.notes && (
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">{v.notes}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 text-xs text-muted-foreground flex-shrink-0">
                      <Clock size={9} />
                      {new Date(v.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Lead detail modal */}
      <Dialog open={!!selectedLead} onOpenChange={() => setSelectedLead(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">Lead Detail</DialogTitle>
          </DialogHeader>
          {selectedLead && (
            <div className="space-y-4">
              {(() => {
                const prop = properties.find((p: any) => p.id === selectedLead.propertyId) as any;
                const rep = users.find((u: any) => u.id === selectedLead.repId) as any;
                const sc = LEAD_STATUS[selectedLead.status] || LEAD_STATUS.new;
                return (
                  <>
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Home size={16} className="text-primary" />
                      </div>
                      <div>
                        <p className="font-semibold">{prop?.address || `Property #${selectedLead.propertyId}`}</p>
                        <p className="text-xs text-muted-foreground">{prop?.city}, {prop?.state} {prop?.zip}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <div className="text-xs text-muted-foreground mb-1">Status</div>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${sc.cls}`}>{sc.label}</span>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground mb-1">Division</div>
                        <Badge variant="outline">{DIVISION_LABELS[selectedLead.division]}</Badge>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground mb-1">Rep</div>
                        <p className="text-sm font-medium">{rep?.name}</p>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground mb-1">Occupancy</div>
                        <span className={`occ-${prop?.occupancyStatus} px-1.5 py-0.5 rounded text-xs font-medium`}>
                          {prop?.occupancyStatus?.replace(/_/g, " ")}
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="text-xs text-muted-foreground mb-1.5">Lead Quality Score</div>
                      <ScoreBar score={selectedLead.qualityScore} band={selectedLead.qualityBand} />
                    </div>

                    {selectedLead.notes && (
                      <div>
                        <div className="text-xs text-muted-foreground mb-1">Notes</div>
                        <p className="text-sm bg-muted/50 rounded p-2">{selectedLead.notes}</p>
                      </div>
                    )}

                    <div className="flex gap-2 pt-2 border-t">
                      {Object.entries(LEAD_STATUS).map(([v, { label, cls }]) =>
                        v !== selectedLead.status ? (
                          <Button
                            key={v}
                            size="sm"
                            variant="outline"
                            className="text-xs h-7"
                            onClick={() => {
                              updateMutation.mutate({ id: selectedLead.id, data: { status: v } });
                              setSelectedLead(null);
                            }}
                            data-testid={`lead-status-${v}`}
                          >
                            → {label}
                          </Button>
                        ) : null
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
