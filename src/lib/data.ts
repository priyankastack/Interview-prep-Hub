import { ObjectId } from 'mongodb';
import { getDb } from './mongodb';
import type { Technology, Topic, Question } from './types';

const s = (id: ObjectId) => id.toString();

export async function getTechnologies(): Promise<Technology[]> {
  const db = await getDb();
  const docs = await db.collection('technologies').find({ isActive: true }).sort({ order: 1 }).toArray();
  return docs.map(d => ({ _id: s(d._id), name: d.name, slug: d.slug, description: d.description ?? '', order: d.order }));
}

export async function getTopics(): Promise<Topic[]> {
  const db = await getDb();
  const counts = await db.collection('questions').aggregate([
    { $match: { isActive: true } },
    { $group: { _id: '$topicId', n: { $sum: 1 } } },
  ]).toArray();
  const countMap = new Map(counts.map(c => [s(c._id), c.n as number]));
  const docs = await db.collection('topics').find({ isActive: true }).sort({ order: 1 }).toArray();
  return docs.map(d => ({
    _id: s(d._id), technologyId: s(d.technologyId), name: d.name, slug: d.slug,
    description: d.description ?? '', dayNumber: d.dayNumber ?? 0, order: d.order,
    questionCount: countMap.get(s(d._id)) ?? 0,
  }));
}

export function toQuestion(d: Record<string, any>): Question {
  return {
    _id: s(d._id), topicId: s(d.topicId), technologyId: s(d.technologyId), question: d.question,
    answer: d.answer, explanation: d.explanation ?? '', difficulty: d.difficulty, category: d.category,
    codeExample: d.codeExample ?? '', expectedOutput: d.expectedOutput ?? '', solution: d.solution ?? '',
    tags: d.tags ?? [], dayNumber: d.dayNumber ?? 0, order: d.order,
    questionHi: d.questionHi ?? '', answerHi: d.answerHi ?? '', explanationHi: d.explanationHi ?? '',
  };
}

export async function getQuestions(topicId: string): Promise<Question[]> {
  const db = await getDb();
  const docs = await db.collection('questions')
    .find({ topicId: new ObjectId(topicId), isActive: true }).sort({ order: 1 }).toArray();
  return docs.map(toQuestion);
}
