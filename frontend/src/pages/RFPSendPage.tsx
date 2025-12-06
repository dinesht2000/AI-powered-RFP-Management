import { useState, useEffect } from 'react';
import { RFPSend } from '../components/RFPSend';
import { api } from '../services/api';
import type { Vendor, VendorEmailLog } from '../types/vendor';
import type { RFP } from '../types/rfp';
import { formatApiError } from '../utils/errors';

export function RFPSendPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [rfps, setRfps] = useState<RFP[]>([]);
  const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
  const [selectedRfpId, setSelectedRfpId] = useState<string>('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [sending, setSending] = useState(false);
  const [emailLogs, setEmailLogs] = useState<VendorEmailLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadVendors();
    loadRFPs();
    loadEmailLogs();
  }, []);

  const loadVendors = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getAllVendors();
      setVendors(response.data || []);
    } catch (err) {
      setError(formatApiError(err, 'Failed to load vendors'));
    } finally {
      setLoading(false);
    }
  };

  const loadRFPs = async () => {
    try {
      const response = await api.getAllRFPs();
      setRfps(response.data || []);
    } catch (err) {
      console.warn('Failed to load RFPs', err);
    }
  };

  const loadEmailLogs = async () => {
    try {
      const response = await api.getVendorEmailLogs();
      setEmailLogs(response.data || []);
    } catch (err) {
      console.warn('Failed to load email logs', err);
    }
  };

  const handleSendRfp = async () => {
    if (selectedVendorIds.length === 0) {
      return;
    }

    setSending(true);
    try {
      await api.sendRFPToVendors({
        vendorIds: selectedVendorIds,
        subject: emailSubject,
        body: emailBody,
        rfpId: selectedRfpId || undefined,
      });
      
      // Reload email logs
      await loadEmailLogs();
      
      // Clear selection
      setSelectedVendorIds([]);
      setSelectedRfpId('');
      setEmailSubject('');
      setEmailBody('');
    } catch (err) {
      setError(formatApiError(err, 'Failed to send RFP'));
    } finally {
      setSending(false);
    }
  };

  // Update email subject/body when RFP is selected
  useEffect(() => {
    if (selectedRfpId && rfps.length > 0) {
      const selectedRfp = rfps.find((rfp) => rfp.id === selectedRfpId);
      if (selectedRfp) {
        if (!emailSubject) {
          setEmailSubject(`Invitation to submit proposal for ${selectedRfp.rfp_number}`);
        }
        if (!emailBody) {
          setEmailBody(`Hello {vendor_name},

We are pleased to invite you to submit a proposal for RFP ${selectedRfp.rfp_number}: ${selectedRfp.title}.

${selectedRfp.description ? `\n${selectedRfp.description}\n` : ''}${selectedRfp.due_date ? `\nProposal deadline: ${new Date(selectedRfp.due_date).toLocaleDateString()}\n` : ''}
Please review the attached scope and share your submission before the deadline.

Kind regards,
Procurement Team`);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRfpId, rfps]);

  if (loading) {
    return (
      <div className="loading-state">
        <span className="spinner" />
        <p>Loading vendors...</p>
      </div>
    );
  }

  return (
    <div className="rfp-send-page">
      <div className="page-header">
        <h1>Send RFP</h1>
        <p className="subtitle">Select vendors and send RFP invitations via email.</p>
      </div>

      {error && (
        <div className="error-message">
          <span>{error}</span>
          <div className="error-actions">
            <button className="btn-retry" onClick={loadVendors}>
              Retry
            </button>
          </div>
        </div>
      )}

      <RFPSend
        vendors={vendors}
        rfps={rfps}
        selectedVendorIds={selectedVendorIds}
        selectedRfpId={selectedRfpId}
        onVendorSelectionChange={setSelectedVendorIds}
        onRfpSelectionChange={setSelectedRfpId}
        emailSubject={emailSubject}
        emailBody={emailBody}
        onEmailSubjectChange={setEmailSubject}
        onEmailBodyChange={setEmailBody}
        onSend={handleSendRfp}
        sending={sending}
        emailLogs={emailLogs}
      />
    </div>
  );
}

