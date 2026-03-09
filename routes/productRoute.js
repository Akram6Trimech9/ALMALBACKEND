const router = require('express').Router();
const {
  getProducts,
  searchProducts,
  getProductsByCollection,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getFeaturedProducts,
  getOnSaleProducts,
} = require('../controller/productController');
const { protect, restrictTo } = require('../middlewares/auth');

const { uploadImages } = require('../middlewares/upload');

// ── Static routes BEFORE /:id ────────────────────────────────────────────────
router.get('/search',               searchProducts);
router.get('/featured',             getFeaturedProducts);
router.get('/on-sale',              getOnSaleProducts);
router.get('/collection/:collectionId', getProductsByCollection);

// ── CRUD ─────────────────────────────────────────────────────────────────────
router.get('/',    getProducts);
router.get('/:id', getProductById);
router.use(protect, restrictTo('admin', 'superadmin'));
router.post('/',    uploadImages('images'), createProduct);

 router.put('/:id', updateProduct);
router.delete('/:id', deleteProduct);

module.exports = router;