const { Schema, model } = require('mongoose');

const CollectionSchema = new Schema(
  {
    tag: {
      type:      String,
      required:  [true, 'Tag is required'],
      trim:      true,
       lowercase: true,
    },
    name: {
      type:     String,
      required: [true, 'Collection name is required'],
      trim:     true,
    },
    bgClass: {
      type:     String,
      required: [true, 'Background class is required'],
      trim:     true,
    },
    delayClass: {
      type:     String,
      required: [true, 'Delay class is required'],
      trim:     true,
    },
    bgImage: {
      url:      { type: String, default: '' },
      filename: { type: String, default: '' },
    },
    products: [
      {
        type: Schema.Types.ObjectId,
        ref:  'Product',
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

CollectionSchema.index({ name: 'text' });


module.exports = model('Collection', CollectionSchema);