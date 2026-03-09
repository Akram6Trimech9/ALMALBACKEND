const router           = require('express').Router();
const uploadCollectionMiddleware = require('../middlewares/uploadCollection');
const {
  getCollections,
  getCollectionById,
  getCollectionByTag,
  getCollectionWithProducts,
  getCollectionStats,
  createCollection,
  updateCollection,
  deleteCollection,
} = require('../controller/collectionController');
const { protect, restrictTo } = require('../middlewares/auth');


// ── Static routes BEFORE /:id ─────────────────────────────────────────────────
router.get('/stats',            getCollectionStats);
router.get('/tag/:tag',         getCollectionByTag);

// ── CRUD ──────────────────────────────────────────────────────────────────────
router.get('/',              getCollections);
router.get('/:id',           getCollectionById);
router.get('/:id/products',  getCollectionWithProducts);
router.use(protect, restrictTo('admin', 'superadmin'));
 router.post('/', uploadCollectionMiddleware, createCollection);
router.put('/:id', uploadCollectionMiddleware, updateCollection);
router.delete('/:id',        deleteCollection);

module.exports = router;