import { useState, useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertTriangle, CheckCircle, User, Home, Package, Clock,
  ClipboardCheck, Phone, XCircle, Timer
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";

// ─── Types ────────────────────────────────────────────────────────────────────
interface LiveScrubProps {
  appointment: any;
  onClose: () => void;
}

// ─── Script callout box ───────────────────────────────────────────────────────
function ScriptBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg p-3 text-sm text-blue-800 dark:text-blue-200 italic">
      <div className="text-xs font-semibold non-italic mb-1 text-blue-600 dark:text-blue-400 not-italic uppercase tracking-wide">
        Say this:
      </div>
      <div className="not-italic">{children}</div>
    </div>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────
function SectionHeader({ icon: Icon, title, step }: { icon: React.ElementType; title: string; step: number }) {
  return (
    <div className="flex items-center gap-3 pb-2 border-b">
      <div className="w-7 h-7 rounded-full bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center text-teal-700 dark:text-teal-300 text-xs font-bold shrink-0">
        {step}
      </div>
      <Icon size={16} className="text-muted-foreground shrink-0" />
      <h3 className="font-semibold text-sm">{title}</h3>
    </div>
  );
}

// ─── Timer display ────────────────────────────────────────────────────────────
function CallTimer({ startTime }: { startTime: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setElapsed(Math.floor((Date.now() - startTime) / 1000)), 1000);
    return () => clearInterval(iv);
  }, [startTime]);
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  return (
    <span className="font-mono text-sm font-semibold text-teal-600 dark:text-teal-400">
      <Timer size={14} className="inline mr-1" />
      {m}:{s.toString().padStart(2, "0")}
    </span>
  );
}

// ─── Home type selector ───────────────────────────────────────────────────────
const HOME_TYPES = [
  { value: "single_family", label: "Single Family" },
  { value: "townhome", label: "Townhome" },
  { value: "condo", label: "Condo" },
  { value: "multi_family", label: "Multi-Family" },
];

function HomeTypeSelector({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-2 flex-wrap">
      {HOME_TYPES.map(t => (
        <button
          key={t.value}
          type="button"
          onClick={() => onChange(t.value)}
          className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
            value === t.value
              ? "bg-teal-600 text-white border-teal-600"
              : "bg-card border-border text-muted-foreground hover:border-teal-400"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

// ─── Big outcome button ───────────────────────────────────────────────────────
function OutcomeButton({
  label, icon: Icon, color, selected, onClick
}: { label: string; icon: React.ElementType; color: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 flex flex-col items-center gap-2 p-4 rounded-xl border-2 font-semibold text-sm transition-all ${
        selected ? `${color} border-current shadow-sm` : "border-border text-muted-foreground hover:border-gray-400"
      }`}
    >
      <Icon size={24} />
      {label}
    </button>
  );
}

// ─── Product scope section ────────────────────────────────────────────────────
function ScopeSection({
  productInterest, form, setForm
}: { productInterest: string; form: any; setForm: (f: any) => void }) {
  const set = (key: string, val: any) => setForm((f: any) => ({ ...f, [key]: val }));

  const getScript = () => {
    switch (productInterest) {
      case "roofing":
        return "Perfect, so what we will do when we come out is take some measurements of your roof, check the age and condition, and if there's any storm or hail damage we'll document that for you as well. We'll get you a full proposal on the spot — no obligation.";
      case "siding":
        return "Perfect, so what we will do when we come out is take full measurements of all four sides of your home. We'll go over product options and give you a full proposal same day — takes about 2–3 hours for a proper job.";
      case "windows":
      case "windows_doors":
        return "Perfect, so what we will do when we come out is measure every window opening, check the frames and seals, and put together a full proposal with product selections — usually takes 2–3 hours to do it right.";
      case "doors":
        return "Perfect, so what we will do when we come out is measure every door opening and go over our ProVia product lineup. We'll do a full proposal on-site — usually about 2 hours.";
      default:
        return "Perfect, so what we will do when we come out is conduct a full assessment and give you a complete proposal same day.";
    }
  };

  return (
    <div className="space-y-4">
      <ScriptBox>{getScript()}</ScriptBox>

      {(productInterest === "windows" || productInterest === "windows_doors") && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Number of windows</Label>
              <Input
                type="number"
                min={1}
                value={form.windowCount || ""}
                onChange={e => set("windowCount", e.target.value)}
                placeholder="e.g. 8"
              />
              {form.windowCount && Number(form.windowCount) < 3 && (
                <p className="text-xs text-red-500 flex items-center gap-1">
                  <AlertTriangle size={11} /> Minimum 3 windows required — upsell!
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Frame material</Label>
              <Input
                value={form.windowType || ""}
                onChange={e => set("windowType", e.target.value)}
                placeholder="Wood / Vinyl / Metal"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox
              checked={!!form.scopeConfirmed}
              onCheckedChange={v => set("scopeConfirmed", v)}
            />
            <span>Meets 3+ window minimum — scope confirmed</span>
          </label>
        </div>
      )}

      {productInterest === "siding" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Siding material</Label>
              <Input
                value={form.sidingMaterial || ""}
                onChange={e => set("sidingMaterial", e.target.value)}
                placeholder="LP SmartSide / Hardie / Vinyl"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">All 4 sides</Label>
              <div className="flex gap-2 pt-1">
                {["Yes", "No"].map(v => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => set("all4Sides", v === "Yes")}
                    className={`px-4 py-1.5 rounded text-xs font-medium border transition-colors ${
                      form.all4Sides === (v === "Yes") ? "bg-teal-600 text-white border-teal-600" : "border-border"
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {form.all4Sides === false && (
            <div className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded p-2 flex items-center gap-2">
              <AlertTriangle size={12} />
              Partial siding does not meet minimum scope. Upsell to all 4 sides or flag insufficient scope.
            </div>
          )}
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox
              checked={!!form.scopeConfirmed}
              onCheckedChange={v => set("scopeConfirmed", v)}
            />
            <span>Full siding replacement all 4 sides confirmed</span>
          </label>
        </div>
      )}

      {productInterest === "roofing" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Roofing material</Label>
              <Input
                value={form.roofMaterial || ""}
                onChange={e => set("roofMaterial", e.target.value)}
                placeholder="Architectural shingle / Metal / etc."
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Insurance status</Label>
              <select
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background"
                value={form.insuranceStatus || "none"}
                onChange={e => set("insuranceStatus", e.target.value)}
              >
                <option value="none">No claim / retail</option>
                <option value="in_progress">Claim in progress</option>
                <option value="paid_out">Claim paid out</option>
                <option value="not_applicable">Not applicable</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox
              checked={!!form.scopeConfirmed}
              onCheckedChange={v => set("scopeConfirmed", v)}
            />
            <span>Full roof replacement confirmed — retail estimate (not insurance only)</span>
          </label>
        </div>
      )}

      {(productInterest === "doors" || productInterest === "multi") && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Number of doors</Label>
              <Input
                type="number"
                min={1}
                value={form.doorCount || ""}
                onChange={e => set("doorCount", e.target.value)}
                placeholder="e.g. 2"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Custom doors?</Label>
              <div className="flex gap-2 pt-1">
                {["Yes", "No"].map(v => (
                  <button key={v} type="button"
                    onClick={() => set("customDoors", v === "Yes")}
                    className={`px-4 py-1.5 rounded text-xs font-medium border transition-colors ${form.customDoors === (v === "Yes") ? "bg-teal-600 text-white border-teal-600" : "border-border"}`}
                  >{v}</button>
                ))}
              </div>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox checked={!!form.scopeConfirmed} onCheckedChange={v => set("scopeConfirmed", v)} />
            <span>Scope confirmed</span>
          </label>
        </div>
      )}

      <div className="space-y-1.5">
        <Label className="text-xs">Scope notes</Label>
        <Textarea
          value={form.scopeNotes || ""}
          onChange={e => set("scopeNotes", e.target.value)}
          placeholder="Capture any upsell details, product specifics, homeowner notes..."
          rows={3}
        />
      </div>
    </div>
  );
}

// ─── Main LiveScrub Modal ─────────────────────────────────────────────────────
export default function LiveScrub({ appointment, onClose }: LiveScrubProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const startTimeRef = useRef(Date.now());

  const [form, setForm] = useState<any>({
    homeType: "single_family",
    homeAge: "",
    yearsOwned: "",
    backupPhone: "",
    ownershipConfirmed: false,
    scopeConfirmed: false,
    spouseConfirmed: false,
    spouseName: appointment.spouseFirstName ? `${appointment.spouseFirstName} ${appointment.spouseLastName || ""}`.trim() : "",
    bothPresent: appointment.bothPresent === 1,
    decisionMakerConfirmed: false,
    timeAvailable: null as boolean | null,
    noConflicts: null as boolean | null,
    threeHours: null as boolean | null,
    timeConfirmed: false,
    productFitConfirmed: false,
    scopeNotes: "",
    result: null as string | null,
    failReason: "",
    privateMarketerFeedback: "",
    insuranceStatus: "none",
  });

  const setF = (key: string, val: any) => setForm((f: any) => ({ ...f, [key]: val }));

  const mutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/scrub-calls", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/scrub-queue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/confirmation-queue"] });
      queryClient.invalidateQueries({ queryKey: ["/api/call-center/summary"] });
    },
  });

  const [submitted, setSubmitted] = useState<any>(null);

  const handleSubmit = async () => {
    if (!form.result) {
      toast({ title: "Select an outcome", description: "Please choose Approved, Reschedule Required, or Scrub Failed.", variant: "destructive" });
      return;
    }
    if (form.result === "failed" && !form.failReason) {
      toast({ title: "Fail reason required", description: "Please select a reason for the failed scrub.", variant: "destructive" });
      return;
    }

    const durationSeconds = Math.floor((Date.now() - startTimeRef.current) / 1000);

    const payload = {
      appointmentId: appointment.id,
      agentId: user?.id,
      ownershipConfirmed: form.ownershipConfirmed ? 1 : 0,
      decisionMakerConfirmed: form.decisionMakerConfirmed ? 1 : 0,
      productFitConfirmed: form.productFitConfirmed ? 1 : 0,
      scopeConfirmed: form.scopeConfirmed ? 1 : 0,
      timeConfirmed: form.timeConfirmed ? 1 : 0,
      scopeNotes: form.scopeNotes,
      homeType: form.homeType,
      homeAge: form.homeAge ? Number(form.homeAge) : null,
      yearsOwned: form.yearsOwned,
      spouseConfirmed: form.spouseConfirmed ? 1 : 0,
      spouseName: form.spouseName,
      backupPhone: form.backupPhone,
      insuranceStatus: form.insuranceStatus,
      result: form.result,
      failReason: form.failReason || null,
      privateMarketerFeedback: form.privateMarketerFeedback || null,
      completedAt: new Date().toISOString(),
      durationSeconds,
    };

    try {
      const result = await mutation.mutateAsync(payload);
      setSubmitted({ result: form.result, appointment });
    } catch (err) {
      toast({ title: "Error submitting scrub call", description: String(err), variant: "destructive" });
    }
  };

  // Success screen
  if (submitted) {
    const isApproved = submitted.result === "approved";
    const isReschedule = submitted.result === "reschedule_required";
    return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent className="max-w-md">
          <div className="flex flex-col items-center text-center py-6 gap-4">
            {isApproved ? (
              <>
                <div className="w-20 h-20 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                  <CheckCircle size={40} className="text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-emerald-600 dark:text-emerald-400">Scrub Approved!</h2>
                  <p className="text-muted-foreground mt-1">
                    {submitted.appointment.ownerFirstName} {submitted.appointment.ownerLastName} — {submitted.appointment.address}
                  </p>
                  <p className="text-sm text-emerald-600 dark:text-emerald-400 mt-3 font-medium">
                    Appointment moved to confirmation queue.
                  </p>
                </div>
              </>
            ) : isReschedule ? (
              <>
                <div className="w-20 h-20 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                  <Clock size={40} className="text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-amber-600 dark:text-amber-400">Reschedule Required</h2>
                  <p className="text-muted-foreground mt-1">
                    {submitted.appointment.ownerFirstName} {submitted.appointment.ownerLastName}
                  </p>
                  <p className="text-sm mt-2">This appointment needs rescheduling before it can proceed.</p>
                </div>
              </>
            ) : (
              <>
                <div className="w-20 h-20 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                  <XCircle size={40} className="text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-red-600 dark:text-red-400">Scrub Failed</h2>
                  <p className="text-muted-foreground mt-1">
                    {submitted.appointment.ownerFirstName} {submitted.appointment.ownerLastName}
                  </p>
                  <p className="text-sm mt-2">Appointment not entered in Salesforce. Marketer feedback recorded.</p>
                </div>
              </>
            )}
            <Button onClick={onClose} className="mt-2 w-full">Close</Button>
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
              Live Scrub — {appointment.ownerFirstName} {appointment.ownerLastName}
            </DialogTitle>
            <CallTimer startTime={startTimeRef.current} />
          </div>
          <div className="text-xs text-muted-foreground">
            {appointment.address}, {appointment.city} · {appointment.productInterest?.toUpperCase()} · Rep: {appointment.rep?.name || "—"}
          </div>
        </DialogHeader>

        <div className="space-y-6 pb-2">

          {/* SECTION 1 — Identity Verification */}
          <div className="space-y-4">
            <SectionHeader icon={User} title="Identity Verification" step={1} />
            <ScriptBox>
              "Hey, this is {user?.name || "[Agent Name]"} with Endeavor Exteriors — I'm calling from your front door with {appointment.rep?.name || "your representative"}. I just need to quickly verify some basic information..."
            </ScriptBox>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Primary phone confirmed</Label>
                <Input value={appointment.ownerPhone || ""} readOnly className="bg-muted text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Backup phone</Label>
                <Input
                  value={form.backupPhone}
                  onChange={e => setF("backupPhone", e.target.value)}
                  placeholder="Optional secondary number"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Home type</Label>
              <HomeTypeSelector value={form.homeType} onChange={v => setF("homeType", v)} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Year built</Label>
                <Input
                  type="number"
                  value={form.homeAge}
                  onChange={e => setF("homeAge", e.target.value)}
                  placeholder="e.g. 2003"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">How long owned</Label>
                <Input
                  value={form.yearsOwned}
                  onChange={e => setF("yearsOwned", e.target.value)}
                  placeholder="e.g. 8 years"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm cursor-pointer p-3 bg-muted/50 rounded-lg">
              <Checkbox
                checked={!!form.ownershipConfirmed}
                onCheckedChange={v => setF("ownershipConfirmed", v)}
              />
              <span className="font-medium">Homeowner confirmed as owner (not renter, not a child)</span>
            </label>
          </div>

          {/* SECTION 2 — Product Scope */}
          <div className="space-y-4">
            <SectionHeader icon={Package} title="Scope Verification" step={2} />
            <ScopeSection
              productInterest={appointment.productInterest}
              form={form}
              setForm={setForm}
            />
            <label className="flex items-center gap-2 text-sm cursor-pointer p-3 bg-muted/50 rounded-lg">
              <Checkbox
                checked={!!form.productFitConfirmed}
                onCheckedChange={v => setF("productFitConfirmed", v)}
              />
              <span className="font-medium">Endeavor can do this job (no brick siding, product available)</span>
            </label>
          </div>

          {/* SECTION 3 — Decision Makers */}
          <div className="space-y-4">
            <SectionHeader icon={User} title="Decision Makers" step={3} />
            <ScriptBox>
              "I do see here that it's you{appointment.spouseFirstName ? ` and ${appointment.spouseFirstName}` : ""} on the file. Other than {appointment.spouseFirstName ? "the two of you, does" : "yourself, does"} anyone else own or have decision-making authority on the home?"
            </ScriptBox>

            <div className="space-y-1.5">
              <Label className="text-xs">Spouse / co-owner name</Label>
              <Input
                value={form.spouseName}
                onChange={e => setF("spouseName", e.target.value)}
                placeholder="Full name"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium">Both homeowners confirmed present at appointment?</Label>
              <div className="flex gap-3">
                {[
                  { label: "YES — Both present", val: true, color: "bg-emerald-600 text-white border-emerald-600" },
                  { label: "NO — One-legged", val: false, color: "bg-red-600 text-white border-red-600" },
                ].map(({ label, val, color }) => (
                  <button
                    key={String(val)}
                    type="button"
                    onClick={() => {
                      setF("bothPresent", val);
                      setF("spouseConfirmed", val);
                    }}
                    className={`flex-1 py-3 rounded-lg border-2 font-semibold text-sm transition-all ${
                      form.bothPresent === val ? color : "border-border text-muted-foreground hover:border-gray-400"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {form.bothPresent === false && (
                <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg p-3 flex items-start gap-2">
                  <AlertTriangle size={16} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <div className="text-sm text-red-700 dark:text-red-300">
                    <span className="font-semibold">One-legged appointment.</span> Both decision makers must be present at the appointment. Reschedule or explain this must be addressed before approval.
                  </div>
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-sm cursor-pointer p-3 bg-muted/50 rounded-lg">
              <Checkbox
                checked={!!form.decisionMakerConfirmed}
                onCheckedChange={v => setF("decisionMakerConfirmed", v)}
              />
              <span className="font-medium">All decision makers verified — both homeowners will be present</span>
            </label>
          </div>

          {/* SECTION 4 — Time Verification */}
          <div className="space-y-4">
            <SectionHeader icon={Clock} title="Time Check" step={4} />
            <div className="bg-muted/50 rounded-lg p-3 flex items-center gap-3">
              <Clock size={16} className="text-muted-foreground" />
              <div>
                <div className="text-xs text-muted-foreground">Proposed appointment</div>
                <div className="font-semibold text-sm">{appointment.preferredDate} — {appointment.preferredTime}</div>
              </div>
            </div>

            <ScriptBox>
              "I do want to make sure you guys take priority in this appointment. The presentation takes about 2–3 hours — will both of you be home by {appointment.preferredTime === "morning" ? "9 AM" : appointment.preferredTime === "afternoon" ? "1 PM" : "6 PM"} with no hard plans that would pull you away?"
            </ScriptBox>

            <div className="space-y-3">
              <div className="space-y-2">
                <Label className="text-xs">Both homeowners home at the scheduled time?</Label>
                <div className="flex gap-3">
                  {[true, false].map(val => (
                    <button key={String(val)} type="button"
                      onClick={() => setF("timeAvailable", val)}
                      className={`flex-1 py-2.5 rounded-lg border font-medium text-sm transition-all ${
                        form.timeAvailable === val
                          ? val ? "bg-emerald-600 text-white border-emerald-600" : "bg-red-600 text-white border-red-600"
                          : "border-border text-muted-foreground"
                      }`}
                    >{val ? "YES" : "NO"}</button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Any plans that would interfere with 3 hours?</Label>
                <div className="flex gap-3">
                  {[false, true].map(val => (
                    <button key={String(val)} type="button"
                      onClick={() => setF("noConflicts", !val)}
                      className={`flex-1 py-2.5 rounded-lg border font-medium text-sm transition-all ${
                        form.noConflicts === !val
                          ? !val ? "bg-emerald-600 text-white border-emerald-600" : "bg-amber-500 text-white border-amber-500"
                          : "border-border text-muted-foreground"
                      }`}
                    >{val ? "YES — Conflict" : "NO — Clear"}</button>
                  ))}
                </div>
                {form.noConflicts === false && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                    <AlertTriangle size={11} /> Address the conflict or reschedule.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-xs">At least 3 hours available?</Label>
                <div className="flex gap-3">
                  {[true, false].map(val => (
                    <button key={String(val)} type="button"
                      onClick={() => setF("threeHours", val)}
                      className={`flex-1 py-2.5 rounded-lg border font-medium text-sm transition-all ${
                        form.threeHours === val
                          ? val ? "bg-emerald-600 text-white border-emerald-600" : "bg-red-600 text-white border-red-600"
                          : "border-border text-muted-foreground"
                      }`}
                    >{val ? "YES — 3+ hours" : "NO"}</button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm cursor-pointer p-3 bg-muted/50 rounded-lg">
              <Checkbox
                checked={!!form.timeConfirmed}
                onCheckedChange={v => setF("timeConfirmed", v)}
              />
              <span className="font-medium">3+ hours available, no conflicting plans — time confirmed</span>
            </label>
          </div>

          {/* SECTION 5 — Outcome */}
          <div className="space-y-4">
            <SectionHeader icon={ClipboardCheck} title="Scrub Result" step={5} />

            {/* Qualification summary */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { label: "Ownership", ok: form.ownershipConfirmed },
                { label: "Scope", ok: form.scopeConfirmed },
                { label: "Product Fit", ok: form.productFitConfirmed },
                { label: "Decision Makers", ok: form.decisionMakerConfirmed },
                { label: "Time Available", ok: form.timeConfirmed },
              ].map(({ label, ok }) => (
                <div key={label} className={`flex items-center gap-1.5 px-2 py-1.5 rounded ${ok ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}>
                  {ok ? <CheckCircle size={11} /> : <div className="w-3 h-3 rounded-full border-2 border-muted-foreground/40" />}
                  {label}
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <OutcomeButton
                label="APPROVED — Set Appointment"
                icon={CheckCircle}
                color="text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400"
                selected={form.result === "approved"}
                onClick={() => setF("result", "approved")}
              />
              <OutcomeButton
                label="RESCHEDULE REQUIRED"
                icon={Clock}
                color="text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border-amber-400"
                selected={form.result === "reschedule_required"}
                onClick={() => setF("result", "reschedule_required")}
              />
              <OutcomeButton
                label="SCRUB FAILED"
                icon={XCircle}
                color="text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border-red-400"
                selected={form.result === "failed"}
                onClick={() => setF("result", "failed")}
              />
            </div>

            {form.result === "approved" && (
              <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle size={16} />
                Appointment will move to the Confirmation Queue.
              </div>
            )}

            {form.result === "failed" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Fail reason</Label>
                  <select
                    className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background"
                    value={form.failReason}
                    onChange={e => setF("failReason", e.target.value)}
                  >
                    <option value="">Select reason...</option>
                    <option value="renter">Renter — not homeowner</option>
                    <option value="insufficient_scope">Insufficient scope</option>
                    <option value="no_decision_maker">Missing decision maker</option>
                    <option value="time_conflict">Time conflict</option>
                    <option value="product_not_applicable">Product not applicable (e.g. brick home)</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
            )}

            {(form.result === "failed" || form.result === "reschedule_required") && (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  Private feedback for {appointment.rep?.name || "Marketer"} — homeowner will NOT see this
                </Label>
                <Textarea
                  value={form.privateMarketerFeedback}
                  onChange={e => setF("privateMarketerFeedback", e.target.value)}
                  placeholder="Explain what disqualified this lead and what the marketer should know..."
                  rows={3}
                />
              </div>
            )}
          </div>

          {/* Submit */}
          <div className="flex gap-3 pt-2 border-t">
            <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
            <Button
              onClick={handleSubmit}
              disabled={mutation.isPending || !form.result}
              className={`flex-1 font-semibold ${
                form.result === "approved" ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : form.result === "failed" ? "bg-red-600 hover:bg-red-700 text-white"
                : form.result === "reschedule_required" ? "bg-amber-500 hover:bg-amber-600 text-white"
                : ""
              }`}
            >
              {mutation.isPending ? "Submitting..." : "Submit Scrub Result"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
