import { admin } from '../middleware/access';
import { Router } from 'express';
import {
  checkEmails,
  matchEmail, reconcileDelivery,
  emailWebhook,
  uploadEmail,
  getReceivedEmails,
  getReceivedEmailById,
} from '../controllers/emailController';

const router = Router();

// Check emails manually (IMAP polling)
router.get('/check', admin, checkEmails);
router.post('/check', admin, checkEmails);

// Webhook endpoint for email services
router.post('/webhook', admin, emailWebhook);

// Manual email upload (for testing)
router.post('/upload', admin, uploadEmail);

// Get received emails
router.get('/received', getReceivedEmails);

// Get specific received email by ID
router.get('/received/:id', getReceivedEmailById);

router.post("/received/:id/match", matchEmail);
router.post("/dispatch/:id/reconcile", admin, reconcileDelivery);

export default router;

