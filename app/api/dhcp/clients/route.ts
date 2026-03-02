import { NextResponse } from 'next/server';
import { getDhcpDashboardData } from '@/src/lib/server/dhcp-service';

export const dynamic = 'force-dynamic';

export async function GET() {
  const requestId = crypto.randomUUID();

  try {
    const data = await getDhcpDashboardData();

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'no-store',
        'x-request-id': requestId,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown server error';

    console.error('DHCP route failed', {
      requestId,
      message,
      error: error instanceof Error ? { name: error.name, stack: error.stack } : String(error),
    });

    return NextResponse.json(
      { error: message, requestId },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
          'x-request-id': requestId,
        },
      },
    );
  }
}
