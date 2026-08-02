import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [mockToken, setMockToken] = useState('');
  const [error, setError] = useState('');

  async function handleRequest(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setMessage(res.data.message);
      // MOCK ONLY: a real app emails this token instead of returning it.
      if (res.data.mockResetToken) setMockToken(res.data.mockResetToken);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong.');
    }
  }

  async function handleReset(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await api.post('/auth/reset-password', { token, newPassword });
      setMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong.');
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100">
      <div className="w-full max-w-sm rounded-xl bg-white p-8 shadow">
        <h1 className="mb-1 text-2xl font-semibold text-slate-800">Reset password</h1>
        <p className="mb-6 text-sm text-slate-500">
          This is a mocked flow for local development — the reset token is shown directly
          instead of being emailed.
        </p>

        {message && <div className="mb-4 rounded bg-green-50 px-3 py-2 text-sm text-green-700">{message}</div>}
        {error && <div className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        {mockToken && (
          <div className="mb-4 break-all rounded bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Mock reset token: <strong>{mockToken}</strong>
          </div>
        )}

        <form onSubmit={handleRequest} className="mb-6 border-b border-slate-200 pb-6">
          <label className="mb-1 block text-sm font-medium text-slate-700">Your email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mb-3 w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <button type="submit" className="w-full rounded bg-slate-700 py-2 text-sm font-medium text-white hover:bg-slate-800">
            Send reset token
          </button>
        </form>

        <form onSubmit={handleReset}>
          <label className="mb-1 block text-sm font-medium text-slate-700">Reset token</label>
          <input
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="mb-3 w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <label className="mb-1 block text-sm font-medium text-slate-700">New password</label>
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mb-4 w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <button type="submit" className="w-full rounded bg-brand-600 py-2 text-sm font-medium text-white hover:bg-brand-700">
            Reset password
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-500">
          <Link to="/login" className="text-brand-600 hover:underline">
            Back to login
          </Link>
        </p>
      </div>
    </div>
  );
}
