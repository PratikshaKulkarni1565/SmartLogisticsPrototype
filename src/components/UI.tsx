import React from "react";

export const ASSETS = "/assets";

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className="brand">
      <img src={`${ASSETS}/1855135eaed7cd71.svg`} alt="" />
      <div>
        <strong className={inverse ? "text-white" : ""}>Smart Logistics</strong>
        <span className={inverse ? "muted-inverse" : ""}>FLEET OPERATIONS</span>
      </div>
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = "primary",
  disabled = false,
  type = "button",
  small = false,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  type?: "button" | "submit";
  small?: boolean;
}) {
  return (
    <button
      type={type}
      className={`button ${variant}${small ? " button-sm" : ""}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

export function Alert({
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
      <img src={`${ASSETS}/${icon}`} alt="" />
      <div>
        <strong>{title}</strong>
        {children && <span>{children}</span>}
      </div>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const lower = status.toLowerCase();
  const cls = lower.includes("delay") || lower.includes("maintenance") || lower.includes("high")
    ? "badge-amber"
    : lower.includes("deliver") && !lower.includes("on delivery")
      ? "badge-green"
      : lower.includes("available")
        ? "badge-green"
        : lower.includes("cancel") || lower.includes("off")
          ? "badge-red"
          : "badge-blue";
  return <span className={`status-chip ${cls}`}>{status}</span>;
}

export function MapVisual({
  compare = false,
  progressPct = 62,
  routeKey = "outer",
  rainActive = true,
  label = "Live SQLite telemetry",
}: {
  compare?: boolean;
  progressPct?: number;
  routeKey?: "outer" | "old";
  rainActive?: boolean;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, progressPct));
  const t = clamped / 100;
  // Interpolate between pickup (12.2%, 25%) and destination (81%, 73%)
  // Outer Ring Road arcs slightly higher via KR Puram; Old Madras Road arcs slightly lower
  const vehicleLeft = 12.2 + (81 - 12.2) * t;
  const arcOffset = routeKey === "old" ? Math.sin(t * Math.PI) * 10 : -Math.sin(t * Math.PI) * 6;
  const vehicleTop = Math.max(14, Math.min(82, 25 + (73 - 25) * t + arcOffset));

  return (
    <div className={`map ${compare ? "map-compare" : ""}`}>
      <span className="map-note">{label}</span>
      <img className="map-layer streets" src={`${ASSETS}/63e71f8f6862ac89.svg`} alt="" />
      <div className="park" />
      <img
        className="map-layer alternative"
        src={`${ASSETS}/287fe8e2a825ba01.png`}
        alt=""
        style={{ opacity: routeKey === "old" || compare ? 1 : 0.45 }}
      />
      <img
        className="map-layer road"
        src={`${ASSETS}/cccb6ad2dd90ece6.svg`}
        alt=""
        style={{ opacity: routeKey === "outer" || compare ? 1 : 0.45 }}
      />
      {rainActive && <img className="map-layer rain" src={`${ASSETS}/0c6b4f3cc81ea990.svg`} alt="" />}
      <img className="marker pickup" src={`${ASSETS}/0128b16e6d729d13.svg`} alt="Pickup hub" />
      <img
        className="marker destination"
        src={`${ASSETS}/099272629a9ad7de.svg`}
        alt="Destination"
      />
      <img
        className="marker vehicle"
        src={`${ASSETS}/7982a60e583b1952.svg`}
        alt="Vehicle position"
        style={{
          left: `${vehicleLeft.toFixed(1)}%`,
          top: `${vehicleTop.toFixed(1)}%`,
          transition: "left 450ms ease, top 450ms ease",
        }}
      />
      <span className="place peenya">Peenya</span>
      <span className="place hebbal">Hebbal</span>
      <span className="place kr">{rainActive ? "KR Puram · Rain" : "KR Puram · Clear"}</span>
      <span className="place whitefield">Whitefield</span>
      <span className="place bengaluru">BENGALURU</span>
    </div>
  );
}

export default Brand;
