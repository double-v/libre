import { NextResponse } from 'next/server';

/** Squelette (rouge de T041) : ni garde, ni écriture, ni journal. */
export async function POST() {
  return NextResponse.json({ ok: true, deja: false });
}
