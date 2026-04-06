import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { CalendarDays, Clock, User, Home, Plus, CheckCircle, XCircle, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Appointment {
  id: number;
  leadId: number;
  propertyId: number;
  contactId: number | null;
  repId: number;
  salesRepId: number | null;
  scheduledAt: string;
  status: string;
  division: string;
  notes: string | null;
  createdAt: string;
}

const DIVISION_LABELS: Record<string, string> = {
  roofing: "Roofing", siding: "Siding",
  windows_doors: "Windows & Doors", multifamily: "Multi-Family",
};

const STATUS_CONFIG: Record<string, { label: string; cls: string }> = {
  scheduled:   { label: "Scheduled",   cls: "appt-scheduled" },
  confirmed:   { label: "Confirmed",   cls: "appt-confirmed" },
  completed:   { label: "Completed",   cls: "appt-completed" },
  cancelled:   { label: "Cancelled",   cls: "appt-cancelled" },
  no_show:     { label: "No Show",     cls: "appt-no_show" },
  rescheduled: { label: "Rescheduled", cls: "appt-rescheduled" },
};

function groupByDate(appointments: Appointment[]) {
  const groups: Record<string, Appointment[]> = {};
  appointments.forEach(a => {
    const date = new Date(a.scheduledAt).toLocaleDateString("en-US", {
      weekday: "long", month: "short", day: "numeric"
    });
    if (!groups[date]) groups[date] = [];
    groups[date].push(a);
  });
  return groups;
}

export default function Appointments() {
  const { toast } = useToast();
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showAdd, setShowAdd] = useState(false);

  const { data: appointments = [], isLoading } = useQuery<Appointment[]>({
    queryKey: ["/api/appointments"],
    queryFn: () => apiRequest("GET", "/api/appointments").then(r => r.json()),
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

  const { data: leads = [] } = useQuery<any[]>({
    queryKey: ["/api/leads"],
    queryFn: () => apiRequest("GET", "/api/leads").then(r => r.json()),
  });

  const form = useForm({
    defaultValues: {
      leadId: "", propertyId: "", repId: "", salesRepId: "",
      scheduledAt: "", division: "roofing", status: "scheduled", notes: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/appointments", {
      ...data,
      leadId: Number(data.leadId),
      propertyId: Number(data.propertyId),
      repId: Number(data.repId),
      salesRepId: data.salesRepId ? Number(data.salesRepId) : null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/appointments"] });
      setShowAdd(false);
      form.reset();
      toast({ title: "Appointment created" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) =>
      apiRequest("PATCH", `/api/appointments/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/appointments"] });
      toast({ title: "Appointment updated" });
    },
  });

  const filtered = appointments.filter(a => {
    if (divisionFilter !== "all" && a.division !== divisionFilter) return false;
    if (statusFilter !== "all" && a.status !== statusFilter) return false;
    return true;
  });

  const grouped = groupByDate(filtered);

  const summaryStats = {
    total: appointments.length,
    confirmed: appointments.filter(a => a.status === "confirmed").length,
    scheduled: appointments.filter(a => a.status === "scheduled").length,
    noShow: appointments.filter(a => a.status === "no_show").length,
    completed: appointments.filter(a => a.status === "completed").length,
  };

  const showRate = summaryStats.completed + summaryStats.noShow > 0
    ? Math.round((summaryStats.completed / (summaryStats.completed + summaryStats.noShow)) * 100)
    : null;

  return (
    <div className="p-6 space-y-5 max-w-[1100px] mx-auto">
      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Total",     value: summaryStats.total,     color: "" },
          { label: "Scheduled", value: summaryStats.scheduled, color: "text-blue-600 dark:text-blue-400" },
          { label: "Confirmed", value: summaryStats.confirmed, color: "text-green-600 dark:text-green-400" },
          { label: "No Show",   value: summaryStats.noShow,    color: "text-orange-600 dark:text-orange-400" },
          { label: "Show Rate", value: showRate !== null ? `${showRate}%` : "—", color: "text-primary" },
        ].map(s => (
          <div key={s.label} className="bg-card rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">{s.label}</div>
            <div className={`text-xl font-bold tabular font-display ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <div className="flex flex-wrap gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-32 text-xs" data-testid="appt-status-filter">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              {Object.entries(STATUS_CONFIG).map(([v, { label }]) => (
                <SelectItem key={v} value={v}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={divisionFilter} onValueChange={setDivisionFilter}>
            <SelectTrigger className="h-8 w-40 text-xs">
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
        <Button size="sm" className="h-8 gap-1 text-xs" onClick={() => setShowAdd(true)} data-testid="add-appt-btn">
          <Plus size={13} />
          New Appointment
        </Button>
      </div>

      {/* Calendar-style grouped list */}
      {isLoading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => <div key={i} className="h-40 skeleton rounded-lg" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-center">
          <CalendarDays size={32} className="text-muted-foreground mb-3" />
          <p className="font-medium">No appointments found</p>
          <p className="text-sm text-muted-foreground mt-1">Adjust filters or create a new appointment.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([date, appts]) => (
            <div key={date}>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{date}</span>
                <span className="text-xs bg-muted px-1.5 py-0.5 rounded-full tabular">{appts.length}</span>
              </div>
              <div className="grid gap-2">
                {appts.map(a => {
                  const prop = properties.find((p: any) => p.id === a.propertyId) as any;
                  const canvasser = users.find((u: any) => u.id === a.repId) as any;
                  const salesRep = users.find((u: any) => u.id === a.salesRepId) as any;
                  const sc = STATUS_CONFIG[a.status] || STATUS_CONFIG.scheduled;
                  return (
                    <div key={a.id} className="bg-card border rounded-lg p-4" data-testid={`appt-card-${a.id}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="text-center flex-shrink-0">
                            <div className="text-lg font-bold tabular leading-none">
                              {new Date(a.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {new Date(a.scheduledAt).toLocaleDateString([], { weekday: "short" })}
                            </div>
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-semibold text-sm">{prop?.address || `Property #${a.propertyId}`}</p>
                              <span className={`${sc.cls} px-2 py-0.5 rounded-full text-xs font-medium`}>{sc.label}</span>
                              <Badge variant="outline" className="text-xs">{DIVISION_LABELS[a.division]}</Badge>
                            </div>
                            <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <User size={10} />
                                Set by: {canvasser?.name || `Rep #${a.repId}`}
                              </span>
                              {salesRep && (
                                <span className="flex items-center gap-1">
                                  <User size={10} />
                                  Sales: {salesRep.name}
                                </span>
                              )}
                            </div>
                            {a.notes && <p className="text-xs text-muted-foreground mt-1">{a.notes}</p>}
                          </div>
                        </div>

                        <div className="flex gap-1.5 flex-shrink-0">
                          {a.status === "scheduled" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 text-green-700 border-green-300 hover:bg-green-50 dark:text-green-400 dark:border-green-700"
                              onClick={() => updateMutation.mutate({ id: a.id, data: { status: "confirmed" } })}
                              data-testid={`confirm-appt-${a.id}`}
                            >
                              <CheckCircle size={11} />
                              Confirm
                            </Button>
                          )}
                          {(a.status === "scheduled" || a.status === "confirmed") && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 text-green-600"
                              onClick={() => updateMutation.mutate({ id: a.id, data: { status: "completed" } })}
                              data-testid={`complete-appt-${a.id}`}
                            >
                              <CheckCircle size={11} />
                              Complete
                            </Button>
                          )}
                          {(a.status === "scheduled" || a.status === "confirmed") && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs gap-1 text-orange-600 border-orange-300"
                                onClick={() => updateMutation.mutate({ id: a.id, data: { status: "no_show" } })}
                                data-testid={`noshow-appt-${a.id}`}
                              >
                                No Show
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs text-red-600 border-red-300"
                                onClick={() => updateMutation.mutate({ id: a.id, data: { status: "cancelled" } })}
                                data-testid={`cancel-appt-${a.id}`}
                              >
                                <XCircle size={11} />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Appointment Dialog */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Appointment</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(d => createMutation.mutate(d))} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="leadId" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Lead</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="h-8 text-xs" data-testid="appt-lead-select">
                        <SelectValue placeholder="Select lead..." />
                      </SelectTrigger>
                      <SelectContent>
                        {leads.map((l: any) => (
                          <SelectItem key={l.id} value={String(l.id)}>Lead #{l.id}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
                <FormField control={form.control} name="propertyId" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Property</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="h-8 text-xs" data-testid="appt-property-select">
                        <SelectValue placeholder="Property..." />
                      </SelectTrigger>
                      <SelectContent>
                        {properties.map((p: any) => (
                          <SelectItem key={p.id} value={String(p.id)}>{p.address}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
              </div>
              <FormField control={form.control} name="scheduledAt" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Date & Time</FormLabel>
                  <FormControl>
                    <Input {...field} type="datetime-local" className="h-8 text-xs" data-testid="appt-datetime" />
                  </FormControl>
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="repId" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Canvasser</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Select..." />
                      </SelectTrigger>
                      <SelectContent>
                        {users.filter((u: any) => u.role === "canvasser").map((u: any) => (
                          <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
                <FormField control={form.control} name="salesRepId" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Sales Rep</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Assign..." />
                      </SelectTrigger>
                      <SelectContent>
                        {users.filter((u: any) => u.role === "sales_rep").map((u: any) => (
                          <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
              </div>
              <FormField control={form.control} name="division" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Division</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="h-8 text-xs">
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
              <FormField control={form.control} name="notes" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Notes (optional)</FormLabel>
                  <FormControl>
                    <Textarea {...field} rows={2} className="text-xs resize-none" />
                  </FormControl>
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={createMutation.isPending} data-testid="create-appt-btn">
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
