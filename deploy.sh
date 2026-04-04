#!/bin/bash
# Leadstagram — Deploy Script for VPS
# Usage: bash deploy.sh

set -e

echo "🚀 Deploying Leadstagram..."

# 1. Start containers
docker compose up -d --build

# 2. Wait for DB to be ready
echo "⏳ Waiting for database..."
sleep 5

# 3. Run migrations
echo "📦 Running database migrations..."
docker compose exec api npx prisma db push

# 4. Seed database
echo "🌱 Seeding database..."
docker compose exec api node prisma/seed.js

echo ""
echo "✅ Leadstagram deployed successfully!"
echo "   API: http://localhost:4000"
echo "   Health: http://localhost:4000/health"
echo ""
echo "   Default user: admin@leadstagram.com / Leadstagram2024!"


