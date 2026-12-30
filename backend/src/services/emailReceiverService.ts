import { IMAPService, EmailMessage } from "./imapService";
import { createHash } from "node:crypto";
import { EmailLog, EmailLogModel, EmailAttachment } from "../models/EmailLog";
import { RFPModel, RFPVendorModel } from "../models/RFP";
import { VendorModel } from "../models/Vendor";

export interface EmailReceiverConfig {
  imap?: {
    host: string;
    port: number;
    secure: boolean;
    auth: {
      user: string;
      pass: string;
    };
    mailbox?: string;
  };
}

export interface ProcessedEmail {
  emailLog: EmailLog;
  rfpId?: string;
  vendorId?: string;
  matched: boolean;
  matchReason?: string;
}

export class EmailReceiverService {
  private imapService: IMAPService | null = null;


  constructor(config?: EmailReceiverConfig) {
    if (config?.imap) {
      this.imapService = new IMAPService(config.imap);
    } else {
      console.warn("IMAP config not provided to EmailReceiverService");
    }

  }

  /**
   * Check if IMAP is configured
   */
  isConfigured(): boolean {
    return this.imapService?.isIMAPConfigured() || false;
  }

  /**
   * Process and store received emails
   * @param since - Fetch emails since this date (optional)
   * @param limit - Maximum number of emails to process (optional)
   */
  async checkAndProcessEmails(
    since?: Date,
    limit?: number
  ): Promise<ProcessedEmail[]> {
    if (!this.imapService) {
      throw new Error("IMAP service not configured");
    }

    try {
      // Connect to IMAP
      await this.imapService.connect();
      console.log("connected to imap");
      // Fetch emails
      const emails = await this.imapService.fetchEmails(since, limit);

      if (emails.length === 0) {
        await this.imapService.disconnect();
        return [];
      }

      const candidates = await this.invitations(emails);
      const processedEmails: ProcessedEmail[] = [];
      const read: number[] = [];
      for (const email of emails) {
        try {
          processedEmails.push(await this.processEmail(email, candidates));
          read.push(email.uid);
        } catch {
          console.error("Message not stored. Leaving unread.", email.uid);
        }
      }
      if (read.length) await this.imapService.markAsRead(read);

      await this.imapService.disconnect();
      return processedEmails;
    } catch (error) {
      if (this.imapService) {
        await this.imapService.disconnect().catch(() => {
          // Ignore disconnect errors
        });
      }
      throw error;
    }
  }

  private async invitations(emails: EmailMessage[]) {
    const senders = emails.map(email => email.from.address.trim().toLowerCase()).filter(Boolean);
    const vendors = await VendorModel.find({email:{$in:senders}})
      .collation({locale:"en",strength:2}).select("email");
    const links = await RFPVendorModel.find({
      vendor_id:{$in:vendors.map(v=>v.id)}, status:{$in:["invited","accepted"]},
    }).select("vendor_id rfp_id");
    const requests = await RFPModel.find({
      _id:{$in:links.map(link=>link.rfp_id)}, status:{$in:["sent","in_review"]},
    }).select("rfp_number");
    const byId = new Map(requests.map(r => [r.id,r]));
    const byVendor = new Map<string,typeof requests>();
    for (const link of links) {
      const rfp = byId.get(String(link.rfp_id));
      if (!rfp) continue;
      const key = String(link.vendor_id);
      if (!byVendor.has(key)) byVendor.set(key,[]);
      byVendor.get(key)!.push(rfp);
    }
    return (sender:string) => {
      const matches = vendors.filter(v=>v.email.toLowerCase()===sender);
      const vendor = matches.length === 1 ? matches[0] : undefined;
      return {vendor, rfps:vendor ? byVendor.get(vendor.id) ?? [] : []};
    };
  }

  private async processEmail(
    email: EmailMessage,
    candidates: Awaited<ReturnType<EmailReceiverService["invitations"]>>
  ): Promise<ProcessedEmail> {
    const sender = email.from.address.trim().toLowerCase();
    const {vendor,rfps} = candidates(sender);
    // Avoid guessing from sender alone. RFP-1 must not match RFP-10.
    const matches = rfps.filter(rfp => {
      const number = rfp.rfp_number.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?:^|[^a-z0-9_-])${number}(?:$|[^a-z0-9_-])`, "i").test(email.subject);
    });
    const rfp = matches.length === 1 ? matches[0] : undefined;
    // Prepare attachments
    const attachments: EmailAttachment[] = email.attachments.map((att) => ({
      filename: att.filename,
      contentType: att.contentType,
      size: att.size,
      contentId: att.contentId,
      cid: att.cid,
    }));

    const key = "in:" + createHash("sha256").update(JSON.stringify([
      sender, email.messageId || [email.subject, email.text, email.html, email.raw, attachments],
    ])).digest("hex");

    // Get email body (prefer text, fallback to HTML)
    const body = email.text || this.stripHtml(email.html || "") || "";

    let emailLog: EmailLog;
    try {
      emailLog = await EmailLogModel.create({
        dedupe_key: key, rfp_id: rfp?.id, vendor_id: vendor?.id,
        sender_email: sender, sender_name: email.from.name,
        subject: email.subject || "(no subject)", body: body || "(no message text)",
        email_type: rfp ? "vendor_response" : "other", status: "received",
        raw_email_data: email.raw, attachments_json: attachments,
        message_id: email.messageId || undefined, received_at: email.date,
      });
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      emailLog = await EmailLogModel.findOne({ dedupe_key: key }).orFail();
    }
    const matched = !!(emailLog.rfp_id && emailLog.vendor_id);
    return {
      emailLog, matched, rfpId: emailLog.rfp_id?.toString(), vendorId: emailLog.vendor_id?.toString(),
      matchReason: matched ? "invited_vendor_and_rfp" : "needs_review",
    };
  }

  /**
   * Strip HTML tags from text
   */
  private stripHtml(html: string): string {
    return html
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .trim();
  }

  /**
   * Process a manually uploaded email (for testing)
   */
  async processManualEmail(emailData: {
    from: { name?: string; address: string };
    to: string[];
    subject: string;
    body: string;
    html?: string;
    date?: Date;
    messageId?: string;
    attachments?: EmailAttachment[];
  }): Promise<ProcessedEmail> {
    const emailMessage: EmailMessage = {
      uid: 0, // Not applicable for manual uploads
      messageId: emailData.messageId || "",
      from: emailData.from,
      to: emailData.to,
      subject: emailData.subject,
      date: emailData.date || new Date(),
      text: emailData.body,
      html: emailData.html,
      attachments:
        emailData.attachments?.map((att) => ({
          filename: att.filename,
          contentType: att.contentType,
          size: att.size,
          contentId: att.contentId,
          cid: att.cid,
        })) || [],
      raw: emailData.html || emailData.body,
    };

    return this.processEmail(emailMessage, await this.invitations([emailMessage]));
  }
}
