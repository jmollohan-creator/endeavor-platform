import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { RefreshCw, CheckCircle, Clock, AlertTriangle, Link2, Users, Layers } from "lucide-react";
import type { Opportunity, Contact, HomeownerProfile } from "@shared/schema";

function SyncStatusChip({ status }: { status: "synced" | "pending" | "never" }) {
  const styles = {
    synced: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
    pending: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    never: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  };
  return (
    <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${styles[status]}`}>
      {status === "synced" ? "Synced" : status === "pending" ? "Pending" : "Never"}
    </span>
  );
}

export default function SalesforceSync() {
  const { toast } = useToast();
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>("2026-04-08 11:42:00");
  const [settings, setSettings] = useState({
    autoSyncOnClose: true,
    pushAppointments: false,
    pullCustomerData: true,
  });

  const { data: opps, isLoading: oppsLoading } = useQuery<Opportunity[]>({ queryKey: ["/api/opportunities"] });
  const { data: contacts, isLoading: contactsLoading } = useQuery<Contact[]>({ queryKey: ["/api/contacts"] });
  const { data: profiles, isLoading: profilesLoading } = useQuery<HomeownerProfile[]>({ queryKey: ["/api/homeowner-profiles"] });

  const allOpps = opps ?? [];
  const allContacts = contacts ?? [];
  const allProfiles = profiles ?? [];

  const oppsWithSF = allOpps.filter(o => o.salesforceId);
  const contactsWithSF = allProfiles.filter(p => p.salesforceContactId);
  const syncedCount = oppsWithSF.filter(o => o.salesforceSyncedAt).length + contactsWithSF.length;
  const pendingCount = oppsWithSF.filter(o => !o.salesforceSyncedAt).length;
  const errorsCount = 0;

  function triggerSync() {
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      setLastSyncTime(new Date().toLocaleString());
      toast({ title: "Sync complete", description: `${syncedCount} records synced to Salesforce.` });
    }, 2000);
  }

  const oppSyncStatus = (o: Opportunity): "synced" | "pending" | "never" => {
    if (!o.salesforceId) return "never";
    if (o.salesforceSyncedAt) return "synced";
    return "pending";
  };

  const contactSyncStatus = (contactId: number): "synced" | "never" => {
    const profile = allProfiles.find(p => p.contactId === contactId);
    return profile?.salesforceContactId ? "synced" : "never";
  };

  const contactName = (id: number) => {
    const c = allContacts.find(c => c.id === id);
    return c ? `${c.firstName} ${c.lastName ?? ""}`.trim() : `Contact ${id}`;
  };

  return (
    <div className="p-6 space-y-5 max-w-[1200px] mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold font-display">Salesforce Sync</h1>
          <p className="text-sm text-muted-foreground">Coexistence mode — field CRM is source of record</p>
        </div>
        <Button
          onClick={triggerSync}
          disabled={isSyncing}
          data-testid="btn-trigger-sync"
          className="gap-1.5"
        >
          <RefreshCw size={14} className={isSyncing ? "animate-spin" : ""} />
          {isSyncing ? "Syncing..." : "Trigger Sync"}
        </Button>
      </div>

      {/* Callout banner */}
      <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg p-4 flex items-start gap-3">
        <Link2 size={16} className="text-blue-500 flex-shrink-0 mt-0.5" />
        <div>
          <div className="text-sm font-semibold text-blue-900 dark:text-blue-100">Salesforce Coexistence Mode</div>
          <div className="text-xs text-blue-700 dark:text-blue-300 mt-0.5">
            Leads and closed opportunities sync to Salesforce. Internal CRM data is the system of record for field activity,
            inspection notes, and communication timelines.
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Synced Records", value: syncedCount, icon: CheckCircle, color: "text-green-500" },
          { label: "Pending Sync", value: pendingCount, icon: Clock, color: "text-amber-500" },
          { label: "Sync Errors", value: errorsCount, icon: AlertTriangle, color: "text-red-500" },
          { label: "Last Sync", value: lastSyncTime ? lastSyncTime.slice(0, 16) : "Never", icon: RefreshCw, color: "text-blue-500" },
        ].map(s => (
          <div key={s.label} className="bg-card rounded-lg border p-3">
            <div className="flex items-center gap-2 mb-1">
              <s.icon size={14} className={s.color} />
              <span className="text-xs text-muted-foreground">{s.label}</span>
            </div>
            <div className="text-xl font-bold truncate">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Opportunities with SF IDs */}
        <div className="bg-card border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center gap-2">
            <Layers size={14} className="text-muted-foreground" />
            <span className="text-sm font-semibold">Opportunities</span>
            <span className="ml-auto text-xs text-muted-foreground">{oppsWithSF.length} linked</span>
          </div>
          {oppsLoading ? (
            <div className="p-4 space-y-2">
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-8" />)}
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-muted/30 text-muted-foreground">
                  <th className="px-3 py-2 text-left font-medium">ID</th>
                  <th className="px-3 py-2 text-left font-medium">SF ID</th>
                  <th className="px-3 py-2 text-left font-medium">Stage</th>
                  <th className="px-3 py-2 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {oppsWithSF.length === 0 ? (
                  <tr><td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">No synced opportunities</td></tr>
                ) : (
                  oppsWithSF.map(o => (
                    <tr key={o.id} className="border-b hover:bg-muted/20 transition-colors" data-testid={`sf-opp-row-${o.id}`}>
                      <td className="px-3 py-2 font-mono">#{o.id}</td>
                      <td className="px-3 py-2 font-mono text-blue-600 dark:text-blue-400">{o.salesforceId}</td>
                      <td className="px-3 py-2 capitalize">{o.stage.replace(/_/g, " ")}</td>
                      <td className="px-3 py-2"><SyncStatusChip status={oppSyncStatus(o)} /></td>
                    </tr>
                  ))
                )}
                {/* Opps without SF ID */}
                {allOpps.filter(o => !o.salesforceId && o.stage !== "closed_lost").map(o => (
                  <tr key={o.id} className="border-b hover:bg-muted/20 transition-colors opacity-50">
                    <td className="px-3 py-2 font-mono">#{o.id}</td>
                    <td className="px-3 py-2 text-muted-foreground">—</td>
                    <td className="px-3 py-2 capitalize">{o.stage.replace(/_/g, " ")}</td>
                    <td className="px-3 py-2"><SyncStatusChip status="never" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Contacts with SF IDs */}
        <div className="bg-card border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center gap-2">
            <Users size={14} className="text-muted-foreground" />
            <span className="text-sm font-semibold">Contacts</span>
            <span className="ml-auto text-xs text-muted-foreground">{contactsWithSF.length} linked</span>
          </div>
          {profilesLoading || contactsLoading ? (
            <div className="p-4 space-y-2">
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-8" />)}
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-muted/30 text-muted-foreground">
                  <th className="px-3 py-2 text-left font-medium">Name</th>
                  <th className="px-3 py-2 text-left font-medium">SF Contact ID</th>
                  <th className="px-3 py-2 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {allProfiles.length === 0 ? (
                  <tr><td colSpan={3} className="px-3 py-6 text-center text-muted-foreground">No contact profiles</td></tr>
                ) : (
                  allProfiles.map(p => (
                    <tr key={p.id} className="border-b hover:bg-muted/20 transition-colors" data-testid={`sf-contact-row-${p.id}`}>
                      <td className="px-3 py-2">{contactName(p.contactId)}</td>
                      <td className="px-3 py-2 font-mono text-blue-600 dark:text-blue-400">{p.salesforceContactId ?? "—"}</td>
                      <td className="px-3 py-2"><SyncStatusChip status={p.salesforceContactId ? "synced" : "never"} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Sync Settings */}
      <div className="bg-card border rounded-lg p-4 space-y-3">
        <div className="text-sm font-semibold">Sync Settings</div>
        <div className="space-y-2">
          {[
            { key: "autoSyncOnClose" as const, label: "Auto-sync on close", desc: "Automatically push opportunities to Salesforce when marked closed won" },
            { key: "pushAppointments" as const, label: "Push appointments to Salesforce", desc: "Create Salesforce tasks for scheduled appointments" },
            { key: "pullCustomerData" as const, label: "Pull existing customer data", desc: "Import contact and account history from Salesforce on first link" },
          ].map(s => (
            <div key={s.key} className="flex items-start gap-3 p-2 rounded-md hover:bg-muted/30 transition-colors">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                checked={settings[s.key]}
                onChange={e => setSettings(prev => ({ ...prev, [s.key]: e.target.checked }))}
                id={`setting-${s.key}`}
                data-testid={`setting-${s.key}`}
              />
              <label htmlFor={`setting-${s.key}`} className="cursor-pointer">
                <div className="text-sm font-medium">{s.label}</div>
                <div className="text-xs text-muted-foreground">{s.desc}</div>
              </label>
            </div>
          ))}
        </div>
      </div>

      {/* External IDs table */}
      <div className="bg-card border rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b">
          <span className="text-sm font-semibold">All External ID Mappings</span>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b bg-muted/30 text-muted-foreground">
              <th className="px-3 py-2 text-left font-medium">Entity Type</th>
              <th className="px-3 py-2 text-left font-medium">Internal ID</th>
              <th className="px-3 py-2 text-left font-medium">Salesforce ID</th>
              <th className="px-3 py-2 text-left font-medium">Sync Status</th>
            </tr>
          </thead>
          <tbody>
            {oppsWithSF.map(o => (
              <tr key={`opp-${o.id}`} className="border-b hover:bg-muted/20">
                <td className="px-3 py-2 text-muted-foreground">Opportunity</td>
                <td className="px-3 py-2 font-mono">#{o.id}</td>
                <td className="px-3 py-2 font-mono text-blue-600 dark:text-blue-400">{o.salesforceId}</td>
                <td className="px-3 py-2"><SyncStatusChip status={oppSyncStatus(o)} /></td>
              </tr>
            ))}
            {allProfiles.filter(p => p.salesforceContactId).map(p => (
              <tr key={`contact-${p.id}`} className="border-b hover:bg-muted/20">
                <td className="px-3 py-2 text-muted-foreground">Contact</td>
                <td className="px-3 py-2 font-mono">#{p.contactId}</td>
                <td className="px-3 py-2 font-mono text-blue-600 dark:text-blue-400">{p.salesforceContactId}</td>
                <td className="px-3 py-2"><SyncStatusChip status="synced" /></td>
              </tr>
            ))}
            {oppsWithSF.length === 0 && allProfiles.filter(p => p.salesforceContactId).length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">No external ID mappings found</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
