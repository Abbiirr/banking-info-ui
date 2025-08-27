import React, { useEffect, useMemo, useRef, useState } from "react";

/** Endpoints (non-stream) */
const DRAFT_URL = "http://10.112.30.10:8692/v1/email/draft";
const CONFIRM_SEND_URL = "http://10.112.30.10:8692/v1/email/send";

const DEBUG = true; // flip off to silence logs

// Build a shell-safe single-line curl (for logging)
function toCurl({ url, method = "POST", headers = {}, bodyObj }) {
  const headerFlags = Object.entries(headers)
    .map(([k, v]) => `-H '${k}: ${v}'`)
    .join(" ");
  const body = bodyObj != null ? JSON.stringify(bodyObj, null, 2) : null;
  const escaped = body ? body.replace(/'/g, "'\\''") : null;
  const dataFlag = body ? `-d '${escaped}'` : "";
  return `curl -X '${method}' '${url}' ${headerFlags} ${dataFlag}`.trim();
}

export default function EmailComposeModal({
  open,
  onClose,
  items, // [{ field_name, field_value: [] }, ...]
  defaultCustomerName = "Customer",
  defaultPortalLink = "https://example.com/profile",
  defaultModel = "phi3:mini",
  /** NEW: prefetched values from the parent so the modal is ready instantly */
  initialSubject = "",
  initialBody = "",
}) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState(
    "Requested information for your account"
  );
  const [customerName, setCustomerName] = useState(defaultCustomerName);
  const [portalLink, setPortalLink] = useState(defaultPortalLink);
  const [model, setModel] = useState(defaultModel);

  // We keep these names to preserve your UI/structure
  const [streaming, setStreaming] = useState(false); // used as "loading"
  const [draft, setDraft] = useState(""); // email body
  const [error, setError] = useState(null);
  const controllerRef = useRef(null);

  // Build payload (kept for "Regenerate" which still works)
  const payload = useMemo(
    () => ({
      items,
      customer_name: customerName || "Customer",
      portal_link: portalLink || "",
      model: model || "phi3:mini",
    }),
    [items, customerName, portalLink, model]
  );

  // Seed the modal with prefetched subject/body when it opens or changes
  useEffect(() => {
    if (!open) return;
    if (initialSubject) setSubject(initialSubject);
    if (initialBody) setDraft(initialBody);
    setError(null);
  }, [open, initialSubject, initialBody]);

  function stopRequest() {
    if (controllerRef.current) {
      if (DEBUG) console.log("[draft] aborting request");
      controllerRef.current.abort(); // Abort fetch (MDN AbortController)
      controllerRef.current = null;
    }
    setStreaming(false);
  }

  // Keep the old "Regenerate" behavior in case the user wants a new draft
  async function generateDraft() {
    stopRequest();
    setDraft("");
    setError(null);

    const controller = new AbortController();
    controllerRef.current = controller;
    setStreaming(true);

    const headers = {
      Accept: "application/json",
      "Content-Type": "application/json",
    };

    if (DEBUG) {
      console.log(
        "[draft] curl:\n" +
          toCurl({ url: DRAFT_URL, method: "POST", headers, bodyObj: payload })
      );
    }

    try {
      const res = await fetch(DRAFT_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal, // allows cancel
        keepalive: true, // allow request to outlive page if needed
      });

      if (DEBUG) console.log("[draft] status =", res.status);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const json = await res.json();
      if (typeof json.subject === "string") setSubject(json.subject);
      if (typeof json.body === "string") setDraft(json.body);
      else if (json && json.body && typeof json.body.text === "string") {
        setDraft(json.body.text);
      }
    } catch (err) {
      if (err?.name === "AbortError") {
        if (DEBUG) console.log("[draft] aborted");
        return;
      }
      setError(err?.message || "Draft request failed");
      console.error("[draft] error:", err);
    } finally {
      setStreaming(false);
    }
  }

  async function handleConfirmSend() {
    try {
      if (!to) return alert("Please enter recipient email.");
      const sendBody = { to, subject, body: draft };

      if (DEBUG) {
        console.log(
          "[confirm] curl:\n" +
            toCurl({
              url: CONFIRM_SEND_URL,
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
              },
              bodyObj: sendBody,
            })
        );
      }

      const res = await fetch(CONFIRM_SEND_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(sendBody),
        keepalive: true,
      });

      if (DEBUG) console.log("[confirm] status =", res.status);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      alert("Email sent ✅");
      onClose?.();
    } catch (err) {
      console.error("[confirm] error:", err);
      alert(`Send failed: ${err?.message || err}`);
    }
  }

  if (!open) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal">
        <div className="compose">
          <header className="compose__header">
            <div className="compose__title">New message</div>
            <div className="compose__actions">
              {!streaming ? (
                <button className="btn btn-ghost" onClick={generateDraft}>
                  Regenerate
                </button>
              ) : (
                <button className="btn btn-ghost" onClick={stopRequest}>
                  Stop
                </button>
              )}
              <button className="btn btn-ghost" onClick={onClose}>
                ✕
              </button>
            </div>
          </header>

          <div className="compose__fields">
            <div className="field-row">
              <label>To</label>
              <input
                className="input"
                placeholder="user@example.com"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <div className="field-row">
              <label>Subject</label>
              <input
                className="input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            <details className="advanced">
              <summary>Advanced</summary>
              <div className="advanced__grid">
                <label>
                  <span>Customer name</span>
                  <input
                    className="input"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </label>
                <label>
                  <span>Portal link</span>
                  <input
                    className="input"
                    value={portalLink}
                    onChange={(e) => setPortalLink(e.target.value)}
                  />
                </label>
                <label>
                  <span>Model</span>
                  <input
                    className="input"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                  />
                </label>
              </div>
            </details>
          </div>

          <div className="compose__body">
            <div className="stream-box" aria-busy={streaming}>
              {draft ? (
                <pre className="stream-pre">{draft}</pre>
              ) : streaming ? (
                <div className="muted">Generating draft…</div>
              ) : error ? (
                <div className="error">Error: {error}</div>
              ) : (
                <div className="muted">No content yet.</div>
              )}
            </div>
          </div>

          <footer className="compose__footer">
            <button
              className="btn btn-primary"
              disabled={!draft || streaming}
              onClick={handleConfirmSend}
            >
              Confirm & Send
            </button>
            <span className="muted">
              {streaming ? "Generating draft…" : "Review and confirm to send"}
            </span>
          </footer>
        </div>
      </div>
    </div>
  );
}
