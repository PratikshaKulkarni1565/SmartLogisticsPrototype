import type {
  AppNotification,
  Delivery,
  Driver,
  OverviewData,
  RouteOption,
  SupportTicket,
  TrackingData,
  User,
  Vehicle,
  WeatherAlert,
  WorkspaceSettings,
} from "./types";

const TOKEN_KEY = "sl_auth_token";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null, rememberMe = false) {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    if (!token) return;
    if (rememberMe) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.setItem(TOKEN_KEY, token);
    }
  } catch {
    // ignore storage errors
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(path, { ...init, headers, credentials: "include" });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || "Unexpected server response" };
  }

  if (!res.ok) {
    const errMsg =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const api = {
  // Auth
  login: async (email: string, password: string, rememberMe: boolean) => {
    const res = await request<{ token: string; user: User; rememberMe: boolean }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password, rememberMe }),
    });
    setStoredToken(res.token, rememberMe);
    return res.user;
  },

  logout: async () => {
    try {
      await request("/api/auth/logout", { method: "POST" });
    } finally {
      setStoredToken(null);
    }
  },

  me: () => request<{ user: User }>("/api/auth/me"),

  forgotPassword: (email: string) =>
    request<{ ok: boolean; email: string; demoCode: string; message: string }>(
      "/api/auth/forgot-password",
      {
        method: "POST",
        body: JSON.stringify({ email }),
      },
    ),

  resetPassword: (email: string, code: string, newPassword: string) =>
    request<{ ok: boolean; message: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ email, code, newPassword }),
    }),

  updateProfile: (payload: { name: string; role: string; newPassword?: string }) =>
    request<{ user: User }>("/api/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // Overview
  getOverview: () => request<OverviewData>("/api/overview"),

  // Deliveries
  getDeliveries: (params?: { status?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.q) qs.set("q", params.q);
    const query = qs.toString();
    return request<{ deliveries: Delivery[] }>(`/api/deliveries${query ? `?${query}` : ""}`);
  },

  createDelivery: (payload: {
    customer: string;
    pickup_hub: string;
    destination: string;
    driver_id: number | null;
    vehicle_id: number | null;
    weight_kg: number;
    route_key: "outer" | "old";
    departure_time: string;
    status?: string;
    notes?: string;
  }) =>
    request<{ delivery: Delivery }>("/api/deliveries", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateDelivery: (
    id: string,
    payload: Partial<{
      status: string;
      driver_id: number | null;
      vehicle_id: number | null;
      eta: string;
      notes: string;
      progress_pct: number;
    }>,
  ) =>
    request<{ delivery: Delivery }>(`/api/deliveries/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteDelivery: (id: string) =>
    request<{ ok: boolean }>(`/api/deliveries/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  getRouteOptions: (id: string) =>
    request<{ delivery: Delivery; options: { outer: RouteOption; old: RouteOption } }>(
      `/api/deliveries/${encodeURIComponent(id)}/route-options`,
    ),

  rerouteDelivery: (id: string, route_key: "outer" | "old") =>
    request<{ delivery: Delivery; appliedRoute: RouteOption }>(
      `/api/deliveries/${encodeURIComponent(id)}/reroute`,
      {
        method: "POST",
        body: JSON.stringify({ route_key }),
      },
    ),

  // Vehicles
  getVehicles: () => request<{ vehicles: Vehicle[] }>("/api/vehicles"),

  createVehicle: (payload: {
    registration: string;
    vehicle_type: string;
    capacity_kg: number;
    availability: string;
    service_due_date: string;
    assigned_driver_id: number | null;
  }) =>
    request<{ vehicle: Vehicle }>("/api/vehicles", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateVehicle: (id: number, payload: Partial<Vehicle>) =>
    request<{ vehicle: Vehicle }>(`/api/vehicles/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteVehicle: (id: number) =>
    request<{ ok: boolean }>(`/api/vehicles/${id}`, { method: "DELETE" }),

  // Drivers
  getDrivers: () => request<{ drivers: Driver[] }>("/api/drivers"),

  createDriver: (payload: {
    full_name: string;
    contact_number: string;
    license_number: string;
    license_class: string;
    license_expiry: string;
    availability: string;
  }) =>
    request<{ driver: Driver }>("/api/drivers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateDriver: (id: number, payload: Partial<Driver>) =>
    request<{ driver: Driver }>(`/api/drivers/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteDriver: (id: number) =>
    request<{ ok: boolean }>(`/api/drivers/${id}`, { method: "DELETE" }),

  // Tracking
  getTracking: (id: string) =>
    request<{ tracking: TrackingData }>(`/api/tracking/${encodeURIComponent(id)}`),

  retryTracking: (id: string) =>
    request<{ tracking: TrackingData }>(`/api/tracking/${encodeURIComponent(id)}/retry`, {
      method: "POST",
    }),

  toggleTrackingSignal: (id: string) =>
    request<{ tracking: TrackingData }>(`/api/tracking/${encodeURIComponent(id)}/toggle-signal`, {
      method: "POST",
    }),

  tickTracking: (id: string) =>
    request<{ tracking: TrackingData }>(`/api/tracking/${encodeURIComponent(id)}/tick`, {
      method: "POST",
    }),

  submitSupportTicket: (id: string, senderName: string, message: string) =>
    request<{ ticket: SupportTicket }>(`/api/tracking/${encodeURIComponent(id)}/support`, {
      method: "POST",
      body: JSON.stringify({ senderName, message }),
    }),

  getSupportTickets: () => request<{ tickets: SupportTicket[] }>("/api/support-tickets"),

  // Weather
  getWeather: () =>
    request<{ alerts: WeatherAlert[]; activeCount: number; fallbackMode: boolean }>("/api/weather"),

  refreshWeather: () =>
    request<{ refreshedAt: string; alerts: WeatherAlert[]; activeCount: number }>(
      "/api/weather/refresh",
      { method: "POST" },
    ),

  createWeatherAlert: (payload: {
    title: string;
    corridor: string;
    severity: string;
    description: string;
    valid_until: string;
    delay_minutes: number;
  }) =>
    request<{ alert: WeatherAlert }>("/api/weather", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  toggleWeatherAlert: (id: number, active?: boolean) =>
    request<{ alert: WeatherAlert }>(`/api/weather/${id}`, {
      method: "PATCH",
      body: JSON.stringify(active === undefined ? {} : { active }),
    }),

  // Reports
  getReportSummary: (params: { from: string; to: string; status: string }) => {
    const qs = new URLSearchParams(params).toString();
    return request<{
      period: { from: string; to: string };
      statusFilter: string;
      totalRows: number;
      liveRowsCount: number;
      onTimeSampleCount: number;
      rows: Delivery[];
    }>(`/api/reports/summary?${qs}`);
  },

  downloadReport: async (params: {
    from: string;
    to: string;
    status: string;
    format: "csv" | "json";
  }) => {
    const qs = new URLSearchParams(params).toString();
    const token = getStoredToken();
    const res = await fetch(`/api/reports/export?${qs}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      credentials: "include",
    });
    if (!res.ok) {
      throw new Error("Failed to export report.");
    }
    const blob = await res.blob();
    const filename = `smart-logistics_${params.from}_${params.to}.${params.format}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return filename;
  },

  // Notifications & Settings
  getNotifications: () =>
    request<{ notifications: AppNotification[]; unreadCount: number }>("/api/notifications"),

  markNotificationRead: (id: number) =>
    request<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: "PATCH" }),

  markAllNotificationsRead: () =>
    request<{ ok: boolean }>("/api/notifications/read-all", { method: "POST" }),

  getSettings: () => request<{ settings: WorkspaceSettings }>("/api/settings"),

  updateSettings: (payload: Partial<WorkspaceSettings>) =>
    request<{ settings: WorkspaceSettings }>("/api/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  resetDemoData: () => request<{ ok: boolean; overview: OverviewData }>("/api/system/reset", { method: "POST" }),
};
