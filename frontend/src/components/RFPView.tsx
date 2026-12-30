import { useCanEdit } from '../session';
import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import type { RFP } from '../types/rfp';
import { formatApiError } from '../utils/errors';

export function RFPView() {
  const canEdit = useCanEdit();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [rfp, setRfp] = useState<RFP | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    api.getRFPById(id).then(({data}) => {
      if (active) setRfp(data);
    }).catch(err => {
      if (active) setError(formatApiError(err, 'Failed to load RFP'));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, retry]);

  const handleDelete = async () => {
    if (!id || !window.confirm('Are you sure you want to delete this RFP?')) {
      return;
    }

    setDeleting(true);
    try {
      await api.deleteRFP(id);
      navigate('/rfps');
    } catch (err) {
      setError(formatApiError(err, 'Failed to delete RFP'));
      setDeleting(false);
    }
  };

  const getStatusBadgeClass = (status: string) => {
    const statusClasses: Record<string, string> = {
      draft: 'status-draft',
      sent: 'status-sent',
      'in_review': 'status-in-review',
      closed: 'status-closed',
      cancelled: 'status-cancelled',
    };
    return statusClasses[status] || '';
  };

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      timeZone: 'UTC',
      month: 'long',
      day: 'numeric',
    });
  };

  const formatDateTime = (dateString: string | null | undefined) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading || (!error && rfp && id !== rfp.id)) {
    return (
      <div className="rfp-view">
        <div className="loading-state">
          <span className="spinner"></span>
          <p>Loading RFP...</p>
        </div>
      </div>
    );
  }

  if (error && !rfp) {
    return (
      <div className="rfp-view">
        <div className="error-message">
          {error}
          <div className="error-actions">
            <button onClick={() => setRetry(v => v + 1)} className="btn btn-secondary">
              Retry
            </button>
            <Link to="/rfps" className="btn btn-secondary">
              Back to List
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!rfp) {
    return (
      <div className="rfp-view">
        <div className="empty-state">
          <p>RFP not found</p>
          <Link to="/rfps" className="btn btn-primary">
            Back to List
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rfp-view">
      <div className="rfp-view-header">
        <div className="rfp-view-header-left">
          <Link to="/rfps" className="back-link">
            ← Back to RFPs
          </Link>
          <h1>{rfp.title}</h1>
          <div className="rfp-meta-header">
            <span className={`status-badge ${getStatusBadgeClass(rfp.status)}`}>
              {rfp.status.replace('_', ' ')}
            </span>
            <span className="rfp-number">RFP Number: {rfp.rfp_number}</span>
          </div>
        </div>
        <div className="rfp-view-actions">
          <Link to={`/rfps/${rfp.id}/proposals`} className="btn btn-primary">
            View Proposals
          </Link>
          {canEdit && <>
            {['draft', 'sent'].includes(rfp.status) && (
              <Link className="btn btn-primary" to={`/rfps/send?rfp=${rfp.id}`}>Prepare invitations</Link>
            )}
            <Link to={`/rfps/${rfp.id}/edit`} className="btn btn-secondary">
              Edit
            </Link>
            <button
              onClick={handleDelete}
              className="btn btn-danger"
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </button>
          </>}
        </div>
      </div>

      {error && (
        <div className="error-message">{error}</div>
      )}

      <div className="rfp-details">
        <div className="rfp-detail-section">
          <h2>Description</h2>
          <div className="rfp-detail-content">
            {rfp.description ? (
              <p className="rfp-description">{rfp.description}</p>
            ) : (
              <p className="text-muted">No description provided</p>
            )}
          </div>
        </div>

        <div className="rfp-detail-grid">
          <div className="rfp-detail-item">
            <h3>Status</h3>
            <span className={`status-badge ${getStatusBadgeClass(rfp.status)}`}>
              {rfp.status.replace('_', ' ')}
            </span>
          </div>

          <div className="rfp-detail-item">
            <h3>Due Date</h3>
            <p>{formatDate(rfp.due_date)}</p>
          </div>

          <div className="rfp-detail-item">
            <h3>Created By</h3>
            <p>{rfp.created_by || 'N/A'}</p>
          </div>

          <div className="rfp-detail-item">
            <h3>Created At</h3>
            <p>{formatDateTime(rfp.created_at)}</p>
          </div>

          <div className="rfp-detail-item">
            <h3>Last Updated</h3>
            <p>{formatDateTime(rfp.updated_at)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

