import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getQuestions } from '@/lib/data';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const topicId = req.nextUrl.searchParams.get('topicId');
  if (!topicId || !ObjectId.isValid(topicId)) {
    return NextResponse.json({ error: 'Valid topicId is required' }, { status: 400 });
  }
  return NextResponse.json(await getQuestions(topicId));
}
