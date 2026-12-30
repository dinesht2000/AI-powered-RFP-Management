import { useCanEdit } from '../session';
import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { ArrowRight, ChevronRight, Clock, FileText, Inbox, RefreshCw, Users } from 'lucide-react';
import { api } from '../services/api';
import type { RFP } from '../types/rfp';

interface Snapshot {
  rfps?: RFP[];
  vendors?: number;
  pending?: { rfp_id: string; status:string }[];
}

function rows<T>(result: PromiseSettledResult<{ data: T[] }>) {
  return result.status === 'fulfilled' && Array.isArray(result.value?.data) ? result.value.data : undefined;
}

export function Home() {
  const canEdit = useCanEdit();
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.getAllRFPs(), api.getAllVendors(), api.getAllProposals()])
      .then(([requests, vendors, proposals]) => {
        if (active) setSnapshot({
          rfps: rows(requests),
          vendors: rows(vendors)?.length,
          pending: rows(proposals)?.filter(p => p.status === 'pending' || p.status === 'submitted' || p.status === 'under_review'),
        });
      });
    return () => { active = false; };
  }, [attempt]);

  const { rfps, vendors, pending } = snapshot ?? {};
  const recent = rfps?.slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 5);
  const queue = new Map<string, number>();
  pending?.forEach(({ rfp_id }) => queue.set(rfp_id, (queue.get(rfp_id) ?? 0) + 1));
  const unverified = new Set(pending?.filter(p => p.status === 'pending').map(p => p.rfp_id));
  const review = rfps?.filter(rfp => queue.has(rfp.id));
  const metrics = [
    { label: 'Total RFPs', count: rfps?.length, icon: FileText, path: '/rfps' },
    { label: 'Active RFPs', count: rfps?.filter(r => r.status !== 'closed' && r.status !== 'cancelled').length, icon: Clock, path: '/rfps' },
    { label: 'Vendors', count: vendors, icon: Users, path: '/vendors' },
    { label: 'Awaiting review', count: pending?.length, icon: Inbox, path: '/rfps/comparison' },
  ];
  const unavailable = snapshot ? 'Data unavailable' : 'Loading…';

  return (
    <div className="overview">
      <div className="overview-banner">
        <time>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</time>
        <h1>Procurement overview</h1>
      </div>
      <div className="overview-stats" aria-busy={!snapshot}>
        {metrics.map(({ label, count, icon: Icon, path }) => (
          <Link to={path} key={label}>
            <Icon size={18} aria-hidden /> {label}
            <strong>{count ?? <span aria-label={unavailable}>—</span>}</strong>
          </Link>
        ))}
      </div>
      {snapshot && metrics.some(item => item.count === undefined) && (
        <div className="overview-alert" role="alert">
          Some data couldn’t load. Check your connection and the API server.
          <button className="btn btn-secondary" onClick={() => { setSnapshot(undefined); setAttempt(a => a + 1); }}>
            <RefreshCw aria-hidden /> Retry
          </button>
        </div>
      )}
      <div className="overview-panels">
        <section>
          <h2>Recent RFPs <Link to="/rfps">View all <ArrowRight size={16} aria-hidden /></Link></h2>
          {!recent ? <p>{unavailable}</p> : recent.length === 0 ? (
            <p>No RFPs yet. {canEdit && <Link to="/rfps/create">Create your first RFP</Link>}</p>
          ) : recent.map(rfp => (
            <Link className="overview-row" key={rfp.id} to={`/rfps/${rfp.id}`}>
              <span>{rfp.title}<small>{rfp.rfp_number} · Created {new Date(rfp.created_at).toLocaleDateString()}</small></span>
              <span className={`status-badge status-${rfp.status.replace('_', '-')}`}>{rfp.status.replace('_', ' ')}</span>
              <ChevronRight size={16} aria-hidden />
            </Link>
          ))}
        </section>
        <section>
          <h2>Review queue <Link to="/rfps/comparison">Compare <ArrowRight size={16} aria-hidden /></Link></h2>
          {!pending || !review ? <p>{unavailable}</p> : review.length === 0 ? (
            <p>{pending.length ? 'No matching RFPs found.' : 'No proposals awaiting review.'}</p>
          ) : review.map(rfp => (
            <Link className="overview-row" key={rfp.id} to={canEdit && unverified.has(rfp.id) ? '/inbox' : `/rfps/${rfp.id}/proposals`}>
              <span>{rfp.title}<small>{queue.get(rfp.id)} {queue.get(rfp.id) === 1 ? 'proposal' : 'proposals'} to review{unverified.has(rfp.id) && ' · Verification pending'}</small></span>
              <ChevronRight size={16} aria-hidden />
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
