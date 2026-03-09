const fs         = require('fs');
const path       = require('path');
const Collection = require('../models/collection');
const Product    = require('../models/product');

const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads', 'collections');

// ─── Helpers ──────────────────────────────────────────────────────────────────
const toUrl = (filename) => `/uploads/collections/${filename}`;

const removeFile = (filename) => {
  if (!filename) return;
  const filePath = path.join(UPLOAD_DIR, filename);
  fs.unlink(filePath, err => {
    if (err && err.code !== 'ENOENT') console.error('Failed to delete file:', err.message);
  });
};

// ─── GET /api/collections ─────────────────────────────────────────────────────
const getCollections = async (_req, res) => {
  try {
    const collections = await Collection.find()
      .populate('products')
      .sort({ createdAt: -1 });
    res.json({ data: collections });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── GET /api/collections/stats ───────────────────────────────────────────────
const getCollectionStats = async (_req, res) => {
  try {
    const stats = await Product.aggregate([
      {
        $group: {
          _id:          '$category',
          productCount: { $sum: 1 },
          avgPrice:     { $avg: '$price' },
          minPrice:     { $min: '$price' },
          maxPrice:     { $max: '$price' },
        },
      },
      {
        $lookup: {
          from:         'collections',
          localField:   '_id',
          foreignField: '_id',
          as:           'collection',
        },
      },
      { $unwind: '$collection' },
      {
        $project: {
          _id:          0,
          collection:   { id: '$_id', name: '$collection.name', tag: '$collection.tag' },
          productCount: 1,
          avgPrice:     { $round: ['$avgPrice', 2] },
          minPrice:     1,
          maxPrice:     1,
        },
      },
    ]);

    res.json({ data: stats });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── GET /api/collections/tag/:tag ───────────────────────────────────────────
const getCollectionByTag = async (req, res) => {
  try {
    const collection = await Collection.findOne({ tag: req.params.tag.toLowerCase() })
      .populate('products');
    if (!collection) return res.status(404).json({ message: 'Collection not found' });
    res.json({ data: collection });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── GET /api/collections/:id ─────────────────────────────────────────────────
const getCollectionById = async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id).populate('products');
    if (!collection) return res.status(404).json({ message: 'Collection not found' });
    res.json({ data: collection });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── GET /api/collections/:id/products ───────────────────────────────────────
const getCollectionWithProducts = async (req, res) => {
  try {
    const {
      page  = 1,
      limit = 20,
      badge,
      sort  = 'createdAt',
      order = 'desc',
    } = req.query;

    const collection = await Collection.findById(req.params.id);
    if (!collection) return res.status(404).json({ message: 'Collection not found' });

    const filter = { category: req.params.id };
    if (badge) filter.badge = badge;

    const skip      = (Number(page) - 1) * Number(limit);
    const sortOrder = order === 'asc' ? 1 : -1;

    const [total, products] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter)
        .sort({ [sort]: sortOrder })
        .skip(skip)
        .limit(Number(limit)),
    ]);

    res.json({
      data: { ...collection.toJSON(), products },
      meta: {
        total,
        page:  Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── POST /api/collections ────────────────────────────────────────────────────
const createCollection = async (req, res) => {
  try {
    console.log('Received collection data:', req.body);
    if (!req.file) {
      return res.status(400).json({ message: 'bgImage file is required' });
    }

    const bgImage = {
      url:      toUrl(req.file.filename),
      filename: req.file.filename,
    };

    const collection = await Collection.create({ ...req.body, bgImage });
    res.status(201).json({ data: collection });
  } catch (err) {
    // Clean up uploaded file on failure
    if (req.file) removeFile(req.file.filename);

    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation error', error: err.message });
    }
    if (err.code === 11000) {
      return res.status(409).json({ message: 'A collection with this tag already exists' });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── PUT /api/collections/:id ─────────────────────────────────────────────────
const updateCollection = async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id);
    if (!collection) {
      if (req.file) removeFile(req.file.filename);
      return res.status(404).json({ message: 'Collection not found' });
    }

    // Prevent overwriting products array via body
    delete req.body.products;

    // Handle new bgImage upload
    if (req.file) {
      // Delete old image from disk
      removeFile(collection.bgImage?.filename);

      req.body.bgImage = {
        url:      toUrl(req.file.filename),
        filename: req.file.filename,
      };
    }

    const updated = await Collection.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    res.json({ data: updated });
  } catch (err) {
    if (req.file) removeFile(req.file.filename);

    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation error', error: err.message });
    }
    if (err.code === 11000) {
      return res.status(409).json({ message: 'A collection with this tag already exists' });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── DELETE /api/collections/:id ──────────────────────────────────────────────
const deleteCollection = async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id);
    if (!collection) return res.status(404).json({ message: 'Collection not found' });

    // Delete all product images first
    const products = await Product.find({ category: req.params.id });
    products.forEach(p => p.images?.forEach(img => removeFile(img.filename)));

    // Delete all products
    await Product.deleteMany({ category: req.params.id });

    // Delete collection bgImage from disk
    removeFile(collection.bgImage?.filename);

    await collection.deleteOne();

    res.json({ message: 'Collection and its products deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

module.exports = {
  getCollections,
  getCollectionById,
  getCollectionByTag,
  getCollectionWithProducts,
  getCollectionStats,
  createCollection,
  updateCollection,
  deleteCollection,
};