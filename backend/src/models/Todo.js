const mongoose = require('mongoose');

const todoSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    dueDate: { type: String, default: null },
    priority: { type: String, default: 'medium' }, // low | medium | high
    completed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

todoSchema.set('toJSON', {
  transform: (_doc, ret) => ({
    id: ret._id.toString(),
    title: ret.title,
    due_date: ret.dueDate,
    priority: ret.priority,
    completed: ret.completed,
    created_at: ret.createdAt,
  }),
});

module.exports = mongoose.model('Todo', todoSchema);
