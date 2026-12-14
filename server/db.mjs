import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "smart-logistics.db");

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const parts = String(stored).split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, originalHash] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHash, "hex");
  if (derived.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derived, originalBuf);
}

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL DEFAULT 'Fleet manager',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      remember_me INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      contact_number TEXT NOT NULL,
      license_number TEXT NOT NULL UNIQUE,
      license_class TEXT NOT NULL,
      license_expiry TEXT NOT NULL,
      availability TEXT NOT NULL DEFAULT 'Available',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration TEXT NOT NULL UNIQUE,
      vehicle_type TEXT NOT NULL,
      capacity_kg INTEGER NOT NULL,
      availability TEXT NOT NULL DEFAULT 'Available',
      service_due_date TEXT NOT NULL,
      assigned_driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id TEXT PRIMARY KEY,
      customer TEXT NOT NULL,
      pickup_hub TEXT NOT NULL,
      destination TEXT NOT NULL,
      driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL,
      vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE SET NULL,
      status TEXT NOT NULL,
      weight_kg INTEGER NOT NULL DEFAULT 450,
      route_key TEXT NOT NULL DEFAULT 'outer',
      route_name TEXT NOT NULL,
      distance_km REAL NOT NULL,
      base_travel_min INTEGER NOT NULL,
      rain_delay_min INTEGER NOT NULL DEFAULT 0,
      total_travel_min INTEGER NOT NULL,
      departure_time TEXT NOT NULL DEFAULT '14:00',
      eta TEXT NOT NULL,
      base_eta TEXT NOT NULL,
      weather_exposure TEXT NOT NULL DEFAULT 'Moderate',
      progress_pct INTEGER NOT NULL DEFAULT 0,
      current_corridor TEXT NOT NULL DEFAULT 'Peenya',
      speed_kmh INTEGER NOT NULL DEFAULT 0,
      tracking_online INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      delivery_date TEXT NOT NULL,
      on_time INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weather_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      corridor TEXT NOT NULL,
      severity TEXT NOT NULL,
      description TEXT NOT NULL,
      valid_until TEXT NOT NULL,
      delay_minutes INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tone TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tracking_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_stats (
      date TEXT PRIMARY KEY,
      day_label TEXT NOT NULL,
      total_deliveries INTEGER NOT NULL,
      on_time_deliveries INTEGER NOT NULL
    );
  `);
}

export function seedDatabase({ force = false } = {}) {
  const userCount = db.prepare("SELECT COUNT(*) as count FROM users").get().count;
  if (userCount > 0 && !force) return;

  if (force) {
    db.exec(`
      DELETE FROM notifications;
      DELETE FROM support_tickets;
      DELETE FROM weather_alerts;
      DELETE FROM deliveries;
      DELETE FROM vehicles;
      DELETE FROM drivers;
      DELETE FROM daily_stats;
      DELETE FROM settings;
    `);
  }

  const now = new Date().toISOString();

  if (userCount === 0) {
    db.prepare(
      "INSERT INTO users (name, email, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
    ).run(
      "Neha Kapoor",
      "neha.kapoor@smartlogistics.demo",
      "Fleet manager",
      hashPassword("smartlogistics"),
      now,
    );
  }

  const insertDriver = db.prepare(
    `INSERT INTO drivers (full_name, contact_number, license_number, license_class, license_expiry, availability, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const driversSeed = [
    ["Arjun Mehta", "+91 98765 20480", "KA-LCV-2048", "LCV", "2028-12-31", "On delivery"],
    ["Kavya Rao", "+91 98450 11820", "KA-LCV-1182", "LCV", "2028-08-15", "On delivery"],
    ["Imran Khan", "+91 99001 73210", "KA-MCV-7321", "MCV", "2029-03-22", "On delivery"],
    ["Riya Nair", "+91 97412 90440", "KA-LCV-9044", "LCV", "2027-11-30", "Available"],
    ["Vikram Shetty", "+91 98802 44190", "KA-MCV-4419", "MCV", "2028-06-18", "On delivery"],
    ["Deepa Menon", "+91 96115 33920", "KA-LCV-3392", "LCV", "2029-01-10", "Available"],
    ["Sana Iyer", "+91 98765 66210", "KA-LCV-6621", "LCV", "2027-10-01", "Available"],
    ["Karthik Gowda", "+91 99860 55412", "KA-HCV-5541", "HCV", "2028-09-05", "Available"],
  ];
  for (const row of driversSeed) {
    insertDriver.run(...row, now);
  }

  const getDriverId = (name) =>
    db.prepare("SELECT id FROM drivers WHERE full_name = ?").get(name)?.id ?? null;

  const insertVehicle = db.prepare(
    `INSERT INTO vehicles (registration, vehicle_type, capacity_kg, availability, service_due_date, assigned_driver_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const vehiclesSeed = [
    ["KA-01-MH-2048", "Light commercial van", 1200, "On delivery", "2026-11-20", getDriverId("Arjun Mehta")],
    ["KA-03-MG-1182", "Refrigerated van", 1500, "On delivery", "2026-12-05", getDriverId("Kavya Rao")],
    ["KA-05-MN-7321", "Medium box truck", 3500, "On delivery", "2026-11-12", getDriverId("Imran Khan")],
    ["KA-02-MK-9044", "Light commercial van", 1200, "Available", "2027-01-15", getDriverId("Riya Nair")],
    ["KA-04-ML-4419", "Electric cargo van", 1000, "On delivery", "2026-12-18", getDriverId("Vikram Shetty")],
    ["KA-01-MP-6621", "Light commercial van", 1400, "Available", "2027-02-01", getDriverId("Sana Iyer")],
    ["KA-05-MQ-5541", "Heavy flatbed truck", 6000, "Available", "2026-11-28", getDriverId("Karthik Gowda")],
    ["KA-03-MR-3109", "Refrigerated van", 1500, "Maintenance", "2026-10-14", null],
    ["KA-02-MS-7780", "Medium box truck", 3200, "Maintenance", "2026-10-12", null],
    ["KA-04-MT-8892", "Electric cargo van", 1100, "Available", "2027-03-10", getDriverId("Deepa Menon")],
  ];
  for (const row of vehiclesSeed) {
    insertVehicle.run(...row, now);
  }

  const getVehicleId = (reg) =>
    db.prepare("SELECT id FROM vehicles WHERE registration = ?").get(reg)?.id ?? null;

  const insertDelivery = db.prepare(
    `INSERT INTO deliveries (
      id, customer, pickup_hub, destination, driver_id, vehicle_id, status, weight_kg,
      route_key, route_name, distance_km, base_travel_min, rain_delay_min, total_travel_min,
      departure_time, eta, base_eta, weather_exposure, progress_pct, current_corridor, speed_kmh,
      tracking_online, notes, delivery_date, on_time, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const deliveriesSeed = [
    [
      "SL-1048",
      "Aster Retail",
      "Peenya Distribution Hub",
      "Aster Retail / Whitefield",
      getDriverId("Arjun Mehta"),
      getVehicleId("KA-01-MH-2048"),
      "In Transit",
      820,
      "outer",
      "Outer Ring Road",
      31.2,
      58,
      12,
      70,
      "14:00",
      "15:10",
      "14:58",
      "Higher",
      62,
      "KR Puram",
      34,
      1,
      "Fragile retail stock. Priority dock unloading at Whitefield.",
      "2026-10-10",
      1,
    ],
    [
      "SL-1047",
      "Nandi Foods",
      "Yeshwanthpur Hub",
      "Nandi Foods / Indiranagar",
      getDriverId("Kavya Rao"),
      getVehicleId("KA-03-MG-1182"),
      "Assigned",
      940,
      "outer",
      "Outer Ring Road",
      22.4,
      48,
      5,
      53,
      "14:27",
      "15:20",
      "15:15",
      "Moderate",
      12,
      "Hebbal",
      28,
      1,
      "Chilled dairy crates at 4°C.",
      "2026-10-10",
      1,
    ],
    [
      "SL-1046",
      "Lotus Pharma",
      "Peenya Distribution Hub",
      "Lotus Pharma / Electronic City",
      getDriverId("Imran Khan"),
      getVehicleId("KA-05-MN-7321"),
      "Delayed · Rain",
      2100,
      "outer",
      "Outer Ring Road",
      38.5,
      68,
      18,
      86,
      "14:09",
      "15:35",
      "15:17",
      "Higher",
      48,
      "Silk Board Junction",
      18,
      1,
      "Temperature-controlled medical supplies.",
      "2026-10-10",
      0,
    ],
    [
      "SL-1045",
      "Urban Essentials",
      "Hebbal Hub",
      "Urban Essentials / Koramangala",
      getDriverId("Riya Nair"),
      getVehicleId("KA-02-MK-9044"),
      "Delivered",
      650,
      "old",
      "Old Madras Road",
      19.8,
      46,
      0,
      46,
      "13:32",
      "14:18",
      "14:18",
      "Lower",
      100,
      "Koramangala",
      0,
      1,
      "Signed by receiving supervisor.",
      "2026-10-10",
      1,
    ],
    [
      "SL-1044",
      "Kaveri Fresh",
      "Peenya Distribution Hub",
      "Kaveri Fresh / Marathahalli",
      getDriverId("Vikram Shetty"),
      getVehicleId("KA-04-ML-4419"),
      "In Transit",
      710,
      "old",
      "Old Madras Road",
      27.4,
      56,
      0,
      56,
      "13:55",
      "14:51",
      "14:51",
      "Lower",
      74,
      "Old Madras Road",
      41,
      1,
      "Produce crates.",
      "2026-10-10",
      1,
    ],
    [
      "SL-1043",
      "Metro Electronics",
      "Whitefield Depot",
      "Metro Electronics / MG Road",
      getDriverId("Deepa Menon"),
      getVehicleId("KA-04-MT-8892"),
      "Delivered",
      540,
      "old",
      "Old Madras Road",
      17.2,
      42,
      0,
      42,
      "12:40",
      "13:22",
      "13:25",
      "Lower",
      100,
      "MG Road",
      0,
      1,
      "Delivered ahead of window.",
      "2026-10-10",
      1,
    ],
    [
      "SL-1042",
      "Deccan Medicals",
      "Yeshwanthpur Hub",
      "Deccan Medicals / Yelahanka",
      getDriverId("Sana Iyer"),
      getVehicleId("KA-01-MP-6621"),
      "Delivered",
      480,
      "outer",
      "Outer Ring Road",
      16.5,
      35,
      4,
      39,
      "11:30",
      "12:09",
      "12:05",
      "Moderate",
      100,
      "Yelahanka",
      0,
      1,
      "Completed before noon showers.",
      "2026-10-10",
      1,
    ],
    [
      "SL-1041",
      "Apex Hardware",
      "Peenya Distribution Hub",
      "Apex Hardware / Bommasandra",
      getDriverId("Karthik Gowda"),
      getVehicleId("KA-05-MQ-5541"),
      "Delivered",
      4200,
      "outer",
      "Outer Ring Road",
      41.0,
      78,
      0,
      78,
      "09:15",
      "10:33",
      "10:35",
      "Lower",
      100,
      "Bommasandra",
      0,
      1,
      "Palletized industrial fasteners.",
      "2026-10-10",
      1,
    ],
  ];

  for (const row of deliveriesSeed) {
    insertDelivery.run(...row, now);
  }

  const insertAlert = db.prepare(
    `INSERT INTO weather_alerts (title, corridor, severity, description, valid_until, delay_minutes, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insertAlert.run(
    "Heavy rain · KR Puram corridor",
    "KR Puram / Outer Ring Road",
    "High",
    "Heavy downpour reducing visibility and slowing eastbound traffic near KR Puram until 16:00 IST.",
    "16:00 IST",
    12,
    1,
    now,
  );
  insertAlert.run(
    "Waterlogging near Silk Board Junction",
    "Silk Board / Electronic City",
    "Medium",
    "Standing water on service lane adds 15–18 min delay for south corridor freight.",
    "17:00 IST",
    15,
    1,
    now,
  );
  insertAlert.run(
    "Moderate shower along Hebbal Flyover",
    "Hebbal",
    "Low",
    "Intermittent showers causing minor ramp congestion; +6 min expected.",
    "15:30 IST",
    6,
    1,
    now,
  );

  const insertNotification = db.prepare(
    `INSERT INTO notifications (tone, title, message, read, created_at) VALUES (?, ?, ?, ?, ?)`,
  );
  insertNotification.run(
    "warning",
    "Weather advisory: KR Puram",
    "Heavy rain until 16:00 IST. SL-1048 ETA revised to 15:10 (+12 min). Alternative Old Madras Road available.",
    0,
    now,
  );
  insertNotification.run(
    "warning",
    "SL-1046 delayed at Silk Board",
    "Imran Khan (KA-05-MN-7321) reports 18 min rain congestion delay.",
    0,
    now,
  );
  insertNotification.run(
    "success",
    "SL-1045 delivered on time",
    "Urban Essentials received order at Koramangala (14:18 IST).",
    1,
    now,
  );

  const insertStat = db.prepare(
    `INSERT INTO daily_stats (date, day_label, total_deliveries, on_time_deliveries) VALUES (?, ?, ?, ?)`,
  );
  const statsSeed = [
    ["2026-10-04", "Sun", 142, 129],
    ["2026-10-05", "Mon", 184, 173],
    ["2026-10-06", "Tue", 176, 164],
    ["2026-10-07", "Wed", 192, 184],
    ["2026-10-08", "Thu", 188, 179],
    ["2026-10-09", "Fri", 198, 186],
    ["2026-10-10", "Sat", 160, 155],
  ];
  for (const row of statsSeed) {
    insertStat.run(...row);
  }

  const insertSetting = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)");
  const settingsSeed = [
    ["workspaceName", "Bengaluru Operations"],
    ["dispatchHub", "Peenya Distribution Hub"],
    ["defaultRouteStrategy", "balanced"],
    ["rainDelayThresholdMin", "10"],
    ["telemetryIntervalSec", "5"],
    ["autoNotifyCustomers", "true"],
    ["mapFallbackMode", "false"],
    ["weatherFallbackMode", "false"],
  ];
  for (const [k, v] of settingsSeed) {
    insertSetting.run(k, v);
  }
}

initSchema();
seedDatabase();
