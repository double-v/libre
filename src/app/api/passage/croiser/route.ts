import { NextResponse, type NextRequest } from 'next/server';

/** Squelette, à implémenter (T053). */
export async function GET(request: NextRequest) {
  void request;
  return NextResponse.json({ error: 'introuvable' }, { status: 404 });
}
