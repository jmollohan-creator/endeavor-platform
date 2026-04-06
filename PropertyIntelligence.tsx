import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  ShieldCheck, AlertTriangle, HelpCircle, Database, SlidersHorizontal, Pencil, CheckCircle
} from "lucide-react";

interface PropertyIntelligence {
  id: number;
  propertyId: number;
  rentalLikelihoodScore: number;
  ownershipConfidence: number;
  mailingAddressMatch: number;
  ownerEntityFlag: number;
  repReportedTenant: number;
  assessorDataAvailable: number;
  computedOccupancyStatus: string;
  manualOverride: number;
  manualOccupancyStatus: string | null;
  overrideReason: string | null;
  overrideById: number | null;
  ruleTriggered: string | null;
  lastComputedAt: string;
}

interface Property {
  id: number;
  address: string;
  city: string;
  zip: string | null;
  ownerType: string | null;
}

const OCC_LABELS: Record<string, string> = {
  owner_occupied: "Owner Occupied",
  likely_owner: "Likely Owner",
  unknown: "Unknown",
  likely_rental: "Likely Rental",
  confirmed_rental: "Confirmed Rental",
  needs_review: "Needs Review",
};

const OCC_VARIANT: Record<string, string> = {
  owner_occupied: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  likely_owner: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  unknown: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  likely_rental: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  confirmed_rental: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  needs_review: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300",
};

function ScoreBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${value}%`, background: color }} />
      </div>
      <span className="text-xs tabular w-7 text-right">{value}</span>
    </div>
  );
}

export default function PropertyIntelligence() {
  const { toast } = useToast();
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterEntity, setFilterEntity] = useState("all");
  const [filterOverride, setFilterOverride] = useState("all");
  const [overrideDialog, setOverrideDialog] = useState<{ open: boolean; propertyId: number | null; address: string }>({
    open: false, propertyId: null, address: ""
  });
  const [overrideStatus, setOverrideStatus] = useState("");
  const [overrideReason, setOverrideReason] = useState("");

  const { data: intel = [], isLoading: intelLoading } = useQuery<PropertyIntelligence[]>({
    queryKey: ["/api/property-intelligence"],
    queryFn: () => apiRequest("GET", "/api/property-intelligence").then(r => r.json()),
  });

  const { data: properties = [] } = useQuery<Property[]>({
    queryKey: ["/api/properties"],
    queryFn: () => apiRequest("GET", "/api/properties").then(r => r.json()),
  });

  const overrideMutation = useMutation({
    mutationFn: (data: { propertyId: number; status: string; reason: string; userId: number }) =>
      apiRequest("POST", "/api/property-intelligence/override", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/property-intelligence"] });
      setOverrideDialog({ open: false, propertyId: null, address: "" });
      setOverrideStatus("");
      setOverrideReason("");
      toast({ title: "Override saved", description: "Occupancy status updated successfully." });
    },
    onError: () => toast({ title: "Error", description: "Failed to save override.", variant: "destructive" }),
  });

  const propMap = Object.fromEntries(properties.map(p => [p.id, p]));

  const filtered = intel.filter(i => {
    if (filterStatus !== "all" && i.computedOccupancyStatus !== filterStatus) return false;
    if (filterEntity === "individual" && i.ownerEntityFlag !== 0) return false;
    if (filterEntity === "entity" && i.ownerEntityFlag !== 1) return false;
    if (filterOverride === "yes" && i.manualOverride !== 1) return false;
    if (filterOverride === "no" && i.manualOverride !== 0) return false;
    return true;
  });

  const assessorCount = intel.filter(i => i.assessorDataAvailable).length;
  const ownerConfirmed = intel.filter(i => i.ownershipConfidence >= 80).length;
  const highRental = intel.filter(i => i.rentalLikelihoodScore >= 60).length;
  const needsReview = intel.filter(i => i.computedOccupancyStatus === "needs_review").length;

  return (
    <div className="p-6 space-y-6 max-w-[1400px] mx-auto">
      {/* Intelligence Engine Explanation */}
      <Card className="border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <SlidersHorizontal size={15} className="text-blue-600 dark:text-blue-400" />
            Intelligence Engine — Scoring Signals
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs text-muted-foreground">
            {[
              { label: "Mailing Address Match", desc: "Owner mailing ≠ property = rental signal" },
              { label: "Owner Entity Type", desc: "LLC/trust/business flag increases rental score" },
              { label: "Rep-Reported Tenant", desc: "Field rep disposition 'tenant answered'" },
              { label: "Assessor Data", desc: "County assessor data availability & homestead" },
              { label: "Prior Visit Pattern", desc: "Visit history dispositions over time" },
            ].map(s => (
              <div key={s.label} className="p-2 rounded-md bg-white dark:bg-background border border-blue-100 dark:border-blue-900/50">
                <div className="font-medium text-foreground mb-0.5">{s.label}</div>
                <div>{s.desc}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "High Rental Risk", value: highRental, icon: AlertTriangle, color: "text-red-500" },
          { label: "Owner Confirmed", value: ownerConfirmed, icon: ShieldCheck, color: "text-green-600" },
          { label: "Needs Review", value: needsReview, icon: HelpCircle, color: "text-purple-600" },
          { label: "Assessor Data Available", value: assessorCount, icon: Database, color: "text-blue-600" },
        ].map(s => (
          <div key={s.label} className="rounded-lg border bg-card p-4 flex items-center gap-3" data-testid={`intel-stat-${s.label.toLowerCase().replace(/\s+/g, "-")}`}>
            <s.icon size={20} className={s.color} />
            <div>
              <div className="text-xl font-bold tabular font-display">{s.value}</div>
              <div className="text-xs text-muted-foreground">{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <span className="text-xs text-muted-foreground font-medium">Filter:</span>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-44 h-8 text-xs" data-testid="filter-status">
            <SelectValue placeholder="Occupancy Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="owner_occupied">Owner Occupied</SelectItem>
            <SelectItem value="likely_owner">Likely Owner</SelectItem>
            <SelectItem value="unknown">Unknown</SelectItem>
            <SelectItem value="likely_rental">Likely Rental</SelectItem>
            <SelectItem value="confirmed_rental">Confirmed Rental</SelectItem>
            <SelectItem value="needs_review">Needs Review</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterEntity} onValueChange={setFilterEntity}>
          <SelectTrigger className="w-36 h-8 text-xs" data-testid="filter-entity">
            <SelectValue placeholder="Owner Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Owner Types</SelectItem>
            <SelectItem value="individual">Individual</SelectItem>
            <SelectItem value="entity">LLC / Trust / Biz</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterOverride} onValueChange={setFilterOverride}>
          <SelectTrigger className="w-40 h-8 text-xs" data-testid="filter-override">
            <SelectValue placeholder="Override" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="yes">Manual Override Only</SelectItem>
            <SelectItem value="no">No Override</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground ml-auto">{filtered.length} properties</span>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Address</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Occupancy Status</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground w-32">Rental Risk</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground w-32">Owner Confidence</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Owner Type</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Rules Triggered</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Assessor</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Override</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {intelLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b">
                      <td colSpan={9} className="px-4 py-3"><div className="h-4 skeleton rounded" /></td>
                    </tr>
                  ))
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">No properties match the current filters.</td>
                  </tr>
                ) : filtered.map(row => {
                  const prop = propMap[row.propertyId];
                  const displayStatus = row.manualOverride && row.manualOccupancyStatus ? row.manualOccupancyStatus : row.computedOccupancyStatus;
                  const rules: string[] = (() => { try { return JSON.parse(row.ruleTriggered || "[]"); } catch { return []; } })();
                  return (
                    <tr key={row.id} className="border-b hover:bg-muted/20 transition-colors" data-testid={`intel-row-${row.propertyId}`}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-foreground">{prop?.address || `Property #${row.propertyId}`}</div>
                        <div className="text-muted-foreground">{prop?.city}{prop?.zip ? `, ${prop.zip}` : ""}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${OCC_VARIANT[displayStatus] || OCC_VARIANT.unknown}`}>
                          {OCC_LABELS[displayStatus] || displayStatus}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 w-32">
                        <ScoreBar
                          value={row.rentalLikelihoodScore}
                          color={row.rentalLikelihoodScore >= 60 ? "#ef4444" : row.rentalLikelihoodScore >= 30 ? "#f59e0b" : "#16a34a"}
                        />
                      </td>
                      <td className="px-4 py-2.5 w-32">
                        <ScoreBar
                          value={row.ownershipConfidence}
                          color={row.ownershipConfidence >= 80 ? "#16a34a" : row.ownershipConfidence >= 50 ? "#2563eb" : "#f59e0b"}
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${row.ownerEntityFlag ? "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"}`}>
                          {row.ownerEntityFlag ? "LLC/Trust/Biz" : "Individual"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {rules.map(r => (
                            <span key={r} className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-xs">
                              {r.replace(/_/g, " ")}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        {row.assessorDataAvailable ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">
                            <CheckCircle size={10} /> Assessor Data
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                            No Assessor Data
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {row.manualOverride ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300">
                            <Pencil size={10} /> Manual
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          data-testid={`override-btn-${row.propertyId}`}
                          onClick={() => {
                            setOverrideDialog({ open: true, propertyId: row.propertyId, address: prop?.address || `Property #${row.propertyId}` });
                            setOverrideStatus(displayStatus);
                            setOverrideReason("");
                          }}
                        >
                          Override
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Override Dialog */}
      <Dialog open={overrideDialog.open} onOpenChange={open => setOverrideDialog(d => ({ ...d, open }))}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Override Occupancy Status</DialogTitle>
          </DialogHeader>
          <div className="text-sm text-muted-foreground mb-1">{overrideDialog.address}</div>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">New Occupancy Status</Label>
              <Select value={overrideStatus} onValueChange={setOverrideStatus}>
                <SelectTrigger className="h-8 text-xs" data-testid="override-status-select">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner_occupied">Owner Occupied</SelectItem>
                  <SelectItem value="likely_owner">Likely Owner</SelectItem>
                  <SelectItem value="unknown">Unknown</SelectItem>
                  <SelectItem value="likely_rental">Likely Rental</SelectItem>
                  <SelectItem value="confirmed_rental">Confirmed Rental</SelectItem>
                  <SelectItem value="needs_review">Needs Review</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Reason for Override</Label>
              <Textarea
                placeholder="Explain why you're manually overriding this status..."
                value={overrideReason}
                onChange={e => setOverrideReason(e.target.value)}
                className="text-xs resize-none h-20"
                data-testid="override-reason-input"
              />
            </div>
          </div>
          <DialogFooter className="mt-2">
            <Button variant="outline" size="sm" onClick={() => setOverrideDialog(d => ({ ...d, open: false }))}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!overrideStatus || !overrideReason || overrideMutation.isPending}
              data-testid="override-confirm-btn"
              onClick={() => {
                if (!overrideDialog.propertyId || !overrideStatus || !overrideReason) return;
                overrideMutation.mutate({ propertyId: overrideDialog.propertyId, status: overrideStatus, reason: overrideReason, userId: 1 });
              }}
            >
              {overrideMutation.isPending ? "Saving..." : "Save Override"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
