import { AIService } from './aiService';
import { ComparisonService, ProposalComparisonResult } from './comparisonService';

/**
 * AI-generated recommendation for an RFP
 */
export interface ProposalRecommendation {
  recommendedProposalId?: string | null;
  recommendedVendorName?: string | null;
  recommendationReason: string;
  summary: string;
  keyFindings: string[];
  strengths: Array<{
    proposalId: string;
    vendorName: string;
    strengths: string[];
  }>;
  weaknesses: Array<{
    proposalId: string;
    vendorName: string;
    weaknesses: string[];
  }>;
  considerations: string[];
  nextSteps: string[];
}

/**
 * Service for generating AI-powered recommendations
 */
export class RecommendationService {
  private aiService: AIService;
  private comparisonService: ComparisonService;

  constructor(aiService: AIService, comparisonService: ComparisonService) {
    this.aiService = aiService;
    this.comparisonService = comparisonService;
  }

  /**
   * Generate system prompt for recommendation generation
   */
  private getSystemPrompt(): string {
    return `You are an expert procurement analyst that provides recommendations for RFP (Request for Proposal) evaluations.

Your task is to analyze proposal comparison data and provide:
1. A clear recommendation on which proposal to select (if any)
2. Detailed reasoning for the recommendation
3. Key findings from the comparison
4. Strengths and weaknesses of each proposal
5. Important considerations for the decision
6. Suggested next steps

Be objective, thorough, and consider multiple factors including:
- Price competitiveness
- Proposal completeness and quality
- Terms and conditions favorability
- Overall value proposition

Provide your response as a JSON object with the following structure:
{
  "recommendedProposalId": "string or null",
  "recommendedVendorName": "string or null",
  "recommendationReason": "string (detailed explanation)",
  "summary": "string (brief summary)",
  "keyFindings": ["string"],
  "strengths": [
    {
      "proposalId": "string",
      "vendorName": "string",
      "strengths": ["string"]
    }
  ],
  "weaknesses": [
    {
      "proposalId": "string",
      "vendorName": "string",
      "weaknesses": ["string"]
    }
  ],
  "considerations": ["string"],
  "nextSteps": ["string"]
}`;
  }

  /**
   * Format comparison data for AI analysis
   */
  private formatComparisonDataForAI(comparison: ProposalComparisonResult): string {
    const lines: string[] = [];

    lines.push(`RFP: ${comparison.rfpTitle} (${comparison.rfpNumber})`);
    lines.push(`Total Proposals: ${comparison.totalProposals}`);
    lines.push('');

    // Summary statistics
    lines.push('Summary Statistics:');
    if (comparison.summary.averagePrice !== null && comparison.summary.averagePrice !== undefined) {
      lines.push(`  Average Price: ${comparison.summary.averagePrice.toFixed(2)}`);
    }
    if (comparison.summary.lowestPrice !== null && comparison.summary.lowestPrice !== undefined) {
      lines.push(`  Lowest Price: ${comparison.summary.lowestPrice.toFixed(2)}`);
    }
    if (comparison.summary.highestPrice !== null && comparison.summary.highestPrice !== undefined) {
      lines.push(`  Highest Price: ${comparison.summary.highestPrice.toFixed(2)}`);
    }
    lines.push(`  Average Completeness: ${comparison.summary.averageCompleteness.toFixed(1)}%`);
    lines.push(`  Proposals with Pricing: ${comparison.summary.proposalsWithPricing}`);
    lines.push(`  Proposals with Terms: ${comparison.summary.proposalsWithTerms}`);
    lines.push('');

    // Individual proposals
    lines.push('Proposal Details:');
    comparison.proposals.forEach((proposal, index) => {
      lines.push(`\n${index + 1}. ${proposal.vendorCompany} (${proposal.vendorName})`);
      lines.push(`   Proposal ID: ${proposal.proposalId}`);
      lines.push(`   Status: ${proposal.status}`);
      
      if (proposal.pricing.numericPrice !== null && proposal.pricing.numericPrice !== undefined) {
        lines.push(`   Price: ${proposal.pricing.currency || ''} ${proposal.pricing.numericPrice.toFixed(2)}`);
      } else if (proposal.pricing.totalPrice) {
        lines.push(`   Price: ${proposal.pricing.totalPrice}`);
      } else {
        lines.push(`   Price: Not specified`);
      }

      lines.push(`   Scores:`);
      if (proposal.scores.priceScore !== undefined) {
        lines.push(`     Price Score: ${proposal.scores.priceScore.toFixed(1)}/100`);
      }
      lines.push(`     Term Score: ${proposal.scores.termScore.toFixed(1)}/100`);
      lines.push(`     Completeness Score: ${proposal.scores.completenessScore.toFixed(1)}/100`);
      if (proposal.scores.overallScore !== undefined) {
        lines.push(`     Overall Score: ${proposal.scores.overallScore.toFixed(1)}/100`);
      }

      lines.push(`   Completeness:`);
      lines.push(`     Has Summary: ${proposal.completeness.hasSummary}`);
      lines.push(`     Has Pricing: ${proposal.completeness.hasPricing}`);
      lines.push(`     Has Payment Terms: ${proposal.completeness.hasPaymentTerms}`);
      lines.push(`     Has Delivery Terms: ${proposal.completeness.hasDeliveryTerms}`);
      lines.push(`     Has Line Items: ${proposal.completeness.hasLineItems}`);
      lines.push(`     Has Contact Info: ${proposal.completeness.hasContactInfo}`);

      if (proposal.terms.paymentTerms) {
        lines.push(`   Payment Terms: ${proposal.terms.paymentTerms}`);
      }
      if (proposal.terms.deliveryTerms) {
        lines.push(`   Delivery Terms: ${proposal.terms.deliveryTerms}`);
      }
      if (proposal.terms.warranty) {
        lines.push(`   Warranty: ${proposal.terms.warranty}`);
      }
      if (proposal.terms.validity) {
        lines.push(`   Validity: ${proposal.terms.validity}`);
      }

      if (proposal.extractedData?.summary) {
        lines.push(`   Summary: ${proposal.extractedData.summary}`);
      }
    });

    lines.push('');
    lines.push('Rankings:');
    lines.push(`  By Price (lowest first): ${comparison.rankings.byPrice.join(', ')}`);
    lines.push(`  By Completeness (highest first): ${comparison.rankings.byCompleteness.join(', ')}`);
    lines.push(`  By Overall Score (highest first): ${comparison.rankings.byOverallScore.join(', ')}`);

    return lines.join('\n');
  }

  /**
   * Generate recommendation for an RFP
   */
  async generateRecommendation(rfpId: string): Promise<ProposalRecommendation> {
    // Get comparison data
    const comparison = await this.comparisonService.compareProposals(rfpId);

    if (comparison.totalProposals === 0) {
      return {
        recommendationReason: 'No proposals have been submitted for this RFP yet.',
        summary: 'No proposals available for comparison.',
        keyFindings: ['No proposals have been received for this RFP.'],
        strengths: [],
        weaknesses: [],
        considerations: ['Wait for proposals to be submitted before generating recommendations.'],
        nextSteps: ['Monitor for incoming proposals.', 'Send reminders to vendors if needed.'],
      };
    }

    // Format comparison data for AI
    const comparisonText = this.formatComparisonDataForAI(comparison);

    // Generate user prompt
    const userPrompt = `Analyze the following proposal comparison data and provide a comprehensive recommendation:

${comparisonText}

Please provide a detailed analysis and recommendation based on this comparison data. Consider all factors including price, completeness, terms, and overall value.`;

    try {
      // Get AI response
      const systemPrompt = this.getSystemPrompt();
      const aiResponse = await this.aiService.generateCompletion(userPrompt, systemPrompt);

      // Parse AI response
      let parsedResponse: any;
      try {
        // Clean the response - remove markdown code blocks if present
        let cleanedResponse = aiResponse.trim();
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
        // If parsing fails, create a fallback recommendation
        console.warn('Failed to parse AI response, using fallback recommendation:', parseError);
        return this.generateFallbackRecommendation(comparison);
      }

      // Validate and format response
      const recommendation: ProposalRecommendation = {
        recommendedProposalId: parsedResponse.recommendedProposalId || null,
        recommendedVendorName: parsedResponse.recommendedVendorName || null,
        recommendationReason: parsedResponse.recommendationReason || 'Analysis completed.',
        summary: parsedResponse.summary || 'Recommendation generated based on proposal comparison.',
        keyFindings: Array.isArray(parsedResponse.keyFindings) ? parsedResponse.keyFindings : [],
        strengths: Array.isArray(parsedResponse.strengths) ? parsedResponse.strengths : [],
        weaknesses: Array.isArray(parsedResponse.weaknesses) ? parsedResponse.weaknesses : [],
        considerations: Array.isArray(parsedResponse.considerations) ? parsedResponse.considerations : [],
        nextSteps: Array.isArray(parsedResponse.nextSteps) ? parsedResponse.nextSteps : [],
      };

      return recommendation;
    } catch (error) {
      console.error('Error generating AI recommendation:', error);
      // Return fallback recommendation if AI fails
      return this.generateFallbackRecommendation(comparison);
    }
  }

  /**
   * Generate fallback recommendation when AI fails
   */
  private generateFallbackRecommendation(
    comparison: ProposalComparisonResult
  ): ProposalRecommendation {
    const topProposal = comparison.proposals.find(
      (p) => p.proposalId === comparison.rankings.byOverallScore[0]
    );

    const keyFindings: string[] = [];
    const strengths: ProposalRecommendation['strengths'] = [];
    const weaknesses: ProposalRecommendation['weaknesses'] = [];
    const considerations: string[] = [];

    // Add findings
    if (comparison.summary.lowestPrice !== null) {
      const lowestProposal = comparison.proposals.find(
        (p) => p.pricing.numericPrice === comparison.summary.lowestPrice
      );
      if (lowestProposal && comparison.summary.lowestPrice !== null && comparison.summary.lowestPrice !== undefined) {
        keyFindings.push(
          `Lowest price: ${lowestProposal.vendorCompany} at ${comparison.summary.lowestPrice.toFixed(2)}`
        );
      }
    }

    keyFindings.push(
      `Average completeness: ${comparison.summary.averageCompleteness.toFixed(1)}%`
    );
    keyFindings.push(
      `${comparison.summary.proposalsWithPricing} out of ${comparison.totalProposals} proposals include pricing`
    );

    // Add strengths and weaknesses for each proposal
    comparison.proposals.forEach((proposal) => {
      const proposalStrengths: string[] = [];
      const proposalWeaknesses: string[] = [];

      if (proposal.scores.priceScore !== undefined && proposal.scores.priceScore > 70) {
        proposalStrengths.push('Competitive pricing');
      } else if (proposal.scores.priceScore !== undefined && proposal.scores.priceScore < 30) {
        proposalWeaknesses.push('Higher pricing compared to competitors');
      }

      if (proposal.completeness.completenessScore > 70) {
        proposalStrengths.push('Comprehensive proposal');
      } else if (proposal.completeness.completenessScore < 40) {
        proposalWeaknesses.push('Incomplete proposal information');
      }

      if (proposal.terms.hasTerms) {
        proposalStrengths.push('Clear terms and conditions');
      } else {
        proposalWeaknesses.push('Missing terms and conditions');
      }

      if (proposalStrengths.length > 0) {
        strengths.push({
          proposalId: proposal.proposalId,
          vendorName: proposal.vendorCompany,
          strengths: proposalStrengths,
        });
      }

      if (proposalWeaknesses.length > 0) {
        weaknesses.push({
          proposalId: proposal.proposalId,
          vendorName: proposal.vendorCompany,
          weaknesses: proposalWeaknesses,
        });
      }
    });

    considerations.push('Review all proposals thoroughly before making a decision');
    considerations.push('Consider both price and value when evaluating proposals');
    considerations.push('Verify vendor capabilities and references');

    const recommendationReason = topProposal
      ? `Based on overall scoring, ${topProposal.vendorCompany} has the highest overall score (${topProposal.scores.overallScore?.toFixed(1)}/100), considering price, terms, and completeness. However, please review all proposals carefully before making a final decision.`
      : 'Unable to determine a clear recommendation. Please review all proposals manually.';

    return {
      recommendedProposalId: topProposal?.proposalId || null,
      recommendedVendorName: topProposal?.vendorCompany || null,
      recommendationReason,
      summary: `Analyzed ${comparison.totalProposals} proposals. ${topProposal ? `Top recommendation: ${topProposal.vendorCompany}` : 'No clear recommendation available.'}`,
      keyFindings,
      strengths,
      weaknesses,
      considerations,
      nextSteps: [
        'Review detailed proposal documents',
        'Contact vendors for clarifications if needed',
        'Schedule vendor presentations if applicable',
        'Make final decision based on comprehensive evaluation',
      ],
    };
  }
}

