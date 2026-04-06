import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Users, Phone, Mail, MessageSquare, Star, RefreshCw, Search, PlusCircle, Clock } from "lucide-react";
import type { HomeownerProfile, Contact, Property, CommTimeline } from "@shared/schema";

type ProfileWithContact = HomeownerProfile & {
  contact?: Contact;
  property?: Property;
};

const TAG_STYLES: Record<string, string> = {
  high_value: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  price_sensitive: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  repeat_customer: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  referral_source: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
  negotiating: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  new_lead: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300",
  insurance_claim_likely: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
  siding_interest: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  provia_prospect: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300",
  needs_review: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
};

const contactIcon = (pref?: string | null) => {
  if (pref === "email") return <Mail size={12} />;
  if (pref === "text") return <MessageSquare size={12} />;
  return <Phone size={12} />;
};

const EVENT_ICONS: Record<string, string> = {
  door_knock: "🚪", call: "📞", email: "✉️", text: "💬",
  appointment: "📅", inspection: "🔍", proposal: "📄", closed: "✅", note: "📝", stage_change: "🔄",
};

export default function Homeowners() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [contactFilter, setContactFilter] = useState("all");
  const [selectedProfile, setSelectedProfile] = useState<ProfileWithContact | null>(null);
  const [showNoteDialog, setShowNoteDialog] = useState(false);
  const [noteContact, setNoteContact] = useState<ProfileWithContact | null>(null);
  const [noteText, setNoteText] = useState("");

  const { data: profiles, isLoading: profilesLoading } = useQuery<HomeownerProfile[]>({
    queryKey: ["/api/homeowner-profiles"],
  });
  const { data: contacts } = useQuery<Contact[]>({ queryKey: ["/api/contacts"] });
  const { data: properties } = useQuery<Property[]>({ queryKey: ["/api/properties"] });
  const { data: timeline } = useQuery<CommTimeline[]>({ queryKey: ["/api/comm-timeline"] });

  const addNote = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/comm-timeline", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/comm-timeline"] });
      setShowNoteDialog(false);
      setNoteText("");
      toast({ title: "Note added" });
    },
    onError: () => toast({ title: "Error adding note", variant: "destructive" }),
  });

  const enrichedProfiles = (profiles ?? []).map(p => {
    const contact = (contacts ?? []).find(c => c.id === p.contactId);
    const property = contact ? (properties ?? []).find(pr => pr.id === contact.propertyId) : undefined;
    return { ...p, contact, property } as ProfileWithContact;
  });

  const parseTags = (tags?: string | null): string[] => {
    try { return JSON.parse(tags ?? "[]"); } catch { return []; }
  };

  const filtered = enrichedProfiles.filter(p => {
    const name = `${p.contact?.firstName ?? ""} ${p.contact?.lastName ?? ""}`.toLowerCase();
    const addr = p.property?.address?.toLowerCase() ?? "";
    const q = search.toLowerCase();
    if (q && !name.includes(q) && !addr.includes(q)) return false;
    if (contactFilter !== "all" && p.preferredContact !== contactFilter) return false;
    return true;
  });

  // Stats
  const total = enrichedProfiles.length;
  const repeat = enrichedProfiles.filter(p => p.totalProjects > 0).length;
  const active = enrichedProfiles.filter(p => {
    const tags = parseTags(p.tags);
    return tags.includes("new_lead") || p.lastContactDate?.startsWith("2026-04");
  }).length;
  const sfSynced = enrichedProfiles.filter(p => p.salesforceContactId).length;

  const contactTimeline = (contactId: number) =>
    (timeline ?? []).filter(e => e.contactId === contactId).slice(0, 5);

  const contactDocs = (_profileId: number, _contactId: number) => 0; // simplified

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold font-display">Homeowners</h1>
          <p className="text-sm text-muted-foreground">Central contact records — CRM Layer</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Homeowners", value: total, icon: Users, color: "text-blue-500" },
          { label: "Repeat Customers", value: repeat, icon: Star, color: "text-amber-500" },
          { label: "Active in Pipeline", value: active, icon: Clock, color: "text-green-500" },
          { label: "Salesforce Synced", value: sfSynced, icon: RefreshCw, color: "text-purple-500" },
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
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search name or address..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            data-testid="input-homeowner-search"
          />
        </div>
        <Select value={contactFilter} onValueChange={setContactFilter}>
          <SelectTrigger className="w-36" data-testid="filter-contact-pref">
            <SelectValue placeholder="Contact pref." />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="phone">Phone</SelectItem>
            <SelectItem value="email">Email</SelectItem>
            <SelectItem value="text">Text</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Cards */}
      {profilesLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-48" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Users size={40} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">No homeowner profiles found.</p>
          <p className="text-xs mt-1 opacity-70">Try adjusting your search or filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map(p => {
            const tags = parseTags(p.tags);
            const name = `${p.contact?.firstName ?? ""} ${p.contact?.lastName ?? ""}`.trim() || "Unknown";
            const initial = name[0]?.toUpperCase() ?? "?";
            return (
              <div key={p.id} className="bg-card border rounded-lg p-4 flex flex-col gap-2" data-testid={`homeowner-card-${p.id}`}>
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-sm flex-shrink-0">
                    {initial}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{name}</div>
                    <div className="text-xs text-muted-foreground truncate">{p.property?.address ?? "No address"}</div>
                  </div>
                  <div className="flex items-center gap-1 text-muted-foreground text-xs">
                    {contactIcon(p.preferredContact)}
                    <span className="capitalize">{p.preferredContact ?? "phone"}</span>
                  </div>
                </div>

                {/* Tags */}
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {tags.map(tag => (
                      <span key={tag} className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${TAG_STYLES[tag] ?? "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"}`}>
                        {tag.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between text-xs">
                  {p.lifetimeValue > 0 ? (
                    <span className="text-green-600 dark:text-green-400 font-medium">
                      LTV: ${p.lifetimeValue.toLocaleString()}
                    </span>
                  ) : <span className="text-muted-foreground">No prior revenue</span>}
                  {p.salesforceContactId && (
                    <span className="bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded text-[10px] font-mono">
                      {p.salesforceContactId}
                    </span>
                  )}
                </div>

                <div className="flex gap-2 mt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 text-xs h-7"
                    onClick={() => setSelectedProfile(p)}
                    data-testid={`btn-view-record-${p.id}`}
                  >
                    View Record
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs h-7"
                    onClick={() => { setNoteContact(p); setShowNoteDialog(true); }}
                    data-testid={`btn-add-note-${p.id}`}
                  >
                    <PlusCircle size={12} className="mr-1" /> Note
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* View Record Dialog */}
      <Dialog open={!!selectedProfile} onOpenChange={() => setSelectedProfile(null)}>
        <DialogContent className="max-w-lg">
          {selectedProfile && (() => {
            const tags = parseTags(selectedProfile.tags);
            const name = `${selectedProfile.contact?.firstName ?? ""} ${selectedProfile.contact?.lastName ?? ""}`.trim();
            const ct = contactTimeline(selectedProfile.contactId);
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-sm">
                      {name[0]?.toUpperCase()}
                    </div>
                    {name}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-3 py-1 max-h-[70vh] overflow-y-auto">
                  {/* Contact details */}
                  <div className="bg-muted/30 rounded-lg p-3 text-sm space-y-1">
                    <div><span className="text-muted-foreground text-xs">Phone:</span> {selectedProfile.contact?.phone ?? "—"}</div>
                    <div><span className="text-muted-foreground text-xs">Email:</span> {selectedProfile.contact?.email ?? "—"}</div>
                    <div><span className="text-muted-foreground text-xs">Address:</span> {selectedProfile.property?.address ?? "—"}</div>
                    <div><span className="text-muted-foreground text-xs">Occupancy:</span> {selectedProfile.property?.occupancyStatus?.replace(/_/g, " ") ?? "—"}</div>
                  </div>
                  {/* Profile fields */}
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="bg-card border rounded-md p-2">
                      <div className="text-xs text-muted-foreground">Preferred Contact</div>
                      <div className="font-medium capitalize">{selectedProfile.preferredContact ?? "phone"}</div>
                    </div>
                    <div className="bg-card border rounded-md p-2">
                      <div className="text-xs text-muted-foreground">Lifetime Value</div>
                      <div className="font-medium text-green-600 dark:text-green-400">${selectedProfile.lifetimeValue.toLocaleString()}</div>
                    </div>
                    <div className="bg-card border rounded-md p-2">
                      <div className="text-xs text-muted-foreground">Total Projects</div>
                      <div className="font-medium">{selectedProfile.totalProjects}</div>
                    </div>
                    <div className="bg-card border rounded-md p-2">
                      <div className="text-xs text-muted-foreground">Last Contact</div>
                      <div className="font-medium">{selectedProfile.lastContactDate ?? "—"}</div>
                    </div>
                  </div>
                  {/* Tags */}
                  {tags.length > 0 && (
                    <div>
                      <div className="text-xs text-muted-foreground mb-1">Tags</div>
                      <div className="flex flex-wrap gap-1">
                        {tags.map(tag => (
                          <span key={tag} className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${TAG_STYLES[tag] ?? "bg-gray-100 text-gray-700"}`}>
                            {tag.replace(/_/g, " ")}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {selectedProfile.salesforceContactId && (
                    <div className="text-xs">
                      <span className="text-muted-foreground">SF Contact ID: </span>
                      <span className="font-mono">{selectedProfile.salesforceContactId}</span>
                    </div>
                  )}
                  {/* Timeline */}
                  <div>
                    <div className="text-xs font-semibold mb-2">Recent Activity</div>
                    {ct.length === 0 ? (
                      <div className="text-xs text-muted-foreground">No activity recorded</div>
                    ) : (
                      <div className="space-y-2">
                        {ct.map(e => (
                          <div key={e.id} className="flex gap-2 text-xs">
                            <span className="text-base leading-none">{EVENT_ICONS[e.eventType] ?? "·"}</span>
                            <div>
                              <div className="font-medium">{e.summary}</div>
                              <div className="text-muted-foreground">{e.occurredAt.slice(0, 10)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setSelectedProfile(null)}>Close</Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Add Note Dialog */}
      <Dialog open={showNoteDialog} onOpenChange={setShowNoteDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Add Note</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <Label className="text-xs">Note</Label>
            <Textarea
              className="mt-1"
              rows={4}
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              placeholder="Enter note..."
              data-testid="input-note-text"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNoteDialog(false)}>Cancel</Button>
            <Button
              disabled={!noteText.trim() || addNote.isPending}
              onClick={() => {
                if (!noteContact) return;
                addNote.mutate({
                  contactId: noteContact.contactId,
                  authorId: 1,
                  eventType: "note",
                  summary: noteText.trim(),
                  direction: "internal",
                  occurredAt: new Date().toISOString(),
                });
              }}
              data-testid="btn-save-note"
            >
              {addNote.isPending ? "Saving..." : "Save Note"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
