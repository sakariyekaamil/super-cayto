import { Router } from 'express';
import { Role } from '@prisma/client';
import * as ctrl from '../controllers/backupController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate, authorize(Role.ADMIN));
router.get('/summary', ctrl.getBackupSummary);
router.get('/export', ctrl.exportBackup);
router.post('/restore', ctrl.restoreBackup);

export default router;
