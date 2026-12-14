import { useState } from "react";
import type { Delivery, OverviewData, Screen } from "../types";
import { Alert, ASSETS, Button, MapVisual, StatusPill } from "./UI";

export default function Overview({
  data,
  navigate,
  onSelectDelivery,
  selectedDeliveryId,
}: {
  data: OverviewData;
  navigate: (screen: Screen, deliveryId?: string) => void;
  onSelectDelivery: (id: string) => void;
  selectedDeliveryId: string;
}) {
  const [filterText, setFilterText] = useState("");
  const { metrics, activeAlerts, deliveries, weeklyTrend } = data;

  const selectedDelivery: Delivery =
    deliveries.find((d) => d.id === selectedDeliveryId) || deliveries[0];

  const filteredDeliveries = deliveries.filter((d) => {
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return (
      d.id.toLowerCase().includes(q) ||
      d.customer.toLowerCase().includes(q) ||
      (d.driver_name || "").toLowerCase().includes(q) ||
      (d.vehicle_registration || "").toLowerCase().includes(q)
    );
  });

  const cards: [string, string, string, string, Screen][] = [
    [
      "Total vehicles",
      String(metrics.totalVehicles),
      `${metrics.onRoadVehicles} on road · ${metrics.readyVehicles} ready · ${metrics.maintenanceVehicles} service`,
      "b3399418a29bd33c.svg",
      "vehicles",
    ],
    [
      "Active deliveries",
      String(metrics.activeDeliveriesCount),
      `${metrics.attentionCount} route${metrics.attentionCount === 1 ? "" : "s"} need attention`,
      "05d70c15d6775b0d.svg",
      "deliveries",
    ],
    [
      "Available drivers",
      String(metrics.availableDrivers),
      metrics.featuredDriverNote,
      "7f684fc995e22ae5.svg",
      "drivers",
    ],
    [
      "On-time rate",
      `${metrics.onTimeRate}%`,
      "Last 30 days + live fleet",
      "d8a07d499414eb2e.svg",
      "reports",
    ],
  ];

  const primaryAlert = activeAlerts[0];

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Fleet overview</h1>
          <p>{data.settings.workspaceName || "Bengaluru Operations"} · Live SQLite workspace</p>
        </div>
        <div className="button-row">
          <Button variant="secondary" onClick={() => navigate("deliveries")}>
            Manage Deliveries
          </Button>
          <Button onClick={() => navigate("deliveries")}>＋ Create Delivery</Button>
        </div>
      </header>

      <section className="metric-grid">
        {cards.map(([label, value, detail, icon, target]) => (
          <article
            className="card metric-card clickable-card"
            key={label}
            onClick={() => navigate(target)}
          >
            <div className="metric-label">
              <span>{label}</span>
              <img src={`${ASSETS}/${icon}`} alt="" />
            </div>
            <strong>{value}</strong>
            <span className="muted">{detail}</span>
          </article>
        ))}
      </section>

      {primaryAlert ? (
        <button className="alert-button" onClick={() => navigate("routes", selectedDelivery?.id)}>
          <Alert tone="warning" title={`${primaryAlert.title} · ${activeAlerts.length} active alert${activeAlerts.length === 1 ? "" : "s"}`}>
            {primaryAlert.description} Valid until {primaryAlert.valid_until}.{" "}
            <b>Review routes →</b>
          </Alert>
        </button>
      ) : (
        <Alert tone="success" title="All Bengaluru corridors clear">
          No active weather advisories affecting fleet routes.
        </Alert>
      )}

      <section className="card section-card">
        <div className="section-head-row">
          <div>
            <h2>Fleet map</h2>
            <p className="muted">
              {metrics.activeDeliveriesCount} active deliveries ·{" "}
              {selectedDelivery
                ? `${selectedDelivery.id} (${selectedDelivery.customer} · ${selectedDelivery.route_name} · ${selectedDelivery.progress_pct}%)`
                : "No delivery selected"}
            </p>
          </div>
          {selectedDelivery && (
            <div className="button-row">
              <Button
                variant="secondary"
                small
                onClick={() => navigate("routes", selectedDelivery.id)}
              >
                Compare Routes
              </Button>
              <Button small onClick={() => navigate("tracking", selectedDelivery.id)}>
                Open Live Tracking
              </Button>
            </div>
          )}
        </div>
        <MapVisual
          progressPct={selectedDelivery?.progress_pct ?? 62}
          routeKey={selectedDelivery?.route_key ?? "outer"}
          rainActive={activeAlerts.length > 0}
          label={`Live telemetry · ${selectedDelivery?.id || "SL-1048"} (${selectedDelivery?.current_corridor || "KR Puram"})`}
        />
        <p className="legend">
          <b className="blue">━</b> Outer Ring Road &nbsp;&nbsp;
          <b className="amber">━</b> {activeAlerts.length > 0 ? "Rain segment" : "Alternative"} &nbsp;&nbsp; ● Vehicle &nbsp; · Click any row below to inspect on map
        </p>
      </section>

      <section className="card section-card">
        <div className="section-head-row">
          <h2>Recent deliveries</h2>
          <input
            className="inline-search"
            placeholder="Filter by ID, customer, driver, plate…"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {["ID", "Customer", "Driver", "Vehicle", "Route", "Status", "ETA", "Actions"].map(
                  (heading) => (
                    <th key={heading}>{heading}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {filteredDeliveries.slice(0, 8).map((d) => (
                <tr
                  key={d.id}
                  className={d.id === selectedDelivery?.id ? "selected-row" : ""}
                  onClick={() => onSelectDelivery(d.id)}
                >
                  <th>{d.id}</th>
                  <td>{d.customer}</td>
                  <td>{d.driver_name || "Unassigned"}</td>
                  <td>{d.vehicle_registration || "Unassigned"}</td>
                  <td>{d.route_name}</td>
                  <td>
                    <StatusPill status={d.status} />
                  </td>
                  <td>{d.eta}</td>
                  <td>
                    <div className="row-actions" onClick={(e) => e.stopPropagation()}>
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
                        Route
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredDeliveries.length === 0 && (
                <tr>
                  <td colSpan={8} className="muted">
                    No deliveries match "{filterText}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overview-bottom">
        <article className="card section-card">
          <h2>On-time trend</h2>
          <p className="muted">On-time deliveries · percent (0–100%)</p>
          <div className="chart">
            {weeklyTrend.map((point, index) => (
              <div key={point.date}>
                <b>{point.percent}%</b>
                <i
                  style={{ height: `${Math.max(12, point.percent)}px` }}
                  className={index === weeklyTrend.length - 1 ? "today" : ""}
                />
                <span>{point.day}</span>
              </div>
            ))}
          </div>
        </article>
        <article className="card section-card workspace-card">
          <h2>Quick workspace actions</h2>
          <p className="muted">Jump directly to live operational workflows:</p>
          <div className="quick-links-grid">
            <Button variant="secondary" onClick={() => navigate("deliveries")}>
              Deliveries ({deliveries.length})
            </Button>
            <Button variant="secondary" onClick={() => navigate("vehicles")}>
              Vehicles ({metrics.totalVehicles})
            </Button>
            <Button variant="secondary" onClick={() => navigate("drivers")}>
              Drivers ({metrics.totalDrivers})
            </Button>
            <Button variant="secondary" onClick={() => navigate("weather")}>
              Weather Alerts ({activeAlerts.length})
            </Button>
            <Button variant="secondary" onClick={() => navigate("reports")}>
              Export Reports
            </Button>
            <Button variant="secondary" onClick={() => navigate("settings")}>
              Settings
            </Button>
          </div>
        </article>
      </section>
    </>
  );
}
