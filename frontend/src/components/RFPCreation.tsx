import { Session } from '../session';
import { useContext, useState } from 'react';
import { api } from '../services/api';
import type { GenerateRFPResponse } from '../types/rfp';
import { formatApiError } from '../utils/errors';
import { RFPForm } from './RFPForm';

export function RFPCreation() {
  const [brief, setBrief] = useState('');
  const [manual, setManual] = useState(!!useContext(Session).localMailpit);
  const [generated, setGenerated] = useState<GenerateRFPResponse['data']>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function generate(event: React.FormEvent) {
    event.preventDefault();
    if (!brief.trim()) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.generateRFPFromNaturalLanguage(brief.trim());
      setGenerated(data);
    } catch (err) {
      setError(formatApiError(err, 'Generation failed.') + ' You can continue manually with this brief.');
    } finally {
      setBusy(false);
    }
  }

  const extracted = generated?.extractedData;
  return (
    <div className="rfp-creation">
      <div className="rfp-creation-header">
        <h1>{generated ? 'Review saved draft' : 'New RFP'}</h1>
        <p className="subtitle">Review the scope and deadline before preparing vendor invitations.</p>
      </div>
      {manual || generated ? (
        <div className={generated ? 'rfp-review-container' : undefined}>
          {generated && (
            <aside className="extracted-data-panel">
              <h3>Original brief</h3>
              <p>{brief}</p>
              {extracted?.budget && <p><strong>Budget</strong> {extracted.budget}</p>}
              {extracted?.requirements && <ul>{extracted.requirements.map((item, i) => <li key={i}>{item}</li>)}</ul>}
              {extracted?.terms && <p><strong>Terms</strong> {extracted.terms}</p>}
            </aside>
          )}
          <RFPForm rfp={generated?.rfp} description={brief} />
        </div>
      ) : (
        <form className="natural-language-form" onSubmit={generate}>
          <div className="form-group">
            <label htmlFor="brief">Describe your procurement needs</label>
            <textarea id="brief" value={brief} onChange={event => setBrief(event.target.value)}
              placeholder="Include quantities, technical requirements, budget and due date."
              rows={8} disabled={busy} maxLength={100000} />
            <p className="form-hint">Generating sends this brief to the configured AI provider and saves a draft. No invitations go out.</p>
          </div>
          {error && <p role="alert" className="error-message">{error}</p>}
          <div className="form-actions">
            <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setManual(true)}>Write manually</button>
            <button className="btn btn-primary" type="submit" disabled={busy || !brief.trim()}>{busy ? 'Generating…' : 'Generate draft'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
