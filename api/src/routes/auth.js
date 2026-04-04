const express = require('express');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { generateToken, authMiddleware } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

/**
 * POST /api/auth/login
 * Body: { email, password }
 * Returns: { token, user, plan }
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email y contraseña son requeridos' });
    }

    // Find user
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
    if (!user) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    // Verify password
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    // Get active subscription
    const subscription = await prisma.subscription.findFirst({
      where: {
        userId: user.id,
        status: 'active',
        expiresAt: { gt: new Date() },
      },
      include: { plan: true },
      orderBy: { expiresAt: 'desc' },
    });

    if (!subscription) {
      return res.status(403).json({
        error: 'No tienes una suscripción activa',
        code: 'NO_SUBSCRIPTION',
      });
    }

    // Generate JWT
    const token = generateToken({
      userId: user.id,
      email: user.email,
      planSlug: subscription.plan.slug,
    });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      plan: {
        name: subscription.plan.name,
        slug: subscription.plan.slug,
        maxActionsDay: subscription.plan.maxActionsDay,
        maxDmsDay: subscription.plan.maxDmsDay,
        maxActionsHour: subscription.plan.maxActionsHour,
        features: subscription.plan.features,
      },
      subscription: {
        status: subscription.status,
        expiresAt: subscription.expiresAt,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

/**
 * GET /api/auth/me
 * Headers: Authorization: Bearer <token>
 * Returns: { user, plan, subscription }
 */
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
    });

    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    const subscription = await prisma.subscription.findFirst({
      where: {
        userId: user.id,
        status: 'active',
        expiresAt: { gt: new Date() },
      },
      include: { plan: true },
      orderBy: { expiresAt: 'desc' },
    });

    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      plan: subscription
        ? {
            name: subscription.plan.name,
            slug: subscription.plan.slug,
            maxActionsDay: subscription.plan.maxActionsDay,
            maxDmsDay: subscription.plan.maxDmsDay,
            maxActionsHour: subscription.plan.maxActionsHour,
            features: subscription.plan.features,
          }
        : null,
      subscription: subscription
        ? {
            status: subscription.status,
            expiresAt: subscription.expiresAt,
          }
        : null,
    });
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

module.exports = router;


