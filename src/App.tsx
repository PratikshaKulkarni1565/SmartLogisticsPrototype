import { FormEvent, useEffect, useState } from "react";

type Screen = "overview" | "routes" | "reroute" | "vehicles" | "reports" | "tracking";

const A = "/assets";

const navItems: { label: string; screen?: Screen; badge?: string }[] = [
  { label: "Overview", screen: "overview" },
  { label: "Deliveries" },
  { label: "Vehicles", screen: "vehicles" },
  { label: "Drivers", screen: "vehicles" },
  { label: "Live Tracking", screen: "tracking" },
  { label: "Route Planning", screen: "routes" },
  { label: "Weather Alerts", screen: "routes", badge: "3" },
  { label: "Reports", screen: "reports" },
  { label: "Settings" },
];

function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className="brand">
      <img src={`${A}/1855135eaed7cd71.svg`} alt="" />
      <div>
        <strong className={inverse ? "text-white" : ""}>Smart Logistics</strong>
        <span className={inverse ? "muted-inverse" : ""}>FLEET OPERATIONS</span>
      </div>
    </div>
  );
}

function Button({
  children,
  onClick,
  variant = "primary",
  disabled = false,
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button type={type} className={`button ${variant}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function Alert({
  tone,
  title,
  children,
}: {
  tone: "warning" | "error" | "success" | "info";
  title: string;
  children?: React.ReactNode;
}) {
  const icon =
    tone === "success"
      ? "8c450f26f7d1d3f4.svg"
      : tone === "warning"
        ? "8f533a12a1e4bd56.svg"
        : tone === "info"
          ? "cc7167803a6b6b56.svg"
          : "5f386a8048426589.svg";
  return (
    <div className={`alert ${tone}`}>
      <img src={`${A}/${icon}`} alt="" />
      <div>
        <strong>{title}</strong>
        {children && <span>{children}</span>}
      </div>
    </div>
  );
}

function Login({ onSuccess }: { onSuccess: () => void }) {
  const [email, setEmail] = useState("neha.kapoor@smartlogistics.demo");
  const [password, setPassword] = useState("smartlogistics");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!email || !password) {
      setStatus("error");
      return;
    }
    setStatus("loading");
    window.setTimeout(() => {
      if (email === "neha.kapoor@smartlogistics.demo" && password === "smartlogistics") {
        onSuccess();
      } else {
        setStatus("error");
      }
    }, 750);
  };

  return (
    <main className="login-page">
      <Brand />
      <div className="login-layout">
        <section className="login-copy">
          <span className="eyebrow">BENGALURU FLEET OPERATIONS</span>
          <h1>Keep every delivery moving.</h1>
          <p>
            Monitor vehicles, coordinate drivers, compare routes and keep customers informed from
            one calm operations workspace.
          </p>
          <div className="login-stat-grid">
            <div>
              <strong>18</strong>
              <span>Active deliveries</span>
            </div>
            <div>
              <strong>94.2%</strong>
              <span>On-time rate</span>
            </div>
          </div>
        </section>
        <form className="card login-card" onSubmit={submit}>
          <div>
            <h2>Welcome back</h2>
            <p className="muted">Sign in to your fleet manager workspace.</p>
          </div>
          <label>
            Work email *
            <input
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              type="email"
              autoComplete="email"
            />
          </label>
          <label>
            Password *
            <div className="password-wrap">
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
              />
              <button
                type="button"
                aria-label="Show or hide password"
                onClick={() => setShowPassword((value) => !value)}
              >
                <img src={`${A}/c30a45c75acd45ae.svg`} alt="" />
              </button>
            </div>
          </label>
          {status === "error" && (
            <Alert tone="error" title="Email or password doesn’t match">
              Check your details and try again.
            </Alert>
          )}
          <div className="login-options">
            <label className="check">
              <input type="checkbox" /> Remember me
            </label>
            <button type="button" className="link-button">
              Forgot password?
            </button>
          </div>
          <Button type="submit" disabled={status === "loading"}>
            {status === "loading" ? "Signing in…" : "Sign In"}
          </Button>
          <p className="hint">Demo access is prefilled. Use the Sign In button to continue.</p>
        </form>
      </div>
    </main>
  );
}

function MapVisual({ compare = false }: { compare?: boolean }) {
  return (
    <div className={`map ${compare ? "map-compare" : ""}`}>
      <span className="map-note">Demo data • No live services connected</span>
      <img className="map-layer streets" src={`${A}/63e71f8f6862ac89.svg`} alt="" />
      <div className="park" />
      <img className="map-layer alternative" src={`${A}/287fe8e2a825ba01.png`} alt="" />
      <img className="map-layer road" src={`${A}/cccb6ad2dd90ece6.svg`} alt="" />
      <img className="map-layer rain" src={`${A}/0c6b4f3cc81ea990.svg`} alt="" />
      <img className="marker pickup" src={`${A}/0128b16e6d729d13.svg`} alt="" />
      <img className="marker destination" src={`${A}/099272629a9ad7de.svg`} alt="" />
      <img className="marker vehicle" src={`${A}/7982a60e583b1952.svg`} alt="" />
      <span className="place peenya">Peenya</span>
      <span className="place hebbal">Hebbal</span>
      <span className="place kr">KR Puram · Rain</span>
      <span className="place whitefield">Whitefield</span>
      <span className="place bengaluru">BENGALURU</span>
    </div>
  );
}

const deliveries = [
  ["SL-1048", "Aster Retail", "Arjun Mehta", "KA-01-MH-2048", "In Transit", "15:10"],
  ["SL-1047", "Nandi Foods", "Kavya Rao", "KA-03-MG-1182", "Assigned", "15:20"],
  ["SL-1046", "Lotus Pharma", "Imran Khan", "KA-05-MN-7321", "Delayed · Rain", "15:35"],
  ["SL-1045", "Urban Essentials", "Riya Nair", "KA-02-MK-9044", "Delivered", "14:18"],
];

function Overview({ navigate }: { navigate: (screen: Screen) => void }) {
  const metrics = [
    ["Total vehicles", "48", "32 on road · 14 ready · 2 service", "b3399418a29bd33c.svg"],
    ["Active deliveries", "18", "3 routes need attention", "05d70c15d6775b0d.svg"],
    ["Available drivers", "12", "Arjun is assigned to SL-1048", "7f684fc995e22ae5.svg"],
    ["On-time rate", "94.2%", "Last 30 days · +1.8 points", "d8a07d499414eb2e.svg"],
  ];
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Fleet overview</h1>
          <p>Bengaluru · 10 Oct 2026 · 14:25 IST</p>
        </div>
        <Button onClick={() => navigate("vehicles")}>＋ Create Delivery</Button>
      </header>
      <section className="metric-grid">
        {metrics.map(([label, value, detail, icon]) => (
          <article className="card metric-card" key={label}>
            <div className="metric-label">
              <span>{label}</span>
              <img src={`${A}/${icon}`} alt="" />
            </div>
            <strong>{value}</strong>
            <span className="muted">{detail}</span>
          </article>
        ))}
      </section>
      <button className="alert-button" onClick={() => navigate("routes")}>
        <Alert tone="warning" title="Heavy rain · 3 affected routes">
          KR Puram until 16:00. SL-1048 ETA revised to 15:10. Review alternatives before applying
          changes. <b>Review routes →</b>
        </Alert>
      </button>
      <section className="card section-card">
        <div>
          <h2>Fleet map</h2>
          <p className="muted">18 active deliveries · SL-1048 selected</p>
        </div>
        <MapVisual />
        <p className="legend">
          <b className="blue">━</b> Outer Ring Road &nbsp;&nbsp;
          <b className="amber">━</b> Rain segment &nbsp;&nbsp; ● Vehicle &nbsp; · Illustrative map,
          not navigation
        </p>
      </section>
      <section className="card section-card">
        <h2>Recent deliveries</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {["ID", "Customer", "Driver", "Vehicle", "Status", "ETA"].map((heading) => (
                  <th key={heading}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {deliveries.map((row, index) => (
                <tr
                  key={row[0]}
                  className={index === 0 ? "selected-row" : ""}
                  onClick={() => index === 0 && navigate("tracking")}
                >
                  {row.map((cell, cellIndex) => (
                    <td
                      key={cell}
                      className={
                        cellIndex === 4 && cell.startsWith("Delayed")
                          ? "amber"
                          : cellIndex === 4 && cell === "Delivered"
                            ? "green"
                            : ""
                      }
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="overview-bottom">
        <article className="card section-card">
          <h2>On-time trend</h2>
          <p className="muted">On-time deliveries · percent (0–100%)</p>
          <div className="chart">
            {[91, 94, 93, 96, 95, 94, 97].map((value, index) => (
              <div key={value + index}>
                <b>{value}%</b>
                <i style={{ height: `${value}px` }} className={index === 6 ? "today" : ""} />
                <span>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][index]}</span>
              </div>
            ))}
          </div>
        </article>
        <article className="card section-card workspace-card">
          <h2>Workspace navigation</h2>
          <p>
            Overview · Deliveries · Vehicles · Drivers · Live Tracking · Route Planning · Weather
            Alerts · Reports · Settings
          </p>
          <p className="muted">Select a section in the sidebar to explore the prototype.</p>
        </article>
      </section>
    </>
  );
}

function Routes({ navigate }: { navigate: (screen: Screen) => void }) {
  const [selection, setSelection] = useState<"outer" | "old">("outer");
  const rows = [
    ["Distance", "31.2 km", "35.8 km"],
    ["Base travel time", "58 min", "76 min"],
    ["Estimated extra rain delay", "12 min", "0 min additional"],
    ["Total estimated travel", "70 min", "76 min"],
    ["Arrival estimate (IST)", "15:10 (previous base 14:58)", "15:16"],
    ["Weather exposure", "Higher · Heavy rain at KR Puram", "Lower · Avoids affected segment"],
  ];
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Compare before you commit</h1>
          <p>Peenya Distribution Hub → Aster Retail / Whitefield · Draft SL-1048</p>
        </div>
      </header>
      <section className="route-top">
        <article className="card section-card">
          <h2>Visual comparison</h2>
          <MapVisual compare />
          <p className="legend">Solid blue: primary recommendation · Dashed: alternative</p>
        </article>
        <article className="card decision-card">
          <h2>Decision summary</h2>
          <Alert tone="info" title="Trade distance for lower weather risk">
            Old Madras Road is 4.6 km longer and 6 minutes slower, but avoids the rain-heavy KR
            Puram segment.
          </Alert>
          <p>
            Recommended: Outer Ring Road · Alternative: Old Madras Road. No route changes have been
            applied.
          </p>
          <Button onClick={() => setSelection("outer")}>
            {selection === "outer" ? "✓ " : ""}Select Outer Ring Road
          </Button>
          <Button variant="secondary" onClick={() => setSelection("old")}>
            {selection === "old" ? "✓ " : ""}Select Old Madras Road
          </Button>
        </article>
      </section>
      <section className="card section-card">
        <h2>Route comparison / Same 14:00 departure</h2>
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
          Estimates describe complete trips from the pickup, not remaining time after departure.
          Conditions are sample data.
        </p>
      </section>
      <div className="button-row">
        <Button variant="secondary" onClick={() => navigate("overview")}>
          Back to route planning
        </Button>
        <Button onClick={() => (selection === "old" ? navigate("reroute") : navigate("overview"))}>
          Continue with {selection === "old" ? "alternative" : "recommendation"}
        </Button>
      </div>
    </>
  );
}

function Reroute({ navigate }: { navigate: (screen: Screen) => void }) {
  const [confirmed, setConfirmed] = useState(false);
  if (confirmed) {
    return (
      <div className="center-state">
        <article className="card success-card">
          <Alert tone="success" title="Reroute confirmed">
            SL-1048 now follows Old Madras Road. Arjun and Aster Retail have received the updated
            15:16 estimate.
          </Alert>
          <h2>Route update complete</h2>
          <p className="muted">Distance 35.8 km · Lower weather exposure · ETA 15:16</p>
          <Button onClick={() => navigate("overview")}>Return to overview</Button>
        </article>
      </div>
    );
  }
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Reroute control & service fallback</h1>
          <p>Supporting route states · Baseline SL-1048 trip remains unchanged</p>
        </div>
      </header>
      <section className="reroute-grid">
        <article className="card section-card reroute-main">
          <h2>Confirm before applying reroute</h2>
          <span className="pill">• Hypothetical branch · At dispatch 14:00</span>
          <h1>Apply Old Madras Road?</h1>
          <p>SL-1048 · Arjun Mehta · KA-01-MH-2048 · Current route: Outer Ring Road</p>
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
                  ["Route", "Outer Ring Road", "Old Madras Road"],
                  ["Distance", "31.2 km", "35.8 km"],
                  ["Full-trip estimate", "70 min", "76 min"],
                  ["ETA at 14:00 dispatch", "15:10", "15:16"],
                  ["Weather exposure", "Higher", "Lower"],
                ].map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, index) =>
                      index === 0 ? <th key={cell}>{cell}</th> : <td key={cell}>{cell}</td>,
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Alert tone="warning" title="Customer arrival estimate would change">
            Applying this sample reroute would add 6 minutes and update the driver’s route.
          </Alert>
          <div className="button-row">
            <Button variant="secondary" onClick={() => navigate("routes")}>
              Keep current route
            </Button>
            <Button onClick={() => setConfirmed(true)}>Confirm Reroute</Button>
          </div>
        </article>
        <div className="stack">
          <article className="card section-card">
            <h2>Map unavailable</h2>
            <Alert tone="error" title="Can’t display the map">
              Use the text route summary below. Your selection is preserved.
            </Alert>
            <p>Peenya → Hebbal → Outer Ring Road → KR Puram → Whitefield · 31.2 km · 70 min</p>
            <Button variant="secondary">Retry map</Button>
          </article>
          <article className="card section-card">
            <h2>Weather unavailable</h2>
            <Alert tone="warning" title="Weather information could not be refreshed">
              Last sample: heavy rain at KR Puram until 16:00.
            </Alert>
            <Button variant="secondary">Retry weather</Button>
          </article>
        </div>
      </section>
    </>
  );
}

function Vehicles() {
  const [saved, setSaved] = useState(false);
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Add, edit & safely remove</h1>
          <p>Form examples with complete resource tabs · 10 Oct 2026</p>
        </div>
      </header>
      {saved && (
        <Alert tone="success" title="Vehicle details saved">
          KA-01-MH-2048 service date updated to 20 Nov 2026.
        </Alert>
      )}
      <section className="form-grid">
        <ResourceForm
          title="Add Vehicle / Required-field recovery"
          action="Add Vehicle"
          onSave={() => setSaved(true)}
        />
        <ResourceForm
          title="Edit Vehicle / KA-01-MH-2048"
          action="Save changes"
          onSave={() => setSaved(true)}
          edit
        />
        <ResourceForm
          title="Add Driver / Validation recovery"
          action="Add Driver"
          onSave={() => setSaved(true)}
          driver
        />
        <ResourceForm
          title="Edit Driver / Arjun Mehta"
          action="Save changes"
          onSave={() => setSaved(true)}
          driver
          edit
        />
      </section>
    </>
  );
}

function ResourceForm({
  title,
  action,
  onSave,
  driver = false,
  edit = false,
}: {
  title: string;
  action: string;
  onSave: () => void;
  driver?: boolean;
  edit?: boolean;
}) {
  return (
    <form
      className="card section-card resource-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <h2>{title}</h2>
      <div className="fields">
        <label>
          {driver ? "Full name *" : "Registration *"}
          <input
            defaultValue={
              driver ? (edit ? "Arjun Mehta" : "Sana Iyer") : edit ? "KA-01-MH-2048" : "KA-01"
            }
          />
        </label>
        <label>
          {driver ? "Contact number *" : "Vehicle type *"}
          <input
            defaultValue={driver ? (edit ? "+91 98765 20480" : "98765") : "Light commercial van"}
          />
        </label>
        <label>
          {driver ? "License number *" : "Capacity (kg) *"}
          <input
            defaultValue={driver ? (edit ? "KA-LCV-2048" : "KA-LCV-6621") : edit ? "1,200" : "0"}
          />
        </label>
        <label>
          {driver ? "License class *" : "Assigned driver"}
          <input defaultValue={driver ? "LCV" : edit ? "Arjun Mehta" : "Unassigned"} />
        </label>
        <label>
          {driver ? "License expiry *" : "Availability *"}
          <input
            defaultValue={
              driver
                ? edit
                  ? "31 Dec 2028"
                  : "01 Oct 2026"
                : edit
                  ? "On delivery · Locked until SL-1048 closes"
                  : "Available"
            }
          />
        </label>
        <label>
          {driver ? "Availability *" : "Service due date"}
          <input
            defaultValue={driver ? (edit ? "On delivery · SL-1048" : "Available") : "20 Nov 2026"}
          />
        </label>
      </div>
      {!edit && (
        <p className="field-error">
          {driver
            ? "Enter a valid 10-digit Indian mobile number."
            : "Use full registration format and capacity greater than 0."}
        </p>
      )}
      <div className="button-row">
        <Button variant="secondary">Cancel</Button>
        <Button type="submit">{action}</Button>
      </div>
    </form>
  );
}

function Reports() {
  const [state, setState] = useState<"idle" | "review" | "loading" | "done">("idle");
  useEffect(() => {
    if (state !== "loading") return;
    const timer = window.setTimeout(() => setState("done"), 900);
    return () => window.clearTimeout(timer);
  }, [state]);
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Reports</h1>
          <p>Review selected filters before export · No file is downloaded</p>
        </div>
      </header>
      <section className="report-grid">
        <article className="card section-card empty-report">
          <img src={`${A}/a989695f1ee0807b.svg`} alt="" />
          <h2>Delivery performance</h2>
          <p>Completed deliveries for 11 Sep–10 Oct 2026 · 1,240 rows</p>
          <Button onClick={() => setState("review")}>Export Report</Button>
        </article>
        <article className="card section-card">
          {state === "idle" && (
            <>
              <h2>Export report</h2>
              <p className="muted">
                Choose Export Report to review the selected period and format.
              </p>
            </>
          )}
          {state === "review" && (
            <>
              <span className="pill">• Simulated export</span>
              <h2>Export selected report?</h2>
              <p>
                Period: 11 Sep–10 Oct 2026 · Status: Completed · All outcomes · Format: CSV · Rows:
                1,240
              </p>
              <div className="button-row">
                <Button variant="secondary" onClick={() => setState("idle")}>
                  Cancel
                </Button>
                <Button onClick={() => setState("loading")}>Confirm simulated export</Button>
              </div>
            </>
          )}
          {state === "loading" && (
            <>
              <h2>Preparing export</h2>
              <Button disabled>Preparing report…</Button>
              <p className="muted">Please wait. Repeat requests are prevented.</p>
            </>
          )}
          {state === "done" && (
            <>
              <h2>Simulated export / Success</h2>
              <Alert tone="success" title="Report export prepared · Demo">
                smart-logistics_2026-09-11_2026-10-10.csv · 1,240 delivery records.
              </Alert>
              <Button variant="secondary" onClick={() => setState("idle")}>
                Back to Reports
              </Button>
            </>
          )}
        </article>
      </section>
    </>
  );
}

function Tracking({ navigate }: { navigate: (screen: Screen) => void }) {
  const [retrying, setRetrying] = useState(false);
  const retry = () => {
    setRetrying(true);
    window.setTimeout(() => setRetrying(false), 800);
  };
  return (
    <div className="tracking-view">
      <header className="tracking-header">
        <div>
          <b>Smart Logistics</b>
          <span>Customer</span>
        </div>
        <h1>Tracking unavailable</h1>
        <p>10 Oct 2026 · 14:25 IST</p>
      </header>
      <main className="tracking-content">
        <label>
          Tracking ID
          <input defaultValue="SL-1048" />
        </label>
        <Alert tone="error" title="Live position is temporarily unavailable">
          We can’t refresh this demo tracking view. This does not mean your delivery has stopped.
        </Alert>
        <article className="card section-card">
          <h2>Last known delivery status</h2>
          <span className="status-pill">• In Transit · Last known</span>
          <h1>Last estimate · 15:10 IST</h1>
          <p>Last updated 14:24 IST · Peenya → Aster Retail / Whitefield</p>
          <p className="muted">
            This estimate may be out of date. No precise vehicle position is shown while tracking is
            unavailable.
          </p>
          <Button onClick={retry} disabled={retrying}>
            {retrying ? "Retrying…" : "Retry tracking"}
          </Button>
          <Button variant="secondary" onClick={() => navigate("overview")}>
            View saved progress
          </Button>
        </article>
        <article className="card section-card">
          <h2>Need help?</h2>
          <p>
            Ask the dispatch team about arrival or receiving instructions. Quote SL-1048 so they can
            find your delivery.
          </p>
          <Button variant="secondary">Contact Support</Button>
          <p className="muted">
            Demo support desk · +91 80 4000 1048 · Support hours: 08:00–20:00 IST
          </p>
        </article>
      </main>
      <nav className="mobile-nav">
        {[
          ["ba979e3c1cdc72eb.svg", "Tracking"],
          ["35de2d523a7cba0a.svg", "Details"],
          ["1d6346817e791407.svg", "Support"],
        ].map(([icon, label]) => (
          <button key={label}>
            <img src={`${A}/${icon}`} alt="" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function Shell({
  screen,
  navigate,
  onSignOut,
}: {
  screen: Screen;
  navigate: (screen: Screen) => void;
  onSignOut: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  if (screen === "tracking") return <Tracking navigate={navigate} />;
  const labels: Record<Screen, string> = {
    overview: "Fleet Overview",
    routes: "Compare Routes",
    reroute: "Reroute Review",
    vehicles: "Resources",
    reports: "Reports",
    tracking: "Live Tracking",
  };
  return (
    <div className="app-shell">
      <aside className={menuOpen ? "sidebar open" : "sidebar"}>
        <Brand inverse />
        <nav>
          {navItems.map((item) => (
            <button
              key={item.label}
              className={
                item.screen === screen || (screen === "reroute" && item.screen === "routes")
                  ? "active"
                  : ""
              }
              onClick={() => {
                if (item.screen) navigate(item.screen);
                setMenuOpen(false);
              }}
            >
              {item.label}
              {item.badge && <span>{item.badge}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <p>
            BENGALURU WORKSPACE
            <br />
            Dispatch control
            <br />
            IST · 10 Oct 2026
          </p>
          <button onClick={onSignOut}>Sign out</button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMenuOpen((value) => !value)}>
            ☰ Menu
          </button>
          <div>
            <strong>{labels[screen]}</strong>
            <span>Operations / {labels[screen]}</span>
          </div>
          <time>10 Oct 2026 · 14:25 IST</time>
          <img src={`${A}/6f04ed97969da84b.svg`} alt="Notifications" />
          <div className="profile">
            <strong>Neha Kapoor</strong>
            <span>Fleet manager</span>
          </div>
        </header>
        <main className="page-content">
          {screen === "overview" && <Overview navigate={navigate} />}
          {screen === "routes" && <Routes navigate={navigate} />}
          {screen === "reroute" && <Reroute navigate={navigate} />}
          {screen === "vehicles" && <Vehicles />}
          {screen === "reports" && <Reports />}
        </main>
        <footer className="page-footer">
          Smart Logistics · Academic HCI design · Demo data • No live services connected
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  const [signedIn, setSignedIn] = useState(false);
  const [screen, setScreen] = useState<Screen>("overview");
  if (!signedIn) return <Login onSuccess={() => setSignedIn(true)} />;
  return (
    <Shell
      screen={screen}
      navigate={setScreen}
      onSignOut={() => {
        setSignedIn(false);
        setScreen("overview");
      }}
    />
  );
}
