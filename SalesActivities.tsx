import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Phone, Mail, MessageSquare, MapPin, FileText, CheckSquare, StickyNote,
  Plus, Activity, CheckCircle, Clock, Calendar
} from "lucide-react";
import type { SalesActivity, User, Opportunity } from "@shared/schema";

const TYPE_ICONS: Record<string, React.ReactNode> = {
  call: <Phone size={14} />,
  email: <Mail size={14} />,
  text: <MessageSquare size={14} />,
  site_visit: <MapPin size={14} />,
  inspection: <CheckSquare size={14} />,
  proposal_sent: <FileText size={14} />,
  follow_up: <Calendar size={14} />,
  note: <StickyNote size={14} />,
};

const OUTCOME_STYLES: Record<string, string> = {
  connected: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  voicemail: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  no_answer: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  meeting_set: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  proposal_sent: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
  interested: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  not_interested: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
};

const TYPES = ["call", "email", "text", "site_visit", "inspection", "proposal_sent", "follow_up", "note"];
const OUTCOMES = ["connected", "voicemail", "no_answer", "meeting_set", "proposal_sent", "interested", "not_interested"];

export default function SalesActivities() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [filterType, setFilterType] = useState("all");
  const [filterRep, setFilterRep] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [showDialog, setShowDialog] = useState(false);
  const [form, setForm] = useState({
    type: "call", subject: "", body: "", outcome: "", durationMinutes: "",
    repId: "", opportunityId: "",
  });

  const { data: activities, isLoading } = useQuery<SalesActivity[]>({ queryKey: ["/api/sales-activities"] });
  const { data: users } = useQuery<User[]>({ queryKey: ["/api/users"] });
  const { data: opportunities } = useQuery<Opportunity[]>({ queryKey: ["/api/opportunities"] });

  const toggleComplete = useMutation({
    mutationFn: ({ id, isCompleted }: { id: number; isCompleted: number }) =>
      apiRequest("PATCH", `/api/sales-activities/${id}`, { isCompleted }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/sales-activities"] }),
    onError: () => toast({ title: "Error updating activity", variant: "destructive" }),
  });

  const createActivity = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/sales-activities", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/sales-activities"] });
      setShowDialog(false);
      toast({ title: "Activity logged" });
    },
    onError: () => toast({ title: "Error logging activity", variant: "destructive" }),
  });

  const salesReps = (users ?? []).filter(u => ["sales_rep", "sales_manager", "executive"].includes(u.role));
  const repName = (id: number) => (users ?? []).find(u => u.id === id)?.name ?? `Rep ${id}`;

  const today = new Date().toISOString().slice(0, 10);
  const thisWeekStart = new Date();
  thisWeekStart.setDate(thisWeekStart.getDate() - 7);

  const all = activities ?? [];
  const completedToday = all.filter(a => a.isCompleted && a.completedAt?.startsWith(today)).length;
  const pendingTasks = all.filter(a => !a.isCompleted).length;
  const callsThisWeek = all.filter(a => a.type === "call" && a.createdAt >= thisWeekStart.toISOString()).length;

  const filtered = all.filter(a => {
    if (filterType !== "all" && a.type !== filterType) return false;
    if (filterRep !== "all" && a.repId !== Number(filterRep)) return false;
    if (filterStatus === "completed" && !a.isCompleted) return false;
    if (filterStatus === "pending" && a.isCompleted) return false;
    return true;
  });

  function handleCreate() {
    if (!form.subject.trim() || !form.repId) {
      toast({ title: "Subject and Rep are required", variant: "destructive" });
      return;
    }
    createActivity.mutate({
      type: form.type,
      subject: form.subject.trim(),
      body: form.body.trim() || null,
      outcome: form.outcome || null,
      durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : null,
      repId: Number(form.repId),
      opportunityId: form.opportunityId ? Number(form.opportunityId) : null,
      isCompleted: 0,
    });
  }

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold font-display">Sales Activities</h1>
          <p className="text-sm text-muted-foreground">Activity log & task tracker</p>
        </div>
        <Button onClick={() => setShowDialog(true)} data-testid="btn-log-activity">
          <Plus size={14} className="mr-1.5" /> Log Activity
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Activities", value: all.length, icon: Activity, color: "text-blue-500" },
          { label: "Completed Today", value: completedToday, icon: CheckCircle, color: "text-green-500" },
          { label: "Pending Tasks", value: pendingTasks, icon: Clock, color: "text-amber-500" },
          { label: "Calls This Week", value: callsThisWeek, icon: Phone, color: "text-purple-500" },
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

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="w-36" data-testid="filter-type">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {TYPES.map(t => <SelectItem key={t} value={t} className="capitalize">{t.replace(/_/g, " ")}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterRep} onValueChange={setFilterRep}>
          <SelectTrigger className="w-36" data-testid="filter-rep">
            <SelectValue placeholder="Rep" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Reps</SelectItem>
            {salesReps.map(u => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-36" data-testid="filter-status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Activity Feed */}
      <div className="space-y-2">
        {isLoading ? (
          [...Array(5)].map((_, i) => <Skeleton key={i} className="h-20" />)
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Activity size={40} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm">No activities match your filters.</p>
            <Button className="mt-4" onClick={() => setShowDialog(true)}>Log First Activity</Button>
          </div>
        ) : (
          filtered.map(a => {
            const isComplete = !!a.isCompleted;
            return (
              <div
                key={a.id}
                className={`bg-card border rounded-lg p-3 flex gap-3 items-start transition-opacity ${isComplete ? "opacity-60" : ""}`}
                data-testid={`activity-item-${a.id}`}
              >
                {/* Type icon */}
                <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${isComplete ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>
                  {TYPE_ICONS[a.type] ?? <Activity size={14} />}
                </div>

                <div className="flex-1 min-w-0">
                  <div className={`font-medium text-sm ${isComplete ? "line-through text-muted-foreground" : ""}`}>
                    {a.subject}
                  </div>
                  {a.body && (
                    <div className="text-xs text-muted-foreground mt-0.5 truncate">{a.body}</div>
                  )}
                  <div className="flex items-center flex-wrap gap-2 mt-1.5">
                    {/* Outcome chip */}
                    {a.outcome && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${OUTCOME_STYLES[a.outcome] ?? "bg-gray-100 text-gray-700"}`}>
                        {a.outcome.replace(/_/g, " ")}
                      </span>
                    )}
                    {/* Type badge */}
                    <span className="text-[10px] text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded capitalize">
                      {a.type.replace(/_/g, " ")}
                    </span>
                    {/* Duration */}
                    {a.durationMinutes ? (
                      <span className="text-[10px] text-muted-foreground">{a.durationMinutes}min</span>
                    ) : null}
                    {/* Opp link */}
                    {a.opportunityId && (
                      <span className="text-[10px] text-muted-foreground">Opp #{a.opportunityId}</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                  {/* Rep avatar */}
                  <div className="flex items-center gap-1.5">
                    <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-[10px] font-bold">
                      {repName(a.repId).split(" ").map(n => n[0]).join("").slice(0, 2)}
                    </div>
                    <span className="text-[10px] text-muted-foreground hidden sm:inline">{repName(a.repId).split(" ")[0]}</span>
                  </div>
                  {/* Timestamp */}
                  <span className="text-[10px] text-muted-foreground">{a.createdAt.slice(0, 10)}</span>
                  {/* Complete toggle */}
                  <button
                    className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${isComplete ? "border-green-400 text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20" : "border-border text-muted-foreground hover:border-green-400 hover:text-green-600"}`}
                    onClick={() => toggleComplete.mutate({ id: a.id, isCompleted: isComplete ? 0 : 1 })}
                    data-testid={`toggle-complete-${a.id}`}
                  >
                    {isComplete ? "Done" : "Mark done"}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Log Activity Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Log Activity</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Type *</Label>
                <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TYPES.map(t => <SelectItem key={t} value={t} className="capitalize">{t.replace(/_/g, " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Outcome</Label>
                <Select value={form.outcome} onValueChange={v => setForm(f => ({ ...f, outcome: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Select outcome" /></SelectTrigger>
                  <SelectContent>
                    {OUTCOMES.map(o => <SelectItem key={o} value={o} className="capitalize">{o.replace(/_/g, " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs">Subject *</Label>
              <Input className="mt-1" value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} placeholder="e.g. Follow-up call" data-testid="input-activity-subject" />
            </div>
            <div>
              <Label className="text-xs">Notes / Body</Label>
              <Textarea className="mt-1" value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))} rows={3} placeholder="What happened?" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Rep *</Label>
                <Select value={form.repId} onValueChange={v => setForm(f => ({ ...f, repId: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Select rep" /></SelectTrigger>
                  <SelectContent>
                    {salesReps.map(u => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Duration (min)</Label>
                <Input className="mt-1" type="number" value={form.durationMinutes} onChange={e => setForm(f => ({ ...f, durationMinutes: e.target.value }))} placeholder="e.g. 15" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Linked Opportunity</Label>
              <Select value={form.opportunityId} onValueChange={v => setForm(f => ({ ...f, opportunityId: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select opportunity (optional)" /></SelectTrigger>
                <SelectContent>
                  {(opportunities ?? []).map(o => (
                    <SelectItem key={o.id} value={String(o.id)}>#{o.id} — {o.division} / {o.stage}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={createActivity.isPending} data-testid="btn-save-activity">
              {createActivity.isPending ? "Saving..." : "Log Activity"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
