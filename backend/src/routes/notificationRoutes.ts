import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth.js';
import { notificationService } from '../services/notificationService.js';
import { getParam } from '../utils/params.js';

const router = Router();

router.use(authenticate);

router.get('/my', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) return;
    const result = await notificationService.listUserNotifications(req.user.id);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/read', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) return;
    const updated = await notificationService.markAsRead(getParam(req.params.id), req.user.id);
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

router.post('/read-all', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) return;
    const result = await notificationService.markAllAsRead(req.user.id);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

export default router;
