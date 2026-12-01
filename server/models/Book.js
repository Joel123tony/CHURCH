import mongoose from "mongoose";

const bookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    date: {
      type: String,
      default: "",
    },
    author: {
      type: String,
      default: "",
    },
    pdfUrl: {
      type: String,
      required: true,
    },
    coverImageUrl: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      default: "Pamphlet"
    },

    pdf_public_id: {
      type: String,
      required: true,
    },
    pdfOriginalUrl: {
      type: String,
      default: null,
    },
    pdfOriginalKey: {
      type: String,
      default: null,
    },
    pdfOptimizedUrl: {
      type: String,
      default: null,
    },
    pdfOptimizedKey: {
      type: String,
      default: null,
    },
    cover_public_id: {
      type: String,
      required: true,
    },
    coverOriginalUrl: {
      type: String,
      default: null,
    },
    coverOriginalKey: {
      type: String,
      default: null,
    },
    coverOptimizedUrl: {
      type: String,
      default: null,
    },
    coverOptimizedKey: {
      type: String,
      default: null,
    }
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("Book", bookSchema);
