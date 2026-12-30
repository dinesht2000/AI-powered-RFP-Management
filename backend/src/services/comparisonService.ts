import { ProposalModel } from "../models/Proposal";
import { RFPModel } from "../models/RFP";
import { VendorModel } from "../models/Vendor";
import { ProposalExtractionResult } from "./proposalParsingService";

/**
 * Comparison data for a single proposal
 */
export interface ProposalComparisonData {
  proposalId: string;
  sourceText: string;
  vendorId: string;
  vendorAvailable: boolean;
  verified: boolean;
  updatedAt: Date;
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
const scoringWeights = { price: 0.4, term: 0.3, completeness: 0.3 };
const currencies = new Set(Intl.supportedValuesOf("currency"));

export interface ProposalComparisonResult {
  scoringWeights: typeof scoringWeights;
  rankingBlockedReason?: string;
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

  // Parse only explicitly labelled lines. An empty label must not consume the next field.
  private parseProposalText(text?: string | null): ProposalExtractionResult | null {
    if (!text) return null;
    const field = (label: string) => {
      const matches = [...text.matchAll(new RegExp("^[ \\t]*" + label + ":[ \\t]*([^\\r\\n]*)", "gim"))];
      return matches.length === 1 ? matches[0][1].trim() || undefined : undefined;
    };
    const section = (name:string) => text.split(name + ":")[1]?.split(/\r?\n\s*\r?\n/)[0] ?? "";
    const entries = (name:string) => [...section(name).matchAll(/^\d+\.\s+(.+)$/gm)].map(m => m[1]);
    return {
      summary: field("Summary"),
      totalPrice: field("Total Price"),
      paymentTerms: field("Payment Terms"),
      deliveryTerms: field("Delivery Terms"),
      warranty: field("Warranty"),
      validity: field("Proposal Validity"),
      lineItems: entries("Line Items").map(item => ({item})),
      conditions: entries("Terms and Conditions"),
      contactInfo: section("Contact Information") ? {
        name: field("Name"), email: field("Email"), phone: field("Phone"),
      } : undefined,
    };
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
        scoringWeights,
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

    const vendors = await VendorModel.find({
      _id: { $in: proposals.map((proposal) => proposal.vendor_id) },
    }).select("name company_name");
    const byId = new Map(vendors.map((vendor) => [vendor.id, vendor]));

    for (const proposal of proposals) {
      const vendor = byId.get(proposal.vendor_id.toString());

      // Parse proposal text to extract structured data
      const extractedData = this.parseProposalText(proposal.proposal_text);

      // Calculate completeness
      const completeness = this.calculateCompletenessScore(extractedData);

      // Extract pricing
      // Only rank an unambiguous amount with an explicit ISO currency.
      const amount = extractedData?.totalPrice?.replace(/^(USD)\s+\$\s*|^(EUR)\s+€\s*|^(GBP)\s+£\s*|^(INR)\s+₹\s*/i, "$1$2$3$4 ");
      const match = amount?.match(/^([A-Z]{3})\s+(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/i);
      let numericPrice: number | null = null;
      if (match && extractedData && currencies.has(match[1].toUpperCase())) {
        extractedData.currency = match[1].toUpperCase();
        const cents = Number(match[2].replace(/,/g, "") + (match[3] ?? "").padEnd(2, "0"));
        if (Number.isSafeInteger(cents) && cents > 0 && cents < 1e15) {
          numericPrice = cents / 100;
          if (proposal.status !== "rejected") prices.push(numericPrice);
        }
      }

      // Calculate term score
      const termScore = this.calculateTermScore(extractedData);

      // Build comparison data
      const data: ProposalComparisonData = {
        proposalId: proposal.id,
        sourceText: proposal.proposal_text ?? "",
        vendorId: proposal.vendor_id.toString(),
        vendorAvailable: !!vendor,
        verified: !!(proposal.reviewed_at && proposal.reviewed_by),
        updatedAt: proposal.updated_at,
        vendorName: vendor?.name ?? "Unavailable vendor",
        vendorCompany: vendor?.company_name ?? "",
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

    const eligible = comparisonData.filter(p => p.status !== "rejected");
    const incomplete = !eligible.length || eligible.some(p => !p.verified || !p.vendorAvailable ||
      !["submitted", "under_review", "accepted"].includes(p.status));
    const rankingBlockedReason = incomplete
      ? "Every bid needs a verified vendor and eligible status. Confirm pending or legacy bids. Rejected bids are excluded."
      : prices.length !== eligible.length || new Set(eligible.map(d => d.pricing.currency)).size !== 1
        ? "All bids need one positive total in the same currency, for example Total Price: USD 1250.00."
        : undefined;

    if (rankingBlockedReason) {
      prices.length = 0;
    } else {
      const min = Math.min(...prices);
      const range = Math.max(...prices) - min;
      eligible.forEach(({ scores }, index) => {
        scores.priceScore = range ? 100 - ((prices[index] - min) / range) * 100 : 50;
        scores.overallScore = scores.priceScore * scoringWeights.price +
          scores.termScore * scoringWeights.term +
          scores.completenessScore * scoringWeights.completeness;
      });
    }

    // Calculate summary statistics
    const proposalsWithPricing = eligible.filter(
      (d) => d.pricing.numericPrice !== null
    ).length;
    const proposalsWithTerms = eligible.filter(
      (d) => d.terms.hasTerms
    ).length;
    const averageCompleteness =
      eligible.reduce(
        (sum, d) => sum + d.completeness.completenessScore,
        0
      ) / Math.max(eligible.length, 1);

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
      byPrice: rankingBlockedReason ? [] : [...eligible]
        .filter((d) => d.pricing.numericPrice !== null)
        .sort(
          (a, b) =>
            (a.pricing.numericPrice || 0) - (b.pricing.numericPrice || 0)
        )
        .map((d) => d.proposalId),
      byCompleteness: [...eligible]
        .sort(
          (a, b) =>
            b.completeness.completenessScore - a.completeness.completenessScore
        )
        .map((d) => d.proposalId),
      byOverallScore: rankingBlockedReason ? [] : [...eligible]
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
      scoringWeights,
      rankingBlockedReason,
      proposals: comparisonData,
      summary,
      rankings,
    };
  }
}
