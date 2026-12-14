import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import type { Screen, TrackingData } from "../types";
import { Alert, ASSETS, Button, MapVisual, StatusPill } from "./UI";

export default function Tracking({
  initialTrackingId = "SL-1048",
  navigate,
  onRefreshOverview,
}: {
  initialTrackingId?: string;
  navigate: (screen: Screen) => void;
  onRefreshOverview: () => void;
}) {
  const [lookupId, setLookupId] = useState(initialTrackingId);
  const [tracking, setTracking] = useState<TrackingData | null>(null);
  const [activeTab, setActiveTab] = useState<"tracking" | "details" | "support">("tracking");
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [ticking, setTicking] = useState(false);
  const [error, setError] = useState("");

  // Support form state
  const [senderName, setSenderName] = useState("Aster Retail Receiving Desk");
  const [supportMsg, setSupportMsg] = useState("");
  const [supportStatus, setSupportStatus] = useState<{ tone: "success" | "error"; text: string } | null>(
    null,
  );

  const loadTracking = async (id: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await api.getTracking(id.trim());
      setTracking(res.tracking);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not find shipment.");
      setTracking(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLookupId(initialTrackingId);
    loadTracking(initialTrackingId);
  }, [initialTrackingId]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    if (!lookupId.trim()) return;
    loadTracking(lookupId);
  };

  const handleRetry = async () => {
    if (!tracking) return;
    setRetrying(true);
    try {
      const res = await api.retryTracking(tracking.id);
      setTracking(res.tracking);
      onRefreshOverview();
    } finally {
      setRetrying(false);
    }
  };

  const handleToggleSignal = async () => {
    if (!tracking) return;
    const res = await api.toggleTrackingSignal(tracking.id);
    setTracking(res.tracking);
  };

  const handleSimulateMove = async () => {
    if (!tracking) return;
    setTicking(true);
    try {
      const res = await api.tickTracking(tracking.id);
      setTracking(res.tracking);
      onRefreshOverview();
    } finally {
      setTicking(false);
    }
  };

  const handleSupportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!tracking) return;
    setSupportStatus(null);
    try {
      await api.submitSupportTicket(tracking.id, senderName.trim(), supportMsg.trim());
      setSupportMsg("");
      setSupportStatus({
        tone: "success",
        text: `Message sent to Bengaluru dispatch for ${tracking.id}.`,
      });
      onRefreshOverview();
    } catch (err) {
      setSupportStatus({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not send message.",
      });
    }
  };

  return (
    <div className="tracking-view">
      <header className="tracking-header">
        <div>
          <b>Smart Logistics</b>
          <button
            type="button"
            className="tracking-back-link"
            onClick={() => navigate("overview")}
          >
            ← Fleet Workspace
          </button>
        </div>
        <h1>
          {tracking
            ? tracking.tracking_online
              ? `${tracking.id} · ${tracking.status}`
              : "Tracking unavailable"
            : "Live Shipment Tracking"}
        </h1>
        <p>
          {tracking
            ? `Updated ${new Date(tracking.updated_at).toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
              })} IST · ${tracking.route_name}`
            : "Enter a shipment ID (e.g. SL-1048, SL-1047, SL-1046)"}
        </p>
      </header>

      <main className="tracking-content">
        <form onSubmit={handleSearch} className="tracking-lookup-form">
          <label style={{ flex: 1 }}>
            Tracking ID
            <input
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="SL-1048"
            />
          </label>
          <Button type="submit" small>
            Track
          </Button>
        </form>

        {loading && (
          <article className="card section-card">
            <p className="muted">Fetching live telemetry…</p>
          </article>
        )}

        {error && !loading && <Alert tone="error" title={error} />}

        {tracking && !loading && activeTab === "tracking" && (
          <>
            {!tracking.tracking_online ? (
              <>
                <Alert tone="error" title="Live position is temporarily unavailable">
                  GPS telemetry signal lost near {tracking.current_corridor}. This does not mean
                  your delivery has stopped.
                </Alert>
                <article className="card section-card">
                  <h2>Last known delivery status</h2>
                  <span className="status-pill">• {tracking.status} · Last known</span>
                  <h1>Last estimate · {tracking.eta} IST</h1>
                  <p>
                    {tracking.pickup_hub} → {tracking.destination}
                  </p>
                  <p className="muted">
                    No precise vehicle position is shown while tracking is unavailable.
                  </p>
                  <Button onClick={handleRetry} disabled={retrying}>
                    {retrying ? "Retrying…" : "Retry tracking"}
                  </Button>
                  <Button variant="secondary" onClick={() => setActiveTab("details")}>
                    View saved progress
                  </Button>
                </article>
              </>
            ) : (
              <>
                <article className="card section-card">
                  <div className="section-head-row">
                    <StatusPill status={tracking.status} />
                    <span className="hint">{tracking.speed_kmh} km/h · {tracking.current_corridor}</span>
                  </div>
                  <h1>ETA · {tracking.eta} IST</h1>
                  <p>
                    {tracking.pickup_hub} → {tracking.destination}
                  </p>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${tracking.progress_pct}%` }}
                    />
                  </div>
                  <div className="section-head-row">
                    <span className="hint">{tracking.progress_pct}% complete</span>
                    <span className="hint">{tracking.distance_km} km</span>
                  </div>

                  <MapVisual
                    progressPct={tracking.progress_pct}
                    routeKey={tracking.route_key}
                    rainActive={tracking.rain_delay_min > 0}
                    label={`${tracking.id} · ${tracking.vehicle_registration}`}
                  />

                  <div className="button-row">
                    <Button
                      onClick={handleSimulateMove}
                      disabled={ticking || tracking.status === "Delivered"}
                    >
                      {tracking.status === "Delivered"
                        ? "Arrived at destination"
                        : ticking
                          ? "Updating…"
                          : "Advance Telemetry (+4%)"}
                    </Button>
                    <Button variant="secondary" onClick={handleToggleSignal}>
                      Simulate Signal Loss
                    </Button>
                  </div>
                </article>

                <article className="card section-card">
                  <h2>Route checkpoints</h2>
                  <ul className="checkpoint-list">
                    {tracking.checkpoints.map((cp) => (
                      <li key={cp.name} className={cp.reached ? "reached" : ""}>
                        <span className="dot" />
                        <div>
                          <strong>{cp.name}</strong>
                          <span className="hint">Est. {cp.time} IST</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </article>
              </>
            )}
          </>
        )}

        {tracking && !loading && activeTab === "details" && (
          <article className="card section-card">
            <h2>Shipment details · {tracking.id}</h2>
            <div className="detail-rows">
              <div>
                <span className="muted">Customer</span>
                <strong>{tracking.customer}</strong>
              </div>
              <div>
                <span className="muted">Driver</span>
                <strong>
                  {tracking.driver_name} ({tracking.driver_contact})
                </strong>
              </div>
              <div>
                <span className="muted">Vehicle</span>
                <strong>
                  {tracking.vehicle_registration} · {tracking.vehicle_type}
                </strong>
              </div>
              <div>
                <span className="muted">Route</span>
                <strong>
                  {tracking.route_name} ({tracking.distance_km} km)
                </strong>
              </div>
              <div>
                <span className="muted">Departure / ETA</span>
                <strong>
                  {tracking.departure_time} IST → {tracking.eta} IST
                </strong>
              </div>
              <div>
                <span className="muted">Weather exposure</span>
                <strong>
                  {tracking.weather_exposure}{" "}
                  {tracking.rain_delay_min > 0 ? `(+${tracking.rain_delay_min} min)` : ""}
                </strong>
              </div>
              {tracking.notes && (
                <div>
                  <span className="muted">Dispatch notes</span>
                  <span>{tracking.notes}</span>
                </div>
              )}
            </div>
            <Button variant="secondary" onClick={() => setActiveTab("tracking")}>
              Back to live map
            </Button>
          </article>
        )}

        {tracking && !loading && activeTab === "support" && (
          <article className="card section-card">
            <h2>Contact dispatch support</h2>
            <p>
              Ask the Bengaluru dispatch team about arrival or receiving instructions for{" "}
              <strong>{tracking.id}</strong>.
            </p>
            <form className="stack" onSubmit={handleSupportSubmit}>
              <label>
                Your name / desk
                <input
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  required
                />
              </label>
              <label>
                Message for dispatch *
                <textarea
                  rows={3}
                  placeholder="e.g. Gate 2 receiving bay will be open at 15:15."
                  value={supportMsg}
                  onChange={(e) => setSupportMsg(e.target.value)}
                  required
                />
              </label>
              <Button type="submit">Send Message to Dispatch</Button>
            </form>
            {supportStatus && <Alert tone={supportStatus.tone} title={supportStatus.text} />}
            <p className="muted">
              Dispatch desk · +91 80 4000 1048 · Support hours: 08:00–20:00 IST
            </p>
          </article>
        )}
      </main>

      <nav className="mobile-nav">
        {(
          [
            ["ba979e3c1cdc72eb.svg", "Tracking", "tracking"],
            ["35de2d523a7cba0a.svg", "Details", "details"],
            ["1d6346817e791407.svg", "Support", "support"],
          ] as const
        ).map(([icon, label, key]) => (
          <button
            key={key}
            type="button"
            className={activeTab === key ? "active" : ""}
            onClick={() => setActiveTab(key)}
          >
            <img src={`${ASSETS}/${icon}`} alt="" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
