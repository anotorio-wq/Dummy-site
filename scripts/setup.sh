#!/usr/bin/env bash
# Proveli App Boilerplate — one-shot setup script
# Run: bash scripts/setup.sh

set -e

echo "▸ Installing dependencies..."
pnpm install

echo ""
echo "▸ Setting up shadcn/ui components..."
echo "  Installing: button, input, form, label, card, badge, skeleton, separator, tabs, table, avatar, dropdown-menu, dialog"
pnpm dlx shadcn@latest add \
  button \
  input \
  form \
  label \
  card \
  badge \
  skeleton \
  separator \
  tabs \
  table \
  avatar \
  dropdown-menu \
  dialog \
  --yes

echo ""
echo "▸ Generating Prisma client..."
pnpm db:generate

echo ""
echo "▸ Setting up local database..."
echo "  Make sure PostgreSQL is running and the DATABASE_URL in .env.local is correct."
echo "  Default: postgresql://postgres:postgres@localhost:5432/app_boilerplate"
echo ""

read -p "  Create the database now? [y/N] " -n 1 -r
echo ""
if [[ $REPLY =~ ^[Yy]$ ]]; then
  # Extract DB name from DATABASE_URL
  DB_NAME=$(echo "$DATABASE_URL" | sed 's|.*/||' | sed 's/?.*$//')
  DB_NAME="${DB_NAME:-app_boilerplate}"
  psql -U postgres -c "CREATE DATABASE \"$DB_NAME\";" 2>/dev/null || echo "  (Database may already exist — skipping)"

  echo ""
  echo "▸ Running initial migration..."
  pnpm db:migrate --name init
else
  echo "  Skipped. Run 'pnpm db:migrate' manually after your database is ready."
fi

echo ""
echo "✓ Setup complete!"
echo ""
echo "  Next steps:"
echo "  1. Fill in NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in .env.local"
echo "  2. Set ADMIN_EMAILS in .env.local to your email"
echo "  3. Run: pnpm dev"
echo ""
echo "  App will be at: http://localhost:3000"
