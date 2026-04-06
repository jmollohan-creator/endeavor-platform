import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Clock, AlertOctagon, Bell, CheckCircle2, XCircle,
  RotateCcw, Phone, Calendar, Sun, Leaf, ArrowUpRight
} from "lucide-react";

interface FollowUp {
  id: number;
  leadId: number;
  propertyId: number;
  assignedRepId: number;
  type: string;
  reason: string;
  priority: string;
  dueAt: string;
  status: string;
  completedAt: string | null;
  notes: string | null;
  createdAt: string;
}

interface Property { id: number; address: string; city: string; }
interface User { id: number; name: string; }
interface Lead { id: number; propertyId: number; status: string; }

const PRIORITY_CONFIG: Record<string, { label: string; className: string }> = {
  urgent: { label: "Urgent", className: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" },
  high: { label: "High", className: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" },
  normal: { label: "Normal", className: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300" },
  low: { label: "Low", className: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400" },
};

const TYPE_CONFIG: Record<string, { label: string; icon: React.ElementType }> = {
  re_knock: { label: "Re-Knock", icon: RotateCcw },
  callback: { label: "Callback", icon: Phone },
  same_day: { label: "Same Day", icon: Clock },
  seasonal: { label: "Seasonal", icon: Leaf },
  escalation: { label: "Escalation", icon: ArrowUpRight },
};

function formatDue(dueAt: string) {
  const due = new Date(dueAt);
  const now = new Date();
  const overdue = due < now;
  const display = due.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return { display, overdue };
}

function FollowUpCard({ fu, property, rep, onComplete, onDismiss, isPending }: {
  fu: FollowUp;
  property?: Property;
  rep?: User;
  onComplete: () => void;
  onDismiss: () => void;
  isPending: boolean;
}) {
  const { display, overdue } = formatDue(fu.dueAt);
  const priority = PRIORITY_CONFIG[fu.priority] || PRIORITY_CONFIG.normal;
  const typeConf = TYPE_CONFIG[fu.type] || { label: fu.type, icon: Bell };
  const TypeIcon = typeConf.icon;

  return (
    <div
      className={`rounded-lg border bg-card p-4 space-y-2.5 ${fu.status === "completed" ? "opacity-60" : ""}`}
      data-testid={`followup-card-${fu.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${priority.className}`}>
            {fu.priority === "urgent" && <AlertOctagon size={10} />}
            {priority.label}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
            <TypeIcon size={11} />
            {typeConf.label}
          </span>
          {fu.status === "completed" && (
            <span className="inline-flex items-center gap-1 text-xs text-green-700 dark:text-green-400 bg-green-100 dark:bg-green-900/30 px-2 py-0.5 rounded-full">
              <CheckCircle2 size={10} /> Completed
            </span>
          )}
        </div>
        {overdue && fu.status === "pending" && (
          <span className="text-xs font-bold text-red-600 dark:text-red-400 flex-shrink-0">OVERDUE</span>
        )}
      </div>

      <p className="text-sm text-foreground">{fu.reason}</p>

      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Calendar size={11} />
          <span className={overdue && fu.status === "pending" ? "text-red-600 dark:text-red-400 font-medium" : ""}>{display}</span>
        </span>
        {rep && (
          <span className="flex items-center gap-1">
            <span className="w-4 h-4 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs font-bold">
              {rep.name.split(" ").map(n => n[0]).join("").slice(0, 2)}
            </span>
            {rep.name}
          </span>
        )}
        {property && (
          <span className="font-medium text-foreground">{property.address}, {property.city}</span>
        )}
      </div>

      {fu.status === "pending" && (
        <div className="flex gap-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1"
            disabled={isPending}
            data-testid={`complete-btn-${fu.id}`}
            onClick={onComplete}
          >
            <CheckCircle2 size={12} /> Mark Complete
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs gap-1 text-muted-foreground"
            disabled={isPending}
            data-testid={`dismiss-btn-${fu.id}`}
            onClick={onDismiss}
          >
            <XCircle size={12} /> Dismiss
          </Button>
        </div>
      )}
    </div>
  );
}

export default function FollowUpQueue() {
  const { toast } = useToast();
  const [filterStatus, setFilterStatus] = useState("pending");
  const [filterPriority, setFilterPriority] = useState("all");
  const [filterType, setFilterType] = useState("all");

  const { data: followUps = [], isLoading } = useQuery<FollowUp[]>({
    queryKey: ["/api/follow-ups"],
    queryFn: () => apiRequest("GET", "/api/follow-ups").then(r => r.json()),
    refetchInterval: 30000,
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
    mutationFn: ({ id, data }: { id: number; data: Record<string, string> }) =>
      apiRequest("PATCH", `/api/follow-ups/${id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/follow-ups"] });
      queryClient.invalidateQueries({ queryKey: ["/api/intelligence/summary"] });
    },
    onError: () => toast({ title: "Error", description: "Failed to update follow-up.", variant: "destructive" }),
  });

  const propMap = Object.fromEntries(properties.map(p => [p.id, p]));
  const userMap = Object.fromEntries(users.map(u => [u.id, u]));

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  const allPending = followUps.filter(f => f.status === "pending");
  const urgent = allPending.filter(f => f.priority === "urgent").length;
  const overdue = allPending.filter(f => f.dueAt < now.toISOString()).length;
  const completedToday = followUps.filter(f => f.status === "completed" && f.completedAt?.startsWith(todayStr)).length;

  const filtered = followUps.filter(f => {
    if (filterStatus !== "all" && f.status !== filterStatus) return false;
    if (filterPriority !== "all" && f.priority !== filterPriority) return false;
    if (filterType !== "all" && f.type !== filterType) return false;
    return true;
  });

  return (
    <div className="p-6 space-y-6 max-w-[1200px] mx-auto">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Pending", value: allPending.length, icon: Clock, color: "text-blue-600" },
          { label: "Urgent", value: urgent, icon: AlertOctagon, color: "text-red-500" },
          { label: "Overdue", value: overdue, icon: Bell, color: "text-amber-500" },
          { label: "Completed Today", value: completedToday, icon: CheckCircle2, color: "text-green-600" },
        ].map(s => (
          <div key={s.label} className="rounded-lg border bg-card p-4 flex items-center gap-3" data-testid={`followup-stat-${s.label.toLowerCase().replace(/\s+/g, "-")}`}>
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
          <SelectTrigger className="w-36 h-8 text-xs" data-testid="filter-status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="dismissed">Dismissed</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterPriority} onValueChange={setFilterPriority}>
          <SelectTrigger className="w-32 h-8 text-xs" data-testid="filter-priority">
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Priorities</SelectItem>
            <SelectItem value="urgent">Urgent</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="normal">Normal</SelectItem>
            <SelectItem value="low">Low</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="w-36 h-8 text-xs" data-testid="filter-type">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="re_knock">Re-Knock</SelectItem>
            <SelectItem value="callback">Callback</SelectItem>
            <SelectItem value="same_day">Same Day</SelectItem>
            <SelectItem value="seasonal">Seasonal</SelectItem>
            <SelectItem value="escalation">Escalation</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground ml-auto">{filtered.length} items</span>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-28 skeleton rounded-lg" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <CheckCircle2 size={36} className="text-muted-foreground/40 mb-3" />
          <div className="text-base font-medium text-muted-foreground">No follow-ups match your filters</div>
          <div className="text-sm text-muted-foreground/70 mt-1">Try adjusting the filters above</div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(fu => (
            <FollowUpCard
              key={fu.id}
              fu={fu}
              property={propMap[fu.propertyId]}
              rep={userMap[fu.assignedRepId]}
              isPending={updateMutation.isPending}
              onComplete={() => updateMutation.mutate({
                id: fu.id,
                data: { status: "completed", completedAt: new Date().toISOString() }
              })}
              onDismiss={() => updateMutation.mutate({ id: fu.id, data: { status: "dismissed" } })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
