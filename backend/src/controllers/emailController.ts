import { Request, Response } from 'express';
import { z } from 'zod';
import { RFPModel, RFPVendorModel } from '../models/RFP';
import { VendorModel } from '../models/Vendor';
import { recordInvitations } from './vendorController';
import { EmailReceiverService } from '../services/emailReceiverService';
import { EmailLogModel } from '../models/EmailLog';

// Initialize email receiver service
let emailReceiverService: EmailReceiverService | null = null;

/**
 * Initialize email receiver service with configuration from environment variables
 */
export function initializeEmailReceiver(): void {
  const { IMAP_HOST: host, IMAP_USER: user, IMAP_PASS: pass } = process.env;
  if (!host || !user || !pass) {
    console.warn("IMAP configuration incomplete. Missing:", {
      host: !host,
      user: !user,
      pass: !pass,
    });
    return;
  }

  emailReceiverService = new EmailReceiverService({
    imap: {
      host,
      port: Number(process.env.IMAP_PORT) || 993,
      secure: process.env.IMAP_SECURE !== 'false',
      auth: { user, pass },
      mailbox: process.env.IMAP_MAILBOX || 'INBOX',
    },
  });
  console.log("EmailReceiverService initialized");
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
    const limit = limitParam ? Number(limitParam) : 50;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100 || (since && !Number.isFinite(since.getTime()))) {
      res.status(400).json({ error: 'Use a valid date and a limit of 1–100.' });
      return;
    }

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

const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const inbound = z.object({
  from: z.union([z.email(), z.object({ address: z.email(), name: z.string().optional() })]),
  to: z.union([z.email(), z.array(z.email())]).optional(),
  subject: z.string().trim().min(1).max(1000),
  body: z.string().trim().min(1),
  html: z.string().optional(),
  date: z.string().pipe(z.coerce.date()).optional(),
  message_id: z.string().trim().min(1).max(1000).optional(),
  attachments: z.array(z.object({
    filename: z.string(), contentType: z.string(), size: z.number().nonnegative(),
  })).optional(),
});

// Only authenticated administrators may relay webhook data.
export const emailWebhook = async (req: Request, res: Response): Promise<void> => {
  const data = req.body || {};
  req.body = {
    ...data, body: data.text || data.text_plain || data.body,
    html: data.html || data.text_html, message_id: data.message_id || data['Message-Id'],
    from: data.from_name ? { name: data.from_name, address: data.from } : data.from,
    attachments: Array.isArray(data.attachments) ? data.attachments.map((item: Record<string, unknown>) => ({
      filename: item?.filename || item?.name, contentType: item?.type || item?.content_type || item?.contentType,
      size: item?.size ?? 0,
    })) : data.attachments,
  };
  await uploadEmail(req, res);
};

/**
 * Manual email upload endpoint (for testing)
 * POST /api/emails/upload
 */
export const uploadEmail = async (req: Request, res: Response): Promise<void> => {
  try {
    const parsed = inbound.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid sender, subject, body and email metadata.' });
      return;
    }
    const { from, to, subject, body, html, date, message_id, attachments } = parsed.data;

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
    const query = z.object({
      rfp_id: objectId.optional(), vendor_id: objectId.optional(),
      limit: z.coerce.number().int().min(1).max(500).optional(),
    }).safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: 'Invalid inbox filter.' });
      return;
    }
    const { limit, ...filters } = query.data;
    const emails = await EmailLogModel.find({ ...filters, status: 'received' })
      .sort({ received_at: -1 }).limit(limit || 0).select('-raw_email_data');

    res.status(200).json({
      message: 'Received emails retrieved successfully',
      data: {
        total: emails.length,
        emails: emails.map((email) => ({
          id: email.id,
          rfp_id: email.rfp_id,
          proposal_id: email.proposal_id,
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
        proposal_id: email.proposal_id,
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

export const matchEmail = async (req: Request, res: Response): Promise<void> => {
  const input = z.object({ rfp_id: objectId, vendor_id: objectId }).safeParse(req.body);
  if (!input.success || !objectId.safeParse(req.params.id).success) {
    res.status(400).json({ error: 'Provide valid message, RFP and vendor IDs.' });
    return;
  }
  try {
    const { rfp_id, vendor_id } = input.data;
    const [vendor, rfp, link] = await Promise.all([
      VendorModel.findById(vendor_id),
      RFPModel.exists({ _id: rfp_id, status: { $in: ['sent', 'in_review'] } }),
      RFPVendorModel.exists({ rfp_id, vendor_id, status: { $in: ['invited', 'accepted'] } }),
    ]);
    const result = rfp && vendor && link && await EmailLogModel.updateOne({
      _id: req.params.id, status: 'received', proposal_id: null, $or: [{rfp_id:null},{rfp_id,vendor_id:null}],
      sender_email: vendor.email.toLowerCase(),
    }, { rfp_id, vendor_id, actor: res.locals.user.username, email_type: 'vendor_response' }, {collation:{locale:'en',strength:2}});
    if (!result?.matchedCount) {
      res.status(409).json({ error: 'Choose an open RFP and its invited sender for an unmatched message.' });
      return;
    }
    res.json({ data: { id: req.params.id, rfp_id, vendor_id } });
  } catch {
    res.status(503).json({ error: 'Could not save the match.' });
  }
};

export const reconcileDelivery = async (req: Request, res: Response): Promise<void> => {
  const input = z.object({
    status: z.enum(['sent', 'failed']), evidence: z.string().trim().min(1).max(500),
  }).safeParse(req.body);
  if (!input.success || !objectId.safeParse(req.params.id).success) {
    res.status(400).json({ error: 'Provide the log ID, confirmed status and provider evidence.' });
    return;
  }
  try {
    const { status, evidence } = input.data;
    const actor = res.locals.user.username;
    const log = await EmailLogModel.findOneAndUpdate({
      _id: req.params.id, recipient_email: { $ne: null }, dedupe_key: {$exists:true},
      $or: [
        {status:'pending', created_at: { $lt: new Date(Date.now() - 10 * 60 * 1000) }},
        ...(status === 'failed' ? [{status:'failed'}] : []),
      ],
    }, {
      $set: { status, error_message: `Reviewed by ${actor}: ${evidence}` },
      ...(status === 'failed' ? { $unset: { dedupe_key: 1 } } : {}),
    }, { new: true });
    if (!log) {
      res.status(409).json({ error: 'Verify a failed send or wait ten minutes before reconciling an unconfirmed send.' });
      return;
    }
    if (status === 'sent' && log.rfp_id && log.vendor_id) {
      await recordInvitations(String(log.rfp_id), [String(log.vendor_id)], actor);
    }
    res.json({ data: { id: log.id, status } });
  } catch {
    res.status(503).json({ error: 'Review the latest delivery log before retrying.' });
  }
};
