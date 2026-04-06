import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Copy, CheckCircle2, XCircle, Clock, GitMerge } from "lucide-react";

interface DuplicateFlag {
  id: number;
  primaryLeadId: number;
  duplicateLeadId: number;
  matchReason: string;
  confidence: number;
  status: string;
  reviewedById: number | null;
  reviewedAt: string | null;
  createdAt: string;
}

interface Lead {
  id: number;
  propertyId: number;
  repId: number;
  status: string;
  qualityScore: number;
  qualityBand: string;
  division: string;
  createdAt: string;
}

interface Property { id: number; address: string; city: string; }
interface User { id: number; name: string; }

const MATCH_CONFIG: Record<string, { label: string; className: string }> = {
  address_match: { label: "Address Match", className: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" },
  phone_match: { label: "Phone Match", className: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300" },
  name_match: { label: "Name Match", className: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300" },
  combined: { label: "Combined Signals", className: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" },
};

const BAND_COLORS: Record<string, string> = {
  high: "band-high",
  active: "band-active",
  nurture: "band-nurture",
  low: "band-low",
};

function formatDate(d: string) {
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function LeadCard({ lead, property, rep, label }: { lead: Lead; property?: Property; rep?: User; label: string }) {
  return (
    <div className="flex-1 p-3 rounded-md bg-muted/30 border border-border space-y-1.5">
      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{label}</div>
      <div className="font-medium text-sm text-foreground">
        {property?.address || `Property #${lead.propertyId}`}
      </div>
      <div className="text-xs text-muted-foreground">{property?.city}</div>
      <div className="flex flex-wrap gap-1.5 mt-1">
        <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${BAND_COLORS[lead.qualityBand] || "band-low"}`}>
          {lead.qualityBand.charAt(0).toUpperCase() + lead.qualityBand.slice(1)} ({lead.qualityScore})
        </span>
        <span className="px-1.5 py-0.5 rounded text-xs bg-muted text-muted-foreground capitalize">
          {lead.status.replace(/_/g, " ")}
        </span>
        <span className="px-1.5 py-0.5 rounded text-xs bg-muted text-muted-foreground capitalize">
          {lead.division.replace(/_/g, " ")}
        </span>
      </div>
      <div className="text-xs text-muted-foreground">
        Rep: {rep?.name || `Rep #${lead.repId}`} · Created {formatDate(lead.createdAt)}
      </div>
    </div>
  );
}

export default function DuplicateReview() {
  const { toast } = useToast();
  const [tab, setTab] = useState<"all" | "pending" | "merged" | "dismissed">("pending");

  const { data: duplicates = [], isLoading } = useQuery<DuplicateFlag[]>({
    queryKey: ["/api/duplicate-flags"],
    queryFn: () => apiRequest("GET", "/api/duplicate-flags").then(r => r.json()),
  });

  const { data: leads = [] } = useQuery<Lead[]>({
    queryKey: ["/api/leads"],
    queryFn: () => apiRequest("GET", "/api/leads").then(r => r.json()),
  });

  const { data: properties = [] } = useQuery<Property[]>({
    queryKey: ["/api/properties"],
    queryFn: () => apiRequest("GET", "/api/properties").then(r => r.json()),
  });

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Record<string, string | number> }) =>
      apiRequest("PATCH", `/api/duplicate-flags/${id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/duplicate-flags"] });
      queryClient.invalidateQueries({ queryKey: ["/api/intelligence/summary"] });
    },
    onError: () => toast({ title: "Error", description: "Failed to update flag.", variant: "destructive" }),
  });

  const leadMap = Object.fromEntries(leads.map(l => [l.id, l]));
  const propMap = Object.fromEntries(properties.map(p => [p.id, p]));
  const userMap = Object.fromEntries(users.map(u => [u.id, u]));

  const counts = {
    all: duplicates.length,
    pending: duplicates.filter(d => d.status === "pending").length,
    merged: duplicates.filter(d => d.status === "merged").length,
    dismissed: duplicates.filter(d => d.status === "dismissed").length,
  };

  const filtered = tab === "all" ? duplicates : duplicates.filter(d => d.status === tab);

  function confidenceColor(c: number) {
    if (c >= 80) return "text-red-600 dark:text-red-400";
    if (c >= 60) return "text-amber-600 dark:text-amber-400";
    return "text-muted-foreground";
  }

  return (
    <div className="p-6 space-y-6 max-w-[1200px] mx-auto">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Pending Review", value: counts.pending, icon: Clock, color: "text-amber-500" },
          { label: "Merged", value: counts.merged, icon: GitMerge, color: "text-green-600" },
          { label: "Dismissed", value: counts.dismissed, icon: XCircle, color: "text-gray-400" },
        ].map(s => (
          <div key={s.label} className="rounded-lg border bg-card p-4 flex items-center gap-3" data-testid={`dup-stat-${s.label.toLowerCase().replace(/\s+/g, "-")}`}>
            <s.icon size={20} className={s.color} />
            <div>
              <div className="text-xl font-bold tabular font-display">{s.value}</div>
              <div className="text-xs text-muted-foreground">{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-muted p-1 rounded-lg w-fit">
        {(["all", "pending", "merged", "dismissed"] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${tab === t ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            data-testid={`tab-${t}`}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
            <span className="ml-1.5 text-xs opacity-70">({counts[t]})</span>
          </button>
        ))}
      </div>

      {/* Cards */}
      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-36 skeleton rounded-lg" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Copy size={36} className="text-muted-foreground/40 mb-3" />
          <div className="text-base font-medium text-muted-foreground">No duplicates in this view</div>
          <div className="text-sm text-muted-foreground/70 mt-1">All caught up</div>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map(flag => {
            const primaryLead = leadMap[flag.primaryLeadId];
            const dupLead = leadMap[flag.duplicateLeadId];
            const matchConf = MATCH_CONFIG[flag.matchReason] || { label: flag.matchReason, className: "bg-gray-100 text-gray-700" };

            return (
              <Card key={flag.id} data-testid={`dup-card-${flag.id}`}>
                <CardHeader className="pb-2 pt-3 px-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${matchConf.className}`}>
                        {matchConf.label}
                      </span>
                      <span className={`text-xs font-bold ${confidenceColor(flag.confidence)}`}>
                        {flag.confidence}% confidence
                      </span>
                      {flag.status !== "pending" && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${flag.status === "merged" ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"}`}>
                          {flag.status === "merged" ? <GitMerge size={10} /> : <XCircle size={10} />}
                          {flag.status.charAt(0).toUpperCase() + flag.status.slice(1)}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">Flagged {formatDate(flag.createdAt)}</span>
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-3">
                  {primaryLead && dupLead ? (
                    <div className="flex gap-3 items-stretch">
                      <LeadCard
                        lead={primaryLead}
                        property={propMap[primaryLead.propertyId]}
                        rep={userMap[primaryLead.repId]}
                        label="Primary Lead"
                      />
                      <div className="flex items-center justify-center flex-shrink-0">
                        <div className="w-8 h-8 rounded-full bg-muted border flex items-center justify-center">
                          <Copy size={13} className="text-muted-foreground" />
                        </div>
                      </div>
                      <LeadCard
                        lead={dupLead}
                        property={propMap[dupLead.propertyId]}
                        rep={userMap[dupLead.repId]}
                        label="Possible Duplicate"
                      />
                    </div>
                  ) : (
                    <div className="text-xs text-muted-foreground">
                      Lead #{flag.primaryLeadId} vs Lead #{flag.duplicateLeadId}
                    </div>
                  )}

                  {flag.status === "pending" && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-7 text-xs gap-1"
                        disabled={updateMutation.isPending}
                        data-testid={`merge-btn-${flag.id}`}
                        onClick={() => updateMutation.mutate({ id: flag.id, data: { status: "merged", reviewedById: 1 } })}
                      >
                        <GitMerge size={12} /> Mark as Duplicate (Merge)
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs gap-1"
                        disabled={updateMutation.isPending}
                        data-testid={`dismiss-dup-btn-${flag.id}`}
                        onClick={() => updateMutation.mutate({ id: flag.id, data: { status: "dismissed", reviewedById: 1 } })}
                      >
                        <XCircle size={12} /> Dismiss (Not a Dup)
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
