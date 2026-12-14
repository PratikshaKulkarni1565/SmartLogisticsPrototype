import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import type { Delivery, Driver, Screen, Vehicle } from "../types";
import { Alert, Button, StatusPill } from "./UI";

const STATUSES = ["All", "Assigned", "In Transit", "Delayed · Rain", "Delivered", "Cancelled"] as const;

export default function Deliveries({
  onRefreshOverview,
  navigate,
}: {
  onRefreshOverview: () => void;
  navigate: (screen: Screen, deliveryId?: string) => void;
}) {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; title: string; text?: string } | null>(
    null,
  );
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [customer, setCustomer] = useState("");
  const [pickupHub, setPickupHub] = useState("Peenya Distribution Hub");
  const [destination, setDestination] = useState("");
  const [weightKg, setWeightKg] = useState("650");
  const [driverId, setDriverId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [routeKey, setRouteKey] = useState<"outer" | "old">("outer");
  const [departureTime, setDepartureTime] = useState("14:30");
  const [notes, setNotes] = useState("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [delRes, drvRes, vehRes] = await Promise.all([
        api.getDeliveries({ status: statusFilter, q: query }),
        api.getDrivers(),
        api.getVehicles(),
      ]);
      setDeliveries(delRes.deliveries);
      setDrivers(drvRes.drivers);
      setVehicles(vehRes.vehicles);
    } catch (err) {
      setFeedback({
        tone: "error",
        title: "Failed to load deliveries",
        text: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [statusFilter]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    loadAll();
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const weight = Number(weightKg);
    if (!customer.trim() || !destination.trim()) {
      setFeedback({ tone: "error", title: "Customer and destination are required." });
      return;
    }
    if (!Number.isFinite(weight) || weight <= 0) {
      setFeedback({ tone: "error", title: "Cargo weight must be greater than 0 kg." });
      return;
    }

    setBusy(true);
    try {
      const res = await api.createDelivery({
        customer: customer.trim(),
        pickup_hub: pickupHub.trim(),
        destination: destination.trim(),
        weight_kg: weight,
        driver_id: driverId ? Number(driverId) : null,
        vehicle_id: vehicleId ? Number(vehicleId) : null,
        route_key: routeKey,
        departure_time: departureTime,
        notes: notes.trim(),
      });
      setFeedback({
        tone: "success",
        title: `Delivery ${res.delivery.id} created`,
        text: `${res.delivery.customer} → ${res.delivery.destination} (ETA ${res.delivery.eta} IST).`,
      });
      setCustomer("");
      setDestination("");
      setNotes("");
      setShowCreate(false);
      await loadAll();
      onRefreshOverview();
    } catch (err) {
      setFeedback({
        tone: "error",
        title: "Could not create delivery",
        text: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = async (id: string, status: Delivery["status"]) => {
    setFeedback(null);
    try {
      await api.updateDelivery(id, { status });
      setFeedback({ tone: "success", title: `${id} updated to ${status}` });
      await loadAll();
      onRefreshOverview();
    } catch (err) {
      setFeedback({
        tone: "error",
        title: `Could not update ${id}`,
        text: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const removeDelivery = async (id: string) => {
    setFeedback(null);
    try {
      await api.deleteDelivery(id);
      setFeedback({ tone: "success", title: `Delivery ${id} removed` });
      await loadAll();
      onRefreshOverview();
    } catch (err) {
      setFeedback({
        tone: "error",
        title: `Cannot remove ${id}`,
        text: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Deliveries</h1>
          <p>Create, dispatch, update status and inspect every active or completed trip</p>
        </div>
        <Button onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? "Close Form" : "＋ Create Delivery"}
        </Button>
      </header>

      {feedback && (
        <Alert tone={feedback.tone} title={feedback.title}>
          {feedback.text}
        </Alert>
      )}

      {showCreate && (
        <form className="card section-card resource-form" onSubmit={handleCreate}>
          <h2>New delivery dispatch</h2>
          <div className="fields">
            <label>
              Customer *
              <input
                placeholder="e.g. Horizon Retail"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                required
              />
            </label>
            <label>
              Pickup hub *
              <input
                value={pickupHub}
                onChange={(e) => setPickupHub(e.target.value)}
                required
              />
            </label>
            <label>
              Destination *
              <input
                placeholder="e.g. Horizon Retail / Bellandur"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                required
              />
            </label>
            <label>
              Cargo weight (kg) *
              <input
                type="number"
                min={1}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                required
              />
            </label>
            <label>
              Assign driver
              <select value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                <option value="">Unassigned</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id} disabled={d.availability === "Off duty"}>
                    {d.full_name} ({d.availability} · {d.license_class})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assign vehicle
              <select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
                <option value="">Unassigned</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id} disabled={v.availability === "Maintenance"}>
                    {v.registration} · {v.capacity_kg} kg ({v.availability})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Route corridor
              <select
                value={routeKey}
                onChange={(e) => setRouteKey(e.target.value as "outer" | "old")}
              >
                <option value="outer">Outer Ring Road (31.2 km)</option>
                <option value="old">Old Madras Road (35.8 km · Lower rain risk)</option>
              </select>
            </label>
            <label>
              Departure time (IST)
              <input
                type="time"
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
              />
            </label>
          </div>
          <label>
            Dispatch notes
            <input
              placeholder="Optional handling or dock instructions"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <div className="button-row">
            <Button variant="secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Creating…" : "Dispatch Delivery"}
            </Button>
          </div>
        </form>
      )}

      <section className="card section-card">
        <div className="section-head-row wrap-row">
          <div className="pill-tabs">
            {STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                className={`tab-pill ${statusFilter === st ? "active" : ""}`}
                onClick={() => setStatusFilter(st)}
              >
                {st}
              </button>
            ))}
          </div>
          <form className="search-inline-form" onSubmit={handleSearchSubmit}>
            <input
              className="inline-search"
              placeholder="Search ID, customer, destination…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Button type="submit" variant="secondary" small>
              Search
            </Button>
          </form>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Customer & Destination</th>
                <th>Driver & Vehicle</th>
                <th>Route</th>
                <th>Status</th>
                <th>ETA</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="muted">
                    Loading deliveries…
                  </td>
                </tr>
              ) : deliveries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="muted">
                    No deliveries match the selected filters.
                  </td>
                </tr>
              ) : (
                deliveries.map((d) => (
                  <tr key={d.id}>
                    <th>{d.id}</th>
                    <td>
                      <strong>{d.customer}</strong>
                      <div className="hint">
                        {d.pickup_hub} → {d.destination} ({d.weight_kg} kg)
                      </div>
                    </td>
                    <td>
                      <div>{d.driver_name || "Unassigned"}</div>
                      <div className="hint">{d.vehicle_registration || "No vehicle"}</div>
                    </td>
                    <td>
                      <div>{d.route_name}</div>
                      <div className="hint">
                        {d.distance_km} km · {d.progress_pct}%
                      </div>
                    </td>
                    <td>
                      <select
                        aria-label={`Status for ${d.id}`}
                        className="inline-select"
                        value={d.status}
                        onChange={(e) => updateStatus(d.id, e.target.value as Delivery["status"])}
                      >
                        <option value="Assigned">Assigned</option>
                        <option value="In Transit">In Transit</option>
                        <option value="Delayed · Rain">Delayed · Rain</option>
                        <option value="Delivered">Delivered</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                      <div style={{ marginTop: 4 }}>
                        <StatusPill status={d.status} />
                      </div>
                    </td>
                    <td>
                      <strong>{d.eta}</strong>
                      {d.rain_delay_min > 0 && (
                        <div className="hint amber">+{d.rain_delay_min}m rain</div>
                      )}
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => navigate("tracking", d.id)}
                        >
                          Track
                        </button>
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => navigate("routes", d.id)}
                        >
                          Routes
                        </button>
                        {(d.status === "Delivered" || d.status === "Cancelled") && (
                          <button
                            type="button"
                            className="link-button danger-link"
                            onClick={() => removeDelivery(d.id)}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
