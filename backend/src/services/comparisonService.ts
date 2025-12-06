import { ProposalModel } from "../models/Proposal";
import { RFPModel } from "../models/RFP";
import { VendorModel } from "../models/Vendor";
import { ProposalExtractionResult } from "./proposalParsingService";

/**
 * Comparison data for a single proposal
 */
export interface ProposalComparisonData {
  proposalId: string;
  vendorId: string;
  vendorName: string;
  vendorCompany: string;
  status: string;
  submittedAt?: Date | null;

  // Pricing data
  pricing: {
    totalPrice?: string | null;
    currency?: string | null;
    numericPrice?: number | null; // Extracted numeric value for comparison
    lineItemsCount: number;
    hasDetailedPricing: boolean;
  };

  // Terms data
  terms: {
    paymentTerms?: string | null;
    deliveryTerms?: string | null;
    warranty?: string | null;
    validity?: string | null;
    hasTerms: boolean;
  };

  // Completeness data
  completeness: {
    hasSummary: boolean;
    hasPricing: boolean;
    hasPaymentTerms: boolean;
    hasDeliveryTerms: boolean;
    hasLineItems: boolean;
    hasContactInfo: boolean;
    hasConditions: boolean;
    completenessScore: number; // 0-100
  };

  // Scores (0-100)
  scores: {
    priceScore?: number; // Lower price = higher score (normalized)
    termScore: number; // Based on term completeness and favorability
    completenessScore: number; // Based on data completeness
    overallScore?: number; // Weighted average of all scores
  };

  // Raw extracted data (if available)
  extractedData?: ProposalExtractionResult | null;
}

/**
 * Comparison result for all proposals in an RFP
 */
export interface ProposalComparisonResult {
  rfpId: string;
  rfpTitle: string;
  rfpNumber: string;
  totalProposals: number;
  proposals: ProposalComparisonData[];

  // Summary statistics
  summary: {
    averagePrice?: number | null;
    lowestPrice?: number | null;
    highestPrice?: number | null;
    priceRange?: number | null;
    averageCompleteness: number;
    proposalsWithPricing: number;
    proposalsWithTerms: number;
  };

  // Rankings
  rankings: {
    byPrice: string[]; // Proposal IDs sorted by price (lowest first)
    byCompleteness: string[]; // Proposal IDs sorted by completeness (highest first)
    byOverallScore: string[]; // Proposal IDs sorted by overall score (highest first)
  };
}

/**
 * Service for comparing proposals
 */
export class ComparisonService {
  /**
   * Extract numeric price from price string
   */
  private extractNumericPrice(
    priceString?: string | null
  ): number | null {
    if (!priceString) return null;

    // Remove currency symbols and text, keep only numbers and decimal points
    const cleaned = priceString.replace(/[^\d.,]/g, "").replace(/,/g, "");

    const numeric = parseFloat(cleaned);
    return isNaN(numeric) ? null : numeric;
  }

  /**
   * Calculate completeness score for a proposal
   */
  private calculateCompletenessScore(
    extractedData?: ProposalExtractionResult | null
  ): {
    score: number;
    details: ProposalComparisonData["completeness"];
  } {
    if (!extractedData) {
      return {
        score: 0,
        details: {
          hasSummary: false,
          hasPricing: false,
          hasPaymentTerms: false,
          hasDeliveryTerms: false,
          hasLineItems: false,
          hasContactInfo: false,
          hasConditions: false,
          completenessScore: 0,
        },
      };
    }

    const weights = {
      summary: 10,
      pricing: 25,
      paymentTerms: 15,
      deliveryTerms: 15,
      lineItems: 20,
      contactInfo: 10,
      conditions: 5,
    };

    let score = 0;
    const details: ProposalComparisonData["completeness"] = {
      hasSummary: !!extractedData.summary,
      hasPricing: !!(
        extractedData.totalPrice ||
        (extractedData.lineItems && extractedData.lineItems.length > 0)
      ),
      hasPaymentTerms: !!extractedData.paymentTerms,
      hasDeliveryTerms: !!extractedData.deliveryTerms,
      hasLineItems: !!(
        extractedData.lineItems && extractedData.lineItems.length > 0
      ),
      hasContactInfo: !!(
        extractedData.contactInfo &&
        (extractedData.contactInfo.name ||
          extractedData.contactInfo.email ||
          extractedData.contactInfo.phone)
      ),
      hasConditions: !!(
        extractedData.conditions && extractedData.conditions.length > 0
      ),
      completenessScore: 0,
    };

    if (details.hasSummary) score += weights.summary;
    if (details.hasPricing) score += weights.pricing;
    if (details.hasPaymentTerms) score += weights.paymentTerms;
    if (details.hasDeliveryTerms) score += weights.deliveryTerms;
    if (details.hasLineItems) score += weights.lineItems;
    if (details.hasContactInfo) score += weights.contactInfo;
    if (details.hasConditions) score += weights.conditions;

    details.completenessScore = score;
    return { score, details };
  }

  /**
   * Calculate term score based on terms favorability
   */
  private calculateTermScore(
    extractedData?: ProposalExtractionResult | null
  ): number {
    if (!extractedData) return 0;

    let score = 0;
    const maxScore = 100;

    // Payment terms (0-40 points)
    if (extractedData.paymentTerms) {
      const paymentTerms = extractedData.paymentTerms.toLowerCase();
      if (paymentTerms.includes("net 30") || paymentTerms.includes("net-30")) {
        score += 30; // Standard terms
      } else if (
        paymentTerms.includes("net 60") ||
        paymentTerms.includes("net-60")
      ) {
        score += 20; // Longer terms
      } else if (
        paymentTerms.includes("net 15") ||
        paymentTerms.includes("net-15")
      ) {
        score += 40; // Favorable terms
      } else if (
        paymentTerms.includes("upfront") ||
        paymentTerms.includes("advance")
      ) {
        score += 10; // Less favorable
      } else {
        score += 25; // Default for having terms
      }
    }

    // Delivery terms (0-30 points)
    if (extractedData.deliveryTerms) {
      score += 30; // Having delivery terms is good
      // Could add more sophisticated analysis here
    }

    // Warranty (0-20 points)
    if (extractedData.warranty) {
      score += 20; // Having warranty is good
    }

    // Validity (0-10 points)
    if (extractedData.validity) {
      score += 10; // Having validity period is good
    }

    return Math.min(score, maxScore);
  }

  /**
   * Parse proposal text to extract structured data
   * This is a simplified parser - in production, you might want to store extracted data as JSON
   */
  private parseProposalText(
    proposalText?: string | null
  ): ProposalExtractionResult | null {
    if (!proposalText) return null;

    // This is a basic parser - in a real scenario, you'd want to store the extracted data
    // as JSON when proposals are parsed, or re-parse using AI
    // For now, we'll extract what we can from the formatted text

    const result: Partial<ProposalExtractionResult> = {};

    // Extract summary
    const summaryMatch = proposalText.match(/Summary:\s*(.+?)(?:\n|$)/i);
    if (summaryMatch) {
      result.summary = summaryMatch[1].trim();
    }

    // Extract total price
    const priceMatch = proposalText.match(/Total Price:\s*([^\n]+)/i);
    if (priceMatch) {
      const priceStr = priceMatch[1].trim();
      result.totalPrice = priceStr;
      // Try to extract currency
      const currencyMatch = priceStr.match(/([A-Z]{3})\s/);
      if (currencyMatch) {
        result.currency = currencyMatch[1];
      }
    }

    // Extract payment terms
    const paymentMatch = proposalText.match(/Payment Terms:\s*([^\n]+)/i);
    if (paymentMatch) {
      result.paymentTerms = paymentMatch[1].trim();
    }

    // Extract delivery terms
    const deliveryMatch = proposalText.match(/Delivery Terms:\s*([^\n]+)/i);
    if (deliveryMatch) {
      result.deliveryTerms = deliveryMatch[1].trim();
    }

    // Extract warranty
    const warrantyMatch = proposalText.match(/Warranty:\s*([^\n]+)/i);
    if (warrantyMatch) {
      result.warranty = warrantyMatch[1].trim();
    }

    // Extract validity
    const validityMatch = proposalText.match(/Proposal Validity:\s*([^\n]+)/i);
    if (validityMatch) {
      result.validity = validityMatch[1].trim();
    }

    // Check for line items
    if (proposalText.includes("Line Items:")) {
      result.lineItems = []; // Simplified - would need more parsing
    }

    return Object.keys(result).length > 0
      ? (result as ProposalExtractionResult)
      : null;
  }

  /**
   * Compare proposals for an RFP
   */
  async compareProposals(rfpId: string): Promise<ProposalComparisonResult> {
    // Get RFP
    const rfp = await RFPModel.findById(rfpId);
    if (!rfp) {
      throw new Error("RFP not found");
    }

    // Get all proposals for this RFP
    const proposals = await ProposalModel.findByRFPId(rfpId);

    if (proposals.length === 0) {
      return {
        rfpId,
        rfpTitle: rfp.title,
        rfpNumber: rfp.rfp_number,
        totalProposals: 0,
        proposals: [],
        summary: {
          averageCompleteness: 0,
          proposalsWithPricing: 0,
          proposalsWithTerms: 0,
        },
        rankings: {
          byPrice: [],
          byCompleteness: [],
          byOverallScore: [],
        },
      };
    }

    // Get vendor information and build comparison data
    const comparisonData: ProposalComparisonData[] = [];
    const prices: number[] = [];

    for (const proposal of proposals) {
      const vendor = await VendorModel.findById(proposal.vendor_id);
      if (!vendor) continue;

      // Parse proposal text to extract structured data
      const extractedData = this.parseProposalText(proposal.proposal_text);

      // Calculate completeness
      const completeness = this.calculateCompletenessScore(extractedData);

      // Extract pricing
      const numericPrice = this.extractNumericPrice(
        extractedData?.totalPrice
      );
      if (numericPrice !== null) {
        prices.push(numericPrice);
      }

      // Calculate term score
      const termScore = this.calculateTermScore(extractedData);

      // Build comparison data
      const data: ProposalComparisonData = {
        proposalId: proposal.id,
        vendorId: proposal.vendor_id.toString(),
        vendorName: vendor.name,
        vendorCompany: vendor.company_name,
        status: proposal.status,
        submittedAt: proposal.submitted_at,
        pricing: {
          totalPrice: extractedData?.totalPrice || null,
          currency: extractedData?.currency || null,
          numericPrice: numericPrice,
          lineItemsCount: extractedData?.lineItems?.length || 0,
          hasDetailedPricing: !!(
            extractedData?.lineItems && extractedData.lineItems.length > 0
          ),
        },
        terms: {
          paymentTerms: extractedData?.paymentTerms || null,
          deliveryTerms: extractedData?.deliveryTerms || null,
          warranty: extractedData?.warranty || null,
          validity: extractedData?.validity || null,
          hasTerms: !!(
            extractedData?.paymentTerms || extractedData?.deliveryTerms
          ),
        },
        completeness: completeness.details,
        scores: {
          termScore,
          completenessScore: completeness.score,
        },
        extractedData: extractedData || null,
      };

      comparisonData.push(data);
    }

    // Calculate price scores (normalized, lower price = higher score)
    if (prices.length > 0) {
      const minPrice = Math.min(...prices);
      const maxPrice = Math.max(...prices);
      const priceRange = maxPrice - minPrice;

      comparisonData.forEach((data) => {
        if (data.pricing.numericPrice !== null && priceRange > 0) {
          // Normalize: lower price gets higher score
          const numericPrice = data.pricing.numericPrice;
          if (numericPrice !== null && numericPrice !== undefined) {
            data.scores.priceScore =
              100 - ((numericPrice - minPrice) / priceRange) * 100;
          }
        } else if (data.pricing.numericPrice !== null && data.pricing.numericPrice !== undefined) {
          // All prices are the same
          data.scores.priceScore = 50;
        }
      });
    }

    // Calculate overall scores (weighted average)
    comparisonData.forEach((data) => {
      const weights = {
        price: 0.4,
        term: 0.3,
        completeness: 0.3,
      };

      let totalWeight = 0;
      let weightedSum = 0;

      if (data.scores.priceScore !== undefined) {
        weightedSum += data.scores.priceScore * weights.price;
        totalWeight += weights.price;
      }

      weightedSum += data.scores.termScore * weights.term;
      totalWeight += weights.term;

      weightedSum += data.scores.completenessScore * weights.completeness;
      totalWeight += weights.completeness;

      data.scores.overallScore =
        totalWeight > 0 ? weightedSum / totalWeight : 0;
    });

    // Calculate summary statistics
    const proposalsWithPricing = comparisonData.filter(
      (d) => d.pricing.numericPrice !== null
    ).length;
    const proposalsWithTerms = comparisonData.filter(
      (d) => d.terms.hasTerms
    ).length;
    const averageCompleteness =
      comparisonData.reduce(
        (sum, d) => sum + d.completeness.completenessScore,
        0
      ) / comparisonData.length;

    const summary = {
      averagePrice:
        prices.length > 0
          ? prices.reduce((a, b) => a + b, 0) / prices.length
          : null,
      lowestPrice: prices.length > 0 ? Math.min(...prices) : null,
      highestPrice: prices.length > 0 ? Math.max(...prices) : null,
      priceRange:
        prices.length > 0 ? Math.max(...prices) - Math.min(...prices) : null,
      averageCompleteness,
      proposalsWithPricing,
      proposalsWithTerms,
    };

    // Generate rankings
    const rankings = {
      byPrice: [...comparisonData]
        .filter((d) => d.pricing.numericPrice !== null)
        .sort(
          (a, b) =>
            (a.pricing.numericPrice || 0) - (b.pricing.numericPrice || 0)
        )
        .map((d) => d.proposalId),
      byCompleteness: [...comparisonData]
        .sort(
          (a, b) =>
            b.completeness.completenessScore - a.completeness.completenessScore
        )
        .map((d) => d.proposalId),
      byOverallScore: [...comparisonData]
        .sort(
          (a, b) => (b.scores.overallScore || 0) - (a.scores.overallScore || 0)
        )
        .map((d) => d.proposalId),
    };

    return {
      rfpId,
      rfpTitle: rfp.title,
      rfpNumber: rfp.rfp_number,
      totalProposals: comparisonData.length,
      proposals: comparisonData,
      summary,
      rankings,
    };
  }
}
