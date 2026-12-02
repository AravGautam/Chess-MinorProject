const express = require('express');
const router = express.Router();
const { protectAdmin } = require('../middleware/adminAuth');
const { adminPinLimiter } = require('../middleware/adminPinLimiter');
const {
  verifyPin,
  changePin,
  getOverview,
  toggleSuspendUser,
  deleteUser,
  forceEndGame
} = require('../controllers/adminController');

router.post('/verify-pin', adminPinLimiter, verifyPin);

router.use(protectAdmin);

router.get('/overview', getOverview);
router.post('/change-pin', adminPinLimiter, changePin);
router.patch('/users/:id/suspend', toggleSuspendUser);
router.delete('/users/:id', deleteUser);
router.post('/games/:id/force-end', forceEndGame);

module.exports = router;
