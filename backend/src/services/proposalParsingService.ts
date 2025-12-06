import { AIService } from './aiService';
import { ProposalModel, CreateProposalInput } from '../models/Proposal';
import { EmailLog, EmailAttachment } from '../models/EmailLog';
import { z } from 'zod';

// Schema for structured proposal data extracted from vendor responses
const ProposalExtractionSchema = z.object({
  summary: z.string().optional().describe('Brief summary of the proposal'),
  totalPrice: z.string().optional().describe('Total price or cost (e.g., "$50,000", "USD 50,000")'),
  currency: z.string().optional().describe('Currency code (e.g., "USD", "EUR")'),
  lineItems: z.array(z.object({
    item: z.string().describe('Item name or description'),
    quantity: z.number().optional().describe('Quantity if specified'),
    unitPrice: z.string().optional().describe('Unit price if specified'),
    totalPrice: z.string().optional().describe('Total price for this line item'),
    description: z.string().optional().describe('Additional description or specifications'),
  })).optional().describe('Line items with pricing breakdown'),
  paymentTerms: z.string().optional().describe('Payment terms (e.g., "Net 30", "50% upfront, 50% on delivery")'),
  deliveryTerms: z.string().optional().describe('Delivery terms, timeline, or schedule'),
  warranty: z.string().optional().describe('Warranty information if mentioned'),
  validity: z.string().optional().describe('Proposal validity period (e.g., "30 days", "Valid until 2024-12-31")'),
  conditions: z.array(z.string()).optional().describe('Terms and conditions, special requirements, or notes'),
  contactInfo: z.object({
    name: z.string().optional().describe('Contact person name'),
    email: z.string().optional().describe('Contact email'),
    phone: z.string().optional().describe('Contact phone'),
  }).optional().describe('Contact information from the proposal'),
  additionalNotes: z.string().optional().describe('Any additional notes or information'),
});

export type ProposalExtractionResult = z.infer<typeof ProposalExtractionSchema>;

export interface ParseProposalRequest {
  emailBody: string;
  emailSubject?: string;
  attachments?: (EmailAttachment & { content?: Buffer })[];
  rfpId: string;
  vendorId: string;
  emailLogId?: string;
}

export interface ParseProposalResponse {
  proposal: {
    id: string;
    rfp_id: string;
    vendor_id: string;
    status: string;
    proposal_text?: string | null;
    proposal_document_url?: string | null;
    submitted_at?: Date | null;
    created_at: Date;
    updated_at: Date;
  };
  extractedData: ProposalExtractionResult;
  parsingMetadata: {
    source: 'email_body' | 'attachment' | 'both';
    attachmentCount: number;
    parsedSuccessfully: boolean;
    confidence?: 'high' | 'medium' | 'low';
  };
}

export class ProposalParsingService {
  private aiService: AIService;

  constructor(aiService: AIService) {
    this.aiService = aiService;
  }

  /**
   * Generate a system prompt for proposal extraction
   */
  private getSystemPrompt(): string {
    return `You are an expert procurement assistant that extracts structured proposal information from vendor response emails and documents.

Your task is to analyze vendor proposal content and extract the following information:
- summary: Brief summary of what the vendor is proposing
- totalPrice: Total price or cost quoted (extract the number and currency)
- currency: Currency code if mentioned (USD, EUR, etc.)
- lineItems: Array of line items with item name, quantity, unit price, total price, and description
- paymentTerms: Payment terms (e.g., "Net 30", "50% upfront, 50% on delivery")
- deliveryTerms: Delivery timeline, schedule, or terms
- warranty: Warranty information if mentioned
- validity: Proposal validity period
- conditions: Array of terms, conditions, special requirements, or important notes
- contactInfo: Contact person details (name, email, phone) if mentioned
- additionalNotes: Any other relevant information

Return your response as a valid JSON object matching this structure:
{
  "summary": "string (optional)",
  "totalPrice": "string (optional)",
  "currency": "string (optional)",
  "lineItems": [
    {
      "item": "string",
      "quantity": number (optional),
      "unitPrice": "string (optional)",
      "totalPrice": "string (optional)",
      "description": "string (optional)"
    }
  ] (optional),
  "paymentTerms": "string (optional)",
  "deliveryTerms": "string (optional)",
  "warranty": "string (optional)",
  "validity": "string (optional)",
  "conditions": ["string"] (optional),
  "contactInfo": {
    "name": "string (optional)",
    "email": "string (optional)",
    "phone": "string (optional)"
  } (optional),
  "additionalNotes": "string (optional)"
}

Be thorough and extract all relevant information. If information is not provided, use null or omit the field. Focus on extracting pricing, terms, and conditions accurately.`;
  }

  /**
   * Generate user prompt for proposal extraction
   */
  private getUserPrompt(content: string, emailSubject?: string): string {
    const subjectContext = emailSubject ? `\n\nEmail Subject: ${emailSubject}` : '';
    
    return `Extract structured proposal information from the following vendor response:${subjectContext}

${content}

Please analyze this proposal and return a JSON object with all the relevant proposal details you can extract, including prices, line items, terms, and conditions.`;
  }

  /**
   * Extract text from email body (strip HTML if needed)
   */
  private extractTextFromBody(body: string): string {
    // Remove HTML tags
    let text = body.replace(/<[^>]*>/g, ' ');
    // Decode HTML entities
    text = text
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
    // Clean up whitespace
    text = text.replace(/\s+/g, ' ').trim();
    return text;
  }

  /**
   * Parse PDF attachment content
   */
  private async parsePDFAttachment(attachment: EmailAttachment & { content?: Buffer }): Promise<string> {
    try {
      // Check if content is available
      if (!attachment.content) {
        return `[PDF attachment: ${attachment.filename} - Content not available. PDF content needs to be stored in email log for parsing.]`;
      }

      // Import pdf-parse dynamically to avoid issues if not installed
      const pdfParseModule = await import('pdf-parse');
      // Handle both ESM and CommonJS exports - pdf-parse exports a function directly
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pdfParse = (pdfParseModule.default || pdfParseModule) as any;
      
      // Parse PDF buffer
      const pdfData = await pdfParse(attachment.content);
      
      // Extract text from PDF
      const text = pdfData.text || '';
      
      if (!text.trim()) {
        return `[PDF attachment: ${attachment.filename} - No extractable text found in PDF. It may be image-based or encrypted.]`;
      }

      return text;
    } catch (error) {
      console.error(`Error parsing PDF ${attachment.filename}:`, error);
      return `[PDF attachment: ${attachment.filename} - Error parsing PDF: ${error instanceof Error ? error.message : 'Unknown error'}]`;
    }
  }

  /**
   * Extract text from attachments
   */
  private async extractTextFromAttachments(attachments: (EmailAttachment & { content?: Buffer })[]): Promise<string> {
    const texts: string[] = [];

    for (const attachment of attachments) {
      try {
        if (attachment.contentType === 'application/pdf' || attachment.filename?.toLowerCase().endsWith('.pdf')) {
          const pdfText = await this.parsePDFAttachment(attachment);
          texts.push(`\n\n--- Content from ${attachment.filename} ---\n${pdfText}`);
        } else if (attachment.contentType?.startsWith('text/')) {
          // For text attachments, try to extract text if content is available
          if (attachment.content) {
            const textContent = attachment.content.toString('utf-8');
            texts.push(`\n\n--- Content from ${attachment.filename} ---\n${textContent}`);
          } else {
            texts.push(`\n\n--- Text attachment: ${attachment.filename} ---\n[Text content not available. Attachment content needs to be stored in email log for parsing.]`);
          }
        } else {
          // For other attachment types, note that content is not available
          texts.push(`\n\n--- Attachment: ${attachment.filename} (${attachment.contentType}) ---\n[Content not available for parsing. Only PDF and text attachments are currently supported.]`);
        }
      } catch (error) {
        console.error(`Error extracting text from attachment ${attachment.filename}:`, error);
        texts.push(`\n\n--- Error extracting content from ${attachment.filename} ---`);
      }
    }

    return texts.join('\n');
  }

  /**
   * Format extracted proposal data into readable text
   */
  private formatProposalText(extractedData: ProposalExtractionResult): string {
    const parts: string[] = [];

    if (extractedData.summary) {
      parts.push(`Summary: ${extractedData.summary}`);
    }

    if (extractedData.totalPrice) {
      const priceInfo = extractedData.currency 
        ? `${extractedData.currency} ${extractedData.totalPrice}`
        : extractedData.totalPrice;
      parts.push(`\nTotal Price: ${priceInfo}`);
    }

    if (extractedData.lineItems && extractedData.lineItems.length > 0) {
      parts.push('\n\nLine Items:');
      extractedData.lineItems.forEach((item, idx) => {
        parts.push(`\n${idx + 1}. ${item.item}`);
        if (item.quantity) parts.push(`   Quantity: ${item.quantity}`);
        if (item.unitPrice) parts.push(`   Unit Price: ${item.unitPrice}`);
        if (item.totalPrice) parts.push(`   Total: ${item.totalPrice}`);
        if (item.description) parts.push(`   Description: ${item.description}`);
      });
    }

    if (extractedData.paymentTerms) {
      parts.push(`\n\nPayment Terms: ${extractedData.paymentTerms}`);
    }

    if (extractedData.deliveryTerms) {
      parts.push(`\nDelivery Terms: ${extractedData.deliveryTerms}`);
    }

    if (extractedData.warranty) {
      parts.push(`\nWarranty: ${extractedData.warranty}`);
    }

    if (extractedData.validity) {
      parts.push(`\nProposal Validity: ${extractedData.validity}`);
    }

    if (extractedData.conditions && extractedData.conditions.length > 0) {
      parts.push('\n\nTerms and Conditions:');
      extractedData.conditions.forEach((condition, idx) => {
        parts.push(`\n${idx + 1}. ${condition}`);
      });
    }

    if (extractedData.contactInfo) {
      parts.push('\n\nContact Information:');
      if (extractedData.contactInfo.name) parts.push(`Name: ${extractedData.contactInfo.name}`);
      if (extractedData.contactInfo.email) parts.push(`Email: ${extractedData.contactInfo.email}`);
      if (extractedData.contactInfo.phone) parts.push(`Phone: ${extractedData.contactInfo.phone}`);
    }

    if (extractedData.additionalNotes) {
      parts.push(`\n\nAdditional Notes: ${extractedData.additionalNotes}`);
    }

    return parts.join('');
  }

  /**
   * Determine parsing confidence based on extracted data
   */
  private determineConfidence(extractedData: ProposalExtractionResult): 'high' | 'medium' | 'low' {
    let score = 0;

    if (extractedData.totalPrice) score += 2;
    if (extractedData.lineItems && extractedData.lineItems.length > 0) score += 2;
    if (extractedData.paymentTerms) score += 1;
    if (extractedData.deliveryTerms) score += 1;
    if (extractedData.summary) score += 1;

    if (score >= 5) return 'high';
    if (score >= 3) return 'medium';
    return 'low';
  }

  /**
   * Parse proposal from email content
   */
  async parseProposal(request: ParseProposalRequest): Promise<ParseProposalResponse> {
    try {
      // Extract text from email body
      const emailText = this.extractTextFromBody(request.emailBody);
      
      // Extract text from attachments if available
      let attachmentText = '';
      if (request.attachments && request.attachments.length > 0) {
        attachmentText = await this.extractTextFromAttachments(request.attachments);
      }

      // Combine email body and attachment text
      const fullContent = emailText + attachmentText;
      
      if (!fullContent.trim()) {
        throw new Error('No content available to parse from email body or attachments');
      }

      // Determine source
      const source: 'email_body' | 'attachment' | 'both' = 
        emailText.trim() && attachmentText.trim() ? 'both' :
        attachmentText.trim() ? 'attachment' : 'email_body';

      // Generate AI completion
      const systemPrompt = this.getSystemPrompt();
      const userPrompt = this.getUserPrompt(fullContent, request.emailSubject);
      
      const aiResponse = await this.aiService.generateCompletion(userPrompt, systemPrompt);

      // Parse and validate AI response
      let parsedResponse: any;
      try {
        // Clean the response - remove markdown code blocks if present
        let cleanedResponse = aiResponse.trim();
        
        // Remove markdown code blocks (```json ... ``` or ``` ... ```)
        cleanedResponse = cleanedResponse.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
        cleanedResponse = cleanedResponse.trim();
        
        // Try to extract JSON object if there's extra text
        const jsonMatch = cleanedResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsedResponse = JSON.parse(jsonMatch[0]);
        } else {
          parsedResponse = JSON.parse(cleanedResponse);
        }
      } catch (parseError) {
        const errorMessage = parseError instanceof Error ? parseError.message : 'Unknown parse error';
        throw new Error(
          `Failed to parse AI response as JSON: ${errorMessage}. Response preview: ${aiResponse.substring(0, 300)}`
        );
      }

      // Validate extracted data
      const validationResult = ProposalExtractionSchema.safeParse(parsedResponse);
      if (!validationResult.success) {
        // If validation fails, try to use what we can extract
        console.warn('Proposal extraction validation failed:', validationResult.error.message);
        // Use partial data if possible
        parsedResponse = {
          summary: parsedResponse.summary || 'Proposal extracted with some validation issues',
          ...parsedResponse,
        };
      }

      const extractedData = validationResult.success 
        ? validationResult.data 
        : (parsedResponse as ProposalExtractionResult);

      // Format proposal text
      const proposalText = this.formatProposalText(extractedData);

      // Check if proposal already exists
      const existingProposal = await ProposalModel.findByRFPAndVendor(request.rfpId, request.vendorId);

      let proposal;
      if (existingProposal) {
        // Update existing proposal
        proposal = await ProposalModel.update(existingProposal.id, {
          proposal_text: proposalText,
          status: 'submitted',
          submitted_at: new Date(),
        });
        
        if (!proposal) {
          throw new Error('Failed to update existing proposal');
        }
      } else {
        // Create new proposal
        const proposalInput: CreateProposalInput = {
          rfp_id: request.rfpId,
          vendor_id: request.vendorId,
          status: 'submitted',
          proposal_text: proposalText,
          submitted_at: new Date(),
        };

        proposal = await ProposalModel.create(proposalInput);
      }

      // Determine confidence
      const confidence = this.determineConfidence(extractedData);

      // Convert proposal to plain object with id field
      const proposalData = proposal.toJSON ? proposal.toJSON() : {
        id: proposal._id.toString(),
        ...proposal.toObject(),
      };

      return {
        proposal: proposalData as any,
        extractedData,
        parsingMetadata: {
          source,
          attachmentCount: request.attachments?.length || 0,
          parsedSuccessfully: true,
          confidence,
        },
      };
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Proposal parsing failed: ${error.message}`);
      }
      throw new Error('Unknown error during proposal parsing');
    }
  }

  /**
   * Parse proposal from email log
   */
  async parseProposalFromEmailLog(
    emailLog: EmailLog,
    rfpId: string,
    vendorId: string
  ): Promise<ParseProposalResponse> {
    return this.parseProposal({
      emailBody: emailLog.body,
      emailSubject: emailLog.subject,
      attachments: emailLog.attachments_json || undefined,
      rfpId,
      vendorId,
      emailLogId: emailLog.id,
    });
  }
}

