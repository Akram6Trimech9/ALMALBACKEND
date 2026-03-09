const fs         = require('fs');
const path       = require('path');
const Product    = require('../models/product');
const Collection = require('../models/collection');

const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads', 'products');

// ─── Helpers ──────────────────────────────────────────────────────────────────

const toUrl      = (filename) => `/uploads/products/${filename}`;

const removeFile = (filename) => {
  if (!filename) return;
  const filePath = path.join(UPLOAD_DIR, filename);
  fs.unlink(filePath, (err) => {
    if (err && err.code !== 'ENOENT') {
      console.error(`Failed to delete file ${filename}:`, err.message);
    }
  });
};

const removeFiles = (files = []) => files.forEach(f => removeFile(f.filename));

// ─── GET /api/products ────────────────────────────────────────────────────────
const getProducts = async (req, res) => {
  try {
    const {
      category, badge, minPrice, maxPrice,
      search, colors,
      page = 1, limit = 20,
      sort = 'createdAt', order = 'desc',
    } = req.query;

    const filter = {};

    if (category) filter.category = category;
    if (badge)    filter.badge    = badge;
    if (search)   filter.$text    = { $search: search };

    if (minPrice || maxPrice) {
      filter.price = {
        ...(minPrice ? { $gte: Number(minPrice) } : {}),
        ...(maxPrice ? { $lte: Number(maxPrice) } : {}),
      };
    }

    if (colors) {
      filter.colors = { $in: colors.split(',').map(c => c.trim()) };
    }

    const skip      = (Number(page) - 1) * Number(limit);
    const sortOrder = order === 'asc' ? 1 : -1;
    const sortObj   = search
      ? { score: { $meta: 'textScore' } }
      : { [sort]: sortOrder };

    const [total, items] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter, search ? { score: { $meta: 'textScore' } } : {})
        .populate('category', 'name tag bgClass')
        .sort(sortObj)
        .skip(skip)
        .limit(Number(limit)),
    ]);

    res.json({
      data: items,
      meta: { total, page: Number(page), limit: Number(limit), pages: Math.ceil(total / Number(limit)) },
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── GET /api/products/search?q= ─────────────────────────────────────────────
const searchProducts = async (req, res) => {
  try {
    const { q, page = 1, limit = 20 } = req.query;
    if (!q?.trim()) return res.status(400).json({ message: 'Query parameter "q" is required' });

    const filter = { $text: { $search: q.trim() } };
    const skip   = (Number(page) - 1) * Number(limit);

    const [total, items] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter, { score: { $meta: 'textScore' } })
        .populate('category', 'name tag')
        .sort({ score: { $meta: 'textScore' } })
        .skip(skip)
        .limit(Number(limit)),
    ]);

    res.json({
      data: items,
      meta: { total, page: Number(page), limit: Number(limit), pages: Math.ceil(total / Number(limit)) },
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── GET /api/products/collection/:collectionId ───────────────────────────────
const getProductsByCollection = async (req, res) => {
  try {
    const { collectionId } = req.params;
    const { badge, minPrice, maxPrice, page = 1, limit = 20, sort = 'createdAt', order = 'desc' } = req.query;

    const collection = await Collection.findById(collectionId);
    if (!collection) return res.status(404).json({ message: 'Collection not found' });

    const filter = { category: collectionId };
    if (badge) filter.badge = badge;
    if (minPrice || maxPrice) {
      filter.price = {
        ...(minPrice ? { $gte: Number(minPrice) } : {}),
        ...(maxPrice ? { $lte: Number(maxPrice) } : {}),
      };
    }

    const skip      = (Number(page) - 1) * Number(limit);
    const sortOrder = order === 'asc' ? 1 : -1;

    const [total, items] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter)
        .sort({ [sort]: sortOrder })
        .skip(skip)
        .limit(Number(limit)),
    ]);

    res.json({
      collection: { id: collection.id, name: collection.name, tag: collection.tag },
      data: items,
      meta: { total, page: Number(page), limit: Number(limit), pages: Math.ceil(total / Number(limit)) },
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── GET /api/products/:id ────────────────────────────────────────────────────
const getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).populate('category', 'name tag bgClass bgImage');
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json({ data: product });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── POST /api/products ───────────────────────────────────────────────────────
const createProduct = async (req, res) => {
  try {
    const { category: categoryId } = req.body;

    const collection = await Collection.findById(categoryId);
    if (!collection) {
      removeFiles(req.files);
      return res.status(404).json({ message: 'Collection not found' });
    }

    const images = (req.files ?? []).map((file, idx) => ({
      url:       toUrl(file.filename),
      filename:  file.filename,
      isPrimary: idx === 0,
      alt:       req.body.alt || req.body.name || '',
    }));

    const product = await Product.create({ ...req.body, images });

    await Collection.findByIdAndUpdate(categoryId, { $addToSet: { products: product._id } });

    res.status(201).json({ data: product });
  } catch (err) {
    removeFiles(req.files);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation error', error: err.message });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── PUT /api/products/:id ────────────────────────────────────────────────────
const updateProduct = async (req, res) => {
  try {
    const existing = await Product.findById(req.params.id);
    if (!existing) {
      removeFiles(req.files);
      return res.status(404).json({ message: 'Product not found' });
    }

    const newCategoryId  = req.body.category;
    const oldCategoryId  = existing.category?.toString();
    const categoryChanged = newCategoryId && newCategoryId !== oldCategoryId;

    if (categoryChanged) {
      const newCollection = await Collection.findById(newCategoryId);
      if (!newCollection) {
        removeFiles(req.files);
        return res.status(404).json({ message: 'New collection not found' });
      }
    }

    // Append new images to existing ones (don't wipe old images on update)
    const newImages = (req.files ?? []).map((file, idx) => ({
      url:       toUrl(file.filename),
      filename:  file.filename,
      isPrimary: existing.images?.length === 0 && idx === 0,
      alt:       req.body.alt || req.body.name || '',
    }));

    const updateData = { ...req.body };
    if (newImages.length > 0) {
      updateData.$push = { images: { $each: newImages } };
      delete updateData.images; // don't overwrite existing images array
    }

    const product = await Product.findByIdAndUpdate(req.params.id, updateData, {
      new: true, runValidators: true,
    });

    if (categoryChanged) {
      await Promise.all([
        Collection.findByIdAndUpdate(oldCategoryId, { $pull:     { products: product._id } }),
        Collection.findByIdAndUpdate(newCategoryId, { $addToSet: { products: product._id } }),
      ]);
    }

    res.json({ data: product });
  } catch (err) {
    removeFiles(req.files);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation error', error: err.message });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── DELETE /api/products/:id ─────────────────────────────────────────────────
const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });

    // Delete all associated image files from disk
    (product.images ?? []).forEach(img => removeFile(img.filename));

    if (product.category) {
      await Collection.findByIdAndUpdate(product.category, { $pull: { products: product._id } });
    }

    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── GET /api/products/featured ──────────────────────────────────────────────
const getFeaturedProducts = async (_req, res) => {
  try {
    const items = await Product.find({ badge: { $in: ['new', 'exclusive'] } })
      .populate('category', 'name tag')
      .sort({ createdAt: -1 })
      .limit(6);
    res.json({ data: items });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── GET /api/products/on-sale ────────────────────────────────────────────────
const getOnSaleProducts = async (_req, res) => {
  try {
    const items = await Product.find({ badge: 'sale', oldPrice: { $exists: true } })
      .populate('category', 'name tag')
      .sort({ createdAt: -1 });
    res.json({ data: items });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

module.exports = {
  getProducts,
  searchProducts,
  getProductsByCollection,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getFeaturedProducts,
  getOnSaleProducts,
};