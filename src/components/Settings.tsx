import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import type { SupportTicket, User, WorkspaceSettings } from "../types";
import { Alert, Button, StatusPill } from "./UI";

export default function Settings({
  user,
  onUserUpdated,
  onRefreshOverview,
}: {
  user: User;
  onUserUpdated: (user: User) => void;
  onRefreshOverview: () => void;
}) {
  const [settings, setSettings] = useState<WorkspaceSettings | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState(user.role);
  const [newPassword, setNewPassword] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; title: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const loadData = async () => {
    const [setRes, ticRes] = await Promise.all([api.getSettings(), api.getSupportTickets()]);
    setSettings(setRes.settings);
    setTickets(ticRes.tickets);
  };

  useEffect(() => {
    loadData();
  }, []);

  const saveWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.updateSettings(settings);
      setSettings(res.settings);
      setFeedback({ tone: "success", title: "Workspace settings saved" });
      onRefreshOverview();
    } catch (err) {
      setFeedback({
        tone: "error",
        title: err instanceof Error ? err.message : "Failed to save settings.",
      });
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.updateProfile({
        name: name.trim(),
        role: role.trim(),
        ...(newPassword ? { newPassword } : {}),
      });
      onUserUpdated(res.user);
      setNewPassword("");
      setFeedback({ tone: "success", title: "Account profile updated" });
    } catch (err) {
      setFeedback({
        tone: "error",
        title: err instanceof Error ? err.message : "Could not update profile.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await api.resetDemoData();
      await loadData();
      onRefreshOverview();
      setFeedback({ tone: "success", title: "Database restored to initial Bengaluru demo state" });
    } catch (err) {
      setFeedback({
        tone: "error",
        title: err instanceof Error ? err.message : "Failed to reset demo data.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Settings</h1>
          <p>Workspace configuration, manager account, customer support inbox & demo reset</p>
        </div>
        <Button variant="secondary" onClick={handleResetDemo} disabled={busy}>
          Reset Demo Data
        </Button>
      </header>

      {feedback && <Alert tone={feedback.tone} title={feedback.title} />}

      <section className="form-grid">
        {settings && (
          <form className="card section-card resource-form" onSubmit={saveWorkspace}>
            <h2>Dispatch & Operations Preferences</h2>
            <div className="fields">
              <label>
                Workspace name
                <input
                  value={settings.workspaceName || ""}
                  onChange={(e) =>
                    setSettings({ ...settings, workspaceName: e.target.value })
                  }
                />
              </label>
              <label>
                Primary dispatch hub
                <input
                  value={settings.dispatchHub || ""}
                  onChange={(e) =>
                    setSettings({ ...settings, dispatchHub: e.target.value })
                  }
                />
              </label>
              <label>
                Default routing strategy
                <select
                  value={settings.defaultRouteStrategy || "balanced"}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultRouteStrategy: e.target.value })
                  }
                >
                  <option value="balanced">Balanced (ETA + Weather)</option>
                  <option value="fastest">Fastest dry-weather ETA</option>
                  <option value="safest">Lowest weather risk</option>
                </select>
              </label>
              <label>
                Rain delay alert threshold (min)
                <input
                  type="number"
                  min={1}
                  value={settings.rainDelayThresholdMin || "10"}
                  onChange={(e) =>
                    setSettings({ ...settings, rainDelayThresholdMin: e.target.value })
                  }
                />
              </label>
              <label>
                Telemetry refresh interval (sec)
                <input
                  type="number"
                  min={2}
                  value={settings.telemetryIntervalSec || "5"}
                  onChange={(e) =>
                    setSettings({ ...settings, telemetryIntervalSec: e.target.value })
                  }
                />
              </label>
              <label>
                Auto-notify customers on reroute
                <select
                  value={settings.autoNotifyCustomers || "true"}
                  onChange={(e) =>
                    setSettings({ ...settings, autoNotifyCustomers: e.target.value })
                  }
                >
                  <option value="true">Enabled</option>
                  <option value="false">Manual review only</option>
                </select>
              </label>
            </div>
            <div className="button-row">
              <Button type="submit" disabled={busy}>
                Save Workspace Settings
              </Button>
            </div>
          </form>
        )}

        <form className="card section-card resource-form" onSubmit={saveProfile}>
          <h2>Manager Profile ({user.email})</h2>
          <div className="fields">
            <label>
              Display name
              <input value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <label>
              Role title
              <input value={role} onChange={(e) => setRole(e.target.value)} required />
            </label>
          </div>
          <label>
            New password (leave blank to keep current)
            <input
              type="password"
              placeholder="Minimum 6 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </label>
          <div className="button-row">
            <Button type="submit" disabled={busy}>
              Update Profile
            </Button>
          </div>
        </form>
      </section>

      <section className="card section-card">
        <h2>Customer Support Messages ({tickets.length})</h2>
        {tickets.length === 0 ? (
          <p className="muted">
            No customer support messages yet. Messages submitted from Live Tracking appear here.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tracking ID</th>
                  <th>Sender</th>
                  <th>Message</th>
                  <th>Status</th>
                  <th>Received</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}>
                    <th>{t.tracking_id}</th>
                    <td>{t.sender_name}</td>
                    <td>{t.message}</td>
                    <td>
                      <StatusPill status={t.status} />
                    </td>
                    <td>{new Date(t.created_at).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
