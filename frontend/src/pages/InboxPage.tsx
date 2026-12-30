import { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fetchApi } from '../services/api';
import { Session } from '../session';
import { formatApiError } from '../utils/errors';
import type { RFP } from '../types/rfp';
import type { Vendor } from '../types/vendor';

interface Reply {
  id: string;
  sender_email: string;
  subject: string;
  body: string;
  rfp_id?: string;
  vendor_id?: string;
  proposal_id?: string;
}
interface Bid { reviewed_at?: string; reviewed_by?: string; id: string; updated_at: string; status: string; proposal_text: string }

export function InboxPage() {
  const { role, localMailpit } = useContext(Session);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [rfps, setRfps] = useState<RFP[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [selected, setSelected] = useState<Reply>();
  const [bid, setBid] = useState<Bid>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>) {
    setError('');
    setBusy(true);
    try { await action(); }
    catch (err) { setError(formatApiError(err)); }
    finally { setBusy(false); }
  }

  async function load() {
    const [messages, requests, suppliers] = await Promise.all([
      fetchApi<{data: {emails: Reply[]}}>('/emails/received'), api.getAllRFPs(), api.getAllVendors(),
    ]);
    setReplies(messages.data.emails);
    setRfps(requests.data);
    setVendors(suppliers.data);
  }

  useEffect(() => { void run(load); }, []);

  async function openReply(id: string) {
    const {data} = await fetchApi<{data: Reply}>('/emails/received/' + id);
    setSelected(data);
    setBid(undefined);
    if (data.proposal_id) {
      const proposal = await fetchApi<{data: Bid}>('/proposals/' + data.proposal_id);
      setBid(proposal.data);
    }
  }

  return <div className="rfp-form">
    <div className="page-header"><h1>Vendor inbox</h1>
      <p className="subtitle">Match a reply to an invitation, then check the quote before ranking.</p>
    </div>
    {error && <p role="alert" className="error-message">{error}</p>}
    {busy && <p role="status">Updating inbox…</p>}
    {!selected ? <>
      <button disabled={busy} className="btn btn-secondary" onClick={() => run(load)}>Refresh</button>{' '}
      {role === 'admin' && <button className="btn btn-primary" disabled={busy}
        onClick={() => run(async () => { await fetchApi('/emails/check', {method:'POST'}); await load(); })}>Check mailbox</button>}
      {!busy && !error && !replies.length && <p>No replies received yet.</p>}
      {replies.map(reply => <button key={reply.id} type="button" className="overview-row"
        style={{width:'100%', textAlign:'left', overflowWrap:'anywhere'}} disabled={busy}
        onClick={() => run(() => openReply(reply.id))}>
        <span>{reply.subject || 'No subject'}<small>{reply.sender_email}</small></span>
        <span>{reply.proposal_id ? 'View quote' : reply.rfp_id && reply.vendor_id ? 'Review' : 'Match'}</span>
      </button>)}
    </> : <>
      <button className="btn btn-secondary" disabled={busy}
        onClick={() => { setSelected(undefined); setBid(undefined); void run(load); }}>← All replies</button>
      <h2>{selected.subject}</h2>
      <p>{selected.sender_email}</p>
      <p style={{whiteSpace:'pre-wrap', overflowWrap:'anywhere', maxHeight:300, overflowY:'auto'}}>{selected.body}</p>
      {!bid && selected.proposal_id ? <p>Linked proposal unavailable. Reopen this message to retry.</p> : !bid ? <form onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const manual = localMailpit || (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'manual';
        const match = Object.fromEntries(values);
        void run(async () => {
          if (!selected.rfp_id || !selected.vendor_id) {
            await fetchApi('/emails/received/' + selected.id + '/match', {method:'POST',body:JSON.stringify(match)});
            setSelected({...selected, rfp_id:String(values.get('rfp_id')), vendor_id:String(values.get('vendor_id'))});
          }
          const result = await fetchApi<{data:{proposal:Bid}}>('/proposals/parse/email/' + selected.id, {method:'POST',body:JSON.stringify({...match, manual})});
          setBid(result.data.proposal);
        });
      }}>
        <div className="form-group"><label htmlFor="request">Invitation</label>
          <select disabled={busy} id="request" name="rfp_id" defaultValue={selected.rfp_id || ''} required>
            <option value="">Choose an RFP</option>
            {rfps.filter(r => selected.rfp_id ? r.id === selected.rfp_id : ['sent', 'in_review'].includes(r.status)).map(r => <option key={r.id} value={r.id}>{r.rfp_number} · {r.title}</option>)}
          </select></div>
        <div className="form-group"><label htmlFor="supplier">Sender matching the invited vendor</label>
          <select disabled={busy} id="supplier" name="vendor_id" defaultValue={selected.vendor_id || ''} required>
            <option value="">Choose a matching vendor</option>
            {vendors.filter(v => (!selected.vendor_id || !selected.rfp_id || v.id === selected.vendor_id) && v.email.toLowerCase() === selected.sender_email?.toLowerCase())
              .map(v => <option key={v.id} value={v.id}>{v.company_name} · {v.email}</option>)}
          </select></div>
        <p className="form-hint">{localMailpit ? 'Local Mailpit · Review the text manually. No AI request will be made.' : 'Review the original text yourself or send it to the configured AI provider. Both options require confirmation.'}</p>
        <button disabled={busy} value="manual" className="btn btn-primary">Review manually</button>{' '}
        {!localMailpit && <button disabled={busy} value="ai" className="btn btn-secondary">{selected.rfp_id && selected.vendor_id ? 'Extract quote' : 'Match and extract quote'}</button>}
      </form> : bid.status === 'pending' || (bid.status === 'submitted' && !bid.reviewed_at) ? <form onSubmit={event => {
        event.preventDefault();
        const text = String(new FormData(event.currentTarget).get('quote')).trim();
        if (!text) return setError('Enter the verified proposal text.');
        void run(async () => {
          const result = await fetchApi<{data:Bid}>('/proposals/' + bid.id, {
            method:'PUT', body:JSON.stringify({status:'submitted', proposal_text:text, expectedUpdatedAt:bid.updated_at}),
          });
          setBid(result.data);
        });
      }}>
        <div className="form-group"><label htmlFor="quote">Verify the quote against the reply</label>
          <textarea disabled={busy} id="quote" name="quote" defaultValue={bid.proposal_text} rows={10} required />
          <p className="form-hint">Include one total with its currency, for example Total Price: USD 1250.00</p></div>
        <button className="btn btn-primary" disabled={busy}>Confirm quote for comparison</button>
      </form> : <p role="status">Quote status · {bid.status} <Link to={'/rfps/' + selected.rfp_id + '/proposals'}>Compare proposals →</Link></p>}
    </>}
  </div>;
}
