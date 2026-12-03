import { NextResponse } from 'next/server';
import { get } from '@vercel/blob';
import { apiError, badRequest, notFound } from '@/lib/apiResponse';

// Venue photos are public catalogue content even when the Blob store is private.
// Only paths written by /api/upload (venues/...) are served here.
export async function GET(request) {
  try {
    const pathname = request.nextUrl.searchParams.get('pathname') || '';
    if (!pathname.startsWith('venues/') || pathname.includes('..') || pathname.length > 300) {
      return badRequest('Invalid image path.');
    }

    const result = await get(pathname, { access: 'private' });
    if (!result || result.statusCode !== 200) return notFound('Image not found.');

    return new NextResponse(result.stream, {
      headers: {
        'Content-Type': result.blob.contentType || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error) {
    return apiError(error, 'GET /api/blob', { message: 'Image could not be loaded.' });
  }
}
