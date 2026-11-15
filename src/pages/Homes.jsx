import { useEffect, useState } from "react";
import Layout from "../components/Layout";

const API_BASE_URL = "https://iot.mkdesigning.in/api/v1";

export default function Homes() {
  const [homes, setHomes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [homeName, setHomeName] = useState("");
  const [homeAddress, setHomeAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    loadHomes();
  }, []);

  async function loadHomes() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `${API_BASE_URL}/homes/list.php`,
        {
          credentials: "include"
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load homes");
      }

      setHomes(data.homes || []);
    } catch (err) {
      setError(err.message || "Unable to load homes");
    } finally {
      setLoading(false);
    }
  }

  function openAddHome() {
    setHomeName("");
    setHomeAddress("");
    setFormError("");
    setShowModal(true);
  }

  async function createHome(event) {
    event.preventDefault();

    if (!homeName.trim()) {
      setFormError("Please enter a name for your home.");
      return;
    }

    try {
      setSaving(true);
      setFormError("");

      const response = await fetch(
        `${API_BASE_URL}/homes/create.php`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            name: homeName.trim(),
            address: homeAddress.trim()
          })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to create home");
      }

      setShowModal(false);

      // Reload homes from the database
      await loadHomes();

    } catch (err) {
      setFormError(err.message || "Unable to create home");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Layout>
      <div className="container-fluid py-2">

        {/* Header */}
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-4">
          <div>
            <p className="text-uppercase text-muted-custom small mb-1">
              Smart Home Management
            </p>
            <h1 className="mb-1">My Homes</h1>
            <p className="text-muted-custom mb-0">
              Manage your smart homes, rooms and connected devices.
            </p>
          </div>

          <button
            className="btn btn-primary mt-3 mt-md-0"
            type="button"
            onClick={openAddHome}
          >
            <i className="bi bi-plus-lg me-2"></i>
            Add Home
          </button>
        </div>

        {/* Loading */}
        {loading && (
          <div className="card p-4 text-center">
            <div className="spinner-border mx-auto mb-3" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
            <p className="text-muted-custom mb-0">
              Loading your homes...
            </p>
          </div>
        )}

        {/* API Error */}
        {!loading && error && (
          <div className="alert alert-danger">
            <div className="d-flex justify-content-between align-items-center">
              <span>{error}</span>

              <button
                className="btn btn-sm btn-outline-danger"
                onClick={loadHomes}
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && homes.length === 0 && (
          <div className="card p-5 text-center">
            <i className="bi bi-house-door display-4 mb-3"></i>

            <h4>No homes yet</h4>

            <p className="text-muted-custom mb-4">
              Create your first smart home to begin adding rooms and devices.
            </p>

            <div>
              <button
                className="btn btn-primary"
                onClick={openAddHome}
              >
                <i className="bi bi-plus-lg me-2"></i>
                Create Your First Home
              </button>
            </div>
          </div>
        )}

        {/* Homes Grid */}
        {!loading && !error && homes.length > 0 && (
          <div className="row g-4">
            {homes.map((home) => (
              <div
                className="col-12 col-md-6 col-xl-4"
                key={home.id}
              >
                <div className="card h-100 p-4">

                  <div className="d-flex justify-content-between mb-4">
                    <div className="d-flex align-items-center">
                      <i className="bi bi-house-door-fill fs-2 me-3"></i>

                      <div>
                        <h5 className="mb-1">{home.name}</h5>
                        <small className="text-muted-custom">
                          {home.public_id}
                        </small>
                      </div>
                    </div>

                    <span className="badge text-bg-success">
                      Active
                    </span>
                  </div>

                  <p className="text-muted-custom">
                    <i className="bi bi-geo-alt me-2"></i>
                    {home.address || "No address added"}
                  </p>

                  <button className="btn btn-outline-primary w-100 mt-auto">
                    Manage Home
                    <i className="bi bi-arrow-right ms-2"></i>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>

      {/* Add Home Modal */}
      {showModal && (
        <>
          <div
            className="modal d-block"
            tabIndex="-1"
            style={{ backgroundColor: "rgba(0, 0, 0, 0.65)" }}
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">

                <div className="modal-header">
                  <h5 className="modal-title">
                    <i className="bi bi-house-add me-2"></i>
                    Add Smart Home
                  </h5>

                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowModal(false)}
                    disabled={saving}
                  />
                </div>

                <form onSubmit={createHome}>

                  <div className="modal-body">

                    {formError && (
                      <div className="alert alert-danger">
                        {formError}
                      </div>
                    )}

                    <div className="mb-3">
                      <label className="form-label">
                        Home Name *
                      </label>

                      <input
                        type="text"
                        className="form-control"
                        placeholder="Example: Kasim's Home"
                        value={homeName}
                        onChange={(e) => setHomeName(e.target.value)}
                        maxLength="100"
                        autoFocus
                      />
                    </div>

                    <div className="mb-2">
                      <label className="form-label">
                        Address
                      </label>

                      <textarea
                        className="form-control"
                        rows="3"
                        placeholder="Optional home address"
                        value={homeAddress}
                        onChange={(e) => setHomeAddress(e.target.value)}
                      />
                    </div>

                  </div>

                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setShowModal(false)}
                      disabled={saving}
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={saving}
                    >
                      {saving ? (
                        <>
                          <span
                            className="spinner-border spinner-border-sm me-2"
                            role="status"
                          />
                          Creating...
                        </>
                      ) : (
                        <>
                          <i className="bi bi-check-lg me-2"></i>
                          Create Home
                        </>
                      )}
                    </button>
                  </div>

                </form>
              </div>
            </div>
          </div>
        </>
      )}
    </Layout>
  );
}