import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { Webhook } from 'svix';
import type { WebhookEvent } from '@clerk/nextjs/server';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  const WEBHOOK_SECRET = process.env['CLERK_WEBHOOK_SECRET'];
  if (!WEBHOOK_SECRET) {
    console.error('[webhook/clerk] CLERK_WEBHOOK_SECRET not set');
    return new NextResponse('Webhook secret not configured', { status: 500 });
  }

  const headerPayload = headers();
  const svix_id = headerPayload.get('svix-id');
  const svix_timestamp = headerPayload.get('svix-timestamp');
  const svix_signature = headerPayload.get('svix-signature');

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return new NextResponse('Missing svix headers', { status: 400 });
  }

  const payload = await req.json() as unknown;
  const wh = new Webhook(WEBHOOK_SECRET);
  let event: WebhookEvent;

  try {
    event = wh.verify(JSON.stringify(payload), {
      'svix-id': svix_id,
      'svix-timestamp': svix_timestamp,
      'svix-signature': svix_signature,
    }) as WebhookEvent;
  } catch {
    return new NextResponse('Invalid signature', { status: 400 });
  }

  try {
    switch (event.type) {
      case 'user.created': {
        await prisma.user.create({
          data: {
            clerkUserId: event.data.id,
            email: event.data.email_addresses[0]?.email_address ?? '',
            name: `${event.data.first_name ?? ''} ${event.data.last_name ?? ''}`.trim() || null,
            imageUrl: event.data.image_url ?? null,
          },
        });
        break;
      }
      case 'user.updated': {
        await prisma.user.update({
          where: { clerkUserId: event.data.id },
          data: {
            email: event.data.email_addresses[0]?.email_address ?? '',
            name: `${event.data.first_name ?? ''} ${event.data.last_name ?? ''}`.trim() || null,
            imageUrl: event.data.image_url ?? null,
          },
        });
        break;
      }
      case 'user.deleted': {
        if (event.data.id) {
          await prisma.user.delete({
            where: { clerkUserId: event.data.id },
          });
        }
        break;
      }
    }
  } catch (error) {
    console.error('[webhook/clerk]', error);
    return new NextResponse('Processing failed', { status: 500 });
  }

  return new NextResponse('OK', { status: 200 });
}
