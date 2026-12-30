import { Session } from '../session';
import { useContext, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RFPSend } from '../components/RFPSend';
import { api, fetchApi } from '../services/api';
import type { Vendor, VendorEmailLog } from '../types/vendor';
import type { RFP } from '../types/rfp';
import { formatApiError } from '../utils/errors';

export function RFPSendPage() {
  const {localMailpit} = useContext(Session);
  const [search, setSearch] = useSearchParams();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [rfps, setRfps] = useState<RFP[]>();
  const [activity, setActivity] = useState(0);
  const [activityError, setActivityError] = useState(false);
  const [logs, setLogs] = useState<VendorEmailLog[]>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    Promise.all([api.getAllVendors(), api.getAllRFPs()]).then(([contacts, requests]) => {
      if (!active) return;
      setVendors(contacts.data.filter(v => v.status === 'active'));
      setRfps(requests.data.filter(r => r.status === 'draft' || r.status === 'sent'));
    }).catch(err => {
      if (active) setError(formatApiError(err, 'Unable to load contacts and RFPs.'));
    });
    return () => { active = false; };
  }, [retry]);

  useEffect(() => {
    let active = true;
    api.getVendorEmailLogs().then(({data}) => {
      if (active) { setLogs(data); setActivityError(false); }
    }).catch(() => {
      if (active) setActivityError(true);
    });
    return () => { active = false; };
  }, [activity,retry]);

  const selected = rfps?.find(rfp => rfp.id === search.get('rfp'));
  return (
    <div className="rfp-send-page">
      <h1>Prepare invitations</h1>
      {error ? (
        <div className="error-message" role="alert">
          {error}<button className="btn btn-secondary" onClick={() => setRetry(retry + 1)}>Retry</button>
        </div>
      ) : !rfps ? <p>Loading RFPs and vendors…</p> : (
        <div className="vendor-panel">
          {selected ? (
            <RFPSend key={selected.id} rfp={selected} vendors={vendors}
              onChange={() => setSearch({})}
              onResults={results => { setActivity(n => n+1); setLogs(current => [
                ...results, ...(current ?? []).filter(log => !results.some(item => item.id === log.id)),
              ]); }} />
          ) : (
            <div className="form-group">
              <label htmlFor="rfpSelect">Select a draft or sent RFP</label>
              <select id="rfpSelect" value="" onChange={event => setSearch({ rfp: event.target.value })}>
                <option value="" disabled>{rfps.length ? 'Choose an RFP…' : 'No eligible RFPs'}</option>
                {rfps.map(rfp => <option value={rfp.id} key={rfp.id}>{rfp.rfp_number} · {rfp.title}</option>)}
              </select>
            </div>
          )}
        </div>
      )}
      <section className="email-log-section">
        <h2>Recent invitation activity</h2>
        <button className="btn btn-secondary" onClick={() => setActivity(n => n+1)}>Refresh activity</button>
        {activityError && <p role="alert">Activity could not refresh. Verify delivery before retrying.</p>}
        {!logs ? <p>Activity unavailable.</p> : logs.length === 0 ? <p>No invitations recorded yet.</p> : (
          <ul className="email-log-list">
            {logs.map(log => (
              <li key={log.id} className={`email-log-item email-log-${log.status}`}>
                <div>
                  <strong>{log.vendor_name} · {log.vendor_email}</strong>
                  <p>{log.subject}</p>
                  {localMailpit && log.status === 'sent' && <LocalReply id={log.id} />}
                </div>
                <div className="email-log-meta">
                  <strong className="email-log-status">{log.status === 'queued' ? 'Unconfirmed' : log.status}</strong>
                  <small>{new Date(log.timestamp).toLocaleString()}</small>
                  {log.message && <small>{log.message}</small>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function LocalReply({id}: {id:string}) {
  const [status,setStatus] = useState<'ready'|'sending'|'sent'|'failed'>('ready');
  if (status === 'sent') return <p role="status">Sent to Mailpit. Open Inbox and choose Check mailbox.</p>;
  return <details>
    <summary>Simulate local reply</summary>
    <form className="form-group" onSubmit={async event => {
      event.preventDefault();
      const text = new FormData(event.currentTarget).get('text');
      setStatus('sending');
      try {
        await fetchApi('/local/reply/' + id, {method:'POST', body:JSON.stringify({text})});
        setStatus('sent');
      } catch { setStatus('failed'); }
    }}>
      <label htmlFor={'local-'+id}>Synthetic vendor response</label>
      <textarea id={'local-'+id} name="text" required maxLength={6000} rows={4} disabled={status==='sending'}
        defaultValue={'Total Price: USD 1200.00\nDelivery Terms: 14 days\nPayment Terms: Net 30'} />
      <button className="btn btn-secondary" disabled={status==='sending'}>Send to Mailpit</button>
      {status==='failed' && <p role="alert">Check Mailpit for a copy before retrying.</p>}
    </form>
  </details>;
}
