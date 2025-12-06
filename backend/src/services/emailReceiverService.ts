import { IMAPService, EmailMessage } from "./imapService";
import { EmailLogModel, EmailAttachment } from "../models/EmailLog";
import { RFPModel } from "../models/RFP";
import { VendorModel } from "../models/Vendor";
import { ProposalParsingService } from "./proposalParsingService";
import { AIService } from "./aiService";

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
  emailLog: any;
  rfpId?: string;
  vendorId?: string;
  matched: boolean;
  matchReason?: string;
}

export class EmailReceiverService {
  private imapService: IMAPService | null = null;
  private proposalParsingService: ProposalParsingService | null = null;

  constructor(config?: EmailReceiverConfig) {
    if (config?.imap) {
      this.imapService = new IMAPService(config.imap);
      console.log("IMAPService created with config:", {
        host: config.imap.host,
        port: config.imap.port,
        secure: config.imap.secure,
        user: config.imap.auth.user,
        mailbox: config.imap.mailbox || 'INBOX',
      });
      console.log("IMAPService instance:", this.imapService);
      console.log("IMAP configured:", this.imapService.isIMAPConfigured());
    } else {
      console.warn("IMAP config not provided to EmailReceiverService");
    }

    // Initialize proposal parsing service if AI is configured
    try {
      const aiService = AIService.fromEnvironment();
      this.proposalParsingService = new ProposalParsingService(aiService);
    } catch (error) {
      console.warn(
        "Proposal parsing service not initialized:",
        error instanceof Error ? error.message : "Unknown error"
      );
      console.warn("Automatic proposal parsing will be disabled");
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

      // Process each email
      const processedEmails: ProcessedEmail[] = [];

      for (const email of emails) {
        try {
          const processed = await this.processEmail(email);
          processedEmails.push(processed);

          // Mark as read after successful processing
          if (processed.emailLog) {
            await this.imapService.markAsRead([email.uid]);
          }
        } catch (error) {
          console.error(`Error processing email ${email.messageId}:`, error);
          // Continue processing other emails even if one fails
        }
      }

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

  /**
   * Process a single email: parse, match to RFP, and store
   */
  async processEmail(email: EmailMessage): Promise<ProcessedEmail> {
    // Check if email already exists (by message ID)
    if (email.messageId) {
      const existing = await EmailLogModel.findByMessageId(email.messageId);
      if (existing) {
        return {
          emailLog: existing,
          matched: !!existing.rfp_id,
          rfpId: existing.rfp_id?.toString() || undefined,
          vendorId: existing.vendor_id?.toString() || undefined,
          matchReason: "duplicate",
        };
      }
    }

    // Match email to RFP and vendor
    const matchResult = await this.matchEmailToRFP(email);

    // Prepare attachments
    const attachments: EmailAttachment[] = email.attachments.map((att) => ({
      filename: att.filename,
      contentType: att.contentType,
      size: att.size,
      contentId: att.contentId,
      cid: att.cid,
    }));

    // Get email body (prefer text, fallback to HTML)
    const body = email.text || this.stripHtml(email.html || "") || "";

    // Create email log
    const emailLog = await EmailLogModel.create({
      rfp_id: matchResult.rfpId,
      vendor_id: matchResult.vendorId,
      sender_email: email.from.address,
      sender_name: email.from.name,
      subject: email.subject,
      body,
      email_type: matchResult.rfpId ? "vendor_response" : "other",
      status: "received",
      raw_email_data: email.raw,
      attachments_json: attachments.length > 0 ? attachments : undefined,
      message_id: email.messageId,
      received_at: email.date,
    });

    // Trigger proposal parsing if this is a vendor response with both RFP and vendor matched
    if (
      matchResult.rfpId &&
      matchResult.vendorId &&
      this.proposalParsingService
    ) {
      // Parse proposal asynchronously (non-blocking)
      this.parseProposalFromEmail(
        emailLog,
        matchResult.rfpId,
        matchResult.vendorId
      ).catch((error) => {
        console.error(
          `Error parsing proposal from email ${emailLog.id}:`,
          error
        );
        // Don't throw - we don't want parsing failures to break email processing
      });
    }

    return {
      emailLog,
      rfpId: matchResult.rfpId,
      vendorId: matchResult.vendorId,
      matched: !!matchResult.rfpId,
      matchReason: matchResult.reason,
    };
  }

  /**
   * Match incoming email to RFP and vendor
   */
  private async matchEmailToRFP(email: EmailMessage): Promise<{
    rfpId?: string;
    vendorId?: string;
    reason?: string;
  }> {
    const senderEmail = email.from.address.toLowerCase();

    // Strategy 1: Match by RFP number in subject
    const rfpNumberMatch = this.extractRFPNumberFromSubject(email.subject);
    if (rfpNumberMatch) {
      const rfp = await RFPModel.findByRFPNumber(rfpNumberMatch);
      if (rfp) {
        // Try to find vendor by email
        const vendor = await VendorModel.findByEmail(senderEmail);
        if (vendor) {
          // Check if vendor is associated with this RFP
          const vendors = await RFPModel.getVendors(rfp.id);
          const isAssociated = vendors.some((v) => v.id === vendor.id);
          if (isAssociated) {
            return {
              rfpId: rfp.id,
              vendorId: vendor.id,
              reason: "rfp_number_in_subject_and_vendor_email",
            };
          }
        }
        return {
          rfpId: rfp.id,
          reason: "rfp_number_in_subject",
        };
      }
    }

    // Strategy 2: Match by vendor email (if vendor exists and has associated RFPs)
    const vendor = await VendorModel.findByEmail(senderEmail);
    if (vendor) {
      // Get all RFPs associated with this vendor
      const allRFPs = await RFPModel.find();
      const associatedRFPs = [];

      for (const rfp of allRFPs) {
        const vendors = await RFPModel.getVendors(rfp.id);
        if (vendors.some((v) => v.id === vendor.id)) {
          associatedRFPs.push(rfp);
        }
      }

      // If only one RFP, match to it
      if (associatedRFPs.length === 1) {
        return {
          rfpId: associatedRFPs[0].id,
          vendorId: vendor.id,
          reason: "vendor_email_single_rfp",
        };
      }

      // If multiple RFPs, try to match by subject keywords or RFP number
      if (associatedRFPs.length > 1) {
        const subjectLower = email.subject.toLowerCase();
        for (const rfp of associatedRFPs) {
          const rfpNumberLower = rfp.rfp_number.toLowerCase();
          const titleLower = rfp.title.toLowerCase();
          if (
            subjectLower.includes(rfpNumberLower) ||
            subjectLower.includes(titleLower)
          ) {
            return {
              rfpId: rfp.id,
              vendorId: vendor.id,
              reason: "vendor_email_subject_match",
            };
          }
        }
      }

      // Return vendor match even if no RFP match
      return {
        vendorId: vendor.id,
        reason: "vendor_email",
      };
    }

    // Strategy 3: Try to extract RFP number from email body
    const bodyRFPNumber = this.extractRFPNumberFromText(
      email.text || this.stripHtml(email.html || "")
    );
    if (bodyRFPNumber) {
      const rfp = await RFPModel.findByRFPNumber(bodyRFPNumber);
      if (rfp) {
        return {
          rfpId: rfp.id,
          reason: "rfp_number_in_body",
        };
      }
    }

    return {
      reason: "no_match",
    };
  }

  /**
   * Extract RFP number from subject line
   * Looks for patterns like "RFP-123", "RFP 123", "RFP#123", etc.
   */
  private extractRFPNumberFromSubject(subject: string): string | null {
    const patterns = [
      /RFP[#\s\-_]?(\w+)/i,
      /RFP\s*Number[#\s\-:]?\s*(\w+)/i,
      /RFP\s*ID[#\s\-:]?\s*(\w+)/i,
      /#(\w+)/, // Simple hash pattern
    ];

    for (const pattern of patterns) {
      const match = subject.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return null;
  }

  /**
   * Extract RFP number from text body
   */
  private extractRFPNumberFromText(text: string): string | null {
    return this.extractRFPNumberFromSubject(text);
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
   * Parse proposal from email (internal method, called asynchronously)
   */
  private async parseProposalFromEmail(
    emailLog: any,
    rfpId: string,
    vendorId: string
  ): Promise<void> {
    if (!this.proposalParsingService) {
      return;
    }

    try {
      await this.proposalParsingService.parseProposalFromEmailLog(
        emailLog,
        rfpId,
        vendorId
      );
      console.log(
        `Successfully parsed proposal from email ${emailLog.id} for RFP ${rfpId} and vendor ${vendorId}`
      );
    } catch (error) {
      console.error(
        `Failed to parse proposal from email ${emailLog.id}:`,
        error
      );
      // Re-throw to be caught by caller
      throw error;
    }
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
      messageId: emailData.messageId || `manual-${Date.now()}`,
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

    return this.processEmail(emailMessage);
  }
}
