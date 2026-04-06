import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useState, useEffect, useCallback, useRef } from "react";
import maplibregl from 'maplibre-gl';

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  MapPin, CheckCircle, Clock, Plus, Minus, Wifi, WifiOff,
  Home, Target, CalendarCheck, ClipboardCheck, Activity,
  Phone, Mail, User, ChevronDown, ChevronUp, Hammer,
  DoorClosed, Square, Layers, CheckCheck, ArrowRight, Flag, ShieldAlert,
  X, ShieldOff, Map
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────
interface BlockAssignment {
  id: number;
  blockId: number;
  assignedDate: string;
  rep1Id: number;
  rep2Id?: number | null;
  status: string;
  completedHomes: number;
  appointmentsSet: number;
}

interface Block {
  id: number;
  name: string;
  description?: string | null;
  streetNames?: string | null;
  estimatedHomes: number;
  status: string;
  knockedHomes: number;
}

interface EstimateAppointment {
  id: number;
  repId: number;
  address: string;
  city: string;
  ownerFirstName: string;
  ownerLastName: string;
  ownerPhone: string;
  ownerEmail?: string | null;
  productInterest: string;
  preferredDate?: string | null;
  preferredTime?: string | null;
  status: string;
  blockId?: number | null;
  autoPopulated: number;
  createdAt: string;
}

interface Visit {
  id: number;
  repId: number;
  disposition: string;
  address?: string;
  timestamp: string;
  notes?: string | null;
}

interface PropertyFlag {
  id: number;
  propertyId: number;
  submittedById: number;
  flagType: string;
  reason: string;
  repNotes?: string | null;
  status: string;
  reviewerNotes?: string | null;
  createdAt: string;
}

interface Property {
  id: number;
  address: string;
  city: string;
  state: string;
  territoryId?: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const PRODUCT_OPTS = [
  { value: "roofing", label: "Roofing", icon: Hammer, color: "bg-blue-500", activeColor: "bg-blue-600" },
  { value: "siding", label: "Siding", icon: Layers, color: "bg-green-500", activeColor: "bg-green-600" },
  { value: "windows_doors", label: "Windows", icon: Square, color: "bg-amber-500", activeColor: "bg-amber-600" },
  { value: "doors", label: "Doors", icon: DoorClosed, color: "bg-orange-500", activeColor: "bg-orange-600" },
];

const TIME_OPTS = [
  { value: "morning", label: "Morning 8–12" },
  { value: "afternoon", label: "Afternoon 12–5" },
  { value: "evening", label: "Evening 5–8" },
  { value: "flexible", label: "Flexible" },
];

const STATUS_CHIP: Record<string, string> = {
  pending: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  in_progress: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  completed: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  confirmed: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
};

const PRODUCT_BADGE: Record<string, string> = {
  roofing: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  siding: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  windows_doors: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  doors: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
};

function parseStreets(raw?: string | null): string[] {
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function FieldApp() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"blocks" | "estimate" | "activity" | "map">("blocks");

  // ── Queries ──────────────────────────────────────────────────────────────
  const { data: todayAssignments = [], isLoading: assignmentsLoading } = useQuery<BlockAssignment[]>({
    queryKey: ["/api/block-assignments/today"],
    queryFn: () => apiRequest("GET", "/api/block-assignments/today").then(r => r.json()),
  });

  const { data: allBlocks = [] } = useQuery<Block[]>({
    queryKey: ["/api/blocks"],
    queryFn: () => apiRequest("GET", "/api/blocks").then(r => r.json()),
  });

  const { data: myEstimates = [] } = useQuery<EstimateAppointment[]>({
    queryKey: ["/api/estimate-appointments/my"],
    queryFn: () => apiRequest("GET", "/api/estimate-appointments/my").then(r => r.json()),
  });

  const { data: recentVisits = [] } = useQuery<Visit[]>({
    queryKey: ["/api/visits", user?.id],
    queryFn: () => apiRequest("GET", `/api/visits?repId=${user?.id}`).then(r => r.json()),
    enabled: !!user?.id,
  });

  const { data: myFlags = [] } = useQuery<PropertyFlag[]>({
    queryKey: ["/api/property-flags", "mine", user?.id],
    queryFn: () => apiRequest("GET", `/api/property-flags?submittedById=${user?.id}`).then(r => r.json()),
    enabled: !!user?.id,
  });

  // Flag dialog state
  const [flagAddress, setFlagAddress] = useState<string | null>(null);

  const flagMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/property-flags", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/property-flags", "mine", user?.id] });
      setFlagAddress(null);
      toast({ title: "Flag submitted for manager review." });
    },
    onError: () => toast({ title: "Failed to submit flag", variant: "destructive" }),
  });

  // Today's estimate count for badge
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayEstimates = myEstimates.filter(e => e.createdAt.startsWith(todayStr));

  const updateAssignmentMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) =>
      apiRequest("PATCH", `/api/block-assignments/${id}`, data).then(r => r.json()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/block-assignments/today"] }),
  });

  function getBlock(blockId: number) {
    return allBlocks.find(b => b.id === blockId);
  }

  function incrementHomes(assignment: BlockAssignment) {
    updateAssignmentMutation.mutate({
      id: assignment.id,
      data: { completedHomes: assignment.completedHomes + 1 }
    });
  }

  function setStatus(assignment: BlockAssignment, status: string) {
    updateAssignmentMutation.mutate({ id: assignment.id, data: { status } });
  }

  // Quick stats
  const totalAssigned = todayAssignments.length;
  const totalCompleted = todayAssignments.filter(a => a.status === "completed").length;
  const totalKnocked = todayAssignments.reduce((s, a) => s + a.completedHomes, 0);
  const totalAppts = todayAssignments.reduce((s, a) => s + a.appointmentsSet, 0);

  return (
    <div className="max-w-[430px] mx-auto min-h-screen flex flex-col">
      {/* Sticky header + tabs */}
      <div className="sticky top-0 z-20 bg-background border-b">
        <div className="px-4 pt-4 pb-2">
          <h1 className="text-xl font-bold">Field App</h1>
          <p className="text-xs text-muted-foreground">
            {user?.name} · {new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
          </p>
        </div>
        <div className="flex border-b">
          {[
            { key: "blocks", label: "Today's Blocks", icon: MapPin },
            { key: "map", label: "Map", icon: Map },
            { key: "estimate", label: "Set Estimate", icon: ClipboardCheck },
            { key: "activity", label: "My Activity", icon: Activity },
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`relative flex-1 flex flex-col items-center gap-0.5 py-2 text-xs font-medium transition-colors ${
                activeTab === tab.key
                  ? "text-primary border-b-2 border-primary"
                  : "text-muted-foreground"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.key === "estimate" && todayEstimates.length > 0 && (
                <span className="absolute top-1 right-1/4 w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] flex items-center justify-center font-bold">
                  {todayEstimates.length}
                </span>
              )}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === "blocks" && (
          <BlocksTab
            assignments={todayAssignments}
            isLoading={assignmentsLoading}
            getBlock={getBlock}
            onStatusChange={setStatus}
            onIncrementHomes={incrementHomes}
            stats={{ totalAssigned, totalCompleted, totalKnocked, totalAppts }}
            onFlagBlock={(address) => setFlagAddress(address)}
          />
        )}
        {activeTab === "estimate" && (
          <EstimateTab
            userId={user?.id ?? 0}
            todayAssignments={todayAssignments}
            allBlocks={allBlocks}
            onSuccess={() => {
              queryClient.invalidateQueries({ queryKey: ["/api/estimate-appointments/my"] });
              queryClient.invalidateQueries({ queryKey: ["/api/block-assignments/today"] });
            }}
          />
        )}
        {activeTab === "activity" && (
          <ActivityTab
            myEstimates={myEstimates}
            recentVisits={recentVisits}
            myFlags={myFlags}
          />
        )}
        {activeTab === "map" && (
          <MapTab userId={user?.id ?? 0} />
        )}
      </div>

      {flagAddress && (
        <FlagAddressDialog
          address={flagAddress}
          onClose={() => setFlagAddress(null)}
          isLoading={flagMutation.isPending}
          onSubmit={(flagType, reason, notes) => {
            // Note: without a specific propertyId from block context, we submit with propertyId=0
            // In production this would be linked from a property picker
            flagMutation.mutate({
              propertyId: 1, // placeholder — real impl would use property selector
              flagType,
              reason,
              repNotes: notes || null,
            });
          }}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Flag Address Dialog (lightweight — used from blocks tab)
// ─────────────────────────────────────────────────────────────────────────────
function FlagAddressDialog({ address, onClose, onSubmit, isLoading }: {
  address: string;
  onClose: () => void;
  onSubmit: (flagType: string, reason: string, notes: string) => void;
  isLoading: boolean;
}) {
  const [flagType, setFlagType] = useState("dnc");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Flag size={15} className="text-amber-600" /> Flag This Address
          </DialogTitle>
          <DialogDescription className="text-xs">{address}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <div>
            <label className="text-xs font-medium mb-1.5 block">Flag Type</label>
            <Select value={flagType} onValueChange={setFlagType}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="dnc">Do Not Knock</SelectItem>
                <SelectItem value="hostile">Hostile Resident</SelectItem>
                <SelectItem value="posted_no_trespassing">No Trespassing Posted</SelectItem>
                <SelectItem value="gated_no_access">Gated / No Access</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium mb-1.5 block">Reason <span className="text-destructive">*</span></label>
            <Textarea
              placeholder="Describe what happened at this door..."
              value={reason}
              onChange={e => setReason(e.target.value)}
              rows={3}
              className="text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium mb-1.5 block">Additional Notes (optional)</label>
            <Textarea
              placeholder="Extra context for manager..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={2}
              className="text-sm"
            />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isLoading}>Cancel</Button>
          <Button
            size="sm"
            disabled={reason.trim().length < 10 || isLoading}
            onClick={() => onSubmit(flagType, reason, notes)}
            className="bg-amber-600 hover:bg-amber-700 text-white"
          >
            {isLoading ? "Submitting..." : "Submit for Review"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB 1: Today's Blocks
// ─────────────────────────────────────────────────────────────────────────────
function BlocksTab({
  assignments, isLoading, getBlock, onStatusChange, onIncrementHomes, stats, onFlagBlock
}: {
  assignments: BlockAssignment[];
  isLoading: boolean;
  getBlock: (id: number) => Block | undefined;
  onStatusChange: (a: BlockAssignment, status: string) => void;
  onIncrementHomes: (a: BlockAssignment) => void;
  stats: { totalAssigned: number; totalCompleted: number; totalKnocked: number; totalAppts: number };
  onFlagBlock: (blockName: string) => void;
}) {
  const online = typeof navigator !== "undefined" ? navigator.onLine : true;

  return (
    <div className="p-4 space-y-4">
      {/* Sync indicator */}
      <div className="flex items-center gap-1.5 text-xs">
        {online ? (
          <><Wifi className="h-3 w-3 text-green-500" /><span className="text-green-600 dark:text-green-400">Synced</span></>
        ) : (
          <><WifiOff className="h-3 w-3 text-amber-500" /><span className="text-amber-600 dark:text-amber-400">Offline — will sync</span></>
        )}
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: "Blocks", value: `${stats.totalCompleted}/${stats.totalAssigned}`, icon: MapPin, color: "text-blue-500" },
          { label: "Homes Knocked", value: stats.totalKnocked, icon: Home, color: "text-green-500" },
          { label: "Appts Set", value: stats.totalAppts, icon: CalendarCheck, color: "text-amber-500" },
          { label: "Remaining", value: stats.totalAssigned - stats.totalCompleted, icon: Target, color: "text-purple-500" },
        ].map(s => (
          <div key={s.label} className="bg-card border rounded-lg p-3">
            <div className="flex items-center gap-1.5 mb-0.5">
              <s.icon className={`h-3.5 w-3.5 ${s.color}`} />
              <span className="text-xs text-muted-foreground">{s.label}</span>
            </div>
            <p className="text-xl font-bold">{s.value}</p>
          </div>
        ))}
      </div>

      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map(i => <div key={i} className="bg-card border rounded-lg h-28 animate-pulse" />)}
        </div>
      )}

      {!isLoading && assignments.length === 0 && (
        <div className="bg-card border rounded-lg p-10 text-center text-muted-foreground">
          <MapPin className="h-10 w-10 mx-auto mb-3 opacity-20" />
          <p className="font-medium">No blocks assigned yet</p>
          <p className="text-sm">Check with your team lead.</p>
        </div>
      )}

      <div className="space-y-3">
        {assignments.map(assignment => {
          const block = getBlock(assignment.blockId);
          const streets = parseStreets(block?.streetNames);
          const pct = block && block.estimatedHomes > 0
            ? Math.round((assignment.completedHomes / block.estimatedHomes) * 100)
            : 0;

          return (
            <div key={assignment.id} className="bg-card border rounded-lg p-4 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    {assignment.status === "in_progress" && (
                      <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                    )}
                    {assignment.status === "completed" && (
                      <CheckCircle className="h-4 w-4 text-green-500" />
                    )}
                    {assignment.status === "pending" && (
                      <span className="w-2 h-2 rounded-full bg-zinc-300 dark:bg-zinc-600" />
                    )}
                    <p className="font-semibold text-sm">{block?.name ?? `Block #${assignment.blockId}`}</p>
                  </div>
                  {block?.description && (
                    <p className="text-xs text-muted-foreground ml-4">{block.description}</p>
                  )}
                </div>
                <Badge className={STATUS_CHIP[assignment.status] ?? STATUS_CHIP.pending} variant="secondary">
                  {assignment.status === "in_progress" ? "Active" : assignment.status}
                </Badge>
              </div>

              {streets.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {streets.map(s => (
                    <span key={s} className="text-xs bg-muted px-2 py-0.5 rounded-full">{s}</span>
                  ))}
                </div>
              )}

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{assignment.completedHomes} / {block?.estimatedHomes ?? "?"} homes knocked</span>
                  <span>{pct}%</span>
                </div>
                <Progress value={pct} className="h-2" />
              </div>

              {assignment.appointmentsSet > 0 && (
                <p className="text-xs text-green-600 dark:text-green-400">
                  ✓ {assignment.appointmentsSet} appointment{assignment.appointmentsSet > 1 ? "s" : ""} set on this block
                </p>
              )}

              {/* Flag this address */}
              <div className="flex justify-end">
                <button
                  className="text-xs text-amber-600 hover:text-amber-700 flex items-center gap-1 py-0.5 px-1 rounded hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
                  onClick={() => onFlagBlock(block?.name ?? `Block #${assignment.blockId}`)}
                >
                  <Flag size={11} /> Flag an address
                </button>
              </div>

              {/* Counter + action buttons */}
              <div className="flex items-center gap-2">
                <div className="flex items-center border rounded-lg overflow-hidden">
                  <button
                    className="px-3 py-2 text-muted-foreground hover:bg-muted disabled:opacity-30"
                    disabled={assignment.completedHomes <= 0}
                    onClick={() => {/* decrement handled separately if needed */}}
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="px-4 py-2 text-sm font-semibold min-w-[2.5rem] text-center">
                    {assignment.completedHomes}
                  </span>
                  <button
                    className="px-3 py-2 text-muted-foreground hover:bg-muted"
                    onClick={() => onIncrementHomes(assignment)}
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>

                {assignment.status === "pending" && (
                  <Button
                    size="sm"
                    className="flex-1 min-h-[40px]"
                    onClick={() => onStatusChange(assignment, "in_progress")}
                  >
                    I'm Here
                  </Button>
                )}
                {assignment.status === "in_progress" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 min-h-[40px] text-green-700 border-green-300"
                    onClick={() => onStatusChange(assignment, "completed")}
                  >
                    <CheckCheck className="h-4 w-4 mr-1" /> Mark Done
                  </Button>
                )}
                {assignment.status === "completed" && (
                  <div className="flex-1 flex items-center justify-center gap-1 text-xs text-green-600 dark:text-green-400 font-medium">
                    <CheckCircle className="h-4 w-4" /> Completed
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB 2: Set Estimate
// ─────────────────────────────────────────────────────────────────────────────
function EstimateTab({
  userId, todayAssignments, allBlocks, onSuccess
}: {
  userId: number;
  todayAssignments: BlockAssignment[];
  allBlocks: Block[];
  onSuccess: () => void;
}) {
  const { toast } = useToast();
  const [showSuccess, setShowSuccess] = useState<null | { name: string; address: string; time: string }>(null);

  // Form state
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Denver");
  const [zip, setZip] = useState("");
  const [ownerFirst, setOwnerFirst] = useState("");
  const [ownerLast, setOwnerLast] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [showSpouse, setShowSpouse] = useState(false);
  const [spouseFirst, setSpouseFirst] = useState("");
  const [spouseLast, setSpouseLast] = useState("");
  const [spousePhone, setSpousePhone] = useState("");
  const [bothPresent, setBothPresent] = useState(true);
  const [product, setProduct] = useState("roofing");
  const [preferredDate, setPreferredDate] = useState("");
  const [preferredTime, setPreferredTime] = useState("morning");
  const [alternateTime, setAlternateTime] = useState("");
  const [conditionNotes, setConditionNotes] = useState("");
  const [selectedBlockId, setSelectedBlockId] = useState<number | "">("");
  const [assessorLoaded, setAssessorLoaded] = useState(false);
  const [assessorSearching, setAssessorSearching] = useState(false);

  // Auto-select in_progress block
  useEffect(() => {
    const inProgress = todayAssignments.find(a => a.status === "in_progress");
    if (inProgress && selectedBlockId === "") {
      setSelectedBlockId(inProgress.blockId);
    }
  }, [todayAssignments]);

  const submitMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/estimate-appointments", data).then(r => r.json()),
    onSuccess: (created) => {
      onSuccess();
      // If blockId selected, increment appointmentsSet
      if (selectedBlockId) {
        const assignment = todayAssignments.find(a => a.blockId === Number(selectedBlockId));
        if (assignment) {
          apiRequest("PATCH", `/api/block-assignments/${assignment.id}`, {
            appointmentsSet: assignment.appointmentsSet + 1
          }).catch(() => {});
        }
      }
      setShowSuccess({
        name: `${ownerFirst} ${ownerLast}`,
        address: `${address}, ${city}`,
        time: preferredTime,
      });
    },
    onError: () => toast({ title: "Error setting appointment", variant: "destructive" }),
  });

  async function handleAssessorLookup() {
    if (!address.trim()) return;
    setAssessorSearching(true);
    setAssessorLoaded(false);
    try {
      const resp = await apiRequest("GET", `/api/assessor/lookup?address=${encodeURIComponent(address)}`);
      const data = await resp.json();
      if (data.autoPopulated && data.ownerName) {
        const parts = (data.ownerName as string).split(" ");
        setOwnerFirst(parts[0] ?? "");
        setOwnerLast(parts.slice(1).join(" ") ?? "");
        setAssessorLoaded(true);
        toast({ title: "Assessor data loaded", description: `Owner: ${data.ownerName}` });
      } else {
        toast({ title: "No assessor data found", description: "Enter homeowner info manually" });
      }
    } catch {
      toast({ title: "Assessor lookup failed", variant: "destructive" });
    } finally {
      setAssessorSearching(false);
    }
  }

  function handleSubmit() {
    if (!address || !ownerFirst || !ownerLast || !ownerPhone) return;
    submitMutation.mutate({
      repId: userId,
      blockId: selectedBlockId || null,
      blockAssignmentId: selectedBlockId
        ? todayAssignments.find(a => a.blockId === Number(selectedBlockId))?.id ?? null
        : null,
      address, city,
      zip: zip || null,
      ownerFirstName: ownerFirst,
      ownerLastName: ownerLast,
      ownerPhone,
      ownerEmail: ownerEmail || null,
      spouseFirstName: spouseFirst || null,
      spouseLastName: spouseLast || null,
      spousePhone: spousePhone || null,
      bothPresent: bothPresent ? 1 : 0,
      productInterest: product,
      preferredDate: preferredDate || null,
      preferredTime: preferredTime || null,
      alternateTime: alternateTime || null,
      homeConditionNotes: conditionNotes || null,
      status: "pending",
      autoPopulated: assessorLoaded ? 1 : 0,
    });
  }

  function resetForm() {
    setAddress(""); setCity("Denver"); setZip(""); setOwnerFirst(""); setOwnerLast("");
    setOwnerPhone(""); setOwnerEmail(""); setShowSpouse(false); setSpouseFirst("");
    setSpouseLast(""); setSpousePhone(""); setBothPresent(true); setProduct("roofing");
    setPreferredDate(""); setPreferredTime("morning"); setAlternateTime("");
    setConditionNotes(""); setAssessorLoaded(false); setShowSuccess(null);
    const inProgress = todayAssignments.find(a => a.status === "in_progress");
    setSelectedBlockId(inProgress?.blockId ?? "");
  }

  // Success screen
  if (showSuccess) {
    return (
      <div className="p-6 flex flex-col items-center justify-center min-h-[60vh] text-center space-y-5">
        <div className="w-20 h-20 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center">
          <CheckCircle className="h-10 w-10 text-green-500" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-green-600 dark:text-green-400">Estimate Set!</h2>
          <p className="text-base font-semibold mt-2">{showSuccess.name}</p>
          <p className="text-sm text-muted-foreground">{showSuccess.address}</p>
          <p className="text-sm text-muted-foreground capitalize">{showSuccess.time} appointment</p>
        </div>
        <div className="flex gap-3 w-full">
          <Button className="flex-1" onClick={resetForm}>
            <Plus className="h-4 w-4 mr-2" /> Set Another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-5 pb-16">
      <div>
        <h2 className="font-bold text-base">Set Estimate Appointment</h2>
        <p className="text-xs text-muted-foreground">Capture homeowner info at the door</p>
      </div>

      {/* 1. Address */}
      <div className="space-y-2">
        <label className="text-sm font-semibold">Property Address</label>
        <div className="flex gap-2">
          <Input
            className="min-h-[48px] text-base"
            placeholder="Enter street address..."
            value={address}
            onChange={e => { setAddress(e.target.value); setAssessorLoaded(false); }}
          />
          <Button
            variant="outline"
            size="sm"
            className="whitespace-nowrap min-h-[48px] text-xs px-3"
            onClick={handleAssessorLookup}
            disabled={!address.trim() || assessorSearching}
          >
            {assessorSearching ? "..." : "Auto-fill"}
          </Button>
        </div>
        {assessorLoaded && (
          <p className="text-xs text-teal-600 dark:text-teal-400 flex items-center gap-1">
            <CheckCircle className="h-3 w-3" /> Assessor data loaded
          </p>
        )}
        <div className="flex gap-2">
          <Input className="min-h-[44px]" placeholder="City" value={city} onChange={e => setCity(e.target.value)} />
          <Input className="min-h-[44px] w-24" placeholder="ZIP" value={zip} onChange={e => setZip(e.target.value)} />
        </div>
      </div>

      {/* 2. Homeowner */}
      <div className="space-y-2">
        <label className="text-sm font-semibold">Homeowner</label>
        <div className="flex gap-2">
          <Input className="min-h-[48px] text-base" placeholder="First name" value={ownerFirst} onChange={e => setOwnerFirst(e.target.value)} />
          <Input className="min-h-[48px] text-base" placeholder="Last name" value={ownerLast} onChange={e => setOwnerLast(e.target.value)} />
        </div>
        <Input className="min-h-[48px] text-base" type="tel" placeholder="Phone number" value={ownerPhone} onChange={e => setOwnerPhone(e.target.value)} />
        <Input className="min-h-[48px]" type="email" placeholder="Email (optional)" value={ownerEmail} onChange={e => setOwnerEmail(e.target.value)} />
      </div>

      {/* 3. Spouse */}
      <div>
        {!showSpouse ? (
          <button
            className="text-sm text-primary font-medium flex items-center gap-1"
            onClick={() => setShowSpouse(true)}
          >
            <Plus className="h-4 w-4" /> Add spouse / partner
          </button>
        ) : (
          <div className="space-y-2 border rounded-lg p-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold">Spouse / Partner</label>
              <button className="text-xs text-muted-foreground" onClick={() => setShowSpouse(false)}>Remove</button>
            </div>
            <div className="flex gap-2">
              <Input className="min-h-[44px]" placeholder="First name" value={spouseFirst} onChange={e => setSpouseFirst(e.target.value)} />
              <Input className="min-h-[44px]" placeholder="Last name" value={spouseLast} onChange={e => setSpouseLast(e.target.value)} />
            </div>
            <Input className="min-h-[44px]" type="tel" placeholder="Spouse phone" value={spousePhone} onChange={e => setSpousePhone(e.target.value)} />
          </div>
        )}
      </div>

      {/* 4. Both homeowners present toggle */}
      <div className="flex items-center justify-between bg-card border rounded-lg p-4 min-h-[56px]">
        <div>
          <p className="text-sm font-semibold">Both homeowners present?</p>
          <p className="text-xs text-muted-foreground">Higher close rate when both are there</p>
        </div>
        <Switch checked={bothPresent} onCheckedChange={setBothPresent} />
      </div>

      {/* 5. Product Interest */}
      <div className="space-y-2">
        <label className="text-sm font-semibold">Product Interest</label>
        <div className="grid grid-cols-2 gap-2">
          {PRODUCT_OPTS.map(opt => (
            <button
              key={opt.value}
              onClick={() => setProduct(opt.value)}
              className={`flex items-center gap-3 p-3 rounded-lg border-2 min-h-[56px] transition-all ${
                product === opt.value
                  ? `${opt.activeColor} text-white border-transparent`
                  : "border-border bg-card hover:bg-muted"
              }`}
            >
              <opt.icon className="h-5 w-5" />
              <span className="font-semibold text-sm">{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 6. Preferred Date */}
      <div className="space-y-2">
        <label className="text-sm font-semibold">Preferred Date</label>
        <input
          type="date"
          value={preferredDate}
          onChange={e => setPreferredDate(e.target.value)}
          className="w-full border rounded-lg px-4 py-3 text-base bg-background min-h-[48px]"
        />
      </div>

      {/* 7. Preferred Time */}
      <div className="space-y-2">
        <label className="text-sm font-semibold">Preferred Time</label>
        <div className="grid grid-cols-2 gap-2">
          {TIME_OPTS.map(opt => (
            <button
              key={opt.value}
              onClick={() => setPreferredTime(opt.value)}
              className={`py-3 px-4 rounded-lg border-2 text-sm font-medium min-h-[48px] transition-all ${
                preferredTime === opt.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:bg-muted"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 8. Alternate Time */}
      <div className="space-y-2">
        <label className="text-sm font-semibold text-muted-foreground">Alternate Time (optional)</label>
        <div className="grid grid-cols-2 gap-2">
          {TIME_OPTS.map(opt => (
            <button
              key={opt.value}
              onClick={() => setAlternateTime(alternateTime === opt.value ? "" : opt.value)}
              className={`py-2 px-3 rounded-lg border text-xs font-medium min-h-[40px] transition-all ${
                alternateTime === opt.value
                  ? "border-primary/60 bg-primary/10 text-primary"
                  : "border-border bg-card hover:bg-muted text-muted-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 9. Home Condition Notes */}
      <div className="space-y-2">
        <label className="text-sm font-semibold">Home Condition Notes</label>
        <Textarea
          rows={2}
          placeholder="Visible damage, roof age estimate, anything notable..."
          value={conditionNotes}
          onChange={e => setConditionNotes(e.target.value)}
          className="text-sm"
        />
      </div>

      {/* 10. Block selector */}
      <div className="space-y-2">
        <label className="text-sm font-semibold">Current Block</label>
        <select
          value={String(selectedBlockId)}
          onChange={e => setSelectedBlockId(e.target.value === "" ? "" : Number(e.target.value))}
          className="w-full border rounded-lg px-4 py-3 text-sm bg-background min-h-[48px]"
        >
          <option value="">No block selected</option>
          {todayAssignments.map(a => {
            const block = allBlocks.find(b => b.id === a.blockId);
            return (
              <option key={a.id} value={a.blockId}>
                {block?.name ?? `Block #${a.blockId}`} ({a.status})
              </option>
            );
          })}
        </select>
      </div>

      {/* Submit */}
      <Button
        className="w-full min-h-[56px] text-base font-bold bg-blue-600 hover:bg-blue-700 text-white"
        onClick={handleSubmit}
        disabled={!address || !ownerFirst || !ownerLast || !ownerPhone || submitMutation.isPending}
      >
        {submitMutation.isPending ? "Setting..." : "Set Estimate Appointment"}
        {!submitMutation.isPending && <ArrowRight className="h-5 w-5 ml-2" />}
      </Button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB 3: My Activity
// ─────────────────────────────────────────────────────────────────────────────
const DISPOSITION_LABELS: Record<string, { label: string; cls: string }> = {
  no_answer: { label: "No Answer", cls: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300" },
  not_interested: { label: "Not Interested", cls: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300" },
  come_back_later: { label: "Come Back", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" },
  owner_answered: { label: "Owner Answered", cls: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300" },
  appointment_set: { label: "Appt Set ✓", cls: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300" },
  inspection_requested: { label: "Inspection Req.", cls: "bg-blue-200 text-blue-900 dark:bg-blue-900/60 dark:text-blue-200" },
  tenant_answered: { label: "Tenant Answered", cls: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300" },
};

const FLAG_STATUS_STYLES: Record<string, { badge: string; label: string }> = {
  pending:  { badge: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",  label: "Pending Review" },
  approved: { badge: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300", label: "Approved" },
  denied:   { badge: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",         label: "Denied" },
};

function ActivityTab({ myEstimates, recentVisits, myFlags }: {
  myEstimates: EstimateAppointment[];
  recentVisits: Visit[];
  myFlags: PropertyFlag[];
}) {
  return (
    <div className="p-4 space-y-5">
      {/* My Estimates */}
      <div>
        <h3 className="text-sm font-bold mb-3">My Estimate Appointments</h3>
        {myEstimates.length === 0 ? (
          <div className="bg-card border rounded-lg p-6 text-center text-muted-foreground text-sm">
            No estimates set yet. Use the "Set Estimate" tab.
          </div>
        ) : (
          <div className="space-y-2">
            {myEstimates.slice(0, 10).map(e => (
              <div key={e.id} className="bg-card border rounded-lg p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{e.ownerFirstName} {e.ownerLastName}</p>
                  <p className="text-xs text-muted-foreground truncate">{e.address}, {e.city}</p>
                  {e.preferredDate && (
                    <p className="text-xs text-muted-foreground">{e.preferredDate} · {e.preferredTime}</p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge className={PRODUCT_BADGE[e.productInterest] ?? ""} variant="secondary">
                    {e.productInterest.replace("_", "/")}
                  </Badge>
                  <Badge className={STATUS_CHIP[e.status] ?? ""} variant="secondary">
                    {e.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Visits */}
      <div>
        <h3 className="text-sm font-bold mb-3">Recent Door Knocks</h3>
        {recentVisits.length === 0 ? (
          <div className="bg-card border rounded-lg p-6 text-center text-muted-foreground text-sm">
            No visits recorded yet.
          </div>
        ) : (
          <div className="space-y-2">
            {recentVisits.slice(0, 15).map(v => {
              const d = DISPOSITION_LABELS[v.disposition] ?? { label: v.disposition, cls: "bg-zinc-100 text-zinc-700" };
              const dt = new Date(v.timestamp);
              return (
                <div key={v.id} className="bg-card border rounded-lg p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">
                      {dt.toLocaleDateString()} {dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </p>
                    {v.notes && <p className="text-xs text-muted-foreground truncate">{v.notes}</p>}
                  </div>
                  <Badge className={d.cls} variant="secondary">{d.label}</Badge>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* My Flag Requests */}
      <div>
        <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
          <ShieldAlert size={14} className="text-amber-600" /> My Flag Requests
        </h3>
        {myFlags.length === 0 ? (
          <div className="bg-card border rounded-lg p-6 text-center text-muted-foreground text-sm">
            No flags submitted yet.
          </div>
        ) : (
          <div className="space-y-2">
            {myFlags.slice(0, 10).map(f => {
              const style = FLAG_STATUS_STYLES[f.status] ?? FLAG_STATUS_STYLES.pending;
              return (
                <div key={f.id} className="bg-card border rounded-lg p-3">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p className="text-xs font-medium">Property #{f.propertyId}</p>
                    <Badge className={style.badge} variant="secondary">{style.label}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{f.reason}</p>
                  {f.status === "denied" && f.reviewerNotes && (
                    <div className="mt-1.5 bg-red-50 dark:bg-red-950/30 rounded p-2">
                      <p className="text-xs text-red-700 dark:text-red-400">
                        Manager: {f.reviewerNotes}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PropertySheet — iOS-style bottom sheet shown when a pin is tapped
// ─────────────────────────────────────────────────────────────────────────────
function PropertySheet({ property, onClose, onKnockLogged, repId }: {
  property: any;
  onClose: () => void;
  onKnockLogged: () => void;
  repId: number;
}) {
  const { toast } = useToast();
  const [selectedDisp, setSelectedDisp] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [showFlagForm, setShowFlagForm] = useState(false);
  const [flagType, setFlagType] = useState('dnc');
  const [flagReason, setFlagReason] = useState('');

  const DISPOSITIONS = [
    { value: 'no_answer', label: 'No Answer', cls: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300' },
    { value: 'not_interested', label: 'Not Interested', cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
    { value: 'come_back_later', label: 'Come Back', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
    { value: 'owner_answered', label: 'Owner Home', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300' },
    { value: 'tenant_answered', label: 'Tenant Home', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300' },
    { value: 'appointment_set', label: 'Appt Set ✓', cls: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
    { value: 'inspection_requested', label: 'Inspection Req.', cls: 'bg-blue-200 text-blue-900 dark:bg-blue-900/60 dark:text-blue-200' },
    { value: 'needs_manager_review', label: 'Needs Review', cls: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300' },
  ];

  const logVisitMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/visits', data),
    onSuccess: () => { toast({ title: 'Visit logged' }); onKnockLogged(); },
    onError: () => toast({ title: 'Failed to log visit', variant: 'destructive' }),
  });

  const submitFlagMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/property-flags', data),
    onSuccess: () => { toast({ title: 'Flag submitted for manager review' }); onClose(); },
    onError: () => toast({ title: 'Failed to submit flag', variant: 'destructive' }),
  });

  const statusColors: Record<string, string> = {
    not_knocked: '#9CA3AF', knocked: '#3B82F6',
    appointment_set: '#10B981', dnc: '#EF4444',
    existing_customer: '#8B5CF6', dnc_pending: '#F59E0B',
  };

  const statusLabels: Record<string, string> = {
    not_knocked: 'Not Knocked', knocked: 'Knocked',
    appointment_set: 'Appointment Set', dnc: 'Do Not Knock',
    existing_customer: 'Existing Customer', dnc_pending: 'DNC Pending Review',
  };

  const isDNC = property.status === 'dnc' || property.isSuppressed;
  const isCustomer = property.status === 'existing_customer';

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      {/* Sheet */}
      <div className="relative bg-card rounded-t-2xl border-t shadow-2xl max-h-[85vh] overflow-y-auto">
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
        </div>

        <div className="px-4 pb-6 space-y-4">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-2">
              <div className="w-3 h-3 rounded-full mt-1 flex-shrink-0 border border-white/50"
                style={{ background: statusColors[property.status] || '#9CA3AF' }} />
              <div>
                <h3 className="font-bold text-base leading-tight">{property.address}</h3>
                <p className="text-xs text-muted-foreground">{property.city}, CO</p>
                <span className="text-xs font-medium mt-1 inline-block px-2 py-0.5 rounded-full"
                  style={{ background: (statusColors[property.status] || '#9CA3AF') + '22', color: statusColors[property.status] || '#9CA3AF' }}>
                  {statusLabels[property.status] || 'Unknown'}
                </span>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-muted text-muted-foreground">
              <X size={16} />
            </button>
          </div>

          {/* Property info */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            {property.ownerName && (
              <div className="bg-muted/40 rounded-lg p-2">
                <div className="text-muted-foreground mb-0.5">Owner</div>
                <div className="font-medium">{property.ownerName}</div>
              </div>
            )}
            <div className="bg-muted/40 rounded-lg p-2">
              <div className="text-muted-foreground mb-0.5">Occupancy</div>
              <div className="font-medium capitalize">{property.occupancyStatus?.replace(/_/g, ' ')}</div>
            </div>
            {property.totalKnocks > 0 && (
              <div className="bg-muted/40 rounded-lg p-2">
                <div className="text-muted-foreground mb-0.5">Prior Knocks</div>
                <div className="font-medium">{property.totalKnocks}x</div>
              </div>
            )}
            {property.lastDisposition && (
              <div className="bg-muted/40 rounded-lg p-2">
                <div className="text-muted-foreground mb-0.5">Last Result</div>
                <div className="font-medium capitalize">{property.lastDisposition.replace(/_/g, ' ')}</div>
              </div>
            )}
          </div>

          {/* DNC warning */}
          {isDNC && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
              <ShieldOff size={14} className="text-red-600 dark:text-red-400 flex-shrink-0" />
              <p className="text-xs text-red-800 dark:text-red-300 font-medium">
                Do Not Knock — this address is suppressed.
                {property.dncStatus === 'dnc_pending' && ' (Pending manager review)'}
              </p>
            </div>
          )}

          {/* Existing customer */}
          {isCustomer && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800">
              <CheckCircle size={14} className="text-purple-600 dark:text-purple-400 flex-shrink-0" />
              <p className="text-xs text-purple-800 dark:text-purple-300 font-medium">
                Existing customer — Endeavor has completed work here.
              </p>
            </div>
          )}

          {/* Log knock — only if not DNC or customer */}
          {!isDNC && !isCustomer && !showFlagForm && (
            <>
              <div>
                <p className="text-xs font-semibold mb-2">What happened?</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {DISPOSITIONS.map(d => (
                    <button
                      key={d.value}
                      className={`px-2 py-2.5 rounded-lg text-xs font-medium text-left transition-all border ${
                        selectedDisp === d.value ? 'ring-2 ring-primary border-primary' : 'border-transparent hover:border-border'
                      } ${d.cls}`}
                      onClick={() => setSelectedDisp(d.value)}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {selectedDisp && (
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Quick note (optional)..."
                  rows={2}
                  className="w-full text-xs rounded-lg border bg-muted/40 px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                />
              )}

              <div className="flex gap-2">
                <button
                  className="flex-1 py-3 rounded-xl text-xs font-semibold border hover:bg-muted transition-colors"
                  onClick={() => setShowFlagForm(true)}
                >
                  Flag Address
                </button>
                <button
                  disabled={!selectedDisp || logVisitMutation.isPending}
                  onClick={() => {
                    if (!selectedDisp) return;
                    logVisitMutation.mutate({
                      propertyId: property.id,
                      repId,
                      disposition: selectedDisp,
                      notes: notes || null,
                      lat: null, lng: null,
                      timestamp: new Date().toISOString(),
                    });
                  }}
                  className="flex-1 py-3 rounded-xl text-xs font-bold bg-primary text-primary-foreground disabled:opacity-50 transition-colors"
                >
                  {logVisitMutation.isPending ? 'Logging...' : 'Log Visit'}
                </button>
              </div>
            </>
          )}

          {/* Flag form */}
          {showFlagForm && (
            <div className="space-y-3">
              <p className="text-xs font-semibold">Flag this address</p>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { value: 'dnc', label: 'Do Not Knock' },
                  { value: 'hostile', label: 'Hostile Resident' },
                  { value: 'posted_no_trespassing', label: 'No Trespassing' },
                  { value: 'gated_no_access', label: 'Gated/No Access' },
                ].map(f => (
                  <button key={f.value}
                    className={`px-2 py-2 rounded-lg text-xs font-medium border transition-all ${
                      flagType === f.value ? 'bg-red-100 text-red-800 border-red-400 dark:bg-red-900/40 dark:text-red-300' : 'bg-muted/40 border-transparent'
                    }`}
                    onClick={() => setFlagType(f.value)}
                  >{f.label}</button>
                ))}
              </div>
              <textarea
                value={flagReason}
                onChange={e => setFlagReason(e.target.value)}
                placeholder="What happened at this door? (required)"
                rows={3}
                className="w-full text-xs rounded-lg border bg-muted/40 px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <div className="flex gap-2">
                <button className="flex-1 py-2.5 rounded-xl text-xs border hover:bg-muted" onClick={() => setShowFlagForm(false)}>Cancel</button>
                <button
                  disabled={flagReason.length < 10 || submitFlagMutation.isPending}
                  onClick={() => submitFlagMutation.mutate({ propertyId: property.id, flagType, reason: flagReason })}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-red-600 text-white disabled:opacity-50"
                >{submitFlagMutation.isPending ? 'Submitting...' : 'Submit for Review'}</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MapTab — interactive map of today's assigned blocks
// ─────────────────────────────────────────────────────────────────────────────
function MapTab({ userId }: { userId: number }) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [selectedProperty, setSelectedProperty] = useState<any>(null);
  const [showKnockSheet, setShowKnockSheet] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);

  const { data: mapData, isLoading, refetch } = useQuery<any>({
    queryKey: ['/api/map/my-blocks'],
    queryFn: () => apiRequest('GET', '/api/map/my-blocks').then(r => r.json()),
  });

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [-104.9441, 39.7392], // Denver default
      zoom: 14,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new maplibregl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true },
      trackUserLocation: true,
    }), 'top-right');
    map.on('load', () => setMapLoaded(true));
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  // Load property markers when data arrives
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !mapData?.features?.length) return;

    // Remove existing layers/sources
    ['properties-markers', 'properties-labels'].forEach(id => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    if (map.getSource('properties')) map.removeSource('properties');

    // Add GeoJSON source
    map.addSource('properties', {
      type: 'geojson',
      data: mapData,
    });

    // Circle layer — color by status
    map.addLayer({
      id: 'properties-markers',
      type: 'circle',
      source: 'properties',
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          12, 6,
          16, 12,
          18, 16,
        ],
        'circle-color': ['get', 'color'],
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
        'circle-opacity': 0.9,
      },
    });

    // House number labels at high zoom
    map.addLayer({
      id: 'properties-labels',
      type: 'symbol',
      source: 'properties',
      minzoom: 16,
      layout: {
        'text-field': ['slice', ['get', 'address'], 0, 4],
        'text-size': 9,
        'text-offset': [0, -1.8],
        'text-anchor': 'bottom',
      },
      paint: {
        'text-color': '#1B2A4A',
        'text-halo-color': '#ffffff',
        'text-halo-width': 1,
      },
    });

    // Fit map to show all markers
    if (mapData.features.length > 0) {
      const coords = mapData.features.map((f: any) => f.geometry.coordinates as [number, number]);
      const bounds = coords.reduce(
        (b: maplibregl.LngLatBounds, c: [number, number]) => b.extend(c),
        new maplibregl.LngLatBounds(coords[0], coords[0])
      );
      map.fitBounds(bounds, { padding: 48, maxZoom: 16 });
    }

    // Tap handler — show property detail sheet
    map.on('click', 'properties-markers', (e) => {
      if (!e.features?.length) return;
      const props = e.features[0].properties;
      setSelectedProperty(props);
      setShowKnockSheet(true);
    });

    map.on('mouseenter', 'properties-markers', () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'properties-markers', () => {
      map.getCanvas().style.cursor = '';
    });
  }, [mapLoaded, mapData]);

  const legend = [
    { color: '#9CA3AF', label: 'Not Knocked' },
    { color: '#3B82F6', label: 'Knocked' },
    { color: '#10B981', label: 'Appt Set' },
    { color: '#EF4444', label: 'DNC' },
    { color: '#8B5CF6', label: 'Our Customer' },
    { color: '#F59E0B', label: 'Pending Review' },
  ];

  return (
    <div className="relative" style={{ height: 'calc(100dvh - 120px)' }}>
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-background z-10">
          <div className="flex flex-col items-center gap-2">
            <div className="w-8 h-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-xs text-muted-foreground">Loading map...</p>
          </div>
        </div>
      )}

      {/* Map container */}
      <div ref={mapContainer} className="w-full h-full" />

      {/* Empty state overlay */}
      {!isLoading && mapData && mapData.features?.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-card/95 backdrop-blur rounded-xl border shadow-lg p-6 text-center max-w-[240px]">
            <Map size={28} className="mx-auto text-muted-foreground mb-2 opacity-50" />
            <p className="text-sm font-medium">No blocks assigned today</p>
            <p className="text-xs text-muted-foreground mt-1">Your manager will assign blocks for today's route.</p>
          </div>
        </div>
      )}

      {/* Legend overlay */}
      <div className="absolute bottom-4 left-2 bg-card/95 backdrop-blur rounded-lg border p-2 shadow-lg">
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          {legend.map(l => (
            <div key={l.label} className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full flex-shrink-0 border border-white/50" style={{ background: l.color }} />
              <span className="text-xs text-muted-foreground">{l.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Property count overlay */}
      {mapData && (
        <div className="absolute top-2 left-2 bg-card/95 backdrop-blur rounded-lg border px-2.5 py-1.5 shadow-lg">
          <p className="text-xs font-semibold">{mapData.features?.length ?? 0} properties</p>
          <p className="text-xs text-muted-foreground">
            {mapData.features?.filter((f: any) =>
              f.properties.status === 'knocked' || f.properties.status === 'appointment_set'
            ).length ?? 0} knocked
          </p>
        </div>
      )}

      {/* Property detail bottom sheet */}
      {showKnockSheet && selectedProperty && (
        <PropertySheet
          property={selectedProperty}
          onClose={() => { setShowKnockSheet(false); setSelectedProperty(null); }}
          onKnockLogged={() => { refetch(); setShowKnockSheet(false); setSelectedProperty(null); }}
          repId={userId}
        />
      )}
    </div>
  );
}
