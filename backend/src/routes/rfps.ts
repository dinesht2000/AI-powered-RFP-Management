import { decisions } from '../controllers/decisionController';
import { buyer } from '../middleware/access';
import { Router } from 'express';
import {
  createRFPFromNaturalLanguage,
  createRFP,
  getAllRFPs,
  getRFPById,
  updateRFP,
  deleteRFP,
  associateVendors,
  getRFPVendors,
  removeVendorFromRFP,
  sendRFP,
  compareProposals,
  getRecommendation,
} from '../controllers/rfpController';
import { getProposalsByRFP } from '../controllers/proposalController';

const router = Router();

// Generate RFP from natural language
router.post('/create', createRFPFromNaturalLanguage);

// Traditional CRUD operations
router.post('/', createRFP);
router.get('/', getAllRFPs);

// Proposal routes (must be before /:id route to avoid conflicts)
router.get('/:rfpId/proposals', getProposalsByRFP);
router.get('/:id/proposals/comparison', compareProposals);

// Vendor association routes (must be before /:id route)
router.post('/:id/vendors', associateVendors);
router.get('/:id/vendors', getRFPVendors);
router.delete('/:id/vendors/:vendorId', removeVendorFromRFP);

// Email sending route (must be before /:id route)
router.post('/:id/send', sendRFP);

// Proposal comparison and recommendation routes (must be before /:id route)
router.get('/:id/decisions', decisions);
router.post('/:id/decisions', buyer, decisions);
router.get('/:id/compare', compareProposals);
router.get('/:id/recommendation', buyer, getRecommendation);

// CRUD operations for specific RFP (must be last to catch remaining /:id routes)
router.get('/:id', getRFPById);
router.put('/:id', updateRFP);
router.delete('/:id', deleteRFP);

export default router;

