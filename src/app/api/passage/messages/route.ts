import { NextResponse } from 'next/server';

// Squelette volontairement faux (TDD) : remplacé par la vraie route.
export async function POST() {
  return NextResponse.json({}, { status: 501 });
}
