import React, { useEffect, useState } from "react";

// Minimal single-file UI for:
// GET http://127.0.0.1:8000/customers/1002/coverage?active_accounts_only=true
// Renders a small dashboard of submitted info + a stub "Send Email" button.
// Drop this component into your React app and render it.

export default function CustomerCoverageDashboard() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const API_URL =
    "http://127.0.0.1:8000/customers/1002/coverage?active_accounts_only=true";

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      try {
        setLoading(true);
        const res = await fetch(API_URL, { signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setRows(Array.isArray(data) ? data : []);
        setError(null);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message || "Failed to load data");
        }
      } finally {
        setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, []);

  function handleSendEmail() {
    // TODO: Replace with your API call later
    alert("Send Email clicked (stub). Hook up your API here.");
  }

  function Values({ arr }) {
    if (!arr || arr.length === 0) {
      return <span className="text-sm italic text-gray-500">—</span>;
    }
    return (
      <div className="flex flex-wrap gap-2">
        {arr.map((v, i) => (
          <span
            key={i}
            className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-800 text-sm border"
          >
            {String(v)}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-gray-900 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Customer Coverage</h1>
          <span className="text-sm text-gray-500">ID: 1002</span>
        </header>

        <div className="border rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 border-b">
            <h2 className="font-medium">Submitted Info</h2>
          </div>

          <div className="p-4">
            {loading && (
              <div className="text-sm text-gray-500">Loading…</div>
            )}
            {error && (
              <div className="text-sm text-red-600">Error: {error}</div>
            )}

            {!loading && !error && (
              <table className="w-full text-left border-separate border-spacing-y-2">
                <thead>
                  <tr className="text-sm text-gray-600">
                    <th className="py-1 px-2">Field</th>
                    <th className="py-1 px-2">Status</th>
                    <th className="py-1 px-2">Values</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => {
                    const missing = !r.field_value || r.field_value.length === 0;
                    return (
                      <tr key={idx} className="align-top">
                        <td className="py-2 px-2 font-mono text-sm">
                          {r.field_name}
                        </td>
                        <td className="py-2 px-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                              missing
                                ? "bg-red-100 text-red-700"
                                : "bg-green-100 text-green-700"
                            }`}
                          >
                            {missing ? "Missing" : "Present"}
                          </span>
                        </td>
                        <td className="py-2 px-2">
                          <Values arr={r.field_value} />
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={3}
                        className="py-6 text-sm text-gray-500 text-center"
                      >
                        No data.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={handleSendEmail}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl px-4 py-2 border shadow-sm hover:shadow transition"
          >
            Send Email
          </button>
        </div>
      </div>
    </div>
  );
}
