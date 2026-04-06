import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Plus, GitBranch, DollarSign, TrendingUp, CheckCircle, LayoutGrid, List } from "lucide-react";
import type { Opportunity, User, Property, Contact } from "@shared/schema";
import type { PipelineStats } from "../../../server/storage";

const STAGES = [
  { key: "inspection", label: "Inspection", color: "bg-blue-500 dark:bg-blue-600" },
  { key: "scoping", label: "Scoping", color: "bg-amber-500 dark:bg-amber-600" },
  { key: "proposal", label: "Proposal", color: "bg-green-500 dark:bg-green-600" },
  { key: "negotiation", label: "Negotiation", color: "bg-purple-500 dark:bg-purple-600" },
  { key: "closed_won", label: "Closed Won", color: "bg-emerald-600 dark:bg-emerald-700" },
  { key: "closed_lost", label: "Closed Lost", color: "bg-gray-400 dark:bg-gray-600" },
];

const DIVISIONS = ["roofing", "siding", "windows_doors", "multifamily"];

const divisionLabel = (d: string) =>
  ({ roofing: "Roofing", siding: "Siding", windows_doors: "Windows & Doors", multifamily: "Multifamily" }[d] ?? d);

const divisionBadgeClass = (d: string) =>
  ({
    roofing: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
    siding: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
    windows_doors: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
    multifamily: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
  }[d] ?? "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300");

const stageChipClass = (s: string) =>
  ({
    inspection: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
    scoping: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    proposal: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
    negotiation: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
    closed_won: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    closed_lost: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  }[s] ?? "bg-gray-100 text-gray-700");

function fmt$(n?: number | null) {
  if (!n) return "—";
  return "$" + n.toLocaleString();
}

function daysSince(dateStr?: string | null) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  const now = new Date();
  return Math.floor((now.getTime() - d.getTime()) / 86400000);
}

function initials(name?: string) {
  if (!name) return "?";
  const parts = name.trim().split(" ");
  return parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : parts[0][0];
}

export default function Pipeline() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [newForm, setNewForm] = useState({
    leadId: "", propertyId: "", contactId: "", ownerId: "", division: "roofing",
    stage: "inspection", value: "", probability: "50", notes: "",
  });

  const { data: opps, isLoading: oppsLoading } = useQuery<Opportunity[]>({ queryKey: ["/api/opportunities"] });
  const { data: stats } = useQuery<PipelineStats>({ queryKey: ["/api/pipeline/stats"] });
  const { data: users } = useQuery<User[]>({ queryKey: ["/api/users"] });
  const { data: properties } = useQuery<Property[]>({ queryKey: ["/api/properties"] });
  const { data: contacts } = useQuery<Contact[]>({ queryKey: ["/api/contacts"] });

  const patchOpp = useMutation({
    mutationFn: ({ id, stage }: { id: number; stage: string }) =>
      apiRequest("PATCH", `/api/opportunities/${id}`, { stage }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/opportunities"] });
      qc.invalidateQueries({ queryKey: ["/api/pipeline/stats"] });
    },
    onError: () => toast({ title: "Error updating stage", variant: "destructive" }),
  });

  const createOpp = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/opportunities", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/opportunities"] });
      qc.invalidateQueries({ queryKey: ["/api/pipeline/stats"] });
      setShowNewDialog(false);
      toast({ title: "Opportunity created" });
    },
    onError: () => toast({ title: "Error creating opportunity", variant: "destructive" }),
  });

  const salesReps = (users ?? []).filter(u => ["sales_rep", "sales_manager", "executive"].includes(u.role));
  const leads = opps ?? [];

  const contactName = (id?: number | null) => {
    if (!id) return null;
    const c = (contacts ?? []).find(c => c.id === id);
    return c ? `${c.firstName} ${c.lastName ?? ""}`.trim() : null;
  };
  const propertyAddress = (id?: number) => {
    if (!id) return "";
    const p = (properties ?? []).find(p => p.id === id);
    return p ? p.address : "";
  };
  const repName = (id?: number) => {
    const u = (users ?? []).find(u => u.id === id);
    return u?.name ?? "";
  };

  const activeStages = STAGES.slice(0, 4);
  const closedStages = STAGES.slice(4);

  function handleCreate() {
    if (!newForm.leadId || !newForm.propertyId || !newForm.ownerId) {
      toast({ title: "Lead, Property, and Owner are required", variant: "destructive" });
      return;
    }
    createOpp.mutate({
      leadId: Number(newForm.leadId),
      propertyId: Number(newForm.propertyId),
      contactId: newForm.contactId ? Number(newForm.contactId) : null,
      ownerId: Number(newForm.ownerId),
      division: newForm.division,
      stage: newForm.stage,
      value: newForm.value ? Number(newForm.value) : null,
      probability: Number(newForm.probability),
      notes: newForm.notes || null,
    });
  }

  const allContacts = (contacts ?? []);

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold font-display">Pipeline</h1>
          <p className="text-sm text-muted-foreground">Opportunity tracking — CRM Layer</p>
        </div>
        <Button onClick={() => setShowNewDialog(true)} data-testid="btn-new-opportunity">
          <Plus size={14} className="mr-1.5" /> New Opportunity
        </Button>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Pipeline Value", value: fmt$(stats?.totalPipelineValue), icon: DollarSign, color: "text-blue-500" },
          { label: "Active Opps", value: stats?.totalOpportunities != null ? String(stats.totalOpportunities - (stats.closedWonCount ?? 0) - (stats.closedLostCount ?? 0)) : "—", icon: GitBranch, color: "text-amber-500" },
          { label: "Closed Won", value: fmt$(stats?.closedWonValue), icon: CheckCircle, color: "text-green-500" },
          { label: "Win Rate", value: stats?.winRate != null ? `${stats.winRate}%` : "—", icon: TrendingUp, color: "text-purple-500" },
        ].map(s => (
          <div key={s.label} className="bg-card rounded-lg border p-3">
            <div className="flex items-center gap-2 mb-1">
              <s.icon size={14} className={s.color} />
              <span className="text-xs text-muted-foreground">{s.label}</span>
            </div>
            <div className="text-xl font-bold">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Views */}
      <Tabs defaultValue="kanban">
        <TabsList>
          <TabsTrigger value="kanban" data-testid="tab-kanban"><LayoutGrid size={13} className="mr-1.5" />Kanban</TabsTrigger>
          <TabsTrigger value="list" data-testid="tab-list"><List size={13} className="mr-1.5" />List</TabsTrigger>
        </TabsList>

        {/* Kanban */}
        <TabsContent value="kanban">
          {oppsLoading ? (
            <div className="flex gap-3 mt-3">
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-64 w-56 flex-shrink-0" />)}
            </div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div className="flex gap-3 mt-3 min-w-[900px]">
                {/* Active stages */}
                {activeStages.map(st => {
                  const colOpps = leads.filter(o => o.stage === st.key);
                  const colValue = colOpps.reduce((s, o) => s + (o.value ?? 0), 0);
                  return (
                    <div key={st.key} className="flex-1 min-w-[200px]" data-testid={`kanban-col-${st.key}`}>
                      <div className={`h-1.5 rounded-t-lg mb-2 ${st.color}`} />
                      <div className="bg-card border rounded-lg p-2">
                        <div className="flex items-center justify-between mb-2 px-1">
                          <span className="text-xs font-semibold">{st.label}</span>
                          <span className="text-xs text-muted-foreground">{colOpps.length} · {fmt$(colValue)}</span>
                        </div>
                        <div className="space-y-2">
                          {colOpps.length === 0 && (
                            <div className="text-xs text-muted-foreground text-center py-4 opacity-50">No opportunities</div>
                          )}
                          {colOpps.map(o => {
                            const name = contactName(o.contactId) ?? propertyAddress(o.propertyId);
                            const days = daysSince(o.updatedAt);
                            const rep = repName(o.ownerId);
                            return (
                              <div key={o.id} className="bg-background dark:bg-card border rounded-md p-2.5 text-xs" data-testid={`opp-card-${o.id}`}>
                                <div className="font-medium text-sm mb-1 truncate">{name}</div>
                                <div className="text-muted-foreground truncate mb-1.5">{propertyAddress(o.propertyId)}</div>
                                <div className="flex items-center gap-1 flex-wrap mb-1.5">
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${divisionBadgeClass(o.division)}`}>
                                    {divisionLabel(o.division)}
                                  </span>
                                  <span className="font-semibold text-green-600 dark:text-green-400">{fmt$(o.value)}</span>
                                </div>
                                <div className="flex items-center justify-between mt-1.5">
                                  <div className="flex items-center gap-1.5">
                                    <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-[9px] font-bold">
                                      {initials(rep)}
                                    </div>
                                    <span className="text-[10px] text-muted-foreground">{o.probability}%</span>
                                  </div>
                                  {days !== null && <span className="text-[10px] text-muted-foreground">{days}d ago</span>}
                                </div>
                                {/* Stage move dropdown */}
                                <div className="mt-2">
                                  <Select
                                    value={o.stage}
                                    onValueChange={val => patchOpp.mutate({ id: o.id, stage: val })}
                                    data-testid={`stage-select-${o.id}`}
                                  >
                                    <SelectTrigger className="h-6 text-[10px] px-1.5">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {STAGES.map(s => (
                                        <SelectItem key={s.key} value={s.key} className="text-xs">{s.label}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {/* Closed column (combined) */}
                <div className="flex-1 min-w-[200px]">
                  <div className="h-1.5 rounded-t-lg mb-2 bg-gray-400 dark:bg-gray-600" />
                  <div className="bg-card border rounded-lg p-2">
                    <div className="flex items-center justify-between mb-2 px-1">
                      <span className="text-xs font-semibold">Closed</span>
                      <span className="text-xs text-muted-foreground">
                        {leads.filter(o => o.stage === "closed_won" || o.stage === "closed_lost").length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {leads.filter(o => o.stage === "closed_won" || o.stage === "closed_lost").map(o => {
                        const name = contactName(o.contactId) ?? propertyAddress(o.propertyId);
                        return (
                          <div key={o.id} className="bg-background dark:bg-card border rounded-md p-2.5 text-xs" data-testid={`opp-card-closed-${o.id}`}>
                            <div className="font-medium truncate">{name}</div>
                            <div className="flex items-center gap-1 mt-1 flex-wrap">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${stageChipClass(o.stage)}`}>
                                {o.stage === "closed_won" ? "Won" : "Lost"}
                              </span>
                              <span className="text-muted-foreground">{fmt$(o.value)}</span>
                            </div>
                            {o.stage === "closed_lost" && o.lostReason && (
                              <div className="text-[10px] text-muted-foreground mt-0.5">Reason: {o.lostReason}</div>
                            )}
                          </div>
                        );
                      })}
                      {leads.filter(o => o.stage === "closed_won" || o.stage === "closed_lost").length === 0 && (
                        <div className="text-xs text-muted-foreground text-center py-4 opacity-50">No closed deals</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* List */}
        <TabsContent value="list">
          <div className="mt-3 bg-card border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <th className="px-3 py-2 text-left font-medium">Property</th>
                  <th className="px-3 py-2 text-left font-medium">Homeowner</th>
                  <th className="px-3 py-2 text-left font-medium">Division</th>
                  <th className="px-3 py-2 text-left font-medium">Stage</th>
                  <th className="px-3 py-2 text-left font-medium">Value</th>
                  <th className="px-3 py-2 text-left font-medium">Prob.</th>
                  <th className="px-3 py-2 text-left font-medium">Owner</th>
                  <th className="px-3 py-2 text-left font-medium">Updated</th>
                  <th className="px-3 py-2 text-left font-medium">Move</th>
                </tr>
              </thead>
              <tbody>
                {oppsLoading ? (
                  [...Array(5)].map((_, i) => (
                    <tr key={i} className="border-b">
                      {[...Array(9)].map((_, j) => <td key={j} className="px-3 py-2"><Skeleton className="h-4 w-16" /></td>)}
                    </tr>
                  ))
                ) : leads.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-10 text-center text-muted-foreground text-sm">
                      No opportunities yet.
                    </td>
                  </tr>
                ) : (
                  leads.map(o => (
                    <tr key={o.id} className="border-b hover:bg-muted/30 transition-colors" data-testid={`opp-row-${o.id}`}>
                      <td className="px-3 py-2 font-medium">{propertyAddress(o.propertyId)}</td>
                      <td className="px-3 py-2 text-muted-foreground">{contactName(o.contactId) ?? "—"}</td>
                      <td className="px-3 py-2">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${divisionBadgeClass(o.division)}`}>
                          {divisionLabel(o.division)}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${stageChipClass(o.stage)}`}>
                          {STAGES.find(s => s.key === o.stage)?.label ?? o.stage}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-medium text-green-600 dark:text-green-400">{fmt$(o.value)}</td>
                      <td className="px-3 py-2 text-muted-foreground">{o.probability}%</td>
                      <td className="px-3 py-2">{repName(o.ownerId)}</td>
                      <td className="px-3 py-2 text-muted-foreground text-xs">{o.updatedAt?.slice(0, 10) ?? "—"}</td>
                      <td className="px-3 py-2">
                        <Select
                          value={o.stage}
                          onValueChange={val => patchOpp.mutate({ id: o.id, stage: val })}
                        >
                          <SelectTrigger className="h-6 text-xs w-28">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STAGES.map(s => <SelectItem key={s.key} value={s.key} className="text-xs">{s.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      {/* New Opportunity Dialog */}
      <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Opportunity</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Lead ID *</Label>
                <Input className="mt-1" value={newForm.leadId} onChange={e => setNewForm(f => ({ ...f, leadId: e.target.value }))} placeholder="e.g. 1" data-testid="input-lead-id" />
              </div>
              <div>
                <Label className="text-xs">Property ID *</Label>
                <Input className="mt-1" value={newForm.propertyId} onChange={e => setNewForm(f => ({ ...f, propertyId: e.target.value }))} placeholder="e.g. 1" data-testid="input-property-id" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Sales Rep (Owner) *</Label>
              <Select value={newForm.ownerId} onValueChange={v => setNewForm(f => ({ ...f, ownerId: v }))}>
                <SelectTrigger className="mt-1" data-testid="select-owner">
                  <SelectValue placeholder="Select rep" />
                </SelectTrigger>
                <SelectContent>
                  {salesReps.map(u => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Division</Label>
                <Select value={newForm.division} onValueChange={v => setNewForm(f => ({ ...f, division: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DIVISIONS.map(d => <SelectItem key={d} value={d}>{divisionLabel(d)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Stage</Label>
                <Select value={newForm.stage} onValueChange={v => setNewForm(f => ({ ...f, stage: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STAGES.map(s => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Est. Value ($)</Label>
                <Input className="mt-1" type="number" value={newForm.value} onChange={e => setNewForm(f => ({ ...f, value: e.target.value }))} placeholder="e.g. 15000" data-testid="input-value" />
              </div>
              <div>
                <Label className="text-xs">Probability (%)</Label>
                <Input className="mt-1" type="number" value={newForm.probability} onChange={e => setNewForm(f => ({ ...f, probability: e.target.value }))} placeholder="50" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Notes</Label>
              <Textarea className="mt-1" value={newForm.notes} onChange={e => setNewForm(f => ({ ...f, notes: e.target.value }))} rows={3} placeholder="Scope, conditions, etc." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewDialog(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={createOpp.isPending} data-testid="btn-create-opportunity">
              {createOpp.isPending ? "Creating..." : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
