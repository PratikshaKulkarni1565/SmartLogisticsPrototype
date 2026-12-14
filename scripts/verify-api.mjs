import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const TEST_PORT = 4123;
const BASE = `http://127.0.0.1:${TEST_PORT}`;

const server = spawn(process.execPath, [path.join(rootDir, "server", "index.mjs")], {
  cwd: rootDir,
  env: { ...process.env, API_PORT: String(TEST_PORT) },
  stdio: ["ignore", "pipe", "pipe"],
});

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("API server did not become ready in time");
}

async function req(urlPath, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, data: json };
}

try {
  await waitForServer();
  console.log("1. Health check OK");

  // Unauthenticated access should return 401
  const unauth = await req("/api/overview");
  assert.equal(unauth.status, 401);

  // Bad login should return 401
  const badLogin = await req("/api/auth/login", {
    method: "POST",
    body: { email: "neha.kapoor@smartlogistics.demo", password: "wrong" },
  });
  assert.equal(badLogin.status, 401);

  // Valid login
  const login = await req("/api/auth/login", {
    method: "POST",
    body: {
      email: "neha.kapoor@smartlogistics.demo",
      password: "smartlogistics",
      rememberMe: true,
    },
  });
  assert.equal(login.status, 200);
  const token = login.data.token;
  assert.ok(token);
  assert.equal(login.data.user.email, "neha.kapoor@smartlogistics.demo");
  console.log("2. Auth login & guard OK");

  // Forgot & reset password flow (then restore original password)
  const forgot = await req("/api/auth/forgot-password", {
    method: "POST",
    body: { email: "neha.kapoor@smartlogistics.demo" },
  });
  assert.equal(forgot.status, 200);
  assert.ok(forgot.data.demoCode);

  const reset = await req("/api/auth/reset-password", {
    method: "POST",
    body: {
      email: "neha.kapoor@smartlogistics.demo",
      code: forgot.data.demoCode,
      newPassword: "smartlogistics",
    },
  });
  assert.equal(reset.status, 200);
  console.log("3. Forgot/reset password flow OK");

  // Overview
  const ov = await req("/api/overview", { token });
  assert.equal(ov.status, 200);
  assert.ok(ov.data.metrics.totalVehicles >= 10);
  assert.ok(ov.data.deliveries.length >= 8);
  assert.equal(ov.data.activeAlertsCount, 3);
  console.log("4. Overview KPIs OK");

  // Vehicles validation + CRUD + active lock guard
  const badVeh = await req("/api/vehicles", {
    method: "POST",
    token,
    body: { registration: "KA-01", vehicle_type: "Van", capacity_kg: 0 },
  });
  assert.equal(badVeh.status, 400);

  const addVeh = await req("/api/vehicles", {
    method: "POST",
    token,
    body: {
      registration: "KA-01-XY-9999",
      vehicle_type: "Light commercial van",
      capacity_kg: 1250,
      availability: "Available",
      service_due_date: "2027-01-10",
    },
  });
  assert.equal(addVeh.status, 201);
  const vehId = addVeh.data.vehicle.id;

  const patchVeh = await req(`/api/vehicles/${vehId}`, {
    method: "PATCH",
    token,
    body: { capacity_kg: 1400 },
  });
  assert.equal(patchVeh.status, 200);
  assert.equal(patchVeh.data.vehicle.capacity_kg, 1400);

  // Try deleting locked vehicle KA-01-MH-2048 (on SL-1048)
  const vehiclesList = await req("/api/vehicles", { token });
  const lockedVeh = vehiclesList.data.vehicles.find((v) => v.registration === "KA-01-MH-2048");
  const delLockedVeh = await req(`/api/vehicles/${lockedVeh.id}`, { method: "DELETE", token });
  assert.equal(delLockedVeh.status, 409);

  // Delete newly created unlocked vehicle
  const delVeh = await req(`/api/vehicles/${vehId}`, { method: "DELETE", token });
  assert.equal(delVeh.status, 200);
  console.log("5. Vehicles CRUD + validation + lock protection OK");

  // Drivers validation + CRUD
  const badDrv = await req("/api/drivers", {
    method: "POST",
    token,
    body: {
      full_name: "Test Driver",
      contact_number: "12345",
      license_number: "KA-LCV-0000",
      license_class: "LCV",
      license_expiry: "2028-12-31",
    },
  });
  assert.equal(badDrv.status, 400);

  const addDrv = await req("/api/drivers", {
    method: "POST",
    token,
    body: {
      full_name: "Test Driver",
      contact_number: "9876543210",
      license_number: "KA-LCV-9876",
      license_class: "LCV",
      license_expiry: "2028-12-31",
    },
  });
  assert.equal(addDrv.status, 201);
  assert.equal(addDrv.data.driver.contact_number, "+91 98765 43210");
  const drvId = addDrv.data.driver.id;

  const delDrv = await req(`/api/drivers/${drvId}`, { method: "DELETE", token });
  assert.equal(delDrv.status, 200);
  console.log("6. Drivers CRUD + phone normalization OK");

  // Deliveries create + status update + reroute + delete
  const newDel = await req("/api/deliveries", {
    method: "POST",
    token,
    body: {
      customer: "Acme Logistics Test",
      pickup_hub: "Peenya Distribution Hub",
      destination: "Acme / Whitefield",
      weight_kg: 500,
      route_key: "outer",
      departure_time: "15:00",
    },
  });
  assert.equal(newDel.status, 201);
  const delId = newDel.data.delivery.id;

  const routeOpts = await req(`/api/deliveries/${delId}/route-options`, { token });
  assert.equal(routeOpts.status, 200);
  assert.equal(routeOpts.data.options.old.name, "Old Madras Road");

  const reroute = await req(`/api/deliveries/${delId}/reroute`, {
    method: "POST",
    token,
    body: { route_key: "old" },
  });
  assert.equal(reroute.status, 200);
  assert.equal(reroute.data.delivery.route_key, "old");

  const markDone = await req(`/api/deliveries/${delId}`, {
    method: "PATCH",
    token,
    body: { status: "Delivered" },
  });
  assert.equal(markDone.status, 200);
  assert.equal(markDone.data.delivery.progress_pct, 100);

  const removeDel = await req(`/api/deliveries/${delId}`, { method: "DELETE", token });
  assert.equal(removeDel.status, 200);
  console.log("7. Deliveries CRUD + route options + reroute OK");

  // Tracking + signal toggle + retry + tick + support ticket
  const trk = await req("/api/tracking/SL-1048");
  assert.equal(trk.status, 200);
  assert.equal(trk.data.tracking.tracking_online, true);

  const toggleOff = await req("/api/tracking/SL-1048/toggle-signal", { method: "POST" });
  assert.equal(toggleOff.data.tracking.tracking_online, false);

  const retryOn = await req("/api/tracking/SL-1048/retry", { method: "POST" });
  assert.equal(retryOn.data.tracking.tracking_online, true);

  const tick = await req("/api/tracking/SL-1048/tick", { method: "POST" });
  assert.ok(tick.data.tracking.progress_pct >= 62);

  const support = await req("/api/tracking/SL-1048/support", {
    method: "POST",
    body: { senderName: "QA Check", message: "Dock 4 ready" },
  });
  assert.equal(support.status, 201);
  console.log("8. Live tracking + outage recovery + support tickets OK");

  // Weather alerts + refresh
  const weather = await req("/api/weather", { token });
  assert.equal(weather.status, 200);
  assert.equal(weather.data.activeCount, 3);
  const refreshW = await req("/api/weather/refresh", { method: "POST", token });
  assert.equal(refreshW.status, 200);
  console.log("9. Weather alerts OK");

  // Reports summary + CSV export
  const repSum = await req("/api/reports/summary?from=2026-09-11&to=2026-10-10&status=All", {
    token,
  });
  assert.equal(repSum.status, 200);
  assert.ok(repSum.data.rows.length >= 8);

  const csvRes = await req(
    "/api/reports/export?from=2026-09-11&to=2026-10-10&status=All&format=csv",
    { token },
  );
  assert.equal(csvRes.status, 200);
  assert.ok(String(csvRes.data).includes("SL-1048"));
  console.log("10. Reports summary & CSV export OK");

  // Settings & System reset (restore clean seed state after QA)
  const settingsGet = await req("/api/settings", { token });
  assert.equal(settingsGet.status, 200);
  const resetDb = await req("/api/system/reset", { method: "POST", token });
  assert.equal(resetDb.status, 200);
  console.log("11. Settings & clean demo state reset OK");

  // Static dist serving check
  const htmlCheck = await fetch(`${BASE}/`);
  assert.equal(htmlCheck.status, 200);
  const htmlBody = await htmlCheck.text();
  assert.ok(htmlBody.includes('<div id="root"></div>'));
  console.log("12. Production static SPA serving OK");

  console.log("\nALL 12 END-TO-END CHECKS PASSED!");
} finally {
  server.kill("SIGTERM");
}
