import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import type { Delivery, RouteOption, Screen, WeatherAlert } from "../types";
import { Alert, Button, MapVisual, StatusPill } from "./UI";

export function RoutesScreen({
  deliveryId,
  deliveries,
  onSelectDelivery,
  onStartReroute,
  navigate,
}: {
  deliveryId: string;
  deliveries: Delivery[];
  onSelectDelivery: (id: string) => void;
  onStartReroute: (id: string, proposedRoute: "outer" | "old") => void;
  navigate: (screen: Screen) => void;
}) {
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [options, setOptions] = useState<{ outer: RouteOption; old: RouteOption } | null>(null);
  const [selection, setSelection] = useState<"outer" | "old">("outer");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    api
      .getRouteOptions(deliveryId)
      .then((res) => {
        if (cancelled) return;
        setDelivery(res.delivery);
        setOptions(res.options);
        setSelection(res.delivery.route_key);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load route options.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [deliveryId]);

  const activeDeliveries = deliveries.filter(
    (d) => d.status !== "Delivered" && d.status !== "Cancelled",
  );

  if (loading || !delivery || !options) {
    return (
      <section className="card section-card">
        <h2>Route planning</h2>
        <p className="muted">{error || "Loading route comparison…"}</p>
      </section>
    );
  }

  const rows = [
    ["Distance", `${options.outer.distance_km} km`, `${options.old.distance_km} km`],
    ["Base travel time", `${options.outer.base_travel_min} min`, `${options.old.base_travel_min} min`],
    [
      "Estimated extra rain delay",
      `${options.outer.rain_delay_min} min`,
      `${options.old.rain_delay_min} min additional`,
    ],
    ["Total estimated travel", `${options.outer.total_travel_min} min`, `${options.old.total_travel_min} min`],
    [
      "Arrival estimate (IST)",
      `${options.outer.eta} (base ${options.outer.base_eta})`,
      options.old.eta,
    ],
    ["Weather exposure", options.outer.weather_exposure, options.old.weather_exposure],
  ];

  const distDiff = (options.old.distance_km - options.outer.distance_km).toFixed(1);
  const timeDiff = options.old.total_travel_min - options.outer.total_travel_min;

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Compare before you commit</h1>
          <p>
            {delivery.pickup_hub} → {delivery.destination} · {delivery.id} ({delivery.customer})
          </p>
        </div>
        <label className="inline-label">
          <span>Active shipment</span>
          <select
            className="inline-select"
            value={delivery.id}
            onChange={(e) => onSelectDelivery(e.target.value)}
          >
            {(activeDeliveries.length > 0 ? activeDeliveries : deliveries).map((d) => (
              <option key={d.id} value={d.id}>
                {d.id} · {d.customer} ({d.route_name})
              </option>
            ))}
          </select>
        </label>
      </header>

      <section className="route-top">
        <article className="card section-card">
          <h2>Visual comparison</h2>
          <MapVisual
            compare
            progressPct={delivery.progress_pct}
            routeKey={selection}
            rainActive={options.outer.rain_delay_min > 0}
            label={`Comparing routes for ${delivery.id} · Selected: ${options[selection].name}`}
          />
          <p className="legend">Solid blue: Outer Ring Road · Dashed: Old Madras Road</p>
        </article>

        <article className="card decision-card">
          <h2>Decision summary</h2>
          <Alert tone="info" title="Trade distance for lower weather risk">
            Old Madras Road is {distDiff} km longer and{" "}
            {timeDiff >= 0 ? `${timeDiff} minutes slower` : `${Math.abs(timeDiff)} minutes faster`},
            and avoids the rain-heavy KR Puram segment.
          </Alert>
          <p>
            Current active route: <strong>{delivery.route_name}</strong> · Selected for review:{" "}
            <strong>{options[selection].name}</strong>.
          </p>
          <Button
            variant={selection === "outer" ? "primary" : "secondary"}
            onClick={() => setSelection("outer")}
          >
            {selection === "outer" ? "✓ " : ""}Select Outer Ring Road
          </Button>
          <Button
            variant={selection === "old" ? "primary" : "secondary"}
            onClick={() => setSelection("old")}
          >
            {selection === "old" ? "✓ " : ""}Select Old Madras Road
          </Button>
        </article>
      </section>

      <section className="card section-card">
        <h2>Route comparison / Departure {delivery.departure_time} IST</h2>
        <div className="table-wrap">
          <table className="comparison-table">
            <thead>
              <tr>
                <th>Comparison</th>
                <th>Primary · Outer Ring Road</th>
                <th>Alternative · Old Madras Road</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row[0]}>
                  <th>{row[0]}</th>
                  <td>{row[1]}</td>
                  <td>{row[2]}</td>
                </tr>
              ))}
              <tr className="selected-row">
                <th>Current selection</th>
                <td>{selection === "outer" ? "Selected for final review" : "Not selected"}</td>
                <td>{selection === "old" ? "Selected for final review" : "Not selected"}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="muted">
          Estimates combine baseline corridor travel time with active SQLite weather advisories.
        </p>
      </section>

      <div className="button-row">
        <Button variant="secondary" onClick={() => navigate("overview")}>
          Back to overview
        </Button>
        <Button onClick={() => onStartReroute(delivery.id, selection)}>
          Review & Apply {options[selection].name}
        </Button>
      </div>
    </>
  );
}

export function RerouteScreen({
  deliveryId,
  proposedRouteKey,
  onCompleted,
  navigate,
}: {
  deliveryId: string;
  proposedRouteKey: "outer" | "old";
  onCompleted: () => void;
  navigate: (screen: Screen) => void;
}) {
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [options, setOptions] = useState<{ outer: RouteOption; old: RouteOption } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [applying, setApplying] = useState(false);
  const [mapRetrying, setMapRetrying] = useState(false);
  const [mapOnline, setMapOnline] = useState(true);
  const [weatherRetrying, setWeatherRetrying] = useState(false);
  const [weatherOnline, setWeatherOnline] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .getRouteOptions(deliveryId)
      .then((res) => {
        setDelivery(res.delivery);
        setOptions(res.options);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load reroute data."));
  }, [deliveryId]);

  const handleConfirm = async () => {
    setApplying(true);
    setError("");
    try {
      const res = await api.rerouteDelivery(deliveryId, proposedRouteKey);
      setDelivery(res.delivery);
      setConfirmed(true);
      onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply reroute.");
    } finally {
      setApplying(false);
    }
  };

  const retryMap = () => {
    setMapRetrying(true);
    window.setTimeout(() => {
      setMapRetrying(false);
      setMapOnline(true);
    }, 550);
  };

  const retryWeather = async () => {
    setWeatherRetrying(true);
    try {
      await api.refreshWeather();
      setWeatherOnline(true);
    } finally {
      setWeatherRetrying(false);
    }
  };

  if (!delivery || !options) {
    return (
      <section className="card section-card">
        <h2>Reroute review</h2>
        <p className="muted">{error || "Loading reroute details…"}</p>
      </section>
    );
  }

  const currentOpt = options[delivery.route_key];
  const proposedOpt = options[proposedRouteKey];

  if (confirmed) {
    return (
      <div className="center-state">
        <article className="card success-card">
          <Alert tone="success" title="Reroute confirmed">
            {delivery.id} now follows {proposedOpt.name}. {delivery.driver_name || "Driver"} and{" "}
            {delivery.customer} have received the updated {proposedOpt.eta} IST estimate.
          </Alert>
          <h2>Route update complete</h2>
          <p className="muted">
            Distance {proposedOpt.distance_km} km · {proposedOpt.exposure_level} weather exposure ·
            ETA {proposedOpt.eta} IST
          </p>
          <div className="button-row">
            <Button onClick={() => navigate("overview")}>Return to overview</Button>
            <Button variant="secondary" onClick={() => navigate("tracking")}>
              View Live Tracking
            </Button>
          </div>
        </article>
      </div>
    );
  }

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Reroute control & service fallback</h1>
          <p>Review route changes before committing to driver & customer</p>
        </div>
      </header>

      {error && <Alert tone="error" title={error} />}

      <section className="reroute-grid">
        <article className="card section-card reroute-main">
          <h2>Confirm before applying reroute</h2>
          <span className="pill">• Dispatch {delivery.departure_time} IST · {delivery.id}</span>
          <h1>Apply {proposedOpt.name}?</h1>
          <p>
            {delivery.id} · {delivery.driver_name || "Unassigned"} ·{" "}
            {delivery.vehicle_registration || "No vehicle"} · Current route: {currentOpt.name}
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Change</th>
                  <th>Current</th>
                  <th>Proposed</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Route", currentOpt.name, proposedOpt.name],
                  ["Distance", `${currentOpt.distance_km} km`, `${proposedOpt.distance_km} km`],
                  [
                    "Full-trip estimate",
                    `${currentOpt.total_travel_min} min`,
                    `${proposedOpt.total_travel_min} min`,
                  ],
                  [`ETA at ${delivery.departure_time}`, currentOpt.eta, proposedOpt.eta],
                  ["Weather exposure", currentOpt.exposure_level, proposedOpt.exposure_level],
                ].map((row) => (
                  <tr key={row[0]}>
                    <th>{row[0]}</th>
                    <td>{row[1]}</td>
                    <td>{row[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Alert tone="warning" title="Customer arrival estimate will update">
            Confirming will persist {proposedOpt.name} in the database and notify{" "}
            {delivery.customer} and {delivery.driver_name || "the assigned driver"}.
          </Alert>
          <div className="button-row">
            <Button variant="secondary" onClick={() => navigate("routes")}>
              Keep current route
            </Button>
            <Button onClick={handleConfirm} disabled={applying}>
              {applying ? "Applying reroute…" : "Confirm Reroute"}
            </Button>
          </div>
        </article>

        <div className="stack">
          <article className="card section-card">
            <div className="section-head-row">
              <h2>Map service status</h2>
              <button
                type="button"
                className="link-button"
                onClick={() => setMapOnline((v) => !v)}
              >
                {mapOnline ? "Simulate outage" : "Restore"}
              </button>
            </div>
            {mapOnline ? (
              <>
                <MapVisual
                  compare
                  progressPct={delivery.progress_pct}
                  routeKey={proposedRouteKey}
                  rainActive={proposedOpt.rain_delay_min > 0}
                  label="Map renderer healthy"
                />
                <p className="muted">
                  {delivery.pickup_hub} → {proposedOpt.name} → {delivery.destination}
                </p>
              </>
            ) : (
              <>
                <Alert tone="error" title="Can’t display the map">
                  Use the text route summary below. Your selection is preserved.
                </Alert>
                <p>
                  {delivery.pickup_hub} → {proposedOpt.name} → {delivery.destination} ·{" "}
                  {proposedOpt.distance_km} km · {proposedOpt.total_travel_min} min
                </p>
                <Button variant="secondary" onClick={retryMap} disabled={mapRetrying}>
                  {mapRetrying ? "Retrying map…" : "Retry map"}
                </Button>
              </>
            )}
          </article>

          <article className="card section-card">
            <div className="section-head-row">
              <h2>Weather feed status</h2>
              <button
                type="button"
                className="link-button"
                onClick={() => setWeatherOnline((v) => !v)}
              >
                {weatherOnline ? "Simulate outage" : "Restore"}
              </button>
            </div>
            {weatherOnline ? (
              <Alert tone="success" title="Weather feed connected">
                Current {proposedOpt.name} rain delay: {proposedOpt.rain_delay_min} min.
              </Alert>
            ) : (
              <>
                <Alert tone="warning" title="Weather information could not be refreshed">
                  Last cached sample: heavy rain at KR Puram until 16:00 IST.
                </Alert>
                <Button variant="secondary" onClick={retryWeather} disabled={weatherRetrying}>
                  {weatherRetrying ? "Refreshing…" : "Retry weather"}
                </Button>
              </>
            )}
          </article>
        </div>
      </section>
    </>
  );
}

export function WeatherScreen({
  onRefreshOverview,
  navigate,
}: {
  onRefreshOverview: () => void;
  navigate: (screen: Screen, deliveryId?: string) => void;
}) {
  const [alerts, setAlerts] = useState<WeatherAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [corridor, setCorridor] = useState("KR Puram / Outer Ring Road");
  const [severity, setSeverity] = useState("High");
  const [delayMinutes, setDelayMinutes] = useState("15");
  const [validUntil, setValidUntil] = useState("18:00 IST");
  const [description, setDescription] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; title: string } | null>(null);

  const loadWeather = async () => {
    setLoading(true);
    try {
      const res = await api.getWeather();
      setAlerts(res.alerts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWeather();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    setFeedback(null);
    try {
      const res = await api.refreshWeather();
      setAlerts(res.alerts);
      setFeedback({ tone: "success", title: "Weather telemetry refreshed" });
      onRefreshOverview();
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggle = async (alert: WeatherAlert) => {
    setFeedback(null);
    await api.toggleWeatherAlert(alert.id, alert.active === 0);
    setFeedback({
      tone: "success",
      title: alert.active === 1 ? `Resolved "${alert.title}"` : `Reactivated "${alert.title}"`,
    });
    await loadWeather();
    onRefreshOverview();
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await api.createWeatherAlert({
        title: title.trim(),
        corridor: corridor.trim(),
        severity,
        description: description.trim() || "Heavy rainfall impacting corridor traffic.",
        valid_until: validUntil.trim(),
        delay_minutes: Number(delayMinutes) || 10,
      });
      setTitle("");
      setDescription("");
      setShowAdd(false);
      setFeedback({ tone: "success", title: "Weather alert published" });
      await loadWeather();
      onRefreshOverview();
    } catch (err) {
      setFeedback({
        tone: "error",
        title: err instanceof Error ? err.message : "Failed to publish alert",
      });
    }
  };

  const activeCount = alerts.filter((a) => a.active === 1).length;

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Weather Alerts</h1>
          <p>{activeCount} active corridor advisories · Automatically updates Outer Ring Road ETAs</p>
        </div>
        <div className="button-row">
          <Button variant="secondary" onClick={handleRefresh} disabled={refreshing}>
            {refreshing ? "Refreshing…" : "Refresh Feed"}
          </Button>
          <Button onClick={() => setShowAdd((v) => !v)}>
            {showAdd ? "Close Form" : "＋ Add Weather Alert"}
          </Button>
        </div>
      </header>

      {feedback && <Alert tone={feedback.tone} title={feedback.title} />}

      {showAdd && (
        <form className="card section-card resource-form" onSubmit={handleCreate}>
          <h2>Publish corridor weather advisory</h2>
          <div className="fields">
            <label>
              Alert title *
              <input
                placeholder="e.g. Heavy squall at Bellandur Gate"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>
            <label>
              Corridor *
              <input value={corridor} onChange={(e) => setCorridor(e.target.value)} required />
            </label>
            <label>
              Severity
              <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </label>
            <label>
              Estimated delay (min)
              <input
                type="number"
                min={0}
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(e.target.value)}
              />
            </label>
            <label>
              Valid until
              <input value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </label>
            <label>
              Advisory notes
              <input
                placeholder="Impact summary for drivers"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
          </div>
          <div className="button-row">
            <Button variant="secondary" onClick={() => setShowAdd(false)}>
              Cancel
            </Button>
            <Button type="submit">Publish Alert</Button>
          </div>
        </form>
      )}

      <section className="stack">
        {loading ? (
          <article className="card section-card">
            <p className="muted">Loading weather advisories…</p>
          </article>
        ) : (
          alerts.map((alert) => (
            <article className="card section-card" key={alert.id}>
              <div className="section-head-row wrap-row">
                <div>
                  <div className="button-row" style={{ gap: 10 }}>
                    <h2>{alert.title}</h2>
                    <StatusPill status={alert.active ? `${alert.severity} · Active` : "Resolved"} />
                  </div>
                  <p className="muted">
                    {alert.corridor} · +{alert.delay_minutes} min delay · Until {alert.valid_until}
                  </p>
                </div>
                <div className="button-row">
                  <Button
                    variant="secondary"
                    small
                    onClick={() => handleToggle(alert)}
                  >
                    {alert.active ? "Mark Resolved" : "Reactivate"}
                  </Button>
                  {alert.active === 1 && (
                    <Button small onClick={() => navigate("routes", "SL-1048")}>
                      Review & Reroute →
                    </Button>
                  )}
                </div>
              </div>
              <p>{alert.description}</p>
            </article>
          ))
        )}
      </section>
    </>
  );
}

export default RoutesScreen;
