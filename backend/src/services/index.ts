// Service layer exports
export { AIService, type AIProvider, type AIConfig } from './aiService';
export { RFPGenerationService, type GenerateRFPRequest, type GenerateRFPResponse, type RFPExtractionResult } from './rfpGenerationService';
export { EmailService, type EmailConfig, type SendRFPEmailOptions } from './emailService';
export { ComparisonService, type ProposalComparisonData, type ProposalComparisonResult } from './comparisonService';
export { RecommendationService, type ProposalRecommendation } from './recommendationService';

