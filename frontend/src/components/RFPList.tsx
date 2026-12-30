import { useCanEdit } from '../session';
import { useEffect, useState } from 'react';
import { Link, useMatch } from 'react-router-dom';
import { api } from '../services/api';
import type { RFP, RFPStatus } from '../types/rfp';
import { formatApiError } from '../utils/errors';

export function RFPList() {
  const canEdit = useCanEdit();
  const comparing = useMatch('/rfps/comparison');
  const [rfps, setRfps] = useState<RFP[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<RFPStatus | undefined>();

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api.getAllRFPs(statusFilter).then(({data}) => {
      if (active) setRfps(data);
    }).catch(err => {
      if (active) setError(formatApiError(err, 'Failed to load RFPs'));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [statusFilter, retry]);

  const getStatusBadgeClass = (status: RFPStatus) => {
    const statusClasses: Record<RFPStatus, string> = {
      draft: 'status-draft',
      sent: 'status-sent',
      in_review: 'status-in-review',
      closed: 'status-closed',
      cancelled: 'status-cancelled',
    };
    return statusClasses[status] || '';
  };

  const formatDate = (dateString: string | null | undefined, timeZone?: string) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      timeZone,
      month: 'short',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <div className="rfp-list">
        <div className="loading-state">
          <span className="spinner"></span>
          <p>Loading RFPs...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rfp-list">
      <div className="rfp-list-header">
        <h1>{comparing ? 'Select an RFP to compare proposals' : 'RFPs'}</h1>
        {canEdit && <Link to="/rfps/create" className="btn btn-primary">
          + Create New RFP
        </Link>}
      </div>

      <div className="rfp-filters">
        <label htmlFor="status-filter">Filter by Status:</label>
        <select
          id="status-filter"
          value={statusFilter || ''}
          onChange={(e) =>
            setStatusFilter(e.target.value ? (e.target.value as RFPStatus) : undefined)
          }
        >
          <option value="">All</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="in_review">In Review</option>
          <option value="closed">Closed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {error && (
        <div className="error-message">
          {error}
          <button onClick={() => setRetry(r => r + 1)} className="btn-retry">
            Retry
          </button>
        </div>
      )}

      {error ? null : rfps.length === 0 ? (
        <div className="empty-state">
          <p>No RFPs found</p>
          {canEdit && <Link to="/rfps/create" className="btn btn-primary">
            Create Your First RFP
          </Link>}
        </div>
      ) : (
        <div className="rfp-grid">
          {rfps.map((rfp) => (
            <Link key={rfp.id} to={`/rfps/${rfp.id}${comparing ? '/proposals' : ''}`} className="rfp-card">
              <div className="rfp-card-header">
                <h3>{rfp.title}</h3>
                <span className={`status-badge ${getStatusBadgeClass(rfp.status)}`}>
                  {rfp.status.replace('_', ' ')}
                </span>
              </div>
              <div className="rfp-card-body">
                <div className="rfp-card-field">
                  <strong>RFP Number:</strong> {rfp.rfp_number}
                </div>
                {rfp.description && (
                  <div className="rfp-card-field">
                    <p className="rfp-description-preview">
                      {rfp.description.length > 150
                        ? `${rfp.description.substring(0, 150)}...`
                        : rfp.description}
                    </p>
                  </div>
                )}
                {rfp.due_date && (
                  <div className="rfp-card-field">
                    <strong>Due Date:</strong> {formatDate(rfp.due_date, 'UTC')}
                  </div>
                )}
              </div>
              <div className="rfp-card-footer">
                <span className="rfp-meta">
                  Created: {formatDate(rfp.created_at)}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

