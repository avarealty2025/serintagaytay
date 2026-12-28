"use client";
import { useState } from "react";

export function ProofViewer({ proofPath }: { proofPath: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  if (!proofPath) {
    return <span style={{ color: "var(--text-3)", fontSize: "0.75rem" }}>None</span>;
  }

  async function handleClick() {
    setOpen(true);
    if (url) return;
    setLoading(true);
    try {
      const r = await fetch(`/api/proof-url?path=${encodeURIComponent(proofPath!)}`);
      const d = await r.json();
      if (d.url) setUrl(d.url);
    } catch {}
    setLoading(false);
  }

  return (
    <>
      <button
        onClick={handleClick}
        style={{
          background: "none",
          border: "none",
          color: "var(--good)",
          fontWeight: 600,
          fontSize: "0.75rem",
          cursor: "pointer",
          textDecoration: "underline",
          padding: 0,
        }}
      >
        View Proof
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.7)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "var(--card, #fff)",
              borderRadius: "12px",
              padding: "1.5rem",
              maxWidth: "90vw",
              maxHeight: "90vh",
              overflow: "auto",
              position: "relative",
            }}
          >
            <button
              onClick={() => setOpen(false)}
              style={{
                position: "absolute",
                top: "0.5rem",
                right: "0.75rem",
                background: "none",
                border: "none",
                fontSize: "1.5rem",
                cursor: "pointer",
                color: "var(--text-2)",
                lineHeight: 1,
              }}
            >
              &times;
            </button>
            <h3 style={{ margin: "0 0 1rem", fontSize: "1rem" }}>Payment Proof</h3>
            {loading ? (
              <p style={{ color: "var(--text-3)", fontSize: "0.85rem" }}>Loading...</p>
            ) : url ? (
              <div>
                <a href={url} target="_blank" rel="noopener noreferrer">
                  <img
                    src={url}
                    alt="Payment proof"
                    style={{
                      maxWidth: "100%",
                      maxHeight: "70vh",
                      borderRadius: "8px",
                      border: "1px solid var(--line)",
                      cursor: "pointer",
                    }}
                  />
                </a>
                <p style={{ fontSize: "0.75rem", color: "var(--text-3)", marginTop: "0.5rem" }}>
                  Click image to open full size in new tab
                </p>
              </div>
            ) : (
              <p style={{ color: "var(--crit)", fontSize: "0.85rem" }}>Failed to load proof image</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
