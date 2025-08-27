import React, { useEffect, useMemo, useRef, useState } from "react";

/** Adjust these for your backend */
const DRAFT_STREAM_URL = "http://10.112.30.10:8692/v1/email/draft/sse";
const CONFIRM_SEND_URL = "http://10.112.30.10:8692/v1/email/send";

const DEBUG = true; // flip off to silence logs

// Build a shell-safe single-line curl
function toCurl({ url, method = "POST", headers = {}, bodyObj }) {
  const headerFlags = Object.entries(headers)
    .map(([k, v]) => `-H '${k}: ${v}'`)
    .join(" ");
  const body = bodyObj != null ? JSON.stringify(bodyObj, null, 2) : null;
  // escape single quotes for safe bash literal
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
}) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState(
    "Requested information for your account"
  );
  const [customerName, setCustomerName] = useState(defaultCustomerName);
  const [portalLink, setPortalLink] = useState(defaultPortalLink);
  const [model, setModel] = useState(defaultModel);

  const [streaming, setStreaming] = useState(false);
  const [draft, setDraft] = useState(""); // streamed email body (text/markdown/json-as-text)
  const [error, setError] = useState(null);
  const controllerRef = useRef(null);

  // Build payload for the draft request
  const payload = useMemo(
    () => ({
      items,
      customer_name: customerName || "Customer",
      portal_link: portalLink || "",
      model: model || "phi3:mini",
    }),
    [items, customerName, portalLink, model]
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      setDraft("");
      setError(null);
      return;
    }
    startStream();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function stopStream() {
    if (controllerRef.current) {
      if (DEBUG) console.log("[draft] aborting stream");
      controllerRef.current.abort();
      controllerRef.current = null;
    }
    setStreaming(false);
  }

  async function startStream() {
    stopStream();
    setDraft("");
    setError(null);
    const controller = new AbortController();
    controllerRef.current = controller;
    setStreaming(true);

    const headers = {
      Accept: "text/event-stream", // <- important for SSE
      "Content-Type": "application/json", // <- we're POSTing JSON
    };

    // Log the exact curl you’re sending
    if (DEBUG) {
      console.log(
        "[draft] curl:\n" +
          toCurl({
            url: DRAFT_STREAM_URL,
            method: "POST",
            headers,
            bodyObj: payload,
          })
      );
    }

    try {
      const res = await fetch(DRAFT_STREAM_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (DEBUG) console.log("[draft] status =", res.status);

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      // Read & parse SSE stream over POST using ReadableStream
      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let currentEvent = "message"; // default event name if none provided

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          if (DEBUG) console.log("[draft] stream done");
          break;
        }

        buffer += decoder.decode(value, { stream: true });

        // SSE messages are separated by a blank line
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? ""; // keep partial

        for (const block of parts) {
          const lines = block.split("\n");
          // reset for each block; spec allows multiple `event:` lines but last wins
          currentEvent = "message";
          let dataLines = [];

          for (const raw of lines) {
            const line = raw.trimEnd();
            if (!line) continue;
            if (line.startsWith("event:")) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).trimStart());
            }
            // (id: and retry: are ignored in this client)
          }

          const dataStr = dataLines.join("\n");
          if (DEBUG)
            console.log(`[draft] event=${currentEvent} data=`, dataStr);

          // stop tokens
          if (dataStr === "[DONE]" || currentEvent === "done") {
            stopStream();
            continue;
          }

          // Try JSON, else treat as text token
          let parsed = null;
          try {
            parsed = dataStr ? JSON.parse(dataStr) : null;
          } catch {}

          if (parsed && typeof parsed === "object") {
            // Handle your sample shapes:
            // - delta tokens: { delta: "..." }
            // - final JSON: { subject: "...", body: "..." }
            if (typeof parsed.subject === "string") setSubject(parsed.subject);
            if (typeof parsed.delta === "string")
              setDraft((d) => d + parsed.delta);
            else if (typeof parsed.content === "string")
              setDraft((d) => d + parsed.content);
            else if (typeof parsed.text === "string")
              setDraft((d) => d + parsed.text);
            else if (typeof parsed.email === "string")
              setDraft((d) => d + parsed.email);
            else if (typeof parsed.body === "string") {
              // For `event: final` your server sends a whole body string → replace if empty, else append.
              setDraft((d) => (d ? d + "\n" + parsed.body : parsed.body));
            }
          } else if (dataStr) {
            // plain text tokens (your server sends many tiny tokens)
            setDraft((d) => d + dataStr + "\n");
          }
        }
      }

      setStreaming(false);
    } catch (err) {
      if (err?.name === "AbortError") {
        if (DEBUG) console.log("[draft] aborted");
        return;
      }
      setError(err?.message || "Stream failed");
      setStreaming(false);
      console.error("[draft] error:", err);
    }
  }

  async function handleConfirmSend() {
    try {
      if (!to) return alert("Please enter recipient email.");
      const sendBody = {
        to,
        subject,
        body: draft,
        // include any additional fields (customer_id, etc.) if your API expects them
      };

      // Log confirm request as curl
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
                <button className="btn btn-ghost" onClick={startStream}>
                  Regenerate
                </button>
              ) : (
                <button className="btn btn-ghost" onClick={stopStream}>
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
                <div className="muted">Streaming draft…</div>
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
