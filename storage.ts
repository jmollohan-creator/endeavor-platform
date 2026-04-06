import { Database } from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import BetterSqlite3 from "better-sqlite3";
import * as schema from "@shared/schema";
import { eq, desc, and, gte, lte, like } from "drizzle-orm";

// Use DATABASE_PATH env var for Railway volume persistence, fallback to local
const DB_PATH = process.env.DATABASE_PATH || "endeavor.db";
const sqlite = new BetterSqlite3(DB_PATH);
export const db = drizzle(sqlite, { schema });

// Run migrations (create tables if they don't exist)
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL DEFAULT 'canvasser',
    team_id INTEGER,
    phone TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    manager_id INTEGER,
    division TEXT NOT NULL DEFAULT 'roofing'
  );
  CREATE TABLE IF NOT EXISTS territories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    assigned_rep_id INTEGER,
    assigned_team_id INTEGER,
    status TEXT NOT NULL DEFAULT 'active',
    completion_pct REAL NOT NULL DEFAULT 0,
    total_properties INTEGER NOT NULL DEFAULT 0,
    knocked_properties INTEGER NOT NULL DEFAULT 0,
    division TEXT NOT NULL DEFAULT 'roofing',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS properties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    address TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT 'Denver',
    state TEXT NOT NULL DEFAULT 'CO',
    zip TEXT,
    lat REAL,
    lng REAL,
    territory_id INTEGER,
    occupancy_status TEXT NOT NULL DEFAULT 'unknown',
    owner_name TEXT,
    owner_mailing_address TEXT,
    owner_type TEXT DEFAULT 'individual',
    is_suppressed INTEGER NOT NULL DEFAULT 0,
    suppression_reason TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER NOT NULL,
    first_name TEXT NOT NULL,
    last_name TEXT,
    phone TEXT,
    email TEXT,
    is_owner INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER NOT NULL,
    contact_id INTEGER,
    rep_id INTEGER NOT NULL,
    division TEXT NOT NULL DEFAULT 'roofing',
    status TEXT NOT NULL DEFAULT 'new',
    quality_score INTEGER NOT NULL DEFAULT 0,
    quality_band TEXT NOT NULL DEFAULT 'low',
    salesforce_id TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER NOT NULL,
    rep_id INTEGER NOT NULL,
    lead_id INTEGER,
    disposition TEXT NOT NULL,
    lat REAL,
    lng REAL,
    notes TEXT,
    photo_urls TEXT,
    timestamp TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL,
    property_id INTEGER NOT NULL,
    contact_id INTEGER,
    rep_id INTEGER NOT NULL,
    sales_rep_id INTEGER,
    scheduled_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'scheduled',
    division TEXT NOT NULL DEFAULT 'roofing',
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS suppressions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    added_by_id INTEGER,
    expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS rep_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rep_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    doors_knocked INTEGER NOT NULL DEFAULT 0,
    contacts_made INTEGER NOT NULL DEFAULT 0,
    appointments_set INTEGER NOT NULL DEFAULT 0,
    qualified_leads INTEGER NOT NULL DEFAULT 0,
    avg_lead_score REAL NOT NULL DEFAULT 0,
    contact_rate REAL NOT NULL DEFAULT 0,
    appt_conversion_rate REAL NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS property_intelligence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER NOT NULL UNIQUE,
    rental_likelihood_score INTEGER NOT NULL DEFAULT 0,
    ownership_confidence INTEGER NOT NULL DEFAULT 50,
    mailing_address_match INTEGER NOT NULL DEFAULT 0,
    owner_entity_flag INTEGER NOT NULL DEFAULT 0,
    rep_reported_tenant INTEGER NOT NULL DEFAULT 0,
    assessor_data_available INTEGER NOT NULL DEFAULT 0,
    computed_occupancy_status TEXT NOT NULL DEFAULT 'unknown',
    manual_override INTEGER NOT NULL DEFAULT 0,
    manual_occupancy_status TEXT,
    override_reason TEXT,
    override_by_id INTEGER,
    score_version INTEGER NOT NULL DEFAULT 1,
    rule_triggered TEXT,
    last_computed_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS follow_ups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL,
    property_id INTEGER NOT NULL,
    assigned_rep_id INTEGER NOT NULL,
    type TEXT NOT NULL DEFAULT 're_knock',
    reason TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'normal',
    due_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    completed_at TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS duplicate_flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    primary_lead_id INTEGER NOT NULL,
    duplicate_lead_id INTEGER NOT NULL,
    match_reason TEXT NOT NULL,
    confidence INTEGER NOT NULL DEFAULT 80,
    status TEXT NOT NULL DEFAULT 'pending',
    reviewed_by_id INTEGER,
    reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS territory_roi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    territory_id INTEGER NOT NULL,
    period TEXT NOT NULL,
    doors_knocked INTEGER NOT NULL DEFAULT 0,
    contacts_made INTEGER NOT NULL DEFAULT 0,
    appointments_set INTEGER NOT NULL DEFAULT 0,
    closed_deals INTEGER NOT NULL DEFAULT 0,
    revenue REAL NOT NULL DEFAULT 0,
    estimated_cost REAL NOT NULL DEFAULT 0,
    cost_per_acquisition REAL NOT NULL DEFAULT 0,
    revenue_per_door REAL NOT NULL DEFAULT 0,
    saturation_pct REAL NOT NULL DEFAULT 0,
    division TEXT NOT NULL DEFAULT 'roofing',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS opportunities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL,
    property_id INTEGER NOT NULL,
    contact_id INTEGER,
    owner_id INTEGER NOT NULL,
    division TEXT NOT NULL DEFAULT 'roofing',
    stage TEXT NOT NULL DEFAULT 'inspection',
    value REAL,
    probability INTEGER NOT NULL DEFAULT 50,
    close_date TEXT,
    lost_reason TEXT,
    inspection_date TEXT,
    proposal_date TEXT,
    closed_date TEXT,
    salesforce_id TEXT,
    salesforce_synced_at TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS sales_activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    opportunity_id INTEGER,
    lead_id INTEGER,
    contact_id INTEGER,
    rep_id INTEGER NOT NULL,
    type TEXT NOT NULL DEFAULT 'call',
    subject TEXT NOT NULL,
    body TEXT,
    outcome TEXT,
    duration_minutes INTEGER,
    scheduled_at TEXT,
    completed_at TEXT,
    is_completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS comm_timeline (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contact_id INTEGER NOT NULL,
    property_id INTEGER,
    lead_id INTEGER,
    opportunity_id INTEGER,
    author_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    summary TEXT NOT NULL,
    detail TEXT,
    direction TEXT DEFAULT 'outbound',
    occurred_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER,
    lead_id INTEGER,
    opportunity_id INTEGER,
    uploaded_by_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'photo',
    url TEXT NOT NULL,
    size_kb INTEGER,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS homeowner_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contact_id INTEGER NOT NULL UNIQUE,
    preferred_contact TEXT DEFAULT 'phone',
    do_not_contact INTEGER NOT NULL DEFAULT 0,
    customer_since TEXT,
    lifetime_value REAL NOT NULL DEFAULT 0,
    total_projects INTEGER NOT NULL DEFAULT 0,
    last_contact_date TEXT,
    salesforce_contact_id TEXT,
    tags TEXT,
    notes TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Auth: add password_hash column to users if it doesn't exist
  CREATE TABLE IF NOT EXISTS user_auth (
    user_id INTEGER PRIMARY KEY,
    password_hash TEXT NOT NULL,
    force_change INTEGER NOT NULL DEFAULT 0,
    last_login TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Sessions table (express-session compatible)
  CREATE TABLE IF NOT EXISTS sessions (
    sid TEXT PRIMARY KEY,
    sess TEXT NOT NULL,
    expired TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS blocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    territory_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    street_names TEXT,
    estimated_homes INTEGER NOT NULL DEFAULT 20,
    status TEXT NOT NULL DEFAULT 'active',
    knocked_homes INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS block_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    block_id INTEGER NOT NULL,
    assigned_date TEXT NOT NULL,
    rep1_id INTEGER NOT NULL,
    rep2_id INTEGER,
    team_id INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    completed_homes INTEGER NOT NULL DEFAULT 0,
    appointments_set INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    assigned_by_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS estimate_appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rep_id INTEGER NOT NULL,
    block_assignment_id INTEGER,
    block_id INTEGER,
    address TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT 'Denver',
    state TEXT NOT NULL DEFAULT 'CO',
    zip TEXT,
    property_id INTEGER,
    owner_first_name TEXT NOT NULL,
    owner_last_name TEXT NOT NULL,
    owner_phone TEXT NOT NULL,
    owner_email TEXT,
    spouse_first_name TEXT,
    spouse_last_name TEXT,
    spouse_phone TEXT,
    both_present INTEGER NOT NULL DEFAULT 0,
    product_interest TEXT NOT NULL DEFAULT 'roofing',
    preferred_date TEXT,
    preferred_time TEXT,
    alternate_time TEXT,
    assessor_owner_name TEXT,
    assessor_mailing_address TEXT,
    assessor_owner_type TEXT,
    auto_populated INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    assigned_sales_rep_id INTEGER,
    salesforce_id TEXT,
    notes TEXT,
    home_condition_notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS property_flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER NOT NULL,
    submitted_by_id INTEGER NOT NULL,
    flag_type TEXT NOT NULL DEFAULT 'dnc',
    reason TEXT NOT NULL,
    rep_notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    reviewed_by_id INTEGER,
    reviewed_at TEXT,
    reviewer_notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS property_work_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER NOT NULL,
    division TEXT NOT NULL DEFAULT 'roofing',
    job_type TEXT NOT NULL DEFAULT 'replacement',
    completed_date TEXT NOT NULL,
    contract_value REAL,
    added_by_id INTEGER NOT NULL,
    project_notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS property_knock_status (
    property_id INTEGER PRIMARY KEY,
    last_knocked_at TEXT,
    last_knocked_by_id INTEGER,
    last_disposition TEXT,
    total_knocks INTEGER NOT NULL DEFAULT 0,
    appointment_set INTEGER NOT NULL DEFAULT 0,
    dnc_status TEXT NOT NULL DEFAULT 'none',
    dnc_flag_id INTEGER,
    is_existing_customer INTEGER NOT NULL DEFAULT 0,
    work_history_count INTEGER NOT NULL DEFAULT 0,
    coverage_color TEXT NOT NULL DEFAULT 'gray',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS scrub_calls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER NOT NULL,
    agent_id INTEGER NOT NULL,
    ownership_confirmed INTEGER NOT NULL DEFAULT 0,
    decision_maker_confirmed INTEGER NOT NULL DEFAULT 0,
    product_fit_confirmed INTEGER NOT NULL DEFAULT 0,
    scope_confirmed INTEGER NOT NULL DEFAULT 0,
    time_confirmed INTEGER NOT NULL DEFAULT 0,
    scope_notes TEXT,
    home_type TEXT,
    home_age INTEGER,
    years_owned TEXT,
    spouse_confirmed INTEGER NOT NULL DEFAULT 0,
    spouse_name TEXT,
    backup_phone TEXT,
    insurance_status TEXT,
    result TEXT NOT NULL DEFAULT 'pending',
    fail_reason TEXT,
    private_marketer_feedback TEXT,
    completed_at TEXT NOT NULL DEFAULT (datetime('now')),
    duration_seconds INTEGER
  );
  CREATE TABLE IF NOT EXISTS confirmation_calls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER NOT NULL,
    agent_id INTEGER NOT NULL,
    attempt_number INTEGER NOT NULL DEFAULT 1,
    address_verified INTEGER NOT NULL DEFAULT 0,
    scope_verified INTEGER NOT NULL DEFAULT 0,
    decision_maker_verified INTEGER NOT NULL DEFAULT 0,
    time_verified INTEGER NOT NULL DEFAULT 0,
    no_material_changes INTEGER NOT NULL DEFAULT 0,
    appointment_window_start TEXT,
    within_24_hours_flag INTEGER NOT NULL DEFAULT 0,
    hours_before_appointment REAL,
    result TEXT NOT NULL DEFAULT 'no_contact',
    voicemail_left INTEGER NOT NULL DEFAULT 0,
    cancellation_reason TEXT,
    reschedule_notes TEXT,
    notes TEXT,
    completed_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS call_center_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    scrubs_completed INTEGER NOT NULL DEFAULT 0,
    scrubs_approved INTEGER NOT NULL DEFAULT 0,
    confirmations_completed INTEGER NOT NULL DEFAULT 0,
    confirmations_success INTEGER NOT NULL DEFAULT 0,
    outbound_calls INTEGER NOT NULL DEFAULT 0,
    appointments_scheduled INTEGER NOT NULL DEFAULT 0,
    no_contacts INTEGER NOT NULL DEFAULT 0,
    cancellations INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS territory_streets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    territory_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    from_label TEXT,
    to_label TEXT,
    coordinates TEXT NOT NULL,
    estimated_homes INTEGER NOT NULL DEFAULT 8,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Seed demo data if tables are empty
const userCount = sqlite.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
if (userCount.count === 0) {
  sqlite.exec(`
    INSERT INTO users (name, email, role, team_id, phone, status) VALUES
      ('Joshua Mollohan', 'j.mollohan@endeavorexteriors.com', 'admin',              NULL, '720-555-0001', 'active'),
      ('Mike Torres',     'mike.torres@endeavorexteriors.com', 'marketing_manager', NULL, '720-555-0002', 'active'),
      ('Sarah Chen',      'sarah.chen@endeavorexteriors.com', 'team_lead',          1,   '720-555-0003', 'active'),
      ('Alex Rivera',     'alex.rivera@endeavorexteriors.com', 'marketer',          1,   '720-555-0004', 'active'),
      ('Brianna Wade',    'brianna.wade@endeavorexteriors.com', 'marketer',         1,   '720-555-0005', 'active'),
      ('Chris Park',      'chris.park@endeavorexteriors.com', 'marketer',           1,   '720-555-0006', 'active'),
      ('Dana Kim',        'dana.kim@endeavorexteriors.com', 'team_lead',            2,   '720-555-0007', 'active'),
      ('Evan Moore',      'evan.moore@endeavorexteriors.com', 'marketer',           2,   '720-555-0008', 'active'),
      ('Fiona Scott',     'fiona.scott@endeavorexteriors.com', 'marketer',          2,   '720-555-0009', 'active'),
      ('Greg Hall',       'greg.hall@endeavorexteriors.com', 'marketer',            2,   '720-555-0010', 'active'),
      ('Lisa Park',      'lisa.park@endeavorexteriors.com',    'call_center_agent', NULL, '720-555-0011', 'active'),
      ('James Ortega',   'james.ortega@endeavorexteriors.com', 'call_center_agent', NULL, '720-555-0012', 'active');

    INSERT INTO teams (name, manager_id, division) VALUES
      ('Alpha Team',    3, 'roofing'),
      ('Bravo Team',    7, 'siding'),
      ('West Division', 3, 'windows_doors');

    INSERT INTO territories (name, description, assigned_rep_id, assigned_team_id, status, completion_pct, total_properties, knocked_properties, division) VALUES
      ('Stapleton North', 'NE Denver residential cluster', 4, 1, 'active', 62, 145, 90, 'roofing'),
      ('Highlands Ranch Sec 4', 'South suburban target zone', 5, 1, 'active', 34, 200, 68, 'roofing'),
      ('Arvada West', 'Storm-affected corridor', 6, 2, 'active', 78, 110, 86, 'siding'),
      ('Lakewood Central', 'Mixed residential', 10, 2, 'completed', 100, 95, 95, 'siding'),
      ('Cherry Creek', 'High-value single family', 4, 3, 'active', 18, 180, 33, 'windows_doors'),
      ('Parker Meadows', 'New construction adjacent', 6, 1, 'paused', 45, 130, 59, 'roofing');

    INSERT INTO properties (address, city, zip, lat, lng, territory_id, occupancy_status, owner_name, owner_type) VALUES
      ('1420 Albion St', 'Denver', '80220', 39.7392, -104.9441, 1, 'owner_occupied', 'Robert Martinez', 'individual'),
      ('2810 Grape St', 'Denver', '80207', 39.7534, -104.9321, 1, 'likely_owner', 'Lisa Thompson', 'individual'),
      ('940 Fulton St', 'Denver', '80218', 39.7289, -104.9512, 1, 'unknown', NULL, NULL),
      ('5521 W 32nd Ave', 'Denver', '80212', 39.7673, -105.0221, 3, 'confirmed_rental', 'Westside Holdings LLC', 'llc'),
      ('18 S Flower St', 'Lakewood', '80226', 39.7125, -105.0812, 4, 'owner_occupied', 'Patricia Wells', 'individual'),
      ('3302 Monaco Pkwy', 'Denver', '80222', 39.6921, -104.9334, 2, 'likely_rental', 'Alpine Trust Co', 'trust'),
      ('7720 E Arkansas Ave', 'Denver', '80231', 39.6841, -104.8992, 2, 'owner_occupied', 'James Liu', 'individual'),
      ('422 Garfield St', 'Denver', '80206', 39.7298, -104.9612, 5, 'owner_occupied', 'Michael Chen', 'individual'),
      ('11001 E Iliff Ave', 'Aurora', '80014', 39.6712, -104.8401, 2, 'needs_review', NULL, NULL),
      ('6620 S Yosemite St', 'Centennial', '80111', 39.5982, -104.8731, 6, 'owner_occupied', 'Karen Wilson', 'individual');

    INSERT INTO contacts (property_id, first_name, last_name, phone, email, is_owner) VALUES
      (1, 'Robert', 'Martinez', '720-555-1001', 'rmartinez@email.com', 1),
      (2, 'Lisa', 'Thompson', '720-555-1002', NULL, 1),
      (5, 'Patricia', 'Wells', '720-555-1003', 'pwells@email.com', 1),
      (7, 'James', 'Liu', '720-555-1004', NULL, 1),
      (8, 'Michael', 'Chen', '720-555-1005', 'mchen@email.com', 1),
      (10, 'Karen', 'Wilson', '720-555-1006', NULL, 1);

    INSERT INTO leads (property_id, contact_id, rep_id, division, status, quality_score, quality_band, notes) VALUES
      (1, 1, 4, 'roofing', 'appointment_set', 82, 'high', 'Owner interested, roof 14 yrs old, hail damage visible'),
      (2, 2, 5, 'roofing', 'qualified', 67, 'active', 'Homeowner open to inspection next week'),
      (5, 3, 6, 'siding', 'new', 54, 'active', 'Siding peeling on west face, very interested'),
      (7, 4, 4, 'windows_doors', 'qualified', 71, 'active', 'Old windows, willing to get quote'),
      (8, 5, 10, 'roofing', 'needs_review', 38, 'nurture', 'Tenant may have answered, needs owner verification'),
      (10, 6, 6, 'siding', 'appointment_set', 79, 'high', 'Scheduled for Saturday AM'),
      (3, NULL, 5, 'roofing', 'new', 22, 'low', 'No answer, revisit queued'),
      (9, NULL, 4, 'roofing', 'new', 15, 'low', 'Address unclear, possible rental');

    INSERT INTO appointments (lead_id, property_id, contact_id, rep_id, sales_rep_id, scheduled_at, status, division, notes) VALUES
      (1, 1, 1, 4, 7, '2026-04-07 10:00:00', 'confirmed', 'roofing', 'Owner confirmed via text'),
      (6, 10, 6, 6, 8, '2026-04-08 09:00:00', 'scheduled', 'siding', 'Saturday morning slot'),
      (2, 2, 2, 5, 7, '2026-04-09 14:00:00', 'scheduled', 'roofing', NULL),
      (4, 7, 4, 4, 8, '2026-04-10 11:00:00', 'scheduled', 'windows_doors', 'ProVia window quote needed');

    INSERT INTO visits (property_id, rep_id, lead_id, disposition, lat, lng, notes, timestamp) VALUES
      (1, 4, 1, 'appointment_set', 39.7392, -104.9441, 'Homeowner very receptive, roof looks old', '2026-04-05 14:32:00'),
      (2, 5, 2, 'owner_answered', 39.7534, -104.9321, 'Interested but needs to check schedule', '2026-04-05 15:10:00'),
      (3, 5, 7, 'no_answer', 39.7289, -104.9512, NULL, '2026-04-05 15:45:00'),
      (4, 6, NULL, 'tenant_answered', 39.7673, -105.0221, 'Definitely a rental, tenant had no info', '2026-04-05 16:00:00'),
      (5, 6, 3, 'owner_answered', 39.7125, -105.0812, 'Siding concern confirmed', '2026-04-05 11:20:00'),
      (6, 5, NULL, 'not_interested', 39.6921, -104.9334, 'Owner said no thanks', '2026-04-05 13:00:00'),
      (7, 4, 4, 'inspection_requested', 39.6841, -104.8992, 'Wants window quote', '2026-04-05 16:30:00'),
      (8, 10, 5, 'needs_manager_review', 39.7298, -104.9612, 'Unclear if owner or tenant', '2026-04-05 12:00:00'),
      (9, 4, 8, 'bad_address', 39.6712, -104.8401, 'Address seems off', '2026-04-05 17:00:00'),
      (10, 6, 6, 'appointment_set', 39.5982, -104.8731, 'Very interested in siding replacement', '2026-04-05 10:30:00'),
      (1, 4, 1, 'come_back_later', 39.7392, -104.9441, 'Prior visit, was not home', '2026-04-04 14:00:00'),
      (2, 5, 2, 'no_answer', 39.7534, -104.9321, NULL, '2026-04-04 15:00:00');

    INSERT INTO rep_metrics (rep_id, date, doors_knocked, contacts_made, appointments_set, qualified_leads, avg_lead_score, contact_rate, appt_conversion_rate) VALUES
      (4, '2026-04-05', 34, 18, 3, 5, 67.2, 0.529, 0.167),
      (5, '2026-04-05', 28, 14, 2, 4, 58.4, 0.500, 0.143),
      (6, '2026-04-05', 31, 17, 2, 5, 71.1, 0.548, 0.118),
      (10, '2026-04-05', 22, 10, 1, 2, 49.0, 0.455, 0.100),
      (4, '2026-04-04', 29, 15, 2, 4, 63.5, 0.517, 0.133),
      (5, '2026-04-04', 25, 12, 1, 3, 55.2, 0.480, 0.083),
      (6, '2026-04-04', 27, 14, 3, 4, 68.4, 0.519, 0.214),
      (10, '2026-04-04', 18, 8, 0, 1, 41.0, 0.444, 0.000),
      (4, '2026-04-03', 32, 16, 4, 6, 70.1, 0.500, 0.250),
      (5, '2026-04-03', 26, 13, 2, 3, 61.3, 0.500, 0.154),
      (6, '2026-04-03', 30, 16, 2, 5, 66.8, 0.533, 0.125),
      (10, '2026-04-03', 20, 9, 1, 2, 44.5, 0.450, 0.111);

    INSERT INTO property_intelligence (property_id, rental_likelihood_score, ownership_confidence, mailing_address_match, owner_entity_flag, rep_reported_tenant, assessor_data_available, computed_occupancy_status, rule_triggered) VALUES
      (1, 8,  92, 1, 0, 0, 1, 'owner_occupied',   '["mailing_match","individual_owner"]'),
      (2, 18, 76, 1, 0, 0, 1, 'likely_owner',      '["mailing_match","no_rep_flag"]'),
      (3, 42, 50, 0, 0, 0, 0, 'unknown',            '["no_assessor_data"]'),
      (4, 91, 9,  0, 1, 1, 1, 'confirmed_rental',  '["llc_owner","tenant_reported","mailing_mismatch"]'),
      (5, 12, 88, 1, 0, 0, 1, 'owner_occupied',    '["mailing_match","individual_owner"]'),
      (6, 67, 32, 0, 1, 0, 1, 'likely_rental',     '["trust_owner","mailing_mismatch"]'),
      (7, 14, 83, 1, 0, 0, 1, 'likely_owner',      '["mailing_match","individual_owner"]'),
      (8, 55, 45, 0, 0, 0, 0, 'needs_review',      '["no_assessor_data","uncertain_rep_report"]'),
      (9, 48, 52, 0, 0, 0, 0, 'unknown',            '["address_incomplete"]'),
      (10,11, 85, 1, 0, 0, 1, 'owner_occupied',    '["mailing_match","individual_owner"]');

    INSERT INTO follow_ups (lead_id, property_id, assigned_rep_id, type, reason, priority, due_at, status) VALUES
      (2, 2, 5, 're_knock',   'Owner open but needs to check schedule — follow up in 3 days', 'high',   '2026-04-09 10:00:00', 'pending'),
      (3, 5, 6, 'callback',   'Rep left card, owner asked for callback', 'normal', '2026-04-08 14:00:00', 'pending'),
      (5, 8, 10,'re_knock',   'Needs owner verification — possible tenant answered', 'urgent',  '2026-04-07 09:00:00', 'pending'),
      (7, 3, 5, 're_knock',   'No answer x2 — try morning knock', 'low',    '2026-04-10 09:00:00', 'pending'),
      (4, 7, 4, 'callback',   'Wants window quote — sales rep should reach out', 'high',   '2026-04-08 11:00:00', 'pending'),
      (1, 1, 4, 'same_day',   'Confirmed appointment — verify homeowner is still on', 'urgent',  '2026-04-07 08:00:00', 'completed'),
      (6, 10,6, 'seasonal',   'Roof aging — schedule reinspection in 90 days', 'low',    '2026-07-08 09:00:00', 'pending'),
      (8, 9, 4, 're_knock',   'Bad address flag needs field verification', 'normal', '2026-04-09 14:00:00', 'pending');

    INSERT INTO duplicate_flags (primary_lead_id, duplicate_lead_id, match_reason, confidence, status) VALUES
      (1, 8, 'address_match', 72, 'pending'),
      (2, 7, 'combined',      88, 'pending'),
      (3, 6, 'phone_match',   65, 'dismissed');

    INSERT INTO territory_roi (territory_id, period, doors_knocked, contacts_made, appointments_set, closed_deals, revenue, estimated_cost, cost_per_acquisition, revenue_per_door, saturation_pct, division) VALUES
      (1, '2026-04', 90,  48, 9, 3, 42000, 8100,  2700, 466.7, 62, 'roofing'),
      (2, '2026-04', 68,  31, 5, 1, 14500, 6120,  6120, 213.2, 34, 'roofing'),
      (3, '2026-04', 86,  47, 8, 4, 38800, 7740,  1935, 451.2, 78, 'siding'),
      (4, '2026-04', 95,  52, 11,6, 71400, 8550,  1425, 751.6, 100,'siding'),
      (5, '2026-04', 33,  18, 3, 1, 21000, 2970,  2970, 636.4, 18, 'windows_doors'),
      (6, '2026-04', 59,  29, 5, 2, 24000, 5310,  2655, 406.8, 45, 'roofing'),
      (1, '2026-03', 120, 62, 14,5, 68000, 10800, 2160, 566.7, 55, 'roofing'),
      (3, '2026-03', 110, 58, 12,6, 58200, 9900,  1650, 529.1, 70, 'siding'),
      (4, '2026-03', 95,  50, 10,7, 84000, 8550,  1221, 884.2, 95, 'siding');

    INSERT INTO opportunities (lead_id, property_id, contact_id, owner_id, division, stage, value, probability, inspection_date, proposal_date, salesforce_id, notes) VALUES
      (1, 1, 1, 7, 'roofing',       'proposal',      18500, 80, '2026-04-07 10:00:00', '2026-04-08 14:00:00', 'SF-OPP-001', 'Full tear-off, 30yr architectural shingle, gutters'),
      (2, 2, 2, 7, 'roofing',       'inspection',    12000, 60, '2026-04-09 14:00:00', NULL,                  'SF-OPP-002', 'Inspect hail damage, potential insurance claim'),
      (3, 5, 3, 8, 'siding',        'scoping',       22400, 70, '2026-04-07 11:00:00', NULL,                  NULL,         'Full LP siding replacement west and south faces'),
      (4, 7, 4, 8, 'windows_doors', 'proposal',      31000, 65, '2026-04-10 11:00:00', '2026-04-11 10:00:00', NULL,         'ProVia 8 windows + entry door, energy upgrade'),
      (6, 10, 6, 7, 'siding',       'negotiation',   19800, 85, '2026-04-08 09:00:00', '2026-04-09 13:00:00', 'SF-OPP-003', 'Homeowner reviewing proposal, price sensitive'),
      (1, 1, 1, 7, 'roofing',       'closed_won',    16200, 100,'2026-03-15 10:00:00', '2026-03-17 14:00:00', 'SF-OPP-000', 'Prior job completed March 2026 — gutters only'),
      (5, 8, 5, 8, 'roofing',       'closed_lost',   14000, 0,  '2026-03-20 10:00:00', '2026-03-22 14:00:00', NULL,         'Lost to competitor on price');

    INSERT INTO sales_activities (opportunity_id, lead_id, contact_id, rep_id, type, subject, body, outcome, duration_minutes, completed_at, is_completed) VALUES
      (1, 1, 1, 7, 'call',         'Post-inspection follow-up call',         'Reviewed scope, homeowner ready to move forward. Sending proposal this week.', 'interested',   12, '2026-04-07 15:00:00', 1),
      (1, 1, 1, 7, 'proposal_sent','Proposal sent — 1420 Albion St',          'Full roof replacement proposal emailed and texted.',                          'proposal_sent', 0, '2026-04-08 14:00:00', 1),
      (3, 3, 3, 8, 'site_visit',   'Siding scope walk — 18 S Flower St',      'Walked perimeter, measured west and south faces. LP SmartSide recommended.',  'meeting_set',  45, '2026-04-07 11:00:00', 1),
      (4, 4, 4, 8, 'call',         'ProVia window consultation call',          'Discussed product options. Homeowner leaning toward casement windows.',       'interested',   20, '2026-04-10 12:00:00', 1),
      (5, 6, 6, 7, 'email',        'Follow-up on siding proposal — 6620 S Yosemite', 'Sent revised proposal with 5% discount.',                              'proposal_sent', 0, '2026-04-09 09:00:00', 1),
      (2, 2, 2, 7, 'call',         'Pre-inspection confirmation',              'Confirmed appointment for April 9th at 2pm.',                                 'connected',     8, '2026-04-08 10:00:00', 1),
      (NULL,NULL,1, 7, 'note',     'Homeowner prefers morning calls',          'Robert mentioned he works from home afternoons, call before noon.',            NULL,            0, '2026-04-05 16:00:00', 1),
      (1, 1, 1, 7, 'call',         'Proposal review call',                     'Homeowner has questions about shingle brand options.',                         'connected',    15, NULL,                 0);

    INSERT INTO comm_timeline (contact_id, property_id, lead_id, opportunity_id, author_id, event_type, summary, detail, direction, occurred_at) VALUES
      (1, 1, 1, 1, 4, 'door_knock',   'First door knock — appointment set',      'Rep Alex Rivera knocked, owner answered, inspection scheduled.', 'outbound', '2026-04-05 14:32:00'),
      (1, 1, 1, 1, 7, 'appointment',  'Inspection completed',                    'Sales rep Dana Kim completed roof inspection. Scope: full tear-off.', 'outbound', '2026-04-07 10:00:00'),
      (1, 1, 1, 1, 7, 'call',         'Post-inspection follow-up',               'Homeowner receptive, ready for proposal.', 'outbound', '2026-04-07 15:00:00'),
      (1, 1, 1, 1, 7, 'proposal',     'Proposal sent — $18,500',                 'Full roof replacement proposal delivered via email and text.', 'outbound', '2026-04-08 14:00:00'),
      (2, 2, 2, 2, 5, 'door_knock',   'Door knock — homeowner interested',       'Rep Brianna Wade knocked, owner interested in inspection.', 'outbound', '2026-04-05 15:10:00'),
      (2, 2, 2, 2, 7, 'call',         'Appointment confirmation',                'Confirmed inspection for April 9th.', 'outbound', '2026-04-08 10:00:00'),
      (3, 5, 3, 3, 6, 'door_knock',   'Door knock — siding interest',            'Rep Chris Park noted siding damage, owner interested.', 'outbound', '2026-04-05 11:20:00'),
      (3, 5, 3, 3, 8, 'inspection',   'Siding scope walk',                       'Measured west and south faces. LP SmartSide recommended.', 'outbound', '2026-04-07 11:00:00'),
      (4, 7, 4, 4, 4, 'door_knock',   'Door knock — window quote requested',     'Owner interested in window and door replacement.', 'outbound', '2026-04-05 16:30:00'),
      (4, 7, 4, 4, 8, 'inspection',   'ProVia window consultation',              'Measured all openings. 8 windows + entry door scoped.', 'outbound', '2026-04-10 11:00:00'),
      (6, 10, 6, 5, 6, 'door_knock',  'Door knock — appointment set',            'Rep Chris Park knocked, homeowner ready to schedule siding.', 'outbound', '2026-04-05 10:30:00'),
      (6, 10, 6, 5, 8, 'inspection',  'Siding scope completed',                  'Full exterior measured. Proposal in progress.', 'outbound', '2026-04-08 09:00:00'),
      (6, 10, 6, 5, 7, 'proposal',    'Siding proposal sent — $19,800',          'Sent revised proposal with 5% discount after negotiation.', 'outbound', '2026-04-09 09:00:00');

    INSERT INTO documents (property_id, lead_id, opportunity_id, uploaded_by_id, name, type, url, size_kb, notes) VALUES
      (1, 1, 1, 7, 'Roof-Inspection-1420-Albion.pdf',     'inspection_report', '/docs/roof-inspect-001.pdf', 842,  'Full inspection report with photo annotations'),
      (1, 1, 1, 7, 'Proposal-1420-Albion-18500.pdf',      'proposal',          '/docs/proposal-001.pdf',     312,  'Version 1 — 30yr architectural shingle, gutters'),
      (1, 1, 1, 4, 'roof-photo-front.jpg',                'photo',             '/photos/roof-001-front.jpg', 2140, 'Front elevation showing granule loss'),
      (1, 1, 1, 4, 'roof-photo-damage.jpg',               'photo',             '/photos/roof-001-dmg.jpg',   1980, 'Hail impact marks on south face'),
      (5, 3, 3, 8, 'Siding-Scope-18-Flower.pdf',          'inspection_report', '/docs/siding-scope-003.pdf', 540,  'LP SmartSide scope, west and south elevations'),
      (7, 4, 4, 8, 'ProVia-Window-Quote-7720-Arkansas.pdf','proposal',         '/docs/provia-quote-004.pdf', 280,  '8 windows + entry door — ProVia product config'),
      (10, 6, 5, 8, 'Siding-Proposal-6620-Yosemite.pdf',  'proposal',          '/docs/siding-prop-005.pdf',  195,  'Revised proposal with 5% discount'),
      (2, 2, 2, 5, 'site-photo-2810-grape.jpg',           'photo',             '/photos/roof-002.jpg',       1650, 'Roof condition before inspection');

    INSERT INTO homeowner_profiles (contact_id, preferred_contact, lifetime_value, total_projects, last_contact_date, salesforce_contact_id, tags) VALUES
      (1, 'phone', 16200, 1, '2026-04-08', 'SF-CON-001', '["repeat_customer","high_value","referral_source"]'),
      (2, 'phone', 0,     0, '2026-04-08', 'SF-CON-002', '["new_lead","insurance_claim_likely"]'),
      (3, 'text',  0,     0, '2026-04-07', NULL,          '["siding_interest"]'),
      (4, 'email', 0,     0, '2026-04-10', NULL,          '["provia_prospect","high_value"]'),
      (5, 'phone', 0,     0, '2026-04-06', NULL,          '["needs_review"]'),
      (6, 'phone', 0,     0, '2026-04-09', 'SF-CON-003', '["negotiating","price_sensitive"]');

    INSERT INTO blocks (territory_id, name, description, street_names, estimated_homes, status, knocked_homes) VALUES
      (1, 'Stapleton NE — Block A', 'North cluster, high density single family', '["Albion St","Birch Ct","Cherry St"]', 28, 'active', 18),
      (1, 'Stapleton NE — Block B', 'Central residential loop', '["Dallas St","Elm Ct","Flower St"]', 24, 'active', 12),
      (1, 'Stapleton NE — Block C', 'South end near park', '["Glencoe St","Hanover St"]', 22, 'completed', 22),
      (1, 'Stapleton NE — Block D', 'Corner lots, high curb appeal', '["Iola St","Jersey St","Kearney St"]', 26, 'active', 5),
      (1, 'Stapleton NE — Block E', 'New construction adjacent', '["Lima St","Monaco Pkwy"]', 20, 'active', 0),
      (1, 'Stapleton NE — Block F', 'Older builds, high roof age', '["Newport St","Olive St"]', 18, 'active', 0),
      (2, 'Highlands Ranch — Block A', 'Main corridor east side', '["Parkglenn Way","Quail Ct"]', 32, 'active', 14),
      (2, 'Highlands Ranch — Block B', 'Cul-de-sac cluster', '["Ranch Reserve","Silverton Way"]', 18, 'active', 6),
      (2, 'Highlands Ranch — Block C', 'Large lots, west approach', '["Timberchase","Underhill Dr"]', 22, 'active', 0),
      (3, 'Arvada West — Block A', 'Storm corridor primary', '["Vivian St","Ward Rd"]', 30, 'active', 24),
      (3, 'Arvada West — Block B', 'Insurance claim zone', '["Xenon St","Yukon Way"]', 28, 'active', 20),
      (5, 'Cherry Creek — Block A', 'High-value north end', '["Garfield St","Harrison St"]', 20, 'active', 8),
      (5, 'Cherry Creek — Block B', 'Mixed residential south', '["Ivanhoe St","Jackson St"]', 22, 'active', 0);

    INSERT INTO territory_streets (territory_id, name, from_label, to_label, coordinates, estimated_homes) VALUES
      -- Stapleton NE (territory 1) — real Denver street grid ~39.74N, -104.89W
      (1, 'Albion St',   '17th Ave', '23rd Ave', '[[-104.8952,39.7320],[-104.8952,39.7375]]', 9),
      (1, 'Birch Ct',    '17th Ave', '20th Ave', '[[-104.8935,39.7320],[-104.8935,39.7355]]', 6),
      (1, 'Cherry St',   '17th Ave', '23rd Ave', '[[-104.8918,39.7320],[-104.8918,39.7375]]', 9),
      (1, 'Dallas St',   '17th Ave', '23rd Ave', '[[-104.8900,39.7320],[-104.8900,39.7375]]', 9),
      (1, 'Elm Ct',      '17th Ave', '20th Ave', '[[-104.8883,39.7320],[-104.8883,39.7355]]', 6),
      (1, 'Flower St',   '17th Ave', '23rd Ave', '[[-104.8866,39.7320],[-104.8866,39.7375]]', 9),
      (1, 'Glencoe St',  '17th Ave', '23rd Ave', '[[-104.8848,39.7320],[-104.8848,39.7375]]', 9),
      (1, 'Hanover St',  '17th Ave', '23rd Ave', '[[-104.8831,39.7320],[-104.8831,39.7375]]', 9),
      (1, 'Iola St',     '17th Ave', '23rd Ave', '[[-104.8814,39.7320],[-104.8814,39.7375]]', 9),
      (1, 'Jersey St',   '17th Ave', '23rd Ave', '[[-104.8797,39.7320],[-104.8797,39.7375]]', 9),
      (1, 'Kearney St',  '17th Ave', '23rd Ave', '[[-104.8780,39.7320],[-104.8780,39.7375]]', 9),
      (1, 'Lima St',     '17th Ave', '23rd Ave', '[[-104.8763,39.7320],[-104.8763,39.7375]]', 9),
      (1, 'Monaco Pkwy', '17th Ave', '23rd Ave', '[[-104.8740,39.7320],[-104.8740,39.7400]]', 12),
      (1, 'Newport St',  '17th Ave', '23rd Ave', '[[-104.8720,39.7320],[-104.8720,39.7375]]', 9),
      (1, 'Olive St',    '17th Ave', '23rd Ave', '[[-104.8703,39.7320],[-104.8703,39.7375]]', 9),
      (1, '17th Ave',    'Albion St','Olive St',  '[[-104.8952,39.7320],[-104.8703,39.7320]]', 14),
      (1, '20th Ave',    'Albion St','Olive St',  '[[-104.8952,39.7355],[-104.8703,39.7355]]', 14),
      (1, '23rd Ave',    'Albion St','Olive St',  '[[-104.8952,39.7375],[-104.8703,39.7375]]', 14),
      -- Highlands Ranch (territory 2) ~39.55N, -104.97W
      (2, 'Parkglenn Way', 'C-470',  'Broadway', '[[-104.9700,39.5510],[-104.9700,39.5600]]', 12),
      (2, 'Quail Ct',      'C-470',  'Main St',  '[[-104.9730,39.5510],[-104.9730,39.5560]]', 8),
      (2, 'Ranch Reserve', 'Broadway','University','[[-104.9760,39.5510],[-104.9760,39.5580]]', 10),
      (2, 'Silverton Way', 'C-470',  'Broadway', '[[-104.9790,39.5510],[-104.9790,39.5600]]', 8),
      (2, 'Timberchase',   'C-470',  'Highlands','[[-104.9820,39.5510],[-104.9820,39.5570]]', 11),
      (2, 'Underhill Dr',  'C-470',  'Broadway', '[[-104.9850,39.5510],[-104.9850,39.5600]]', 11),
      -- Arvada West (territory 3) ~39.80N, -105.09W
      (3, 'Vivian St',  'Ralston Rd','64th Ave', '[[-105.0910,39.8020],[-105.0910,39.8100]]', 10),
      (3, 'Ward Rd',    'Ralston Rd','64th Ave', '[[-105.0870,39.8020],[-105.0870,39.8100]]', 10),
      (3, 'Xenon St',   'Ralston Rd','64th Ave', '[[-105.0830,39.8020],[-105.0830,39.8100]]', 10),
      (3, 'Yukon Way',  'Ralston Rd','64th Ave', '[[-105.0790,39.8020],[-105.0790,39.8100]]', 8),
      -- Cherry Creek (territory 5) ~39.71N, -104.95W
      (5, 'Garfield St',  '1st Ave',  '6th Ave',  '[[-104.9520,39.7150],[-104.9520,39.7200]]', 8),
      (5, 'Harrison St',  '1st Ave',  '6th Ave',  '[[-104.9540,39.7150],[-104.9540,39.7200]]', 8),
      (5, 'Ivanhoe St',   '1st Ave',  '6th Ave',  '[[-104.9560,39.7150],[-104.9560,39.7200]]', 8),
      (5, 'Jackson St',   '1st Ave',  '6th Ave',  '[[-104.9580,39.7150],[-104.9580,39.7200]]', 8);

    INSERT INTO block_assignments (block_id, assigned_date, rep1_id, rep2_id, team_id, status, completed_homes, appointments_set, assigned_by_id) VALUES
      (1, '2026-04-06', 4, 5, 1, 'in_progress', 18, 2, 3),
      (2, '2026-04-06', 4, 5, 1, 'in_progress', 12, 1, 3),
      (3, '2026-04-06', 4, 5, 1, 'completed',   22, 3, 3),
      (4, '2026-04-06', 4, 5, 1, 'pending',       0, 0, 3),
      (5, '2026-04-06', 4, 5, 1, 'pending',       0, 0, 3),
      (6, '2026-04-06', 4, 5, 1, 'pending',       0, 0, 3),
      (7, '2026-04-06', 6, NULL,1, 'in_progress', 14, 1, 3),
      (8, '2026-04-06', 6, NULL,1, 'pending',      0, 0, 3),
      (10,'2026-04-05', 4, 5, 1, 'completed',    30, 4, 3),
      (11,'2026-04-05', 6, NULL,1,'completed',    28, 3, 3);

    INSERT INTO estimate_appointments (rep_id, block_assignment_id, block_id, address, city, zip, property_id, owner_first_name, owner_last_name, owner_phone, owner_email, spouse_first_name, spouse_last_name, both_present, product_interest, preferred_date, preferred_time, assessor_owner_name, assessor_mailing_address, assessor_owner_type, auto_populated, status, notes, home_condition_notes) VALUES
      (4, 1, 1, '1420 Albion St',     'Denver', '80220', 1, 'Robert',   'Martinez', '720-555-1001', 'rmartinez@email.com', 'Maria',   'Martinez', 1, 'roofing',  '2026-04-07', 'morning',   'Robert Martinez',    '1420 Albion St',         'individual', 1, 'confirmed', 'Homeowner very receptive. Roof looks 14+ years old, granule loss visible.',    'Shingle peeling at south ridge, gutters pulling away'),
      (5, 2, 2, '2810 Grape St',      'Denver', '80207', 2, 'Lisa',     'Thompson', '720-555-1002', NULL,                  NULL,      NULL,       0, 'roofing',  '2026-04-09', 'afternoon', 'Lisa Thompson',      '2810 Grape St',           'individual', 1, 'pending',   'Owner interested but wants to check with husband first.',                      'Roof appears original to home (~2002)'),
      (6, 7, 7, '18 S Flower St',     'Lakewood','80226',5, 'Patricia', 'Wells',    '720-555-1003', 'pwells@email.com',    'David',   'Wells',    1, 'siding',   '2026-04-08', 'morning',   'Patricia Wells',     '18 S Flower St',          'individual', 1, 'confirmed', 'Siding on west face is cracking and fading. Very motivated.',                  'LP siding, west and south faces need full replacement'),
      (4, 1, 1, '422 Garfield St',    'Denver', '80206', 8, 'Michael',  'Chen',     '720-555-1005', 'mchen@email.com',     'Jennifer','Chen',     1, 'windows_doors','2026-04-10','morning', NULL,                 NULL,                       NULL,         0, 'pending',   'ProVia windows quoted. Both spouses confirmed they will be present.',          'Wood frames rotting at corners, foggy glass on east side');

    INSERT INTO property_flags (property_id, submitted_by_id, flag_type, reason, rep_notes, status, reviewed_by_id, reviewed_at, reviewer_notes) VALUES
      (4, 6, 'dnc',                    'Tenant was hostile, threatened to call police', 'Knocked twice, same response', 'approved', 3, datetime('now', '-1 day'), 'Approved — confirmed tenant behavior. Suppressed.'),
      (3, 5, 'posted_no_trespassing',  'No Trespassing sign posted on gate', 'Entire lot has privacy fence and signs', 'approved', 3, datetime('now', '-2 days'), 'Approved — legal liability, skip this address.'),
      (6, 4, 'dnc',                    'Owner said they will never buy, asked us not to return', 'Very firm, not interested at all', 'pending', NULL, NULL, NULL),
      (9, 5, 'gated_no_access',        'Gated community, no access without code', 'Buzzer not answered, gate locked', 'pending', NULL, NULL, NULL),
      (8, 10,'dnc',                    'Owner said their neighbor already reported us', 'Seemed upset, said to not return', 'denied',  7, datetime('now', '-1 day'), 'Denied — single interaction, revisit in 60 days.');

    INSERT INTO property_work_history (property_id, division, job_type, completed_date, contract_value, added_by_id, project_notes) VALUES
      (1, 'roofing',       'replacement', '2026-03-15', 16200, 1, 'Full tear-off, 30yr architectural shingle. Customer: Robert Martinez.'),
      (5, 'siding',        'replacement', '2025-09-20', 22800, 1, 'LP SmartSide full replacement west and south elevations. Customer: Patricia Wells.'),
      (7, 'windows_doors', 'replacement', '2025-11-10', 31000, 1, 'ProVia 8 windows + entry door. Customer: James Liu.');

    INSERT INTO property_knock_status (property_id, last_knocked_at, last_knocked_by_id, last_disposition, total_knocks, appointment_set, dnc_status, dnc_flag_id, is_existing_customer, work_history_count, coverage_color) VALUES
      (1,  datetime('now', '-1 day'), 4,  'appointment_set',       2, 1, 'none',    NULL, 1, 1, 'purple'),
      (2,  datetime('now', '-1 day'), 5,  'owner_answered',        2, 0, 'none',    NULL, 0, 0, 'blue'),
      (3,  datetime('now', '-2 days'),5,  'no_answer',             1, 0, 'approved',3,    0, 0, 'red'),
      (4,  datetime('now', '-1 day'), 6,  'tenant_answered',       2, 0, 'approved',1,    0, 0, 'red'),
      (5,  datetime('now', '-1 day'), 6,  'owner_answered',        1, 1, 'none',    NULL, 1, 1, 'purple'),
      (6,  datetime('now', '-1 day'), 4,  'not_interested',        1, 0, 'pending', 3,    0, 0, 'amber'),
      (7,  datetime('now', '-1 day'), 4,  'inspection_requested',  1, 0, 'none',    NULL, 1, 1, 'purple'),
      (8,  datetime('now', '-1 day'), 10, 'needs_manager_review',  1, 0, 'denied',  5,    0, 0, 'blue'),
      (9,  datetime('now', '-1 day'), 5,  'no_answer',             1, 0, 'pending', 4,    0, 0, 'amber'),
      (10, datetime('now', '-1 day'), 6,  'appointment_set',       1, 1, 'none',    NULL, 0, 0, 'green');

    INSERT INTO scrub_calls (appointment_id, agent_id, ownership_confirmed, decision_maker_confirmed, product_fit_confirmed, scope_confirmed, time_confirmed, scope_notes, home_type, home_age, years_owned, spouse_confirmed, spouse_name, result, completed_at, duration_seconds) VALUES
      (1, 11, 1, 1, 1, 1, 1, 'Full roof replacement confirmed. 30yr shingle. Both owners present.', 'single_family', 2002, '14 years', 1, 'Maria Martinez', 'approved', datetime('now', '-2 days'), 312),
      (2, 11, 1, 0, 1, 1, 0, 'Only owner home, spouse away. Rescheduled for both to be present.', 'single_family', 2003, '8 years', 0, NULL, 'reschedule_required', datetime('now', '-2 days'), 185),
      (3, 12, 1, 1, 1, 1, 1, 'Siding all 4 sides confirmed. LP SmartSide. Both decision makers confirmed.', 'single_family', 1998, '11 years', 1, 'David Wells', 'approved', datetime('now', '-1 day'), 280),
      (4, 12, 1, 1, 1, 1, 1, 'ProVia windows 8 units confirmed. Both owners home.', 'single_family', 2001, '6 years', 1, 'Jennifer Chen', 'approved', datetime('now', '-1 day'), 245);

    INSERT INTO confirmation_calls (appointment_id, agent_id, attempt_number, address_verified, scope_verified, decision_maker_verified, time_verified, no_material_changes, appointment_window_start, within_24_hours_flag, hours_before_appointment, result, completed_at) VALUES
      (1, 11, 1, 1, 1, 1, 1, 1, '2026-04-07 10:00:00', 1, 18.5, 'confirmed', datetime('now', '-1 day')),
      (3, 12, 1, 1, 1, 1, 1, 1, '2026-04-08 09:00:00', 1, 16.2, 'confirmed', datetime('now', '-1 day')),
      (2, 11, 1, 1, 1, 0, 1, 0, '2026-04-09 14:00:00', 1, 22.0, 'no_contact', datetime('now')),
      (2, 11, 2, 1, 1, 0, 1, 0, '2026-04-09 14:00:00', 1, 21.0, 'no_contact', datetime('now'));

    INSERT INTO call_center_metrics (agent_id, date, scrubs_completed, scrubs_approved, confirmations_completed, confirmations_success, outbound_calls, appointments_scheduled, no_contacts, cancellations) VALUES
      (11, '2026-04-05', 8, 6, 12, 9, 94, 6, 3, 1),
      (11, '2026-04-04', 7, 5, 11, 8, 88, 5, 2, 1),
      (11, '2026-04-03', 9, 7, 14, 11, 102, 7, 2, 0),
      (12, '2026-04-05', 6, 5, 10, 8, 86, 5, 2, 0),
      (12, '2026-04-04', 8, 6, 13, 10, 91, 6, 3, 1),
      (12, '2026-04-03', 7, 6, 11, 9, 95, 6, 2, 0);
  `);
}

export interface IStorage {
  // Users
  getUsers(): schema.User[];
  getUserById(id: number): schema.User | undefined;
  createUser(data: schema.InsertUser): schema.User;
  updateUser(id: number, data: Partial<schema.InsertUser>): schema.User | undefined;

  // Teams
  getTeams(): schema.Team[];
  createTeam(data: schema.InsertTeam): schema.Team;

  // Territories
  getTerritories(): schema.Territory[];
  getTerritoryById(id: number): schema.Territory | undefined;
  createTerritory(data: schema.InsertTerritory): schema.Territory;
  updateTerritory(id: number, data: Partial<schema.InsertTerritory>): schema.Territory | undefined;

  // Properties
  getProperties(filters?: { territoryId?: number; occupancyStatus?: string; isSuppressed?: number }): schema.Property[];
  getPropertyById(id: number): schema.Property | undefined;
  createProperty(data: schema.InsertProperty): schema.Property;
  updateProperty(id: number, data: Partial<schema.InsertProperty>): schema.Property | undefined;

  // Contacts
  getAllContacts(): schema.Contact[];
  getContactsByProperty(propertyId: number): schema.Contact[];
  createContact(data: schema.InsertContact): schema.Contact;

  // Leads
  getLeads(filters?: { repId?: number; status?: string; division?: string }): schema.Lead[];
  getLeadById(id: number): schema.Lead | undefined;
  createLead(data: schema.InsertLead): schema.Lead;
  updateLead(id: number, data: Partial<schema.InsertLead>): schema.Lead | undefined;

  // Visits
  getVisits(filters?: { repId?: number; propertyId?: number }): schema.Visit[];
  getRecentVisits(limit?: number): schema.Visit[];
  createVisit(data: schema.InsertVisit): schema.Visit;

  // Appointments
  getAppointments(filters?: { repId?: number; status?: string; division?: string }): schema.Appointment[];
  getAppointmentById(id: number): schema.Appointment | undefined;
  createAppointment(data: schema.InsertAppointment): schema.Appointment;
  updateAppointment(id: number, data: Partial<schema.InsertAppointment>): schema.Appointment | undefined;

  // Suppressions
  getSuppressions(): schema.Suppression[];
  createSuppression(data: schema.InsertSuppression): schema.Suppression;

  // Rep Metrics
  getRepMetrics(repId?: number): schema.RepMetrics[];

  // Dashboard Stats
  getDashboardStats(): DashboardStats;

  // Property Intelligence
  getPropertyIntelligence(propertyId?: number): schema.PropertyIntelligence[];
  getPropertyIntelligenceById(propertyId: number): schema.PropertyIntelligence | undefined;
  upsertPropertyIntelligence(data: schema.InsertPropertyIntelligence): schema.PropertyIntelligence;
  overrideOccupancy(propertyId: number, status: string, reason: string, userId: number): schema.PropertyIntelligence | undefined;

  // Follow-ups
  getFollowUps(filters?: { repId?: number; status?: string; priority?: string }): schema.FollowUp[];
  createFollowUp(data: schema.InsertFollowUp): schema.FollowUp;
  updateFollowUp(id: number, data: Partial<schema.InsertFollowUp>): schema.FollowUp | undefined;

  // Duplicates
  getDuplicateFlags(status?: string): schema.DuplicateFlag[];
  updateDuplicateFlag(id: number, data: Partial<schema.InsertDuplicateFlag>): schema.DuplicateFlag | undefined;

  // Territory ROI
  getTerritoryRoi(territoryId?: number): schema.TerritoryRoi[];

  // Phase 2 intelligence summary for dashboard
  getIntelligenceSummary(): IntelligenceSummary;

  // Opportunities
  getOpportunities(filters?: { ownerId?: number; stage?: string; division?: string }): schema.Opportunity[];
  getOpportunityById(id: number): schema.Opportunity | undefined;
  createOpportunity(data: schema.InsertOpportunity): schema.Opportunity;
  updateOpportunity(id: number, data: Partial<schema.InsertOpportunity>): schema.Opportunity | undefined;

  // Sales Activities
  getSalesActivities(filters?: { repId?: number; opportunityId?: number; leadId?: number }): schema.SalesActivity[];
  createSalesActivity(data: schema.InsertSalesActivity): schema.SalesActivity;
  updateSalesActivity(id: number, data: Partial<schema.InsertSalesActivity>): schema.SalesActivity | undefined;

  // Communication Timeline
  getCommTimeline(contactId?: number, propertyId?: number): schema.CommTimeline[];
  createCommEvent(data: schema.InsertCommTimeline): schema.CommTimeline;

  // Documents
  getDocuments(filters?: { propertyId?: number; leadId?: number; opportunityId?: number }): schema.Document[];
  createDocument(data: schema.InsertDocument): schema.Document;
  deleteDocument(id: number): void;

  // Homeowner Profiles
  getHomeownerProfiles(): schema.HomeownerProfile[];
  getHomeownerProfileByContactId(contactId: number): schema.HomeownerProfile | undefined;
  upsertHomeownerProfile(data: schema.InsertHomeownerProfile): schema.HomeownerProfile;

  // Pipeline stats
  getPipelineStats(): PipelineStats;

  // Auth
  getUserAuth(userId: number): { userId: number; passwordHash: string; forceChange: number; lastLogin: string | null } | undefined;
  setUserPassword(userId: number, passwordHash: string, forceChange?: number): void;
  updateLastLogin(userId: number): void;

  // Blocks
  // Territory Streets
  getTerritoryStreets(territoryId?: number): schema.TerritoryStreet[];
  createTerritoryStreet(data: schema.InsertTerritoryStreet): schema.TerritoryStreet;

  getBlocks(territoryId?: number): schema.Block[];
  getBlockById(id: number): schema.Block | undefined;
  createBlock(data: schema.InsertBlock): schema.Block;
  updateBlock(id: number, data: Partial<schema.InsertBlock>): schema.Block | undefined;

  // Block Assignments
  getBlockAssignments(filters?: { repId?: number; date?: string; teamId?: number }): schema.BlockAssignment[];
  getTodayAssignmentsForRep(repId: number): schema.BlockAssignment[];
  createBlockAssignment(data: schema.InsertBlockAssignment): schema.BlockAssignment;
  updateBlockAssignment(id: number, data: Partial<schema.InsertBlockAssignment>): schema.BlockAssignment | undefined;
  bulkAssignBlocks(assignments: schema.InsertBlockAssignment[]): schema.BlockAssignment[];

  // Estimate Appointments
  getEstimateAppointments(filters?: { repId?: number; status?: string; blockId?: number }): schema.EstimateAppointment[];
  getEstimateAppointmentById(id: number): schema.EstimateAppointment | undefined;
  createEstimateAppointment(data: schema.InsertEstimateAppointment): schema.EstimateAppointment;
  updateEstimateAppointment(id: number, data: Partial<schema.InsertEstimateAppointment>): schema.EstimateAppointment | undefined;

  // Assessor auto-populate (simulate with existing property data)
  lookupPropertyByAddress(address: string): { ownerName: string | null; mailingAddress: string | null; ownerType: string | null; autoPopulated: boolean };

  // Property Flags (DNC requests)
  getPropertyFlags(filters?: { status?: string; propertyId?: number; submittedById?: number }): schema.PropertyFlag[];
  getPropertyFlagById(id: number): schema.PropertyFlag | undefined;
  submitPropertyFlag(data: schema.InsertPropertyFlag): schema.PropertyFlag;
  reviewPropertyFlag(id: number, status: 'approved' | 'denied', reviewedById: number, reviewerNotes?: string): schema.PropertyFlag | undefined;
  getPendingFlagCount(): number;

  // Property Work History
  getPropertyWorkHistory(propertyId?: number): schema.PropertyWorkHistory[];
  addWorkHistory(data: schema.InsertPropertyWorkHistory): schema.PropertyWorkHistory;

  // Property Knock Status (coverage map)
  getPropertyKnockStatuses(territoryId?: number): schema.PropertyKnockStatus[];
  getPropertyKnockStatus(propertyId: number): schema.PropertyKnockStatus | undefined;
  upsertPropertyKnockStatus(data: schema.InsertPropertyKnockStatus): schema.PropertyKnockStatus;
  getTerritoryKnockSummary(territoryId: number): TerritoryKnockSummary;

  // Scrub calls
  getScrubCallsByAppointment(appointmentId: number): schema.ScrubCall[];
  getLatestScrubCall(appointmentId: number): schema.ScrubCall | undefined;
  createScrubCall(data: schema.InsertScrubCall): schema.ScrubCall;

  // Confirmation calls
  getConfirmationCallsByAppointment(appointmentId: number): schema.ConfirmationCall[];
  getLatestConfirmationCall(appointmentId: number): schema.ConfirmationCall | undefined;
  createConfirmationCall(data: schema.InsertConfirmationCall): schema.ConfirmationCall;
  getAppointmentsNeedingConfirmation(): any[];

  // Scrub queue: appointments that have been set but not yet scrubbed
  getScrubQueue(): any[];

  // Status gate check
  canAdvanceToScrubApproved(appointmentId: number): { allowed: boolean; reason?: string };
  canAdvanceToConfirmed(appointmentId: number): { allowed: boolean; reason?: string };

  // Call center metrics
  getCallCenterMetrics(agentId?: number): schema.CallCenterMetrics[];
  getCallCenterSummary(): CallCenterSummary;
}

export interface DashboardStats {
  totalDoorsKnocked: number;
  contactsMade: number;
  appointmentsSet: number;
  qualifiedLeads: number;
  avgLeadScore: number;
  activeTerritoriesCount: number;
  rentalsDetected: number;
  duplicatesFound: number;
  activeReps: number;
  divisionBreakdown: { division: string; count: number }[];
  leadQualityDistribution: { band: string; count: number }[];
  topReps: { repId: number; name: string; doorsKnocked: number; apptRate: number }[];
  weeklyActivity: { date: string; knocked: number; contacts: number; appts: number }[];
  occupancyBreakdown: { status: string; count: number }[];
}

export interface IntelligenceSummary {
  highRentalRisk: number;
  ownerConfirmed: number;
  needsReview: number;
  pendingFollowUps: number;
  urgentFollowUps: number;
  overdueFollowUps: number;
  pendingDuplicates: number;
  suppressedProperties: number;
  totalRoiRevenue: number;
  bestTerritoryName: string;
  bestTerritoryRevenue: number;
  avgCostPerAcquisition: number;
}

export interface PipelineStats {
  totalOpportunities: number;
  totalPipelineValue: number;
  closedWonValue: number;
  closedWonCount: number;
  closedLostCount: number;
  byStage: { stage: string; count: number; value: number }[];
  byDivision: { division: string; count: number; value: number }[];
  avgDealSize: number;
  winRate: number;
  pendingSync: number;
  velocityDays: { knockToAppt: number; apptToInspect: number; inspectToClose: number };
}

export interface TerritoryKnockSummary {
  territoryId: number;
  totalProperties: number;
  knocked: number;
  notKnocked: number;
  appointmentsSet: number;
  dncApproved: number;
  dncPending: number;
  existingCustomers: number;
  coveragePercent: number;
  byColor: { color: string; count: number; label: string }[];
}

export interface CallCenterSummary {
  scrubQueue: number;
  confirmationQueue: number;
  confirmedToday: number;
  noContactQueue: number;
  scrubPassRate: number;
  confirmationRate: number;
  avgOutboundPerAgent: number;
  appointmentsAt24HourWindow: number; // confirmation calls expiring soon
}

class Storage implements IStorage {
  getUsers() {
    return db.select().from(schema.users).all();
  }
  getUserById(id: number) {
    return db.select().from(schema.users).where(eq(schema.users.id, id)).get();
  }
  createUser(data: schema.InsertUser) {
    return db.insert(schema.users).values(data).returning().get();
  }
  updateUser(id: number, data: Partial<schema.InsertUser>) {
    return db.update(schema.users).set(data).where(eq(schema.users.id, id)).returning().get();
  }

  getTeams() {
    return db.select().from(schema.teams).all();
  }
  createTeam(data: schema.InsertTeam) {
    return db.insert(schema.teams).values(data).returning().get();
  }

  getTerritories() {
    return db.select().from(schema.territories).all();
  }
  getTerritoryById(id: number) {
    return db.select().from(schema.territories).where(eq(schema.territories.id, id)).get();
  }
  createTerritory(data: schema.InsertTerritory) {
    return db.insert(schema.territories).values(data).returning().get();
  }
  updateTerritory(id: number, data: Partial<schema.InsertTerritory>) {
    return db.update(schema.territories).set(data).where(eq(schema.territories.id, id)).returning().get();
  }

  getProperties(filters?: { territoryId?: number; occupancyStatus?: string; isSuppressed?: number }) {
    let q = db.select().from(schema.properties);
    const results = q.all();
    if (!filters) return results;
    return results.filter(p => {
      if (filters.territoryId !== undefined && p.territoryId !== filters.territoryId) return false;
      if (filters.occupancyStatus && p.occupancyStatus !== filters.occupancyStatus) return false;
      if (filters.isSuppressed !== undefined && p.isSuppressed !== filters.isSuppressed) return false;
      return true;
    });
  }
  getPropertyById(id: number) {
    return db.select().from(schema.properties).where(eq(schema.properties.id, id)).get();
  }
  createProperty(data: schema.InsertProperty) {
    return db.insert(schema.properties).values(data).returning().get();
  }
  updateProperty(id: number, data: Partial<schema.InsertProperty>) {
    return db.update(schema.properties).set(data).where(eq(schema.properties.id, id)).returning().get();
  }

  getAllContacts() {
    return db.select().from(schema.contacts).all();
  }
  getContactsByProperty(propertyId: number) {
    return db.select().from(schema.contacts).where(eq(schema.contacts.propertyId, propertyId)).all();
  }
  createContact(data: schema.InsertContact) {
    return db.insert(schema.contacts).values(data).returning().get();
  }

  getLeads(filters?: { repId?: number; status?: string; division?: string }) {
    const results = db.select().from(schema.leads).orderBy(desc(schema.leads.qualityScore)).all();
    if (!filters) return results;
    return results.filter(l => {
      if (filters.repId !== undefined && l.repId !== filters.repId) return false;
      if (filters.status && l.status !== filters.status) return false;
      if (filters.division && l.division !== filters.division) return false;
      return true;
    });
  }
  getLeadById(id: number) {
    return db.select().from(schema.leads).where(eq(schema.leads.id, id)).get();
  }
  createLead(data: schema.InsertLead) {
    // Calculate quality band
    const score = data.qualityScore ?? 0;
    const band = score >= 75 ? 'high' : score >= 50 ? 'active' : score >= 25 ? 'nurture' : 'low';
    return db.insert(schema.leads).values({ ...data, qualityBand: band }).returning().get();
  }
  updateLead(id: number, data: Partial<schema.InsertLead>) {
    const score = data.qualityScore;
    const updateData = score !== undefined
      ? { ...data, qualityBand: score >= 75 ? 'high' : score >= 50 ? 'active' : score >= 25 ? 'nurture' : 'low', updatedAt: new Date().toISOString() }
      : { ...data, updatedAt: new Date().toISOString() };
    return db.update(schema.leads).set(updateData).where(eq(schema.leads.id, id)).returning().get();
  }

  getVisits(filters?: { repId?: number; propertyId?: number }) {
    const results = db.select().from(schema.visits).orderBy(desc(schema.visits.timestamp)).all();
    if (!filters) return results;
    return results.filter(v => {
      if (filters.repId !== undefined && v.repId !== filters.repId) return false;
      if (filters.propertyId !== undefined && v.propertyId !== filters.propertyId) return false;
      return true;
    });
  }
  getRecentVisits(limit = 20) {
    return db.select().from(schema.visits).orderBy(desc(schema.visits.timestamp)).limit(limit).all();
  }
  createVisit(data: schema.InsertVisit) {
    return db.insert(schema.visits).values(data).returning().get();
  }

  getAppointments(filters?: { repId?: number; status?: string; division?: string }) {
    const results = db.select().from(schema.appointments).orderBy(schema.appointments.scheduledAt).all();
    if (!filters) return results;
    return results.filter(a => {
      if (filters.repId !== undefined && a.repId !== filters.repId) return false;
      if (filters.status && a.status !== filters.status) return false;
      if (filters.division && a.division !== filters.division) return false;
      return true;
    });
  }
  getAppointmentById(id: number) {
    return db.select().from(schema.appointments).where(eq(schema.appointments.id, id)).get();
  }
  createAppointment(data: schema.InsertAppointment) {
    return db.insert(schema.appointments).values(data).returning().get();
  }
  updateAppointment(id: number, data: Partial<schema.InsertAppointment>) {
    return db.update(schema.appointments).set(data).where(eq(schema.appointments.id, id)).returning().get();
  }

  getSuppressions() {
    return db.select().from(schema.suppressions).all();
  }
  createSuppression(data: schema.InsertSuppression) {
    return db.insert(schema.suppressions).values(data).returning().get();
  }

  getRepMetrics(repId?: number) {
    const results = db.select().from(schema.repMetrics).orderBy(desc(schema.repMetrics.date)).all();
    if (repId !== undefined) return results.filter(r => r.repId === repId);
    return results;
  }

  getDashboardStats(): DashboardStats {
    const allMetrics = db.select().from(schema.repMetrics).all();
    const recentMetrics = allMetrics.filter(m => m.date >= '2026-04-03');

    const totalDoorsKnocked = recentMetrics.reduce((s, m) => s + m.doorsKnocked, 0);
    const contactsMade = recentMetrics.reduce((s, m) => s + m.contactsMade, 0);
    const appointmentsSet = recentMetrics.reduce((s, m) => s + m.appointmentsSet, 0);
    const qualifiedLeads = recentMetrics.reduce((s, m) => s + m.qualifiedLeads, 0);

    const allLeads = db.select().from(schema.leads).all();
    const avgLeadScore = allLeads.length > 0
      ? Math.round(allLeads.reduce((s, l) => s + l.qualityScore, 0) / allLeads.length)
      : 0;

    const territories = db.select().from(schema.territories).all();
    const activeTerritoriesCount = territories.filter(t => t.status === 'active').length;

    const properties = db.select().from(schema.properties).all();
    const rentalsDetected = properties.filter(p =>
      p.occupancyStatus === 'confirmed_rental' || p.occupancyStatus === 'likely_rental'
    ).length;

    const duplicatesFound = allLeads.filter(l => l.status === 'duplicate').length;
    const users = db.select().from(schema.users).all();
    const activeReps = users.filter(u => u.role === 'canvasser' && u.status === 'active').length;

    const divisionMap: Record<string, number> = {};
    allLeads.forEach(l => { divisionMap[l.division] = (divisionMap[l.division] || 0) + 1; });
    const divisionBreakdown = Object.entries(divisionMap).map(([division, count]) => ({ division, count }));

    const bandMap: Record<string, number> = {};
    allLeads.forEach(l => { bandMap[l.qualityBand] = (bandMap[l.qualityBand] || 0) + 1; });
    const leadQualityDistribution = Object.entries(bandMap).map(([band, count]) => ({ band, count }));

    // Top reps by appt rate
    const repSummary: Record<number, { knocked: number; appts: number }> = {};
    recentMetrics.forEach(m => {
      if (!repSummary[m.repId]) repSummary[m.repId] = { knocked: 0, appts: 0 };
      repSummary[m.repId].knocked += m.doorsKnocked;
      repSummary[m.repId].appts += m.appointmentsSet;
    });
    const topReps = Object.entries(repSummary)
      .map(([repId, stats]) => {
        const user = users.find(u => u.id === parseInt(repId));
        return {
          repId: parseInt(repId),
          name: user?.name || 'Unknown',
          doorsKnocked: stats.knocked,
          apptRate: stats.knocked > 0 ? Math.round((stats.appts / stats.knocked) * 100) / 100 : 0,
        };
      })
      .sort((a, b) => b.apptRate - a.apptRate)
      .slice(0, 5);

    // Weekly activity by date
    const dateMap: Record<string, { knocked: number; contacts: number; appts: number }> = {};
    allMetrics.forEach(m => {
      if (!dateMap[m.date]) dateMap[m.date] = { knocked: 0, contacts: 0, appts: 0 };
      dateMap[m.date].knocked += m.doorsKnocked;
      dateMap[m.date].contacts += m.contactsMade;
      dateMap[m.date].appts += m.appointmentsSet;
    });
    const weeklyActivity = Object.entries(dateMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([date, data]) => ({ date, ...data }));

    const statusMap: Record<string, number> = {};
    properties.forEach(p => { statusMap[p.occupancyStatus] = (statusMap[p.occupancyStatus] || 0) + 1; });
    const occupancyBreakdown = Object.entries(statusMap).map(([status, count]) => ({ status, count }));

    return {
      totalDoorsKnocked,
      contactsMade,
      appointmentsSet,
      qualifiedLeads,
      avgLeadScore,
      activeTerritoriesCount,
      rentalsDetected,
      duplicatesFound,
      activeReps,
      divisionBreakdown,
      leadQualityDistribution,
      topReps,
      weeklyActivity,
      occupancyBreakdown,
    };
  }

  getPropertyIntelligence(propertyId?: number) {
    const results = db.select().from(schema.propertyIntelligence).all();
    if (propertyId !== undefined) return results.filter(r => r.propertyId === propertyId);
    return results;
  }
  getPropertyIntelligenceById(propertyId: number) {
    return db.select().from(schema.propertyIntelligence).where(eq(schema.propertyIntelligence.propertyId, propertyId)).get();
  }
  upsertPropertyIntelligence(data: schema.InsertPropertyIntelligence) {
    const existing = this.getPropertyIntelligenceById(data.propertyId);
    if (existing) {
      return db.update(schema.propertyIntelligence)
        .set({ ...data, lastComputedAt: new Date().toISOString() })
        .where(eq(schema.propertyIntelligence.propertyId, data.propertyId))
        .returning().get();
    }
    return db.insert(schema.propertyIntelligence).values(data).returning().get();
  }
  overrideOccupancy(propertyId: number, status: string, reason: string, userId: number) {
    return db.update(schema.propertyIntelligence)
      .set({ manualOverride: 1, manualOccupancyStatus: status, overrideReason: reason, overrideById: userId, lastComputedAt: new Date().toISOString() })
      .where(eq(schema.propertyIntelligence.propertyId, propertyId))
      .returning().get();
  }

  getFollowUps(filters?: { repId?: number; status?: string; priority?: string }) {
    const results = db.select().from(schema.followUps).orderBy(schema.followUps.dueAt).all();
    if (!filters) return results;
    return results.filter(f => {
      if (filters.repId !== undefined && f.assignedRepId !== filters.repId) return false;
      if (filters.status && f.status !== filters.status) return false;
      if (filters.priority && f.priority !== filters.priority) return false;
      return true;
    });
  }
  createFollowUp(data: schema.InsertFollowUp) {
    return db.insert(schema.followUps).values(data).returning().get();
  }
  updateFollowUp(id: number, data: Partial<schema.InsertFollowUp>) {
    return db.update(schema.followUps).set(data).where(eq(schema.followUps.id, id)).returning().get();
  }

  getDuplicateFlags(status?: string) {
    const results = db.select().from(schema.duplicateFlags).orderBy(desc(schema.duplicateFlags.confidence)).all();
    if (status) return results.filter(d => d.status === status);
    return results;
  }
  updateDuplicateFlag(id: number, data: Partial<schema.InsertDuplicateFlag>) {
    return db.update(schema.duplicateFlags).set({ ...data, reviewedAt: new Date().toISOString() }).where(eq(schema.duplicateFlags.id, id)).returning().get();
  }

  getTerritoryRoi(territoryId?: number) {
    const results = db.select().from(schema.territoryRoi).orderBy(desc(schema.territoryRoi.revenue)).all();
    if (territoryId !== undefined) return results.filter(r => r.territoryId === territoryId);
    return results;
  }

  getIntelligenceSummary(): IntelligenceSummary {
    const intel = db.select().from(schema.propertyIntelligence).all();
    const followUpsAll = db.select().from(schema.followUps).all();
    const dups = db.select().from(schema.duplicateFlags).all();
    const roi = db.select().from(schema.territoryRoi).all();
    const props = db.select().from(schema.properties).all();
    const territories = db.select().from(schema.territories).all();

    const now = new Date().toISOString();
    const highRentalRisk = intel.filter(i => i.rentalLikelihoodScore >= 60).length;
    const ownerConfirmed = intel.filter(i => i.ownershipConfidence >= 80).length;
    const needsReview = intel.filter(i => i.computedOccupancyStatus === 'needs_review').length;
    const pendingFollowUps = followUpsAll.filter(f => f.status === 'pending').length;
    const urgentFollowUps = followUpsAll.filter(f => f.status === 'pending' && f.priority === 'urgent').length;
    const overdueFollowUps = followUpsAll.filter(f => f.status === 'pending' && f.dueAt < now).length;
    const pendingDuplicates = dups.filter(d => d.status === 'pending').length;
    const suppressedProperties = props.filter(p => p.isSuppressed).length;

    const currentRoi = roi.filter(r => r.period === '2026-04');
    const totalRoiRevenue = currentRoi.reduce((s, r) => s + r.revenue, 0);
    const bestRoi = currentRoi.slice().sort((a, b) => b.revenue - a.revenue)[0];
    const bestTerritory = territories.find(t => t.id === bestRoi?.territoryId);
    const avgCostPerAcquisition = currentRoi.filter(r => r.costPerAcquisition > 0).reduce((s, r, _, arr) => s + r.costPerAcquisition / arr.length, 0);

    return {
      highRentalRisk,
      ownerConfirmed,
      needsReview,
      pendingFollowUps,
      urgentFollowUps,
      overdueFollowUps,
      pendingDuplicates,
      suppressedProperties,
      totalRoiRevenue,
      bestTerritoryName: bestTerritory?.name || 'N/A',
      bestTerritoryRevenue: bestRoi?.revenue || 0,
      avgCostPerAcquisition: Math.round(avgCostPerAcquisition),
    };
  }

  getOpportunities(filters?: { ownerId?: number; stage?: string; division?: string }) {
    const results = db.select().from(schema.opportunities).orderBy(desc(schema.opportunities.updatedAt)).all();
    if (!filters) return results;
    return results.filter(o => {
      if (filters.ownerId !== undefined && o.ownerId !== filters.ownerId) return false;
      if (filters.stage && o.stage !== filters.stage) return false;
      if (filters.division && o.division !== filters.division) return false;
      return true;
    });
  }
  getOpportunityById(id: number) {
    return db.select().from(schema.opportunities).where(eq(schema.opportunities.id, id)).get();
  }
  createOpportunity(data: schema.InsertOpportunity) {
    return db.insert(schema.opportunities).values(data).returning().get();
  }
  updateOpportunity(id: number, data: Partial<schema.InsertOpportunity>) {
    return db.update(schema.opportunities).set({ ...data, updatedAt: new Date().toISOString() }).where(eq(schema.opportunities.id, id)).returning().get();
  }

  getSalesActivities(filters?: { repId?: number; opportunityId?: number; leadId?: number }) {
    const results = db.select().from(schema.salesActivities).orderBy(desc(schema.salesActivities.createdAt)).all();
    if (!filters) return results;
    return results.filter(a => {
      if (filters.repId !== undefined && a.repId !== filters.repId) return false;
      if (filters.opportunityId !== undefined && a.opportunityId !== filters.opportunityId) return false;
      if (filters.leadId !== undefined && a.leadId !== filters.leadId) return false;
      return true;
    });
  }
  createSalesActivity(data: schema.InsertSalesActivity) {
    return db.insert(schema.salesActivities).values(data).returning().get();
  }
  updateSalesActivity(id: number, data: Partial<schema.InsertSalesActivity>) {
    return db.update(schema.salesActivities).set(data).where(eq(schema.salesActivities.id, id)).returning().get();
  }

  getCommTimeline(contactId?: number, propertyId?: number) {
    const results = db.select().from(schema.commTimeline).orderBy(desc(schema.commTimeline.occurredAt)).all();
    if (contactId !== undefined) return results.filter(e => e.contactId === contactId);
    if (propertyId !== undefined) return results.filter(e => e.propertyId === propertyId);
    return results;
  }
  createCommEvent(data: schema.InsertCommTimeline) {
    return db.insert(schema.commTimeline).values(data).returning().get();
  }

  getDocuments(filters?: { propertyId?: number; leadId?: number; opportunityId?: number }) {
    const results = db.select().from(schema.documents).orderBy(desc(schema.documents.createdAt)).all();
    if (!filters) return results;
    return results.filter(d => {
      if (filters.propertyId !== undefined && d.propertyId !== filters.propertyId) return false;
      if (filters.leadId !== undefined && d.leadId !== filters.leadId) return false;
      if (filters.opportunityId !== undefined && d.opportunityId !== filters.opportunityId) return false;
      return true;
    });
  }
  createDocument(data: schema.InsertDocument) {
    return db.insert(schema.documents).values(data).returning().get();
  }
  deleteDocument(id: number) {
    db.delete(schema.documents).where(eq(schema.documents.id, id)).run();
  }

  getHomeownerProfiles() {
    return db.select().from(schema.homeownerProfiles).all();
  }
  getHomeownerProfileByContactId(contactId: number) {
    return db.select().from(schema.homeownerProfiles).where(eq(schema.homeownerProfiles.contactId, contactId)).get();
  }
  upsertHomeownerProfile(data: schema.InsertHomeownerProfile) {
    const existing = this.getHomeownerProfileByContactId(data.contactId);
    if (existing) {
      return db.update(schema.homeownerProfiles).set({ ...data, updatedAt: new Date().toISOString() }).where(eq(schema.homeownerProfiles.contactId, data.contactId)).returning().get();
    }
    return db.insert(schema.homeownerProfiles).values(data).returning().get();
  }

  getPipelineStats(): PipelineStats {
    const opps = db.select().from(schema.opportunities).all();
    const active = opps.filter(o => o.stage !== 'closed_won' && o.stage !== 'closed_lost');
    const won = opps.filter(o => o.stage === 'closed_won');
    const lost = opps.filter(o => o.stage === 'closed_lost');

    const totalPipelineValue = active.reduce((s, o) => s + (o.value || 0), 0);
    const closedWonValue = won.reduce((s, o) => s + (o.value || 0), 0);

    const stages = ['inspection','scoping','proposal','negotiation','closed_won','closed_lost'];
    const byStage = stages.map(stage => ({
      stage,
      count: opps.filter(o => o.stage === stage).length,
      value: opps.filter(o => o.stage === stage).reduce((s, o) => s + (o.value || 0), 0),
    }));

    const divisions = ['roofing','siding','windows_doors','multifamily'];
    const byDivision = divisions.map(div => ({
      division: div,
      count: opps.filter(o => o.division === div).length,
      value: opps.filter(o => o.division === div).reduce((s, o) => s + (o.value || 0), 0),
    })).filter(d => d.count > 0);

    const closedTotal = won.length + lost.length;
    const winRate = closedTotal > 0 ? Math.round((won.length / closedTotal) * 100) : 0;
    const avgDealSize = won.length > 0 ? Math.round(closedWonValue / won.length) : 0;
    const pendingSync = opps.filter(o => !o.salesforceSyncedAt && o.stage === 'closed_won').length;

    return {
      totalOpportunities: opps.length,
      totalPipelineValue,
      closedWonValue,
      closedWonCount: won.length,
      closedLostCount: lost.length,
      byStage,
      byDivision,
      avgDealSize,
      winRate,
      pendingSync,
      velocityDays: { knockToAppt: 2, apptToInspect: 1, inspectToClose: 8 },
    };
  }

  // ─── Auth ──────────────────────────────────────────────────────────────────
  getUserAuth(userId: number) {
    const row = sqlite.prepare(
      "SELECT user_id, password_hash, force_change, last_login FROM user_auth WHERE user_id = ?"
    ).get(userId) as { user_id: number; password_hash: string; force_change: number; last_login: string | null } | undefined;
    if (!row) return undefined;
    return { userId: row.user_id, passwordHash: row.password_hash, forceChange: row.force_change, lastLogin: row.last_login };
  }

  setUserPassword(userId: number, passwordHash: string, forceChange = 0) {
    sqlite.prepare(
      `INSERT INTO user_auth (user_id, password_hash, force_change) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET password_hash = excluded.password_hash, force_change = excluded.force_change`
    ).run(userId, passwordHash, forceChange);
  }

  updateLastLogin(userId: number) {
    const sql = `INSERT INTO user_auth (user_id, password_hash, last_login) VALUES (?, '', datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET last_login = datetime('now')`;
    sqlite.prepare(sql).run(userId);
  }

  // ─── Territory Streets ─────────────────────────────────────────────────────
  getTerritoryStreets(territoryId?: number) {
    const results = db.select().from(schema.territoryStreets).all();
    if (!territoryId) return results;
    return results.filter(s => s.territoryId === territoryId);
  }
  createTerritoryStreet(data: schema.InsertTerritoryStreet) {
    return db.insert(schema.territoryStreets).values(data).returning().get();
  }

  // ─── Blocks ───────────────────────────────────────────────────────────────
  getBlocks(territoryId?: number) {
    const results = db.select().from(schema.blocks).all();
    if (territoryId !== undefined) return results.filter(b => b.territoryId === territoryId);
    return results;
  }
  getBlockById(id: number) {
    return db.select().from(schema.blocks).where(eq(schema.blocks.id, id)).get();
  }
  createBlock(data: schema.InsertBlock) {
    return db.insert(schema.blocks).values(data).returning().get();
  }
  updateBlock(id: number, data: Partial<schema.InsertBlock>) {
    return db.update(schema.blocks).set(data).where(eq(schema.blocks.id, id)).returning().get();
  }

  // ─── Block Assignments ────────────────────────────────────────────────────
  getBlockAssignments(filters?: { repId?: number; date?: string; teamId?: number }) {
    const results = db.select().from(schema.blockAssignments).orderBy(desc(schema.blockAssignments.assignedDate)).all();
    if (!filters) return results;
    return results.filter(a => {
      if (filters.repId !== undefined && a.rep1Id !== filters.repId && a.rep2Id !== filters.repId) return false;
      if (filters.date && a.assignedDate !== filters.date) return false;
      if (filters.teamId !== undefined && a.teamId !== filters.teamId) return false;
      return true;
    });
  }
  getTodayAssignmentsForRep(repId: number) {
    const today = new Date().toISOString().slice(0, 10);
    return this.getBlockAssignments({ repId, date: today });
  }
  createBlockAssignment(data: schema.InsertBlockAssignment) {
    return db.insert(schema.blockAssignments).values(data).returning().get();
  }
  updateBlockAssignment(id: number, data: Partial<schema.InsertBlockAssignment>) {
    return db.update(schema.blockAssignments).set(data).where(eq(schema.blockAssignments.id, id)).returning().get();
  }
  bulkAssignBlocks(assignments: schema.InsertBlockAssignment[]) {
    return assignments.map(a => this.createBlockAssignment(a));
  }

  // ─── Estimate Appointments ────────────────────────────────────────────────
  getEstimateAppointments(filters?: { repId?: number; status?: string; blockId?: number }) {
    const results = db.select().from(schema.estimateAppointments).orderBy(desc(schema.estimateAppointments.createdAt)).all();
    if (!filters) return results;
    return results.filter(e => {
      if (filters.repId !== undefined && e.repId !== filters.repId) return false;
      if (filters.status && e.status !== filters.status) return false;
      if (filters.blockId !== undefined && e.blockId !== filters.blockId) return false;
      return true;
    });
  }
  getEstimateAppointmentById(id: number) {
    return db.select().from(schema.estimateAppointments).where(eq(schema.estimateAppointments.id, id)).get();
  }
  createEstimateAppointment(data: schema.InsertEstimateAppointment) {
    return db.insert(schema.estimateAppointments).values(data).returning().get();
  }
  updateEstimateAppointment(id: number, data: Partial<schema.InsertEstimateAppointment>) {
    return db.update(schema.estimateAppointments).set(data).where(eq(schema.estimateAppointments.id, id)).returning().get();
  }
  lookupPropertyByAddress(address: string) {
    // Simulate assessor lookup using existing property records
    const props = db.select().from(schema.properties).all();
    const searchTerms = address.toLowerCase().trim().split(' ').slice(0, 2).join(' ');
    const match = props.find(p => p.address.toLowerCase().includes(searchTerms));
    if (match && match.ownerName) {
      return {
        ownerName: match.ownerName,
        mailingAddress: match.ownerMailingAddress ?? null,
        ownerType: match.ownerType ?? null,
        autoPopulated: true,
      };
    }
    return { ownerName: null, mailingAddress: null, ownerType: null, autoPopulated: false };
  }

  // ─── Property Flags ────────────────────────────────────────────────────
  getPropertyFlags(filters?: { status?: string; propertyId?: number; submittedById?: number }) {
    const results = db.select().from(schema.propertyFlags).orderBy(desc(schema.propertyFlags.createdAt)).all();
    if (!filters) return results;
    return results.filter(f => {
      if (filters.status && f.status !== filters.status) return false;
      if (filters.propertyId !== undefined && f.propertyId !== filters.propertyId) return false;
      if (filters.submittedById !== undefined && f.submittedById !== filters.submittedById) return false;
      return true;
    });
  }
  getPropertyFlagById(id: number) {
    return db.select().from(schema.propertyFlags).where(eq(schema.propertyFlags.id, id)).get();
  }
  submitPropertyFlag(data: schema.InsertPropertyFlag) {
    const flag = db.insert(schema.propertyFlags).values(data).returning().get();
    // Update knock status to pending
    this.upsertPropertyKnockStatus({
      propertyId: data.propertyId,
      dncStatus: 'pending',
      dncFlagId: flag.id,
      coverageColor: 'amber',
      totalKnocks: 0,
      appointmentSet: 0,
      isExistingCustomer: 0,
      workHistoryCount: 0,
    });
    return flag;
  }
  reviewPropertyFlag(id: number, status: 'approved' | 'denied', reviewedById: number, reviewerNotes?: string) {
    const flag = db.update(schema.propertyFlags)
      .set({ status, reviewedById, reviewedAt: new Date().toISOString(), reviewerNotes: reviewerNotes || null })
      .where(eq(schema.propertyFlags.id, id))
      .returning().get();
    if (!flag) return undefined;
    if (status === 'approved') {
      db.update(schema.properties)
        .set({ isSuppressed: 1, suppressionReason: 'dnc_approved' })
        .where(eq(schema.properties.id, flag.propertyId))
        .run();
      const existing = this.getPropertyKnockStatus(flag.propertyId);
      this.upsertPropertyKnockStatus({
        propertyId: flag.propertyId,
        dncStatus: 'approved',
        dncFlagId: id,
        coverageColor: 'red',
        totalKnocks: existing?.totalKnocks ?? 0,
        appointmentSet: existing?.appointmentSet ?? 0,
        isExistingCustomer: existing?.isExistingCustomer ?? 0,
        workHistoryCount: existing?.workHistoryCount ?? 0,
        lastKnockedAt: existing?.lastKnockedAt ?? null,
        lastKnockedById: existing?.lastKnockedById ?? null,
        lastDisposition: existing?.lastDisposition ?? null,
      });
    } else {
      const existing = this.getPropertyKnockStatus(flag.propertyId);
      this.upsertPropertyKnockStatus({
        propertyId: flag.propertyId,
        dncStatus: 'denied',
        dncFlagId: id,
        coverageColor: existing?.totalKnocks ? 'blue' : 'gray',
        totalKnocks: existing?.totalKnocks ?? 0,
        appointmentSet: existing?.appointmentSet ?? 0,
        isExistingCustomer: existing?.isExistingCustomer ?? 0,
        workHistoryCount: existing?.workHistoryCount ?? 0,
        lastKnockedAt: existing?.lastKnockedAt ?? null,
        lastKnockedById: existing?.lastKnockedById ?? null,
        lastDisposition: existing?.lastDisposition ?? null,
      });
    }
    return flag;
  }
  getPendingFlagCount() {
    const all = db.select().from(schema.propertyFlags).all();
    return all.filter(f => f.status === 'pending').length;
  }

  // ─── Property Work History ─────────────────────────────────────────────
  getPropertyWorkHistory(propertyId?: number) {
    const results = db.select().from(schema.propertyWorkHistory).orderBy(desc(schema.propertyWorkHistory.completedDate)).all();
    if (propertyId !== undefined) return results.filter(w => w.propertyId === propertyId);
    return results;
  }
  addWorkHistory(data: schema.InsertPropertyWorkHistory) {
    const record = db.insert(schema.propertyWorkHistory).values(data).returning().get();
    const existing = this.getPropertyKnockStatus(data.propertyId);
    const workCount = (existing?.workHistoryCount ?? 0) + 1;
    this.upsertPropertyKnockStatus({
      propertyId: data.propertyId,
      isExistingCustomer: 1,
      workHistoryCount: workCount,
      coverageColor: 'purple',
      totalKnocks: existing?.totalKnocks ?? 0,
      appointmentSet: existing?.appointmentSet ?? 0,
      dncStatus: existing?.dncStatus ?? 'none',
      dncFlagId: existing?.dncFlagId ?? null,
      lastKnockedAt: existing?.lastKnockedAt ?? null,
      lastKnockedById: existing?.lastKnockedById ?? null,
      lastDisposition: existing?.lastDisposition ?? null,
    });
    db.update(schema.properties)
      .set({ isSuppressed: 1, suppressionReason: 'existing_customer' })
      .where(eq(schema.properties.id, data.propertyId))
      .run();
    return record;
  }

  // ─── Property Knock Status ──────────────────────────────────────────────
  getPropertyKnockStatuses(territoryId?: number) {
    const statuses = db.select().from(schema.propertyKnockStatus).all();
    if (territoryId === undefined) return statuses;
    const props = db.select().from(schema.properties).all().filter(p => p.territoryId === territoryId);
    const propIds = new Set(props.map(p => p.id));
    return statuses.filter(s => propIds.has(s.propertyId));
  }
  getPropertyKnockStatus(propertyId: number) {
    return db.select().from(schema.propertyKnockStatus).where(eq(schema.propertyKnockStatus.propertyId, propertyId)).get();
  }
  upsertPropertyKnockStatus(data: schema.InsertPropertyKnockStatus) {
    const existing = this.getPropertyKnockStatus(data.propertyId);
    const record = { ...data, updatedAt: new Date().toISOString() };
    if (existing) {
      return db.update(schema.propertyKnockStatus).set(record).where(eq(schema.propertyKnockStatus.propertyId, data.propertyId)).returning().get();
    }
    return db.insert(schema.propertyKnockStatus).values(record).returning().get();
  }
  getTerritoryKnockSummary(territoryId: number): TerritoryKnockSummary {
    const props = db.select().from(schema.properties).all().filter(p => p.territoryId === territoryId);
    const statuses = this.getPropertyKnockStatuses(territoryId);
    const statusMap = new Map(statuses.map(s => [s.propertyId, s]));

    const knocked = props.filter(p => (statusMap.get(p.id)?.totalKnocks ?? 0) > 0).length;
    const appointmentsSet = props.filter(p => statusMap.get(p.id)?.appointmentSet === 1).length;
    const dncApproved = statuses.filter(s => s.dncStatus === 'approved').length;
    const dncPending = statuses.filter(s => s.dncStatus === 'pending').length;
    const existingCustomers = statuses.filter(s => s.isExistingCustomer === 1).length;

    const colorGroups = ['gray','blue','green','red','purple','amber'];
    const colorLabels: Record<string,string> = {
      gray: 'Not Knocked', blue: 'Knocked', green: 'Appt Set',
      red: 'DNC Approved', purple: 'Existing Customer', amber: 'DNC Pending',
    };
    const byColor = colorGroups.map(color => ({
      color,
      label: colorLabels[color],
      count: statuses.filter(s => s.coverageColor === color).length,
    })).filter(g => g.count > 0);

    const untrackedCount = props.length - statuses.length;
    if (untrackedCount > 0) {
      const grayEntry = byColor.find(b => b.color === 'gray');
      if (grayEntry) {
        grayEntry.count += untrackedCount;
      } else {
        byColor.unshift({ color: 'gray', label: 'Not Knocked', count: untrackedCount });
      }
    }

    return {
      territoryId,
      totalProperties: props.length,
      knocked,
      notKnocked: props.length - knocked,
      appointmentsSet,
      dncApproved,
      dncPending,
      existingCustomers,
      coveragePercent: props.length > 0 ? Math.round((knocked / props.length) * 100) : 0,
      byColor,
    };
  }

  // ─── Scrub Calls ──────────────────────────────────────────────────────────
  getScrubCallsByAppointment(appointmentId: number) {
    return db.select().from(schema.scrubCalls)
      .where(eq(schema.scrubCalls.appointmentId, appointmentId))
      .orderBy(desc(schema.scrubCalls.completedAt))
      .all();
  }
  getLatestScrubCall(appointmentId: number) {
    return db.select().from(schema.scrubCalls)
      .where(eq(schema.scrubCalls.appointmentId, appointmentId))
      .orderBy(desc(schema.scrubCalls.completedAt))
      .get();
  }
  createScrubCall(data: schema.InsertScrubCall) {
    const call = db.insert(schema.scrubCalls).values(data).returning().get();
    // If approved, update appointment status
    if (data.result === 'approved') {
      db.update(schema.estimateAppointments)
        .set({ status: 'pending_confirmation' })
        .where(eq(schema.estimateAppointments.id, data.appointmentId))
        .run();
    } else if (data.result === 'failed') {
      db.update(schema.estimateAppointments)
        .set({ status: 'scrub_failed' })
        .where(eq(schema.estimateAppointments.id, data.appointmentId))
        .run();
    }
    return call;
  }

  // ─── Confirmation Calls ───────────────────────────────────────────────────
  getConfirmationCallsByAppointment(appointmentId: number) {
    return db.select().from(schema.confirmationCalls)
      .where(eq(schema.confirmationCalls.appointmentId, appointmentId))
      .orderBy(desc(schema.confirmationCalls.completedAt))
      .all();
  }
  getLatestConfirmationCall(appointmentId: number) {
    return db.select().from(schema.confirmationCalls)
      .where(eq(schema.confirmationCalls.appointmentId, appointmentId))
      .orderBy(desc(schema.confirmationCalls.completedAt))
      .get();
  }
  createConfirmationCall(data: schema.InsertConfirmationCall) {
    // Compute within_24_hours_flag
    const appt = this.getEstimateAppointmentById(data.appointmentId);
    let within24 = 0;
    let hoursBeforeAppt: number | null = null;
    if (appt?.preferredDate) {
      const apptTime = new Date(`${appt.preferredDate}T${
        appt.preferredTime === 'morning' ? '09:00' :
        appt.preferredTime === 'afternoon' ? '13:00' :
        appt.preferredTime === 'evening' ? '18:00' : '12:00'
      }:00`);
      const callTime = new Date(data.completedAt || new Date().toISOString());
      hoursBeforeAppt = (apptTime.getTime() - callTime.getTime()) / 3600000;
      within24 = (hoursBeforeAppt > 0 && hoursBeforeAppt <= 24) ? 1 : 0;
    }
    const record = db.insert(schema.confirmationCalls).values({
      ...data,
      within24HoursFlag: within24,
      hoursBeforeAppointment: hoursBeforeAppt ?? undefined,
    }).returning().get();
    // If confirmed, update appointment status
    if (data.result === 'confirmed') {
      db.update(schema.estimateAppointments)
        .set({ status: 'confirmed' })
        .where(eq(schema.estimateAppointments.id, data.appointmentId))
        .run();
    } else if (data.result === 'cancelled') {
      db.update(schema.estimateAppointments)
        .set({ status: 'cancelled' })
        .where(eq(schema.estimateAppointments.id, data.appointmentId))
        .run();
    }
    return record;
  }

  getScrubQueue() {
    // Appointments with status 'pending' that have no scrub call yet
    const appts = db.select().from(schema.estimateAppointments).all();
    const pendingAppts = appts.filter(a => a.status === 'pending');
    return pendingAppts.map(a => {
      const prop = a.propertyId ? db.select().from(schema.properties).where(eq(schema.properties.id, a.propertyId)).get() : null;
      const rep = db.select().from(schema.users).where(eq(schema.users.id, a.repId)).get();
      const scrubs = this.getScrubCallsByAppointment(a.id);
      return { ...a, property: prop, rep, scrubAttempts: scrubs.length, lastScrubResult: scrubs[0]?.result };
    });
  }

  getAppointmentsNeedingConfirmation() {
    const appts = db.select().from(schema.estimateAppointments).all();
    const needsConfirmation = appts.filter(a => a.status === 'pending_confirmation');
    const now = new Date();
    return needsConfirmation.map(a => {
      const prop = a.propertyId ? db.select().from(schema.properties).where(eq(schema.properties.id, a.propertyId)).get() : null;
      const confirmCalls = this.getConfirmationCallsByAppointment(a.id);
      const scrubCall = this.getLatestScrubCall(a.id);
      // Compute hours until appointment
      let hoursUntil: number | null = null;
      let isExpiring = false;
      if (a.preferredDate) {
        const apptTime = new Date(`${a.preferredDate}T${
          a.preferredTime === 'morning' ? '09:00' :
          a.preferredTime === 'afternoon' ? '13:00' :
          a.preferredTime === 'evening' ? '18:00' : '12:00'
        }:00`);
        hoursUntil = (apptTime.getTime() - now.getTime()) / 3600000;
        isExpiring = hoursUntil > 0 && hoursUntil <= 26; // approaching 24hr window
      }
      return {
        ...a,
        property: prop,
        scrubCall,
        confirmAttempts: confirmCalls.length,
        lastConfirmResult: confirmCalls[0]?.result,
        hoursUntilAppointment: hoursUntil,
        isExpiring,
        isOverdue: hoursUntil !== null && hoursUntil < 0,
      };
    }).sort((a, b) => (a.hoursUntilAppointment ?? 999) - (b.hoursUntilAppointment ?? 999));
  }

  canAdvanceToScrubApproved(appointmentId: number) {
    const scrub = this.getLatestScrubCall(appointmentId);
    if (!scrub) return { allowed: false, reason: 'No scrub call record exists for this appointment' };
    if (scrub.result !== 'approved') return { allowed: false, reason: `Latest scrub result is '${scrub.result}', not approved` };
    return { allowed: true };
  }

  canAdvanceToConfirmed(appointmentId: number) {
    const scrub = this.getLatestScrubCall(appointmentId);
    if (!scrub || scrub.result !== 'approved') {
      return { allowed: false, reason: 'Scrub call must be approved before confirmation' };
    }
    const confirmation = this.getLatestConfirmationCall(appointmentId);
    if (!confirmation) return { allowed: false, reason: 'No confirmation call record exists' };
    if (confirmation.result !== 'confirmed') {
      return { allowed: false, reason: `Latest confirmation result is '${confirmation.result}', not confirmed` };
    }
    if (!confirmation.within24HoursFlag) {
      return { allowed: false, reason: 'Confirmation call was not within the required 24-hour window. Manager override required.' };
    }
    return { allowed: true };
  }

  getCallCenterMetrics(agentId?: number) {
    const results = db.select().from(schema.callCenterMetrics).orderBy(desc(schema.callCenterMetrics.date)).all();
    if (agentId !== undefined) return results.filter(m => m.agentId === agentId);
    return results;
  }

  getCallCenterSummary(): CallCenterSummary {
    const scrubQueue = this.getScrubQueue().length;
    const confirmQueue = this.getAppointmentsNeedingConfirmation();
    const metrics = this.getCallCenterMetrics();
    const today = new Date().toISOString().slice(0, 10);
    const todayMetrics = metrics.filter(m => m.date === today);
    const recentMetrics = metrics.slice(0, 20);
    const totalScrubs = recentMetrics.reduce((s, m) => s + m.scrubsCompleted, 0);
    const approvedScrubs = recentMetrics.reduce((s, m) => s + m.scrubsApproved, 0);
    const totalConfirm = recentMetrics.reduce((s, m) => s + m.confirmationsCompleted, 0);
    const successConfirm = recentMetrics.reduce((s, m) => s + m.confirmationsSuccess, 0);
    const agentCount = new Set(recentMetrics.map(m => m.agentId)).size;
    const totalOutbound = recentMetrics.reduce((s, m) => s + m.outboundCalls, 0);
    return {
      scrubQueue,
      confirmationQueue: confirmQueue.length,
      confirmedToday: todayMetrics.reduce((s, m) => s + m.confirmationsSuccess, 0),
      noContactQueue: confirmQueue.filter((a: any) => a.lastConfirmResult === 'no_contact' || !a.lastConfirmResult).length,
      scrubPassRate: totalScrubs > 0 ? Math.round((approvedScrubs / totalScrubs) * 100) : 0,
      confirmationRate: totalConfirm > 0 ? Math.round((successConfirm / totalConfirm) * 100) : 0,
      avgOutboundPerAgent: agentCount > 0 ? Math.round(totalOutbound / agentCount / Math.max(1, recentMetrics.length / agentCount)) : 0,
      appointmentsAt24HourWindow: confirmQueue.filter((a: any) => a.isExpiring).length,
    };
  }
}

export const storage = new Storage();
