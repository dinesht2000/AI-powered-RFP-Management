import { Session } from '../session';
import { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../services/api';
import type { Vendor, VendorEmailLog } from '../types/vendor';
import type { RFP } from '../types/rfp';
import { formatApiError } from '../utils/errors';

interface RFPSendProps {
  rfp: RFP;
  vendors: Vendor[];
  onChange: () => void;
  onResults: (logs: VendorEmailLog[]) => void;
}

export function RFPSend({ rfp, vendors, onChange, onResults }: RFPSendProps) {
  const {localMailpit} = useContext(Session);
  const [search, setSearch] = useState('');
  const [ids, setIds] = useState<string[]>([]);
  const [subject, setSubject] = useState(`Invitation to submit a proposal · ${rfp.rfp_number}`);
  const [body, setBody] = useState(`Hello {vendor_name},

Please submit a proposal for ${rfp.rfp_number} · ${rfp.title}.

${rfp.description ?? ''}${rfp.due_date ? '\n\nProposal deadline: ' + rfp.due_date.slice(0, 10) : ''}

Kind regards,
Procurement Team`);
  const [preview, setPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const [unknown, setUnknown] = useState(false);
  const selected = vendors.filter(v => ids.includes(v.id));
  const filtered = vendors.filter(v => [v.name, v.company_name, v.email].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const personalize = (value: string, vendor: Vendor) => value.trim().replace(/\{vendor_name\}/g, () => vendor.name);
  const valid = ids.length > 0 && ids.length <= 100 && !!subject.trim() && !!body.trim()
    && selected.every(v => personalize(subject, v).length <= 250 && personalize(body, v).length <= 100000);

  async function send() {
    if (!valid || !preview || sending || unknown) return;
    setSending(true);
    setMessage('');
    try {
      const { data: { logs } } = await api.sendRFPToVendors({
        preview: selected.map(({id,name,email}) => ({id,name,email})),
        rfpId: rfp.id, vendorIds: ids, subject: subject.trim(), body: body.trim(),
      });
      onResults(logs);
      const sent = logs.filter(log => log.status === 'sent' || log.status === 'delivered');
      const failed = logs.filter(log => log.status === 'failed');
      const unconfirmed = ids.length - sent.length - failed.length;
      setMessage(`${sent.length} sent · ${failed.length} failed · ${unconfirmed} unconfirmed. ` +
        (unconfirmed ? 'Check activity before retrying. ' : '') +
        (failed.length ? 'Only failed recipients remain selected. Identical invitations reuse the previous result.' : ''));
      setIds(failed.map(log => log.vendor_id));
      setPreview(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setUnknown(true);
        setMessage('Recipients changed. Reload the page to prepare a fresh preview. No invitations were sent.');
        return;
      }
      setUnknown(true);
      setMessage(formatApiError(err, 'Unable to confirm the result.') + ' Check activity before preparing another invitation.');
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rfp-send-section">
      <div className="selection-header">
        <h2>{rfp.rfp_number} · {rfp.title}</h2>
        <button type="button" disabled={sending} className="btn btn-secondary" onClick={onChange}>Change RFP</button>
      </div>
      {localMailpit && <p className="overview-alert">Local demo · Invitations go only to Mailpit. Use synthetic vendor details.</p>}
      {message && <p role="status" className="overview-alert">{message}</p>}
      {preview ? (
        <>
          <h3>Review {selected.length} individual {selected.length === 1 ? 'invitation' : 'invitations'}</h3>
          {selected.map(vendor => (
            <article className="email-preview-card" key={vendor.id}>
              <strong>To {vendor.name} · {vendor.email}</strong>
              <span>{personalize(subject, vendor)}</span>
              <div className="email-preview-body">{personalize(body, vendor)}</div>
            </article>
          ))}
          <div className="form-actions">
            <button className="btn btn-secondary" disabled={sending} onClick={() => setPreview(false)}>Edit invitations</button>
            <button className="btn btn-primary" disabled={sending || unknown} onClick={send}>
              {sending ? 'Sending…' : `Send to ${selected.length} ${selected.length === 1 ? 'vendor' : 'vendors'}`}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="form-group">
            <label htmlFor="contacts">Search active vendors</label>
            <input id="contacts" type="search" value={search} onChange={event => setSearch(event.target.value)} />
          </div>
          <div className="rfp-send-selection">
            <div className="selection-header">
              <strong>{ids.length} selected</strong>
              <div className="selection-actions">
                <button className="btn btn-secondary" onClick={() => setIds([...new Set([...ids, ...filtered.map(v => v.id)])])}>
                  Select visible
                </button>
                <button className="btn btn-secondary" onClick={() => setIds([])}>Clear</button>
              </div>
            </div>
            <div className="vendor-pill-list">
              {!filtered.length && <p>No matching active vendors. <Link to="/vendors">Manage vendors</Link></p>}
              {filtered.map(v => (
                <label key={v.id} className={`vendor-pill ${ids.includes(v.id) ? 'vendor-pill-selected' : ''}`}>
                  <span><input type="checkbox" checked={ids.includes(v.id)} onChange={e =>
                    setIds(e.target.checked ? [...ids, v.id] : ids.filter(id => id !== v.id))} /> {v.name} · {v.company_name}</span>
                  <small>{v.email}</small>
                </label>
              ))}
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="emailSubject">Subject</label>
            <input id="emailSubject" value={subject} maxLength={250} onChange={e => setSubject(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="emailBody">Message</label>
            <textarea id="emailBody" value={body} maxLength={100000} rows={10} onChange={e => setBody(e.target.value)} />
            <p className="form-hint">Use {'{vendor_name}'} for the recipient’s name. Review each message before sending.</p>
          </div>
          {!valid && <p>Select 1–100 recipients and enter a subject up to 250 characters and a message up to 100,000 characters.</p>}
          <button className="btn btn-primary" disabled={!valid || unknown} onClick={() => { setMessage(''); setPreview(true); }}>Preview invitations</button>
        </>
      )}
    </section>
  );
}
