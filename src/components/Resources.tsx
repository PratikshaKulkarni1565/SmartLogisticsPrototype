import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import type { Driver, Vehicle } from "../types";
import { Alert, Button, StatusPill } from "./UI";

export default function Resources({
  initialTab = "vehicles",
  onRefreshOverview,
}: {
  initialTab?: "vehicles" | "drivers";
  onRefreshOverview: () => void;
}) {
  const [tab, setTab] = useState<"vehicles" | "drivers">(initialTab);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error" | "warning";
    title: string;
    text?: string;
  } | null>(null);

  // Selected items for editing
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);

  // Add Vehicle state
  const [newReg, setNewReg] = useState("");
  const [newVehType, setNewVehType] = useState("Light commercial van");
  const [newCapacity, setNewCapacity] = useState("1200");
  const [newVehDriverId, setNewVehDriverId] = useState("");
  const [newVehAvail, setNewVehAvail] = useState("Available");
  const [newServiceDate, setNewServiceDate] = useState("2026-12-15");
  const [vehError, setVehError] = useState("");

  // Edit Vehicle state
  const [editReg, setEditReg] = useState("");
  const [editVehType, setEditVehType] = useState("");
  const [editCapacity, setEditCapacity] = useState("");
  const [editVehDriverId, setEditVehDriverId] = useState("");
  const [editVehAvail, setEditVehAvail] = useState("");
  const [editServiceDate, setEditServiceDate] = useState("");

  // Add Driver state
  const [newDrvName, setNewDrvName] = useState("");
  const [newDrvPhone, setNewDrvPhone] = useState("");
  const [newLicenseNo, setNewLicenseNo] = useState("");
  const [newLicenseClass, setNewLicenseClass] = useState("LCV");
  const [newLicenseExpiry, setNewLicenseExpiry] = useState("2028-12-31");
  const [newDrvAvail, setNewDrvAvail] = useState("Available");
  const [drvError, setDrvError] = useState("");

  // Edit Driver state
  const [editDrvName, setEditDrvName] = useState("");
  const [editDrvPhone, setEditDrvPhone] = useState("");
  const [editLicenseNo, setEditLicenseNo] = useState("");
  const [editLicenseClass, setEditLicenseClass] = useState("");
  const [editLicenseExpiry, setEditLicenseExpiry] = useState("");
  const [editDrvAvail, setEditDrvAvail] = useState("");

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadResources = async () => {
    try {
      const [vRes, dRes] = await Promise.all([api.getVehicles(), api.getDrivers()]);
      setVehicles(vRes.vehicles);
      setDrivers(dRes.drivers);

      if (!editingVehicle && vRes.vehicles.length > 0) {
        const defaultV = vRes.vehicles.find((v) => v.registration === "KA-01-MH-2048") || vRes.vehicles[0];
        selectVehicleForEdit(defaultV);
      }
      if (!editingDriver && dRes.drivers.length > 0) {
        const defaultD = dRes.drivers.find((d) => d.full_name === "Arjun Mehta") || dRes.drivers[0];
        selectDriverForEdit(defaultD);
      }
    } catch (err) {
      setFeedback({
        tone: "error",
        title: "Failed to load fleet resources",
        text: err instanceof Error ? err.message : undefined,
      });
    }
  };

  useEffect(() => {
    loadResources();
  }, []);

  const selectVehicleForEdit = (v: Vehicle) => {
    setEditingVehicle(v);
    setEditReg(v.registration);
    setEditVehType(v.vehicle_type);
    setEditCapacity(String(v.capacity_kg));
    setEditVehDriverId(v.assigned_driver_id ? String(v.assigned_driver_id) : "");
    setEditVehAvail(v.availability);
    setEditServiceDate(v.service_due_date);
  };

  const selectDriverForEdit = (d: Driver) => {
    setEditingDriver(d);
    setEditDrvName(d.full_name);
    setEditDrvPhone(d.contact_number);
    setEditLicenseNo(d.license_number);
    setEditLicenseClass(d.license_class);
    setEditLicenseExpiry(d.license_expiry);
    setEditDrvAvail(d.availability);
  };

  const handleAddVehicle = async (e: FormEvent) => {
    e.preventDefault();
    setVehError("");
    setFeedback(null);
    const reg = newReg.trim().toUpperCase();
    const cap = Number(newCapacity);
    if (!/^[A-Z]{2}-\d{2}-[A-Z]{1,2}-\d{4}$/.test(reg)) {
      setVehError("Use full registration format (e.g. KA-01-MH-9920) and capacity greater than 0.");
      return;
    }
    if (!Number.isFinite(cap) || cap <= 0) {
      setVehError("Capacity (kg) must be greater than 0.");
      return;
    }

    try {
      await api.createVehicle({
        registration: reg,
        vehicle_type: newVehType.trim(),
        capacity_kg: cap,
        availability: newVehAvail,
        service_due_date: newServiceDate,
        assigned_driver_id: newVehDriverId ? Number(newVehDriverId) : null,
      });
      setNewReg("");
      setFeedback({ tone: "success", title: `Vehicle ${reg} added to fleet` });
      await loadResources();
      onRefreshOverview();
    } catch (err) {
      setVehError(err instanceof Error ? err.message : "Could not add vehicle.");
    }
  };

  const handleSaveVehicle = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;
    setFeedback(null);
    try {
      const res = await api.updateVehicle(editingVehicle.id, {
        registration: editReg.trim().toUpperCase(),
        vehicle_type: editVehType.trim(),
        capacity_kg: Number(editCapacity),
        availability: editVehAvail as Vehicle["availability"],
        service_due_date: editServiceDate,
        assigned_driver_id: editVehDriverId ? Number(editVehDriverId) : null,
      });
      setFeedback({
        tone: "success",
        title: "Vehicle details saved",
        text: `${res.vehicle.registration} updated (service due ${res.vehicle.service_due_date}).`,
      });
      await loadResources();
      onRefreshOverview();
    } catch (err) {
      setFeedback({
        tone: "error",
        title: "Update blocked",
        text: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDeleteVehicle = async (v: Vehicle) => {
    setFeedback(null);
    try {
      await api.deleteVehicle(v.id);
      setFeedback({ tone: "success", title: `Vehicle ${v.registration} safely removed` });
      if (editingVehicle?.id === v.id) setEditingVehicle(null);
      await loadResources();
      onRefreshOverview();
    } catch (err) {
      setFeedback({
        tone: "error",
        title: `Cannot remove ${v.registration}`,
        text: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleAddDriver = async (e: FormEvent) => {
    e.preventDefault();
    setDrvError("");
    setFeedback(null);
    const digits = newDrvPhone.replace(/\D/g, "");
    const ten = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
    if (!/^[6-9]\d{9}$/.test(ten)) {
      setDrvError("Enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210).");
      return;
    }

    try {
      const res = await api.createDriver({
        full_name: newDrvName.trim(),
        contact_number: newDrvPhone.trim(),
        license_number: newLicenseNo.trim().toUpperCase(),
        license_class: newLicenseClass,
        license_expiry: newLicenseExpiry,
        availability: newDrvAvail,
      });
      setNewDrvName("");
      setNewDrvPhone("");
      setNewLicenseNo("");
      setFeedback({ tone: "success", title: `Driver ${res.driver.full_name} added` });
      await loadResources();
      onRefreshOverview();
    } catch (err) {
      setDrvError(err instanceof Error ? err.message : "Could not add driver.");
    }
  };

  const handleSaveDriver = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingDriver) return;
    setFeedback(null);
    try {
      const res = await api.updateDriver(editingDriver.id, {
        full_name: editDrvName.trim(),
        contact_number: editDrvPhone.trim(),
        license_number: editLicenseNo.trim().toUpperCase(),
        license_class: editLicenseClass,
        license_expiry: editLicenseExpiry,
        availability: editDrvAvail as Driver["availability"],
      });
      setFeedback({
        tone: "success",
        title: "Driver details saved",
        text: `${res.driver.full_name} (${res.driver.contact_number}) updated.`,
      });
      await loadResources();
      onRefreshOverview();
    } catch (err) {
      setFeedback({
        tone: "error",
        title: "Update blocked",
        text: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDeleteDriver = async (d: Driver) => {
    setFeedback(null);
    try {
      await api.deleteDriver(d.id);
      setFeedback({ tone: "success", title: `Driver ${d.full_name} safely removed` });
      if (editingDriver?.id === d.id) setEditingDriver(null);
      await loadResources();
      onRefreshOverview();
    } catch (err) {
      setFeedback({
        tone: "error",
        title: `Cannot remove ${d.full_name}`,
        text: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const filteredVehicles = vehicles.filter((v) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      v.registration.toLowerCase().includes(q) ||
      v.vehicle_type.toLowerCase().includes(q) ||
      (v.assigned_driver_name || "").toLowerCase().includes(q)
    );
  });

  const filteredDrivers = drivers.filter((d) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      d.full_name.toLowerCase().includes(q) ||
      d.license_number.toLowerCase().includes(q) ||
      d.contact_number.toLowerCase().includes(q)
    );
  });

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>{tab === "vehicles" ? "Vehicles" : "Drivers"} · Add, edit & safely remove</h1>
          <p>Active assignments are locked automatically until their delivery closes</p>
        </div>
        <div className="pill-tabs">
          <button
            type="button"
            className={`tab-pill ${tab === "vehicles" ? "active" : ""}`}
            onClick={() => setTab("vehicles")}
          >
            Vehicles ({vehicles.length})
          </button>
          <button
            type="button"
            className={`tab-pill ${tab === "drivers" ? "active" : ""}`}
            onClick={() => setTab("drivers")}
          >
            Drivers ({drivers.length})
          </button>
        </div>
      </header>

      {feedback && (
        <Alert tone={feedback.tone} title={feedback.title}>
          {feedback.text}
        </Alert>
      )}

      {tab === "vehicles" ? (
        <>
          <section className="card section-card">
            <div className="section-head-row">
              <h2>Fleet vehicles</h2>
              <input
                className="inline-search"
                placeholder="Search registration, type, driver…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Registration</th>
                    <th>Type</th>
                    <th>Capacity</th>
                    <th>Assigned driver</th>
                    <th>Availability</th>
                    <th>Service due</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVehicles.map((v) => (
                    <tr
                      key={v.id}
                      className={editingVehicle?.id === v.id ? "selected-row" : ""}
                      onClick={() => selectVehicleForEdit(v)}
                    >
                      <th>{v.registration}</th>
                      <td>{v.vehicle_type}</td>
                      <td>{v.capacity_kg.toLocaleString()} kg</td>
                      <td>{v.assigned_driver_name || "Unassigned"}</td>
                      <td>
                        <StatusPill status={v.availability} />
                        {v.active_delivery_id && (
                          <div className="hint">Locked · {v.active_delivery_id}</div>
                        )}
                      </td>
                      <td>{v.service_due_date}</td>
                      <td>
                        <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => selectVehicleForEdit(v)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="link-button danger-link"
                            onClick={() => handleDeleteVehicle(v)}
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="form-grid">
            <form className="card section-card resource-form" onSubmit={handleAddVehicle}>
              <h2>Add Vehicle</h2>
              <div className="fields">
                <label>
                  Registration *
                  <input
                    placeholder="KA-01-MH-9920"
                    value={newReg}
                    onChange={(e) => setNewReg(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Vehicle type *
                  <input
                    value={newVehType}
                    onChange={(e) => setNewVehType(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Capacity (kg) *
                  <input
                    type="number"
                    min={1}
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Assigned driver
                  <select
                    value={newVehDriverId}
                    onChange={(e) => setNewVehDriverId(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Availability *
                  <select
                    value={newVehAvail}
                    onChange={(e) => setNewVehAvail(e.target.value)}
                  >
                    <option value="Available">Available</option>
                    <option value="Maintenance">Maintenance</option>
                  </select>
                </label>
                <label>
                  Service due date
                  <input
                    type="date"
                    value={newServiceDate}
                    onChange={(e) => setNewServiceDate(e.target.value)}
                  />
                </label>
              </div>
              {vehError && <p className="field-error">{vehError}</p>}
              <div className="button-row">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setNewReg("");
                    setVehError("");
                  }}
                >
                  Clear
                </Button>
                <Button type="submit">Add Vehicle</Button>
              </div>
            </form>

            {editingVehicle && (
              <form className="card section-card resource-form" onSubmit={handleSaveVehicle}>
                <h2>Edit Vehicle / {editingVehicle.registration}</h2>
                <div className="fields">
                  <label>
                    Registration *
                    <input value={editReg} onChange={(e) => setEditReg(e.target.value)} required />
                  </label>
                  <label>
                    Vehicle type *
                    <input
                      value={editVehType}
                      onChange={(e) => setEditVehType(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Capacity (kg) *
                    <input
                      type="number"
                      min={1}
                      value={editCapacity}
                      onChange={(e) => setEditCapacity(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Assigned driver
                    <select
                      value={editVehDriverId}
                      onChange={(e) => setEditVehDriverId(e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.full_name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Availability *
                    <select
                      value={editVehAvail}
                      onChange={(e) => setEditVehAvail(e.target.value)}
                    >
                      <option value="Available">Available</option>
                      <option value="On delivery">On delivery</option>
                      <option value="Maintenance">Maintenance</option>
                    </select>
                  </label>
                  <label>
                    Service due date
                    <input
                      type="date"
                      value={editServiceDate}
                      onChange={(e) => setEditServiceDate(e.target.value)}
                    />
                  </label>
                </div>
                {editingVehicle.active_delivery_id && (
                  <p className="hint amber">
                    Locked on delivery {editingVehicle.active_delivery_id}. Service date & type can
                    still be updated.
                  </p>
                )}
                <div className="button-row">
                  <Button
                    variant="danger"
                    onClick={() => handleDeleteVehicle(editingVehicle)}
                  >
                    Remove Vehicle
                  </Button>
                  <Button type="submit">Save changes</Button>
                </div>
              </form>
            )}
          </section>
        </>
      ) : (
        <>
          <section className="card section-card">
            <div className="section-head-row">
              <h2>Fleet drivers</h2>
              <input
                className="inline-search"
                placeholder="Search name, license, phone…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Full name</th>
                    <th>Contact</th>
                    <th>License no.</th>
                    <th>Class</th>
                    <th>Expiry</th>
                    <th>Availability</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDrivers.map((d) => (
                    <tr
                      key={d.id}
                      className={editingDriver?.id === d.id ? "selected-row" : ""}
                      onClick={() => selectDriverForEdit(d)}
                    >
                      <th>{d.full_name}</th>
                      <td>{d.contact_number}</td>
                      <td>{d.license_number}</td>
                      <td>{d.license_class}</td>
                      <td>{d.license_expiry}</td>
                      <td>
                        <StatusPill status={d.availability} />
                        {d.active_delivery_id && (
                          <div className="hint">Locked · {d.active_delivery_id}</div>
                        )}
                      </td>
                      <td>
                        <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => selectDriverForEdit(d)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="link-button danger-link"
                            onClick={() => handleDeleteDriver(d)}
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="form-grid">
            <form className="card section-card resource-form" onSubmit={handleAddDriver}>
              <h2>Add Driver</h2>
              <div className="fields">
                <label>
                  Full name *
                  <input
                    placeholder="e.g. Rohan Verma"
                    value={newDrvName}
                    onChange={(e) => setNewDrvName(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Contact number *
                  <input
                    placeholder="+91 98765 43210"
                    value={newDrvPhone}
                    onChange={(e) => setNewDrvPhone(e.target.value)}
                    required
                  />
                </label>
                <label>
                  License number *
                  <input
                    placeholder="KA-LCV-8812"
                    value={newLicenseNo}
                    onChange={(e) => setNewLicenseNo(e.target.value)}
                    required
                  />
                </label>
                <label>
                  License class *
                  <select
                    value={newLicenseClass}
                    onChange={(e) => setNewLicenseClass(e.target.value)}
                  >
                    <option value="LCV">LCV</option>
                    <option value="MCV">MCV</option>
                    <option value="HCV">HCV</option>
                  </select>
                </label>
                <label>
                  License expiry *
                  <input
                    type="date"
                    value={newLicenseExpiry}
                    onChange={(e) => setNewLicenseExpiry(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Availability *
                  <select value={newDrvAvail} onChange={(e) => setNewDrvAvail(e.target.value)}>
                    <option value="Available">Available</option>
                    <option value="Off duty">Off duty</option>
                  </select>
                </label>
              </div>
              {drvError && <p className="field-error">{drvError}</p>}
              <div className="button-row">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setNewDrvName("");
                    setNewDrvPhone("");
                    setNewLicenseNo("");
                    setDrvError("");
                  }}
                >
                  Clear
                </Button>
                <Button type="submit">Add Driver</Button>
              </div>
            </form>

            {editingDriver && (
              <form className="card section-card resource-form" onSubmit={handleSaveDriver}>
                <h2>Edit Driver / {editingDriver.full_name}</h2>
                <div className="fields">
                  <label>
                    Full name *
                    <input
                      value={editDrvName}
                      onChange={(e) => setEditDrvName(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Contact number *
                    <input
                      value={editDrvPhone}
                      onChange={(e) => setEditDrvPhone(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    License number *
                    <input
                      value={editLicenseNo}
                      onChange={(e) => setEditLicenseNo(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    License class *
                    <select
                      value={editLicenseClass}
                      onChange={(e) => setEditLicenseClass(e.target.value)}
                    >
                      <option value="LCV">LCV</option>
                      <option value="MCV">MCV</option>
                      <option value="HCV">HCV</option>
                    </select>
                  </label>
                  <label>
                    License expiry *
                    <input
                      type="date"
                      value={editLicenseExpiry}
                      onChange={(e) => setEditLicenseExpiry(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Availability *
                    <select
                      value={editDrvAvail}
                      onChange={(e) => setEditDrvAvail(e.target.value)}
                    >
                      <option value="Available">Available</option>
                      <option value="On delivery">On delivery</option>
                      <option value="Off duty">Off duty</option>
                    </select>
                  </label>
                </div>
                {editingDriver.active_delivery_id && (
                  <p className="hint amber">
                    Assigned to active delivery {editingDriver.active_delivery_id}.
                  </p>
                )}
                <div className="button-row">
                  <Button
                    variant="danger"
                    onClick={() => handleDeleteDriver(editingDriver)}
                  >
                    Remove Driver
                  </Button>
                  <Button type="submit">Save changes</Button>
                </div>
              </form>
            )}
          </section>
        </>
      )}
    </>
  );
}
