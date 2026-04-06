import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";

// ─── Role definitions ──────────────────────────────────────────────────────
//
// marketer         — field rep. Sees ONLY their own territory, their own
//                    appointments, and their own personal stats.
//
// team_lead        — leads a small team of marketers. Sees their assigned
//                    team's stats, activity, and appointments. Cannot access
//                    admin settings or manager-level reporting.
//
// marketing_manager— oversees all team leads + all marketers. Can add/edit
//                    reps, assign territories, see all dashboards and reports.
//                    Cannot access system admin settings.
//
// admin            — full platform access: all of the above plus user
//                    management, role changes, system settings, CRM data,
//                    pipeline, documents, Salesforce sync, etc.

// Page/feature slugs used by the frontend to show/hide sidebar items
export const ROLE_PERMISSIONS: Record<string, string[]> = {

  marketer: [
    "my-dashboard",   // personal stats only dashboard
    "my-territory",   // their one assigned territory
    "my-appointments",// their own appointments
    "field",          // field app for logging knocks
    "profile",        // change own password
  ],

  team_lead: [
    "my-dashboard",   // personal stats
    "team-dashboard", // team activity view
    "my-territory",   // own territory
    "my-appointments",// own appointments
    "team-activity",  // team's visits/leads/follow-ups (read only)
    "team-appointments", // team appointments board (read only)
    "field",
    "profile",
  ],

  marketing_manager: [
    "dashboard",          // full org dashboard
    "territories",        // all territories — assign + manage
    "leads",              // all leads + activity feed
    "appointments",       // all appointments
    "performance",        // rep performance page
    "field",              // can use field app
    "intelligence",       // property intelligence
    "follow-ups",         // follow-up queue
    "suppressions",       // suppression management
    "duplicates",         // duplicate review
    "roi",                // territory ROI
    "users",              // view + add reps — cannot change roles or delete
    "profile",
  ],

  admin: ["*"],           // full access — everything

  call_center_agent: [
    "call-center",    // their home dashboard
    "profile",
  ],
};

// ─── Role display metadata ──────────────────────────────────────────────────
export const ROLE_META: Record<string, { label: string; description: string; color: string }> = {
  marketer: {
    label: "Marketer",
    description: "Field rep — sees own territory, appointments, and personal stats",
    color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  },
  team_lead: {
    label: "Team Lead",
    description: "Leads a team — sees team activity and stats, no admin access",
    color: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400",
  },
  marketing_manager: {
    label: "Marketing Manager",
    description: "Oversees all team leads and reps — can add reps, assign territories",
    color: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
  },
  admin: {
    label: "Admin",
    description: "Full platform access — user management, CRM, pipeline, system settings",
    color: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  },
  call_center_agent: {
    label: "Call Center",
    description: "Scheduling agent — scrubs live appointments and makes confirmation calls",
    color: "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400",
  },
};

// ─── Password utilities ─────────────────────────────────────────────────────
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// ─── Middleware: require login ──────────────────────────────────────────────
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user?.id) {
    return res.status(401).json({ error: "Not authenticated", code: "UNAUTHENTICATED" });
  }
  next();
}

// ─── Middleware: require role ───────────────────────────────────────────────
export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user?.id) {
      return res.status(401).json({ error: "Not authenticated", code: "UNAUTHENTICATED" });
    }
    const role = req.user.role;
    if (role === "admin") return next(); // admin always passes
    if (!roles.includes(role)) {
      return res.status(403).json({ error: "Insufficient permissions", code: "FORBIDDEN" });
    }
    next();
  };
}

// ─── Helper: check if a user can manage other users ────────────────────────
export function canManageUsers(role: string): boolean {
  return role === "admin" || role === "marketing_manager";
}

// ─── Helper: check if a user has full org visibility ───────────────────────
export function hasOrgVisibility(role: string): boolean {
  return role === "admin" || role === "marketing_manager";
}
