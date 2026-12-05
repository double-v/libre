import { NextResponse } from 'next/server';

// Squelette volontairement faux (TDD) : remplacé par la vraie route.
export async function GET() {
  return NextResponse.json({}, { status: 501 });
}
