import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { FileText, Image, FileCheck, ShieldCheck, Download, Trash2, Upload, FolderOpen, Files } from "lucide-react";
import type { Document, Property, User, Opportunity } from "@shared/schema";

const TYPE_COLORS: Record<string, { bg: string; icon: React.ReactNode }> = {
  proposal: { bg: "bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400", icon: <FileText size={20} /> },
  inspection_report: { bg: "bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400", icon: <FileCheck size={20} /> },
  contract: { bg: "bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400", icon: <ShieldCheck size={20} /> },
  photo: { bg: "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400", icon: <Image size={20} /> },
  warranty: { bg: "bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400", icon: <ShieldCheck size={20} /> },
  other: { bg: "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400", icon: <FileText size={20} /> },
};

const DOC_TYPES = ["photo", "proposal", "contract", "inspection_report", "warranty", "other"];

function fmtSize(kb?: number | null) {
  if (!kb) return "—";
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${kb} KB`;
}

export default function DocumentsPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [filterType, setFilterType] = useState("all");
  const [filterProperty, setFilterProperty] = useState("all");
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [groupByProperty, setGroupByProperty] = useState(false);
  const [form, setForm] = useState({
    name: "", type: "photo", propertyId: "", opportunityId: "",
    notes: "", sizeKb: "", uploadedById: "1",
  });

  const { data: docs, isLoading } = useQuery<Document[]>({ queryKey: ["/api/documents"] });
  const { data: properties } = useQuery<Property[]>({ queryKey: ["/api/properties"] });
  const { data: users } = useQuery<User[]>({ queryKey: ["/api/users"] });
  const { data: opportunities } = useQuery<Opportunity[]>({ queryKey: ["/api/opportunities"] });

  const deleteDoc = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/documents/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/documents"] });
      setDeleteId(null);
      toast({ title: "Document deleted" });
    },
    onError: () => toast({ title: "Error deleting document", variant: "destructive" }),
  });

  const uploadDoc = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/documents", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/documents"] });
      setShowUploadDialog(false);
      toast({ title: "Document added" });
    },
    onError: () => toast({ title: "Error adding document", variant: "destructive" }),
  });

  const propertyAddr = (id?: number | null) =>
    (properties ?? []).find(p => p.id === id)?.address ?? "Unknown";
  const uploaderName = (id?: number) =>
    (users ?? []).find(u => u.id === id)?.name ?? `User ${id}`;

  const allDocs = docs ?? [];
  const photos = allDocs.filter(d => d.type === "photo").length;
  const proposals = allDocs.filter(d => d.type === "proposal").length;
  const inspections = allDocs.filter(d => d.type === "inspection_report").length;

  const filtered = allDocs.filter(d => {
    if (filterType !== "all" && d.type !== filterType) return false;
    if (filterProperty !== "all" && d.propertyId !== Number(filterProperty)) return false;
    return true;
  });

  function handleUpload() {
    if (!form.name.trim()) {
      toast({ title: "File name is required", variant: "destructive" });
      return;
    }
    uploadDoc.mutate({
      name: form.name.trim(),
      type: form.type,
      url: `/uploads/${Date.now()}-${form.name.trim().replace(/\s+/g, "-")}`,
      propertyId: form.propertyId ? Number(form.propertyId) : null,
      opportunityId: form.opportunityId ? Number(form.opportunityId) : null,
      sizeKb: form.sizeKb ? Number(form.sizeKb) : null,
      notes: form.notes.trim() || null,
      uploadedById: Number(form.uploadedById),
    });
  }

  // Group by property view
  const propertyGroups: Record<number, Document[]> = {};
  filtered.forEach(d => {
    const pid = d.propertyId ?? 0;
    if (!propertyGroups[pid]) propertyGroups[pid] = [];
    propertyGroups[pid].push(d);
  });

  const DocCard = ({ d }: { d: Document }) => {
    const typeConf = TYPE_COLORS[d.type] ?? TYPE_COLORS.other;
    return (
      <div key={d.id} className="bg-card border rounded-lg p-3 flex gap-3" data-testid={`doc-card-${d.id}`}>
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${typeConf.bg}`}>
          {typeConf.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm truncate">{d.name}</div>
          <div className="text-xs text-muted-foreground mt-0.5">{propertyAddr(d.propertyId)}</div>
          {d.notes && <div className="text-xs text-muted-foreground mt-0.5 truncate">{d.notes}</div>}
          <div className="flex items-center gap-2 mt-1.5 text-xs text-muted-foreground">
            <span>{fmtSize(d.sizeKb)}</span>
            <span>·</span>
            <span>{uploaderName(d.uploadedById)}</span>
            <span>·</span>
            <span>{d.createdAt.slice(0, 10)}</span>
          </div>
        </div>
        <div className="flex flex-col gap-1.5 flex-shrink-0">
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => toast({ title: "Download started", description: d.name })}
            data-testid={`btn-download-${d.id}`}
          >
            <Download size={11} className="mr-1" /> Download
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-destructive hover:text-destructive"
            onClick={() => setDeleteId(d.id)}
            data-testid={`btn-delete-${d.id}`}
          >
            <Trash2 size={11} className="mr-1" /> Delete
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold font-display">Documents</h1>
          <p className="text-sm text-muted-foreground">Files & media library</p>
        </div>
        <Button onClick={() => setShowUploadDialog(true)} data-testid="btn-upload-file">
          <Upload size={14} className="mr-1.5" /> Upload File
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Files", value: allDocs.length, icon: Files, color: "text-blue-500" },
          { label: "Photos", value: photos, icon: Image, color: "text-gray-500" },
          { label: "Proposals", value: proposals, icon: FileText, color: "text-blue-500" },
          { label: "Inspection Reports", value: inspections, icon: FileCheck, color: "text-orange-500" },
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
      <div className="flex flex-wrap gap-2 items-center">
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="w-40" data-testid="filter-doc-type">
            <SelectValue placeholder="File type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {DOC_TYPES.map(t => <SelectItem key={t} value={t} className="capitalize">{t.replace(/_/g, " ")}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterProperty} onValueChange={setFilterProperty}>
          <SelectTrigger className="w-48" data-testid="filter-doc-property">
            <SelectValue placeholder="Property" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Properties</SelectItem>
            {(properties ?? []).map(p => <SelectItem key={p.id} value={String(p.id)}>{p.address}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button
          variant={groupByProperty ? "default" : "outline"}
          size="sm"
          className="h-9"
          onClick={() => setGroupByProperty(g => !g)}
          data-testid="btn-group-by-property"
        >
          <FolderOpen size={13} className="mr-1.5" /> {groupByProperty ? "Flat View" : "By Property"}
        </Button>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-20" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Files size={40} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">No documents found.</p>
          <Button className="mt-4" onClick={() => setShowUploadDialog(true)}>Upload First File</Button>
        </div>
      ) : groupByProperty ? (
        <div className="space-y-4">
          {Object.entries(propertyGroups).map(([pid, pdocs]) => (
            <div key={pid}>
              <div className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
                <FolderOpen size={12} />
                {pid === "0" ? "No Property" : propertyAddr(Number(pid))}
                <span className="ml-1">({pdocs.length})</span>
              </div>
              <div className="space-y-2">
                {pdocs.map(d => <DocCard key={d.id} d={d} />)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(d => <DocCard key={d.id} d={d} />)}
        </div>
      )}

      {/* Upload Dialog */}
      <Dialog open={showUploadDialog} onOpenChange={setShowUploadDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Document</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs">File Name *</Label>
              <Input className="mt-1" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Proposal-1420-Albion.pdf" data-testid="input-doc-name" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Type</Label>
                <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DOC_TYPES.map(t => <SelectItem key={t} value={t} className="capitalize">{t.replace(/_/g, " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Size (KB)</Label>
                <Input className="mt-1" type="number" value={form.sizeKb} onChange={e => setForm(f => ({ ...f, sizeKb: e.target.value }))} placeholder="e.g. 512" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Property</Label>
              <Select value={form.propertyId} onValueChange={v => setForm(f => ({ ...f, propertyId: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select property (optional)" /></SelectTrigger>
                <SelectContent>
                  {(properties ?? []).map(p => <SelectItem key={p.id} value={String(p.id)}>{p.address}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Opportunity</Label>
              <Select value={form.opportunityId} onValueChange={v => setForm(f => ({ ...f, opportunityId: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Link to opportunity (optional)" /></SelectTrigger>
                <SelectContent>
                  {(opportunities ?? []).map(o => <SelectItem key={o.id} value={String(o.id)}>#{o.id} / {o.division}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Uploader</Label>
              <Select value={form.uploadedById} onValueChange={v => setForm(f => ({ ...f, uploadedById: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(users ?? []).map(u => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Notes</Label>
              <Textarea className="mt-1" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} placeholder="Optional notes about this file" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowUploadDialog(false)}>Cancel</Button>
            <Button onClick={handleUpload} disabled={uploadDoc.isPending} data-testid="btn-save-doc">
              {uploadDoc.isPending ? "Saving..." : "Add Document"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Document</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The document record will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteId !== null && deleteDoc.mutate(deleteId)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
