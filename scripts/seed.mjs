// Imports data/seed-data.json into MongoDB: technologies -> topics -> questions
import dotenv from 'dotenv';
import fs from 'node:fs';
import { MongoClient } from 'mongodb';

dotenv.config({ path: '.env.local' });
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const dbName = process.env.DB_NAME || 'interview_prep';
const data = JSON.parse(fs.readFileSync(new URL('../data/seed-data.json', import.meta.url)));

const client = new MongoClient(uri);
try {
  await client.connect();
  const db = client.db(dbName);
  const now = new Date();
  // Fresh seed. Remove this line to keep existing data (this also removes saved Hindi translations).
  for (const c of ['technologies', 'topics', 'questions']) await db.collection(c).deleteMany({});

  const techRes = await db.collection('technologies').insertMany(data.technologies.map(t => ({ ...t, createdAt: now, updatedAt: now })));
  const techId = {};
  data.technologies.forEach((t, i) => (techId[t.slug] = techRes.insertedIds[i]));

  const topicRes = await db.collection('topics').insertMany(
    data.topics.map(({ technologySlug, ...t }) => ({ ...t, technologyId: techId[technologySlug], createdAt: now, updatedAt: now }))
  );
  const topicId = {};
  data.topics.forEach((t, i) => (topicId[t.slug] = topicRes.insertedIds[i]));

  await db.collection('questions').insertMany(
    data.questions.map(({ technologySlug, topicSlug, ...q }) => ({
      ...q, technologyId: techId[technologySlug], topicId: topicId[topicSlug], createdAt: now, updatedAt: now,
    }))
  );
  await db.collection('technologies').createIndex({ slug: 1 }, { unique: true });
  await db.collection('topics').createIndex({ technologyId: 1, order: 1 });
  await db.collection('questions').createIndex({ topicId: 1, order: 1 });
  console.log(`Seeded ${data.technologies.length} technologies, ${data.topics.length} topics, ${data.questions.length} questions into "${dbName}".`);
} finally {
  await client.close();
}
