import mongoose from "mongoose";

const ticketSchema = new mongoose.Schema({
  title: String,
  description: String,
  status: { type: String, default: "TODO" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  priority: String,
  deadline: Date,
  helpfulNotes: String,
  relatedSkills: [String],
  resolution: String,
  resolvedAt: Date,
  createdAt: { type: Date, default: Date.now },
});

ticketSchema.index({ assignedTo: 1, status: 1 });

export default mongoose.model("Ticket", ticketSchema);
