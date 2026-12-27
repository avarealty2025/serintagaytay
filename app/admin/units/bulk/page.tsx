"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { formatPHP } from "../../../../src/lib/pricing.ts";

const AMENITY_OPTIONS = [
  "Wi-Fi",
  "Air Conditioning",
  "TV / Smart TV",
  "Refrigerator",
  "Microwave",
  "Electric Kettle",
  "Rice Cooker",
  "Induction Cooker",
  "Cooking Utensils",
  "Towels & Linens",
  "Hot & Cold Shower",
  "Hair Dryer",
  "Iron & Board",
  "Balcony",
  "Parking",
  "Swimming Pool Access",
  "Building Gym Access",
];

interface BulkUnit {
  supabaseId: string;
  appId: string;
  tower: number;
  code: string;
  name: string | null;
  type: string;
  building: string;
  baseRate: number;
  weekendRate: number;
  cleaningFee: number;
  extraGuestFee: number;
  parkingFee: number;
  earlyCheckinFee: number;
  lateCheckoutFee: number;
  weeklyDiscountPct: number;
  monthlyDiscountPct: number;
  minStay: number;
  amenities: string[];
  view: string;
  active: boolean;
}

type EditField = "baseRate" | "weekendRate" | "cleaningFee" | "extraGuestFee"
  | "parkingFee" | "earlyCheckinFee" | "lateCheckoutFee"
  | "weeklyDiscountPct" | "monthlyDiscountPct" | "minStay" | "amenities"
  | "view" | "active";

const FIELD_LABELS: Record<EditField, string> = {
  baseRate: "Weekday Rate",
  weekendRate: "Weekend Rate",
  cleaningFee: "Cleaning Fee",
  extraGuestFee: "Extra Guest Fee",
  parkingFee: "Parking Fee",
  earlyCheckinFee: "Early Check-in Fee",
  lateCheckoutFee: "Late Check-out Fee",
  weeklyDiscountPct: "Weekly Discount %",
  monthlyDiscountPct: "Monthly Discount %",
  minStay: "Min Stay (nights)",
  amenities: "Amenities",
  view: "View",
  active: "Active / Inactive",
};

type CellKey = `${string}:${EditField}`;

export default function BulkEditPage() {
  const [units, setUnits] = useState<BulkUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingCell, setEditingCell] = useState<CellKey | null>(null);
  const [cellValue, setCellValue] = useState("");
  const [savingCells, setSavingCells] = useState<Set<CellKey>>(new Set());
  const [savedCells, setSavedCells] = useState<Set<CellKey>>(new Set());
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [amenityUnit, setAmenityUnit] = useState<string | null>(null);

  // Bulk update state
  const [bulkField, setBulkField] = useState<EditField>("baseRate");
  const [bulkValue, setBulkValue] = useState("");
  const [bulkAmenities, setBulkAmenities] = useState<Set<string>>(new Set());
  const [amenityMode, setAmenityMode] = useState<"set" | "add" | "remove">("set");
  const [bulkSaving, setBulkSaving] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/units/bulk")
      .then((r) => r.json())
      .then((data) => { setUnits(data.units || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const saveCell = useCallback(async (unitId: string, field: EditField, value: unknown) => {
    const key: CellKey = `${unitId}:${field}`;
    setSavingCells((p) => new Set(p).add(key));
    try {
      const updates: Record<string, unknown> = field === "active" ? { active: value }
        : field === "view" ? { view: value }
        : field === "amenities" ? { amenities: value }
        : { [field]: Number(value) };

      const res = await fetch("/api/units/bulk", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unitIds: [unitId], updates }),
      });
      if (!res.ok) throw new Error("Failed");

      setUnits((prev) => prev.map((u) => {
        if (u.supabaseId !== unitId) return u;
        if (field === "active") return { ...u, active: value as boolean };
        if (field === "view") return { ...u, view: value as string };
        if (field === "amenities") return { ...u, amenities: value as string[] };
        return { ...u, [field]: Number(value) };
      }));
      setSavedCells((p) => new Set(p).add(key));
      setTimeout(() => setSavedCells((p) => { const n = new Set(p); n.delete(key); return n; }), 1500);
    } catch {
      setError(`Failed to save ${FIELD_LABELS[field]}`);
      setTimeout(() => setError(""), 3000);
    } finally {
      setSavingCells((p) => { const n = new Set(p); n.delete(key); return n; });
    }
  }, []);

  function startEdit(unitId: string, field: EditField, currentValue: string) {
    const key: CellKey = `${unitId}:${field}`;
    setEditingCell(key);
    setCellValue(currentValue);
    setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select(); }, 0);
  }

  function commitEdit(unitId: string, field: EditField) {
    setEditingCell(null);
    const unit = units.find((u) => u.supabaseId === unitId);
    if (!unit) return;
    const oldVal = String(unit[field as keyof BulkUnit] ?? "");
    if (cellValue === oldVal) return;
    if (field === "view") {
      saveCell(unitId, field, cellValue);
    } else {
      const num = Number(cellValue);
      if (isNaN(num) || num < 0) return;
      saveCell(unitId, field, num);
    }
  }

  function toggleUnit(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function selectAll() {
    if (selectedIds.size === units.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(units.map((u) => u.supabaseId)));
  }
  function selectByBuilding(b: string) {
    setSelectedIds(new Set(units.filter((u) => u.building === b).map((u) => u.supabaseId)));
  }
  function selectByType(t: string) {
    setSelectedIds(new Set(units.filter((u) => u.type === t).map((u) => u.supabaseId)));
  }

  async function handleBulkUpdate() {
    if (selectedIds.size === 0) return;
    setBulkSaving(true); setError(""); setSuccess("");

    let updates: Record<string, unknown> = {};
    if (bulkField === "amenities") {
      if (amenityMode === "set") {
        updates = { amenities: [...bulkAmenities] };
      } else {
        const targetUnits = units.filter((u) => selectedIds.has(u.supabaseId));
        for (const unit of targetUnits) {
          const newAmenities = amenityMode === "add"
            ? [...new Set([...unit.amenities, ...bulkAmenities])]
            : unit.amenities.filter((a) => !bulkAmenities.has(a));
          const res = await fetch("/api/units/bulk", {
            method: "PUT", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ unitIds: [unit.supabaseId], updates: { amenities: newAmenities } }),
          });
          if (!res.ok) setError("Failed to update some units");
        }
        setSuccess(`Updated amenities for ${selectedIds.size} units`);
        const refreshed = await fetch("/api/units/bulk").then((r) => r.json());
        if (refreshed.units) setUnits(refreshed.units);
        setBulkSaving(false);
        return;
      }
    } else if (bulkField === "active") {
      updates = { active: bulkValue === "true" };
    } else if (bulkField === "view") {
      updates = { view: bulkValue };
    } else {
      const val = Number(bulkValue);
      if (isNaN(val) || val < 0) { setError("Enter a valid number"); setBulkSaving(false); return; }
      updates = { [bulkField]: val };
    }

    try {
      const res = await fetch("/api/units/bulk", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unitIds: [...selectedIds], updates }),
      });
      const data = await res.json();
      if (!res.ok || data.error) { setError(data.error || "Failed to update"); return; }
      setSuccess(`Updated ${FIELD_LABELS[bulkField]} for ${selectedIds.size} units`);
      const refreshed = await fetch("/api/units/bulk").then((r) => r.json());
      if (refreshed.units) setUnits(refreshed.units);
    } catch { setError("Connection error"); }
    finally { setBulkSaving(false); }
  }

  function cellBg(key: CellKey): React.CSSProperties {
    if (savingCells.has(key)) return { background: "color-mix(in srgb, var(--accent) 15%, transparent)", transition: "background 0.2s" };
    if (savedCells.has(key)) return { background: "color-mix(in srgb, var(--good) 12%, transparent)", transition: "background 0.2s" };
    return {};
  }

  if (loading) return <div className="page-head"><h1 className="today">Loading...</h1></div>;

  return (
    <>
      <div className="page-head">
        <h1 className="today">Bulk Edit Units</h1>
        <Link href="/admin/units" className="btn btn-outline">Back to Units</Link>
      </div>

      {(error || success) && (
        <div style={{
          padding: "0.5rem 0.75rem", borderRadius: "6px", marginBottom: "0.75rem",
          background: error ? "color-mix(in srgb, var(--crit) 10%, transparent)" : "color-mix(in srgb, var(--good) 10%, transparent)",
        }}>
          <p style={{ margin: 0, fontSize: "0.82rem", color: error ? "var(--crit)" : "var(--good)" }}>{error || success}</p>
        </div>
      )}

      <p style={{ fontSize: "0.78rem", color: "var(--text-3)", margin: "0 0 0.75rem" }}>
        Click any cell to edit inline. Changes auto-save.
      </p>

      {/* Inline editable table */}
      <div className="panel" style={{ marginBottom: "1rem" }}>
        <div className="tbl-scroll">
          <table className="tbl" style={{ fontSize: "0.8rem" }}>
            <thead>
              <tr>
                <th style={{ width: "2rem" }}></th>
                <th>Unit</th>
                <th>Type</th>
                <th>View</th>
                <th style={{ textAlign: "center" }}>Status</th>
                <th className="tar">Weekday</th>
                <th className="tar">Weekend</th>
                <th className="tar">Cleaning</th>
                <th className="tar">Extra&nbsp;Guest</th>
                <th className="tar">Parking</th>
                <th className="tar">Early&nbsp;In</th>
                <th className="tar">Late&nbsp;Out</th>
                <th className="tar">Wk&nbsp;Disc%</th>
                <th className="tar">Mo&nbsp;Disc%</th>
                <th className="tar">Min&nbsp;Stay</th>
                <th>Amenities</th>
              </tr>
            </thead>
            <tbody>
              {units.map((u) => {
                const sel = selectedIds.has(u.supabaseId);

                function NumCell({ field, value, fmt = true }: { field: EditField; value: number; fmt?: boolean }) {
                  const key: CellKey = `${u.supabaseId}:${field}`;
                  const editing = editingCell === key;
                  if (editing) {
                    return (
                      <td className="tar" style={{ padding: "0.15rem 0.25rem", ...cellBg(key) }}>
                        <input
                          ref={inputRef}
                          type="number"
                          value={cellValue}
                          onChange={(e) => setCellValue(e.target.value)}
                          onBlur={() => commitEdit(u.supabaseId, field)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") { e.preventDefault(); commitEdit(u.supabaseId, field); }
                            if (e.key === "Escape") setEditingCell(null);
                          }}
                          min={0}
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            width: "100%", textAlign: "right", border: "1.5px solid var(--accent)",
                            borderRadius: "4px", padding: "0.2rem 0.3rem", fontSize: "0.78rem",
                            background: "var(--surface)", color: "var(--text-1)", outline: "none",
                          }}
                        />
                      </td>
                    );
                  }
                  return (
                    <td
                      className="tar mono"
                      style={{ cursor: "pointer", ...cellBg(key) }}
                      onClick={(e) => { e.stopPropagation(); startEdit(u.supabaseId, field, String(value)); }}
                    >
                      {fmt ? formatPHP(value) : value}
                    </td>
                  );
                }

                const viewKey: CellKey = `${u.supabaseId}:view`;
                const editingView = editingCell === viewKey;
                const activeKey: CellKey = `${u.supabaseId}:active`;

                return (
                  <tr key={u.supabaseId} style={{
                    background: sel ? "color-mix(in srgb, var(--accent) 8%, transparent)" : undefined,
                    opacity: u.active ? 1 : 0.55,
                  }}>
                    <td>
                      <input type="checkbox" checked={sel} onChange={() => toggleUnit(u.supabaseId)} style={{ cursor: "pointer" }} />
                    </td>
                    <td style={{ fontWeight: 600, whiteSpace: "nowrap" }}>
                      {u.tower}-{u.code} {u.building === "west" ? "W" : "E"}
                      {u.name && <span style={{ fontWeight: 400, color: "var(--text-3)", marginLeft: "0.3rem", fontSize: "0.7rem" }}>{u.name}</span>}
                    </td>
                    <td style={{ fontSize: "0.75rem" }}>{u.type}</td>

                    {/* View */}
                    <td
                      style={{ cursor: "pointer", minWidth: "90px", ...cellBg(viewKey) }}
                      onClick={(e) => { e.stopPropagation(); if (!editingView) startEdit(u.supabaseId, "view", u.view || ""); }}
                    >
                      {editingView ? (
                        <input
                          ref={inputRef}
                          type="text"
                          value={cellValue}
                          onChange={(e) => setCellValue(e.target.value)}
                          onBlur={() => commitEdit(u.supabaseId, "view")}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") { e.preventDefault(); commitEdit(u.supabaseId, "view"); }
                            if (e.key === "Escape") setEditingCell(null);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          placeholder="e.g. Taal View"
                          style={{
                            width: "100%", border: "1.5px solid var(--accent)",
                            borderRadius: "4px", padding: "0.2rem 0.3rem", fontSize: "0.75rem",
                            background: "var(--surface)", color: "var(--text-1)", outline: "none",
                          }}
                        />
                      ) : (
                        <span style={{ fontSize: "0.73rem", color: u.view ? "var(--text-2)" : "var(--text-3)" }}>
                          {u.view || "—"}
                        </span>
                      )}
                    </td>

                    {/* Active toggle */}
                    <td style={{ textAlign: "center", ...cellBg(activeKey) }} onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => saveCell(u.supabaseId, "active", !u.active)}
                        disabled={savingCells.has(activeKey)}
                        style={{
                          padding: "0.15rem 0.5rem", fontSize: "0.68rem", borderRadius: "999px",
                          border: "none", cursor: "pointer", fontWeight: 600,
                          background: u.active
                            ? "color-mix(in srgb, var(--good) 15%, transparent)"
                            : "color-mix(in srgb, var(--crit) 12%, transparent)",
                          color: u.active ? "var(--good)" : "var(--crit)",
                        }}
                      >
                        {savingCells.has(activeKey) ? "..." : u.active ? "Active" : "Inactive"}
                      </button>
                    </td>

                    <NumCell field="baseRate" value={u.baseRate} />
                    <NumCell field="weekendRate" value={u.weekendRate} />
                    <NumCell field="cleaningFee" value={u.cleaningFee} />
                    <NumCell field="extraGuestFee" value={u.extraGuestFee} />
                    <NumCell field="parkingFee" value={u.parkingFee} />
                    <NumCell field="earlyCheckinFee" value={u.earlyCheckinFee} />
                    <NumCell field="lateCheckoutFee" value={u.lateCheckoutFee} />
                    <NumCell field="weeklyDiscountPct" value={u.weeklyDiscountPct} fmt={false} />
                    <NumCell field="monthlyDiscountPct" value={u.monthlyDiscountPct} fmt={false} />
                    <NumCell field="minStay" value={u.minStay} fmt={false} />

                    {/* Amenities */}
                    <td
                      style={{ cursor: "pointer", maxWidth: "120px", fontSize: "0.7rem", color: "var(--text-3)" }}
                      onClick={(e) => { e.stopPropagation(); setAmenityUnit(amenityUnit === u.supabaseId ? null : u.supabaseId); }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "block" }}>
                        {u.amenities.length ? `${u.amenities.length} items` : "—"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Amenity editor for a single unit */}
      {amenityUnit && (() => {
        const unit = units.find((u) => u.supabaseId === amenityUnit);
        if (!unit) return null;
        const current = new Set(unit.amenities);
        return (
          <div className="panel" style={{ marginBottom: "1rem", borderLeft: "3px solid var(--accent)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
              <h3 style={{ margin: 0 }}>Amenities — {unit.tower}-{unit.code} {unit.building === "west" ? "W" : "E"}</h3>
              <button className="btn btn-sm btn-outline" onClick={() => setAmenityUnit(null)}>Close</button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
              {AMENITY_OPTIONS.map((a) => {
                const has = current.has(a);
                return (
                  <button
                    key={a} type="button"
                    onClick={() => {
                      const next = has ? unit.amenities.filter((x) => x !== a) : [...unit.amenities, a];
                      saveCell(unit.supabaseId, "amenities", next);
                    }}
                    style={{
                      padding: "0.3rem 0.6rem", fontSize: "0.75rem", borderRadius: "999px",
                      border: has ? "2px solid var(--accent)" : "1px solid var(--line)",
                      background: has ? "color-mix(in srgb, var(--accent) 12%, transparent)" : "var(--surface)",
                      color: has ? "var(--accent)" : "var(--text-2)",
                      cursor: "pointer", fontWeight: has ? 600 : 400,
                    }}
                  >
                    {a}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Bulk select + update (for batch changes) */}
      <div className="panel" style={{ marginBottom: "1rem" }}>
        <div style={{ display: "flex", gap: "0.75rem", padding: "0.75rem 1rem", alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--text-2)" }}>Bulk Select:</span>
          <button className="btn btn-sm btn-outline" onClick={selectAll}>
            {selectedIds.size === units.length ? "Deselect All" : "All"}
          </button>
          <button className="btn btn-sm btn-outline" onClick={() => selectByBuilding("west")}>West</button>
          <button className="btn btn-sm btn-outline" onClick={() => selectByBuilding("east")}>East</button>
          <button className="btn btn-sm btn-outline" onClick={() => selectByType("studio")}>Studios</button>
          <button className="btn btn-sm btn-outline" onClick={() => selectByType("1br")}>1BR</button>
          <button className="btn btn-sm btn-outline" onClick={() => selectByType("2br")}>2BR</button>
          <span style={{ marginLeft: "auto", fontSize: "0.82rem", fontWeight: 600, color: "var(--accent)" }}>
            {selectedIds.size} selected
          </span>
        </div>
      </div>

      {selectedIds.size > 0 && (
        <div className="panel" style={{ borderLeft: "3px solid var(--accent)" }}>
          <h2>Bulk Update — {selectedIds.size} unit{selectedIds.size !== 1 ? "s" : ""}</h2>
          <div className="form-body">
            <div className="field-row">
              <div className="field">
                <label htmlFor="bulkField">Field to Update</label>
                <select id="bulkField" value={bulkField} onChange={(e) => { setBulkField(e.target.value as EditField); setBulkValue(""); }}>
                  {Object.entries(FIELD_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>

              {bulkField === "amenities" ? (
                <div className="field">
                  <label>Mode</label>
                  <select value={amenityMode} onChange={(e) => setAmenityMode(e.target.value as "set" | "add" | "remove")}>
                    <option value="set">Replace all amenities</option>
                    <option value="add">Add amenities</option>
                    <option value="remove">Remove amenities</option>
                  </select>
                </div>
              ) : bulkField === "active" ? (
                <div className="field">
                  <label>Set Status</label>
                  <select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}>
                    <option value="">— Select —</option>
                    <option value="false">Inactive</option>
                    <option value="true">Active</option>
                  </select>
                </div>
              ) : bulkField === "view" ? (
                <div className="field">
                  <label>View Description</label>
                  <input type="text" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} placeholder="e.g. Taal Caldera View" />
                </div>
              ) : (
                <div className="field">
                  <label>New Value</label>
                  <input type="number" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}
                    min={0} step={bulkField.includes("Pct") ? 1 : 100} placeholder={`Enter new ${FIELD_LABELS[bulkField]}`} />
                </div>
              )}
            </div>

            {bulkField === "amenities" && (
              <div className="field" style={{ marginBottom: "0.75rem" }}>
                <label>Select Amenities</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                  {AMENITY_OPTIONS.map((a) => (
                    <button key={a} type="button"
                      onClick={() => setBulkAmenities((prev) => { const n = new Set(prev); if (n.has(a)) n.delete(a); else n.add(a); return n; })}
                      style={{
                        padding: "0.3rem 0.6rem", fontSize: "0.75rem", borderRadius: "999px",
                        border: bulkAmenities.has(a) ? "2px solid var(--accent)" : "1px solid var(--line)",
                        background: bulkAmenities.has(a) ? "color-mix(in srgb, var(--accent) 12%, transparent)" : "var(--surface)",
                        color: bulkAmenities.has(a) ? "var(--accent)" : "var(--text-2)",
                        cursor: "pointer", fontWeight: bulkAmenities.has(a) ? 600 : 400,
                      }}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button className="btn" onClick={handleBulkUpdate}
              disabled={bulkSaving || (bulkField === "amenities" ? false : bulkField === "view" ? false : !bulkValue)}
            >
              {bulkSaving ? "Updating..." : `Update ${FIELD_LABELS[bulkField]} for ${selectedIds.size} unit${selectedIds.size !== 1 ? "s" : ""}`}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
