const { Schema, model } = require('mongoose');

const OrderItemSchema = new Schema(
  {
    product: {
      type:     Schema.Types.ObjectId,
      ref:      'Product',
      required: [true, 'Product is required'],
    },
    quantity: {
      type:     Number,
      required: [true, 'Quantity is required'],
      min:      [1, 'Quantity must be at least 1'],
    },
    price: {
      type:   Number,
      default: 0,   // snapshot of product price at order time
    },
    name: {
      type:   String,
      default: '',  // snapshot of product name at order time
    },
  },
  { _id: true }
);

const OrderSchema = new Schema(
  {
    // ── Customer info ──────────────────────────────────────────────────────
    customerName: {
      type:     String,
      required: [true, 'Customer name is required'],
      trim:     true,
    },
    customerEmail: {
      type:  String,
      trim:  true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email format'],
    },
    phone: {
      type:  String,
      trim:  true,
    },
    address: {
      street:  { type: String, trim: true },
      city:    { type: String, trim: true },
      zip:     { type: String, trim: true },
      country: { type: String, trim: true, default: 'Tunisie' },
    },

    // ── Items ──────────────────────────────────────────────────────────────
    items: {
      type:     [OrderItemSchema],
      required: true,
      validate: {
        validator: (arr) => arr.length > 0,
        message:   'Order must contain at least one item',
      },
    },

    // ── Financials ─────────────────────────────────────────────────────────
    subtotal: { type: Number, default: 0 },
    shipping: { type: Number, default: 0 },
    total:    { type: Number, default: 0 },

    // ── Status ─────────────────────────────────────────────────────────────
    status: {
      type:    String,
      enum:    ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'],
      default: 'pending',
    },

    // ── Notes ──────────────────────────────────────────────────────────────
    notes: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Indexes
OrderSchema.index({ status: 1 });
OrderSchema.index({ createdAt: -1 });
OrderSchema.index({ customerEmail: 1 });
OrderSchema.index({ 'items.product': 1 });

module.exports = model('Order', OrderSchema);