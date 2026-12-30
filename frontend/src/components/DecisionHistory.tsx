import { useEffect, useRef, useState } from 'react';
import { useCanEdit } from '../session';
import { fetchApi } from '../services/api';
import type { Proposal } from '../types/proposal';
import { formatApiError } from '../utils/errors';

interface Decision {
  _id: string;
  proposalId: string;
  vendorName: string;
  quote: string;
  decidedBy: string;
  decidedAt: string;
  reason: string;
}

export function DecisionHistory({ id, proposals }: { id: string; proposals: Proposal[] }) {
  const canEdit = useCanEdit();
  const requestId = useRef<string>();
  const path = `/rfps/${id}/decisions`;
  const [history, setHistory] = useState<Decision[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const eligible = proposals.filter(p => p.verified !== false && p.vendorAvailable !== false && p.sourceText?.trim() && ['submitted', 'under_review', 'accepted'].includes(p.status));

  useEffect(() => {
    let active = true;
    setError('');
    fetchApi<{ data: Decision[] }>(path).then(({ data }) => {
      if (active) setHistory(data);
    }).catch(err => {
      if (active) setError(formatApiError(err, 'Could not load history.'));
    });
    return () => { active = false; };
  }, [path, retry]);

  async function record(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const reason = String(values.get('reason')).trim();
    if (!reason) return setError('Explain your decision before saving.');
    setBusy(true);
    setError('');
    try {
      const selected = proposals.find(p => p.proposalId === values.get('proposalId'));
      if (!selected) throw new Error('Select a current proposal.');
      requestId.current ??= crypto.randomUUID();
      const { data } = await fetchApi<{ data: Decision[] }>(path, {
        method: 'POST', body: JSON.stringify({ requestId:requestId.current, proposalId: selected.proposalId, expectedQuote: selected.sourceText, reason }),
      });
      setHistory(data);
      requestId.current = undefined;
      form.reset();
    } catch (err) {
      setError(formatApiError(err, 'Unable to confirm your decision. Check history before retrying.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="comparison-panel">
      <h2>Decision history</h2>
      {error && <p role="alert">{error} <button className="btn btn-secondary" disabled={busy} onClick={() => setRetry(retry + 1)}>Refresh history</button></p>}
      <div aria-live="polite">
        {!history && !error && <p>Loading decisions…</p>}
        {history?.length === 0 && <p>No decisions recorded.</p>}
        {history?.map(item => (
          <article key={item._id}>
            <strong>{item.vendorName}</strong>
            <p>{item.reason}</p>
            <small>{item.decidedBy} · {new Date(item.decidedAt).toLocaleString()}</small>
            <details><summary>Quote at decision time</summary><pre>{item.quote}</pre></details>
          </article>
        ))}
      </div>
      {canEdit && history && eligible.length > 0 && (
        <form onSubmit={record} onChange={() => { requestId.current = undefined; }}>
          <h3>Record a decision</h3>
          <p className="form-hint">Choose any eligible proposal and explain your reasoning. This adds a permanent entry without contacting vendors.</p>
          <div className="form-group">
            <label htmlFor="proposalId">Proposal</label>
            <select disabled={busy} id="proposalId" name="proposalId" required defaultValue="">
              <option value="" disabled>Select a proposal</option>
              {eligible.map(p => <option key={p.proposalId} value={p.proposalId}>{p.vendorCompany || p.vendorName} · {p.pricing.totalPrice || 'Price missing'}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="reason">Reason</label>
            <textarea disabled={busy} id="reason" name="reason" maxLength={2000} required />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Record decision'}</button>
        </form>
      )}
    </section>
  );
}
