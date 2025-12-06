import nodemailer, { Transporter, SendMailOptions } from "nodemailer";
import { RFP } from "../models/RFP";
import { Vendor } from "../models/Vendor";
import { EmailLogModel } from "../models/EmailLog";
import {
  generateRFPEmailHTML,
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
  rfp: RFP;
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

  /**
   * Send RFP invitation email to a vendor
   */
  async sendRFPEmail(
    options: SendRFPEmailOptions
  ): Promise<{ success: boolean; emailLogId?: string; error?: string }> {
    const { rfp, vendor, senderName, senderEmail, companyName, customSubject, customBody } = options;

    if (!this.isConfigured || !this.transporter) {
      const error = "Email service is not configured";
      console.error(error);

      // Log failed email attempt
      try {
        const emailLog = await EmailLogModel.create({
          rfp_id: rfp.id,
          vendor_id: vendor.id,
          recipient_email: vendor.email,
          recipient_name: vendor.name,
          subject: `RFP Invitation: ${rfp.rfp_number} - ${rfp.title}`,
          body: generateRFPEmailText({
            rfp,
            vendor,
            senderName,
            senderEmail,
            companyName,
          }),
          email_type: "rfp_invitation",
          status: "failed",
          error_message: error,
        });
        return { success: false, emailLogId: emailLog.id, error };
      } catch (logError) {
        console.error("Failed to log email error:", logError);
        return { success: false, error };
      }
    }

    // Validate vendor email
    if (!vendor.email || !vendor.email.includes("@")) {
      const error = `Invalid vendor email: ${vendor.email}`;
      console.error(error);

      try {
        const emailLog = await EmailLogModel.create({
          rfp_id: rfp.id,
          vendor_id: vendor.id,
          recipient_email: vendor.email || "unknown",
          recipient_name: vendor.name,
          subject: `RFP Invitation: ${rfp.rfp_number} - ${rfp.title}`,
          body: generateRFPEmailText({
            rfp,
            vendor,
            senderName,
            senderEmail,
            companyName,
          }),
          email_type: "rfp_invitation",
          status: "failed",
          error_message: error,
        });
        return { success: false, emailLogId: emailLog.id, error };
      } catch (logError) {
        console.error("Failed to log email error:", logError);
        return { success: false, error };
      }
    }

    // Use custom subject/body if provided, otherwise use template
    const subject = customSubject || `RFP Invitation: ${rfp.rfp_number} - ${rfp.title}`;
    let htmlBody: string;
    let textBody: string;
    
    if (customBody) {
      // Use custom body, convert newlines to HTML breaks for HTML version
      textBody = customBody;
      htmlBody = customBody.replace(/\n/g, "<br>");
    } else {
      // Use template-generated content
      htmlBody = generateRFPEmailHTML({
        rfp,
        vendor,
        senderName,
        senderEmail,
        companyName,
      });
      textBody = generateRFPEmailText({
        rfp,
        vendor,
        senderName,
        senderEmail,
        companyName,
      });
    }

    const fromAddress =
      this.config.from?.email || process.env.EMAIL_FROM_ADDRESS;
    const fromName = this.config.from?.name || process.env.EMAIL_FROM_NAME;

    if (!fromAddress || !fromName) {
      const error = "From address or name is not set";
      console.error(error);
      return { success: false, error };
    }

    const mailOptions: SendMailOptions = {
      from: `${fromName} <${fromAddress}>`,
      to: vendor.email,
      subject,
      text: textBody,
      html: htmlBody,
      replyTo: senderEmail || fromAddress,
    };

    try {
      // Send email
      const info = await this.transporter.sendMail(mailOptions);
      console.log("Email sent successfully:", info.messageId);

      // Log successful email
      const emailLog = await EmailLogModel.create({
        rfp_id: rfp.id,
        vendor_id: vendor.id,
        recipient_email: vendor.email,
        recipient_name: vendor.name,
        subject,
        body: textBody,
        email_type: "rfp_invitation",
        status: "sent",
      });

      return { success: true, emailLogId: emailLog.id };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";
      console.error("Error sending email:", errorMessage);

      // Log failed email
      try {
        const emailLog = await EmailLogModel.create({
          rfp_id: rfp.id,
          vendor_id: vendor.id,
          recipient_email: vendor.email,
          recipient_name: vendor.name,
          subject,
          body: textBody,
          email_type: "rfp_invitation",
          status: "failed",
          error_message: errorMessage,
        });
        return { success: false, emailLogId: emailLog.id, error: errorMessage };
      } catch (logError) {
        console.error("Failed to log email error:", logError);
        return { success: false, error: errorMessage };
      }
    }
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
    return this.isConfigured;
  }
}
