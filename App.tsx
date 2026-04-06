import { Switch, Route, Router, Link, useLocation } from "wouter";
import { lazy, Suspense } from "react";
import { useHashLocation } from "wouter/use-hash-location";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { useState, useEffect } from "react";
import { AuthProvider, useAuth, ROLE_META } from "@/lib/auth";
import {
  LayoutDashboard, Map, Users, CalendarDays, ListChecks,
  BarChart3, ChevronLeft, ChevronRight, Menu, Smartphone,
  Bell, Sun, Moon, Brain, ShieldOff, Copy, TrendingUp,
  GitBranch, UserCheck, Activity, FileText, RefreshCw,
  LogOut, KeyRound, ChevronDown, Home, Grid3X3, ClipboardCheck,
  MapPinned, ShieldAlert, Hammer, Phone
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Pages
import MyDashboard from "./pages/MyDashboard";
import TeamDashboard from "./pages/TeamDashboard";
import Dashboard from "./pages/Dashboard";
import Territories from "./pages/Territories";
import Leads from "./pages/Leads";
import Appointments from "./pages/Appointments";
import RepPerformance from "./pages/RepPerformance";
const FieldApp = lazy(() => import("./pages/FieldApp"));
import UserManagement from "./pages/UserManagement";
import PropertyIntelligence from "./pages/PropertyIntelligence";
import FollowUpQueue from "./pages/FollowUpQueue";
import Suppressions from "./pages/Suppressions";
import DuplicateReview from "./pages/DuplicateReview";
import TerritoryROI from "./pages/TerritoryROI";
import Pipeline from "./pages/Pipeline";
import Homeowners from "./pages/Homeowners";
import SalesActivities from "./pages/SalesActivities";
import DocumentsPage from "./pages/Documents";
import SalesforceSync from "./pages/SalesforceSync";
const BlockManagement = lazy(() => import("./pages/BlockManagement"));
import EstimateAppointments from "./pages/EstimateAppointments";
const TerritoryCoverage = lazy(() => import("./pages/TerritoryCoverage"));
import DNCQueue from "./pages/DNCQueue";
import WorkHistory from "./pages/WorkHistory";
import Login from "./pages/Login";
import ChangePassword from "./pages/ChangePassword";
import NotFound from "./pages/not-found";
import CallCenterDashboard from "./pages/CallCenterDashboard";
import LiveScrub from "./pages/LiveScrub";
import ConfirmationCall from "./pages/ConfirmationCall";

// ─── Nav items per role ────────────────────────────────────────────────────
// Each role sees a different, focused set of nav items.

const NAV_BY_ROLE: Record<string, { href: string; label: string; icon: React.ElementType }[]> = {
  call_center_agent: [
    { href: "/", label: "Call Center", icon: Phone },
    { href: "/field", label: "Field App", icon: Smartphone },
  ],

  marketer: [
    { href: "/", label: "My Dashboard", icon: Home },
    { href: "/field", label: "Field App", icon: Smartphone },
  ],

  team_lead: [
    { href: "/", label: "Team Dashboard", icon: Users },
    { href: "/field", label: "Field App", icon: Smartphone },
    { href: "/dnc-queue", label: "DNC Queue", icon: ShieldAlert },
  ],

  marketing_manager: [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/territories", label: "Territories", icon: Map },
    { href: "/blocks", label: "Block Management", icon: Grid3X3 },
    { href: "/coverage", label: "Territory Coverage", icon: MapPinned },
    { href: "/dnc-queue", label: "DNC Queue", icon: ShieldAlert },
    { href: "/work-history", label: "Work History", icon: Hammer },
    { href: "/leads", label: "Leads & Activity", icon: ListChecks },
    { href: "/appointments", label: "Appointments", icon: CalendarDays },
    { href: "/estimates", label: "Estimates", icon: ClipboardCheck },
    { href: "/performance", label: "Rep Performance", icon: BarChart3 },
    { href: "/call-center", label: "Call Center", icon: Phone },
    { href: "/field", label: "Field App", icon: Smartphone },
    { href: "/users", label: "Team & Users", icon: Users },
    { href: "/intelligence", label: "Prop. Intelligence", icon: Brain },
    { href: "/follow-ups", label: "Follow-Up Queue", icon: Bell },
    { href: "/suppressions", label: "Suppressions", icon: ShieldOff },
    { href: "/duplicates", label: "Duplicate Review", icon: Copy },
    { href: "/roi", label: "Territory ROI", icon: TrendingUp },
  ],

  admin: [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/territories", label: "Territories", icon: Map },
    { href: "/blocks", label: "Block Management", icon: Grid3X3 },
    { href: "/coverage", label: "Territory Coverage", icon: MapPinned },
    { href: "/dnc-queue", label: "DNC Queue", icon: ShieldAlert },
    { href: "/work-history", label: "Work History", icon: Hammer },
    { href: "/leads", label: "Leads & Activity", icon: ListChecks },
    { href: "/appointments", label: "Appointments", icon: CalendarDays },
    { href: "/estimates", label: "Estimates", icon: ClipboardCheck },
    { href: "/performance", label: "Rep Performance", icon: BarChart3 },
    { href: "/call-center", label: "Call Center", icon: Phone },
    { href: "/field", label: "Field App", icon: Smartphone },
    { href: "/users", label: "Team & Users", icon: Users },
    { href: "/intelligence", label: "Prop. Intelligence", icon: Brain },
    { href: "/follow-ups", label: "Follow-Up Queue", icon: Bell },
    { href: "/suppressions", label: "Suppressions", icon: ShieldOff },
    { href: "/duplicates", label: "Duplicate Review", icon: Copy },
    { href: "/roi", label: "Territory ROI", icon: TrendingUp },
    { href: "/pipeline", label: "Pipeline", icon: GitBranch },
    { href: "/homeowners", label: "Homeowners", icon: UserCheck },
    { href: "/activities", label: "Sales Activities", icon: Activity },
    { href: "/documents", label: "Documents", icon: FileText },
    { href: "/salesforce", label: "SF Sync", icon: RefreshCw },
  ],
};

// ─── Sidebar section dividers for admin ────────────────────────────────────
const ADMIN_SECTION_BEFORE: Record<string, string> = {
  "/intelligence": "Intelligence",
  "/pipeline":     "CRM",
};

function usePendingFlagCount(role: string) {
  const enabled = ["admin", "marketing_manager", "team_lead"].includes(role);
  const { data } = useQuery<{ count: number }>({
    queryKey: ["/api/property-flags/pending-count"],
    queryFn: () => fetch("/api/property-flags/pending-count").then(r => r.json()),
    enabled,
    refetchInterval: 30000,
  });
  return enabled ? (data?.count ?? 0) : 0;
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const [location] = useLocation();
  const { user } = useAuth();
  const role = user?.role || "marketer";
  const navItems = NAV_BY_ROLE[role] || NAV_BY_ROLE.marketer;
  const roleMeta = ROLE_META[role];
  const pendingFlags = usePendingFlagCount(role);

  return (
    <aside
      className={`flex flex-col h-full transition-all duration-200 ${collapsed ? "w-14" : "w-56"}`}
      style={{
        background: "hsl(var(--sidebar-background))",
        borderRight: "1px solid hsl(var(--sidebar-border))",
        flexShrink: 0,
      }}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-3 py-4" style={{ borderBottom: "1px solid hsl(var(--sidebar-border))" }}>
        <div className="flex-shrink-0 w-8 h-8">
          <svg viewBox="0 0 32 32" fill="none" aria-label="Endeavor Exteriors">
            <rect width="32" height="32" rx="6" fill="hsl(213 72% 55%)" />
            <path d="M8 22 L16 8 L24 22" stroke="white" strokeWidth="2.5" strokeLinejoin="round" fill="none" />
            <rect x="10" y="18" width="12" height="2" rx="1" fill="white" />
          </svg>
        </div>
        {!collapsed && (
          <div>
            <div className="text-xs font-bold leading-tight" style={{ color: "hsl(var(--sidebar-accent-foreground))", fontFamily: "'Cabinet Grotesk', sans-serif" }}>
              ENDEAVOR
            </div>
            <div className="text-xs leading-tight" style={{ color: "hsl(var(--sidebar-foreground))", opacity: 0.7 }}>
              Field Operations
            </div>
          </div>
        )}
        <button
          onClick={onToggle}
          className="ml-auto p-1 rounded hover:bg-white/10 transition-colors"
          style={{ color: "hsl(var(--sidebar-foreground))", opacity: 0.6 }}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-3 overflow-y-auto">
        {navItems.map(({ href, label, icon: Icon }) => {
          const section = role === "admin" ? ADMIN_SECTION_BEFORE[href] : null;
          const isActive = href === "/" ? location === "/" : location.startsWith(href);

          return (
            <div key={href}>
              {section && !collapsed && (
                <div className="px-4 pt-4 pb-1">
                  <span className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: "hsl(var(--sidebar-foreground))", opacity: 0.4 }}>
                    {section}
                  </span>
                </div>
              )}
              <Link
                href={href}
                className={`flex items-center gap-3 mx-2 my-0.5 px-2.5 py-2 rounded-md text-sm transition-all duration-150 cursor-pointer ${
                  isActive ? "font-semibold" : "hover:bg-white/8"
                }`}
                style={{
                  color: isActive ? "hsl(var(--sidebar-primary))" : "hsl(var(--sidebar-foreground))",
                  background: isActive ? "hsl(var(--sidebar-accent))" : "transparent",
                }}
              >
                <Icon size={16} className="flex-shrink-0" />
                {!collapsed && <span>{label}</span>}
                {href === "/dnc-queue" && pendingFlags > 0 && !collapsed && (
                  <span className="ml-auto w-5 h-5 rounded-full bg-red-500 text-white text-[10px] flex items-center justify-center font-bold">
                    {pendingFlags}
                  </span>
                )}
              </Link>
            </div>
          );
        })}
      </nav>

      {/* Footer */}
      {!collapsed && user && (
        <div className="px-4 py-3" style={{ borderTop: "1px solid hsl(var(--sidebar-border))" }}>
          <div className="text-xs font-medium" style={{ color: "hsl(var(--sidebar-accent-foreground))" }}>
            {user.name}
          </div>
          <div className="text-xs mt-0.5" style={{ color: "hsl(var(--sidebar-foreground))", opacity: 0.5 }}>
            {roleMeta?.label || user.role}
          </div>
        </div>
      )}
    </aside>
  );
}

function Header({ onMobileMenuToggle }: { onMobileMenuToggle: () => void }) {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const [dark, setDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const role = user?.role || "marketer";
  const navItems = NAV_BY_ROLE[role] || [];
  const pageTitle = navItems.find(n => n.href !== "/" ? location.startsWith(n.href) : location === "/")?.label || "Dashboard";
  const roleMeta = ROLE_META[role];
  const initials = user?.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || "?";

  return (
    <header className="flex items-center gap-3 px-4 py-3 border-b bg-card">
      <button className="lg:hidden p-1.5 rounded hover:bg-muted transition-colors" onClick={onMobileMenuToggle}>
        <Menu size={18} />
      </button>
      <div className="flex-1">
        <h1 className="text-base font-semibold font-display">{pageTitle}</h1>
      </div>
      <div className="flex items-center gap-2">
        <button className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground" onClick={() => setDark(d => !d)}>
          {dark ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-muted transition-colors" data-testid="profile-menu">
                <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs font-bold">
                  {initials}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-medium leading-tight">{user.name.split(" ")[0]}</div>
                  <div className={`text-xs px-1.5 rounded-full font-medium ${roleMeta?.color || "bg-zinc-100 text-zinc-700"}`}>
                    {roleMeta?.label || user.role}
                  </div>
                </div>
                <ChevronDown size={12} className="text-muted-foreground hidden sm:block" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="px-3 py-2 border-b">
                <p className="text-sm font-medium">{user.name}</p>
                <p className="text-xs text-muted-foreground">{user.email}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{roleMeta?.description}</p>
              </div>
              <DropdownMenuItem onClick={() => setLocation("/change-password")} className="gap-2 cursor-pointer">
                <KeyRound size={13} /> Change password
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={async () => { await logout(); setLocation("/login"); }}
                className="gap-2 cursor-pointer text-destructive focus:text-destructive"
              >
                <LogOut size={13} /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}

// ─── Role-aware home component ─────────────────────────────────────────────
function HomeRoute() {
  const { user } = useAuth();
  if (user?.role === "marketer")          return <MyDashboard />;
  if (user?.role === "team_lead")         return <TeamDashboard />;
  if (user?.role === "marketing_manager") return <Dashboard />;
  if (user?.role === "call_center_agent") return <CallCenterDashboard />;
  return <Dashboard />;  // admin
}

function AppShell() {
  const { user, isLoading } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Switch>
        <Route path="/login" component={Login} />
        <Route path="/change-password" component={ChangePassword} />
        <Route component={Login} />
      </Switch>
    );
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `${sidebarCollapsed ? "56px" : "224px"} 1fr`,
        gridTemplateRows: "auto 1fr",
        height: "100dvh",
        transition: "grid-template-columns 200ms ease",
        overflow: "hidden",
      }}
    >
      <div className="hidden lg:flex" style={{ gridRow: "1 / -1" }}>
        <Sidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(c => !c)} />
      </div>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex" onClick={() => setMobileOpen(false)}>
          <div className="w-56 h-full" onClick={e => e.stopPropagation()}>
            <Sidebar collapsed={false} onToggle={() => setMobileOpen(false)} />
          </div>
          <div className="flex-1 bg-black/50" />
        </div>
      )}

      <Header onMobileMenuToggle={() => setMobileOpen(o => !o)} />

      <main className="main-scroll bg-background" style={{ gridColumn: 2 }}>
        <Suspense fallback={<div className="flex items-center justify-center h-full"><div className="w-6 h-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>}>
        <Switch>
          <Route path="/" component={HomeRoute} />
          <Route path="/territories" component={Territories} />
          <Route path="/leads" component={Leads} />
          <Route path="/appointments" component={Appointments} />
          <Route path="/performance" component={RepPerformance} />
          <Route path="/field" component={FieldApp} />
          <Route path="/users" component={UserManagement} />
          <Route path="/intelligence" component={PropertyIntelligence} />
          <Route path="/follow-ups" component={FollowUpQueue} />
          <Route path="/suppressions" component={Suppressions} />
          <Route path="/duplicates" component={DuplicateReview} />
          <Route path="/roi" component={TerritoryROI} />
          <Route path="/pipeline" component={Pipeline} />
          <Route path="/homeowners" component={Homeowners} />
          <Route path="/activities" component={SalesActivities} />
          <Route path="/documents" component={DocumentsPage} />
          <Route path="/salesforce" component={SalesforceSync} />
          <Route path="/blocks" component={BlockManagement} />
          <Route path="/estimates" component={EstimateAppointments} />
          <Route path="/coverage" component={TerritoryCoverage} />
          <Route path="/dnc-queue" component={DNCQueue} />
          <Route path="/work-history" component={WorkHistory} />
          <Route path="/call-center" component={CallCenterDashboard} />
          <Route path="/change-password" component={ChangePassword} />
          <Route component={NotFound} />
        </Switch>
        </Suspense>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router hook={useHashLocation}>
          <AppShell />
        </Router>
      </AuthProvider>
      <Toaster />
    </QueryClientProvider>
  );
}
