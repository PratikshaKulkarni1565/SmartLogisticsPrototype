export type Screen =
  | "overview"
  | "deliveries"
  | "vehicles"
  | "drivers"
  | "tracking"
  | "routes"
  | "weather"
  | "reroute"
  | "reports"
  | "settings";

export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

export interface Vehicle {
  id: number;
  registration: string;
  vehicle_type: string;
  capacity_kg: number;
  availability: "Available" | "On delivery" | "Maintenance";
  service_due_date: string;
  assigned_driver_id: number | null;
  assigned_driver_name?: string | null;
  active_delivery_id?: string | null;
}

export interface Driver {
  id: number;
  full_name: string;
  contact_number: string;
  license_number: string;
  license_class: "LCV" | "MCV" | "HCV" | string;
  license_expiry: string;
  availability: "Available" | "On delivery" | "Off duty";
  active_delivery_id?: string | null;
}

export interface Delivery {
  id: string;
  customer: string;
  pickup_hub: string;
  destination: string;
  driver_id: number | null;
  vehicle_id: number | null;
  driver_name: string | null;
  driver_contact: string | null;
  vehicle_registration: string | null;
  vehicle_type: string | null;
  vehicle_capacity_kg: number | null;
  status: "Assigned" | "In Transit" | "Delayed · Rain" | "Delivered" | "Cancelled";
  weight_kg: number;
  route_key: "outer" | "old";
  route_name: string;
  distance_km: number;
  base_travel_min: number;
  rain_delay_min: number;
  total_travel_min: number;
  departure_time: string;
  eta: string;
  base_eta: string;
  weather_exposure: "Higher" | "Moderate" | "Lower";
  progress_pct: number;
  current_corridor: string;
  speed_kmh: number;
  tracking_online: number;
  notes: string;
  delivery_date: string;
  on_time: number;
  updated_at: string;
}

export interface WeatherAlert {
  id: number;
  title: string;
  corridor: string;
  severity: "High" | "Medium" | "Low";
  description: string;
  valid_until: string;
  delay_minutes: number;
  active: number;
  created_at: string;
}

export interface AppNotification {
  id: number;
  tone: "info" | "warning" | "success" | "error";
  title: string;
  message: string;
  read: number;
  created_at: string;
}

export interface SupportTicket {
  id: number;
  tracking_id: string;
  sender_name: string;
  message: string;
  status: string;
  created_at: string;
}

export interface WorkspaceSettings {
  workspaceName: string;
  dispatchHub: string;
  defaultRouteStrategy: string;
  rainDelayThresholdMin: string;
  telemetryIntervalSec: string;
  autoNotifyCustomers: string;
  mapFallbackMode: string;
  weatherFallbackMode: string;
  [key: string]: string;
}

export interface OverviewData {
  metrics: {
    totalVehicles: number;
    onRoadVehicles: number;
    readyVehicles: number;
    maintenanceVehicles: number;
    activeDeliveriesCount: number;
    attentionCount: number;
    availableDrivers: number;
    totalDrivers: number;
    featuredDriverNote: string;
    onTimeRate: number;
  };
  activeAlerts: WeatherAlert[];
  activeAlertsCount: number;
  unreadNotificationsCount: number;
  deliveries: Delivery[];
  weeklyTrend: { day: string; date: string; percent: number }[];
  settings: WorkspaceSettings;
}

export interface RouteOption {
  key: "outer" | "old";
  name: string;
  distance_km: number;
  base_travel_min: number;
  rain_delay_min: number;
  total_travel_min: number;
  base_eta: string;
  eta: string;
  weather_exposure: string;
  exposure_level: "Higher" | "Moderate" | "Lower";
}

export interface TrackingCheckpoint {
  name: string;
  threshold: number;
  time: string;
  reached: boolean;
}

export interface TrackingData {
  id: string;
  customer: string;
  pickup_hub: string;
  destination: string;
  status: string;
  driver_name: string;
  driver_contact: string;
  vehicle_registration: string;
  vehicle_type: string;
  route_key: "outer" | "old";
  route_name: string;
  distance_km: number;
  departure_time: string;
  eta: string;
  base_eta: string;
  rain_delay_min: number;
  weather_exposure: string;
  progress_pct: number;
  current_corridor: string;
  speed_kmh: number;
  tracking_online: boolean;
  notes: string;
  updated_at: string;
  checkpoints: TrackingCheckpoint[];
}
