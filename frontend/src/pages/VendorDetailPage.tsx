import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api';
import type { Vendor, VendorEmailLog } from '../types/vendor';
import { formatApiError } from '../utils/errors';

export function VendorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [emailLogs, setEmailLogs] = useState<VendorEmailLog[]>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    Promise.allSettled([api.getVendorById(id),api.getVendorEmailLogs(id)]).then(([details,logs]) => {
      if (!active) return;
      if (details.status === 'fulfilled') setVendor(details.value.data);
      else setError(formatApiError(details.reason, 'Unable to load vendor'));
      setEmailLogs(logs.status === 'fulfilled' ? logs.value.data : undefined);
      setLoading(false);
    });
    return () => { active = false; };
  }, [id,retry]);

  if (!id) {
    return (
      <div className="vendor-detail">
        <p>Vendor not found.</p>
        <Link to="/vendors" className="btn btn-primary">
          Back to Vendors
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="loading-state">
        <span className="spinner" />
        <p>Loading vendor...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-message">
        <span>{error}</span>
        <div className="error-actions">
          <button className="btn-retry" onClick={() => setRetry(r => r + 1)}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="vendor-detail">
        <p>Vendor not available.</p>
        <Link to="/vendors" className="btn btn-primary">
          Back to Vendors
        </Link>
      </div>
    );
  }

  return (
    <div className="vendor-detail">
      <Link to="/vendors" className="back-link">
        ← Back to Vendors
      </Link>

      <div className="vendor-detail-header">
        <div>
          <h1>{vendor.name}</h1>
          <p className="subtitle">{vendor.company_name}</p>
        </div>
        <span className={`status-chip status-chip-${vendor.status}`}>{vendor.status}</span>
      </div>

      <div className="vendor-detail-grid">
        <div className="vendor-detail-card">
          <h3>Contact</h3>
          <ul>
            <li>
              <strong>Email:</strong> {vendor.email}
            </li>
            {vendor.phone && (
              <li>
                <strong>Phone:</strong> {vendor.phone}
              </li>
            )}
            {vendor.contact_person && (
              <li>
                <strong>Primary Contact:</strong> {vendor.contact_person}
              </li>
            )}
          </ul>
        </div>
        <div className="vendor-detail-card">
          <h3>Company</h3>
          <ul>
            {vendor.website && (
              <li>
                <strong>Website:</strong>{' '}
                <a href={vendor.website} target="_blank" rel="noreferrer">
                  {vendor.website}
                </a>
              </li>
            )}
            {vendor.address && (
              <li>
                <strong>Address:</strong> {vendor.address}
              </li>
            )}
            <li>
              <strong>Created:</strong>{' '}
              {new Date(vendor.created_at).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </li>
            <li>
              <strong>Updated:</strong>{' '}
              {new Date(vendor.updated_at).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </li>
          </ul>
        </div>
      </div>

      <div className="email-log-section">
        <div className="email-log-header">
          <h3>Email Activity</h3>
          <span className="text-muted">Status for every RFP invitation sent to this vendor.</span>
        </div>
        {!emailLogs ? <p>Activity unavailable.</p> : emailLogs.length === 0 ? (
          <div className="empty-state">
            <p>No email history for this vendor yet.</p>
          </div>
        ) : (
          <ul className="email-log-list">
            {emailLogs.map((log) => (
              <li key={log.id} className={`email-log-item email-log-${log.status}`}>
                <div>
                  <p>
                    <strong>{log.subject}</strong>
                  </p>
                  {log.message && <p className="text-muted">{log.message}</p>}
                </div>
                <div className="email-log-meta">
                  <span className="email-log-status">{log.status === 'queued' ? 'Unconfirmed' : log.status}</span>
                  <small>
                    {new Date(log.timestamp).toLocaleString('en-US', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

