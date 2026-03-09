const Order   = require('../models/commande');
const Product = require('../models/product');

// ─── GET /api/orders ──────────────────────────────────────────────────────────
const getOrders = async (req, res) => {
  try {
    const {
      status,
      page  = 1,
      limit = 20,
      sort  = 'createdAt',
      order = 'desc',
      search,
    } = req.query;

    const filter = {};
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { customerName:  { $regex: search, $options: 'i' } },
        { customerEmail: { $regex: search, $options: 'i' } },
        { phone:         { $regex: search, $options: 'i' } },
      ];
    }

    const skip      = (Number(page) - 1) * Number(limit);
    const sortOrder = order === 'asc' ? 1 : -1;

    const [total, orders] = await Promise.all([
      Order.countDocuments(filter),
      Order.find(filter)
        .populate('items.product', 'name price coverImage icon')
        .sort({ [sort]: sortOrder })
        .skip(skip)
        .limit(Number(limit)),
    ]);

    res.json({
      data: orders,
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

// ─── GET /api/orders/:id ──────────────────────────────────────────────────────
const getOrderById = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('items.product', 'name price coverImage icon colors');

    if (!order) return res.status(404).json({ message: 'Order not found' });

    res.json({ data: order });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── POST /api/orders ─────────────────────────────────────────────────────────
const createOrder = async (req, res) => {
  try {
    const { customerName, customerEmail, phone, address, items, shipping = 0, notes } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ message: 'Order must contain at least one item' });
    }

    // Fetch all products at once to get real prices + names
    const productIds = items.map(i => i.product);
    const products   = await Product.find({ _id: { $in: productIds } });

    // Build enriched items with price snapshot
    const enrichedItems = [];
    for (const item of items) {
      const product = products.find(p => p._id.toString() === item.product.toString());

      if (!product) {
        return res.status(404).json({
          message: `Product not found: ${item.product}`,
        });
      }

      if (item.quantity < 1) {
        return res.status(400).json({ message: 'Quantity must be at least 1' });
      }

      enrichedItems.push({
        product:  product._id,
        quantity: item.quantity,
        price:    product.price,
        name:     product.name,
      });
    }

    // Compute totals
    const subtotal = enrichedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const total    = subtotal + Number(shipping);

    const order = await Order.create({
      customerName,
      customerEmail,
      phone,
      address,
      items: enrichedItems,
      subtotal,
      shipping: Number(shipping),
      total,
      notes,
    });

    await order.populate('items.product', 'name price coverImage icon');

    res.status(201).json({ data: order });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation error', error: err.message });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── PUT /api/orders/:id ──────────────────────────────────────────────────────
const updateOrder = async (req, res) => {
  try {
    const { customerName, customerEmail, phone, address, items, shipping, notes } = req.body;

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    // Update scalar fields if provided
    if (customerName)  order.customerName  = customerName;
    if (customerEmail) order.customerEmail = customerEmail;
    if (phone)         order.phone         = phone;
    if (address)       order.address       = address;
    if (notes !== undefined) order.notes   = notes;

    // Re-process items if provided
    if (items && items.length > 0) {
      const productIds = items.map(i => i.product);
      const products   = await Product.find({ _id: { $in: productIds } });

      const enrichedItems = [];
      for (const item of items) {
        const product = products.find(p => p._id.toString() === item.product.toString());
        if (!product) {
          return res.status(404).json({ message: `Product not found: ${item.product}` });
        }
        enrichedItems.push({
          product:  product._id,
          quantity: item.quantity,
          price:    product.price,
          name:     product.name,
        });
      }

      order.items    = enrichedItems;
      order.subtotal = enrichedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      order.shipping = shipping !== undefined ? Number(shipping) : order.shipping;
      order.total    = order.subtotal + order.shipping;
    } else if (shipping !== undefined) {
      order.shipping = Number(shipping);
      order.total    = order.subtotal + order.shipping;
    }

    await order.save();
    await order.populate('items.product', 'name price coverImage icon');

    res.json({ data: order });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation error', error: err.message });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── PATCH /api/orders/:id/status ─────────────────────────────────────────────
const updateStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const allowed = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: `Invalid status. Allowed: ${allowed.join(', ')}` });
    }

    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    ).populate('items.product', 'name price coverImage icon');

    if (!order) return res.status(404).json({ message: 'Order not found' });

    res.json({ data: order });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── DELETE /api/orders/:id ───────────────────────────────────────────────────
const deleteOrder = async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    res.json({ message: 'Order deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

// ─── GET /api/orders/stats ────────────────────────────────────────────────────
const getOrderStats = async (_req, res) => {
  try {
    const [statusStats, revenueStats] = await Promise.all([

      // Count per status
      Order.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $project: { status: '$_id', count: 1, _id: 0 } },
      ]),

      // Revenue and order count per month (last 6 months)
      Order.aggregate([
        {
          $match: {
            status:    { $ne: 'cancelled' },
            createdAt: {
              $gte: new Date(new Date().setMonth(new Date().getMonth() - 6)),
            },
          },
        },
        {
          $group: {
            _id:      { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
            revenue:  { $sum: '$total' },
            orders:   { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]),
    ]);

    const totalRevenue = await Order.aggregate([
      { $match: { status: { $ne: 'cancelled' } } },
      { $group: { _id: null, total: { $sum: '$total' } } },
    ]);

    res.json({
      data: {
        byStatus:     statusStats,
        byMonth:      revenueStats,
        totalRevenue: totalRevenue[0]?.total || 0,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

module.exports = {
  getOrders,
  getOrderById,
  createOrder,
  updateOrder,
  updateStatus,
  deleteOrder,
  getOrderStats,
};