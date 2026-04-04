const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // ── Create Plans ──
  const basic = await prisma.plan.upsert({
    where: { slug: 'basic' },
    update: {},
    create: {
      name: 'Basic',
      slug: 'basic',
      maxActionsDay: 50,
      maxDmsDay: 10,
      maxActionsHour: 10,
      price: 9.99,
      features: {
        messaging: true,
        follow: true,
        comments: false,
        likes: false,
        stories: false,
      },
    },
  });

  const pro = await prisma.plan.upsert({
    where: { slug: 'pro' },
    update: {},
    create: {
      name: 'Pro',
      slug: 'pro',
      maxActionsDay: 200,
      maxDmsDay: 50,
      maxActionsHour: 30,
      price: 24.99,
      features: {
        messaging: true,
        follow: true,
        comments: true,
        likes: true,
        stories: false,
      },
    },
  });

  const ultra = await prisma.plan.upsert({
    where: { slug: 'ultra' },
    update: {},
    create: {
      name: 'Ultra',
      slug: 'ultra',
      maxActionsDay: 500,
      maxDmsDay: 100,
      maxActionsHour: 60,
      price: 49.99,
      features: {
        messaging: true,
        follow: true,
        comments: true,
        likes: true,
        stories: true,
      },
    },
  });

  console.log('✅ Plans created:', { basic: basic.id, pro: pro.id, ultra: ultra.id });

  // ── Create Default Admin User ──
  const passwordHash = await bcrypt.hash('Leadstagram2024!', 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@leadstagram.com' },
    update: {},
    create: {
      email: 'admin@leadstagram.com',
      passwordHash,
      name: 'Admin',
    },
  });

  // ── Create Subscription (Ultra, 1 year) ──
  const existingSub = await prisma.subscription.findFirst({
    where: { userId: admin.id, status: 'active' },
  });

  if (!existingSub) {
    const now = new Date();
    const oneYear = new Date(now);
    oneYear.setFullYear(oneYear.getFullYear() + 1);

    await prisma.subscription.create({
      data: {
        userId: admin.id,
        planId: ultra.id,
        status: 'active',
        startsAt: now,
        expiresAt: oneYear,
        paymentProvider: 'manual',
        paymentId: 'seed-001',
      },
    });
  }

  console.log('✅ Admin user created: admin@leadstagram.com / Leadstagram2024!');
  console.log('✅ Subscription: Ultra plan (1 year)');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());


