import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api';
import type { RFP } from '../types/rfp';
import { formatApiError } from '../utils/errors';
import { RFPForm } from './RFPForm';

export function RFPEdit() {
  const { id } = useParams();
  const [rfp, setRfp] = useState<RFP>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setError('');
    api.getRFPById(id).then(({ data }) => {
      if (active) setRfp(data);
    }).catch(err => {
      if (active) setError(formatApiError(err, 'Failed to load RFP.'));
    });
    return () => { active = false; };
  }, [id, retry]);

  return (
    <div className="rfp-creation">
      <Link to={`/rfps/${id}`} className="back-link">← Back to RFP</Link>
      <h1>Edit RFP</h1>
      {error ? (
        <div className="error-message" role="alert">
          {error}
          <button className="btn btn-secondary" onClick={() => setRetry(retry + 1)}>Retry</button>
        </div>
      ) : rfp && rfp.id === id ? <RFPForm key={id} rfp={rfp} /> : <p>Loading RFP…</p>}
    </div>
  );
}
