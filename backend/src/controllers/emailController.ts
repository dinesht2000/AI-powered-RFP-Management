import { Request, Response } from 'express';
import { EmailReceiverService } from '../services/emailReceiverService';
import { EmailLogModel } from '../models/EmailLog';

// Initialize email receiver service
let emailReceiverService: EmailReceiverService | null = null;

/**
 * Initialize email receiver service with configuration from environment variables
 */
export function initializeEmailReceiver(): void {
  const imapConfig = {
    host: process.env.IMAP_HOST,
    port: Number(process.env.IMAP_PORT) || 993,
    secure: process.env.IMAP_SECURE !== 'false',
    auth: {
      user: process.env.IMAP_USER,
      pass: process.env.IMAP_PASS,
    },
    mailbox: process.env.IMAP_MAILBOX || 'INBOX',
  };

  if (imapConfig.host && imapConfig.auth.user && imapConfig.auth.pass) {
    emailReceiverService = new EmailReceiverService({ imap: imapConfig });
    console.log("EmailReceiverService initialized");
    console.log("IMAP Config:", {
      host: imapConfig.host,
      port: imapConfig.port,
      secure: imapConfig.secure,
      user: imapConfig.auth.user,
      mailbox: imapConfig.mailbox,
    });
  } else {
    console.warn("IMAP configuration incomplete. Missing:", {
      host: !imapConfig.host,
      user: !imapConfig.auth.user,
      pass: !imapConfig.auth.pass,
    });
  }
}


// Initialize on module load
initializeEmailReceiver();

/**
 * Manually trigger email check
 * GET /api/emails/check
 * POST /api/emails/check
 */
export const checkEmails = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!emailReceiverService || !emailReceiverService.isConfigured()) {
      res.status(503).json({
        error: 'Email receiver service is not configured. Please set IMAP configuration in environment variables.',
      });
      return;
    }

    // Get optional query parameters
    const sinceParam = req.query.since as string;
    const limitParam = req.query.limit as string;

    const since = sinceParam ? new Date(sinceParam) : undefined;
    const limit = limitParam ? parseInt(limitParam, 10) : undefined;

    // Check and process emails
    const processedEmails = await emailReceiverService.checkAndProcessEmails(since, limit);

    res.status(200).json({
      message: `Processed ${processedEmails.length} email(s)`,
      data: {
        total: processedEmails.length,
        matched: processedEmails.filter((e) => e.matched).length,
        unmatched: processedEmails.filter((e) => !e.matched).length,
        emails: processedEmails.map((e) => ({
          id: e.emailLog.id,
          subject: e.emailLog.subject,
          sender_email: e.emailLog.sender_email,
          sender_name: e.emailLog.sender_name,
          rfp_id: e.rfpId,
          vendor_id: e.vendorId,
          matched: e.matched,
          match_reason: e.matchReason,
          received_at: e.emailLog.received_at,
        })),
      },
    });
  } catch (error) {
    console.error('Error checking emails:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to check emails',
    });
  }
};

/**
 * Webhook endpoint for email services (SendGrid, Resend, etc.)
 * POST /api/emails/webhook
 */
export const emailWebhook = async (req: Request, res: Response): Promise<void> => {
  try {
    // This is a placeholder for webhook integration
    // Different email services have different webhook formats
    // You'll need to adapt this based on your email service provider

    const emailData = req.body;

    // Example for SendGrid webhook format
    if (emailData.from && emailData.text) {
      if (!emailReceiverService) {
        emailReceiverService = new EmailReceiverService();
      }

      const processed = await emailReceiverService.processManualEmail({
        from: {
          name: emailData.from_name,
          address: emailData.from,
        },
        to: Array.isArray(emailData.to) ? emailData.to : [emailData.to],
        subject: emailData.subject || '',
        body: emailData.text || emailData.text_plain || '',
        html: emailData.html || emailData.text_html,
        date: emailData.date ? new Date(emailData.date) : new Date(),
        messageId: emailData.message_id || emailData['Message-Id'],
        attachments: emailData.attachments?.map((att: any) => ({
          filename: att.filename || att.name,
          contentType: att.type || att.content_type,
          size: att.size || 0,
        })),
      });

      res.status(200).json({
        message: 'Email processed successfully',
        data: {
          email_id: processed.emailLog.id,
          matched: processed.matched,
          rfp_id: processed.rfpId,
          vendor_id: processed.vendorId,
        },
      });
      return;
    }

    // Generic webhook format
    res.status(400).json({
      error: 'Invalid webhook format. Expected email data with from, subject, and body fields.',
    });
  } catch (error) {
    console.error('Error processing webhook:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to process webhook',
    });
  }
};

/**
 * Manual email upload endpoint (for testing)
 * POST /api/emails/upload
 */
export const uploadEmail = async (req: Request, res: Response): Promise<void> => {
  try {
    const { from, to, subject, body, html, date, message_id, attachments } = req.body;

    if (!from || !subject || !body) {
      res.status(400).json({
        error: 'Missing required fields: from, subject, body',
      });
      return;
    }

    if (!emailReceiverService) {
      emailReceiverService = new EmailReceiverService();
    }

    const processed = await emailReceiverService.processManualEmail({
      from: typeof from === 'string' ? { address: from } : from,
      to: Array.isArray(to) ? to : to ? [to] : [],
      subject,
      body,
      html,
      date: date ? new Date(date) : new Date(),
      messageId: message_id,
      attachments,
    });

    res.status(200).json({
      message: 'Email processed successfully',
      data: {
        email_id: processed.emailLog.id,
        matched: processed.matched,
        rfp_id: processed.rfpId,
        vendor_id: processed.vendorId,
        match_reason: processed.matchReason,
        email_log: {
          id: processed.emailLog.id,
          subject: processed.emailLog.subject,
          sender_email: processed.emailLog.sender_email,
          sender_name: processed.emailLog.sender_name,
          received_at: processed.emailLog.received_at,
        },
      },
    });
  } catch (error) {
    console.error('Error uploading email:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to upload email',
    });
  }
};

/**
 * Get received emails
 * GET /api/emails/received
 */
export const getReceivedEmails = async (req: Request, res: Response): Promise<void> => {
  try {
    const rfpId = req.query.rfp_id as string;
    const vendorId = req.query.vendor_id as string;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;

    let emails;

    if (rfpId) {
      emails = await EmailLogModel.findByRFPId(rfpId);
    } else if (vendorId) {
      emails = await EmailLogModel.findByVendorId(vendorId);
    } else {
      emails = await EmailLogModel.findByStatus('received');
    }

    if (limit) {
      emails = emails.slice(0, limit);
    }

    res.status(200).json({
      message: 'Received emails retrieved successfully',
      data: {
        total: emails.length,
        emails: emails.map((email) => ({
          id: email.id,
          rfp_id: email.rfp_id,
          vendor_id: email.vendor_id,
          sender_email: email.sender_email,
          sender_name: email.sender_name,
          subject: email.subject,
          body: email.body.substring(0, 200) + (email.body.length > 200 ? '...' : ''), // Truncate body
          email_type: email.email_type,
          received_at: email.received_at,
          attachments_count: email.attachments_json?.length || 0,
          created_at: email.created_at,
        })),
      },
    });
  } catch (error) {
    console.error('Error getting received emails:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get received emails',
    });
  }
};

/**
 * Get a specific received email by ID
 * GET /api/emails/received/:id
 */
export const getReceivedEmailById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const email = await EmailLogModel.findById(id);

    if (!email) {
      res.status(404).json({
        error: 'Email not found',
      });
      return;
    }

    if (email.status !== 'received') {
      res.status(400).json({
        error: 'Email is not a received email',
      });
      return;
    }

    res.status(200).json({
      message: 'Email retrieved successfully',
      data: {
        id: email.id,
        rfp_id: email.rfp_id,
        vendor_id: email.vendor_id,
        sender_email: email.sender_email,
        sender_name: email.sender_name,
        subject: email.subject,
        body: email.body,
        email_type: email.email_type,
        received_at: email.received_at,
        attachments: email.attachments_json || [],
        message_id: email.message_id,
        created_at: email.created_at,
      },
    });
  } catch (error) {
    console.error('Error getting email:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to get email',
    });
  }
};

