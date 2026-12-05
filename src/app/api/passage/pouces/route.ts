import { NextResponse, type NextRequest } from 'next/server';

/** Squelette, à implémenter (T058). */
export async function POST(request: NextRequest) {
  void request;
  return NextResponse.json({ ok: true }, { status: 201 });
}
