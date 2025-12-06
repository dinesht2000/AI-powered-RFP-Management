import { RFP } from '../models/RFP';
import { Vendor } from '../models/Vendor';

export interface RFPEmailTemplateData {
  rfp: RFP;
  vendor: Vendor;
  senderName?: string;
  senderEmail?: string;
  companyName?: string;
}

/**
 * Generate HTML email template for RFP invitation
 */
export function generateRFPEmailHTML(data: RFPEmailTemplateData): string {
  const { rfp, vendor, senderName, senderEmail, companyName } = data;
  
  const dueDate = rfp.due_date 
    ? new Date(rfp.due_date).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'TBD';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>RFP Invitation - ${rfp.rfp_number}</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
    <h1 style="color: #2c3e50; margin-top: 0;">Request for Proposal (RFP)</h1>
    <p style="margin: 0; color: #7f8c8d;">RFP Number: <strong>${rfp.rfp_number}</strong></p>
  </div>

  <div style="background-color: #ffffff; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
    <p>Dear ${vendor.contact_person || vendor.name},</p>
    
    <p>We are pleased to invite <strong>${vendor.company_name}</strong> to submit a proposal for the following Request for Proposal:</p>
    
    <div style="background-color: #f8f9fa; padding: 15px; border-left: 4px solid #3498db; margin: 20px 0;">
      <h2 style="margin-top: 0; color: #2c3e50;">${rfp.title}</h2>
      ${rfp.description ? `<p style="white-space: pre-wrap;">${escapeHtml(rfp.description)}</p>` : ''}
    </div>

    <div style="margin: 20px 0;">
      <h3 style="color: #2c3e50; border-bottom: 2px solid #3498db; padding-bottom: 5px;">RFP Details</h3>
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 8px 0; font-weight: bold; width: 150px;">RFP Number:</td>
          <td style="padding: 8px 0;">${rfp.rfp_number}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-weight: bold;">Status:</td>
          <td style="padding: 8px 0; text-transform: capitalize;">${rfp.status.replace('_', ' ')}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-weight: bold;">Due Date:</td>
          <td style="padding: 8px 0;">${dueDate}</td>
        </tr>
      </table>
    </div>

    <div style="background-color: #fff3cd; padding: 15px; border-left: 4px solid #ffc107; margin: 20px 0; border-radius: 4px;">
      <p style="margin: 0;"><strong>Important:</strong> Please ensure your proposal is submitted by the due date indicated above.</p>
    </div>

    <p>We look forward to receiving your proposal and learning more about how ${vendor.company_name} can meet our requirements.</p>

    <p>If you have any questions or need clarification regarding this RFP, please do not hesitate to contact us.</p>

    <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e0e0e0;">
      <p style="margin: 5px 0;">
        ${senderName ? `<strong>${escapeHtml(senderName)}</strong><br>` : ''}
        ${companyName ? `${escapeHtml(companyName)}<br>` : ''}
        ${senderEmail ? `<a href="mailto:${senderEmail}" style="color: #3498db;">${escapeHtml(senderEmail)}</a>` : ''}
      </p>
    </div>
  </div>

  <div style="margin-top: 20px; padding: 15px; background-color: #f8f9fa; border-radius: 8px; text-align: center; font-size: 12px; color: #7f8c8d;">
    <p style="margin: 0;">This is an automated email. Please do not reply directly to this message.</p>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Generate plain text email template for RFP invitation
 */
export function generateRFPEmailText(data: RFPEmailTemplateData): string {
  const { rfp, vendor, senderName, senderEmail, companyName } = data;
  
  const dueDate = rfp.due_date 
    ? new Date(rfp.due_date).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'TBD';

  return `
REQUEST FOR PROPOSAL (RFP) INVITATION
RFP Number: ${rfp.rfp_number}

Dear ${vendor.contact_person || vendor.name},

We are pleased to invite ${vendor.company_name} to submit a proposal for the following Request for Proposal:

${rfp.title}
${rfp.description ? `\n${rfp.description}\n` : ''}

RFP DETAILS:
- RFP Number: ${rfp.rfp_number}
- Status: ${rfp.status.replace('_', ' ')}
- Due Date: ${dueDate}

IMPORTANT: Please ensure your proposal is submitted by the due date indicated above.

We look forward to receiving your proposal and learning more about how ${vendor.company_name} can meet our requirements.

If you have any questions or need clarification regarding this RFP, please do not hesitate to contact us.

${senderName ? `${senderName}\n` : ''}
${companyName ? `${companyName}\n` : ''}
${senderEmail ? `${senderEmail}\n` : ''}

---
This is an automated email. Please do not reply directly to this message.
  `.trim();
}

/**
 * Escape HTML special characters
 */
function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return text.replace(/[&<>"']/g, (m) => map[m]);
}

