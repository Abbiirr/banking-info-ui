import React, { useEffect, useMemo, useState } from "react";
import EmailComposeModal from "./components/EmailComposeModal.jsx";

export default function CustomerCoverageDashboard({
  customerId,
  activeAccountsOnly = true,
  onBack,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [openCompose, setOpenCompose] = useState(false);

  const API_URL = `http://10.112.30.10:8000/customers/${encodeURIComponent(
    customerId
  )}/coverage?active_accounts_only=${activeAccountsOnly}`;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    (async () => {
      try {
        setLoading(true);
        const res = await fetch(API_URL, { signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setRows(Array.isArray(data) ? data : []);
        setError(null);
      } catch (err) {
        if (err.name !== "AbortError")
          setError(err.message || "Failed to load data");
      } finally {
        setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [API_URL]);

  const stats = useMemo(() => {
    const total = rows.length;
    const present = rows.filter(
      (r) => Array.isArray(r.field_value) && r.field_value.length > 0
    ).length;
    return { total, present, missing: total - present };
  }, [rows]);

  const itemsForEmail = useMemo(() => {
    return rows.map((r) => ({
      field_name: String(r.field_name ?? ""),
      field_value: Array.isArray(r.field_value) ? r.field_value : [],
    }));
  }, [rows]);

  function handleSendEmail() {
    setOpenCompose(true); // open modal, it will auto-start streaming
  }

  return (
    <div>
      {/* Top bar */}
      <div className="topbar">
        <div className="topbar-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {onBack && (
              <button className="btn btn-ghost" onClick={onBack}>
                ← Back
              </button>
            )}
            <div>
              <div style={{ fontWeight: 600 }}>Customer Coverage</div>
              <div className="muted">
                Customer ID:{" "}
                <span style={{ fontWeight: 600 }}>{customerId}</span>
              </div>
            </div>
          </div>
          <div className="badges">
            <span className="badge badge--neutral">
              Active only: {String(activeAccountsOnly)}
            </span>
          </div>
        </div>
      </div>

      {/* Content */}
      <main className="shell main" style={{ display: "grid", gap: 16 }}>
        {/* Summary */}
        <section
          className="section"
          style={{
            display: "flex",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div className="badges" style={{ gap: 8 }}>
            <span className="badge badge--success">
              Present: {stats.present}
            </span>
            <span className="badge badge--danger">
              Missing: {stats.missing}
            </span>
            <span className="badge badge--neutral">Total: {stats.total}</span>
          </div>
          <div style={{ marginLeft: "auto" }}>
            <button
              className="btn btn-ghost"
              onClick={() => window.location.reload()}
              title="Refresh"
            >
              Refresh
            </button>
          </div>
        </section>

        {/* Table */}
        <section className="section">
          <div className="table-grid table-head">
            <div>Field</div>
            <div>Status</div>
            <div>Values</div>
          </div>

          {loading && (
            <div style={{ padding: "0 8px" }}>
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="table-grid table-row">
                  <div className="skeleton skeleton-line" />
                  <div className="skeleton skeleton-pill" />
                  <div className="skeleton skeleton-line" />
                </div>
              ))}
            </div>
          )}

          {error && (
            <div style={{ padding: "0 8px", color: "#b91c1c", fontSize: 14 }}>
              Error: {error}
            </div>
          )}

          {!loading && !error && rows.length === 0 && (
            <div
              style={{ padding: "12px 8px", color: "#64748b", fontSize: 14 }}
            >
              No data for this customer.
            </div>
          )}

          {!loading && !error && rows.length > 0 && (
            <div>
              {rows.map((r, idx) => {
                const missing = !r.field_value || r.field_value.length === 0;
                return (
                  <div key={idx} className="table-grid table-row">
                    <div className="mono">{r.field_name}</div>
                    <div>
                      <span
                        className={`badge ${
                          missing ? "badge--danger" : "badge--success"
                        }`}
                      >
                        {missing ? "Missing" : "Present"}
                      </span>
                    </div>
                    <div className="chips">
                      {missing ? (
                        <span className="muted">—</span>
                      ) : (
                        r.field_value.map((v, i) => (
                          <span key={i} className="chip">
                            {String(v)}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Sticky footer action */}
      <div className="footer">
        <div className="footer-inner">
          <div className="muted">Ready to notify the customer?</div>
          <button className="btn btn-primary" onClick={handleSendEmail}>
            Send Email
          </button>
        </div>
      </div>

      {/* Compose modal */}
      <EmailComposeModal
        open={openCompose}
        onClose={() => setOpenCompose(false)}
        items={itemsForEmail}
        defaultCustomerName="Customer"
        defaultPortalLink="https://example.com/profile"
        defaultModel="phi3:mini"
      />
    </div>
  );
}
