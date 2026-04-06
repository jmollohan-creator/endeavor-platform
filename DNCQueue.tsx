import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  AlertTriangle, Shield, CheckCircle2, XCircle, Clock,
  ShieldAlert, ShieldOff, ShieldCheck, Home, User, Calendar
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
interface PropertyFlag {
  id: number; propertyId: number; submittedById: number; flagType: string;
  reason: string; repNotes?: string; status: string; reviewedById?: number;
  reviewedAt?: string; reviewerNotes?: string; createdAt: string;
}
interface Property {
  id: number; address: string; city: string; state: string;
  occupancyStatus: string; ownerName?: string;
}
interface KnockStatus {
  propertyId: number; totalKnocks: number; lastDisposition?: string;
  dncStatus: string;
}
interface User { id: number; name: string; role: string; }

// ─── Helpers ──────────────────────────────────────────────────────────────────
const FLAG_TYPE_CONFIG: Record<string, { label: string; badge: string; icon: React.ElementType }> = {
  dnc:                   { label: "Do Not Knock",       badge: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",    icon: ShieldOff },
  hostile:               { label: "Hostile Resident",   badge: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300", icon: AlertTriangle },
  posted_no_trespassing: { label: "No Trespassing",     badge: "bg-yellow-100 text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300", icon: Shield },
  gated_no_access:       { label: "Gated/No Access",    badge: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",  icon: ShieldAlert },
  dangerous:             { label: "Dangerous",          badge: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",  icon: AlertTriangle },
};

const DISPOSITION_LABELS: Record<string, string> = {
  no_answer: "No Answer", owner_answered: "Owner Answered", tenant_answered: "Tenant Answered",
  not_interested: "Not Interested", appointment_set: "Appt Set", inspection_requested: "Inspection Req.",
  needs_manager_review: "Manager Review", come_back_later: "Come Back Later",
};

function formatDate(s?: string | null) {
  if (!s) return "";
  return new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function formatRelative(s?: string | null) {
  if (!s) return "";
  const diff = Date.now() - new Date(s).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

// ─── Review Dialog ─────────────────────────────────────────────────────────────
function ReviewDialog({
  flag, action, property, onClose, onConfirm, isLoading,
}: {
  flag: PropertyFlag; action: "approve" | "deny";
  property?: Property; onClose: () => void;
  onConfirm: (notes: string) => void; isLoading: boolean;
}) {
  const [notes, setNotes] = useState("");
  const isApprove = action === "approve";

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className={isApprove ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}>
            {isApprove ? "Approve DNC Flag" : "Deny DNC Flag"}
          </DialogTitle>
          <DialogDescription>
            {property?.address ?? `Property #${flag.propertyId}`}
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 space-y-3">
          <div className="bg-muted/50 rounded-lg p-3 text-sm">
            <p className="font-medium mb-1">Rep's Reason:</p>
            <p className="text-muted-foreground">{flag.reason}</p>
          </div>

          {isApprove ? (
            <div>
              <label className="text-xs font-medium mb-1.5 block text-muted-foreground">
                Manager Note (optional) — shown to rep
              </label>
              <Textarea
                placeholder="e.g. Confirmed — property added to suppression list."
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={3}
              />
              <p className="text-xs text-muted-foreground mt-1.5">
                This property will be <strong>immediately suppressed</strong> from canvassing routes.
              </p>
            </div>
          ) : (
            <div>
              <label className="text-xs font-medium mb-1.5 block text-muted-foreground">
                Reason for Denial <span className="text-destructive">*</span> — shown to rep
              </label>
              <Textarea
                placeholder="Explain why you're denying this request so the rep understands..."
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={3}
              />
              <p className="text-xs text-muted-foreground mt-1.5">
                The property will stay on canvassing routes. The rep will see your note.
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>Cancel</Button>
          {isApprove ? (
            <Button
              onClick={() => onConfirm(notes)}
              disabled={isLoading}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              {isLoading ? "Approving..." : "Approve — Suppress Property"}
            </Button>
          ) : (
            <Button
              onClick={() => onConfirm(notes)}
              disabled={isLoading || !notes.trim()}
              variant="destructive"
            >
              {isLoading ? "Denying..." : "Deny Flag"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Flag Card ─────────────────────────────────────────────────────────────────
function FlagCard({
  flag, property, knockStatus, submitter, reviewer, isManager, onApprove, onDeny,
}: {
  flag: PropertyFlag; property?: Property; knockStatus?: KnockStatus;
  submitter?: User; reviewer?: User; isManager: boolean;
  onApprove?: () => void; onDeny?: () => void;
}) {
  const flagConfig = FLAG_TYPE_CONFIG[flag.flagType] ?? {
    label: flag.flagType, badge: "bg-zinc-100 text-zinc-700", icon: Shield
  };
  const FlagIcon = flagConfig.icon;
  const isPending = flag.status === "pending";
  const isApproved = flag.status === "approved";

  return (
    <div className={`bg-card border rounded-lg overflow-hidden ${isPending ? "border-amber-200 dark:border-amber-900 shadow-sm" : ""}`}>
      {isPending && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900 px-4 py-2 flex items-center gap-2">
          <Clock size={12} className="text-amber-600" />
          <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Awaiting Manager Review</span>
          <span className="ml-auto text-xs text-amber-600">{formatRelative(flag.createdAt)}</span>
        </div>
      )}

      <div className="p-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold">
                {property?.address ?? `Property #${flag.propertyId}`}
              </h3>
              <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${flagConfig.badge}`}>
                <FlagIcon size={10} />
                {flagConfig.label}
              </span>
            </div>
            {property && (
              <p className="text-xs text-muted-foreground mt-0.5">
                {property.city}, {property.state}
                {property.occupancyStatus !== "unknown" && (
                  <span className="ml-2 capitalize">{property.occupancyStatus.replace(/_/g, " ")}</span>
                )}
              </p>
            )}
          </div>

          {/* Status badge (non-pending) */}
          {!isPending && (
            <div>
              {isApproved ? (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 font-medium">
                  <ShieldOff size={10} /> DNC Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 font-medium">
                  <ShieldCheck size={10} /> Not Suppressed
                </span>
              )}
            </div>
          )}
        </div>

        {/* Rep info */}
        <div className="flex items-start gap-3 mb-3">
          <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
            <User size={13} className="text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium">{submitter?.name ?? `Rep #${flag.submittedById}`}</p>
            <p className="text-xs text-muted-foreground">{formatDate(flag.createdAt)}</p>
          </div>
        </div>

        {/* Reason */}
        <div className="bg-muted/50 rounded-lg p-3 mb-3">
          <p className="text-sm font-medium text-foreground leading-relaxed">{flag.reason}</p>
          {flag.repNotes && (
            <p className="text-xs text-muted-foreground italic mt-1.5 border-t border-muted pt-1.5">{flag.repNotes}</p>
          )}
        </div>

        {/* Property context */}
        {knockStatus && (
          <div className="flex flex-wrap gap-2 mb-3 text-xs text-muted-foreground">
            {knockStatus.totalKnocks > 0 && (
              <span className="flex items-center gap-1 bg-muted rounded px-2 py-0.5">
                <Home size={10} /> Knocked {knockStatus.totalKnocks}x
              </span>
            )}
            {knockStatus.lastDisposition && (
              <span className="flex items-center gap-1 bg-muted rounded px-2 py-0.5">
                Last: {DISPOSITION_LABELS[knockStatus.lastDisposition] ?? knockStatus.lastDisposition}
              </span>
            )}
          </div>
        )}

        {/* Reviewer notes (approved/denied) */}
        {!isPending && (reviewer || flag.reviewerNotes) && (
          <div className={`rounded-lg p-3 mb-3 text-xs ${isApproved ? "bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900" : "bg-muted"}`}>
            <div className="flex items-center gap-1.5 font-medium mb-1">
              {reviewer?.name ?? "Manager"} · {formatDate(flag.reviewedAt)}
            </div>
            {flag.reviewerNotes && <p className="text-muted-foreground">{flag.reviewerNotes}</p>}
          </div>
        )}

        {/* Action buttons (pending only, manager only) */}
        {isPending && isManager && (
          <div className="flex gap-2 pt-1">
            <Button
              className="flex-1 bg-green-600 hover:bg-green-700 text-white gap-1.5"
              onClick={onApprove}
            >
              <CheckCircle2 size={15} /> Approve
            </Button>
            <Button
              variant="outline"
              className="flex-1 border-red-300 text-red-600 hover:bg-red-50 gap-1.5"
              onClick={onDeny}
            >
              <XCircle size={15} /> Deny
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function DNCQueue() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const isManager = ["admin", "marketing_manager", "team_lead"].includes(user?.role ?? "");

  const [activeTab, setActiveTab] = useState("pending");
  const [reviewDialog, setReviewDialog] = useState<{ flag: PropertyFlag; action: "approve" | "deny" } | null>(null);

  const { data: flags = [], isLoading: flagsLoading } = useQuery<PropertyFlag[]>({
    queryKey: ["/api/property-flags"],
  });
  const { data: properties = [] } = useQuery<Property[]>({
    queryKey: ["/api/properties"],
  });
  const { data: users = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
  });
  const { data: knockStatuses = [] } = useQuery<KnockStatus[]>({
    queryKey: ["/api/property-knock-status"],
  });

  const propMap = new Map(properties.map(p => [p.id, p]));
  const userMap = new Map(users.map(u => [u.id, u]));
  const knockMap = new Map(knockStatuses.map(k => [k.propertyId, k]));

  const pending = flags.filter(f => f.status === "pending");
  const approved = flags.filter(f => f.status === "approved");
  const denied = flags.filter(f => f.status === "denied");

  // Stats
  const thisMonth = new Date();
  thisMonth.setDate(1);
  const approvedThisMonth = approved.filter(f => f.reviewedAt && new Date(f.reviewedAt) >= thisMonth).length;

  const reviewMutation = useMutation({
    mutationFn: ({ id, status, reviewerNotes }: { id: number; status: string; reviewerNotes?: string }) =>
      apiRequest("POST", `/api/property-flags/${id}/review`, { status, reviewerNotes }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/property-flags"] });
      qc.invalidateQueries({ queryKey: ["/api/property-knock-status"] });
      qc.invalidateQueries({ queryKey: ["/api/properties"] });
      setReviewDialog(null);
      toast({ title: reviewDialog?.action === "approve" ? "Flag approved — property suppressed." : "Flag denied." });
    },
    onError: () => toast({ title: "Failed to review flag", variant: "destructive" }),
  });

  const isLoading = flagsLoading;

  if (isLoading) {
    return (
      <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
        <div className="h-8 bg-muted rounded animate-pulse w-48" />
        <div className="grid grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-20 bg-muted rounded-lg animate-pulse" />)}
        </div>
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-48 bg-muted rounded-lg animate-pulse" />)}
        </div>
      </div>
    );
  }

  const tabFlags = activeTab === "pending" ? pending
    : activeTab === "approved" ? approved
    : activeTab === "denied" ? denied
    : flags;

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      <h2 className="text-lg font-semibold">DNC Flag Queue</h2>

      {/* Alert banner */}
      {pending.length > 0 && (
        <div className="flex items-center gap-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg p-3">
          <AlertTriangle size={16} className="text-amber-600 flex-shrink-0" />
          <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
            {pending.length} {pending.length === 1 ? "property" : "properties"} awaiting DNC approval
          </p>
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Pending Review", value: pending.length, color: "text-amber-600", bg: "border-amber-200 dark:border-amber-900" },
          { label: "Approved This Month", value: approvedThisMonth, color: "text-green-600", bg: "" },
          { label: "Denied", value: denied.length, color: "text-zinc-500", bg: "" },
          { label: "Total Submitted", value: flags.length, color: "text-foreground", bg: "" },
        ].map(s => (
          <div key={s.label} className={`bg-card border rounded-lg p-3 text-center ${s.bg}`}>
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="pending">
            Pending
            {pending.length > 0 && (
              <span className="ml-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-white text-xs font-bold">
                {pending.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="approved">Approved ({approved.length})</TabsTrigger>
          <TabsTrigger value="denied">Denied ({denied.length})</TabsTrigger>
          <TabsTrigger value="all">All ({flags.length})</TabsTrigger>
        </TabsList>

        <div className="mt-4 space-y-3">
          {tabFlags.length === 0 ? (
            <div className="bg-card border rounded-lg p-12 text-center">
              <ShieldCheck size={32} className="mx-auto text-muted-foreground mb-3 opacity-40" />
              <p className="text-sm text-muted-foreground">
                {activeTab === "pending" ? "No pending flags — all caught up." : "No flags in this category."}
              </p>
            </div>
          ) : (
            tabFlags.map(flag => (
              <FlagCard
                key={flag.id}
                flag={flag}
                property={propMap.get(flag.propertyId)}
                knockStatus={knockMap.get(flag.propertyId)}
                submitter={userMap.get(flag.submittedById)}
                reviewer={flag.reviewedById ? userMap.get(flag.reviewedById) : undefined}
                isManager={isManager}
                onApprove={() => setReviewDialog({ flag, action: "approve" })}
                onDeny={() => setReviewDialog({ flag, action: "deny" })}
              />
            ))
          )}
        </div>
      </Tabs>

      {/* Review dialog */}
      {reviewDialog && (
        <ReviewDialog
          flag={reviewDialog.flag}
          action={reviewDialog.action}
          property={propMap.get(reviewDialog.flag.propertyId)}
          onClose={() => setReviewDialog(null)}
          isLoading={reviewMutation.isPending}
          onConfirm={notes => {
            reviewMutation.mutate({
              id: reviewDialog.flag.id,
              status: reviewDialog.action === "approve" ? "approved" : "denied",
              reviewerNotes: notes || undefined,
            });
          }}
        />
      )}
    </div>
  );
}
