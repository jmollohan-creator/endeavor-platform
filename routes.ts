import type { Express } from "express";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "./index";
import { type Server } from "http";
import { storage } from "./storage";
import { hashPassword, verifyPassword, requireAuth, requireRole, attachUser, ROLE_PERMISSIONS } from "./auth";
import { insertUserSchema, insertTerritorySchema, insertLeadSchema, insertVisitSchema, insertAppointmentSchema, insertSuppressionSchema, insertContactSchema, insertPropertySchema, insertPropertyIntelligenceSchema, insertFollowUpSchema, insertDuplicateFlagSchema, insertTerritoryRoiSchema, insertOpportunitySchema, insertSalesActivitySchema, insertCommTimelineSchema, insertDocumentSchema, insertHomeownerProfileSchema, insertBlockSchema, insertBlockAssignmentSchema, insertEstimateAppointmentSchema, insertPropertyFlagSchema, insertPropertyWorkHistorySchema, insertPropertyKnockStatusSchema, insertScrubCallSchema, insertConfirmationCallSchema } from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  // ── Health check (Railway) ────────────────────────────────────────────────
  app.get("/api/health", (_req, res) => res.json({ ok: true, ts: Date.now() }));

  // ── Auth ───────────────────────────────────────────────────────────────────
  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Email and password required" });

    const users = storage.getUsers();
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!user) return res.status(401).json({ error: "Invalid email or password" });
    if (user.status !== "active") return res.status(403).json({ error: "Account is deactivated" });

    const auth = storage.getUserAuth(user.id);
    if (!auth) return res.status(401).json({ error: "No password set. Contact an administrator." });

    const valid = await verifyPassword(password, auth.passwordHash);
    if (!valid) return res.status(401).json({ error: "Invalid email or password" });

    storage.updateLastLogin(user.id);

    const token = jwt.sign(
      { id: user.id, role: user.role, name: user.name, email: user.email },
      JWT_SECRET,
      { expiresIn: "8h" }
    );

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      token,
      forcePasswordChange: auth.forceChange === 1,
      permissions: ROLE_PERMISSIONS[user.role] || [],
    });
  });

  app.post("/api/auth/logout", (req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/auth/me", (req, res) => {
    if (!req.user?.id) return res.status(401).json({ error: "Not authenticated", code: "UNAUTHENTICATED" });
    const user = storage.getUserById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    const auth = storage.getUserAuth(user.id);
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      status: user.status,
      forcePasswordChange: auth?.forceChange === 1,
      lastLogin: auth?.lastLogin,
      permissions: ROLE_PERMISSIONS[user.role] || [],
    });
  });

  app.post("/api/auth/change-password", requireAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters" });
    }
    const userId = req.user!.id;
    const auth = storage.getUserAuth(userId);
    if (!auth) return res.status(400).json({ error: "No auth record found" });

    // Skip current password check if forced change
    if (auth.forceChange !== 1) {
      if (!currentPassword) return res.status(400).json({ error: "Current password required" });
      const valid = await verifyPassword(currentPassword, auth.passwordHash);
      if (!valid) return res.status(401).json({ error: "Current password is incorrect" });
    }

    const hash = await hashPassword(newPassword);
    storage.setUserPassword(userId, hash, 0);
    res.json({ ok: true });
  });

  // Admin: set another user's password
  app.post("/api/auth/set-password", requireRole("admin", "marketing_manager"), async (req, res) => {
    const { userId, password, forceChange } = req.body;
    if (!userId || !password || password.length < 6) {
      return res.status(400).json({ error: "userId and password (min 6 chars) required" });
    }
    const user = storage.getUserById(Number(userId));
    if (!user) return res.status(404).json({ error: "User not found" });
    const hash = await hashPassword(password);
    storage.setUserPassword(Number(userId), hash, forceChange ? 1 : 0);
    res.json({ ok: true, userId, forceChange: !!forceChange });
  });

  app.get("/api/auth/permissions", (req, res) => {
    res.json(ROLE_PERMISSIONS);
  });

  // ── Scoped "my" routes ───────────────────────────────────────────────────────
  // Marketer: own stats only
  app.get("/api/my/stats", requireAuth, (req, res) => {
    const userId = req.user!.id;
    const myMetrics = storage.getRepMetrics(userId);
    const myVisits = storage.getVisits({ repId: userId });
    const myLeads = storage.getLeads({ repId: userId });
    const myAppointments = storage.getAppointments({ repId: userId });
    const today = new Date().toISOString().slice(0, 10);
    const todayMetrics = myMetrics.filter(m => m.date === today);
    const totalKnocked = myMetrics.reduce((s, m) => s + m.doorsKnocked, 0);
    const totalContacts = myMetrics.reduce((s, m) => s + m.contactsMade, 0);
    const totalAppts = myMetrics.reduce((s, m) => s + m.appointmentsSet, 0);
    const avgScore = myLeads.length > 0
      ? Math.round(myLeads.reduce((s, l) => s + l.qualityScore, 0) / myLeads.length)
      : 0;
    res.json({
      userId,
      doorsKnocked: totalKnocked,
      contactsMade: totalContacts,
      appointmentsSet: totalAppts,
      qualifiedLeads: myLeads.filter(l => l.status !== 'new' && l.status !== 'lost').length,
      avgLeadScore: avgScore,
      contactRate: totalKnocked > 0 ? (totalContacts / totalKnocked * 100).toFixed(1) : '0',
      apptRate: totalContacts > 0 ? (totalAppts / totalContacts * 100).toFixed(1) : '0',
      recentActivity: storage.getVisits({ repId: userId }).slice(0, 10),
      upcomingAppointments: myAppointments.filter(a => a.status !== 'completed' && a.status !== 'cancelled').slice(0, 5),
      dailyMetrics: myMetrics.slice(0, 7),
    });
  });

  // Team Lead: own team's stats
  app.get("/api/my/team-stats", requireAuth, (req, res) => {
    const userId = req.user!.id;
    const role = req.user!.role;
    // Find team this lead manages
    const teams = storage.getTeams();
    const myTeam = teams.find(t => t.managerId === userId);
    const allUsers = storage.getUsers();
    // Team members: users on team OR if no formal team, return own stats
    const teamMembers = myTeam
      ? allUsers.filter(u => u.teamId === myTeam.id)
      : [allUsers.find(u => u.id === userId)!];
    const teamIds = teamMembers.map(u => u.id);
    const allMetrics = storage.getRepMetrics();
    const teamMetrics = allMetrics.filter(m => teamIds.includes(m.repId));
    const allLeads = storage.getLeads();
    const teamLeads = allLeads.filter(l => teamIds.includes(l.repId));
    const allAppts = storage.getAppointments();
    const teamAppts = allAppts.filter(a => teamIds.includes(a.repId));
    res.json({
      team: myTeam,
      members: teamMembers.map(u => {
        const metrics = allMetrics.filter(m => m.repId === u.id);
        return {
          ...u,
          doorsKnocked: metrics.reduce((s, m) => s + m.doorsKnocked, 0),
          appointmentsSet: metrics.reduce((s, m) => s + m.appointmentsSet, 0),
          contactRate: metrics.length > 0
            ? (metrics.reduce((s, m) => s + m.contactRate, 0) / metrics.length * 100).toFixed(1)
            : '0',
        };
      }),
      totals: {
        doorsKnocked: teamMetrics.reduce((s, m) => s + m.doorsKnocked, 0),
        contactsMade: teamMetrics.reduce((s, m) => s + m.contactsMade, 0),
        appointmentsSet: teamMetrics.reduce((s, m) => s + m.appointmentsSet, 0),
        qualifiedLeads: teamLeads.filter(l => l.status !== 'new').length,
        avgLeadScore: teamLeads.length > 0
          ? Math.round(teamLeads.reduce((s, l) => s + l.qualityScore, 0) / teamLeads.length)
          : 0,
      },
      recentActivity: storage.getRecentVisits(20).filter(v => teamIds.includes(v.repId)),
      upcomingAppointments: teamAppts.filter(a => a.status !== 'completed').slice(0, 10),
    });
  });

  // ── Dashboard ──────────────────────────────────────────────────────────────
  app.get("/api/dashboard/stats", (_req, res) => {
    try {
      const stats = storage.getDashboardStats();
      res.json(stats);
    } catch (e) {
      res.status(500).json({ error: "Failed to get dashboard stats" });
    }
  });

  // ── Users ──────────────────────────────────────────────────────────────────
  app.get("/api/users", (_req, res) => {
    res.json(storage.getUsers());
  });

  app.get("/api/users/:id", (req, res) => {
    const user = storage.getUserById(Number(req.params.id));
    if (!user) return res.status(404).json({ error: "Not found" });
    res.json(user);
  });

  app.post("/api/users", (req, res) => {
    const parsed = insertUserSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const user = storage.createUser(parsed.data);
    res.status(201).json(user);
  });

  app.patch("/api/users/:id", (req, res) => {
    const user = storage.updateUser(Number(req.params.id), req.body);
    if (!user) return res.status(404).json({ error: "Not found" });
    res.json(user);
  });

  // ── Teams ──────────────────────────────────────────────────────────────────
  app.get("/api/teams", (_req, res) => {
    res.json(storage.getTeams());
  });

  // ── Territories ────────────────────────────────────────────────────────────
  app.get("/api/territories", (_req, res) => {
    res.json(storage.getTerritories());
  });

  app.get("/api/territories/:id", (req, res) => {
    const t = storage.getTerritoryById(Number(req.params.id));
    if (!t) return res.status(404).json({ error: "Not found" });
    res.json(t);
  });

  app.post("/api/territories", (req, res) => {
    const parsed = insertTerritorySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createTerritory(parsed.data));
  });

  app.patch("/api/territories/:id", (req, res) => {
    const t = storage.updateTerritory(Number(req.params.id), req.body);
    if (!t) return res.status(404).json({ error: "Not found" });
    res.json(t);
  });

  // ── Properties ─────────────────────────────────────────────────────────────
  app.get("/api/properties", (req, res) => {
    const filters: any = {};
    if (req.query.territoryId) filters.territoryId = Number(req.query.territoryId);
    if (req.query.occupancyStatus) filters.occupancyStatus = req.query.occupancyStatus as string;
    if (req.query.isSuppressed !== undefined) filters.isSuppressed = Number(req.query.isSuppressed);
    res.json(storage.getProperties(Object.keys(filters).length ? filters : undefined));
  });

  app.get("/api/properties/:id", (req, res) => {
    const p = storage.getPropertyById(Number(req.params.id));
    if (!p) return res.status(404).json({ error: "Not found" });
    const contacts = storage.getContactsByProperty(Number(req.params.id));
    const visits = storage.getVisits({ propertyId: Number(req.params.id) });
    res.json({ ...p, contacts, visits });
  });

  app.post("/api/properties", (req, res) => {
    const parsed = insertPropertySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createProperty(parsed.data));
  });

  // ── Contacts ───────────────────────────────────────────────────────────────
  app.get("/api/contacts", (_req, res) => {
    res.json(storage.getAllContacts());
  });

  app.post("/api/contacts", (req, res) => {
    const parsed = insertContactSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createContact(parsed.data));
  });

  // ── Leads ──────────────────────────────────────────────────────────────────
  app.get("/api/leads", (req, res) => {
    const filters: any = {};
    if (req.query.repId) filters.repId = Number(req.query.repId);
    if (req.query.status) filters.status = req.query.status as string;
    if (req.query.division) filters.division = req.query.division as string;
    res.json(storage.getLeads(Object.keys(filters).length ? filters : undefined));
  });

  app.get("/api/leads/:id", (req, res) => {
    const lead = storage.getLeadById(Number(req.params.id));
    if (!lead) return res.status(404).json({ error: "Not found" });
    const property = storage.getPropertyById(lead.propertyId);
    const contacts = property ? storage.getContactsByProperty(property.id) : [];
    const visits = storage.getVisits({ propertyId: lead.propertyId });
    res.json({ ...lead, property, contacts, visits });
  });

  app.post("/api/leads", (req, res) => {
    const parsed = insertLeadSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createLead(parsed.data));
  });

  app.patch("/api/leads/:id", (req, res) => {
    const lead = storage.updateLead(Number(req.params.id), req.body);
    if (!lead) return res.status(404).json({ error: "Not found" });
    res.json(lead);
  });

  // ── Visits ─────────────────────────────────────────────────────────────────
  app.get("/api/visits", (req, res) => {
    const filters: any = {};
    if (req.query.repId) filters.repId = Number(req.query.repId);
    if (req.query.propertyId) filters.propertyId = Number(req.query.propertyId);
    res.json(storage.getVisits(Object.keys(filters).length ? filters : undefined));
  });

  app.get("/api/visits/recent", (_req, res) => {
    res.json(storage.getRecentVisits(20));
  });

  app.post("/api/visits", (req, res) => {
    const parsed = insertVisitSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createVisit(parsed.data));
  });

  // ── Appointments ───────────────────────────────────────────────────────────
  app.get("/api/appointments", (req, res) => {
    const filters: any = {};
    if (req.query.repId) filters.repId = Number(req.query.repId);
    if (req.query.status) filters.status = req.query.status as string;
    if (req.query.division) filters.division = req.query.division as string;
    res.json(storage.getAppointments(Object.keys(filters).length ? filters : undefined));
  });

  app.post("/api/appointments", (req, res) => {
    const parsed = insertAppointmentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createAppointment(parsed.data));
  });

  app.patch("/api/appointments/:id", (req, res) => {
    const appt = storage.updateAppointment(Number(req.params.id), req.body);
    if (!appt) return res.status(404).json({ error: "Not found" });
    res.json(appt);
  });

  // ── Suppressions ───────────────────────────────────────────────────────────
  app.get("/api/suppressions", (_req, res) => {
    res.json(storage.getSuppressions());
  });

  app.post("/api/suppressions", (req, res) => {
    const parsed = insertSuppressionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createSuppression(parsed.data));
  });

  // ── Rep Metrics ────────────────────────────────────────────────────────────
  app.get("/api/rep-metrics", (req, res) => {
    const repId = req.query.repId ? Number(req.query.repId) : undefined;
    res.json(storage.getRepMetrics(repId));
  });

  // ── Property Intelligence ──────────────────────────────────────────────────
  app.get("/api/property-intelligence", (req, res) => {
    const propertyId = req.query.propertyId ? Number(req.query.propertyId) : undefined;
    res.json(storage.getPropertyIntelligence(propertyId));
  });

  app.post("/api/property-intelligence/override", (req, res) => {
    const { propertyId, status, reason, userId } = req.body;
    if (!propertyId || !status || !reason) return res.status(400).json({ error: "Missing required fields" });
    const result = storage.overrideOccupancy(Number(propertyId), status, reason, userId || 1);
    if (!result) return res.status(404).json({ error: "Not found" });
    res.json(result);
  });

  // ── Follow-Ups ─────────────────────────────────────────────────────────────
  app.get("/api/follow-ups", (req, res) => {
    const filters: any = {};
    if (req.query.repId) filters.repId = Number(req.query.repId);
    if (req.query.status) filters.status = req.query.status as string;
    if (req.query.priority) filters.priority = req.query.priority as string;
    res.json(storage.getFollowUps(Object.keys(filters).length ? filters : undefined));
  });

  app.post("/api/follow-ups", (req, res) => {
    const parsed = insertFollowUpSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createFollowUp(parsed.data));
  });

  app.patch("/api/follow-ups/:id", (req, res) => {
    const result = storage.updateFollowUp(Number(req.params.id), req.body);
    if (!result) return res.status(404).json({ error: "Not found" });
    res.json(result);
  });

  // ── Duplicate Flags ─────────────────────────────────────────────────────────
  app.get("/api/duplicate-flags", (req, res) => {
    const status = req.query.status as string | undefined;
    res.json(storage.getDuplicateFlags(status));
  });

  app.patch("/api/duplicate-flags/:id", (req, res) => {
    const result = storage.updateDuplicateFlag(Number(req.params.id), req.body);
    if (!result) return res.status(404).json({ error: "Not found" });
    res.json(result);
  });

  // ── Territory ROI ──────────────────────────────────────────────────────────
  app.get("/api/territory-roi", (req, res) => {
    const territoryId = req.query.territoryId ? Number(req.query.territoryId) : undefined;
    res.json(storage.getTerritoryRoi(territoryId));
  });

  // ── Intelligence Summary ───────────────────────────────────────────────────
  app.get("/api/intelligence/summary", (_req, res) => {
    res.json(storage.getIntelligenceSummary());
  });

  // ── Opportunities ───────────────────────────────────────────────────────────
  app.get("/api/opportunities", (req, res) => {
    const filters: any = {};
    if (req.query.ownerId) filters.ownerId = Number(req.query.ownerId);
    if (req.query.stage) filters.stage = req.query.stage as string;
    if (req.query.division) filters.division = req.query.division as string;
    res.json(storage.getOpportunities(Object.keys(filters).length ? filters : undefined));
  });

  app.get("/api/opportunities/:id", (req, res) => {
    const opp = storage.getOpportunityById(Number(req.params.id));
    if (!opp) return res.status(404).json({ error: "Not found" });
    const activities = storage.getSalesActivities({ opportunityId: opp.id });
    const timeline = storage.getCommTimeline(opp.contactId || undefined);
    const docs = storage.getDocuments({ opportunityId: opp.id });
    res.json({ ...opp, activities, timeline, docs });
  });

  app.post("/api/opportunities", (req, res) => {
    const parsed = insertOpportunitySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createOpportunity(parsed.data));
  });

  app.patch("/api/opportunities/:id", (req, res) => {
    const opp = storage.updateOpportunity(Number(req.params.id), req.body);
    if (!opp) return res.status(404).json({ error: "Not found" });
    res.json(opp);
  });

  // ── Sales Activities ─────────────────────────────────────────────────────────
  app.get("/api/sales-activities", (req, res) => {
    const filters: any = {};
    if (req.query.repId) filters.repId = Number(req.query.repId);
    if (req.query.opportunityId) filters.opportunityId = Number(req.query.opportunityId);
    if (req.query.leadId) filters.leadId = Number(req.query.leadId);
    res.json(storage.getSalesActivities(Object.keys(filters).length ? filters : undefined));
  });

  app.post("/api/sales-activities", (req, res) => {
    const parsed = insertSalesActivitySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createSalesActivity(parsed.data));
  });

  app.patch("/api/sales-activities/:id", (req, res) => {
    const act = storage.updateSalesActivity(Number(req.params.id), req.body);
    if (!act) return res.status(404).json({ error: "Not found" });
    res.json(act);
  });

  // ── Communication Timeline ─────────────────────────────────────────────────────
  app.get("/api/comm-timeline", (req, res) => {
    const contactId = req.query.contactId ? Number(req.query.contactId) : undefined;
    const propertyId = req.query.propertyId ? Number(req.query.propertyId) : undefined;
    res.json(storage.getCommTimeline(contactId, propertyId));
  });

  app.post("/api/comm-timeline", (req, res) => {
    const parsed = insertCommTimelineSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createCommEvent(parsed.data));
  });

  // ── Documents ──────────────────────────────────────────────────────────────
  app.get("/api/documents", (req, res) => {
    const filters: any = {};
    if (req.query.propertyId) filters.propertyId = Number(req.query.propertyId);
    if (req.query.leadId) filters.leadId = Number(req.query.leadId);
    if (req.query.opportunityId) filters.opportunityId = Number(req.query.opportunityId);
    res.json(storage.getDocuments(Object.keys(filters).length ? filters : undefined));
  });

  app.post("/api/documents", (req, res) => {
    const parsed = insertDocumentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createDocument(parsed.data));
  });

  app.delete("/api/documents/:id", (req, res) => {
    storage.deleteDocument(Number(req.params.id));
    res.status(204).send();
  });

  // ── Homeowner Profiles ─────────────────────────────────────────────────────────
  app.get("/api/homeowner-profiles", (_req, res) => {
    res.json(storage.getHomeownerProfiles());
  });

  app.get("/api/homeowner-profiles/:contactId", (req, res) => {
    const profile = storage.getHomeownerProfileByContactId(Number(req.params.contactId));
    if (!profile) return res.status(404).json({ error: "Not found" });
    const timeline = storage.getCommTimeline(Number(req.params.contactId));
    res.json({ ...profile, timeline });
  });

  app.post("/api/homeowner-profiles", (req, res) => {
    const parsed = insertHomeownerProfileSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.upsertHomeownerProfile(parsed.data));
  });

  // ── Pipeline Stats ───────────────────────────────────────────────────────────
  app.get("/api/pipeline/stats", (_req, res) => {
    res.json(storage.getPipelineStats());
  });

  // ── Blocks ─────────────────────────────────────────────────────────────────
  // Territory streets for map-based block builder
  app.get("/api/territory-streets", (req, res) => {
    const territoryId = req.query.territoryId ? Number(req.query.territoryId) : undefined;
    res.json(storage.getTerritoryStreets(territoryId));
  });

  app.get("/api/blocks", (req, res) => {
    const territoryId = req.query.territoryId ? Number(req.query.territoryId) : undefined;
    res.json(storage.getBlocks(territoryId));
  });

  app.get("/api/blocks/:id", (req, res) => {
    const block = storage.getBlockById(Number(req.params.id));
    if (!block) return res.status(404).json({ error: "Not found" });
    const assignments = storage.getBlockAssignments({}).filter(a => a.blockId === block.id);
    res.json({ ...block, assignments });
  });

  app.post("/api/blocks", (req, res) => {
    const parsed = insertBlockSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createBlock(parsed.data));
  });

  app.patch("/api/blocks/:id", (req, res) => {
    const block = storage.updateBlock(Number(req.params.id), req.body);
    if (!block) return res.status(404).json({ error: "Not found" });
    res.json(block);
  });

  // ── Block Assignments ───────────────────────────────────────────────────────
  app.get("/api/block-assignments", (req, res) => {
    const filters: any = {};
    if (req.query.repId) filters.repId = Number(req.query.repId);
    if (req.query.date) filters.date = req.query.date as string;
    if (req.query.teamId) filters.teamId = Number(req.query.teamId);
    res.json(storage.getBlockAssignments(Object.keys(filters).length ? filters : undefined));
  });

  app.get("/api/block-assignments/today", requireAuth, (req, res) => {
    const repId = req.user!.id;
    res.json(storage.getTodayAssignmentsForRep(repId));
  });

  app.post("/api/block-assignments", (req, res) => {
    const parsed = insertBlockAssignmentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createBlockAssignment(parsed.data));
  });

  app.post("/api/block-assignments/bulk", (req, res) => {
    const { assignments } = req.body;
    if (!Array.isArray(assignments)) return res.status(400).json({ error: "assignments must be array" });
    const results = storage.bulkAssignBlocks(assignments);
    res.status(201).json(results);
  });

  app.patch("/api/block-assignments/:id", (req, res) => {
    const result = storage.updateBlockAssignment(Number(req.params.id), req.body);
    if (!result) return res.status(404).json({ error: "Not found" });
    res.json(result);
  });

  // ── Assessor auto-populate ──────────────────────────────────────────────────
  app.get("/api/assessor/lookup", (req, res) => {
    const address = req.query.address as string;
    if (!address) return res.status(400).json({ error: "address required" });
    res.json(storage.lookupPropertyByAddress(address));
  });

  // ── Estimate Appointments ───────────────────────────────────────────────────
  app.get("/api/estimate-appointments", (req, res) => {
    const filters: any = {};
    if (req.query.repId) filters.repId = Number(req.query.repId);
    if (req.query.status) filters.status = req.query.status as string;
    if (req.query.blockId) filters.blockId = Number(req.query.blockId);
    res.json(storage.getEstimateAppointments(Object.keys(filters).length ? filters : undefined));
  });

  app.get("/api/estimate-appointments/my", requireAuth, (req, res) => {
    res.json(storage.getEstimateAppointments({ repId: req.user!.id }));
  });

  app.post("/api/estimate-appointments", (req, res) => {
    const parsed = insertEstimateAppointmentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createEstimateAppointment(parsed.data));
  });

  app.patch("/api/estimate-appointments/:id", (req, res) => {
    const result = storage.updateEstimateAppointment(Number(req.params.id), req.body);
    if (!result) return res.status(404).json({ error: "Not found" });
    res.json(result);
  });

  // ── Property Flags (DNC requests) ─────────────────────────────────────────────────
  app.get("/api/property-flags", (req, res) => {
    const filters: any = {};
    if (req.query.status) filters.status = req.query.status as string;
    if (req.query.propertyId) filters.propertyId = Number(req.query.propertyId);
    if (req.query.submittedById) filters.submittedById = Number(req.query.submittedById);
    res.json(storage.getPropertyFlags(Object.keys(filters).length ? filters : undefined));
  });

  app.get("/api/property-flags/pending-count", (_req, res) => {
    res.json({ count: storage.getPendingFlagCount() });
  });

  app.post("/api/property-flags", requireAuth, (req, res) => {
    const parsed = insertPropertyFlagSchema.safeParse({
      ...req.body,
      submittedById: req.user?.id,
    });
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.submitPropertyFlag(parsed.data));
  });

  app.post("/api/property-flags/:id/review", requireRole("admin", "marketing_manager", "team_lead"), async (req, res) => {
    const { status, reviewerNotes } = req.body;
    if (!['approved','denied'].includes(status)) {
      return res.status(400).json({ error: "status must be approved or denied" });
    }
    const result = storage.reviewPropertyFlag(
      Number(req.params.id),
      status,
      req.user!.id,
      reviewerNotes
    );
    if (!result) return res.status(404).json({ error: "Flag not found" });
    res.json(result);
  });

  // ── Property Work History ────────────────────────────────────────────────────
  app.get("/api/property-work-history", (req, res) => {
    const propertyId = req.query.propertyId ? Number(req.query.propertyId) : undefined;
    res.json(storage.getPropertyWorkHistory(propertyId));
  });

  app.post("/api/property-work-history", requireRole("admin", "marketing_manager"), (req, res) => {
    const parsed = insertPropertyWorkHistorySchema.safeParse({
      ...req.body,
      addedById: req.user?.id,
    });
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.addWorkHistory(parsed.data));
  });

  // ── Property Knock Status / Coverage Map ────────────────────────────────────
  app.get("/api/property-knock-status", (req, res) => {
    const territoryId = req.query.territoryId ? Number(req.query.territoryId) : undefined;
    res.json(storage.getPropertyKnockStatuses(territoryId));
  });

  app.get("/api/territory-knock-summary/:territoryId", (req, res) => {
    res.json(storage.getTerritoryKnockSummary(Number(req.params.territoryId)));
  });

  // ── Scrub Calls ───────────────────────────────────────────────────────────────
  app.get("/api/scrub-queue", requireAuth, (_req, res) => {
    res.json(storage.getScrubQueue());
  });

  app.get("/api/scrub-calls/:appointmentId", (req, res) => {
    res.json(storage.getScrubCallsByAppointment(Number(req.params.appointmentId)));
  });

  app.post("/api/scrub-calls", requireAuth, (req, res) => {
    const parsed = insertScrubCallSchema.safeParse({
      ...req.body,
      agentId: req.body.agentId || req.user?.id,
    });
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createScrubCall(parsed.data));
  });

  app.get("/api/scrub-calls/check/:appointmentId", (req, res) => {
    res.json(storage.canAdvanceToScrubApproved(Number(req.params.appointmentId)));
  });

  // ── Confirmation Calls ─────────────────────────────────────────────────────────
  app.get("/api/confirmation-queue", requireAuth, (_req, res) => {
    res.json(storage.getAppointmentsNeedingConfirmation());
  });

  app.get("/api/confirmation-calls/:appointmentId", (req, res) => {
    res.json(storage.getConfirmationCallsByAppointment(Number(req.params.appointmentId)));
  });

  app.post("/api/confirmation-calls", requireAuth, (req, res) => {
    const parsed = insertConfirmationCallSchema.safeParse({
      ...req.body,
      agentId: req.body.agentId || req.user?.id,
    });
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    res.status(201).json(storage.createConfirmationCall(parsed.data));
  });

  app.get("/api/confirmation-calls/check/:appointmentId", (req, res) => {
    res.json(storage.canAdvanceToConfirmed(Number(req.params.appointmentId)));
  });

  // ── Call Center Dashboard ──────────────────────────────────────────────────────
  app.get("/api/call-center/summary", (_req, res) => {
    res.json(storage.getCallCenterSummary());
  });

  app.get("/api/call-center/metrics", (req, res) => {
    const agentId = req.query.agentId ? Number(req.query.agentId) : undefined;
    res.json(storage.getCallCenterMetrics(agentId));
  });

  // ── Map data endpoints ────────────────────────────────────────────────────
  // All properties for a territory with their knock status — for map display
  app.get("/api/map/territory/:territoryId", (req, res) => {
    const territoryId = Number(req.params.territoryId);
    const properties = storage.getProperties({ territoryId });
    const knockStatuses = storage.getPropertyKnockStatuses(territoryId);
    const flags = storage.getPropertyFlags();
    const workHistory = storage.getPropertyWorkHistory();
    const statusMap = new Map(knockStatuses.map(s => [s.propertyId, s]));
    const flagMap = new Map(flags.map(f => [f.propertyId, f]));
    const workMap = new Map(workHistory.map(w => [w.propertyId, w]));

    const features = properties
      .filter(p => p.lat && p.lng)
      .map(p => {
        const ks = statusMap.get(p.id);
        const flag = flagMap.get(p.id);
        const work = workMap.get(p.id);
        // Determine color based on status
        let color = '#9CA3AF'; // gray — not knocked
        let status = 'not_knocked';
        if (work) { color = '#8B5CF6'; status = 'existing_customer'; }
        else if (flag?.status === 'approved') { color = '#EF4444'; status = 'dnc'; }
        else if (flag?.status === 'pending') { color = '#F59E0B'; status = 'dnc_pending'; }
        else if (ks?.appointmentSet === 1) { color = '#10B981'; status = 'appointment_set'; }
        else if (ks && ks.totalKnocks > 0) { color = '#3B82F6'; status = 'knocked'; }
        if (p.isSuppressed && !work) { color = '#EF4444'; status = 'dnc'; }

        return {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [p.lng!, p.lat!] },
          properties: {
            id: p.id,
            address: p.address,
            city: p.city,
            ownerName: p.ownerName,
            ownerType: p.ownerType,
            occupancyStatus: p.occupancyStatus,
            isSuppressed: p.isSuppressed,
            color,
            status,
            totalKnocks: ks?.totalKnocks ?? 0,
            lastDisposition: ks?.lastDisposition,
            appointmentSet: ks?.appointmentSet ?? 0,
            isExistingCustomer: work ? 1 : 0,
            dncStatus: flag?.status ?? 'none',
            flagReason: flag?.reason,
          },
        };
      });

    res.json({ type: 'FeatureCollection', features });
  });

  // Properties for today's assigned blocks (marketer map view)
  app.get("/api/map/my-blocks", requireAuth, (req, res) => {
    const userId = req.user!.id;
    const today = new Date().toISOString().slice(0, 10);
    const assignments = storage.getBlockAssignments({ repId: userId, date: today });
    if (assignments.length === 0) {
      return res.json({ type: 'FeatureCollection', features: [], assignments: [] });
    }
    const blockIds = assignments.map(a => a.blockId);
    const allBlocks = storage.getBlocks();
    const myBlocks = allBlocks.filter(b => blockIds.includes(b.id));

    // Get all territories for these blocks
    const territoryIds = [...new Set(myBlocks.map(b => b.territoryId))];
    let allFeatures: any[] = [];

    territoryIds.forEach(tid => {
      const props = storage.getProperties({ territoryId: tid });
      const knockStatuses = storage.getPropertyKnockStatuses(tid);
      const flags = storage.getPropertyFlags();
      const workHistory = storage.getPropertyWorkHistory();
      const statusMap = new Map(knockStatuses.map(s => [s.propertyId, s]));
      const flagMap = new Map(flags.filter(f => f.status === 'approved').map(f => [f.propertyId, f]));
      const workMap = new Map(workHistory.map(w => [w.propertyId, w]));

      props
        .filter(p => p.lat && p.lng)
        .forEach(p => {
          const ks = statusMap.get(p.id);
          const flag = flagMap.get(p.id);
          const work = workMap.get(p.id);
          let color = '#9CA3AF';
          let status = 'not_knocked';
          if (work) { color = '#8B5CF6'; status = 'existing_customer'; }
          else if (p.isSuppressed || flag) { color = '#EF4444'; status = 'dnc'; }
          else if (ks?.appointmentSet === 1) { color = '#10B981'; status = 'appointment_set'; }
          else if (ks && ks.totalKnocks > 0) { color = '#3B82F6'; status = 'knocked'; }

          allFeatures.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [p.lng!, p.lat!] },
            properties: {
              id: p.id, address: p.address, city: p.city,
              ownerName: p.ownerName, ownerType: p.ownerType,
              occupancyStatus: p.occupancyStatus,
              isSuppressed: p.isSuppressed,
              color, status,
              totalKnocks: ks?.totalKnocks ?? 0,
              lastDisposition: ks?.lastDisposition,
              appointmentSet: ks?.appointmentSet ?? 0,
              isExistingCustomer: work ? 1 : 0,
              dncStatus: flag ? 'approved' : 'none',
            },
          });
        });
    });

    res.json({
      type: 'FeatureCollection',
      features: allFeatures,
      assignments: assignments.map(a => ({
        ...a,
        block: myBlocks.find(b => b.id === a.blockId),
      })),
    });
  });

  return httpServer;
}
