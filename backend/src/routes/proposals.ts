import { Router } from 'express';
import {
  parseProposal,
  parseProposalFromEmailLog,
  createProposal,
  getAllProposals,
  getProposalById,
  updateProposal,
  deleteProposal,
  getProposalsByRFP,
  getProposalsByVendor,
} from '../controllers/proposalController';

const router = Router();

// Parse proposal endpoints
router.post('/parse', parseProposal);
router.post('/parse/email/:emailLogId', parseProposalFromEmailLog);

// Traditional CRUD operations
router.post('/', createProposal);
router.get('/', getAllProposals);
router.get('/rfp/:rfpId', getProposalsByRFP);
router.get('/vendor/:vendorId', getProposalsByVendor);
router.get('/:id', getProposalById);
router.put('/:id', updateProposal);
router.delete('/:id', deleteProposal);

export default router;

