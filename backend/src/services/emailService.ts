import { createHash } from "node:crypto";
import nodemailer, { Transporter } from "nodemailer";
import { RFP } from "../models/RFP";
import { Vendor } from "../models/Vendor";
import { EmailLog, EmailLogModel } from "../models/EmailLog";
import {
  generateRFPEmailText,
} from "../templates/rfpEmailTemplate";

export interface EmailConfig {
  host?: string;
  port?: number;
  secure?: boolean;
  auth?: {
    user: string;
    pass: string;
  };
  from?: {
    name: string;
    email: string;
  };
  // For services like SendGrid, Resend, etc.
  service?: string;
  apiKey?: string;
}

export interface SendRFPEmailOptions {
  rfp?: RFP;
  actor: string;
  vendor: Vendor;
  senderName?: string;
  senderEmail?: string;
  companyName?: string;
  customSubject?: string;
  customBody?: string;
}

export class EmailService {
  private transporter: Transporter | null = null;
  private config: EmailConfig;
  private isConfigured: boolean = false;

  constructor(config?: EmailConfig) {
    this.config = config || this.getConfigFromEnvironment();
    this.initializeTransporter();
  }

  /**
   * Get email configuration from environment variables
   */
  private getConfigFromEnvironment(): EmailConfig {
    const config: EmailConfig = {};


    // SMTP Configuration
    if (process.env.SMTP_HOST) {
      config.host = process.env.SMTP_HOST;
      config.port = parseInt(process.env.SMTP_PORT || "587", 10);
      config.secure =
        process.env.SMTP_SECURE === "true" || process.env.SMTP_PORT === "465";

      if (process.env.SMTP_USER && process.env.SMTP_PASS) {
        config.auth = {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        };
      }
    }

    // Service-based configuration (e.g., Gmail, Outlook)
    if (process.env.EMAIL_SERVICE) {
      config.service = process.env.EMAIL_SERVICE;
      if (process.env.SMTP_USER && process.env.SMTP_PASS) {
        config.auth = {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        };
      }
    }

    // From address configuration
    if (process.env.EMAIL_FROM) {
      config.from = {
        name: process.env.EMAIL_FROM_NAME || "RFP Management System",
        email: process.env.EMAIL_FROM,
      };
    }

    // API Key for services like SendGrid, Resend
    if (process.env.EMAIL_API_KEY) {
      config.apiKey = process.env.EMAIL_API_KEY;
    }

    return config;
  }

  /**
   * Initialize nodemailer transporter
   */
  private initializeTransporter(): void {
    try {
      // Check if email is configured
      if (!this.config.host && !this.config.service && !this.config.apiKey) {
        console.warn(
          "Email service not configured. Email sending will be disabled."
        );
        this.isConfigured = false;
        return;
      }

      // Handle service-based configuration (Gmail, Outlook, etc.)
      if (this.config.service) {
        this.transporter = nodemailer.createTransport({
          service: this.config.service,
          auth: this.config.auth,
        });
        this.isConfigured = true;
        console.log(`Email service configured using service: ${this.config.service}`);
        return;
      }

      // Handle SMTP configuration
      if (this.config.host) {
        const smtpConfig: {
          host: string;
          port: number;
          secure: boolean;
          auth?: { user: string; pass: string };
        } = {
          host: this.config.host,
          port: this.config.port || 587,
          secure: this.config.secure || false,
        };

        if (this.config.auth) {
          smtpConfig.auth = this.config.auth;
        }

        this.transporter = nodemailer.createTransport(smtpConfig);
        this.isConfigured = true;
        console.log(`Email service configured using SMTP: ${this.config.host}:${this.config.port}`);
        return;
      }

      // Handle API key configuration (Resend, SendGrid, etc.)
      if (this.config.apiKey) {
        // For services like Resend, you might need a custom transport
        // For now, we'll use SMTP if available, otherwise log a warning
        console.warn(
          "API key configuration detected but custom transport not implemented. Using SMTP if available."
        );
        // You can add custom transport logic here for Resend, SendGrid, etc.
        this.isConfigured = false;
        return;
      }

      // If we get here, configuration is incomplete
      console.warn(
        "Email service not configured. Email sending will be disabled."
      );
      this.isConfigured = false;
    } catch (error) {
      console.error("Error initializing email transporter:", error);
      this.isConfigured = false;
    }
  }

  /**
   * Verify email configuration
   */
  async verifyConnection(): Promise<boolean> {
    if (!this.transporter || !this.isConfigured) {
      return false;
    }

    try {
      await this.transporter.verify();
      return true;
    } catch (error) {
      console.error("Email connection verification failed:", error);
      return false;
    }
  }

  async sendRFPEmail(options: SendRFPEmailOptions): Promise<EmailLog> {
    const { rfp, vendor, actor, senderEmail, senderName, companyName } = options;
    const from = this.config.from?.email || process.env.EMAIL_FROM_ADDRESS;
    if (!from || !this.transporter) throw new Error("Email service unavailable");

    const subject = options.customSubject?.replace(/\{vendor_name\}/g, () => vendor.name)
      ?? `RFP Invitation: ${rfp?.rfp_number} - ${rfp?.title}`;
    const body = options.customBody?.replace(/\{vendor_name\}/g, () => vendor.name)
      ?? (rfp && generateRFPEmailText({ rfp, vendor, senderName, senderEmail, companyName }));
    if (!body || /[\r\n]/.test(subject)) throw new Error("Invalid email content");

    // Generated text includes mutable draft/sent status. Key it on the underlying content.
    const identity = options.customBody ? body : [rfp?.description, rfp?.due_date, senderName, companyName];
    const key = createHash("sha256").update(JSON.stringify([
      rfp?.id, vendor.id, vendor.email, subject, identity, senderEmail,
    ])).digest("hex");

    let log: EmailLog;
    try {
      log = await EmailLogModel.create({
        dedupe_key: key, actor, rfp_id: rfp?.id, vendor_id: vendor.id,
        recipient_email: vendor.email, recipient_name: vendor.name, subject, body,
        email_type: rfp ? "rfp_invitation" : "other", status: "pending",
        message_id: `<${key}@${from.split("@")[1]}>`,
      });
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      return EmailLogModel.findOne({ dedupe_key: key }).orFail();
    }

    try {
      const info = await this.transporter.sendMail({
        from: { address: from, name: this.config.from?.name || "RFP Management" },
        to: vendor.email, subject, text: body, replyTo: senderEmail || from,
        messageId: log.message_id!,
      });
      if (info.accepted?.length) {
        log.status = "sent";
        log.sent_at = new Date();
        log.message_id = info.messageId || log.message_id;
      } else if (info.rejected?.length) {
        log.status = "failed";
        log.error_message = "Recipient rejected by SMTP server.";
      }
    } catch (error) {
      // A lost SMTP acknowledgement can mean the message was already accepted.
      const code = (error as { responseCode?: number }).responseCode;
      if (code && code >= 400 && code < 600) {
        log.status = "failed";
        log.error_message = `SMTP rejected the message (${code}).`;
      }
    }
    if (log.status === "pending") log.error_message = "Verify delivery with the mail provider before retrying.";
    return log.save();
  }

  /**
   * Create EmailService instance from environment variables
   */
  static fromEnvironment(): EmailService {
    return new EmailService();
  }

  /**
   * Check if email service is configured
   */
  isEmailConfigured(): boolean {
    return this.isConfigured && !!(this.config.from?.email || process.env.EMAIL_FROM_ADDRESS);
  }
}
