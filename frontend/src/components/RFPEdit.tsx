import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../services/api';
import type { RFP, UpdateRFPInput } from '../types/rfp';
import { formatApiError } from '../utils/errors';

export function RFPEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [rfp, setRfp] = useState<RFP | null>(null);
  const [formData, setFormData] = useState<UpdateRFPInput>({
    title: '',
    description: '',
    rfp_number: '',
    status: 'draft',
    due_date: undefined,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id) {
      loadRFP(id);
    }
  }, [id]);

  const loadRFP = async (rfpId: string) => {
    setLoading(true);
    setError(null);

    try {
      const response = await api.getRFPById(rfpId);
      const rfpData = response.data;
      setRfp(rfpData);
      setFormData({
        title: rfpData.title || '',
        description: rfpData.description || '',
        rfp_number: rfpData.rfp_number || '',
        status: rfpData.status || 'draft',
        due_date: rfpData.due_date || undefined,
      });
    } catch (err) {
      setError(formatApiError(err, 'Failed to load RFP'));
    } finally {
      setLoading(false);
    }
  };

  const handleFormChange = (field: keyof UpdateRFPInput, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!id) return;

    setSaving(true);
    setError(null);

    try {
      await api.updateRFP(id, formData);
      navigate(`/rfps/${id}`);
    } catch (err) {
      setError(formatApiError(err, 'Failed to update RFP'));
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rfp-edit">
        <div className="loading-state">
          <span className="spinner" />
          <p>Loading RFP...</p>
        </div>
      </div>
    );
  }

  if (error && !rfp) {
    return (
      <div className="rfp-edit">
        <div className="error-message">
          <span>{error}</span>
          <div className="error-actions">
            <Link to="/rfps" className="btn btn-secondary">
              Back to RFPs
            </Link>
            <button className="btn btn-primary" onClick={() => id && loadRFP(id)}>
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rfp-edit">
      <div className="rfp-edit-header">
        <div className="rfp-edit-header-left">
          <Link to={id ? `/rfps/${id}` : '/rfps'} className="back-link">
            ← Back to RFP
          </Link>
          <h1>Edit RFP</h1>
          {rfp && (
            <p className="subtitle">RFP Number: {rfp.rfp_number}</p>
          )}
        </div>
      </div>

      {error && (
        <div className="error-message">{error}</div>
      )}

      <form className="rfp-form" onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="title">Title *</label>
          <input
            id="title"
            type="text"
            value={formData.title}
            onChange={(e) => handleFormChange('title', e.target.value)}
            required
            disabled={saving}
          />
        </div>

        <div className="form-group">
          <label htmlFor="rfp_number">RFP Number *</label>
          <input
            id="rfp_number"
            type="text"
            value={formData.rfp_number}
            onChange={(e) => handleFormChange('rfp_number', e.target.value)}
            required
            disabled={saving}
          />
        </div>

        <div className="form-group">
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            value={formData.description || ''}
            onChange={(e) => handleFormChange('description', e.target.value)}
            rows={8}
            disabled={saving}
          />
        </div>

        <div className="form-group">
          <label htmlFor="status">Status</label>
          <select
            id="status"
            value={formData.status || 'draft'}
            onChange={(e) => handleFormChange('status', e.target.value as any)}
            disabled={saving}
          >
            <option value="draft">Draft</option>
            <option value="sent">Sent</option>
            <option value="in_review">In Review</option>
            <option value="closed">Closed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="due_date">Due Date</label>
          <input
            id="due_date"
            type="date"
            value={formData.due_date ? new Date(formData.due_date).toISOString().split('T')[0] : ''}
            onChange={(e) => handleFormChange('due_date', e.target.value)}
            disabled={saving}
          />
        </div>

        <div className="form-actions">
          <Link
            to={id ? `/rfps/${id}` : '/rfps'}
            className="btn btn-secondary"
            style={{ textDecoration: 'none' }}
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}

