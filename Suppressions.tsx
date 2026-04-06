import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { ShieldOff, ShieldCheck, Clock, AlertOctagon, Plus, Trash2 } from "lucide-react";

interface Suppression {
  id: number;
  propertyId: number;
  reason: string;
  addedById: number | null;
  expiresAt: string | null;
  createdAt: string;
}

interface Property {
  id: number;
  address: string;
  city: string;
  zip: string | null;
  isSuppressed: number;
}

interface User { id: number; name: string; }

const REASON_CONFIG: Record<string, { label: string; className: string }> = {
  do_not_knock: { label: "Do Not Knock", className: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" },
  existing_customer: { label: "Existing Customer", className: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" },
  competitor_sold: { label: "Competitor Sold", className: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" },
  complaint: { label: "Complaint", className: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300" },
  system_flagged: { label: "System Flagged", className: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300" },
};

function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  return new Date(expiresAt) < new Date();
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function Suppressions() {
  const { toast } = useToast();
  const [filterReason, setFilterReason] = useState("all");
  const [filterExpiry, setFilterExpiry] = useState("all");
  const [addDialog, setAddDialog] = useState(false);
  const [formPropertyId, setFormPropertyId] = useState("");
  const [formReason, setFormReason] = useState("");
  const [formExpiry, setFormExpiry] = useState("");

  const { data: suppressions = [], isLoading } = useQuery<Suppression[]>({
    queryKey: ["/api/suppressions"],
    queryFn: () => apiRequest("GET", "/api/suppressions").then(r => r.json()),
  });

  const { data: properties = [] } = useQuery<Property[]>({
    queryKey: ["/api/properties"],
    queryFn: () => apiRequest("GET", "/api/properties").then(r => r.json()),
  });

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/suppressions", data).then(r => r.json()),
    onSuccess: async (sup) => {
      // Also mark property as suppressed
      await apiRequest("PATCH", `/api/properties/${sup.propertyId}`, { isSuppressed: 1, suppressionReason: sup.reason });
      queryClient.invalidateQueries({ queryKey: ["/api/suppressions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/properties"] });
      setAddDialog(false);
      setFormPropertyId("");
      setFormReason("");
      setFormExpiry("");
      toast({ title: "Suppression added", description: "Property suppressed successfully." });
    },
    onError: () => toast({ title: "Error", description: "Failed to add suppression.", variant: "destructive" }),
  });

  const removeMutation = useMutation({
    mutationFn: (propertyId: number) =>
      apiRequest("PATCH", `/api/properties/${propertyId}`, { isSuppressed: 0, suppressionReason: null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/suppressions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/properties"] });
      toast({ title: "Suppression removed", description: "Property is now active." });
    },
    onError: () => toast({ title: "Error", description: "Failed to remove suppression.", variant: "destructive" }),
  });

  const propMap = Object.fromEntries(properties.map(p => [p.id, p]));
  const userMap = Object.fromEntries(users.map(u => [u.id, u]));

  const filtered = suppressions.filter(s => {
    if (filterReason !== "all" && s.reason !== filterReason) return false;
    if (filterExpiry === "active" && isExpired(s.expiresAt)) return false;
    if (filterExpiry === "expired" && !isExpired(s.expiresAt)) return false;
    return true;
  });

  const totalSuppressed = properties.filter(p => p.isSuppressed).length;
  const dnc = suppressions.filter(s => s.reason === "do_not_knock").length;
  const expired = suppressions.filter(s => isExpired(s.expiresAt)).length;
  const systemFlagged = suppressions.filter(s => s.reason === "system_flagged").length;

  return (
    <div className="p-6 space-y-6 max-w-[1200px] mx-auto">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Suppressed", value: totalSuppressed, icon: ShieldOff, color: "text-red-500" },
          { label: "Active DNCs", value: dnc, icon: AlertOctagon, color: "text-orange-500" },
          { label: "Expired", value: expired, icon: Clock, color: "text-gray-400" },
          { label: "System Flagged", value: systemFlagged, icon: ShieldCheck, color: "text-blue-500" },
        ].map(s => (
          <div key={s.label} className="rounded-lg border bg-card p-4 flex items-center gap-3" data-testid={`suppression-stat-${s.label.toLowerCase().replace(/\s+/g, "-")}`}>
            <s.icon size={20} className={s.color} />
            <div>
              <div className="text-xl font-bold tabular font-display">{s.value}</div>
              <div className="text-xs text-muted-foreground">{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters + Add */}
      <div className="flex flex-wrap gap-3 items-center">
        <span className="text-xs text-muted-foreground font-medium">Filter:</span>
        <Select value={filterReason} onValueChange={setFilterReason}>
          <SelectTrigger className="w-40 h-8 text-xs" data-testid="filter-reason">
            <SelectValue placeholder="Reason" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Reasons</SelectItem>
            <SelectItem value="do_not_knock">Do Not Knock</SelectItem>
            <SelectItem value="existing_customer">Existing Customer</SelectItem>
            <SelectItem value="competitor_sold">Competitor Sold</SelectItem>
            <SelectItem value="complaint">Complaint</SelectItem>
            <SelectItem value="system_flagged">System Flagged</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterExpiry} onValueChange={setFilterExpiry}>
          <SelectTrigger className="w-32 h-8 text-xs" data-testid="filter-expiry">
            <SelectValue placeholder="Expiry" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
          </SelectContent>
        </Select>
        <div className="ml-auto">
          <Button size="sm" className="h-8 text-xs gap-1.5" data-testid="add-suppression-btn" onClick={() => setAddDialog(true)}>
            <Plus size={13} /> Add Suppression
          </Button>
        </div>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Property Address</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Reason</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Added By</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Expires</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Created</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="border-b">
                      <td colSpan={6} className="px-4 py-3"><div className="h-4 skeleton rounded" /></td>
                    </tr>
                  ))
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">No suppressions found.</td>
                  </tr>
                ) : filtered.map(s => {
                  const prop = propMap[s.propertyId];
                  const addedBy = s.addedById ? userMap[s.addedById] : null;
                  const reasonConf = REASON_CONFIG[s.reason] || { label: s.reason, className: "bg-gray-100 text-gray-700" };
                  const expired = isExpired(s.expiresAt);
                  return (
                    <tr key={s.id} className={`border-b hover:bg-muted/20 transition-colors ${expired ? "opacity-60" : ""}`} data-testid={`suppression-row-${s.id}`}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-foreground">{prop?.address || `Property #${s.propertyId}`}</div>
                        <div className="text-muted-foreground">{prop?.city}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${reasonConf.className}`}>
                          {reasonConf.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">{addedBy?.name || "System"}</td>
                      <td className="px-4 py-2.5">
                        {s.expiresAt ? (
                          <span className={expired ? "text-red-500 dark:text-red-400" : "text-muted-foreground"}>
                            {expired ? "Expired — " : ""}{formatDate(s.expiresAt)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Permanent</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">{formatDate(s.createdAt)}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs gap-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20"
                          disabled={removeMutation.isPending}
                          data-testid={`remove-suppression-btn-${s.id}`}
                          onClick={() => removeMutation.mutate(s.propertyId)}
                        >
                          <Trash2 size={11} /> Remove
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

      {/* Add Dialog */}
      <Dialog open={addDialog} onOpenChange={setAddDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Add Suppression</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Property</Label>
              <Select value={formPropertyId} onValueChange={setFormPropertyId}>
                <SelectTrigger className="h-8 text-xs" data-testid="form-property-select">
                  <SelectValue placeholder="Select property..." />
                </SelectTrigger>
                <SelectContent>
                  {properties.filter(p => !p.isSuppressed).map(p => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.address}, {p.city}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Reason</Label>
              <Select value={formReason} onValueChange={setFormReason}>
                <SelectTrigger className="h-8 text-xs" data-testid="form-reason-select">
                  <SelectValue placeholder="Select reason..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="do_not_knock">Do Not Knock</SelectItem>
                  <SelectItem value="existing_customer">Existing Customer</SelectItem>
                  <SelectItem value="competitor_sold">Competitor Sold</SelectItem>
                  <SelectItem value="complaint">Complaint</SelectItem>
                  <SelectItem value="system_flagged">System Flagged</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Expiry Date (optional)</Label>
              <Input
                type="date"
                value={formExpiry}
                onChange={e => setFormExpiry(e.target.value)}
                className="h-8 text-xs"
                data-testid="form-expiry-input"
              />
            </div>
            <p className="text-xs text-muted-foreground">Added by: Joshua Mollohan (you)</p>
          </div>
          <DialogFooter className="mt-2">
            <Button variant="outline" size="sm" onClick={() => setAddDialog(false)}>Cancel</Button>
            <Button
              size="sm"
              disabled={!formPropertyId || !formReason || createMutation.isPending}
              data-testid="add-suppression-confirm-btn"
              onClick={() => {
                createMutation.mutate({
                  propertyId: Number(formPropertyId),
                  reason: formReason,
                  addedById: 1,
                  expiresAt: formExpiry || null,
                });
              }}
            >
              {createMutation.isPending ? "Adding..." : "Add Suppression"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
