import dotenv from 'dotenv';
import fs from 'node:fs';
import { MongoClient } from 'mongodb';

dotenv.config({ path: '.env.development.local' });
dotenv.config({ path: '.env.local', override: false });

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME || 'interview_prep';
const sources = [
  { file: 'ReactJS_Questions.txt', technology: 'React', technologySlug: 'react', topicSlug: 'react-interview-bank', topicName: 'React Interview Questions', description: '100 React fundamentals, hooks, routing, state management and performance questions.', tags: ['react', 'interview'] },
  { file: 'MongoDB_Questions.txt', technology: 'MongoDB', technologySlug: 'mongodb', topicSlug: 'mongodb-interview-bank', topicName: 'MongoDB Interview Questions', description: '100 MongoDB and Mongoose questions covering CRUD, aggregation, indexing and scaling.', tags: ['mongodb', 'mongoose', 'interview'] },
  { file: 'Express_Questions.txt', technology: 'Express', technologySlug: 'express', topicSlug: 'express-interview-bank', topicName: 'Express Interview Questions', description: '100 Express and REST API questions covering routing, middleware, security and operations.', tags: ['express', 'nodejs', 'interview'] },
  { file: 'MERN_RealWorld_Questions.txt', technology: 'MERN Stack', technologySlug: 'mern', topicSlug: 'mern-real-world-interview-bank', topicName: 'MERN Real-World Questions', description: '100 practical MERN project, architecture, security and production interview questions.', tags: ['mern', 'mongodb', 'express', 'react', 'nodejs', 'interview'] },
];

function parseNumbered(source) {
  const lines = source.replace(/\r/g, '').split('\n');
  const questions = [];
  let current;
  let hasAnswer = false;

  for (const line of lines) {
    const match = line.match(/^\s*(\d{1,3})\.\s+(.+?)\s*$/);
    const questionLead = /^(what|why|how|when|can|is|are|do|does|did|which|where|who|should|will|would|could|have|has|explain|describe|difference)\b/i;
    if (match && Number(match[1]) >= 1 && Number(match[1]) <= 100 && questionLead.test(match[2])) {
      if (current?.question && current.answer.trim()) questions.push(current);
      current = { sourceNumber: Number(match[1]), question: match[2].trim(), answer: '' };
      hasAnswer = false;
      continue;
    }
    if (!current) continue;
    const answerMatch = line.match(/^\s*→\s?(.*)$/);
    if (answerMatch) {
      hasAnswer = true;
      current.answer += `${current.answer ? '\n' : ''}${answerMatch[1].trim()}`;
    } else if (hasAnswer && line.trim() && !/^\s*[═─=]{4,}\s*$/.test(line)) {
      current.answer += `\n${line.trim()}`;
    }
  }
  if (current?.question && current.answer.trim()) questions.push(current);
  return questions;
}

function parseMern(source) {
  const lines = source.replace(/\r/g, '').split('\n');
  const questions = [];
  let current;
  let hasAnswer = false;

  for (const line of lines) {
    const match = line.match(/^Q(\d{1,3})\.\s+(.+?)\s*$/);
    if (match) {
      if (current?.question && current.answer.trim()) questions.push(current);
      current = { sourceNumber: Number(match[1]), question: match[2].trim(), answer: '' };
      hasAnswer = false;
      continue;
    }
    if (!current) continue;
    if (/^Answer:\s*$/.test(line.trim())) {
      hasAnswer = true;
      continue;
    }
    if (hasAnswer && !/^\s*[═─=]{4,}\s*$/.test(line)) {
      current.answer += `${current.answer ? '\n' : ''}${line.trimEnd()}`;
    }
  }
  if (current?.question && current.answer.trim()) questions.push(current);
  return questions;
}

const parsedSources = sources.map(source => {
  const text = fs.readFileSync(new URL(`../data/${source.file}`, import.meta.url), 'utf8');
  const questions = source.technologySlug === 'mern' ? parseMern(text) : parseNumbered(text);
  if (questions.length !== 100) {
    throw new Error(`${source.file}: expected 100 parsed questions, found ${questions.length}. No import was completed.`);
  }
  return { ...source, questions };
});

if (process.argv.includes('--dry-run')) {
  for (const source of parsedSources) console.log(`${source.technology}: ${source.questions.length} questions parsed.`);
  process.exit(0);
}
if (!uri) throw new Error('MONGODB_URI is required to import question banks.');

const client = new MongoClient(uri);
try {
  await client.connect();
  const db = client.db(dbName);
  const technologyCollection = db.collection('technologies');
  const topicCollection = db.collection('topics');
  const questionCollection = db.collection('questions');
  const now = new Date();
  let inserted = 0;
  let updated = 0;

  for (const source of parsedSources) {
    const { questions } = source;
    let technology = await technologyCollection.findOne({ slug: source.technologySlug });
    if (!technology) {
      const lastTechnology = await technologyCollection.find({}).sort({ order: -1 }).limit(1).next();
      const result = await technologyCollection.insertOne({
        name: source.technology,
        slug: source.technologySlug,
        description: `${source.technology} interview preparation questions.`,
        order: (lastTechnology?.order ?? 0) + 1,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      technology = { _id: result.insertedId };
    }

    let topic = await topicCollection.findOne({ slug: source.topicSlug, technologyId: technology._id });
    if (!topic) {
      const lastTopic = await topicCollection.find({ technologyId: technology._id }).sort({ order: -1 }).limit(1).next();
      const result = await topicCollection.insertOne({
        technologyId: technology._id,
        name: source.topicName,
        slug: source.topicSlug,
        description: source.description,
        dayNumber: 0,
        order: (lastTopic?.order ?? 0) + 1,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      topic = { _id: result.insertedId };
    }

    const operations = questions.map((item, index) => {
      const importKey = `${source.topicSlug}-${String(item.sourceNumber).padStart(3, '0')}`;
      const filter = { importKey };
      const update = {
        $set: {
          topicId: topic._id,
          technologyId: technology._id,
          question: item.question,
          answer: item.answer.trim(),
          explanation: '',
          difficulty: source.technologySlug === 'mern' ? 'intermediate' : 'beginner',
          category: 'conceptual',
          codeExample: '',
          expectedOutput: '',
          solution: '',
          tags: source.tags,
          dayNumber: 0,
          order: index + 1,
          isActive: true,
          updatedAt: now,
        },
        $setOnInsert: { importKey, createdAt: now },
      };
      return { updateOne: { filter, update, upsert: true } };
    });

    const result = await questionCollection.bulkWrite(operations, { ordered: true });
    inserted += result.upsertedCount;
    updated += result.modifiedCount;
    console.log(`${source.technology}: parsed ${questions.length}; inserted ${result.upsertedCount}; refreshed ${result.modifiedCount}.`);
  }

  await technologyCollection.createIndex({ slug: 1 }, { unique: true });
  await topicCollection.createIndex({ technologyId: 1, order: 1 });
  await questionCollection.createIndex({ topicId: 1, order: 1 });
  console.log(`Question bank import complete: ${inserted} inserted, ${updated} refreshed in "${dbName}".`);
} finally {
  await client.close();
}
