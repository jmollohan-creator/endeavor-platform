import { useState, useEffect, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Phone, PhoneCall, PhoneOff, PhoneMissed, Clock, AlertTriangle,
  CheckCircle, User, Home, RefreshCw, Calendar, MapPin,
  Zap, TrendingUp, Voicemail, ChevronRight
} from "lucide-react";
import LiveScrub from "./LiveScrub";
import ConfirmationCall from "./ConfirmationCall";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function timeSince(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m ago`;
  if (m === 0) return "just now";
  return `${m} min ago`;
}

function hoursLabel(hours: number | null): string {
  if (hours === null) return "—";
  if (hours < 0) return "OVERDUE";
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `In ${h}h ${m}m`;
}

function hoursColor(hours: number | null): string {
  if (hours === null) return "text-muted-foreground";
  if (hours < 0) return "text-red-600 dark:text-red-400 font-bold";
  if (hours < 4) return "text-red-600 dark:text-red-400 font-bold";
  if (hours < 12) return "text-amber-600 dark:text-amber-400 font-semibold";
  return "text-blue-600 dark:text-blue-400";
}

const PRODUCT_COLORS: Record<string, string> = {
  roofing: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  siding: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  windows: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
  windows_doors: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
  doors: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  multi: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400",
};

const PRODUCT_LABELS: Record<string, string> = {
  roofing: "Roofing",
  siding: "Siding",
  windows: "Windows",
  windows_doors: "Windows/Doors",
  doors: "Doors",
  multi: "Multi-Product",
};

// ─── KPI bar ──────────────────────────────────────────────────────────────────
function KpiBar({ summary }: { summary: any }) {
  if (!summary) {
    return (
      <div className="grid grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-20 rounded-lg" />
        ))}
      </div>
    );
  }

  const kpis = [
    { label: "Scrub Queue", value: summary.scrubQueue, icon: Zap, color: "text-teal-600 dark:text-teal-400", bg: "bg-teal-50 dark:bg-teal-900/20" },
    { label: "Scrub Pass Rate", value: `${summary.scrubPassRate}%`, icon: TrendingUp, color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-50 dark:bg-blue-900/20" },
    { label: "Confirm Queue", value: summary.confirmationQueue, icon: PhoneCall, color: "text-purple-600 dark:text-purple-400", bg: "bg-purple-50 dark:bg-purple-900/20" },
    { label: "Confirm Rate", value: `${summary.confirmationRate}%`, icon: CheckCircle, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-50 dark:bg-emerald-900/20" },
    { label: "Expiring Soon", value: summary.appointmentsAt24HourWindow, icon: AlertTriangle, color: "text-red-600 dark:text-red-400", bg: "bg-red-50 dark:bg-red-900/20" },
  ];

  return (
    <div className="grid grid-cols-5 gap-3">
      {kpis.map(({ label, value, icon: Icon, color, bg }) => (
        <div key={label} className={`${bg} rounded-lg p-3 flex items-center gap-3`}>
          <div className={`w-9 h-9 rounded-lg bg-card flex items-center justify-center ${color}`}>
            <Icon size={18} />
          </div>
          <div>
            <div className="text-lg font-bold leading-none">{value}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Scrub Queue Card ─────────────────────────────────────────────────────────
function ScrubCard({ appt, onScrub }: { appt: any; onScrub: (appt: any) => void }) {
  return (
    <div className="bg-card border rounded-lg p-4 hover:border-teal-400 transition-colors">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <div className="font-semibold text-sm">
            {appt.ownerFirstName} {appt.ownerLastName}
          </div>
          <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
            <MapPin size={10} />
            {appt.address}, {appt.city}
          </div>
        </div>
        <Badge className={`text-xs shrink-0 ${PRODUCT_COLORS[appt.productInterest] || "bg-zinc-100 text-zinc-700"}`}>
          {PRODUCT_LABELS[appt.productInterest] || appt.productInterest}
        </Badge>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground mb-3">
        <div className="flex items-center gap-1">
          <User size={10} />
          <span>Rep: {appt.rep?.name || "—"}</span>
        </div>
        <div className="flex items-center gap-1">
          <Clock size={10} />
          <span>{timeSince(appt.createdAt)}</span>
        </div>
        {appt.property && (
          <>
            <div className="flex items-center gap-1">
              <Home size={10} />
              <span>{appt.property.ownerType || "single family"}</span>
            </div>
            <div>
              {appt.scrubAttempts > 0 && (
                <span className="text-amber-600 dark:text-amber-400">
                  Attempt #{appt.scrubAttempts + 1}
                </span>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          className="flex-1 bg-teal-600 hover:bg-teal-700 text-white"
          onClick={() => onScrub(appt)}
        >
          <PhoneCall size={14} className="mr-1.5" />
          Start Scrub
        </Button>
        {appt.ownerPhone && (
          <div className="text-xs text-muted-foreground font-mono bg-muted px-2 py-1 rounded">
            {appt.ownerPhone}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Confirmation Queue Card ──────────────────────────────────────────────────
function ConfirmCard({ appt, onCall }: { appt: any; onCall: (appt: any) => void }) {
  const urgency = appt.hoursUntilAppointment !== null && appt.hoursUntilAppointment < 4 ? "red"
    : appt.hoursUntilAppointment !== null && appt.hoursUntilAppointment < 12 ? "amber" : "blue";

  const borderColor = urgency === "red" ? "border-red-300 dark:border-red-800"
    : urgency === "amber" ? "border-amber-300 dark:border-amber-800"
    : "border-border";

  return (
    <div className={`bg-card border rounded-lg p-4 ${borderColor} hover:border-blue-400 transition-colors`}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <div className="font-semibold text-sm">
            {appt.ownerFirstName} {appt.ownerLastName}
          </div>
          <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
            <MapPin size={10} />
            {appt.address}, {appt.city}
          </div>
        </div>
        <div className={`text-xs font-semibold ${hoursColor(appt.hoursUntilAppointment)} shrink-0`}>
          {hoursLabel(appt.hoursUntilAppointment)}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 text-xs text-muted-foreground mb-3">
        <div className="flex items-center gap-1">
          <Phone size={10} />
          <span className="font-mono">{appt.ownerPhone}</span>
        </div>
        <div className="flex items-center gap-1">
          <Calendar size={10} />
          <span>{appt.preferredDate} {appt.preferredTime}</span>
        </div>
        {appt.spouseFirstName && (
          <div className="flex items-center gap-1 col-span-2">
            <User size={10} />
            <span>Spouse: {appt.spouseFirstName} {appt.spouseLastName}</span>
          </div>
        )}
        {appt.confirmAttempts > 0 && (
          <div className="col-span-2 flex items-center gap-1">
            <PhoneMissed size={10} className="text-amber-500" />
            <span className="text-amber-600 dark:text-amber-400">
              {appt.confirmAttempts} attempt{appt.confirmAttempts !== 1 ? "s" : ""} — {appt.lastConfirmResult}
            </span>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <Button
          size="sm"
          className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
          onClick={() => onCall(appt)}
        >
          <PhoneCall size={14} className="mr-1.5" />
          Call to Confirm
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="gap-1"
          onClick={() => onCall({ ...appt, quickVoicemail: true })}
          title="Leave voicemail"
        >
          <Voicemail size={14} />
        </Button>
      </div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export default function CallCenterDashboard() {
  const queryClient = useQueryClient();
  const [scrubTarget, setScrubTarget] = useState<any>(null);
  const [confirmTarget, setConfirmTarget] = useState<any>(null);
  const [lastRefresh, setLastRefresh] = useState(Date.now());

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: ["/api/scrub-queue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/confirmation-queue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/call-center/summary"] });
      setLastRefresh(Date.now());
    }, 30000);
    return () => clearInterval(timer);
  }, [queryClient]);

  const refresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["/api/scrub-queue"] });
    queryClient.invalidateQueries({ queryKey: ["/api/confirmation-queue"] });
    queryClient.invalidateQueries({ queryKey: ["/api/call-center/summary"] });
    setLastRefresh(Date.now());
  }, [queryClient]);

  const { data: scrubQueue, isLoading: scrubLoading } = useQuery<any[]>({
    queryKey: ["/api/scrub-queue"],
    refetchInterval: 30000,
  });

  const { data: confirmQueue, isLoading: confirmLoading } = useQuery<any[]>({
    queryKey: ["/api/confirmation-queue"],
    refetchInterval: 30000,
  });

  const { data: summary } = useQuery<any>({
    queryKey: ["/api/call-center/summary"],
    refetchInterval: 30000,
  });

  // Partition confirmation queue into sections
  const expiringSoon = confirmQueue?.filter(a => a.isExpiring) ?? [];
  const noContactRetry = confirmQueue?.filter(a => !a.isExpiring && a.lastConfirmResult === "no_contact") ?? [];
  const pendingFirst = confirmQueue?.filter(a => !a.isExpiring && a.confirmAttempts === 0) ?? [];

  return (
    <div className="p-6 space-y-5 max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold font-display">Call Center</h1>
          <p className="text-sm text-muted-foreground">Live scrubs and confirmation calls</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            Refreshes every 30s
          </span>
          <Button variant="outline" size="sm" onClick={refresh} className="gap-2">
            <RefreshCw size={14} />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Bar */}
      <KpiBar summary={summary} />

      {/* Two-Column Layout */}
      <div className="grid grid-cols-2 gap-6">

        {/* LEFT — Scrub Queue */}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-500"></span>
              </span>
              <h2 className="font-semibold text-base">Live Scrub Queue</h2>
            </div>
            <Badge className="bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400 text-xs">
              {scrubQueue?.length ?? 0}
            </Badge>
          </div>

          {scrubLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-36 rounded-lg" />
              ))}
            </div>
          ) : scrubQueue?.length === 0 ? (
            <div className="bg-card border rounded-lg p-8 text-center">
              <CheckCircle size={32} className="mx-auto text-teal-500 mb-2" />
              <p className="font-medium text-sm">No appointments waiting for scrub.</p>
              <p className="text-xs text-muted-foreground mt-1">Great work! Check back soon.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Sort oldest first */}
              {[...(scrubQueue || [])].sort((a, b) =>
                new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
              ).map((appt) => (
                <ScrubCard key={appt.id} appt={appt} onScrub={setScrubTarget} />
              ))}
            </div>
          )}
        </div>

        {/* RIGHT — Confirmation Queue */}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <h2 className="font-semibold text-base">Confirmation Queue</h2>
            <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 text-xs">
              {confirmQueue?.length ?? 0}
            </Badge>
          </div>

          {confirmLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-36 rounded-lg" />
              ))}
            </div>
          ) : confirmQueue?.length === 0 ? (
            <div className="bg-card border rounded-lg p-8 text-center">
              <CheckCircle size={32} className="mx-auto text-blue-500 mb-2" />
              <p className="font-medium text-sm">No appointments in confirmation queue.</p>
              <p className="text-xs text-muted-foreground mt-1">All caught up!</p>
            </div>
          ) : (
            <div className="space-y-4">

              {/* Expiring Soon (red) */}
              {expiringSoon.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-wider">
                    <AlertTriangle size={12} />
                    Expiring Soon — Act Now
                  </div>
                  {expiringSoon.map(appt => (
                    <ConfirmCard key={appt.id} appt={appt} onCall={setConfirmTarget} />
                  ))}
                </div>
              )}

              {/* No Contact — Retry (amber) */}
              {noContactRetry.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                    <PhoneMissed size={12} />
                    No Contact — Retry
                  </div>
                  {noContactRetry.map(appt => (
                    <ConfirmCard key={appt.id} appt={appt} onCall={setConfirmTarget} />
                  ))}
                </div>
              )}

              {/* Pending First Call (blue) */}
              {pendingFirst.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                    <ChevronRight size={12} />
                    Pending First Call
                  </div>
                  {pendingFirst.map(appt => (
                    <ConfirmCard key={appt.id} appt={appt} onCall={setConfirmTarget} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

      </div>

      {/* Modals */}
      {scrubTarget && (
        <LiveScrub
          appointment={scrubTarget}
          onClose={() => { setScrubTarget(null); refresh(); }}
        />
      )}
      {confirmTarget && (
        <ConfirmationCall
          appointment={confirmTarget}
          quickVoicemail={confirmTarget.quickVoicemail}
          onClose={() => { setConfirmTarget(null); refresh(); }}
        />
      )}
    </div>
  );
}
