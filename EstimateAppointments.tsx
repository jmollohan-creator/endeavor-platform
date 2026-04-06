import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import {
  ClipboardCheck, CheckCircle, Clock, XCircle, AlertCircle, Plus,
  Phone, Mail, User, Home, Calendar, Star, Shield, UserCheck
} from "lucide-react";

interface EstimateAppointment {
  id: number;
  repId: number;
  blockAssignmentId?: number | null;
  blockId?: number | null;
  address: string;
  city: string;
  state: string;
  zip?: string | null;
  ownerFirstName: string;
  ownerLastName: string;
  ownerPhone: string;
  ownerEmail?: string | null;
  spouseFirstName?: string | null;
  spouseLastName?: string | null;
  spousePhone?: string | null;
  bothPresent: number;
  productInterest: string;
  preferredDate?: string | null;
  preferredTime?: string | null;
  alternateTime?: string | null;
  assessorOwnerName?: string | null;
  autoPopulated: number;
  status: string;
  assignedSalesRepId?: number | null;
  notes?: string | null;
  homeConditionNotes?: string | null;
  createdAt: string;
}

interface Block { id: number; name: string; }
interface User { id: number; name: string; role: string; }

const PRODUCT_COLORS: Record<string, string> = {
  roofing: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  siding: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  windows_doors: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  doors: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
  multi: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  confirmed: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  completed: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
  no_show: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
};

const STATUS_ICONS: Record<string, React.ElementType> = {
  pending: Clock,
  confirmed: CheckCircle,
  completed: Star,
  cancelled: XCircle,
  no_show: AlertCircle,
};

export default function EstimateAppointments() {
  const { toast } = useToast();
  const { user } = useAuth();

  const [statusFilter, setStatusFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [showAssignDialog, setShowAssignDialog] = useState<number | null>(null);
  const [assignRepId, setAssignRepId] = useState("");

  // New estimate form
  const [form, setForm] = useState({
    address: "", city: "Denver", zip: "",
    ownerFirstName: "", ownerLastName: "", ownerPhone: "", ownerEmail: "",
    spouseFirstName: "", spouseLastName: "",
    bothPresent: true,
    productInterest: "roofing",
    preferredDate: "", preferredTime: "morning",
    notes: "", homeConditionNotes: "",
  });

  const { data: appointments = [], isLoading } = useQuery<EstimateAppointment[]>({
    queryKey: ["/api/estimate-appointments"],
    queryFn: () => apiRequest("GET", "/api/estimate-appointments").then(r => r.json()),
  });

  const { data: blocks = [] } = useQuery<Block[]>({
    queryKey: ["/api/blocks"],
    queryFn: () => apiRequest("GET", "/api/blocks").then(r => r.json()),
  });

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) =>
      apiRequest("PATCH", `/api/estimate-appointments/${id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/estimate-appointments"] });
      toast({ title: "Appointment updated" });
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: any) =>
      apiRequest("POST", "/api/estimate-appointments", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/estimate-appointments"] });
      setShowNewDialog(false);
      toast({ title: "Estimate appointment created" });
    },
  });

  const filtered = appointments.filter(a => {
    if (statusFilter !== "all" && a.status !== statusFilter) return false;
    if (productFilter !== "all" && a.productInterest !== productFilter) return false;
    return true;
  });

  // Stats
  const total = appointments.length;
  const confirmed = appointments.filter(a => a.status === "confirmed").length;
  const pending = appointments.filter(a => a.status === "pending").length;
  const today = new Date().toISOString().slice(0, 10);
  const todayAppts = appointments.filter(a => a.preferredDate === today).length;
  const completionRate = total > 0
    ? Math.round((appointments.filter(a => a.status === "completed").length / total) * 100)
    : 0;

  function getRepName(id?: number | null) {
    if (!id) return "—";
    return users.find(u => u.id === id)?.name ?? `Rep #${id}`;
  }

  function getBlockName(id?: number | null) {
    if (!id) return null;
    return blocks.find(b => b.id === id)?.name ?? `Block #${id}`;
  }

  function handleCreate() {
    createMutation.mutate({
      repId: user?.id ?? 1,
      address: form.address,
      city: form.city,
      zip: form.zip || null,
      ownerFirstName: form.ownerFirstName,
      ownerLastName: form.ownerLastName,
      ownerPhone: form.ownerPhone,
      ownerEmail: form.ownerEmail || null,
      spouseFirstName: form.spouseFirstName || null,
      spouseLastName: form.spouseLastName || null,
      bothPresent: form.bothPresent ? 1 : 0,
      productInterest: form.productInterest,
      preferredDate: form.preferredDate || null,
      preferredTime: form.preferredTime || null,
      notes: form.notes || null,
      homeConditionNotes: form.homeConditionNotes || null,
      status: "pending",
      autoPopulated: 0,
    });
  }

  const managerReps = users.filter(u => ["admin", "marketing_manager", "team_lead"].includes(u.role));

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Estimate Appointments</h1>
          <p className="text-sm text-muted-foreground">All homeowner estimate appointments set in the field</p>
        </div>
        <Button onClick={() => setShowNewDialog(true)}>
          <Plus className="h-4 w-4 mr-2" /> New Estimate
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: "Total", value: total, color: "text-zinc-500" },
          { label: "Confirmed", value: confirmed, color: "text-blue-500" },
          { label: "Pending", value: pending, color: "text-amber-500" },
          { label: "Today", value: todayAppts, color: "text-green-500" },
          { label: "Completion Rate", value: `${completionRate}%`, color: "text-purple-500" },
        ].map(s => (
          <div key={s.label} className="bg-card border rounded-lg p-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="confirmed">Confirmed</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
            <SelectItem value="no_show">No Show</SelectItem>
          </SelectContent>
        </Select>
        <Select value={productFilter} onValueChange={setProductFilter}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Product" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Products</SelectItem>
            <SelectItem value="roofing">Roofing</SelectItem>
            <SelectItem value="siding">Siding</SelectItem>
            <SelectItem value="windows_doors">Windows/Doors</SelectItem>
            <SelectItem value="doors">Doors</SelectItem>
            <SelectItem value="multi">Multi</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Card list */}
      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-card border rounded-lg p-4 animate-pulse h-36" />
          ))}
        </div>
      )}

      {!isLoading && filtered.length === 0 && (
        <div className="bg-card border rounded-lg p-12 text-center text-muted-foreground">
          <ClipboardCheck className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No estimate appointments found</p>
          <p className="text-sm">Adjust filters or create a new estimate</p>
        </div>
      )}

      <div className="space-y-3">
        {filtered.map(appt => {
          const StatusIcon = STATUS_ICONS[appt.status] ?? Clock;
          const blockName = getBlockName(appt.blockId);
          return (
            <div key={appt.id} className="bg-card border rounded-lg p-4 space-y-3">
              <div className="flex items-start justify-between flex-wrap gap-2">
                {/* Left: address + owner */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm">{appt.address}, {appt.city}</p>
                    <Badge className={PRODUCT_COLORS[appt.productInterest] ?? PRODUCT_COLORS.roofing} variant="secondary">
                      {appt.productInterest.replace("_", "/")}
                    </Badge>
                    {appt.autoPopulated === 1 && (
                      <Badge variant="secondary" className="bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300 text-xs">
                        <Shield className="h-3 w-3 mr-1" />Assessor Data
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-4 mt-1 flex-wrap">
                    <span className="text-sm font-medium">
                      {appt.ownerFirstName} {appt.ownerLastName}
                      {appt.spouseFirstName && ` + ${appt.spouseFirstName}`}
                    </span>
                    {appt.bothPresent === 1 ? (
                      <span className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                        <UserCheck className="h-3 w-3" /> Both present
                      </span>
                    ) : (
                      <span className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                        <User className="h-3 w-3" /> One owner
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                    <span className="flex items-center gap-1">
                      <Phone className="h-3 w-3" /> {appt.ownerPhone}
                    </span>
                    {appt.ownerEmail && (
                      <span className="flex items-center gap-1">
                        <Mail className="h-3 w-3" /> {appt.ownerEmail}
                      </span>
                    )}
                    {appt.preferredDate && (
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> {appt.preferredDate}
                        {appt.preferredTime && ` · ${appt.preferredTime}`}
                      </span>
                    )}
                  </div>

                  {appt.homeConditionNotes && (
                    <p className="text-xs text-muted-foreground italic mt-1">{appt.homeConditionNotes}</p>
                  )}

                  <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                    <User className="h-3 w-3" />
                    <span>Set by {getRepName(appt.repId)}</span>
                    {blockName && <><span>·</span><span>{blockName}</span></>}
                  </div>
                </div>

                {/* Right: status + actions */}
                <div className="flex flex-col gap-2 items-end">
                  <Badge className={STATUS_COLORS[appt.status] ?? STATUS_COLORS.pending} variant="secondary">
                    <StatusIcon className="h-3 w-3 mr-1" />
                    {appt.status.replace("_", " ")}
                  </Badge>

                  <div className="flex gap-1 flex-wrap justify-end">
                    {appt.status === "pending" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => updateMutation.mutate({ id: appt.id, data: { status: "confirmed" } })}
                      >
                        Confirm
                      </Button>
                    )}
                    {appt.status === "confirmed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs text-green-700"
                        onClick={() => updateMutation.mutate({ id: appt.id, data: { status: "completed" } })}
                      >
                        Mark Complete
                      </Button>
                    )}
                    {!["cancelled", "completed"].includes(appt.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs text-red-600"
                        onClick={() => updateMutation.mutate({ id: appt.id, data: { status: "cancelled" } })}
                      >
                        Cancel
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => { setShowAssignDialog(appt.id); setAssignRepId(""); }}
                    >
                      Assign Rep
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Assign Sales Rep Dialog */}
      <Dialog open={showAssignDialog !== null} onOpenChange={() => setShowAssignDialog(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Assign Sales Representative</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <Select value={assignRepId} onValueChange={setAssignRepId}>
              <SelectTrigger>
                <SelectValue placeholder="Select rep" />
              </SelectTrigger>
              <SelectContent>
                {managerReps.map(r => (
                  <SelectItem key={r.id} value={String(r.id)}>{r.name} ({r.role})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAssignDialog(null)}>Cancel</Button>
            <Button
              disabled={!assignRepId}
              onClick={() => {
                if (showAssignDialog !== null) {
                  updateMutation.mutate({
                    id: showAssignDialog,
                    data: { assignedSalesRepId: Number(assignRepId) }
                  });
                  setShowAssignDialog(null);
                }
              }}
            >
              Assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Estimate Dialog */}
      <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New Estimate Appointment</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-sm font-medium mb-1 block">Address *</label>
                <Input placeholder="1234 Oak St" value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">City</label>
                <Input value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">ZIP</label>
                <Input placeholder="80220" value={form.zip} onChange={e => setForm(f => ({ ...f, zip: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Owner First Name *</label>
                <Input value={form.ownerFirstName} onChange={e => setForm(f => ({ ...f, ownerFirstName: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Owner Last Name *</label>
                <Input value={form.ownerLastName} onChange={e => setForm(f => ({ ...f, ownerLastName: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Phone *</label>
                <Input type="tel" placeholder="720-555-0000" value={form.ownerPhone} onChange={e => setForm(f => ({ ...f, ownerPhone: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Email</label>
                <Input type="email" value={form.ownerEmail} onChange={e => setForm(f => ({ ...f, ownerEmail: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Spouse First Name</label>
                <Input value={form.spouseFirstName} onChange={e => setForm(f => ({ ...f, spouseFirstName: e.target.value }))} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Spouse Last Name</label>
                <Input value={form.spouseLastName} onChange={e => setForm(f => ({ ...f, spouseLastName: e.target.value }))} />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium mb-1 block">Product Interest</label>
              <Select value={form.productInterest} onValueChange={v => setForm(f => ({ ...f, productInterest: v }))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="roofing">Roofing</SelectItem>
                  <SelectItem value="siding">Siding</SelectItem>
                  <SelectItem value="windows_doors">Windows / Doors</SelectItem>
                  <SelectItem value="doors">Doors Only</SelectItem>
                  <SelectItem value="multi">Multiple Products</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium mb-1 block">Preferred Date</label>
                <input type="date" value={form.preferredDate} onChange={e => setForm(f => ({ ...f, preferredDate: e.target.value }))} className="w-full border rounded px-3 py-2 text-sm bg-background" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Preferred Time</label>
                <Select value={form.preferredTime} onValueChange={v => setForm(f => ({ ...f, preferredTime: v }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="morning">Morning (8–12)</SelectItem>
                    <SelectItem value="afternoon">Afternoon (12–5)</SelectItem>
                    <SelectItem value="evening">Evening (5–8)</SelectItem>
                    <SelectItem value="flexible">Flexible</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.bothPresent} onChange={e => setForm(f => ({ ...f, bothPresent: e.target.checked }))} className="w-4 h-4" />
                <span className="text-sm font-medium">Both homeowners will be present</span>
              </label>
            </div>

            <div>
              <label className="text-sm font-medium mb-1 block">Home Condition Notes</label>
              <Textarea rows={2} placeholder="Visible damage, roof age estimate, anything notable..." value={form.homeConditionNotes} onChange={e => setForm(f => ({ ...f, homeConditionNotes: e.target.value }))} />
            </div>

            <div>
              <label className="text-sm font-medium mb-1 block">Notes</label>
              <Textarea rows={2} placeholder="Any additional notes..." value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewDialog(false)}>Cancel</Button>
            <Button
              onClick={handleCreate}
              disabled={!form.address || !form.ownerFirstName || !form.ownerLastName || !form.ownerPhone || createMutation.isPending}
            >
              Set Estimate Appointment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
