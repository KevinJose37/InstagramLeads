const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

/**
 * GET /api/license/verify
 * Headers: Authorization: Bearer <token>
 * Returns: { valid, plan, expiresAt }
 * 
 * Lightweight endpoint for periodic license checks from the extension.
 */
router.get('/verify', authMiddleware, async (req, res) => {
  try {
    const subscription = await prisma.subscription.findFirst({
      where: {
        userId: req.user.userId,
        status: 'active',
        expiresAt: { gt: new Date() },
      },
      include: { plan: true },
      orderBy: { expiresAt: 'desc' },
    });

    if (!subscription) {
      return res.json({
        valid: false,
        reason: 'NO_ACTIVE_SUBSCRIPTION',
      });
    }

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
      valid: true,
      plan: {
        name: subscription.plan.name,
        slug: subscription.plan.slug,
        maxActionsDay: subscription.plan.maxActionsDay,
        maxDmsDay: subscription.plan.maxDmsDay,
        maxActionsHour: subscription.plan.maxActionsHour,
        features: subscription.plan.features,
      },
      usage: {
        actionsCount: usage?.actionsCount || 0,
        dmsCount: usage?.dmsCount || 0,
      },
      expiresAt: subscription.expiresAt,
    });
  } catch (err) {
    console.error('License verify error:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

module.exports = router;


