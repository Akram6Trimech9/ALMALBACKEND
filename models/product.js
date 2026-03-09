const { Schema, model } = require('mongoose');

const ProductSchema = new Schema(
  {
    name: {
      type:     String,
      required: [true, 'Product name is required'],
      trim:     true,
    },
    category: {
      type:     Schema.Types.ObjectId,
      ref:      'Collection',
      required: true,
    },
    price: {
      type:     Number,
      required: [true, 'Price is required'],
      min:      [0, 'Price must be a positive number'],
    },
    oldPrice: {
      type: Number,
      min:  [0, 'Old price must be a positive number'],
    },
    badge: {
      type: String,
      enum: {
        values:  ['new', 'sale', 'exclusive'],
        message: 'Badge must be one of: new, sale, exclusive',
      },
    },
    badgeText: { type: String, trim: true },
    bgClass:   { type: String, required: true, trim: true },
    icon:      { type: String, required: true, trim: true },
    colors: {
      type:     [String],
      required: true,
      validate: {
        validator: arr => arr.length > 0,
        message:   'At least one color is required',
      },
    },
    delayClass: { type: String, trim: true },

    // ── Images ─────────────────────────────────────────────────────────────
    images: [
      {
        url:      { type: String, required: true },   // served path e.g. /uploads/products/abc.webp
        filename: { type: String, required: true },   // filename on disk
        isPrimary:{ type: Boolean, default: false },  // first image = cover
        alt:      { type: String, default: '' },
      },
    ],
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

// Virtual: easy access to the primary/cover image
ProductSchema.virtual('coverImage').get(function () {
  if (!this.images?.length) return null;
  return this.images.find(img => img.isPrimary)?.url ?? this.images[0].url;
});

ProductSchema.index({ category: 1 });
ProductSchema.index({ price: 1 });
ProductSchema.index({ badge: 1 });
ProductSchema.index({ name: 'text' });

module.exports = model('Product', ProductSchema);