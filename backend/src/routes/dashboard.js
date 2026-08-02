const express = require('express');
const mongoose = require('mongoose');
const Document = require('../models/Document');
const Todo = require('../models/Todo');
const Device = require('../models/Device');
const BankAccount = require('../models/BankAccount');
const Investment = require('../models/Investment');
const { requireAuth } = require('../middleware/auth');
const { priceInvestment } = require('../services/investmentPricing');

const router = express.Router();

// How many days before a renewal date to start surfacing reminder
// notifications (Feature: Document Renewal Reminder System).
const REMINDER_WINDOW_DAYS = 10;
// How far back to still surface an already-expired document as a reminder,
// so the list doesn't grow forever with ancient expired records.
const OVERDUE_LOOKBACK_DAYS = 90;

function daysBetween(a, b) {
  return Math.ceil((a - b) / (1000 * 60 * 60 * 24));
}

router.get('/summary', requireAuth, async (req, res) => {
  const userId = req.session.userId;
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const in30 = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
  const overdueCutoff = new Date(today.getTime() - OVERDUE_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);

  const docsWithExpiry = await Document.find({
    userId,
    expiryDate: { $ne: null, $ne: '' },
  })
    .select('moduleType docSubtype title expiryDate renewalType')
    .lean();

  // Investments with a reminder date (SIP due date, gold bond maturity,
  // etc.) feed the exact same renewal-reminder pipeline as documents —
  // tagged with module_type 'investment' so the UI can route/label them
  // differently from a document card.
  const investmentsWithReminder = await Investment.find({
    userId,
    reminderDate: { $ne: null, $ne: '' },
  }).lean();

  // expiryDate is stored as free-text (whatever the user confirmed), so we
  // parse defensively rather than relying on a Mongo date range query.
  const parsedDocs = docsWithExpiry.map((d) => ({
    id: d._id.toString(),
    module_type: d.moduleType,
    doc_subtype: d.docSubtype,
    title: d.title,
    expiry_date: d.expiryDate,
    renewal_type: d.renewalType || 'manual',
    source: 'document',
    days_remaining: daysBetween(new Date(d.expiryDate), startOfToday),
    _parsed: new Date(d.expiryDate),
    _valid: !isNaN(new Date(d.expiryDate)),
  }));

  const parsedInvestments = investmentsWithReminder.map((i) => ({
    id: i._id.toString(),
    module_type: 'investment',
    doc_subtype: i.type,
    title: i.name,
    expiry_date: i.reminderDate,
    renewal_type: i.reminderType || 'manual',
    source: 'investment',
    days_remaining: daysBetween(new Date(i.reminderDate), startOfToday),
    _parsed: new Date(i.reminderDate),
    _valid: !isNaN(new Date(i.reminderDate)),
  }));

  const parsed = [...parsedDocs, ...parsedInvestments].filter((d) => d._valid);

  const upcomingExpiries = parsed
    .filter((d) => d._parsed >= today && d._parsed <= in30)
    .sort((a, b) => a._parsed - b._parsed)
    .map(({ _parsed, _valid, ...rest }) => rest);

  // Every document/investment with a renewal date, within a sane overdue
  // lookback window, sorted with the most urgent (most overdue, or soonest
  // due) first. Feeds the "Upcoming Renewals" dashboard widget — the
  // frontend ticks days_remaining live off expiry_date rather than
  // re-polling.
  const renewals = parsed
    .filter((d) => d._parsed >= overdueCutoff)
    .sort((a, b) => a._parsed - b._parsed)
    .map(({ _parsed, _valid, ...rest }) => rest);

  // Reminder notifications: within REMINDER_WINDOW_DAYS of renewal,
  // including already-expired items (most urgent first). Auto-renewing
  // items are left out of this urgent list — they don't need the user to
  // do anything — but they still show up in the full `renewals` list above
  // with their renewal_type so the UI can label them accordingly.
  const renewalReminders = renewals
    .filter((d) => d.days_remaining <= REMINDER_WINDOW_DAYS && d.renewal_type !== 'auto')
    .sort((a, b) => a.days_remaining - b.days_remaining);

  const pendingTodos = await Todo.countDocuments({ userId, completed: false });
  const deviceCount = await Device.countDocuments({ userId });

  const bankAccounts = await BankAccount.find({ userId }).select('balance').lean();
  const bankNetWorth = bankAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);

  // Investments — priced live off the shared AMFI / gold caches, summed
  // into the same Net Worth figure as bank balances.
  const investmentDocs = await Investment.find({ userId });
  const pricedInvestments = await Promise.all(
    investmentDocs.map((i) => priceInvestment(i.toJSON())),
  );
  const investmentsCurrentValue = pricedInvestments.reduce(
    (sum, i) => sum + (i.current_value || 0),
    0,
  );
  const investmentsInvested = pricedInvestments.reduce(
    (sum, i) => sum + (i.invested_amount || 0),
    0,
  );
  const investmentsByType = {};
  for (const i of pricedInvestments) {
    investmentsByType[i.type] = (investmentsByType[i.type] || 0) + (i.current_value || 0);
  }

  const netWorth = bankNetWorth + investmentsCurrentValue;

  const docCountsAgg = await Document.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(userId) } },
    { $group: { _id: '$moduleType', c: { $sum: 1 } } },
  ]);
  const docCountsByModule = docCountsAgg.map((row) => ({ module_type: row._id, c: row.c }));

  res.json({
    upcomingExpiries,
    renewals,
    renewalReminders,
    reminderWindowDays: REMINDER_WINDOW_DAYS,
    pendingTodos,
    deviceCount,
    netWorth,
    bankNetWorth,
    investments: {
      currentValue: investmentsCurrentValue,
      invested: investmentsInvested,
      gain: investmentsCurrentValue - investmentsInvested,
      byType: investmentsByType,
      holdingCount: pricedInvestments.length,
    },
    docCountsByModule,
  });
});

module.exports = router;
