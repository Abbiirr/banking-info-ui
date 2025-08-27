import { useState } from "react";
import CustomerCoverageDashboard from "./CustomerCoverageDashboard.jsx";

export default function App() {
  const [customerIdInput, setCustomerIdInput] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);

  function handleSubmit(e) {
    e.preventDefault();
    const id = customerIdInput.trim();
    if (!id) return;
    setSelectedCustomerId(id);
  }

  if (selectedCustomerId) {
    return (
      <CustomerCoverageDashboard
        customerId={selectedCustomerId}
        activeAccountsOnly={activeOnly}
        onBack={() => setSelectedCustomerId(null)}
      />
    );
  }

  // Initial page — perfectly centered
  return (
    <div className="center-page">
      <div className="container">
        <div className="card">
          <div className="card-header">
            <h1 className="card-title">Customer Coverage</h1>
            <p className="card-sub">
              Enter a customer ID to view submitted information and gaps.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="card-body"
            style={{ display: "grid", gap: 16 }}
          >
            <label>
              <span
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#334155",
                }}
              >
                Customer ID
              </span>
              <input
                className="input"
                placeholder="e.g., 1002"
                value={customerIdInput}
                onChange={(e) => setCustomerIdInput(e.target.value)}
              />
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
              />
              Active accounts only
            </label>

            <button type="submit" className="btn btn-primary btn-block">
              View Coverage
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
