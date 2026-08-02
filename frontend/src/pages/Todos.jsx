import { useEffect, useState } from 'react';
import api from '../api/client';
import DownloadExcelButton from '../components/DownloadExcelButton.jsx';

export default function Todos() {
  const [todos, setTodos] = useState([]);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState('medium');

  async function load() {
    const res = await api.get('/todos');
    setTodos(res.data.todos);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAdd(e) {
    e.preventDefault();
    if (!title.trim()) return;
    await api.post('/todos', { title, due_date: dueDate || null, priority });
    setTitle('');
    setDueDate('');
    load();
  }

  async function toggle(todo) {
    await api.put(`/todos/${todo.id}`, { completed: !todo.completed });
    load();
  }

  async function remove(id) {
    await api.delete(`/todos/${id}`);
    load();
  }

  function buildExportRows() {
    return todos.map((t) => ({
      Title: t.title,
      'Due Date': t.due_date || '',
      Priority: t.priority,
      Completed: t.completed ? 'Yes' : 'No',
      'Created At': t.created_at ? new Date(t.created_at).toLocaleString() : '',
    }));
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-800">Calendar & To-Do</h1>
        <DownloadExcelButton
          getRows={buildExportRows}
          filename="todos"
          sheetName="To-Dos"
          disabled={todos.length === 0}
        />
      </div>

      <form onSubmit={handleAdd} className="mb-6 flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New to-do…"
          className="flex-1 min-w-[180px] rounded border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="rounded border border-slate-300 px-3 py-2 text-sm"
        />
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className="rounded border border-slate-300 px-3 py-2 text-sm">
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
        <button type="submit" className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
          Add
        </button>
      </form>

      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white shadow-sm">
        {todos.length === 0 && <li className="p-4 text-sm text-slate-400">No to-dos yet.</li>}
        {todos.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 p-3">
            <label className="flex flex-1 items-center gap-3">
              <input type="checkbox" checked={!!t.completed} onChange={() => toggle(t)} />
              <span className={t.completed ? 'text-slate-400 line-through' : 'text-slate-800'}>{t.title}</span>
            </label>
            <span className="text-xs text-slate-400">{t.due_date}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                t.priority === 'high' ? 'bg-red-100 text-red-700' : t.priority === 'low' ? 'bg-slate-100 text-slate-600' : 'bg-amber-100 text-amber-700'
              }`}
            >
              {t.priority}
            </span>
            <button onClick={() => remove(t.id)} className="text-xs text-red-500 hover:underline">
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
