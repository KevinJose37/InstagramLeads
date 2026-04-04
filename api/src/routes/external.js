const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');

const router = express.Router();
const prisma = new PrismaClient();

/**
 * Middleware para validar la API Key de consumo externo
 */
const apiKeyMiddleware = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  const secret = process.env.EXTERNAL_API_SECRET;

  console.log('DEBUG: Received API Key:', apiKey);
  console.log('DEBUG: Expected Secret:', secret);

  if (!apiKey || apiKey !== secret) {
    return res.status(401).json({ error: 'No autorizado. API Key inválida o ausente.' });
  }
  next();
};

/**
 * POST /api/external/users
 * Crea un usuario nuevo o renueva el plan de uno existente (añade 30 días).
 * Body: { email, planSlug, name }
 */
router.post('/users', apiKeyMiddleware, async (req, res) => {
  try {
    const { email, planSlug, name } = req.body;

    if (!email || !planSlug) {
      return res.status(400).json({ error: 'Email y planSlug son requeridos.' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // 1. Validar que el plan existe
    const plan = await prisma.plan.findUnique({
      where: { slug: planSlug.toLowerCase() },
    });

    if (!plan) {
      return res.status(400).json({ error: `El plan '${planSlug}' no es válido.` });
    }

    // 2. Buscar si el usuario ya existe
    let user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    let generatedPassword = null;
    let isNewUser = false;

    if (!user) {
      // Crear nuevo usuario
      isNewUser = true;
      generatedPassword = crypto.randomBytes(6).toString('hex'); // Genera 12 caracteres (6 bytes hex)
      const passwordHash = await bcrypt.hash(generatedPassword, 12);

      user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          name: name || null,
        },
      });
    }

    // 3. Manejar la suscripción (siempre dura 30 días adicionales)
    const now = new Date();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

    // Buscar si ya tiene una suscripción activa
    const activeSub = await prisma.subscription.findFirst({
      where: {
        userId: user.id,
        status: 'active',
        expiresAt: { gt: now },
      },
      orderBy: { expiresAt: 'desc' },
    });

    let newExpiresAt;
    if (activeSub) {
      // Extender vigencia: sumar 30 días a la fecha de expiración actual
      newExpiresAt = new Date(activeSub.expiresAt.getTime() + thirtyDaysMs);
    } else {
      // Nueva vigencia: sumar 30 días a partir de ahora
      newExpiresAt = new Date(now.getTime() + thirtyDaysMs);
    }

    // Crear el registro de suscripción
    const subscription = await prisma.subscription.create({
      data: {
        userId: user.id,
        planId: plan.id,
        status: 'active',
        startsAt: now,
        expiresAt: newExpiresAt,
        paymentProvider: 'external',
        paymentId: `ext_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      },
    });

    res.json({
      status: 'success',
      message: isNewUser ? 'Usuario creado exitosamente' : 'Suscripción renovada exitosamente',
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
        password: generatedPassword, // Solo se envía si el usuario es nuevo
        subscription: {
          plan: plan.name,
          slug: plan.slug,
          expiresAt: subscription.expiresAt,
          isExtension: !!activeSub,
        },
      },
    });
  } catch (err) {
    console.error('External API registration error:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

module.exports = router;
