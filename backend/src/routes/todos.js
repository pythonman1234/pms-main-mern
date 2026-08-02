const express = require('express');
const mongoose = require('mongoose');
const Todo = require('../models/Todo');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const todos = await Todo.find({ userId: req.session.userId }).sort({ completed: 1, dueDate: 1 });
  res.json({ todos: todos.map((t) => t.toJSON()) });
});

router.post('/', requireAuth, async (req, res) => {
  const { title, due_date, priority } = req.body;
  if (!title) return res.status(400).json({ error: 'title is required.' });
  const todo = await Todo.create({
    userId: req.session.userId,
    title,
    dueDate: due_date || null,
    priority: priority || 'medium',
  });
  res.status(201).json({ todo: todo.toJSON() });
});

router.put('/:id', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Todo not found.' });
  const todo = await Todo.findOne({ _id: req.params.id, userId: req.session.userId });
  if (!todo) return res.status(404).json({ error: 'Todo not found.' });

  const { title, due_date, priority, completed } = req.body;
  if (title !== undefined) todo.title = title;
  if (due_date !== undefined) todo.dueDate = due_date;
  if (priority !== undefined) todo.priority = priority;
  if (completed !== undefined) todo.completed = !!completed;
  await todo.save();

  res.json({ todo: todo.toJSON() });
});

router.delete('/:id', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Todo not found.' });
  const todo = await Todo.findOneAndDelete({ _id: req.params.id, userId: req.session.userId });
  if (!todo) return res.status(404).json({ error: 'Todo not found.' });
  res.json({ ok: true });
});

module.exports = router;
