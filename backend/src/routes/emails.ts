import { Router } from 'express';
import {
  checkEmails,
  emailWebhook,
  uploadEmail,
  getReceivedEmails,
  getReceivedEmailById,
} from '../controllers/emailController';

const router = Router();

// Check emails manually (IMAP polling)
router.get('/check', checkEmails);
router.post('/check', checkEmails);

// Webhook endpoint for email services
router.post('/webhook', emailWebhook);

// Manual email upload (for testing)
router.post('/upload', uploadEmail);

// Get received emails
router.get('/received', getReceivedEmails);

// Get specific received email by ID
router.get('/received/:id', getReceivedEmailById);

export default router;

