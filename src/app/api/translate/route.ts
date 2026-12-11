import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';

// Translates one question to simple Hindi with the Claude API and saves it in MongoDB.
export async function POST(req: NextRequest) {
  const { id } = (await req.json()) as { id?: string };
  if (!id || !ObjectId.isValid(id)) return NextResponse.json({ error: 'Valid id is required' }, { status: 400 });

  const col = (await getDb()).collection('questions');
  const q = await col.findOne({ _id: new ObjectId(id) });
  if (!q) return NextResponse.json({ error: 'Question not found' }, { status: 404 });

  if (q.answerHi) {
    return NextResponse.json({ questionHi: q.questionHi, answerHi: q.answerHi, explanationHi: q.explanationHi ?? '' });
  }

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return NextResponse.json({ error: 'ANTHROPIC_API_KEY is missing in .env.local' }, { status: 500 });

  const prompt =
    'Translate this interview question, answer and explanation into simple Hindi in Devanagari script. ' +
    'Keep technical terms, function names and all code (including text inside backticks) in English exactly as is. ' +
    'Reply with only JSON: {"q":"...","a":"...","e":"..."} (use an empty string for e if the explanation is empty).\n\n' +
    `QUESTION: ${q.question}\nANSWER: ${q.answer}\nEXPLANATION: ${q.explanation ?? ''}`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) return NextResponse.json({ error: `Claude API error ${res.status}` }, { status: 502 });

  const data = await res.json();
  const text: string = data?.content?.[0]?.text ?? '';
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  let parsed: { q?: string; a?: string; e?: string };
  try { parsed = JSON.parse(text.slice(start, end + 1)); } catch { return NextResponse.json({ error: 'Could not read translation' }, { status: 502 }); }
  if (!parsed.a) return NextResponse.json({ error: 'Empty translation' }, { status: 502 });

  const out = { questionHi: parsed.q || q.question, answerHi: parsed.a, explanationHi: parsed.e || '' };
  await col.updateOne({ _id: q._id }, { $set: { ...out, updatedAt: new Date() } });
  return NextResponse.json(out);
}
