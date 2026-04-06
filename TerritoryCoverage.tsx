import { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  MapPin, Search, Flag, Building2, Clock, AlertTriangle, CheckCircle2, Shield,
  X, ChevronRight, Home, Phone, Map, LayoutGrid
} from "lucide-react";
import maplibregl from 'maplibre-gl';


// ─── Types ────────────────────────────────────────────────────────────────────
interface Property {
  id: number; address: string; city: string; state: string; zip?: string;
  territoryId?: number; occupancyStatus: string; ownerName?: string;
  ownerType?: string; isSuppressed: number; suppressionReason?: string; notes?: string;
}
interface Territory { id: number; name: string; division: string; status: string; }
interface KnockStatus {
  propertyId: number; lastKnockedAt?: string; lastKnockedById?: number;
  lastDisposition?: string; totalKnocks: number; appointmentSet: number;
  dncStatus: string; dncFlagId?: number; isExistingCustomer: number;
  workHistoryCount: number; coverageColor: string; updatedAt: string;
}
interface PropertyFlag {
  id: number; propertyId: number; submittedById: number; flagType: string;
  reason: string; repNotes?: string; status: string; reviewedById?: number;
  reviewedAt?: string; reviewerNotes?: string; createdAt: string;
}
interface WorkHistory {
  id: number; propertyId: number; division: string; jobType: string;
  completedDate: string; contractValue?: number; addedById: number;
  projectNotes?: string; createdAt: string;
}
interface Visit {
  id: number; propertyId: number; repId: number; disposition: string;
  notes?: string; timestamp: string;
}
interface User { id: number; name: string; role: string; }

// ─── Color helpers ────────────────────────────────────────────────────────────
const COLOR_STYLES: Record<string, { bg: string; dot: string; label: string; badge: string }> = {
  gray:   { bg: "bg-muted/40", dot: "bg-zinc-400", label: "Not Knocked",       badge: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300" },
  blue:   { bg: "bg-blue-50/60 dark:bg-blue-950/20", dot: "bg-blue-500", label: "Knocked",           badge: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300" },
  green:  { bg: "bg-green-50/60 dark:bg-green-950/20", dot: "bg-green-500", label: "Appt Set",         badge: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300" },
  red:    { bg: "bg-red-50/60 dark:bg-red-950/20", dot: "bg-red-500", label: "DNC Approved",     badge: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300" },
  purple: { bg: "bg-purple-50/60 dark:bg-purple-950/20", dot: "bg-purple-500", label: "Existing Customer", badge: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300" },
  amber:  { bg: "bg-amber-50/60 dark:bg-amber-950/20", dot: "bg-amber-500", label: "DNC Pending",      badge: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300" },
};

const DISPOSITION_LABELS: Record<string, string> = {
  no_answer: "No Answer", owner_answered: "Owner Answered", tenant_answered: "Tenant Answered",
  not_interested: "Not Interested", appointment_set: "Appt Set", inspection_requested: "Inspection Req.",
  needs_manager_review: "Manager Review", come_back_later: "Come Back Later",
  bad_address: "Bad Address", vacant: "Vacant", do_not_knock: "Do Not Knock",
  referral: "Referral", existing_customer: "Existing Customer",
};

const FLAG_TYPE_LABELS: Record<string, string> = {
  dnc: "Do Not Knock", hostile: "Hostile Resident", posted_no_trespassing: "No Trespassing",
  gated_no_access: "Gated/No Access", dangerous: "Dangerous",
};

function formatDate(s?: string) {
  if (!s) return "";
  const d = new Date(s);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ─── Property Detail Dialog ────────────────────────────────────────────────────
function PropertyDetailDialog({
  property, status, flags, workHistory, visits, users, onClose, isManager,
}: {
  property: Property; status?: KnockStatus; flags: PropertyFlag[];
  workHistory: WorkHistory[]; visits: Visit[]; users: User[];
  onClose: () => void; isManager: boolean;
}) {
  const color = status?.coverageColor ?? "gray";
  const styles = COLOR_STYLES[color] || COLOR_STYLES.gray;
  const propFlags = flags.filter(f => f.propertyId === property.id);
  const propWork = workHistory.filter(w => w.propertyId === property.id);
  const propVisits = visits.filter(v => v.propertyId === property.id).slice().sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  const userName = (id: number) => users.find(u => u.id === id)?.name ?? `Rep #${id}`;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div className={`w-3 h-3 rounded-full mt-1.5 flex-shrink-0 ${styles.dot}`} />
            <div>
              <DialogTitle className="text-base">{property.address}</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                {property.city}, {property.state} {property.zip ?? ""} · {property.occupancyStatus.replace(/_/g, " ")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5 pt-1">
          {/* Status Summary */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-card border rounded-lg p-3 text-center">
              <div className="text-lg font-bold">{status?.totalKnocks ?? 0}</div>
              <div className="text-xs text-muted-foreground">Total Knocks</div>
            </div>
            <div className="bg-card border rounded-lg p-3 text-center">
              <div className={`text-sm font-semibold px-2 py-0.5 rounded-full inline-block ${styles.badge}`}>
                {styles.label}
              </div>
              <div className="text-xs text-muted-foreground mt-1">Status</div>
            </div>
            <div className="bg-card border rounded-lg p-3 text-center">
              <div className="text-lg font-bold">{propWork.length}</div>
              <div className="text-xs text-muted-foreground">Jobs Done</div>
            </div>
          </div>

          {/* Owner Info */}
          {property.ownerName && (
            <div className="bg-card border rounded-lg p-3 flex items-center gap-3">
              <Home size={14} className="text-muted-foreground flex-shrink-0" />
              <div>
                <div className="text-sm font-medium">{property.ownerName}</div>
                <div className="text-xs text-muted-foreground">{property.ownerType ?? "Individual"}</div>
              </div>
            </div>
          )}

          {/* Visit History */}
          {propVisits.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Visit History</h4>
              <div className="space-y-2">
                {propVisits.map(v => (
                  <div key={v.id} className="bg-card border rounded-lg p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Badge variant="outline" className="text-xs mb-1">
                          {DISPOSITION_LABELS[v.disposition] ?? v.disposition}
                        </Badge>
                        {v.notes && <p className="text-xs text-muted-foreground mt-1">{v.notes}</p>}
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-xs text-muted-foreground">{formatDate(v.timestamp)}</div>
                        <div className="text-xs text-muted-foreground">{userName(v.repId)}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Flag History */}
          {propFlags.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">DNC Flag History</h4>
              <div className="space-y-2">
                {propFlags.map(f => (
                  <div key={f.id} className="bg-card border rounded-lg p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Badge className={f.status === 'approved' ? "bg-red-100 text-red-700" : f.status === 'pending' ? "bg-amber-100 text-amber-700" : "bg-zinc-100 text-zinc-700"}>
                            {f.status.charAt(0).toUpperCase() + f.status.slice(1)}
                          </Badge>
                          <span className="text-xs text-muted-foreground">{FLAG_TYPE_LABELS[f.flagType] ?? f.flagType}</span>
                        </div>
                        <p className="text-xs">{f.reason}</p>
                        {f.repNotes && <p className="text-xs text-muted-foreground italic mt-0.5">{f.repNotes}</p>}
                        {f.reviewerNotes && (
                          <p className="text-xs text-muted-foreground mt-1 border-t pt-1">
                            Manager: {f.reviewerNotes}
                          </p>
                        )}
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-xs text-muted-foreground">{formatDate(f.createdAt)}</div>
                        <div className="text-xs text-muted-foreground">{userName(f.submittedById)}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Work History */}
          {propWork.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Work History</h4>
              <div className="space-y-2">
                {propWork.map(w => (
                  <div key={w.id} className="bg-card border rounded-lg p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Badge className="bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300 text-xs mb-1">
                          {w.division.replace(/_/g, " ")} — {w.jobType}
                        </Badge>
                        {w.projectNotes && <p className="text-xs text-muted-foreground mt-1">{w.projectNotes}</p>}
                        {w.contractValue && (
                          <p className="text-xs font-medium text-green-700 dark:text-green-400 mt-0.5">
                            ${w.contractValue.toLocaleString()}
                          </p>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex-shrink-0">
                        {formatDate(w.completedDate)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Flag DNC Dialog ───────────────────────────────────────────────────────────
function FlagDNCDialog({ property, onClose, onSubmit }: {
  property: Property; onClose: () => void;
  onSubmit: (flagType: string, reason: string, notes: string) => void;
}) {
  const [flagType, setFlagType] = useState("dnc");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Flag This Address</DialogTitle>
          <DialogDescription>{property.address}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <label className="text-xs font-medium mb-1.5 block">Flag Type</label>
            <Select value={flagType} onValueChange={setFlagType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="dnc">Do Not Knock</SelectItem>
                <SelectItem value="hostile">Hostile Resident</SelectItem>
                <SelectItem value="posted_no_trespassing">No Trespassing Posted</SelectItem>
                <SelectItem value="gated_no_access">Gated / No Access</SelectItem>
                <SelectItem value="dangerous">Dangerous</SelectItem>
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
            />
          </div>
          <div>
            <label className="text-xs font-medium mb-1.5 block">Additional Notes (optional)</label>
            <Textarea
              placeholder="Any extra context for the manager..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={2}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={reason.trim().length < 10}
            onClick={() => onSubmit(flagType, reason, notes)}
            className="bg-amber-600 hover:bg-amber-700 text-white"
          >
            Submit for Review
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Mark as Customer Dialog ────────────────────────────────────────────────────
function MarkCustomerDialog({ property, onClose, onSubmit }: {
  property: Property; onClose: () => void;
  onSubmit: (division: string, jobType: string, date: string, value: string, notes: string) => void;
}) {
  const [division, setDivision] = useState("roofing");
  const [jobType, setJobType] = useState("replacement");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [value, setValue] = useState("");
  const [notes, setNotes] = useState("");

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Record Completed Job</DialogTitle>
          <DialogDescription>{property.address}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium mb-1.5 block">Division</label>
              <Select value={division} onValueChange={setDivision}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="roofing">Roofing</SelectItem>
                  <SelectItem value="siding">Siding</SelectItem>
                  <SelectItem value="windows_doors">Windows & Doors</SelectItem>
                  <SelectItem value="multifamily">Multi-Family</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium mb-1.5 block">Job Type</label>
              <Select value={jobType} onValueChange={setJobType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="replacement">Replacement</SelectItem>
                  <SelectItem value="repair">Repair</SelectItem>
                  <SelectItem value="inspection">Inspection</SelectItem>
                  <SelectItem value="warranty">Warranty</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium mb-1.5 block">Completed Date <span className="text-destructive">*</span></label>
              <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium mb-1.5 block">Contract Value ($)</label>
              <Input type="number" placeholder="0" value={value} onChange={e => setValue(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium mb-1.5 block">Project Notes</label>
            <Textarea placeholder="Brief description of work done..." value={notes} onChange={e => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!date}
            onClick={() => onSubmit(division, jobType, date, value, notes)}
            className="bg-purple-600 hover:bg-purple-700 text-white"
          >
            Mark as Existing Customer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Property Card ─────────────────────────────────────────────────────────────
function PropertyCard({
  property, status, isManager, onDetail, onFlag, onMarkCustomer,
}: {
  property: Property; status?: KnockStatus; isManager: boolean;
  onDetail: () => void; onFlag: () => void; onMarkCustomer: () => void;
}) {
  const color = status?.coverageColor ?? "gray";
  const styles = COLOR_STYLES[color] || COLOR_STYLES.gray;
  const disposition = status?.lastDisposition;

  return (
    <div
      className={`${styles.bg} border rounded-lg p-3 cursor-pointer hover:shadow-sm transition-all relative group`}
      onClick={onDetail}
    >
      {/* Status dot */}
      <div className={`absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full ${styles.dot}`} />

      <div className="pr-5">
        <p className="text-sm font-semibold leading-tight truncate">{property.address}</p>
        <p className="text-xs text-muted-foreground truncate">{property.city}, {property.state}</p>
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${styles.badge}`}>
          {styles.label}
        </span>
        {disposition && (
          <span className="text-xs px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
            {DISPOSITION_LABELS[disposition] ?? disposition}
          </span>
        )}
      </div>

      {status?.lastKnockedAt && (
        <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1">
          <Clock size={10} /> Last knocked {formatDate(status.lastKnockedAt)}
          {status.totalKnocks > 1 && ` (${status.totalKnocks}x)`}
        </p>
      )}

      {/* Manager actions — appear on hover */}
      {isManager && (
        <div
          className="mt-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={e => e.stopPropagation()}
        >
          <Button
            size="sm"
            variant="outline"
            className="h-6 text-xs px-2 border-amber-300 text-amber-700 hover:bg-amber-50"
            onClick={onFlag}
          >
            <Flag size={10} className="mr-1" /> Flag DNC
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-6 text-xs px-2 border-purple-300 text-purple-700 hover:bg-purple-50"
            onClick={onMarkCustomer}
          >
            <Building2 size={10} className="mr-1" /> Customer
          </Button>
        </div>
      )}
    </div>
  );
}

// ─── Status color → hex ───────────────────────────────────────────────────────
const STATUS_HEX: Record<string, string> = {
  gray:   '#9CA3AF',
  blue:   '#3B82F6',
  green:  '#10B981',
  red:    '#EF4444',
  purple: '#8B5CF6',
  amber:  '#F59E0B',
};

// Map filter buttons
const MAP_FILTERS = [
  { key: 'all',      label: 'All' },
  { key: 'gray',     label: 'Not Knocked' },
  { key: 'blue',     label: 'Knocked' },
  { key: 'green',    label: 'Appt Set' },
  { key: 'red',      label: 'DNC' },
  { key: 'purple',   label: 'Customer' },
];

// ─── Territory Map Component ─────────────────────────────────────────────────
function TerritoryMap({
  territoryId,
  isManager,
  onMarkCustomer,
  onFlagProperty,
}: {
  territoryId: number | null;
  isManager: boolean;
  onMarkCustomer: (p: Property) => void;
  onFlagProperty: (p: Property) => void;
}) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [activeFilter, setActiveFilter] = useState('all');
  const [selectedFeature, setSelectedFeature] = useState<any>(null);

  const { data: mapData, isLoading } = useQuery<any>({
    queryKey: ['/api/map/territory', territoryId],
    queryFn: () => territoryId
      ? apiRequest('GET', `/api/map/territory/${territoryId}`).then(r => r.json())
      : Promise.resolve({ type: 'FeatureCollection', features: [] }),
    enabled: !!territoryId,
  });

  // Initialize map once
  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [-104.9441, 39.7392],
      zoom: 13,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), 'top-right');
    map.on('load', () => setMapLoaded(true));
    return () => { map.remove(); mapRef.current = null; setMapLoaded(false); };
  }, []);

  // Load / reload data on territory change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !mapData?.features) return;

    ['properties-markers', 'properties-labels'].forEach(id => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    if (map.getSource('properties')) map.removeSource('properties');

    map.addSource('properties', { type: 'geojson', data: mapData });

    map.addLayer({
      id: 'properties-markers',
      type: 'circle',
      source: 'properties',
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          11, 5, 15, 10, 18, 16,
        ],
        'circle-color': ['get', 'color'],
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1.5,
        'circle-opacity': [
          'case',
          // dim non-matching features when filter is active
          // (handled via opacity expression — no filter expression needed)
          ['literal', true], 0.9,
        ],
      },
    });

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

    // Fit bounds
    if (mapData.features.length > 0) {
      const coords = mapData.features.map((f: any) => f.geometry.coordinates as [number, number]);
      const bounds = coords.reduce(
        (b: maplibregl.LngLatBounds, c: [number, number]) => b.extend(c),
        new maplibregl.LngLatBounds(coords[0], coords[0])
      );
      map.fitBounds(bounds, { padding: 60, maxZoom: 16 });
    }

    // Hover popup
    map.on('mouseenter', 'properties-markers', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      if (!e.features?.length) return;
      const props = e.features[0].properties;
      const coords = (e.features[0].geometry as any).coordinates.slice() as [number, number];
      if (popupRef.current) popupRef.current.remove();
      popupRef.current = new maplibregl.Popup({ closeButton: false, offset: 12, maxWidth: '220px' })
        .setLngLat(coords)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;line-height:1.5">
            <strong style="font-size:13px">${props.address}</strong><br/>
            ${props.city}, CO<br/>
            <span style="color:${props.color};font-weight:600">${
              props.status.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
            }</span>
            ${props.totalKnocks > 0 ? `<br/><span style="color:#888">${props.totalKnocks} knock${props.totalKnocks !== 1 ? 's' : ''}</span>` : ''}
          </div>`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'properties-markers', () => {
      map.getCanvas().style.cursor = '';
      if (popupRef.current) { popupRef.current.remove(); popupRef.current = null; }
    });

    // Click — open detail panel
    map.on('click', 'properties-markers', (e) => {
      if (!e.features?.length) return;
      setSelectedFeature(e.features[0].properties);
    });

    map.on('click', (e) => {
      // Click on empty area closes panel
      const features = map.queryRenderedFeatures(e.point, { layers: ['properties-markers'] });
      if (!features.length) setSelectedFeature(null);
    });
  }, [mapLoaded, mapData]);

  // Apply filter — dim non-matching circles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('properties-markers')) return;
    if (activeFilter === 'all') {
      map.setPaintProperty('properties-markers', 'circle-opacity', 0.9);
      map.setPaintProperty('properties-markers', 'circle-stroke-width', 1.5);
    } else {
      const hex = STATUS_HEX[activeFilter] || '#9CA3AF';
      map.setPaintProperty('properties-markers', 'circle-opacity', [
        'case',
        ['==', ['get', 'color'], hex], 0.95,
        0.15,
      ]);
      map.setPaintProperty('properties-markers', 'circle-stroke-width', [
        'case',
        ['==', ['get', 'color'], hex], 2.5,
        0.5,
      ]);
    }
  }, [activeFilter]);

  const statusLabels: Record<string, string> = {
    not_knocked: 'Not Knocked', knocked: 'Knocked', appointment_set: 'Appointment Set',
    dnc: 'Do Not Knock', existing_customer: 'Existing Customer', dnc_pending: 'DNC Pending',
  };

  return (
    <div className="relative flex flex-col" style={{ height: 'calc(100vh - 280px)', minHeight: '400px' }}>
      {/* Filter toolbar */}
      <div className="flex gap-1.5 flex-wrap px-1 py-2 bg-background border-b">
        {MAP_FILTERS.map(f => (
          <button
            key={f.key}
            onClick={() => setActiveFilter(f.key)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${
              activeFilter === f.key
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card border text-muted-foreground hover:bg-muted'
            }`}
          >
            {f.key !== 'all' && (
              <div className="w-2 h-2 rounded-full" style={{ background: STATUS_HEX[f.key] }} />
            )}
            {f.label}
          </button>
        ))}
      </div>

      {/* Map container */}
      <div className="relative flex-1">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <span className="text-sm text-muted-foreground">Loading properties...</span>
            </div>
          </div>
        )}
        <div ref={mapContainer} className="w-full h-full" />

        {/* Property count badge */}
        {mapData && (
          <div className="absolute top-2 left-2 bg-card/95 backdrop-blur rounded-lg border px-2.5 py-1.5 shadow text-xs">
            <span className="font-semibold">{mapData.features?.length ?? 0}</span>
            <span className="text-muted-foreground"> properties</span>
          </div>
        )}

        {/* Clicked property detail panel */}
        {selectedFeature && (
          <div className="absolute top-2 right-2 w-64 bg-card border rounded-xl shadow-xl overflow-hidden">
            <div className="p-3 space-y-2">
              <div className="flex items-start justify-between gap-1">
                <div className="flex items-start gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full mt-1 flex-shrink-0"
                    style={{ background: selectedFeature.color }} />
                  <div>
                    <p className="text-sm font-bold leading-tight">{selectedFeature.address}</p>
                    <p className="text-xs text-muted-foreground">{selectedFeature.city}, CO</p>
                  </div>
                </div>
                <button onClick={() => setSelectedFeature(null)} className="p-1 rounded hover:bg-muted">
                  <X size={12} />
                </button>
              </div>

              <div className="text-xs">
                <span className="px-1.5 py-0.5 rounded-full font-medium"
                  style={{ background: selectedFeature.color + '22', color: selectedFeature.color }}>
                  {statusLabels[selectedFeature.status] || selectedFeature.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-xs">
                {selectedFeature.ownerName && (
                  <div className="bg-muted/40 rounded p-1.5">
                    <div className="text-muted-foreground">Owner</div>
                    <div className="font-medium truncate">{selectedFeature.ownerName}</div>
                  </div>
                )}
                {selectedFeature.occupancyStatus && (
                  <div className="bg-muted/40 rounded p-1.5">
                    <div className="text-muted-foreground">Occupancy</div>
                    <div className="font-medium capitalize">{selectedFeature.occupancyStatus.replace(/_/g, ' ')}</div>
                  </div>
                )}
                {selectedFeature.totalKnocks > 0 && (
                  <div className="bg-muted/40 rounded p-1.5">
                    <div className="text-muted-foreground">Knocks</div>
                    <div className="font-medium">{selectedFeature.totalKnocks}x</div>
                  </div>
                )}
                {selectedFeature.lastDisposition && (
                  <div className="bg-muted/40 rounded p-1.5">
                    <div className="text-muted-foreground">Last Result</div>
                    <div className="font-medium capitalize">{selectedFeature.lastDisposition.replace(/_/g, ' ')}</div>
                  </div>
                )}
              </div>

              {selectedFeature.flagReason && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded p-1.5 text-xs text-red-700 dark:text-red-300">
                  Flag: {selectedFeature.flagReason}
                </div>
              )}

              {isManager && (
                <div className="flex gap-1.5 pt-1">
                  <button
                    className="flex-1 py-1.5 rounded-lg text-xs border border-amber-300 text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30 font-medium"
                    onClick={() => {
                      // Convert feature properties back to Property shape
                      onFlagProperty({
                        id: selectedFeature.id, address: selectedFeature.address,
                        city: selectedFeature.city, state: 'CO',
                        occupancyStatus: selectedFeature.occupancyStatus || 'unknown',
                        ownerName: selectedFeature.ownerName, ownerType: selectedFeature.ownerType,
                        isSuppressed: selectedFeature.isSuppressed,
                      });
                    }}
                  >
                    <Flag size={10} className="inline mr-1" />Flag DNC
                  </button>
                  {selectedFeature.status !== 'existing_customer' && (
                    <button
                      className="flex-1 py-1.5 rounded-lg text-xs border border-purple-300 text-purple-700 hover:bg-purple-50 dark:hover:bg-purple-950/30 font-medium"
                      onClick={() => {
                        onMarkCustomer({
                          id: selectedFeature.id, address: selectedFeature.address,
                          city: selectedFeature.city, state: 'CO',
                          occupancyStatus: selectedFeature.occupancyStatus || 'unknown',
                          ownerName: selectedFeature.ownerName, ownerType: selectedFeature.ownerType,
                          isSuppressed: selectedFeature.isSuppressed,
                        });
                      }}
                    >
                      <Building2 size={10} className="inline mr-1" />Customer
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function TerritoryCoverage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const isManager = ["admin", "marketing_manager"].includes(user?.role ?? "");

  const [selectedTerritoryId, setSelectedTerritoryId] = useState<number | null>(null);
  const [filterColor, setFilterColor] = useState("all");
  const [search, setSearch] = useState("");
  const [detailProperty, setDetailProperty] = useState<Property | null>(null);
  const [flagProperty, setFlagProperty] = useState<Property | null>(null);
  const [customerProperty, setCustomerProperty] = useState<Property | null>(null);
  const [viewMode, setViewMode] = useState<'map' | 'grid'>('map');

  const { data: territories = [], isLoading: tLoading } = useQuery<Territory[]>({
    queryKey: ["/api/territories"],
  });
  const { data: properties = [], isLoading: pLoading } = useQuery<Property[]>({
    queryKey: ["/api/properties"],
  });
  const { data: knockStatuses = [], isLoading: ksLoading } = useQuery<KnockStatus[]>({
    queryKey: ["/api/property-knock-status"],
  });
  const { data: flags = [] } = useQuery<PropertyFlag[]>({
    queryKey: ["/api/property-flags"],
  });
  const { data: workHistory = [] } = useQuery<WorkHistory[]>({
    queryKey: ["/api/property-work-history"],
  });
  const { data: visits = [] } = useQuery<Visit[]>({
    queryKey: ["/api/visits"],
  });
  const { data: users = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
  });

  const isLoading = tLoading || pLoading || ksLoading;

  // Set default territory once loaded
  const activeTerritories = territories.filter(t => t.status === "active");
  const effectiveTerritoryId = selectedTerritoryId ?? activeTerritories[0]?.id ?? null;

  const knockStatusMap = useMemo(() => {
    const m = new Map<number, KnockStatus>();
    knockStatuses.forEach(s => m.set(s.propertyId, s));
    return m;
  }, [knockStatuses]);

  const territoryProperties = useMemo(() =>
    properties.filter(p => p.territoryId === effectiveTerritoryId),
    [properties, effectiveTerritoryId]
  );

  const filteredProperties = useMemo(() => {
    return territoryProperties.filter(p => {
      const status = knockStatusMap.get(p.id);
      const color = status?.coverageColor ?? "gray";
      if (filterColor !== "all" && color !== filterColor) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!p.address.toLowerCase().includes(q) && !p.city.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [territoryProperties, knockStatusMap, filterColor, search]);

  // Summary stats
  const summary = useMemo(() => {
    const statuses = territoryProperties.map(p => knockStatusMap.get(p.id));
    return {
      total: territoryProperties.length,
      knocked: statuses.filter(s => (s?.totalKnocks ?? 0) > 0).length,
      notKnocked: statuses.filter(s => (s?.totalKnocks ?? 0) === 0).length,
      apptSet: statuses.filter(s => s?.appointmentSet === 1).length,
      dnc: statuses.filter(s => s?.dncStatus === "approved").length,
      customers: statuses.filter(s => s?.isExistingCustomer === 1).length,
      coveragePct: territoryProperties.length > 0
        ? Math.round((statuses.filter(s => (s?.totalKnocks ?? 0) > 0).length / territoryProperties.length) * 100)
        : 0,
    };
  }, [territoryProperties, knockStatusMap]);

  const flagMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/property-flags", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/property-flags"] });
      qc.invalidateQueries({ queryKey: ["/api/property-knock-status"] });
      setFlagProperty(null);
      toast({ title: "Flag submitted for manager review." });
    },
    onError: () => toast({ title: "Failed to submit flag", variant: "destructive" }),
  });

  const workMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/property-work-history", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/property-work-history"] });
      qc.invalidateQueries({ queryKey: ["/api/property-knock-status"] });
      setCustomerProperty(null);
      toast({ title: "Property marked as existing customer." });
    },
    onError: () => toast({ title: "Failed to record job", variant: "destructive" }),
  });

  if (isLoading) {
    return (
      <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
        <div className="h-8 bg-muted rounded animate-pulse w-48" />
        <div className="h-20 bg-muted rounded animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="h-28 bg-muted rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      {/* Territory selector + view toggle */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">Territory Coverage</h2>
          {/* Map / Grid toggle */}
          <div className="flex items-center gap-1 bg-muted rounded-lg p-1">
            <button
              onClick={() => setViewMode('map')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'map' ? 'bg-background shadow text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Map size={13} /> Map
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'grid' ? 'bg-background shadow text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <LayoutGrid size={13} /> Grid
            </button>
          </div>
        </div>
        {activeTerritories.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active territories found.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {territories.map(t => (
              <button
                key={t.id}
                onClick={() => setSelectedTerritoryId(t.id)}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
                  (effectiveTerritoryId === t.id)
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card border text-muted-foreground hover:bg-muted"
                }`}
              >
                {t.name}
                <span className="ml-1.5 text-xs opacity-60">{t.division}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
        {[
          { label: "Total", value: summary.total, color: "text-foreground" },
          { label: "Knocked", value: summary.knocked, color: "text-blue-600" },
          { label: "Not Knocked", value: summary.notKnocked, color: "text-muted-foreground" },
          { label: "Appt Set", value: summary.apptSet, color: "text-green-600" },
          { label: "DNC", value: summary.dnc, color: "text-red-600" },
          { label: "Customers", value: summary.customers, color: "text-purple-600" },
          { label: "Coverage", value: `${summary.coveragePct}%`, color: "text-primary" },
        ].map(s => (
          <div key={s.label} className="bg-card border rounded-lg p-2.5 text-center">
            <div className={`text-lg font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>

      {/* MAP VIEW */}
      {viewMode === 'map' && (
        <TerritoryMap
          territoryId={effectiveTerritoryId}
          isManager={isManager}
          onMarkCustomer={(p) => setCustomerProperty(p)}
          onFlagProperty={(p) => setFlagProperty(p)}
        />
      )}

      {/* GRID VIEW */}
      {viewMode === 'grid' && (
        <>
          {/* Legend */}
          <div className="flex flex-wrap gap-2">
            {Object.entries(COLOR_STYLES).map(([color, s]) => (
              <button
                key={color}
                onClick={() => setFilterColor(filterColor === color ? "all" : color)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${
                  filterColor === color ? "ring-2 ring-offset-1 ring-primary" : "opacity-80 hover:opacity-100"
                } ${s.badge}`}
              >
                <span className={`w-2 h-2 rounded-full ${s.dot}`} />
                {s.label}
              </button>
            ))}
            {filterColor !== "all" && (
              <button
                onClick={() => setFilterColor("all")}
                className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border text-muted-foreground hover:bg-muted"
              >
                <X size={10} /> Clear filter
              </button>
            )}
          </div>

          {/* Search */}
          <div className="relative max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8 h-8 text-sm"
              placeholder="Search by address or street..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          {/* Property Grid */}
          {territoryProperties.length === 0 ? (
            <div className="bg-card border rounded-lg p-12 text-center">
              <MapPin size={32} className="mx-auto text-muted-foreground mb-3 opacity-40" />
              <h3 className="font-medium text-muted-foreground">No properties in this territory</h3>
              <p className="text-sm text-muted-foreground mt-1">Properties will appear here once added to the territory.</p>
            </div>
          ) : filteredProperties.length === 0 ? (
            <div className="bg-card border rounded-lg p-8 text-center text-muted-foreground text-sm">
              No properties match your current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredProperties.map(p => (
                <PropertyCard
                  key={p.id}
                  property={p}
                  status={knockStatusMap.get(p.id)}
                  isManager={isManager}
                  onDetail={() => setDetailProperty(p)}
                  onFlag={() => setFlagProperty(p)}
                  onMarkCustomer={() => setCustomerProperty(p)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Dialogs */}
      {detailProperty && (
        <PropertyDetailDialog
          property={detailProperty}
          status={knockStatusMap.get(detailProperty.id)}
          flags={flags}
          workHistory={workHistory}
          visits={visits}
          users={users}
          isManager={isManager}
          onClose={() => setDetailProperty(null)}
        />
      )}

      {flagProperty && (
        <FlagDNCDialog
          property={flagProperty}
          onClose={() => setFlagProperty(null)}
          onSubmit={(flagType, reason, notes) => {
            flagMutation.mutate({
              propertyId: flagProperty.id,
              flagType,
              reason,
              repNotes: notes || null,
            });
          }}
        />
      )}

      {customerProperty && isManager && (
        <MarkCustomerDialog
          property={customerProperty}
          onClose={() => setCustomerProperty(null)}
          onSubmit={(division, jobType, date, value, notes) => {
            workMutation.mutate({
              propertyId: customerProperty.id,
              division,
              jobType,
              completedDate: date,
              contractValue: value ? parseFloat(value) : null,
              projectNotes: notes || null,
            });
          }}
        />
      )}
    </div>
  );
}
