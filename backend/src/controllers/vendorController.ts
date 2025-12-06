import { Request, Response } from "express";
import {
  VendorModel,
  Vendor,
  CreateVendorInput,
  UpdateVendorInput,
  VendorStatus,
} from "../models/Vendor";
import { EmailLogModel, EmailLog } from "../models/EmailLog";
import { EmailService } from "../services/emailService";
import { RFPModel } from "../models/RFP";

// Initialize Email service
let emailService: EmailService;

try {
  emailService = EmailService.fromEnvironment();
  if (!emailService.isEmailConfigured()) {
    console.warn(
      "Email service is not configured. Email sending will be disabled."
    );
  }
} catch (error) {
  console.warn(
    "Email service not initialized:",
    error instanceof Error ? error.message : "Unknown error"
  );
  console.warn("Email sending will not be available");
}

/**
 * Get all vendors
 * GET /api/vendors
 */
export const getAllVendors = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const status = req.query.status as string | undefined;
    const search = req.query.search as string | undefined;
    
    let vendors = await VendorModel.findAll(status as VendorStatus | undefined);
    
    // Apply search filter if provided
    if (search && search.trim()) {
      const searchLower = search.toLowerCase().trim();
      vendors = vendors.filter((vendor) => 
        vendor.name.toLowerCase().includes(searchLower) ||
        vendor.email.toLowerCase().includes(searchLower) ||
        vendor.company_name.toLowerCase().includes(searchLower) ||
        (vendor.contact_person && vendor.contact_person.toLowerCase().includes(searchLower))
      );
    }

    res.status(200).json({
      message: "Vendors retrieved successfully",
      data: vendors,
      count: vendors.length,
    });
  } catch (error) {
    console.error("Error fetching vendors:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to fetch vendors",
    });
  }
};

/**
 * Get vendor by ID
 * GET /api/vendors/:id
 */
export const getVendorById = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const vendor = await VendorModel.findById(id);

    if (!vendor) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    res.status(200).json({
      message: "Vendor retrieved successfully",
      data: vendor,
    });
  } catch (error) {
    console.error("Error fetching vendor:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to fetch vendor",
    });
  }
};

/**
 * Create a new vendor
 * POST /api/vendors
 */
export const createVendor = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const input: CreateVendorInput = req.body;

    if (!input.name || !input.email || !input.company_name) {
      res.status(400).json({
        error: "name, email, and company_name are required",
      });
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(input.email)) {
      res.status(400).json({
        error: "Invalid email format",
      });
      return;
    }

    // Check if vendor with email already exists
    const existingVendor = await VendorModel.findByEmail(input.email);
    if (existingVendor) {
      res.status(409).json({
        error: `Vendor with email ${input.email} already exists`,
      });
      return;
    }

    const vendor = await VendorModel.create(input);

    res.status(201).json({
      message: "Vendor created successfully",
      data: vendor,
    });
  } catch (error) {
    console.error("Error creating vendor:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to create vendor",
    });
  }
};

/**
 * Update a vendor
 * PUT /api/vendors/:id
 */
export const updateVendor = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const input: UpdateVendorInput = req.body;

    // Check if vendor exists
    const existingVendor = await VendorModel.findById(id);
    if (!existingVendor) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    // If updating email, validate format and check for conflicts
    if (input.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(input.email)) {
        res.status(400).json({
          error: "Invalid email format",
        });
        return;
      }

      if (input.email !== existingVendor.email) {
        const conflictingVendor = await VendorModel.findByEmail(input.email);
        if (conflictingVendor) {
          res.status(409).json({
            error: `Vendor with email ${input.email} already exists`,
          });
          return;
        }
      }
    }

    const updatedVendor = await VendorModel.update(id, input);

    res.status(200).json({
      message: "Vendor updated successfully",
      data: updatedVendor,
    });
  } catch (error) {
    console.error("Error updating vendor:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to update vendor",
    });
  }
};

/**
 * Delete a vendor
 * DELETE /api/vendors/:id
 */
export const deleteVendor = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await VendorModel.delete(id);

    if (!deleted) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    res.status(200).json({
      message: "Vendor deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting vendor:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to delete vendor",
    });
  }
};

/**
 * Get vendor email logs
 * GET /api/vendors/email-logs
 * GET /api/vendors/:id/email-logs
 */
export const getVendorEmailLogs = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const vendorId = req.params.id || req.query.vendor_id as string | undefined;
    
    let emailLogs;
    if (vendorId) {
      emailLogs = await EmailLogModel.findByVendorId(vendorId);
    } else {
      // Get all sent emails (not received)
      emailLogs = await EmailLogModel.findByStatus('sent');
    }

    // Transform to match frontend format
    const vendorEmailLogs = emailLogs
      .filter((log) => log.vendor_id) // Only include logs with vendor_id
      .map((log) => ({
        id: log.id,
        vendor_id: log.vendor_id?.toString() || '',
        vendor_name: log.recipient_name || '',
        vendor_email: log.recipient_email || '',
        subject: log.subject,
        status: (log.status === 'sent' ? 'sent' : log.status === 'failed' ? 'failed' : 'queued') as 'sent' | 'failed' | 'queued' | 'delivered',
        timestamp: log.sent_at.toISOString(),
        message: log.error_message || undefined,
      }));

    res.status(200).json({
      message: 'Email logs retrieved successfully',
      data: vendorEmailLogs,
    });
  } catch (error) {
    console.error('Error fetching vendor email logs:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch email logs',
    });
  }
};

/**
 * Send RFP to vendors via email
 * POST /api/vendors/send-rfp
 */
export const sendRFPToVendors = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { vendorIds, subject, body, rfpId } = req.body;
    console.log(req.body);

    // Validate required fields
    if (!vendorIds || !Array.isArray(vendorIds) || vendorIds.length === 0) {
      res.status(400).json({
        error: "vendorIds is required and must be a non-empty array",
      });
      return;
    }

    if (!subject || typeof subject !== "string") {
      res.status(400).json({
        error: "subject is required and must be a string",
      });
      return;
    }

    if (!body || typeof body !== "string") {
      res.status(400).json({
        error: "body is required and must be a string",
      });
      return;
    }

    // Check if email service is configured
    if (!emailService || !emailService.isEmailConfigured()) {
      res.status(503).json({
        error:
          "Email service is not configured. Please set email configuration in environment variables.",
      });
      return;
    }

    // Validate RFP exists if rfpId is provided
    let rfp = null;
    if (rfpId) {
      rfp = await RFPModel.findById(rfpId);
      if (!rfp) {
        res.status(404).json({
          error: "RFP not found",
        });
        return;
      }
    }

    // Get all vendors
    const vendors: Vendor[] = [];
    for (const vendorId of vendorIds) {
      const vendor = await VendorModel.findById(vendorId);
      if (!vendor) {
        res.status(400).json({
          error: `Vendor with id ${vendorId} not found`,
        });
        return;
      }
      vendors.push(vendor);
    }
    console.log("vendors-->", vendors);

    // Send emails to all vendors
    const emailLogs: EmailLog[] = [];
    await Promise.allSettled(
      vendors.map(async (vendor) => {
        try {
          // Use email service to send email
          let emailResult;
          if (rfp) {
            // If RFP is provided, use the RFP email sending method
            // Pass custom subject/body if provided (user may have customized the template)
            emailResult = await emailService.sendRFPEmail({
              rfp,
              vendor,
              customSubject: subject,
              customBody: body,
            });
          } else {
            // Otherwise, send a simple email
            // Access private transporter through type assertion (needed for direct email sending)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const emailConfig = emailService as any;
            if (!emailConfig.transporter) {
              throw new Error("Email transporter not initialized");
            }

            const info = await emailConfig.transporter.sendMail({
              to: vendor.email,
              subject,
              text: body,
              html: body.replace(/\n/g, "<br>"),
            });

            // Create email log
            const emailLog = await EmailLogModel.create({
              rfp_id: rfpId || undefined,
              vendor_id: vendor.id,
              recipient_email: vendor.email,
              recipient_name: vendor.name,
              subject,
              body,
              email_type: rfpId ? "rfp_invitation" : "other",
              status: "sent",
              message_id: info.messageId,
            });

            emailLogs.push(emailLog);
            return { success: true, emailLogId: emailLog.id };
          }

          // If using RFP email method, get the email log (whether success or failure)
          // The email service already creates the log, so we just need to fetch it
          if (emailResult.emailLogId) {
            const emailLog = await EmailLogModel.findById(emailResult.emailLogId);
            if (emailLog) {
              emailLogs.push(emailLog);
            }
          }

          return emailResult;
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : "Unknown error";

          // Log failed email
          try {
            const emailLog = await EmailLogModel.create({
              rfp_id: rfpId || undefined,
              vendor_id: vendor.id,
              recipient_email: vendor.email,
              recipient_name: vendor.name,
              subject,
              body,
              email_type: rfpId ? "rfp_invitation" : "other",
              status: "failed",
              error_message: errorMessage,
            });
            emailLogs.push(emailLog);
          } catch (logError) {
            console.error("Failed to log email error:", logError);
          }

          throw error;
        }
      })
    );

    // Transform email logs to match frontend format
    const vendorEmailLogs = emailLogs.map((log) => ({
      id: log.id,
      vendor_id: log.vendor_id?.toString() || "",
      vendor_name: log.recipient_name || "",
      vendor_email: log.recipient_email || "",
      subject: log.subject,
      status: log.status === "sent" ? "sent" : ("failed" as const),
      timestamp: log.sent_at.toISOString(),
      message: log.error_message || undefined,
    }));

    res.status(200).json({
      message: `RFP sent to ${vendorEmailLogs.filter((log) => log.status === "sent").length} vendor(s)`,
      data: {
        logs: vendorEmailLogs,
      },
    });
  } catch (error) {
    console.error("Error sending RFP to vendors:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to send RFP",
    });
  }
};
