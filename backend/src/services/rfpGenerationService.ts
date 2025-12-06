import { AIService } from "./aiService";
import { RFPModel, CreateRFPInput } from "../models/RFP";
import { z } from "zod";

// Schema for structured RFP data extracted from natural language
const RFPExtractionSchema = z.object({
  title: z.string().describe("A clear, concise title for the RFP"),
  description: z
    .string()
    .optional()
    .describe("Detailed description of the procurement need"),
  budget: z
    .string()
    .optional()
    .describe(
      'Budget range or amount (e.g., "$50,000 - $75,000" or "Not specified")'
    ),
  requirements: z
    .array(z.string())
    .optional()
    .describe("List of specific requirements or specifications"),
  terms: z
    .string()
    .optional()
    .describe(
      "Terms and conditions, delivery requirements, payment terms, etc."
    ),
  deadline: z
    .string()
    .optional()
    .describe(
      'Proposal deadline in ISO 8601 format or relative date (e.g., "30 days from now")'
    ),
  rfp_number: z
    .string()
    .optional()
    .describe("RFP number if mentioned, otherwise will be auto-generated"),
});

export type RFPExtractionResult = z.infer<typeof RFPExtractionSchema>;

export interface GenerateRFPRequest {
  naturalLanguageInput: string;
  createdBy?: string;
}

export interface GenerateRFPResponse {
  rfp: {
    id: string;
    title: string;
    description?: string | null;
    rfp_number: string;
    status: string;
    due_date?: Date | null;
    created_by?: string | null;
    created_at: Date;
    updated_at: Date;
  };
  extractedData: {
    budget?: string;
    requirements?: string[];
    terms?: string;
  };
}

export class RFPGenerationService {
  private aiService: AIService;

  constructor(aiService: AIService) {
    this.aiService = aiService;
  }

  /**
   * Generate a system prompt for RFP extraction
   */
  private getSystemPrompt(): string {
    return `You are an expert procurement assistant that extracts structured RFP (Request for Proposal) information from natural language descriptions.

Your task is to analyze the user's procurement request and extract the following information:
- title: A clear, concise title for the RFP
- description: A detailed description of what needs to be procured
- budget: Budget range or amount if mentioned (e.g., "$50,000 - $75,000" or "Not specified")
- requirements: An array of specific requirements, specifications, or features needed
- terms: Terms and conditions, delivery requirements, payment terms, warranty expectations, etc.
- deadline: Proposal submission deadline in ISO 8601 format (YYYY-MM-DD) or relative date description

Return your response as a valid JSON object matching this structure:
{
  "title": "string",
  "description": "string (optional)",
  "budget": "string (optional)",
  "requirements": ["string"] (optional),
  "terms": "string (optional)",
  "deadline": "string (optional, ISO 8601 format)",
}

Be thorough and extract all relevant information. If information is not provided, use null or omit the field.`;
  }

  /**
   * Generate user prompt for RFP extraction
   */
  private getUserPrompt(naturalLanguageInput: string): string {
    return `Extract structured RFP information from the following procurement request:

${naturalLanguageInput}

Please analyze this request and return a JSON object with all the relevant RFP details you can extract.`;
  }

  /**
   * Generate RFP number if not provided
   */
  private generateRFPNumber(): string {
    const prefix = "RFP";
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${prefix}-${timestamp}-${random}`;
  }

  /**
   * Parse deadline string to Date
   */
  private parseDeadline(deadline?: string): Date | null {
    if (!deadline) return null;

    // Try ISO 8601 format first
    const isoDate = new Date(deadline);
    if (!isNaN(isoDate.getTime())) {
      return isoDate;
    }

    // Try parsing relative dates (e.g., "30 days from now")
    const relativeMatch = deadline.match(
      /(\d+)\s*(day|days|week|weeks|month|months)/i
    );
    if (relativeMatch) {
      const amount = parseInt(relativeMatch[1], 10);
      const unit = relativeMatch[2].toLowerCase();
      const date = new Date();

      if (unit.startsWith("day")) {
        date.setDate(date.getDate() + amount);
      } else if (unit.startsWith("week")) {
        date.setDate(date.getDate() + amount * 7);
      } else if (unit.startsWith("month")) {
        date.setMonth(date.getMonth() + amount);
      }

      return date;
    }

    return null;
  }

  /**
   * Format extracted data into description with structured information
   */
  private formatDescription(
    baseDescription?: string,
    budget?: string,
    requirements?: string[],
    terms?: string
  ): string {
    const parts: string[] = [];

    if (baseDescription) {
      parts.push(baseDescription);
    }

    if (budget) {
      parts.push(`\n\nBudget: ${budget}`);
    }

    if (requirements && requirements.length > 0) {
      parts.push(
        `\n\nRequirements:\n${requirements
          .map((req, idx) => `${idx + 1}. ${req}`)
          .join("\n")}`
      );
    }

    if (terms) {
      parts.push(`\n\nTerms and Conditions:\n${terms}`);
    }

    return parts.join("");
  }

  /**
   * Generate RFP from natural language input
   */
  async generateRFP(request: GenerateRFPRequest): Promise<GenerateRFPResponse> {
    try {
      // Generate AI completion
      const systemPrompt = this.getSystemPrompt();
      const userPrompt = this.getUserPrompt(request.naturalLanguageInput);

      const aiResponse = await this.aiService.generateCompletion(
        userPrompt,
        systemPrompt
      );

      // Parse and validate AI response
      let parsedResponse: any;
      try {
        // Clean the response - remove markdown code blocks if present
        let cleanedResponse = aiResponse.trim();

        // Remove markdown code blocks (```json ... ``` or ``` ... ```)
        cleanedResponse = cleanedResponse
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/i, "");
        cleanedResponse = cleanedResponse.trim();

        // Try to extract JSON object if there's extra text
        const jsonMatch = cleanedResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsedResponse = JSON.parse(jsonMatch[0]);
        } else {
          parsedResponse = JSON.parse(cleanedResponse);
        }
      } catch (parseError) {
        const errorMessage =
          parseError instanceof Error
            ? parseError.message
            : "Unknown parse error";
        throw new Error(
          `Failed to parse AI response as JSON: ${errorMessage}. Response preview: ${aiResponse.substring(
            0,
            300
          )}`
        );
      }

      // Validate extracted data
      const validationResult = RFPExtractionSchema.safeParse(parsedResponse);
      if (!validationResult.success) {
        throw new Error(
          `Invalid RFP data structure: ${validationResult.error.message}`
        );
      }

      const extractedData = validationResult.data;

      // Generate RFP number if not provided
      const rfpNumber = extractedData.rfp_number || this.generateRFPNumber();

      // Parse deadline
      const dueDate = this.parseDeadline(extractedData.deadline);

      // Format description with all extracted information
      const description = this.formatDescription(
        extractedData.description,
        extractedData.budget,
        extractedData.requirements,
        extractedData.terms
      );

      // Create RFP input
      const rfpInput: CreateRFPInput = {
        title: extractedData.title,
        description: description || undefined,
        rfp_number: rfpNumber,
        status: "draft",
        due_date: dueDate || undefined,
        created_by: request.createdBy,
      };

      // Create RFP in database
      const rfp = await RFPModel.create(rfpInput);

      // Convert to plain object with id field
      const rfpData = rfp.toJSON ? rfp.toJSON() : {
        id: rfp._id.toString(),
        ...rfp.toObject(),
      };

      return {
        rfp: rfpData as any,
        extractedData: {
          budget: extractedData.budget,
          requirements: extractedData.requirements,
          terms: extractedData.terms,
        },
      };
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`RFP generation failed: ${error.message}`);
      }
      throw new Error("Unknown error during RFP generation");
    }
  }
}
