"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

export default function HolidaysPage() {
  const [dates, setDates] = useState<string[]>([]);
  const [newDate, setNewDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        const h = data.holidays;
        if (Array.isArray(h)) setDates(h.sort());
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function save(updated: string[]) {
    setSaving(true);
    setMsg("");
    const sorted = [...updated].sort();
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "holidays", value: sorted }),
    });
    if (res.ok) {
      setDates(sorted);
      setMsg("Saved");
    } else {
      setMsg("Error saving");
    }
    setSaving(false);
  }

  function addDate() {
    if (!newDate || dates.includes(newDate)) return;
    save([...dates, newDate]);
    setNewDate("");
  }

  function removeDate(d: string) {
    save(dates.filter((x) => x !== d));
  }

  const today = new Date();
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  if (loading) return <div className="page-head"><h1 className="today">Loading...</h1></div>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="today">Holiday Dates</h1>
          <p style={{ fontSize: "0.82rem", color: "var(--text-3)", marginTop: "0.25rem" }}>
            Holidays use the weekend rate. Fri/Sat/Sun nights are already weekend.
          </p>
        </div>
        <Link href="/admin/settings" className="btn btn-outline">
          Back to Settings
        </Link>
      </div>

      <div className="panel">
        <h2>Add Holiday</h2>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", padding: "0.5rem 0" }}>
          <div className="field">
            <label htmlFor="newDate">Date</label>
            <input
              type="date"
              id="newDate"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
            />
          </div>
          <button className="btn" onClick={addDate} disabled={saving || !newDate}>
            {saving ? "Saving..." : "Add Holiday"}
          </button>
        </div>
        {msg && <p style={{ fontSize: "0.82rem", color: msg === "Saved" ? "var(--good)" : "var(--crit)" }}>{msg}</p>}
      </div>

      <div className="panel">
        <h2>Holiday Dates <span className="hint">{dates.length} dates</span></h2>
        {dates.length === 0 ? (
          <p style={{ color: "var(--text-3)", fontSize: "0.85rem" }}>No holidays added yet.</p>
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Day</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {dates.map((d) => {
                  const dt = new Date(d + "T00:00:00");
                  const isPast = dt < new Date(today.toISOString().slice(0, 10) + "T00:00:00");
                  return (
                    <tr key={d} style={{ opacity: isPast ? 0.5 : 1 }}>
                      <td className="mono">{d}</td>
                      <td>{DOW[dt.getUTCDay()]}</td>
                      <td>
                        <button
                          onClick={() => removeDate(d)}
                          disabled={saving}
                          style={{
                            border: "none",
                            background: "none",
                            color: "var(--crit)",
                            cursor: "pointer",
                            fontSize: "0.78rem",
                            fontWeight: 600,
                          }}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
