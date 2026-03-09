const router = require('express').Router();
const { protect, restrictTo } = require('../middlewares/auth');
const {
  getOrders,
  getOrderById,
  createOrder,
  updateOrder,
  updateStatus,
  deleteOrder,
  getOrderStats,
} = require('../controller/orderController');

// ── Public ────────────────────────────────────────────────────────────────────
// Customers can place orders without being logged in
router.post('/', createOrder);

// ── Protected — admin only ────────────────────────────────────────────────────
router.use(protect, restrictTo('admin', 'superadmin'));

router.get('/stats',         getOrderStats);
router.get('/',              getOrders);
router.get('/:id',           getOrderById);
router.put('/:id',           updateOrder);
router.patch('/:id/status',  updateStatus);
router.delete('/:id',        deleteOrder);

module.exports = router;