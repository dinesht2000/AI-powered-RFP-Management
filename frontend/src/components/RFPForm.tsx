import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../services/api';
import type { RFP, RFPStatus } from '../types/rfp';
import { formatApiError } from '../utils/errors';

export function RFPForm({ rfp, description }: { rfp?: RFP; description?: string }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const input = {
      expectedUpdatedAt: rfp?.updated_at,
      title: String(fields.get('title')).trim(),
      rfp_number: String(fields.get('number')).trim(),
      description: String(fields.get('description')).trim(),
      due_date: String(fields.get('deadline')) || null,
      status: (fields.get('status') || 'draft') as RFPStatus,
    };
    if (!input.title || !input.rfp_number) {
      setError('Enter a title and an RFP number.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data } = rfp ? await api.updateRFP(rfp.id, input) : await api.createRFP(input);
      navigate(`/rfps/${data.id}`);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409
        ? err.message : formatApiError(err, 'Unable to save the RFP.'));
      setBusy(false);
    }
  }

  return (
    <form className="rfp-form" onSubmit={save}>
      <fieldset disabled={busy}>
        <div className="form-group">
          <label htmlFor="title">Title *</label>
          <input id="title" name="title" defaultValue={rfp?.title} required maxLength={250} />
        </div>
        <div className="form-group">
          <label htmlFor="rfp_number">RFP number *</label>
          <input id="rfp_number" name="number" defaultValue={rfp?.rfp_number} required maxLength={100} />
        </div>
        <div className="form-group">
          <label htmlFor="description">Description</label>
          <textarea id="description" name="description" rows={8} maxLength={100000}
            defaultValue={rfp?.description ?? description} />
        </div>
        <div className="form-group">
          <label htmlFor="due_date">Proposal deadline</label>
          <input id="due_date" type="date" name="deadline" defaultValue={rfp?.due_date?.slice(0, 10)} />
        </div>
        {rfp && (
          <div className="form-group">
            <label htmlFor="status">Status</label>
            <select id="status" name="status" defaultValue={rfp.status}>
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="in_review">In review</option>
              <option value="closed">Closed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <p className="form-hint">Changing status doesn’t email vendors.</p>
          </div>
        )}
        {error && <p role="alert" className="error-message">{error}</p>}
        <div className="form-actions">
          <Link className="btn btn-secondary" to={rfp ? `/rfps/${rfp.id}` : '/rfps'}>Cancel</Link>
          <button className="btn btn-primary" type="submit">
            {busy ? 'Saving…' : rfp ? 'Save changes' : 'Save draft'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
