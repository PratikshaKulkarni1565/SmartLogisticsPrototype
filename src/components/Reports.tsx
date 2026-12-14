import { useEffect, useState } from "react";
import { api } from "../api";
import type { Delivery } from "../types";
import { Alert, ASSETS, Button, StatusPill } from "./UI";

export default function Reports({ onRefreshOverview }: { onRefreshOverview: () => void }) {
  const [fromDate, setFromDate] = useState("2026-09-11");
  const [toDate, setToDate] = useState("2026-10-10");
  const [statusFilter, setStatusFilter] = useState("All");
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [state, setState] = useState<"idle" | "review" | "loading" | "done">("idle");
  const [summary, setSummary] = useState<{
    totalRows: number;
    liveRowsCount: number;
    onTimeSampleCount: number;
    rows: Delivery[];
  } | null>(null);
  const [exportedFile, setExportedFile] = useState("");
  const [error, setError] = useState("");

  const loadSummary = async () => {
    setError("");
    try {
      const res = await api.getReportSummary({
        from: fromDate,
        to: toDate,
        status: statusFilter,
      });
      setSummary(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load report summary.");
    }
  };

  useEffect(() => {
    loadSummary();
  }, [fromDate, toDate, statusFilter]);

  const confirmExport = async () => {
    setState("loading");
    setError("");
    try {
      const filename = await api.downloadReport({
        from: fromDate,
        to: toDate,
        status: statusFilter,
        format,
      });
      setExportedFile(filename);
      setState("done");
      onRefreshOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
      setState("review");
    }
  };

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Reports</h1>
          <p>Filter fleet delivery performance and download live CSV or JSON reports</p>
        </div>
      </header>

      {error && <Alert tone="error" title={error} />}

      <section className="card section-card">
        <h2>Report filters</h2>
        <div className="fields report-filters">
          <label>
            From date
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </label>
          <label>
            To date
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
          <label>
            Status filter
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="All">All statuses</option>
              <option value="Delivered">Delivered</option>
              <option value="In Transit">In Transit</option>
              <option value="Delayed · Rain">Delayed · Rain</option>
              <option value="Assigned">Assigned</option>
            </select>
          </label>
          <label>
            Export format
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as "csv" | "json")}
            >
              <option value="csv">CSV spreadsheet (.csv)</option>
              <option value="json">JSON dataset (.json)</option>
            </select>
          </label>
        </div>
      </section>

      <section className="report-grid">
        <article className="card section-card empty-report">
          <img src={`${ASSETS}/a989695f1ee0807b.svg`} alt="" />
          <h2>Delivery performance</h2>
          <p>
            Period {fromDate} to {toDate} ·{" "}
            <strong>{summary ? summary.totalRows.toLocaleString() : "…"}</strong> historical +{" "}
            <strong>{summary ? summary.liveRowsCount : "…"}</strong> live records
          </p>
          <Button onClick={() => setState("review")}>Export Report</Button>
        </article>

        <article className="card section-card">
          {state === "idle" && (
            <>
              <h2>Export report</h2>
              <p className="muted">
                Choose Export Report to review the selected period and format before downloading.
              </p>
            </>
          )}
          {state === "review" && (
            <>
              <span className="pill">• Live SQLite export</span>
              <h2>Export selected report?</h2>
              <p>
                Period: {fromDate} to {toDate} · Status: {statusFilter} · Format:{" "}
                {format.toUpperCase()} · Live rows: {summary?.liveRowsCount ?? 0}
              </p>
              <div className="button-row">
                <Button variant="secondary" onClick={() => setState("idle")}>
                  Cancel
                </Button>
                <Button onClick={confirmExport}>Confirm & Download</Button>
              </div>
            </>
          )}
          {state === "loading" && (
            <>
              <h2>Preparing export</h2>
              <Button disabled>Generating {format.toUpperCase()}…</Button>
              <p className="muted">Please wait. Repeat requests are prevented.</p>
            </>
          )}
          {state === "done" && (
            <>
              <h2>Export complete</h2>
              <Alert tone="success" title="Report downloaded">
                {exportedFile} ({summary?.liveRowsCount ?? 0} live delivery records).
              </Alert>
              <Button variant="secondary" onClick={() => setState("idle")}>
                Back to Reports
              </Button>
            </>
          )}
        </article>
      </section>

      <section className="card section-card">
        <h2>Live records included in export ({summary?.rows.length ?? 0})</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Customer</th>
                <th>Driver</th>
                <th>Vehicle</th>
                <th>Route</th>
                <th>Status</th>
                <th>ETA</th>
              </tr>
            </thead>
            <tbody>
              {(summary?.rows || []).map((r) => (
                <tr key={r.id}>
                  <th>{r.id}</th>
                  <td>{r.customer}</td>
                  <td>{r.driver_name || "Unassigned"}</td>
                  <td>{r.vehicle_registration || "Unassigned"}</td>
                  <td>{r.route_name}</td>
                  <td>
                    <StatusPill status={r.status} />
                  </td>
                  <td>{r.eta}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
