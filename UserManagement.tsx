import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useForm } from "react-hook-form";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Plus, Search, KeyRound, Eye, EyeOff, ShieldCheck, UserX, UserCheck, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth, ROLE_LABELS } from "@/lib/auth";

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  phone: string | null;
  status: string;
  createdAt: string;
}

const ROLE_CONFIG: Record<string, { label: string; cls: string; description: string }> = {
  marketer: {
    label: "Marketer",
    cls: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
    description: "Field rep — own territory, appointments, personal stats only",
  },
  team_lead: {
    label: "Team Lead",
    cls: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400",
    description: "Sees their assigned team's activity, stats, and appointments",
  },
  marketing_manager: {
    label: "Mktg. Manager",
    cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
    description: "Sees all team leads and reps — can add reps, assign territories, view all reports",
  },
  admin: {
    label: "Admin",
    cls: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
    description: "Full platform access — all settings, CRM, pipeline, user management",
  },
  call_center_agent: {
    label: "Call Center",
    cls: "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400",
    description: "Scheduling agent — handles live scrubs and confirmation calls",
  },
};

// Role → accessible pages (for display)
const ROLE_ACCESS: Record<string, string[]> = {
  marketer:          ["Personal Dashboard", "Field App"],
  team_lead:         ["Team Dashboard", "Team Activity", "Team Appointments", "Field App"],
  marketing_manager: ["Full Dashboard", "Territories", "Leads", "Appointments", "Rep Performance", "Team Mgmt", "Intelligence", "Follow-Ups", "Suppressions", "Duplicates", "ROI"],
  admin:             ["Everything — Full Access"],
  call_center_agent: ["Call Center Dashboard", "Scrub Queue", "Confirmation Queue"],
};

export default function UserManagement() {
  const { toast } = useToast();
  const { user: currentUser } = useAuth();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [showAdd, setShowAdd] = useState(false);
  const [setPasswordFor, setSetPasswordFor] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [forceChange, setForceChange] = useState(true);
  const [showPw, setShowPw] = useState(false);

  const { data: users = [], isLoading } = useQuery<User[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const form = useForm({
    defaultValues: { name: "", email: "", role: "canvasser", phone: "", status: "active" },
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/users", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      setShowAdd(false);
      form.reset();
      toast({ title: "User created", description: "Set their password so they can log in." });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/users/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      toast({ title: "User updated" });
    },
  });

  const setPasswordMutation = useMutation({
    mutationFn: ({ userId, password, forceChange }: { userId: number; password: string; forceChange: boolean }) =>
      apiRequest("POST", "/api/auth/set-password", { userId, password, forceChange }),
    onSuccess: () => {
      setSetPasswordFor(null);
      setNewPassword("");
      setForceChange(true);
      toast({ title: "Password set", description: forceChange ? "User will be prompted to change it on first login." : "Password updated." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const filtered = users.filter(u => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const isAdmin = currentUser?.role === "admin";
  // Marketing manager can add/view users but cannot change roles or deactivate
  const canAddUsers = isAdmin || currentUser?.role === "marketing_manager";
  const canChangeRoles = isAdmin;  // only admin can promote/demote roles

  return (
    <div className="p-6 space-y-5 max-w-[1100px] mx-auto">
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Users",    value: users.length },
          { label: "Canvassers",     value: users.filter(u => u.role === "canvasser").length },
          { label: "Sales Reps",     value: users.filter(u => u.role === "sales_rep").length },
          { label: "Active",         value: users.filter(u => u.status === "active").length },
        ].map(s => (
          <div key={s.label} className="bg-card rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">{s.label}</div>
            <div className="text-xl font-bold tabular font-display">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Role permissions overview */}
      <div className="bg-card border rounded-lg p-4">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <ShieldCheck size={15} className="text-primary" />
          Role Access Matrix
        </h3>
        <div className="overflow-x-auto">
          <table className="text-xs w-full min-w-[700px]">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2 pr-6 font-semibold text-muted-foreground w-36">Role</th>
                <th className="text-left py-2 font-semibold text-muted-foreground">Accessible Modules</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(ROLE_ACCESS).map(([role, pages]) => {
                const rc = ROLE_CONFIG[role];
                return (
                  <tr key={role} className="border-b last:border-0">
                    <td className="py-2 pr-6">
                      <span className={`${rc.cls} px-2 py-0.5 rounded-full text-xs font-medium`}>{rc.label}</span>
                    </td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-1">
                        {pages.map(p => (
                          <span key={p} className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-xs">{p}</span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* User table */}
      <div className="bg-card border rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b">
          <h3 className="text-sm font-semibold">Team Members</h3>
          <div className="flex gap-2 flex-wrap">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search..."
                className="pl-8 h-7 w-40 text-xs"
                value={search}
                onChange={e => setSearch(e.target.value)}
                data-testid="user-search"
              />
            </div>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="h-7 w-36 text-xs" data-testid="role-filter">
                <SelectValue placeholder="All Roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                {Object.entries(ROLE_CONFIG).map(([v, { label }]) => (
                  <SelectItem key={v} value={v}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canAddUsers && (
              <Button size="sm" className="h-7 text-xs gap-1" onClick={() => setShowAdd(true)} data-testid="add-user-btn">
                <Plus size={12} />
                Add User
              </Button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="p-4 space-y-2">
            {[...Array(5)].map((_, i) => <div key={i} className="h-12 skeleton rounded" />)}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-muted/30">
                  {["Name", "Email", "Role", "Phone", "Status", "Actions"].map(h => (
                    <th key={h} className="text-left px-4 py-2.5 font-semibold text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(u => {
                  const rc = ROLE_CONFIG[u.role] || { label: u.role, cls: "bg-zinc-100 text-zinc-700" };
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr key={u.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors" data-testid={`user-row-${u.id}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold">
                            {u.name[0]}
                          </div>
                          <div>
                            <span className="font-medium">{u.name}</span>
                            {isSelf && <span className="ml-1.5 text-xs text-muted-foreground">(you)</span>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                      <td className="px-4 py-3">
                        {canChangeRoles && !isSelf ? (
                          <Select
                            value={u.role}
                            onValueChange={val => updateMutation.mutate({ id: u.id, data: { role: val } })}
                          >
                            <SelectTrigger className="h-6 w-36 text-xs border-dashed" data-testid={`role-select-${u.id}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(ROLE_CONFIG).map(([v, { label }]) => (
                                <SelectItem key={v} value={v}>{label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <span className={`${rc.cls} px-2 py-0.5 rounded-full text-xs font-medium`}>{rc.label}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{u.phone || "—"}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          u.status === "active"
                            ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                            : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                        }`}>{u.status}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {canAddUsers && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 text-xs gap-1"
                              onClick={() => { setSetPasswordFor(u); setNewPassword(""); setForceChange(true); }}
                              data-testid={`set-password-${u.id}`}
                            >
                              <KeyRound size={10} />
                              Set Password
                            </Button>
                          )}
                          {canChangeRoles && !isSelf && (
                            <Button
                              size="sm"
                              variant="outline"
                              className={`h-6 text-xs gap-1 ${u.status === "active" ? "text-red-600 border-red-300 hover:bg-red-50 dark:hover:bg-red-900/20" : "text-green-600 border-green-300"}`}
                              onClick={() => updateMutation.mutate({ id: u.id, data: { status: u.status === "active" ? "inactive" : "active" } })}
                              data-testid={`toggle-status-${u.id}`}
                            >
                              {u.status === "active" ? <UserX size={10} /> : <UserCheck size={10} />}
                              {u.status === "active" ? "Deactivate" : "Activate"}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add User Dialog */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Team Member</DialogTitle>
          </DialogHeader>
          <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 mb-2">
            <AlertCircle size={13} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800 dark:text-amber-300">
              After creating the user, use "Set Password" to give them login credentials.
            </p>
          </div>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(d => createMutation.mutate(d))} className="space-y-3">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Full Name</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="First Last" className="h-8 text-sm" data-testid="user-name-input" />
                  </FormControl>
                </FormItem>
              )} />
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">Email</FormLabel>
                  <FormControl>
                    <Input {...field} type="email" placeholder="user@endeavorexteriors.com" className="h-8 text-sm" data-testid="user-email-input" />
                  </FormControl>
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="role" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Role</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="h-8 text-xs" data-testid="user-role-select">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(ROLE_CONFIG).map(([v, { label }]) => (
                          <SelectItem key={v} value={v}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
                <FormField control={form.control} name="phone" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Phone (optional)</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="720-555-0000" className="h-8 text-sm" />
                    </FormControl>
                  </FormItem>
                )} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={createMutation.isPending} data-testid="create-user-btn">
                  {createMutation.isPending ? "Creating..." : "Create User"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Set Password Dialog */}
      <Dialog open={!!setPasswordFor} onOpenChange={v => { if (!v) setSetPasswordFor(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound size={15} />
              Set Password — {setPasswordFor?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">New password (min 6 characters)</label>
              <div className="relative">
                <Input
                  type={showPw ? "text" : "password"}
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Enter password"
                  className="h-9 text-sm pr-9"
                  data-testid="new-password-input"
                />
                <button type="button" onClick={() => setShowPw(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={forceChange}
                onChange={e => setForceChange(e.target.checked)}
                className="rounded"
              />
              Require user to change password on first login
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSetPasswordFor(null)}>Cancel</Button>
            <Button
              size="sm"
              disabled={newPassword.length < 6 || setPasswordMutation.isPending}
              onClick={() => setPasswordFor && setPasswordMutation.mutate({
                userId: setPasswordFor.id,
                password: newPassword,
                forceChange,
              })}
              data-testid="confirm-set-password"
            >
              {setPasswordMutation.isPending ? "Setting..." : "Set Password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
