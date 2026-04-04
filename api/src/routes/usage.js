const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

/**
 * GET /api/usage/today
 * Returns today's usage for the authenticated user.
 */
router.get('/today', authMiddleware, async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const usage = await prisma.usage.findUnique({
      where: {
        userId_date: {
          userId: req.user.userId,
          date: today,
        },
      },
    });

    res.json({
      date: today,
      actionsCount: usage?.actionsCount || 0,
      dmsCount: usage?.dmsCount || 0,
    });
  } catch (err) {
    console.error('Usage fetch error:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

/**
 * POST /api/usage/report
 * Body: { actionType: 'general' | 'dm' }
 * Increments usage for today.
 */
router.post('/report', authMiddleware, async (req, res) => {
  const { actionType } = req.body;
  const today = new Date().toISOString().split('T')[0];

  try {
    const updateData = {};
    if (actionType === 'dm') {
      updateData.dmsCount = { increment: 1 };
    } else {
      updateData.actionsCount = { increment: 1 };
    }

    const usage = await prisma.usage.upsert({
      where: {
        userId_date: {
          userId: req.user.userId,
          date: today,
        },
      },
      update: updateData,
      create: {
        userId: req.user.userId,
        date: today,
        actionsCount: actionType === 'dm' ? 0 : 1,
        dmsCount: actionType === 'dm' ? 1 : 0,
      },
    });

    res.json({ success: true, usage });
  } catch (err) {
    console.error('Usage report error:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

module.exports = router;


