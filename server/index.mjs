import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db, hashPassword, seedDatabase, verifyPassword } from "./db.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, "..", "dist");
const API_PORT = Number(process.env.API_PORT || process.env.PORT_API || 4000);

const ACTIVE_DELIVERY_STATUSES = new Set(["Assigned", "In Transit", "Delayed · Rain"]);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

// In-memory demo password reset codes keyed by email
const resetCodes = new Map();

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(body);
}

function sendError(res, status, message, details = null) {
  sendJson(res, status, { error: message, ...(details ? { details } : {}) });
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 1024 * 1024) {
      throw new Error("Request body too large");
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function addMinutesToTime(hhmm, mins) {
  const [hStr, mStr] = String(hhmm || "14:00").split(":");
  const total = (Number(hStr) || 14) * 60 + (Number(mStr) || 0) + Number(mins || 0);
  const wrapped = ((total % 1440) + 1440) % 1440;
  const h = String(Math.floor(wrapped / 60)).padStart(2, "0");
  const m = String(wrapped % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function normalizeIndianPhone(input) {
  const digits = String(input || "").replace(/\D/g, "");
  let ten = digits;
  if (digits.length === 12 && digits.startsWith("91")) {
    ten = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    ten = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(ten)) return null;
  return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
}

function isValidRegistration(reg) {
  return /^[A-Z]{2}-\d{2}-[A-Z]{1,2}-\d{4}$/.test(String(reg || "").trim().toUpperCase());
}

function getSetting(key, fallback = "") {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? row.value : fallback;
}

function getAllSettings() {
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  return obj;
}

function addNotification(tone, title, message) {
  db.prepare(
    "INSERT INTO notifications (tone, title, message, read, created_at) VALUES (?, ?, ?, 0, ?)",
  ).run(tone, title, message, new Date().toISOString());
}

function getActiveRainDelay() {
  const alerts = db.prepare("SELECT * FROM weather_alerts WHERE active = 1").all();
  const krAlert = alerts.find((a) => a.corridor.toLowerCase().includes("kr puram"));
  const maxDelay = alerts.reduce((acc, a) => Math.max(acc, a.delay_minutes), 0);
  return {
    alerts,
    outerDelayMin: krAlert ? krAlert.delay_minutes : maxDelay > 0 ? Math.min(maxDelay, 10) : 0,
    oldDelayMin: 0,
  };
}

function computeRouteOptionsForDelivery(delivery) {
  const { outerDelayMin } = getActiveRainDelay();
  const baseDist = Number(delivery?.distance_km || 31.2);
  const outerDist = delivery?.route_key === "old" ? Number((baseDist - 4.6).toFixed(1)) : baseDist;
  const oldDist = Number((outerDist + 4.6).toFixed(1));
  const outerBaseMin = delivery?.route_key === "old" ? Math.max(25, (delivery?.base_travel_min || 76) - 18) : (delivery?.base_travel_min || 58);
  const oldBaseMin = outerBaseMin + 18;
  const dep = delivery?.departure_time || "14:00";

  return {
    outer: {
      key: "outer",
      name: "Outer Ring Road",
      distance_km: outerDist,
      base_travel_min: outerBaseMin,
      rain_delay_min: outerDelayMin,
      total_travel_min: outerBaseMin + outerDelayMin,
      base_eta: addMinutesToTime(dep, outerBaseMin),
      eta: addMinutesToTime(dep, outerBaseMin + outerDelayMin),
      weather_exposure: outerDelayMin > 0 ? "Higher · Heavy rain at KR Puram" : "Moderate · Clear corridor",
      exposure_level: outerDelayMin > 0 ? "Higher" : "Lower",
    },
    old: {
      key: "old",
      name: "Old Madras Road",
      distance_km: oldDist,
      base_travel_min: oldBaseMin,
      rain_delay_min: 0,
      total_travel_min: oldBaseMin,
      base_eta: addMinutesToTime(dep, oldBaseMin),
      eta: addMinutesToTime(dep, oldBaseMin),
      weather_exposure: "Lower · Avoids affected segment",
      exposure_level: "Lower",
    },
  };
}

function syncResourceAvailability() {
  const activeDriverRows = db
    .prepare(
      "SELECT DISTINCT driver_id FROM deliveries WHERE driver_id IS NOT NULL AND status IN ('Assigned', 'In Transit', 'Delayed · Rain')",
    )
    .all();
  const activeDriverIds = new Set(activeDriverRows.map((r) => r.driver_id));

  const drivers = db.prepare("SELECT id, availability FROM drivers").all();
  for (const d of drivers) {
    if (activeDriverIds.has(d.id) && d.availability !== "On delivery") {
      db.prepare("UPDATE drivers SET availability = 'On delivery' WHERE id = ?").run(d.id);
    } else if (!activeDriverIds.has(d.id) && d.availability === "On delivery") {
      db.prepare("UPDATE drivers SET availability = 'Available' WHERE id = ?").run(d.id);
    }
  }

  const activeVehicleRows = db
    .prepare(
      "SELECT DISTINCT vehicle_id FROM deliveries WHERE vehicle_id IS NOT NULL AND status IN ('Assigned', 'In Transit', 'Delayed · Rain')",
    )
    .all();
  const activeVehicleIds = new Set(activeVehicleRows.map((r) => r.vehicle_id));

  const vehicles = db.prepare("SELECT id, availability FROM vehicles").all();
  for (const v of vehicles) {
    if (v.availability === "Maintenance") continue;
    if (activeVehicleIds.has(v.id) && v.availability !== "On delivery") {
      db.prepare("UPDATE vehicles SET availability = 'On delivery' WHERE id = ?").run(v.id);
    } else if (!activeVehicleIds.has(v.id) && v.availability === "On delivery") {
      db.prepare("UPDATE vehicles SET availability = 'Available' WHERE id = ?").run(v.id);
    }
  }
}

function listDeliveries({ status, q } = {}) {
  let sql = `
    SELECT
      d.*,
      dr.full_name AS driver_name,
      dr.contact_number AS driver_contact,
      v.registration AS vehicle_registration,
      v.vehicle_type AS vehicle_type,
      v.capacity_kg AS vehicle_capacity_kg
    FROM deliveries d
    LEFT JOIN drivers dr ON dr.id = d.driver_id
    LEFT JOIN vehicles v ON v.id = d.vehicle_id
    WHERE 1=1
  `;
  const params = [];
  if (status && status !== "All") {
    sql += " AND d.status = ?";
    params.push(status);
  }
  if (q) {
    sql +=
      " AND (LOWER(d.id) LIKE ? OR LOWER(d.customer) LIKE ? OR LOWER(d.destination) LIKE ? OR LOWER(COALESCE(dr.full_name,'')) LIKE ? OR LOWER(COALESCE(v.registration,'')) LIKE ?)";
    const like = `%${q.toLowerCase()}%`;
    params.push(like, like, like, like, like);
  }
  sql += " ORDER BY d.id DESC";
  return db.prepare(sql).all(...params);
}

function getDeliveryById(id) {
  return db
    .prepare(
      `SELECT
        d.*,
        dr.full_name AS driver_name,
        dr.contact_number AS driver_contact,
        v.registration AS vehicle_registration,
        v.vehicle_type AS vehicle_type,
        v.capacity_kg AS vehicle_capacity_kg
      FROM deliveries d
      LEFT JOIN drivers dr ON dr.id = d.driver_id
      LEFT JOIN vehicles v ON v.id = d.vehicle_id
      WHERE d.id = ?`,
    )
    .get(id);
}

function getAuthSession(req) {
  const authHeader = req.headers.authorization || "";
  let token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token && req.headers.cookie) {
    const match = req.headers.cookie.match(/(?:^|;\s*)sl_token=([^;]+)/);
    if (match) token = decodeURIComponent(match[1]);
  }
  if (!token) return null;

  const row = db
    .prepare(
      `SELECT s.token, s.expires_at, u.id, u.name, u.email, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token);

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  return {
    token: row.token,
    user: { id: row.id, name: row.name, email: row.email, role: row.role },
  };
}

function requireAuth(req, res) {
  const session = getAuthSession(req);
  if (!session) {
    sendError(res, 401, "Authentication required. Please sign in.");
    return null;
  }
  return session;
}

function buildOverview() {
  const vehicles = db.prepare("SELECT * FROM vehicles").all();
  const drivers = db.prepare("SELECT * FROM drivers").all();
  const deliveries = listDeliveries();
  const activeAlerts = db.prepare("SELECT * FROM weather_alerts WHERE active = 1").all();
  const dailyStats = db.prepare("SELECT * FROM daily_stats ORDER BY date ASC").all();
  const unreadNotifs = db.prepare("SELECT COUNT(*) as c FROM notifications WHERE read = 0").get().c;

  const totalVehicles = vehicles.length;
  const onRoadVehicles = vehicles.filter((v) => v.availability === "On delivery").length;
  const readyVehicles = vehicles.filter((v) => v.availability === "Available").length;
  const maintenanceVehicles = vehicles.filter((v) => v.availability === "Maintenance").length;

  const activeDeliveries = deliveries.filter((d) => ACTIVE_DELIVERY_STATUSES.has(d.status));
  const attentionDeliveries = activeDeliveries.filter(
    (d) => d.status === "Delayed · Rain" || d.rain_delay_min > 0,
  );
  const availableDrivers = drivers.filter((d) => d.availability === "Available").length;
  const assignedDriver = deliveries.find((d) => d.id === "SL-1048")?.driver_name || "Arjun Mehta";

  // Historical baseline + live today deliveries
  const histTotal = dailyStats.slice(0, -1).reduce((s, r) => s + r.total_deliveries, 0);
  const histOnTime = dailyStats.slice(0, -1).reduce((s, r) => s + r.on_time_deliveries, 0);
  const todayBase = dailyStats[dailyStats.length - 1] || { total_deliveries: 160, on_time_deliveries: 155 };
  const liveCount = deliveries.length;
  const liveOnTime = deliveries.filter((d) => d.on_time === 1 && d.status !== "Delayed · Rain").length;
  const totalCombined = histTotal + todayBase.total_deliveries + liveCount;
  const onTimeCombined = histOnTime + todayBase.on_time_deliveries + liveOnTime;
  const onTimeRate = totalCombined > 0 ? Number(((onTimeCombined / totalCombined) * 100).toFixed(1)) : 94.2;

  const weeklyTrend = dailyStats.map((row, idx) => {
    if (idx === dailyStats.length - 1) {
      const t = row.total_deliveries + liveCount;
      const o = row.on_time_deliveries + liveOnTime;
      return { day: row.day_label, date: row.date, percent: Math.round((o / t) * 100) };
    }
    return {
      day: row.day_label,
      date: row.date,
      percent: Math.round((row.on_time_deliveries / row.total_deliveries) * 100),
    };
  });

  return {
    metrics: {
      totalVehicles,
      onRoadVehicles,
      readyVehicles,
      maintenanceVehicles,
      activeDeliveriesCount: activeDeliveries.length,
      attentionCount: attentionDeliveries.length,
      availableDrivers,
      totalDrivers: drivers.length,
      featuredDriverNote: `${assignedDriver} is on SL-1048`,
      onTimeRate,
    },
    activeAlerts,
    activeAlertsCount: activeAlerts.length,
    unreadNotificationsCount: unreadNotifs,
    deliveries,
    weeklyTrend,
    settings: getAllSettings(),
  };
}

function buildTrackingPayload(delivery) {
  const routeKey = delivery.route_key || "outer";
  const checkpoints =
    routeKey === "old"
      ? [
          { name: delivery.pickup_hub, threshold: 0, time: delivery.departure_time },
          { name: "Hebbal Interchange", threshold: 28, time: addMinutesToTime(delivery.departure_time, 18) },
          { name: "Old Madras Road", threshold: 62, time: addMinutesToTime(delivery.departure_time, 42) },
          { name: delivery.destination, threshold: 100, time: delivery.eta },
        ]
      : [
          { name: delivery.pickup_hub, threshold: 0, time: delivery.departure_time },
          { name: "Hebbal", threshold: 30, time: addMinutesToTime(delivery.departure_time, 19) },
          { name: "KR Puram", threshold: 60, time: addMinutesToTime(delivery.departure_time, 42) },
          { name: delivery.destination, threshold: 100, time: delivery.eta },
        ];

  return {
    id: delivery.id,
    customer: delivery.customer,
    pickup_hub: delivery.pickup_hub,
    destination: delivery.destination,
    status: delivery.status,
    driver_name: delivery.driver_name || "Unassigned",
    driver_contact: delivery.driver_contact || "—",
    vehicle_registration: delivery.vehicle_registration || "Unassigned",
    vehicle_type: delivery.vehicle_type || "—",
    route_key: delivery.route_key,
    route_name: delivery.route_name,
    distance_km: delivery.distance_km,
    departure_time: delivery.departure_time,
    eta: delivery.eta,
    base_eta: delivery.base_eta,
    rain_delay_min: delivery.rain_delay_min,
    weather_exposure: delivery.weather_exposure,
    progress_pct: delivery.progress_pct,
    current_corridor: delivery.current_corridor,
    speed_kmh: delivery.speed_kmh,
    tracking_online: Boolean(delivery.tracking_online),
    notes: delivery.notes,
    updated_at: delivery.updated_at,
    checkpoints: checkpoints.map((cp) => ({
      ...cp,
      reached: delivery.progress_pct >= cp.threshold,
    })),
  };
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method || "GET";

  // Health
  if (pathname === "/api/health" && method === "GET") {
    return sendJson(res, 200, { ok: true, timestamp: new Date().toISOString() });
  }

  // Auth: Login
  if (pathname === "/api/auth/login" && method === "POST") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const rememberMe = Boolean(body.rememberMe);

    if (!email || !password) {
      return sendError(res, 400, "Email and password are required.");
    }

    const user = db.prepare("SELECT * FROM users WHERE LOWER(email) = ?").get(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return sendError(res, 401, "Email or password doesn’t match.");
    }

    const token = crypto.randomBytes(32).toString("hex");
    const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    db.prepare(
      "INSERT INTO sessions (token, user_id, remember_me, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
    ).run(token, user.id, rememberMe ? 1 : 0, expiresAt, new Date().toISOString());

    const maxAge = Math.floor(ttlMs / 1000);
    return sendJson(
      res,
      200,
      {
        token,
        rememberMe,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
      },
      {
        "Set-Cookie": `sl_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${rememberMe ? `; Max-Age=${maxAge}` : ""}`,
      },
    );
  }

  // Auth: Logout
  if (pathname === "/api/auth/logout" && method === "POST") {
    const session = getAuthSession(req);
    if (session) {
      db.prepare("DELETE FROM sessions WHERE token = ?").run(session.token);
    }
    return sendJson(
      res,
      200,
      { ok: true },
      { "Set-Cookie": "sl_token=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax" },
    );
  }

  // Auth: Me
  if (pathname === "/api/auth/me" && method === "GET") {
    const session = requireAuth(req, res);
    if (!session) return;
    return sendJson(res, 200, { user: session.user });
  }

  // Auth: Forgot password
  if (pathname === "/api/auth/forgot-password" && method === "POST") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    if (!email) return sendError(res, 400, "Please enter your work email.");
    const user = db.prepare("SELECT id, email, name FROM users WHERE LOWER(email) = ?").get(email);
    if (!user) {
      return sendError(res, 404, "No workspace account matches that email.");
    }
    const code = `SL-${Math.floor(1000 + Math.random() * 9000)}`;
    resetCodes.set(email, { code, expiresAt: Date.now() + 10 * 60 * 1000 });
    return sendJson(res, 200, {
      ok: true,
      email: user.email,
      demoCode: code,
      message: `Verification code generated for ${user.email}.`,
    });
  }

  // Auth: Reset password
  if (pathname === "/api/auth/reset-password" && method === "POST") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const code = String(body.code || "").trim().toUpperCase();
    const newPassword = String(body.newPassword || "");

    const entry = resetCodes.get(email);
    if (!entry || entry.code !== code || entry.expiresAt < Date.now()) {
      return sendError(res, 400, "Invalid or expired verification code.");
    }
    if (newPassword.length < 6) {
      return sendError(res, 400, "New password must be at least 6 characters.");
    }

    db.prepare("UPDATE users SET password_hash = ? WHERE LOWER(email) = ?").run(
      hashPassword(newPassword),
      email,
    );
    resetCodes.delete(email);
    return sendJson(res, 200, { ok: true, message: "Password updated. You can now sign in." });
  }

  // Public customer tracking lookup (also accessible when signed in)
  const trackingMatch = pathname.match(/^\/api\/tracking\/([^/]+)$/);
  if (trackingMatch && method === "GET") {
    const id = decodeURIComponent(trackingMatch[1]).trim().toUpperCase();
    const delivery = getDeliveryById(id);
    if (!delivery) {
      return sendError(res, 404, `No shipment found with tracking ID ${id}.`);
    }
    return sendJson(res, 200, { tracking: buildTrackingPayload(delivery) });
  }

  const trackingRetryMatch = pathname.match(/^\/api\/tracking\/([^/]+)\/retry$/);
  if (trackingRetryMatch && method === "POST") {
    const id = decodeURIComponent(trackingRetryMatch[1]).trim().toUpperCase();
    const delivery = getDeliveryById(id);
    if (!delivery) return sendError(res, 404, `Tracking ID ${id} not found.`);
    db.prepare("UPDATE deliveries SET tracking_online = 1, updated_at = ? WHERE id = ?").run(
      new Date().toISOString(),
      id,
    );
    return sendJson(res, 200, { tracking: buildTrackingPayload(getDeliveryById(id)) });
  }

  const trackingToggleMatch = pathname.match(/^\/api\/tracking\/([^/]+)\/toggle-signal$/);
  if (trackingToggleMatch && method === "POST") {
    const id = decodeURIComponent(trackingToggleMatch[1]).trim().toUpperCase();
    const delivery = getDeliveryById(id);
    if (!delivery) return sendError(res, 404, `Tracking ID ${id} not found.`);
    const nextOnline = delivery.tracking_online ? 0 : 1;
    db.prepare("UPDATE deliveries SET tracking_online = ?, updated_at = ? WHERE id = ?").run(
      nextOnline,
      new Date().toISOString(),
      id,
    );
    return sendJson(res, 200, { tracking: buildTrackingPayload(getDeliveryById(id)) });
  }

  const trackingTickMatch = pathname.match(/^\/api\/tracking\/([^/]+)\/tick$/);
  if (trackingTickMatch && method === "POST") {
    const id = decodeURIComponent(trackingTickMatch[1]).trim().toUpperCase();
    const delivery = getDeliveryById(id);
    if (!delivery) return sendError(res, 404, `Tracking ID ${id} not found.`);
    if (!delivery.tracking_online || delivery.status === "Delivered" || delivery.status === "Cancelled") {
      return sendJson(res, 200, { tracking: buildTrackingPayload(delivery) });
    }
    const nextProgress = Math.min(100, delivery.progress_pct + 4);
    let nextStatus = delivery.status;
    let nextSpeed = delivery.speed_kmh || 32;
    let corridor = delivery.current_corridor;

    if (nextProgress >= 100) {
      nextStatus = "Delivered";
      nextSpeed = 0;
      corridor = delivery.destination.split("/").pop()?.trim() || "Destination";
    } else if (nextProgress >= 60) {
      corridor = delivery.route_key === "old" ? "Old Madras Road" : "KR Puram";
    } else if (nextProgress >= 28) {
      corridor = "Hebbal";
    }

    db.prepare(
      "UPDATE deliveries SET progress_pct = ?, status = ?, speed_kmh = ?, current_corridor = ?, updated_at = ? WHERE id = ?",
    ).run(nextProgress, nextStatus, nextSpeed, corridor, new Date().toISOString(), id);

    if (nextStatus === "Delivered") {
      syncResourceAvailability();
      addNotification("success", `${id} delivered`, `${delivery.customer} shipment arrived at ${delivery.destination}.`);
    }

    return sendJson(res, 200, { tracking: buildTrackingPayload(getDeliveryById(id)) });
  }

  const trackingSupportMatch = pathname.match(/^\/api\/tracking\/([^/]+)\/support$/);
  if (trackingSupportMatch && method === "POST") {
    const id = decodeURIComponent(trackingSupportMatch[1]).trim().toUpperCase();
    const body = await readBody(req);
    const senderName = String(body.senderName || "Customer").trim();
    const message = String(body.message || "").trim();
    if (!message) return sendError(res, 400, "Please enter a message for dispatch support.");

    const now = new Date().toISOString();
    const info = db
      .prepare(
        "INSERT INTO support_tickets (tracking_id, sender_name, message, status, created_at) VALUES (?, ?, ?, 'Open', ?)",
      )
      .run(id, senderName, message, now);
    addNotification("info", `Support message · ${id}`, `${senderName}: ${message}`);
    return sendJson(res, 201, {
      ticket: db.prepare("SELECT * FROM support_tickets WHERE id = ?").get(info.lastInsertRowid),
    });
  }

  // All remaining routes require authentication
  const session = requireAuth(req, res);
  if (!session) return;

  // Profile update
  if (pathname === "/api/auth/profile" && method === "PATCH") {
    const body = await readBody(req);
    const name = String(body.name || "").trim();
    const role = String(body.role || "").trim();
    const newPassword = body.newPassword ? String(body.newPassword) : "";

    if (!name) return sendError(res, 400, "Name cannot be empty.");
    db.prepare("UPDATE users SET name = ?, role = ? WHERE id = ?").run(
      name,
      role || session.user.role,
      session.user.id,
    );
    if (newPassword) {
      if (newPassword.length < 6) {
        return sendError(res, 400, "Password must be at least 6 characters.");
      }
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
        hashPassword(newPassword),
        session.user.id,
      );
    }
    const updated = db
      .prepare("SELECT id, name, email, role FROM users WHERE id = ?")
      .get(session.user.id);
    return sendJson(res, 200, { user: updated });
  }

  // Overview
  if (pathname === "/api/overview" && method === "GET") {
    return sendJson(res, 200, buildOverview());
  }

  // Deliveries collection
  if (pathname === "/api/deliveries" && method === "GET") {
    const status = urlObj.searchParams.get("status") || "All";
    const q = urlObj.searchParams.get("q") || "";
    return sendJson(res, 200, { deliveries: listDeliveries({ status, q }) });
  }

  if (pathname === "/api/deliveries" && method === "POST") {
    const body = await readBody(req);
    const customer = String(body.customer || "").trim();
    const pickupHub = String(body.pickup_hub || getSetting("dispatchHub", "Peenya Distribution Hub")).trim();
    const destination = String(body.destination || "").trim();
    const driverId = body.driver_id ? Number(body.driver_id) : null;
    const vehicleId = body.vehicle_id ? Number(body.vehicle_id) : null;
    const weightKg = Number(body.weight_kg || 500);
    const routeKey = body.route_key === "old" ? "old" : "outer";
    const departureTime = String(body.departure_time || "14:30").trim();
    const notes = String(body.notes || "").trim();

    if (!customer || !destination) {
      return sendError(res, 400, "Customer and destination are required.");
    }
    if (!Number.isFinite(weightKg) || weightKg <= 0) {
      return sendError(res, 400, "Cargo weight must be greater than 0 kg.");
    }
    if (vehicleId) {
      const vehicle = db.prepare("SELECT * FROM vehicles WHERE id = ?").get(vehicleId);
      if (!vehicle) return sendError(res, 404, "Selected vehicle not found.");
      if (vehicle.availability === "Maintenance") {
        return sendError(res, 409, `Vehicle ${vehicle.registration} is in maintenance.`);
      }
      if (weightKg > vehicle.capacity_kg) {
        return sendError(
          res,
          400,
          `Cargo (${weightKg} kg) exceeds ${vehicle.registration} capacity (${vehicle.capacity_kg} kg).`,
        );
      }
    }
    if (driverId) {
      const driver = db.prepare("SELECT * FROM drivers WHERE id = ?").get(driverId);
      if (!driver) return sendError(res, 404, "Selected driver not found.");
      if (driver.availability === "Off duty") {
        return sendError(res, 409, `Driver ${driver.full_name} is currently off duty.`);
      }
    }

    const existingIds = db.prepare("SELECT id FROM deliveries").all().map((r) => {
      const num = Number(String(r.id).replace(/\D/g, ""));
      return Number.isFinite(num) ? num : 1048;
    });
    const nextNum = (existingIds.length ? Math.max(...existingIds) : 1048) + 1;
    const id = `SL-${nextNum}`;

    const routeOpts = computeRouteOptionsForDelivery({
      distance_km: routeKey === "old" ? 35.8 : 31.2,
      base_travel_min: routeKey === "old" ? 76 : 58,
      departure_time: departureTime,
      route_key: routeKey,
    })[routeKey];

    const initialStatus = body.status || (driverId && vehicleId ? "Assigned" : "Assigned");
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO deliveries (
        id, customer, pickup_hub, destination, driver_id, vehicle_id, status, weight_kg,
        route_key, route_name, distance_km, base_travel_min, rain_delay_min, total_travel_min,
        departure_time, eta, base_eta, weather_exposure, progress_pct, current_corridor, speed_kmh,
        tracking_online, notes, delivery_date, on_time, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, '2026-10-10', 1, ?)`,
    ).run(
      id,
      customer,
      pickupHub,
      destination,
      driverId,
      vehicleId,
      initialStatus,
      weightKg,
      routeKey,
      routeOpts.name,
      routeOpts.distance_km,
      routeOpts.base_travel_min,
      routeOpts.rain_delay_min,
      routeOpts.total_travel_min,
      departureTime,
      routeOpts.eta,
      routeOpts.base_eta,
      routeOpts.exposure_level,
      initialStatus === "In Transit" ? 15 : 0,
      pickupHub.split(" ")[0],
      initialStatus === "In Transit" ? 32 : 0,
      notes,
      now,
    );

    syncResourceAvailability();
    addNotification("info", `New delivery ${id} created`, `${customer} → ${destination} via ${routeOpts.name}.`);
    return sendJson(res, 201, { delivery: getDeliveryById(id) });
  }

  // Delivery route options
  const routeOptsMatch = pathname.match(/^\/api\/deliveries\/([^/]+)\/route-options$/);
  if (routeOptsMatch && method === "GET") {
    const id = decodeURIComponent(routeOptsMatch[1]).toUpperCase();
    const delivery = getDeliveryById(id);
    if (!delivery) return sendError(res, 404, `Delivery ${id} not found.`);
    return sendJson(res, 200, {
      delivery,
      options: computeRouteOptionsForDelivery(delivery),
    });
  }

  // Delivery reroute
  const rerouteMatch = pathname.match(/^\/api\/deliveries\/([^/]+)\/reroute$/);
  if (rerouteMatch && method === "POST") {
    const id = decodeURIComponent(rerouteMatch[1]).toUpperCase();
    const delivery = getDeliveryById(id);
    if (!delivery) return sendError(res, 404, `Delivery ${id} not found.`);

    const body = await readBody(req);
    const routeKey = body.route_key === "outer" ? "outer" : "old";
    const opts = computeRouteOptionsForDelivery(delivery)[routeKey];
    const nextStatus =
      routeKey === "old" && delivery.status === "Delayed · Rain" ? "In Transit" : delivery.status;

    db.prepare(
      `UPDATE deliveries SET
        route_key = ?, route_name = ?, distance_km = ?, base_travel_min = ?,
        rain_delay_min = ?, total_travel_min = ?, eta = ?, base_eta = ?,
        weather_exposure = ?, status = ?, current_corridor = ?, updated_at = ?
      WHERE id = ?`,
    ).run(
      routeKey,
      opts.name,
      opts.distance_km,
      opts.base_travel_min,
      opts.rain_delay_min,
      opts.total_travel_min,
      opts.eta,
      opts.base_eta,
      opts.exposure_level,
      nextStatus,
      routeKey === "old" ? "Old Madras Road" : "KR Puram",
      new Date().toISOString(),
      id,
    );

    const updated = getDeliveryById(id);
    addNotification(
      "success",
      `Reroute applied · ${id}`,
      `${updated.driver_name || "Driver"} and ${updated.customer} notified of ${opts.name} (ETA ${opts.eta}).`,
    );
    return sendJson(res, 200, { delivery: updated, appliedRoute: opts });
  }

  // Single delivery GET / PATCH / DELETE
  const deliveryMatch = pathname.match(/^\/api\/deliveries\/([^/]+)$/);
  if (deliveryMatch) {
    const id = decodeURIComponent(deliveryMatch[1]).toUpperCase();
    const existing = getDeliveryById(id);
    if (!existing) return sendError(res, 404, `Delivery ${id} not found.`);

    if (method === "GET") {
      return sendJson(res, 200, { delivery: existing });
    }

    if (method === "PATCH") {
      const body = await readBody(req);
      const nextStatus = body.status ?? existing.status;
      const nextDriverId = body.driver_id !== undefined ? (body.driver_id ? Number(body.driver_id) : null) : existing.driver_id;
      const nextVehicleId = body.vehicle_id !== undefined ? (body.vehicle_id ? Number(body.vehicle_id) : null) : existing.vehicle_id;
      const nextEta = body.eta ?? existing.eta;
      const nextNotes = body.notes ?? existing.notes;
      let nextProgress = body.progress_pct !== undefined ? Number(body.progress_pct) : existing.progress_pct;
      let nextSpeed = existing.speed_kmh;

      if (nextStatus === "Delivered") {
        nextProgress = 100;
        nextSpeed = 0;
      } else if (nextStatus === "Cancelled") {
        nextSpeed = 0;
      } else if (nextStatus === "In Transit" && nextProgress === 0) {
        nextProgress = 25;
        nextSpeed = 34;
      }

      db.prepare(
        `UPDATE deliveries SET
          status = ?, driver_id = ?, vehicle_id = ?, eta = ?, notes = ?,
          progress_pct = ?, speed_kmh = ?, updated_at = ?
        WHERE id = ?`,
      ).run(
        nextStatus,
        nextDriverId,
        nextVehicleId,
        nextEta,
        nextNotes,
        nextProgress,
        nextSpeed,
        new Date().toISOString(),
        id,
      );

      syncResourceAvailability();
      if (nextStatus !== existing.status) {
        addNotification(
          nextStatus === "Delivered" ? "success" : nextStatus === "Delayed · Rain" ? "warning" : "info",
          `${id} status → ${nextStatus}`,
          `${existing.customer} (${existing.destination}) updated.`,
        );
      }
      return sendJson(res, 200, { delivery: getDeliveryById(id) });
    }

    if (method === "DELETE") {
      if (ACTIVE_DELIVERY_STATUSES.has(existing.status)) {
        return sendError(
          res,
          409,
          `Delivery ${id} is active (${existing.status}). Mark it Delivered or Cancelled before removing.`,
        );
      }
      db.prepare("DELETE FROM deliveries WHERE id = ?").run(id);
      syncResourceAvailability();
      return sendJson(res, 200, { ok: true });
    }
  }

  // Vehicles
  if (pathname === "/api/vehicles" && method === "GET") {
    const rows = db
      .prepare(
        `SELECT v.*, d.full_name AS assigned_driver_name,
          (SELECT id FROM deliveries del WHERE del.vehicle_id = v.id AND del.status IN ('Assigned','In Transit','Delayed · Rain') LIMIT 1) AS active_delivery_id
         FROM vehicles v
         LEFT JOIN drivers d ON d.id = v.assigned_driver_id
         ORDER BY v.id DESC`,
      )
      .all();
    return sendJson(res, 200, { vehicles: rows });
  }

  if (pathname === "/api/vehicles" && method === "POST") {
    const body = await readBody(req);
    const registration = String(body.registration || "").trim().toUpperCase();
    const vehicleType = String(body.vehicle_type || "").trim();
    const capacityKg = Number(body.capacity_kg);
    const availability = String(body.availability || "Available").trim();
    const serviceDueDate = String(body.service_due_date || "2026-12-31").trim();
    const assignedDriverId = body.assigned_driver_id ? Number(body.assigned_driver_id) : null;

    if (!isValidRegistration(registration)) {
      return sendError(res, 400, "Use full registration format (e.g. KA-01-MH-2048).");
    }
    if (!vehicleType) {
      return sendError(res, 400, "Vehicle type is required.");
    }
    if (!Number.isFinite(capacityKg) || capacityKg <= 0) {
      return sendError(res, 400, "Capacity (kg) must be greater than 0.");
    }

    try {
      const info = db
        .prepare(
          `INSERT INTO vehicles (registration, vehicle_type, capacity_kg, availability, service_due_date, assigned_driver_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          registration,
          vehicleType,
          Math.round(capacityKg),
          availability,
          serviceDueDate,
          assignedDriverId,
          new Date().toISOString(),
        );
      const vehicle = db.prepare("SELECT * FROM vehicles WHERE id = ?").get(info.lastInsertRowid);
      addNotification("success", `Vehicle added · ${registration}`, `${vehicleType} (${capacityKg} kg) added to fleet.`);
      return sendJson(res, 201, { vehicle });
    } catch (err) {
      if (String(err.message).includes("UNIQUE")) {
        return sendError(res, 409, `Vehicle ${registration} already exists.`);
      }
      throw err;
    }
  }

  const vehicleMatch = pathname.match(/^\/api\/vehicles\/(\d+)$/);
  if (vehicleMatch) {
    const id = Number(vehicleMatch[1]);
    const existing = db.prepare("SELECT * FROM vehicles WHERE id = ?").get(id);
    if (!existing) return sendError(res, 404, "Vehicle not found.");

    const activeDel = db
      .prepare(
        "SELECT id FROM deliveries WHERE vehicle_id = ? AND status IN ('Assigned','In Transit','Delayed · Rain') LIMIT 1",
      )
      .get(id);

    if (method === "PATCH") {
      const body = await readBody(req);
      const registration = String(body.registration ?? existing.registration).trim().toUpperCase();
      const vehicleType = String(body.vehicle_type ?? existing.vehicle_type).trim();
      const capacityKg = Number(body.capacity_kg ?? existing.capacity_kg);
      const availability = String(body.availability ?? existing.availability).trim();
      const serviceDueDate = String(body.service_due_date ?? existing.service_due_date).trim();
      const assignedDriverId =
        body.assigned_driver_id !== undefined
          ? body.assigned_driver_id
            ? Number(body.assigned_driver_id)
            : null
          : existing.assigned_driver_id;

      if (!isValidRegistration(registration)) {
        return sendError(res, 400, "Use full registration format (e.g. KA-01-MH-2048).");
      }
      if (!Number.isFinite(capacityKg) || capacityKg <= 0) {
        return sendError(res, 400, "Capacity (kg) must be greater than 0.");
      }
      if (activeDel && availability !== "On delivery") {
        return sendError(
          res,
          409,
          `Vehicle ${existing.registration} is locked while assigned to active delivery ${activeDel.id}.`,
        );
      }

      try {
        db.prepare(
          `UPDATE vehicles SET registration = ?, vehicle_type = ?, capacity_kg = ?, availability = ?, service_due_date = ?, assigned_driver_id = ? WHERE id = ?`,
        ).run(registration, vehicleType, Math.round(capacityKg), availability, serviceDueDate, assignedDriverId, id);
        return sendJson(res, 200, { vehicle: db.prepare("SELECT * FROM vehicles WHERE id = ?").get(id) });
      } catch (err) {
        if (String(err.message).includes("UNIQUE")) {
          return sendError(res, 409, `Registration ${registration} is already used by another vehicle.`);
        }
        throw err;
      }
    }

    if (method === "DELETE") {
      if (activeDel || existing.availability === "On delivery") {
        return sendError(
          res,
          409,
          `Cannot remove ${existing.registration} while it is locked on active delivery ${activeDel?.id || ""}.`,
        );
      }
      db.prepare("DELETE FROM vehicles WHERE id = ?").run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  // Drivers
  if (pathname === "/api/drivers" && method === "GET") {
    const rows = db
      .prepare(
        `SELECT d.*,
          (SELECT id FROM deliveries del WHERE del.driver_id = d.id AND del.status IN ('Assigned','In Transit','Delayed · Rain') LIMIT 1) AS active_delivery_id
         FROM drivers d
         ORDER BY d.id DESC`,
      )
      .all();
    return sendJson(res, 200, { drivers: rows });
  }

  if (pathname === "/api/drivers" && method === "POST") {
    const body = await readBody(req);
    const fullName = String(body.full_name || "").trim();
    const normalizedPhone = normalizeIndianPhone(body.contact_number);
    const licenseNumber = String(body.license_number || "").trim().toUpperCase();
    const licenseClass = String(body.license_class || "LCV").trim().toUpperCase();
    const licenseExpiry = String(body.license_expiry || "").trim();
    const availability = String(body.availability || "Available").trim();

    if (!fullName) return sendError(res, 400, "Full name is required.");
    if (!normalizedPhone) {
      return sendError(res, 400, "Enter a valid 10-digit Indian mobile number.");
    }
    if (!licenseNumber || licenseNumber.length < 5) {
      return sendError(res, 400, "Enter a valid license number.");
    }
    if (!licenseExpiry) {
      return sendError(res, 400, "License expiry date is required.");
    }

    try {
      const info = db
        .prepare(
          `INSERT INTO drivers (full_name, contact_number, license_number, license_class, license_expiry, availability, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          fullName,
          normalizedPhone,
          licenseNumber,
          licenseClass,
          licenseExpiry,
          availability,
          new Date().toISOString(),
        );
      const driver = db.prepare("SELECT * FROM drivers WHERE id = ?").get(info.lastInsertRowid);
      addNotification("success", `Driver added · ${fullName}`, `License ${licenseNumber} (${licenseClass}) registered.`);
      return sendJson(res, 201, { driver });
    } catch (err) {
      if (String(err.message).includes("UNIQUE")) {
        return sendError(res, 409, `License number ${licenseNumber} is already registered.`);
      }
      throw err;
    }
  }

  const driverMatch = pathname.match(/^\/api\/drivers\/(\d+)$/);
  if (driverMatch) {
    const id = Number(driverMatch[1]);
    const existing = db.prepare("SELECT * FROM drivers WHERE id = ?").get(id);
    if (!existing) return sendError(res, 404, "Driver not found.");

    const activeDel = db
      .prepare(
        "SELECT id FROM deliveries WHERE driver_id = ? AND status IN ('Assigned','In Transit','Delayed · Rain') LIMIT 1",
      )
      .get(id);

    if (method === "PATCH") {
      const body = await readBody(req);
      const fullName = String(body.full_name ?? existing.full_name).trim();
      const normalizedPhone = normalizeIndianPhone(body.contact_number ?? existing.contact_number);
      const licenseNumber = String(body.license_number ?? existing.license_number).trim().toUpperCase();
      const licenseClass = String(body.license_class ?? existing.license_class).trim().toUpperCase();
      const licenseExpiry = String(body.license_expiry ?? existing.license_expiry).trim();
      const availability = String(body.availability ?? existing.availability).trim();

      if (!fullName) return sendError(res, 400, "Full name is required.");
      if (!normalizedPhone) return sendError(res, 400, "Enter a valid 10-digit Indian mobile number.");
      if (activeDel && availability !== "On delivery") {
        return sendError(
          res,
          409,
          `${existing.full_name} is locked while assigned to active delivery ${activeDel.id}.`,
        );
      }

      try {
        db.prepare(
          `UPDATE drivers SET full_name = ?, contact_number = ?, license_number = ?, license_class = ?, license_expiry = ?, availability = ? WHERE id = ?`,
        ).run(fullName, normalizedPhone, licenseNumber, licenseClass, licenseExpiry, availability, id);
        return sendJson(res, 200, { driver: db.prepare("SELECT * FROM drivers WHERE id = ?").get(id) });
      } catch (err) {
        if (String(err.message).includes("UNIQUE")) {
          return sendError(res, 409, `License number ${licenseNumber} is already registered.`);
        }
        throw err;
      }
    }

    if (method === "DELETE") {
      if (activeDel || existing.availability === "On delivery") {
        return sendError(
          res,
          409,
          `Cannot remove ${existing.full_name} while assigned to active delivery ${activeDel?.id || ""}.`,
        );
      }
      db.prepare("DELETE FROM drivers WHERE id = ?").run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  // Weather alerts
  if (pathname === "/api/weather" && method === "GET") {
    const alerts = db.prepare("SELECT * FROM weather_alerts ORDER BY active DESC, id DESC").all();
    return sendJson(res, 200, {
      alerts,
      activeCount: alerts.filter((a) => a.active === 1).length,
      fallbackMode: getSetting("weatherFallbackMode", "false") === "true",
    });
  }

  if (pathname === "/api/weather/refresh" && method === "POST") {
    db.prepare("UPDATE settings SET value = 'false' WHERE key = 'weatherFallbackMode'").run();
    const alerts = db.prepare("SELECT * FROM weather_alerts ORDER BY active DESC, id DESC").all();
    return sendJson(res, 200, {
      refreshedAt: new Date().toISOString(),
      alerts,
      activeCount: alerts.filter((a) => a.active === 1).length,
    });
  }

  if (pathname === "/api/weather" && method === "POST") {
    const body = await readBody(req);
    const title = String(body.title || "").trim();
    const corridor = String(body.corridor || "").trim();
    const severity = String(body.severity || "Medium").trim();
    const description = String(body.description || "Weather advisory reported along corridor.").trim();
    const validUntil = String(body.valid_until || "18:00 IST").trim();
    const delayMinutes = Math.max(0, Number(body.delay_minutes || 10));

    if (!title || !corridor) return sendError(res, 400, "Title and corridor are required.");
    const info = db
      .prepare(
        `INSERT INTO weather_alerts (title, corridor, severity, description, valid_until, delay_minutes, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      )
      .run(title, corridor, severity, description, validUntil, delayMinutes, new Date().toISOString());

    addNotification("warning", `Weather alert: ${title}`, `${corridor} · +${delayMinutes} min expected until ${validUntil}.`);
    return sendJson(res, 201, {
      alert: db.prepare("SELECT * FROM weather_alerts WHERE id = ?").get(info.lastInsertRowid),
    });
  }

  const weatherMatch = pathname.match(/^\/api\/weather\/(\d+)$/);
  if (weatherMatch && method === "PATCH") {
    const id = Number(weatherMatch[1]);
    const existing = db.prepare("SELECT * FROM weather_alerts WHERE id = ?").get(id);
    if (!existing) return sendError(res, 404, "Weather alert not found.");
    const body = await readBody(req);
    const nextActive = body.active !== undefined ? (body.active ? 1 : 0) : existing.active ? 0 : 1;
    db.prepare("UPDATE weather_alerts SET active = ? WHERE id = ?").run(nextActive, id);

    // Sync rain delay on Outer Ring Road deliveries when KR Puram alert toggles
    const { outerDelayMin } = getActiveRainDelay();
    const outerDeliveries = db
      .prepare("SELECT * FROM deliveries WHERE route_key = 'outer' AND status IN ('Assigned','In Transit','Delayed · Rain')")
      .all();
    for (const del of outerDeliveries) {
      const nextEta = addMinutesToTime(del.departure_time, del.base_travel_min + outerDelayMin);
      const nextStatus =
        outerDelayMin === 0 && del.status === "Delayed · Rain" ? "In Transit" : del.status;
      db.prepare(
        "UPDATE deliveries SET rain_delay_min = ?, total_travel_min = ?, eta = ?, status = ?, weather_exposure = ? WHERE id = ?",
      ).run(
        outerDelayMin,
        del.base_travel_min + outerDelayMin,
        nextEta,
        nextStatus,
        outerDelayMin > 0 ? "Higher" : "Lower",
        del.id,
      );
    }

    return sendJson(res, 200, {
      alert: db.prepare("SELECT * FROM weather_alerts WHERE id = ?").get(id),
    });
  }

  // Reports
  if (pathname === "/api/reports/summary" && method === "GET") {
    const statusFilter = urlObj.searchParams.get("status") || "All";
    const from = urlObj.searchParams.get("from") || "2026-09-11";
    const to = urlObj.searchParams.get("to") || "2026-10-10";

    const deliveries = listDeliveries({ status: statusFilter });
    const dailyStats = db.prepare("SELECT * FROM daily_stats").all();
    const historicalRows = dailyStats.reduce((sum, r) => sum + r.total_deliveries, 0);
    const multiplier = statusFilter === "All" ? 1 : statusFilter === "Delivered" ? 0.88 : 0.12;
    const totalRows = Math.round(historicalRows * multiplier) + deliveries.length;
    const onTimeCount = deliveries.filter((d) => d.on_time === 1).length;

    return sendJson(res, 200, {
      period: { from, to },
      statusFilter,
      totalRows,
      liveRowsCount: deliveries.length,
      onTimeSampleCount: onTimeCount,
      rows: deliveries,
    });
  }

  if (pathname === "/api/reports/export" && method === "GET") {
    const statusFilter = urlObj.searchParams.get("status") || "All";
    const from = urlObj.searchParams.get("from") || "2026-09-11";
    const to = urlObj.searchParams.get("to") || "2026-10-10";
    const format = urlObj.searchParams.get("format") === "json" ? "json" : "csv";
    const deliveries = listDeliveries({ status: statusFilter });

    const filename = `smart-logistics_${from}_${to}.${format}`;
    addNotification("info", "Report exported", `${filename} generated (${deliveries.length} live records).`);

    if (format === "json") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      });
      return res.end(JSON.stringify({ period: { from, to }, statusFilter, records: deliveries }, null, 2));
    }

    const headers = [
      "ID",
      "Customer",
      "Pickup Hub",
      "Destination",
      "Driver",
      "Vehicle",
      "Route",
      "Distance (km)",
      "Status",
      "Departure",
      "ETA",
      "Date",
    ];
    const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const lines = [
      headers.join(","),
      ...deliveries.map((d) =>
        [
          d.id,
          d.customer,
          d.pickup_hub,
          d.destination,
          d.driver_name || "Unassigned",
          d.vehicle_registration || "Unassigned",
          d.route_name,
          d.distance_km,
          d.status,
          d.departure_time,
          d.eta,
          d.delivery_date,
        ]
          .map(escapeCsv)
          .join(","),
      ),
    ];

    res.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    });
    return res.end(lines.join("\n"));
  }

  // Notifications
  if (pathname === "/api/notifications" && method === "GET") {
    const notifications = db
      .prepare("SELECT * FROM notifications ORDER BY id DESC LIMIT 30")
      .all();
    return sendJson(res, 200, {
      notifications,
      unreadCount: notifications.filter((n) => n.read === 0).length,
    });
  }

  if (pathname === "/api/notifications/read-all" && method === "POST") {
    db.prepare("UPDATE notifications SET read = 1").run();
    return sendJson(res, 200, { ok: true });
  }

  const notifMatch = pathname.match(/^\/api\/notifications\/(\d+)\/read$/);
  if (notifMatch && method === "PATCH") {
    db.prepare("UPDATE notifications SET read = 1 WHERE id = ?").run(Number(notifMatch[1]));
    return sendJson(res, 200, { ok: true });
  }

  // Support tickets
  if (pathname === "/api/support-tickets" && method === "GET") {
    const tickets = db.prepare("SELECT * FROM support_tickets ORDER BY id DESC").all();
    return sendJson(res, 200, { tickets });
  }

  // Settings
  if (pathname === "/api/settings" && method === "GET") {
    return sendJson(res, 200, { settings: getAllSettings() });
  }

  if (pathname === "/api/settings" && method === "PATCH") {
    const body = await readBody(req);
    const allowed = [
      "workspaceName",
      "dispatchHub",
      "defaultRouteStrategy",
      "rainDelayThresholdMin",
      "telemetryIntervalSec",
      "autoNotifyCustomers",
      "mapFallbackMode",
      "weatherFallbackMode",
    ];
    const upsert = db.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    );
    for (const key of allowed) {
      if (body[key] !== undefined) {
        upsert.run(key, String(body[key]));
      }
    }
    return sendJson(res, 200, { settings: getAllSettings() });
  }

  // System reset demo data
  if (pathname === "/api/system/reset" && method === "POST") {
    seedDatabase({ force: true });
    return sendJson(res, 200, { ok: true, overview: buildOverview() });
  }

  return sendError(res, 404, `API endpoint not found: ${method} ${pathname}`);
}

function serveStatic(req, res, urlObj) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Smart Logistics API server running. Start Vite dev server or run npm run build.");
  }

  let relPath = decodeURIComponent(urlObj.pathname);
  if (relPath === "/") relPath = "/index.html";
  const filePath = path.join(DIST_DIR, relPath);

  if (filePath.startsWith(DIST_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    return fs.createReadStream(filePath).pipe(res);
  }

  const indexHtml = path.join(DIST_DIR, "index.html");
  if (fs.existsSync(indexHtml)) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return fs.createReadStream(indexHtml).pipe(res);
  }
  res.writeHead(404);
  res.end("Not found");
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (urlObj.pathname.startsWith("/api/")) {
      await handleApi(req, res, urlObj);
      return;
    }
    serveStatic(req, res, urlObj);
  } catch (err) {
    console.error("Server error:", err);
    if (!res.headersSent) {
      sendError(res, 500, err instanceof Error ? err.message : "Internal server error");
    }
  }
});

server.listen(API_PORT, "0.0.0.0", () => {
  console.log(`[smart-logistics-api] listening on http://127.0.0.1:${API_PORT}`);
});
