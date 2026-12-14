import { useCallback, useEffect, useState } from "react";
import { api, getStoredToken } from "./api";
import Deliveries from "./components/Deliveries";
import Login from "./components/Login";
import Overview from "./components/Overview";
import Reports from "./components/Reports";
import Resources from "./components/Resources";
import { RerouteScreen, RoutesScreen, WeatherScreen } from "./components/RoutesAndWeather";
import Settings from "./components/Settings";
import Tracking from "./components/Tracking";
import { ASSETS, Brand } from "./components/UI";
import type { AppNotification, OverviewData, Screen, User } from "./types";

function Shell({
  user,
  onUserUpdated,
  onSignOut,
}: {
  user: User;
  onUserUpdated: (u: User) => void;
  onSignOut: () => void;
}) {
  const [screen, setScreen] = useState<Screen>("overview");
  const [selectedDeliveryId, setSelectedDeliveryId] = useState("SL-1048");
  const [proposedRouteKey, setProposedRouteKey] = useState<"outer" | "old">("old");
  const [menuOpen, setMenuOpen] = useState(false);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);

  const refreshAll = useCallback(async () => {
    try {
      const [ov, notifs] = await Promise.all([api.getOverview(), api.getNotifications()]);
      setOverview(ov);
      setNotifications(notifs.notifications);
      setUnreadCount(notifs.unreadCount);
    } catch {
      // handled at auth boundary if 401
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const navigate = (nextScreen: Screen, deliveryId?: string) => {
    if (deliveryId) setSelectedDeliveryId(deliveryId);
    setScreen(nextScreen);
    setMenuOpen(false);
    setNotifOpen(false);
  };

  if (screen === "tracking") {
    return (
      <Tracking
        initialTrackingId={selectedDeliveryId}
        navigate={(s) => navigate(s)}
        onRefreshOverview={refreshAll}
      />
    );
  }

  const navItems: { label: string; screen: Screen; badge?: string }[] = [
    { label: "Overview", screen: "overview" },
    { label: "Deliveries", screen: "deliveries" },
    { label: "Vehicles", screen: "vehicles" },
    { label: "Drivers", screen: "drivers" },
    { label: "Live Tracking", screen: "tracking" },
    { label: "Route Planning", screen: "routes" },
    {
      label: "Weather Alerts",
      screen: "weather",
      badge: overview && overview.activeAlertsCount > 0 ? String(overview.activeAlertsCount) : undefined,
    },
    { label: "Reports", screen: "reports" },
    { label: "Settings", screen: "settings" },
  ];

  const labels: Record<Screen, string> = {
    overview: "Fleet Overview",
    deliveries: "Deliveries",
    vehicles: "Vehicles",
    drivers: "Drivers",
    tracking: "Live Tracking",
    routes: "Route Planning",
    weather: "Weather Alerts",
    reroute: "Reroute Review",
    reports: "Reports",
    settings: "Settings",
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    await refreshAll();
  };

  const handleMarkRead = async (id: number) => {
    await api.markNotificationRead(id);
    await refreshAll();
  };

  return (
    <div className="app-shell">
      <aside className={menuOpen ? "sidebar open" : "sidebar"}>
        <Brand inverse />
        <nav>
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              className={
                item.screen === screen || (screen === "reroute" && item.screen === "routes")
                  ? "active"
                  : ""
              }
              onClick={() => navigate(item.screen)}
            >
              {item.label}
              {item.badge && <span>{item.badge}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <p>
            {(overview?.settings.workspaceName || "BENGALURU WORKSPACE").toUpperCase()}
            <br />
            Dispatch control
            <br />
            SQLite persistence active
          </p>
          <button type="button" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button
            type="button"
            className="menu-button"
            onClick={() => setMenuOpen((value) => !value)}
          >
            ☰ Menu
          </button>
          <div>
            <strong>{labels[screen]}</strong>
            <span>Operations / {labels[screen]}</span>
          </div>
          <time>
            {new Date().toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}{" "}
            ·{" "}
            {new Date().toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            })}{" "}
            IST
          </time>

          <div className="notif-wrap">
            <button
              type="button"
              className="notif-btn"
              aria-label="Notifications"
              onClick={() => setNotifOpen((v) => !v)}
            >
              <img src={`${ASSETS}/6f04ed97969da84b.svg`} alt="Notifications" />
              {unreadCount > 0 && <span className="notif-dot">{unreadCount}</span>}
            </button>

            {notifOpen && (
              <div className="card notif-popover">
                <div className="section-head-row">
                  <strong>Notifications ({unreadCount} unread)</strong>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="link-button"
                      onClick={handleMarkAllRead}
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="notif-list">
                  {notifications.length === 0 ? (
                    <p className="muted">No notifications yet.</p>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <div
                        key={n.id}
                        className={`notif-item ${n.read ? "read" : "unread"}`}
                        onClick={() => !n.read && handleMarkRead(n.id)}
                      >
                        <strong>{n.title}</strong>
                        <span>{n.message}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="profile">
            <strong>{user.name}</strong>
            <span>{user.role}</span>
          </div>
        </header>

        <main className="page-content">
          {!overview ? (
            <section className="card section-card">
              <h2>Loading workspace…</h2>
              <p className="muted">Connecting to Smart Logistics backend.</p>
            </section>
          ) : (
            <>
              {screen === "overview" && (
                <Overview
                  data={overview}
                  navigate={navigate}
                  selectedDeliveryId={selectedDeliveryId}
                  onSelectDelivery={setSelectedDeliveryId}
                />
              )}
              {screen === "deliveries" && (
                <Deliveries onRefreshOverview={refreshAll} navigate={navigate} />
              )}
              {screen === "vehicles" && (
                <Resources initialTab="vehicles" onRefreshOverview={refreshAll} />
              )}
              {screen === "drivers" && (
                <Resources initialTab="drivers" onRefreshOverview={refreshAll} />
              )}
              {screen === "routes" && (
                <RoutesScreen
                  deliveryId={selectedDeliveryId}
                  deliveries={overview.deliveries}
                  onSelectDelivery={setSelectedDeliveryId}
                  onStartReroute={(id, routeKey) => {
                    setSelectedDeliveryId(id);
                    setProposedRouteKey(routeKey);
                    setScreen("reroute");
                  }}
                  navigate={navigate}
                />
              )}
              {screen === "reroute" && (
                <RerouteScreen
                  deliveryId={selectedDeliveryId}
                  proposedRouteKey={proposedRouteKey}
                  onCompleted={refreshAll}
                  navigate={navigate}
                />
              )}
              {screen === "weather" && (
                <WeatherScreen onRefreshOverview={refreshAll} navigate={navigate} />
              )}
              {screen === "reports" && <Reports onRefreshOverview={refreshAll} />}
              {screen === "settings" && (
                <Settings
                  user={user}
                  onUserUpdated={onUserUpdated}
                  onRefreshOverview={refreshAll}
                />
              )}
            </>
          )}
        </main>

        <footer className="page-footer">
          Smart Logistics · {overview?.settings.workspaceName || "Bengaluru Operations"} · Connected
          to local SQLite REST API
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingSession(false);
      return;
    }
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingSession(false));
  }, []);

  if (checkingSession) {
    return (
      <main className="center-state">
        <div className="card success-card">
          <Brand />
          <p className="muted">Restoring workspace session…</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return <Login onSuccess={(loggedInUser) => setUser(loggedInUser)} />;
  }

  return (
    <Shell
      user={user}
      onUserUpdated={setUser}
      onSignOut={async () => {
        await api.logout();
        setUser(null);
      }}
    />
  );
}
