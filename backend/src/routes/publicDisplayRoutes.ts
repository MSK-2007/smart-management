import { Router } from 'express';
import { publicDisplayController } from '../controllers/publicDisplayController.js';

const router = Router();

// Public TV display route - NO authentication required, strictly sanitized Non-PII data
router.get('/:branchId', publicDisplayController.getDisplayData);

export default router;
