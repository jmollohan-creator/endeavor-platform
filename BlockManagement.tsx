import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useState, useRef, useEffect, useCallback } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import maplibregl from "maplibre-gl";

import {
  MapPin, Plus, Users, CheckCircle, Clock, Home,
  ChevronRight, Trash2, Layers, ZoomIn
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Territory {
  id: number;
  name: string;
}

interface TerritoryStreet {
  id: number;
  territoryId: number;
  name: string;
  fromLabel?: string | null;
  toLabel?: string | null;
  coordinates: string; // JSON string [[lng,lat],...]
  estimatedHomes: number;
}

interface Block {
  id: number;
  territoryId: number;
  name: string;
  description?: string | null;
  streetNames?: string | null;
  estimatedHomes: number;
  status: string;
  knockedHomes: number;
}

interface BlockAssignment {
  id: number;
  blockId: number;
  assignedDate: string;
  rep1Id: number;
  rep2Id?: number | null;
  teamId?: number | null;
  status: string;
  completedHomes: number;
  appointmentsSet: number;
}

interface User {
  id: number;
  name: string;
  role: string;
  teamId?: number | null;
}

function parseCoords(raw: string): [number, number][] {
  try { return JSON.parse(raw); } catch { return []; }
}

function parseStreets(raw?: string | null): string[] {
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

function statusBadge(s: string) {
  const m: Record<string, string> = {
    active:      "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
    completed:   "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
    paused:      "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    pending:     "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    in_progress: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  };
  return m[s] ?? "bg-zinc-100 text-zinc-700";
}

// Street colors
const COLOR_DEFAULT   = "#94A3B8"; // slate-400 — available
const COLOR_SELECTED  = "#3B82F6"; // blue-500  — in current block being built
const COLOR_ASSIGNED  = "#10B981"; // green-500 — already in an existing block

// ─── Main Component ───────────────────────────────────────────────────────────
export default function BlockManagement() {
  const { toast } = useToast();
  const today = new Date().toISOString().slice(0, 10);

  // Map refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);

  // UI state
  const [selectedTerritoryId, setSelectedTerritoryId] = useState<number | null>(null);
  const [selectedStreetIds, setSelectedStreetIds] = useState<Set<number>>(new Set());
  const [blockName, setBlockName] = useState("");
  const [rep1Id, setRep1Id] = useState("");
  const [rep2Id, setRep2Id] = useState("");
  const [assignDate, setAssignDate] = useState(today);
  const [expandedBlockId, setExpandedBlockId] = useState<number | null>(null);

  // ─── Data fetching ─────────────────────────────────────────────────────────
  const { data: territories = [] } = useQuery<Territory[]>({
    queryKey: ["/api/territories"],
    queryFn: () => apiRequest("GET", "/api/territories").then(r => r.json()),
  });

  const { data: streets = [] } = useQuery<TerritoryStreet[]>({
    queryKey: ["/api/territory-streets", selectedTerritoryId],
    queryFn: () => apiRequest("GET", `/api/territory-streets${selectedTerritoryId ? `?territoryId=${selectedTerritoryId}` : ""}`).then(r => r.json()),
  });

  const { data: blocks = [] } = useQuery<Block[]>({
    queryKey: ["/api/blocks", selectedTerritoryId],
    queryFn: () => apiRequest("GET", `/api/blocks${selectedTerritoryId ? `?territoryId=${selectedTerritoryId}` : ""}`).then(r => r.json()),
  });

  const { data: assignments = [] } = useQuery<BlockAssignment[]>({
    queryKey: ["/api/block-assignments"],
    queryFn: () => apiRequest("GET", "/api/block-assignments").then(r => r.json()),
  });

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const reps = users.filter(u => u.role === "marketer" || u.role === "team_lead");

  // Streets that are already in a saved block
  const assignedStreetNames = new Set(
    blocks.flatMap(b => parseStreets(b.streetNames))
  );

  // ─── Mutations ─────────────────────────────────────────────────────────────
  const createBlockMutation = useMutation({
    mutationFn: async (payload: { blockData: any; assignmentData?: any }) => {
      const block = await apiRequest("POST", "/api/blocks", payload.blockData).then(r => r.json());
      if (payload.assignmentData) {
        await apiRequest("POST", "/api/block-assignments", {
          ...payload.assignmentData,
          blockId: block.id,
        });
      }
      return block;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/blocks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/block-assignments"] });
      setSelectedStreetIds(new Set());
      setBlockName("");
      setRep1Id("");
      setRep2Id("");
      toast({ title: "Block created and assigned" });
    },
    onError: () => toast({ title: "Failed to create block", variant: "destructive" }),
  });

  // ─── Map setup ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [-104.8900, 39.7350],
      zoom: 14,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => {
      setMapReady(true);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // ─── Render streets on map whenever data / selection changes ───────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || streets.length === 0) return;

    // Build GeoJSON FeatureCollection
    const geojson: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: streets.map(s => ({
        type: "Feature",
        id: s.id,
        geometry: {
          type: "LineString",
          coordinates: parseCoords(s.coordinates),
        },
        properties: {
          id: s.id,
          name: s.name,
          fromLabel: s.fromLabel ?? "",
          toLabel: s.toLabel ?? "",
          estimatedHomes: s.estimatedHomes,
          selected: selectedStreetIds.has(s.id) ? 1 : 0,
          assigned: assignedStreetNames.has(s.name) ? 1 : 0,
        },
      })),
    };

    // Remove old layers/source
    ["streets-line", "streets-line-selected", "streets-label"].forEach(id => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    if (map.getSource("streets")) map.removeSource("streets");

    map.addSource("streets", { type: "geojson", data: geojson });

    // Base line — grey for unassigned, green for already in a block
    map.addLayer({
      id: "streets-line",
      type: "line",
      source: "streets",
      filter: ["==", ["get", "selected"], 0],
      paint: {
        "line-color": [
          "case",
          ["==", ["get", "assigned"], 1], COLOR_ASSIGNED,
          COLOR_DEFAULT,
        ],
        "line-width": [
          "case",
          ["==", ["get", "assigned"], 1], 5,
          3,
        ],
        "line-opacity": 0.85,
      },
    });

    // Selected (blue) streets — drawn on top
    map.addLayer({
      id: "streets-line-selected",
      type: "line",
      source: "streets",
      filter: ["==", ["get", "selected"], 1],
      paint: {
        "line-color": COLOR_SELECTED,
        "line-width": 6,
        "line-opacity": 1,
      },
    });

    // Street labels at higher zoom
    map.addLayer({
      id: "streets-label",
      type: "symbol",
      source: "streets",
      minzoom: 15,
      layout: {
        "symbol-placement": "line",
        "text-field": ["get", "name"],
        "text-size": 11,
        "text-offset": [0, -1],
      },
      paint: {
        "text-color": "#1e293b",
        "text-halo-color": "#ffffff",
        "text-halo-width": 1.5,
      },
    });

    // Click handler — toggle selection
    const handleClick = (e: maplibregl.MapMouseEvent) => {
      const features = map.queryRenderedFeatures(e.point, {
        layers: ["streets-line", "streets-line-selected"],
      });
      if (!features.length) return;
      const clickedId = features[0].properties?.id as number;
      setSelectedStreetIds(prev => {
        const next = new Set(prev);
        if (next.has(clickedId)) next.delete(clickedId);
        else next.add(clickedId);
        return next;
      });
    };

    // Hover cursor
    const handleMouseEnter = () => { map.getCanvas().style.cursor = "pointer"; };
    const handleMouseLeave = () => { map.getCanvas().style.cursor = ""; };

    map.on("click", "streets-line", handleClick);
    map.on("click", "streets-line-selected", handleClick);
    map.on("mouseenter", "streets-line", handleMouseEnter);
    map.on("mouseleave", "streets-line", handleMouseLeave);
    map.on("mouseenter", "streets-line-selected", handleMouseEnter);
    map.on("mouseleave", "streets-line-selected", handleMouseLeave);

    // Fit to streets if territory changed
    if (streets.length > 0) {
      const allCoords = streets.flatMap(s => parseCoords(s.coordinates));
      if (allCoords.length > 1) {
        const bounds = allCoords.reduce(
          (b, c) => b.extend(c as [number, number]),
          new maplibregl.LngLatBounds(allCoords[0], allCoords[0])
        );
        map.fitBounds(bounds, { padding: 60, maxZoom: 15.5 });
      }
    }

    return () => {
      map.off("click", "streets-line", handleClick);
      map.off("click", "streets-line-selected", handleClick);
      map.off("mouseenter", "streets-line", handleMouseEnter);
      map.off("mouseleave", "streets-line", handleMouseLeave);
      map.off("mouseenter", "streets-line-selected", handleMouseEnter);
      map.off("mouseleave", "streets-line-selected", handleMouseLeave);
    };
  }, [mapReady, streets, selectedStreetIds, assignedStreetNames]);

  // ─── Derived values ────────────────────────────────────────────────────────
  const selectedStreets = streets.filter(s => selectedStreetIds.has(s.id));
  const totalEstimatedHomes = selectedStreets.reduce((sum, s) => sum + s.estimatedHomes, 0);

  function handleSaveBlock() {
    if (!blockName.trim() || selectedStreetIds.size === 0) return;
    const streetNames = selectedStreets.map(s => s.name);
    const blockData = {
      territoryId: selectedTerritoryId ?? (territories[0]?.id ?? 1),
      name: blockName.trim(),
      description: `${streetNames.join(", ")}`,
      streetNames: JSON.stringify(streetNames),
      estimatedHomes: totalEstimatedHomes,
      status: "active",
    };
    const assignmentData = rep1Id ? {
      assignedDate: assignDate,
      rep1Id: Number(rep1Id),
      rep2Id: rep2Id ? Number(rep2Id) : null,
      status: "pending",
      completedHomes: 0,
      appointmentsSet: 0,
    } : null;

    createBlockMutation.mutate({ blockData, assignmentData: assignmentData ?? undefined });
  }

  function getUserName(id?: number | null) {
    if (!id) return "—";
    return users.find(u => u.id === id)?.name ?? `User #${id}`;
  }

  const todayAssignments = assignments.filter(a => a.assignedDate === today);

  return (
    <div className="flex h-[calc(100vh-56px)] overflow-hidden">
      {/* ── Left sidebar ─────────────────────────────────────────────────────── */}
      <div className="w-80 flex-shrink-0 border-r bg-card flex flex-col overflow-hidden">
        {/* Territory selector */}
        <div className="p-3 border-b space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Territory</p>
          <Select
            value={selectedTerritoryId ? String(selectedTerritoryId) : "all"}
            onValueChange={v => {
              setSelectedTerritoryId(v === "all" ? null : Number(v));
              setSelectedStreetIds(new Set());
            }}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="All territories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All territories</SelectItem>
              {territories.map(t => (
                <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Block builder panel */}
        <div className="p-3 border-b space-y-3 bg-blue-50/60 dark:bg-blue-950/20">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
              <Layers size={13} /> Build New Block
            </p>
            {selectedStreetIds.size > 0 && (
              <button
                className="text-xs text-muted-foreground hover:text-foreground"
                onClick={() => setSelectedStreetIds(new Set())}
              >
                Clear
              </button>
            )}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {[
              { color: COLOR_DEFAULT, label: "Available" },
              { color: COLOR_SELECTED, label: "Selected" },
              { color: COLOR_ASSIGNED, label: "In block" },
            ].map(l => (
              <span key={l.label} className="flex items-center gap-1">
                <span className="w-3 h-1.5 rounded-full inline-block" style={{ background: l.color }} />
                {l.label}
              </span>
            ))}
          </div>

          {/* Selected streets */}
          {selectedStreetIds.size === 0 ? (
            <p className="text-xs text-muted-foreground italic py-1">
              Tap street lines on the map to add them to this block.
            </p>
          ) : (
            <div className="space-y-1">
              {selectedStreets.map(s => (
                <div key={s.id} className="flex items-center justify-between bg-white dark:bg-card rounded px-2 py-1 text-xs border">
                  <div>
                    <span className="font-medium">{s.name}</span>
                    {s.fromLabel && <span className="text-muted-foreground ml-1">{s.fromLabel} – {s.toLabel}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">{s.estimatedHomes}h</span>
                    <button
                      onClick={() => setSelectedStreetIds(p => { const n = new Set(p); n.delete(s.id); return n; })}
                      className="text-muted-foreground hover:text-red-500"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              ))}
              <p className="text-xs text-muted-foreground text-right">
                ~{totalEstimatedHomes} homes total
              </p>
            </div>
          )}

          {/* Block name */}
          <Input
            placeholder="Block name (e.g. Stapleton NE – Block G)"
            value={blockName}
            onChange={e => setBlockName(e.target.value)}
            className="h-8 text-xs"
          />

          {/* Rep assignment */}
          <div className="grid grid-cols-2 gap-2">
            <Select value={rep1Id} onValueChange={setRep1Id}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Rep 1" />
              </SelectTrigger>
              <SelectContent>
                {reps.map(r => <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={rep2Id} onValueChange={setRep2Id}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Rep 2 (opt)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {reps.map(r => <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Date */}
          <input
            type="date"
            value={assignDate}
            onChange={e => setAssignDate(e.target.value)}
            className="w-full border rounded px-2 py-1 text-xs bg-background h-8"
          />

          <Button
            size="sm"
            className="w-full text-xs"
            disabled={selectedStreetIds.size === 0 || !blockName.trim() || createBlockMutation.isPending}
            onClick={handleSaveBlock}
          >
            <Plus size={12} className="mr-1.5" />
            {createBlockMutation.isPending ? "Saving..." : rep1Id ? "Save & Assign Block" : "Save Block"}
          </Button>
        </div>

        {/* Existing blocks list */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
            Blocks{selectedTerritoryId ? "" : " — All Territories"}
          </p>
          {blocks.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">No blocks yet. Build one using the map.</p>
          ) : (
            blocks.map(block => {
              const blockAssignments = assignments.filter(a => a.blockId === block.id);
              const todayAssignment = blockAssignments.find(a => a.assignedDate === today);
              const pct = block.estimatedHomes > 0
                ? Math.round(block.knockedHomes / block.estimatedHomes * 100)
                : 0;
              const isExpanded = expandedBlockId === block.id;
              return (
                <div key={block.id} className="rounded-lg border bg-background text-xs overflow-hidden">
                  <button
                    className="w-full flex items-center justify-between px-3 py-2 hover:bg-muted/50 transition-colors text-left"
                    onClick={() => setExpandedBlockId(isExpanded ? null : block.id)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{block.name}</div>
                      <div className="text-muted-foreground text-[10px] flex items-center gap-2 mt-0.5">
                        <span className="flex items-center gap-0.5">
                          <Home size={9} /> {block.knockedHomes}/{block.estimatedHomes}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${statusBadge(block.status)}`}
                        >
                          {block.status}
                        </span>
                        {todayAssignment && (
                          <span className="text-blue-600 dark:text-blue-400 font-medium">Today</span>
                        )}
                      </div>
                    </div>
                    <ChevronRight
                      size={12}
                      className={`ml-2 flex-shrink-0 text-muted-foreground transition-transform ${isExpanded ? "rotate-90" : ""}`}
                    />
                  </button>

                  {isExpanded && (
                    <div className="px-3 pb-3 space-y-2 border-t bg-muted/20">
                      {/* Progress bar */}
                      <div className="pt-2">
                        <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                          <span>{block.knockedHomes} knocked</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-blue-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {/* Streets */}
                      {parseStreets(block.streetNames).length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {parseStreets(block.streetNames).map(s => (
                            <span key={s} className="bg-muted rounded-full px-2 py-0.5 text-[10px]">{s}</span>
                          ))}
                        </div>
                      )}

                      {/* Assignments */}
                      {blockAssignments.length > 0 ? (
                        <div className="space-y-1">
                          <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">Assignments</p>
                          {blockAssignments.slice(0, 3).map(a => (
                            <div key={a.id} className="flex items-center justify-between">
                              <span className="text-[10px]">
                                {getUserName(a.rep1Id)}{a.rep2Id ? ` + ${getUserName(a.rep2Id)}` : ""}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-muted-foreground">{a.assignedDate}</span>
                                <span className={`px-1 py-0.5 rounded text-[10px] font-medium ${statusBadge(a.status)}`}>
                                  {a.status.replace("_", " ")}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[10px] text-muted-foreground italic">Not yet assigned</p>
                      )}

                      {/* Quick assign for today */}
                      {!todayAssignment && (
                        <QuickAssignRow blockId={block.id} reps={reps} today={today} />
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Stats footer */}
        <div className="border-t px-3 py-2 grid grid-cols-3 gap-2 text-center bg-muted/20">
          {[
            { label: "Blocks", value: blocks.length, icon: Layers },
            { label: "Assigned today", value: todayAssignments.length, icon: Users },
            { label: "Completed", value: blocks.filter(b => b.status === "completed").length, icon: CheckCircle },
          ].map(s => (
            <div key={s.label}>
              <p className="text-sm font-bold">{s.value}</p>
              <p className="text-[10px] text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Map ──────────────────────────────────────────────────────────────── */}
      <div className="flex-1 relative">
        <div ref={mapContainerRef} className="w-full h-full" />

        {/* Hint overlay */}
        {mapReady && streets.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="bg-card/95 backdrop-blur border rounded-xl shadow-lg px-6 py-5 text-center max-w-xs">
              <MapPin size={28} className="mx-auto mb-2 text-muted-foreground opacity-50" />
              <p className="text-sm font-medium">Select a territory to see streets</p>
              <p className="text-xs text-muted-foreground mt-1">Then tap street lines to build a block</p>
            </div>
          </div>
        )}

        {/* Top-right info */}
        {streets.length > 0 && (
          <div className="absolute top-3 left-3 bg-card/95 backdrop-blur border rounded-lg px-3 py-2 shadow text-xs space-y-0.5 pointer-events-none">
            <p className="font-semibold">{streets.length} street segments</p>
            <p className="text-muted-foreground">
              {selectedStreetIds.size > 0
                ? `${selectedStreetIds.size} selected · ~${totalEstimatedHomes} homes`
                : "Tap a street to select it"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Quick assign row inside expanded block ────────────────────────────────────
function QuickAssignRow({ blockId, reps, today }: { blockId: number; reps: User[]; today: string }) {
  const { toast } = useToast();
  const [rep1, setRep1] = useState("");
  const [open, setOpen] = useState(false);

  const mut = useMutation({
    mutationFn: () => apiRequest("POST", "/api/block-assignments", {
      blockId,
      assignedDate: today,
      rep1Id: Number(rep1),
      rep2Id: null,
      status: "pending",
      completedHomes: 0,
      appointmentsSet: 0,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/block-assignments"] });
      toast({ title: "Assigned for today" });
      setOpen(false);
    },
  });

  if (!open) {
    return (
      <button
        className="w-full text-[10px] text-blue-600 dark:text-blue-400 hover:underline text-left pt-0.5"
        onClick={() => setOpen(true)}
      >
        + Assign for today
      </button>
    );
  }

  return (
    <div className="flex gap-1 items-center">
      <Select value={rep1} onValueChange={setRep1}>
        <SelectTrigger className="h-6 text-[10px] flex-1">
          <SelectValue placeholder="Select rep" />
        </SelectTrigger>
        <SelectContent>
          {reps.map(r => <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button size="sm" className="h-6 text-[10px] px-2" disabled={!rep1 || mut.isPending} onClick={() => mut.mutate()}>
        {mut.isPending ? "..." : "Assign"}
      </Button>
      <button className="text-[10px] text-muted-foreground" onClick={() => setOpen(false)}>✕</button>
    </div>
  );
}
