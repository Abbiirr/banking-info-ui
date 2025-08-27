import React, { useEffect, useMemo, useState } from "react";
import EmailComposeModal from "./components/EmailComposeModal.jsx";

// same endpoint used by the modal
const DRAFT_URL = "http://10.112.30.10:8692/v1/email/draft";

export default function CustomerCoverageDashboard({
  customerId,
  activeAccountsOnly = true,
  onBack,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [openCompose, setOpenCompose] = useState(false);

  // NEW: prefetched draft state
  const [prefetchLoading, setPrefetchLoading] = useState(false);
  const [prefetchedSubject, setPrefetchedSubject] = useState("");
  const [prefetchedBody, setPrefetchedBody] = useState("");
  const [prefetchError, setPrefetchError] = useState(null);

  const API_URL = `http://10.112.30.10:8000/customers/${encodeURIComponent(
    customerId
  )}/coverage?active_accounts_only=${activeAccountsOnly}`;

  // 1) Load coverage rows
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

  // 2) Prefetch the draft as soon as we have items (page load or when rows update)
  useEffect(() => {
    if (!itemsForEmail.length) return; // wait until rows loaded
    let aborted = false;

    (async () => {
      try {
        setPrefetchLoading(true);
        setPrefetchError(null);
        const payload = {
          items: itemsForEmail,
          customer_name: "Customer",
          portal_link: "https://example.com/profile",
          model: "phi3:mini",
        };

        // Simple POST to draft endpoint
        const res = await fetch(DRAFT_URL, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          keepalive: true,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const json = await res.json();
        if (!aborted) {
          setPrefetchedSubject(
            typeof json.subject === "string" ? json.subject : ""
          );
          if (typeof json.body === "string") setPrefetchedBody(json.body);
          else if (json && json.body && typeof json.body.text === "string")
            setPrefetchedBody(json.body.text);
        }
      } catch (err) {
        if (!aborted)
          setPrefetchError(err?.message || "Failed to prefetch draft");
      } finally {
        if (!aborted) setPrefetchLoading(false);
      }
    })();

    return () => {
      aborted = true;
    };
  }, [itemsForEmail]);

  function handleSendEmail() {
    // by now, prefetchedSubject/body should be ready (or show generating state in modal)
    setOpenCompose(true);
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

        {/* Prefetch status (optional, tiny helper text) */}
        {prefetchLoading && <div className="muted">Preparing email draft…</div>}
        {prefetchError && (
          <div className="error" style={{ padding: "0 8px" }}>
            Failed to prefetch draft: {prefetchError}
          </div>
        )}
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

      {/* Compose modal (receives prefetched subject/body) */}
      <EmailComposeModal
        open={openCompose}
        onClose={() => setOpenCompose(false)}
        items={itemsForEmail}
        defaultCustomerName="Customer"
        defaultPortalLink="https://example.com/profile"
        defaultModel="phi3:mini"
        initialSubject={prefetchedSubject}
        initialBody={prefetchedBody}
      />
    </div>
  );
}
