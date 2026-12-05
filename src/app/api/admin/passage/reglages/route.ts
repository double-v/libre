import { NextResponse, type NextRequest } from 'next/server';

/** Squelette, à implémenter (T060). */
export async function GET() {
  return NextResponse.json({}, { status: 200 });
}
export async function PUT(request: NextRequest) {
  void request;
  return NextResponse.json({}, { status: 200 });
}
