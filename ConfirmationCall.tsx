import { useState, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertTriangle, CheckCircle, Clock, PhoneMissed, XCircle,
  User, MapPin, Calendar, Phone, Voicemail, RefreshCw
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";

interface ConfirmationCallProps {
  appointment: any;
  quickVoicemail?: boolean;
  onClose: () => void;
}

// ─── Script callout box ───────────────────────────────────────────────────────
function ScriptBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg p-3 text-sm text-blue-800 dark:text-blue-200">
      <div className="text-xs font-semibold mb-1 text-blue-600 dark:text-blue-400 uppercase tracking-wide">
        Say this:
      </div>
      <div className="italic">{children}</div>
    </div>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────
function SectionHeader({ icon: Icon, title, step }: { icon: React.ElementType; title: string; step: number }) {
  return (
    <div className="flex items-center gap-3 pb-2 border-b">
      <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-700 dark:text-blue-300 text-xs font-bold shrink-0">
        {step}
      </div>
      <Icon size={16} className="text-muted-foreground shrink-0" />
      <h3 className="font-semibold text-sm">{title}</h3>
    </div>
  );
}

// ─── Live countdown ───────────────────────────────────────────────────────────
function AppointmentCountdown({ hoursUntil }: { hoursUntil: number | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(iv);
  }, []);

  if (hoursUntil === null) return null;

  const h = Math.floor(Math.abs(hoursUntil));
  const m = Math.round((Math.abs(hoursUntil) - h) * 60);
  const isOverdue = hoursUntil < 0;
  const isUrgent = hoursUntil < 4;
  const isWarning = hoursUntil < 12;

  const colorClass = isOverdue ? "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700"
    : isUrgent ? "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700"
    : isWarning ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700"
    : "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700";

  return (
    <div className={`border rounded-lg px-4 py-3 flex items-center gap-3 ${colorClass}`}>
      <Clock size={20} />
      <div>
        <div className="font-bold text-lg leading-none">
          {isOverdue ? "OVERDUE" : `In ${h}h ${m}m`}
        </div>
        <div className="text-xs opacity-80 mt-0.5">
          {isOverdue ? "Appointment window has passed" : isUrgent ? "Urgent — call now!" : isWarning ? "Approaching window" : "Appointment window"}
        </div>
      </div>
    </div>
  );
}

// ─── YesNo toggle ─────────────────────────────────────────────────────────────
function YesNoToggle({
  value, onChange, yesLabel = "YES", noLabel = "NO"
}: { value: boolean | null; onChange: (v: boolean) => void; yesLabel?: string; noLabel?: string }) {
  return (
    <div className="flex gap-3">
      <button type="button"
        onClick={() => onChange(true)}
        className={`flex-1 py-2.5 rounded-lg border font-semibold text-sm transition-all ${
          value === true ? "bg-emerald-600 text-white border-emerald-600" : "border-border text-muted-foreground hover:border-emerald-400"
        }`}
      >{yesLabel}</button>
      <button type="button"
        onClick={() => onChange(false)}
        className={`flex-1 py-2.5 rounded-lg border font-semibold text-sm transition-all ${
          value === false ? "bg-red-600 text-white border-red-600" : "border-border text-muted-foreground hover:border-red-400"
        }`}
      >{noLabel}</button>
    </div>
  );
}

// ─── Big outcome button ───────────────────────────────────────────────────────
function OutcomeButton({ label, icon: Icon, color, selected, onClick, subLabel }: {
  label: string; icon: React.ElementType; color: string; selected: boolean; onClick: () => void; subLabel?: string;
}) {
  return (
    <button type="button" onClick={onClick}
      className={`flex-1 flex flex-col items-center gap-2 p-4 rounded-xl border-2 font-semibold text-sm transition-all min-h-[80px] ${
        selected ? `${color} border-current shadow-sm` : "border-border text-muted-foreground hover:border-gray-400"
      }`}
    >
      <Icon size={22} />
      <span className="text-center leading-tight">{label}</span>
      {subLabel && <span className="text-xs font-normal opacity-70">{subLabel}</span>}
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function ConfirmationCall({ appointment, quickVoicemail = false, onClose }: ConfirmationCallProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Load prior confirmation calls to get attempt count
  const { data: priorCalls } = useQuery<any[]>({
    queryKey: [`/api/confirmation-calls/${appointment.id}`],
    queryFn: () => fetch(`/api/confirmation-calls/${appointment.id}`).then(r => r.json()),
  });

  const attemptNumber = (priorCalls?.length ?? 0) + 1;

  // Get scrub record for pre-filled data
  const { data: scrubCalls } = useQuery<any[]>({
    queryKey: [`/api/scrub-calls/${appointment.id}`],
    queryFn: () => fetch(`/api/scrub-calls/${appointment.id}`).then(r => r.json()),
  });
  const latestScrub = scrubCalls?.[0];

  // Appointment time info
  const apptTimeStr = appointment.preferredDate
    ? `${appointment.preferredDate} ${
        appointment.preferredTime === "morning" ? "9:00 AM"
        : appointment.preferredTime === "afternoon" ? "1:00 PM"
        : appointment.preferredTime === "evening" ? "6:00 PM"
        : appointment.preferredTime
      }`
    : "—";

  // 24-hour check
  const within24h = appointment.hoursUntilAppointment !== null
    ? (appointment.hoursUntilAppointment > 0 && appointment.hoursUntilAppointment <= 24)
    : false;

  const [form, setForm] = useState<any>({
    addressVerified: null as boolean | null,
    scopeUnchanged: null as boolean | null,
    scopeChanges: "",
    bothHomeDM: null as boolean | null,
    bothHomeTime: null as boolean | null,
    noTimeConflict: null as boolean | null,
    noMaterialChanges: null as boolean | null,
    result: quickVoicemail ? "no_contact" : null as string | null,
    voicemailLeft: quickVoicemail,
    cancellationReason: "",
    rescheduleNotes: "",
    notes: "",
  });

  const setF = (key: string, val: any) => setForm((f: any) => ({ ...f, [key]: val }));

  const mutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/confirmation-calls", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/confirmation-queue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/call-center/summary"] });
    },
  });

  const [submitted, setSubmitted] = useState<any>(null);

  // Auto-submit if quickVoicemail
  useEffect(() => {
    if (quickVoicemail) {
      // Pre-fill the result
    }
  }, [quickVoicemail]);

  const handleSubmit = async () => {
    if (!form.result) {
      toast({ title: "Select an outcome", variant: "destructive" });
      return;
    }
    if (form.result === "cancelled" && !form.cancellationReason) {
      toast({ title: "Cancellation reason required", variant: "destructive" });
      return;
    }

    const addressVerified = form.addressVerified === true ? 1 : 0;
    const scopeVerified = form.scopeUnchanged === true ? 1 : 0;
    const decisionMakerVerified = form.bothHomeDM === true ? 1 : 0;
    const timeVerified = (form.bothHomeTime === true && form.noTimeConflict === true) ? 1 : 0;
    const noMaterialChanges = (form.scopeUnchanged === true && form.bothHomeDM === true) ? 1 : 0;

    const payload = {
      appointmentId: appointment.id,
      agentId: user?.id,
      attemptNumber,
      addressVerified,
      scopeVerified,
      decisionMakerVerified,
      timeVerified,
      noMaterialChanges,
      appointmentWindowStart: appointment.preferredDate ? `${appointment.preferredDate}T${
        appointment.preferredTime === "morning" ? "09:00" :
        appointment.preferredTime === "afternoon" ? "13:00" :
        appointment.preferredTime === "evening" ? "18:00" : "12:00"
      }:00` : null,
      result: form.result,
      voicemailLeft: form.voicemailLeft ? 1 : 0,
      cancellationReason: form.cancellationReason || null,
      rescheduleNotes: form.rescheduleNotes || null,
      notes: form.notes || null,
      completedAt: new Date().toISOString(),
    };

    try {
      await mutation.mutateAsync(payload);
      setSubmitted({ result: form.result });
    } catch (err) {
      toast({ title: "Error submitting", description: String(err), variant: "destructive" });
    }
  };

  // Success screen
  if (submitted) {
    const resultMeta: Record<string, { icon: React.ElementType; color: string; title: string; msg: string }> = {
      confirmed: { icon: CheckCircle, color: "text-emerald-600 dark:text-emerald-400", title: "Confirmed!", msg: "Appointment is confirmed and ready for dispatch." },
      cancelled: { icon: XCircle, color: "text-red-600 dark:text-red-400", title: "Cancelled", msg: "Appointment has been cancelled and removed from queue." },
      reschedule_required: { icon: Clock, color: "text-amber-600 dark:text-amber-400", title: "Reschedule Required", msg: "Appointment needs to be rescheduled." },
      no_contact: { icon: PhoneMissed, color: "text-gray-500", title: "No Contact", msg: `Attempt #${attemptNumber} logged. Call again in ~1 hour.` },
    };
    const m = resultMeta[submitted.result] || resultMeta.no_contact;
    const IconComp = m.icon;
    return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent className="max-w-md">
          <div className="flex flex-col items-center text-center py-6 gap-4">
            <div className={`w-20 h-20 rounded-full bg-muted flex items-center justify-center`}>
              <IconComp size={40} className={m.color} />
            </div>
            <div>
              <h2 className={`text-xl font-bold ${m.color}`}>{m.title}</h2>
              <p className="text-muted-foreground mt-1">
                {appointment.ownerFirstName} {appointment.ownerLastName}
              </p>
              <p className="text-sm mt-2">{m.msg}</p>
              {submitted.result === "no_contact" && (
                <div className="mt-3 bg-muted rounded-lg p-3 text-xs text-left text-muted-foreground">
                  <strong>Call cycle rule:</strong> Call at least once per hour. Fall out 2 hours before appointment if still no contact.
                </div>
              )}
              {submitted.result === "confirmed" && (
                <div className="mt-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  Rep will be assigned to this appointment on the calendar.
                </div>
              )}
            </div>
            <Button onClick={onClose} className="w-full">Close</Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="text-base font-bold">
              Confirmation Call — {appointment.ownerFirstName} {appointment.ownerLastName}
            </DialogTitle>
            <span className="text-xs bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 px-2.5 py-1 rounded-full font-medium">
              Attempt #{attemptNumber}
            </span>
          </div>
          <div className="text-xs text-muted-foreground flex items-center gap-3">
            <span className="flex items-center gap-1"><MapPin size={10} />{appointment.address}, {appointment.city}</span>
            <span className="flex items-center gap-1"><Phone size={10} />{appointment.ownerPhone}</span>
          </div>
        </DialogHeader>

        <div className="space-y-6 pb-2">

          {/* Appointment countdown */}
          <AppointmentCountdown hoursUntil={appointment.hoursUntilAppointment} />

          {/* 24-hour warning */}
          {!within24h && appointment.hoursUntilAppointment !== null && appointment.hoursUntilAppointment > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg p-3 flex items-start gap-2">
              <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-700 dark:text-amber-300">
                <span className="font-semibold">Outside 24-hour window.</span> Confirmation calls should be made within 24 hours of the appointment window. This call will be flagged as outside the window.
              </div>
            </div>
          )}

          {/* SECTION 1 — Identity Re-Verification */}
          <div className="space-y-4">
            <SectionHeader icon={User} title="Identity Re-Verification" step={1} />
            <ScriptBox>
              "Hey, this is {user?.name || "[Agent Name]"} with Endeavor Exteriors, I was calling to confirm your address for the free estimate {appointment.preferredTime === "morning" ? "this morning" : appointment.preferredTime === "afternoon" ? "this afternoon" : "this evening"}..."
            </ScriptBox>

            <div className="bg-muted/50 rounded-lg p-3 space-y-1 text-sm">
              <div className="flex items-center gap-2">
                <MapPin size={13} className="text-muted-foreground" />
                <span className="font-medium">{appointment.address}, {appointment.city}, {appointment.state} {appointment.zip}</span>
              </div>
              {latestScrub && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Home size={12} />
                  <span>{latestScrub.homeType?.replace("_", " ")} · Built {latestScrub.homeAge} · Owned {latestScrub.yearsOwned}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium">Address and ownership confirmed?</Label>
              <YesNoToggle
                value={form.addressVerified}
                onChange={v => setF("addressVerified", v)}
                yesLabel="YES — Confirmed"
                noLabel="NO — Changed"
              />
            </div>
          </div>

          {/* SECTION 2 — Scope Re-Verification */}
          <div className="space-y-4">
            <SectionHeader icon={RefreshCw} title="Scope Re-Verification" step={2} />
            <ScriptBox>
              "And to ensure that I send the correct representative out for that free estimate, what exactly are we giving you an estimate on?"
            </ScriptBox>

            <div className="bg-muted/50 rounded-lg p-3 text-sm">
              <div className="text-xs text-muted-foreground mb-1">Scope from scrub call</div>
              <div className="font-medium capitalize">{appointment.productInterest?.replace("_", " ")}</div>
              {latestScrub?.scopeNotes && (
                <div className="text-xs text-muted-foreground mt-1">{latestScrub.scopeNotes}</div>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium">Scope unchanged?</Label>
              <YesNoToggle
                value={form.scopeUnchanged}
                onChange={v => setF("scopeUnchanged", v)}
                yesLabel="YES — Same"
                noLabel="NO — Changed"
              />
              {form.scopeUnchanged === false && (
                <div className="space-y-1.5 mt-2">
                  <Label className="text-xs">Describe changes</Label>
                  <Textarea
                    value={form.scopeChanges}
                    onChange={e => setF("scopeChanges", e.target.value)}
                    placeholder="What changed from the original scope?"
                    rows={2}
                  />
                </div>
              )}
            </div>
          </div>

          {/* SECTION 3 — Decision Makers */}
          <div className="space-y-4">
            <SectionHeader icon={User} title="Decision Makers Re-Verification" step={3} />
            <ScriptBox>
              "I do see here that it's you{appointment.spouseFirstName ? ` and ${appointment.spouseFirstName}` : latestScrub?.spouseName ? ` and ${latestScrub.spouseName}` : ""} on the file — other than you{appointment.spouseFirstName ? " two" : ""}, does anyone else own the home?"
            </ScriptBox>

            {(appointment.spouseFirstName || latestScrub?.spouseName) && (
              <div className="bg-muted/50 rounded-lg p-3 text-sm flex items-center gap-2">
                <User size={14} className="text-muted-foreground" />
                <span>Co-owner/Spouse: <strong>{appointment.spouseFirstName ? `${appointment.spouseFirstName} ${appointment.spouseLastName || ""}`.trim() : latestScrub?.spouseName}</strong></span>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs font-medium">Both homeowners still confirmed present?</Label>
              <div className="flex gap-3">
                <button type="button"
                  onClick={() => setF("bothHomeDM", true)}
                  className={`flex-1 py-3 rounded-xl border-2 font-semibold text-sm transition-all ${
                    form.bothHomeDM === true ? "bg-emerald-600 text-white border-emerald-600" : "border-border text-muted-foreground hover:border-emerald-400"
                  }`}
                >YES — Both will be there</button>
                <button type="button"
                  onClick={() => setF("bothHomeDM", false)}
                  className={`flex-1 py-3 rounded-xl border-2 font-semibold text-sm transition-all ${
                    form.bothHomeDM === false ? "bg-red-600 text-white border-red-600" : "border-border text-muted-foreground hover:border-red-400"
                  }`}
                >NO — One-legged</button>
              </div>
              {form.bothHomeDM === false && (
                <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg p-3 flex items-start gap-2">
                  <AlertTriangle size={14} className="text-red-600 shrink-0 mt-0.5" />
                  <div className="text-sm text-red-700 dark:text-red-300">
                    <span className="font-semibold">One-legged appointment risk.</span> Both decision makers must be present. Address this now or reschedule.
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* SECTION 4 — Time */}
          <div className="space-y-4">
            <SectionHeader icon={Clock} title="Time Re-Verification" step={4} />

            <div className="bg-muted/50 rounded-lg p-3 flex items-center gap-3">
              <Calendar size={16} className="text-muted-foreground" />
              <div>
                <div className="text-xs text-muted-foreground">Appointment</div>
                <div className="font-semibold text-sm">{apptTimeStr}</div>
              </div>
            </div>

            <ScriptBox>
              "It looks like we have the appointment for {apptTimeStr} — will both you and your {appointment.spouseFirstName || latestScrub?.spouseName || "co-owner"} be home by that time?"
            </ScriptBox>

            <div className="space-y-3">
              <div className="space-y-2">
                <Label className="text-xs font-medium">Both homeowners will be home on time?</Label>
                <YesNoToggle
                  value={form.bothHomeTime}
                  onChange={v => setF("bothHomeTime", v)}
                  yesLabel="YES"
                  noLabel="NO"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">Any plans that would interfere with 3 hours?</Label>
                <div className="flex gap-3">
                  <button type="button"
                    onClick={() => setF("noTimeConflict", true)}
                    className={`flex-1 py-2.5 rounded-lg border font-semibold text-sm transition-all ${
                      form.noTimeConflict === true ? "bg-emerald-600 text-white border-emerald-600" : "border-border text-muted-foreground"
                    }`}
                  >NO — Clear schedule</button>
                  <button type="button"
                    onClick={() => setF("noTimeConflict", false)}
                    className={`flex-1 py-2.5 rounded-lg border font-semibold text-sm transition-all ${
                      form.noTimeConflict === false ? "bg-amber-500 text-white border-amber-500" : "border-border text-muted-foreground"
                    }`}
                  >YES — Conflict</button>
                </div>
                {form.noTimeConflict === false && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                    <AlertTriangle size={11} /> Address the conflict — if unresolved, reschedule.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 5 — Outcome */}
          <div className="space-y-4">
            <SectionHeader icon={CheckCircle} title="Outcome" step={5} />

            {/* Verification summary */}
            <div className="grid grid-cols-4 gap-2 text-xs">
              {[
                { label: "Address", ok: form.addressVerified === true },
                { label: "Scope", ok: form.scopeUnchanged === true },
                { label: "Decision Makers", ok: form.bothHomeDM === true },
                { label: "Time", ok: form.bothHomeTime === true && form.noTimeConflict === true },
              ].map(({ label, ok }) => (
                <div key={label} className={`flex items-center gap-1.5 px-2 py-1.5 rounded ${ok ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}>
                  {ok ? <CheckCircle size={11} /> : <div className="w-3 h-3 rounded-full border-2 border-muted-foreground/40" />}
                  {label}
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <OutcomeButton
                label="CONFIRMED"
                icon={CheckCircle}
                color="text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400"
                selected={form.result === "confirmed"}
                onClick={() => setF("result", "confirmed")}
              />
              <OutcomeButton
                label="CANCELLED"
                icon={XCircle}
                color="text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border-red-400"
                selected={form.result === "cancelled"}
                onClick={() => setF("result", "cancelled")}
              />
              <OutcomeButton
                label="RESCHEDULE"
                icon={Clock}
                color="text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border-amber-400"
                selected={form.result === "reschedule_required"}
                onClick={() => setF("result", "reschedule_required")}
              />
              <OutcomeButton
                label="NO CONTACT"
                icon={PhoneMissed}
                color="text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-900/30 border-gray-400"
                selected={form.result === "no_contact"}
                onClick={() => setF("result", "no_contact")}
                subLabel="No answer"
              />
            </div>

            {/* Voicemail toggle for no_contact */}
            {form.result === "no_contact" && (
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm cursor-pointer p-3 bg-muted/50 rounded-lg">
                  <Checkbox
                    checked={!!form.voicemailLeft}
                    onCheckedChange={v => setF("voicemailLeft", !!v)}
                  />
                  <span className="flex items-center gap-1.5">
                    <Voicemail size={14} className="text-muted-foreground" />
                    Voicemail left
                  </span>
                </label>
                <div className="bg-muted/60 rounded-lg p-3 text-xs text-muted-foreground">
                  <strong>Call cycle rule:</strong> Call at least once per hour after first attempt. Fall out 2 hours before appointment if still no contact after exhausting attempts.
                </div>
              </div>
            )}

            {form.result === "confirmed" && (
              <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle size={16} />
                Appointment confirmed! Will be assigned to sales rep on the calendar.
              </div>
            )}

            {form.result === "cancelled" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Cancellation reason</Label>
                <select
                  className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background"
                  value={form.cancellationReason}
                  onChange={e => setF("cancellationReason", e.target.value)}
                >
                  <option value="">Select reason...</option>
                  <option value="changed_mind">Changed mind</option>
                  <option value="not_home">Won't be home</option>
                  <option value="scheduling_conflict">Scheduling conflict</option>
                  <option value="one_legged">One-legged — spouse won't be there</option>
                  <option value="financial">Financial concerns</option>
                  <option value="other">Other</option>
                </select>
              </div>
            )}

            {form.result === "reschedule_required" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Reschedule notes</Label>
                <Textarea
                  value={form.rescheduleNotes}
                  onChange={e => setF("rescheduleNotes", e.target.value)}
                  placeholder="Preferred new date/time, reason for reschedule..."
                  rows={2}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs">Additional notes (optional)</Label>
              <Textarea
                value={form.notes}
                onChange={e => setF("notes", e.target.value)}
                placeholder="Any other notes from this call..."
                rows={2}
              />
            </div>
          </div>

          {/* Submit */}
          <div className="flex gap-3 pt-2 border-t">
            <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
            <Button
              onClick={handleSubmit}
              disabled={mutation.isPending || !form.result}
              className={`flex-1 font-semibold ${
                form.result === "confirmed" ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : form.result === "cancelled" ? "bg-red-600 hover:bg-red-700 text-white"
                : form.result === "reschedule_required" ? "bg-amber-500 hover:bg-amber-600 text-white"
                : "bg-gray-600 hover:bg-gray-700 text-white"
              }`}
            >
              {mutation.isPending ? "Submitting..." : "Submit Call Result"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
