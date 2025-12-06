import { useMemo, useState } from 'react';
import type { Vendor, VendorEmailLog } from '../types/vendor';
import type { RFP } from '../types/rfp';

interface RFPSendProps {
  vendors: Vendor[];
  rfps: RFP[];
  selectedVendorIds: string[];
  selectedRfpId: string;
  onVendorSelectionChange: (ids: string[]) => void;
  onRfpSelectionChange: (id: string) => void;
  emailSubject: string;
  emailBody: string;
  onEmailSubjectChange: (value: string) => void;
  onEmailBodyChange: (value: string) => void;
  onSend: () => Promise<void>;
  sending: boolean;
  emailLogs: VendorEmailLog[];
}

export function RFPSend({
  vendors,
  rfps,
  selectedVendorIds,
  selectedRfpId,
  onVendorSelectionChange,
  onRfpSelectionChange,
  emailSubject,
  emailBody,
  onEmailSubjectChange,
  onEmailBodyChange,
  onSend,
  sending,
  emailLogs,
}: RFPSendProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredVendors = useMemo(() => {
    if (!searchTerm) {
      return vendors;
    }
    return vendors.filter((vendor) => {
      const target = `${vendor.name} ${vendor.company_name} ${vendor.email}`.toLowerCase();
      return target.includes(searchTerm.toLowerCase());
    });
  }, [vendors, searchTerm]);

  const toggleVendor = (vendorId: string) => {
    if (selectedVendorIds.includes(vendorId)) {
      onVendorSelectionChange(selectedVendorIds.filter((id) => id !== vendorId));
    } else {
      onVendorSelectionChange([...selectedVendorIds, vendorId]);
    }
  };

  const handleSelectAll = () => {
    const filteredIds = filteredVendors.map((vendor) => vendor.id);
    const next = new Set([...selectedVendorIds, ...filteredIds]);
    onVendorSelectionChange([...next]);
  };

  const handleClearSelection = () => {
    onVendorSelectionChange([]);
  };

  const handleSend = async () => {
    await onSend();
  };

  return (
    <div className="vendor-panel">
      <div className="vendor-panel-header">
        <div>
          <h2>Send RFPs</h2>
          <p className="subtitle">
            Pick vendors, preview the outbound email, and send invitations with one click.
          </p>
        </div>
      </div>

      <div className="rfp-send-section">
        <div className="form-group">
          <label htmlFor="rfpSelect">Select RFP (Optional)</label>
          <select
            id="rfpSelect"
            value={selectedRfpId}
            onChange={(e) => onRfpSelectionChange(e.target.value)}
            className="form-control"
          >
            <option value="">-- No RFP selected --</option>
            {rfps.map((rfp) => (
              <option key={rfp.id} value={rfp.id}>
                {rfp.rfp_number} - {rfp.title} ({rfp.status})
              </option>
            ))}
          </select>
          <p className="form-hint">
            Selecting an RFP will auto-fill the email subject and body with RFP details.
          </p>
        </div>

        <div className="vendor-search">
          <input
            type="text"
            placeholder="Search vendors to invite..."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>

        <div className="rfp-send-selection">
          <div className="selection-header">
            <span>
              Selected {selectedVendorIds.length} / {vendors.length} vendors
            </span>
            <div className="selection-actions">
              <button type="button" className="btn btn-secondary" onClick={handleSelectAll}>
                Select Filtered
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleClearSelection}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="vendor-pill-list">
            {filteredVendors.map((vendor) => {
              const isSelected = selectedVendorIds.includes(vendor.id);
              return (
                <button
                  type="button"
                  key={vendor.id}
                  className={`vendor-pill ${isSelected ? 'vendor-pill-selected' : ''}`}
                  onClick={() => toggleVendor(vendor.id)}
                >
                  <span>{vendor.name}</span>
                  <small>{vendor.company_name}</small>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rfp-email-composer">
          <div className="form-group">
            <label htmlFor="emailSubject">Email Subject</label>
            <input
              id="emailSubject"
              value={emailSubject}
              onChange={(event) => onEmailSubjectChange(event.target.value)}
              placeholder="Invitation to submit proposal for RFP #2024-01"
            />
          </div>
          <div className="form-group">
            <label htmlFor="emailBody">Email Body</label>
            <textarea
              id="emailBody"
              value={emailBody}
              onChange={(event) => onEmailBodyChange(event.target.value)}
              rows={6}
            />
            <p className="form-hint">
              Tip: Personalization tokens such as {'{vendor_name}'} are resolved by the backend.
            </p>
          </div>
        </div>

        <div className="email-preview-card">
          <h3>Email Preview</h3>
          <p>
            <strong>Subject:</strong> {emailSubject || 'No subject'}
          </p>
          <div className="email-preview-body">
            {emailBody ? (
              emailBody.split('\n').map((line, index) => <p key={index}>{line}</p>)
            ) : (
              <p className="text-muted">Draft your email to see a preview.</p>
            )}
          </div>
          <button
            type="button"
            className="btn btn-primary btn-large"
            onClick={handleSend}
            disabled={sending || selectedVendorIds.length === 0}
          >
            {sending ? 'Sending...' : 'Send RFP Invitations'}
          </button>
        </div>
      </div>

      <div className="email-log-section">
        <div className="email-log-header">
          <h3>Recent Email Activity</h3>
          <span className="text-muted">
            Tracking delivery status across all vendor invitations.
          </span>
        </div>
        {emailLogs.length === 0 ? (
          <div className="empty-state">
            <p>No email activity to show yet.</p>
            <p className="text-muted">Send an RFP invitation to see live delivery logs.</p>
          </div>
        ) : (
          <ul className="email-log-list">
            {emailLogs.map((log) => (
              <li key={log.id} className={`email-log-item email-log-${log.status}`}>
                <div>
                  <strong>{log.vendor_name}</strong>
                  <p className="text-muted">{log.vendor_email}</p>
                  <p>{log.subject}</p>
                </div>
                <div className="email-log-meta">
                  <span className="email-log-status">{log.status}</span>
                  <small>
                    {new Date(log.timestamp).toLocaleString('en-US', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </small>
                  {log.message && <small className="text-muted">{log.message}</small>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

