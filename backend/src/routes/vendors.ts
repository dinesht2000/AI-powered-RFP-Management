import { Router } from 'express';
import {
  getAllVendors,
  getVendorById,
  createVendor,
  updateVendor,
  deleteVendor,
  sendRFPToVendors,
  getVendorEmailLogs,
} from '../controllers/vendorController';

const router = Router();

// Send RFP to vendors (must be before /:id route)
router.post('/send-rfp', sendRFPToVendors);

// Email logs routes (must be before /:id route)
router.get('/email-logs', getVendorEmailLogs);
router.get('/:id/email-logs', getVendorEmailLogs);

// CRUD operations for vendors
router.get('/', getAllVendors);
router.get('/:id', getVendorById);
router.post('/', createVendor);
router.put('/:id', updateVendor);
router.delete('/:id', deleteVendor);

export default router;

