// Adds ONLY the new questions (data/seed-new.json) without deleting anything.
// Safe to run more than once: topics are matched by slug and a topic that already
// has questions is skipped, so no duplicates are created.
import dotenv from 'dotenv';
import fs from 'node:fs';
import { MongoClient } from 'mongodb';

dotenv.config({ path: '.env.local' });
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const dbName = process.env.DB_NAME || 'interview_prep';
const data = JSON.parse(fs.readFileSync(new URL('../data/seed-new.json', import.meta.url)));

const client = new MongoClient(uri);
try {
  await client.connect();
  const db = client.db(dbName);
  const now = new Date();
  const techs = db.collection('technologies');
  const topics = db.collection('topics');
  const questions = db.collection('questions');

  // 1) technologies: insert only the missing ones
  for (const t of data.technologies) {
    await techs.updateOne({ slug: t.slug }, { $setOnInsert: { ...t, createdAt: now, updatedAt: now } }, { upsert: true });
  }
  const techId = {};
  for (const t of await techs.find({}).toArray()) techId[t.slug] = t._id;

  // 2) topics + 3) questions
  let addedTopics = 0, addedQuestions = 0, skipped = 0;
  for (const t of data.topics) {
    if (!techId[t.technologySlug]) throw new Error(`Technology "${t.technologySlug}" not found. Run "npm run seed" first.`);
    const { technologySlug, ...topicFields } = t;
    let topic = await topics.findOne({ slug: t.slug });
    if (!topic) {
      const r = await topics.insertOne({ ...topicFields, technologyId: techId[technologySlug], createdAt: now, updatedAt: now });
      topic = { _id: r.insertedId };
      addedTopics++;
    }
    if (await questions.countDocuments({ topicId: topic._id }, { limit: 1 })) { skipped++; continue; }
    const docs = data.questions
      .filter(q => q.topicSlug === t.slug)
      .map(({ technologySlug: ts, topicSlug, ...q }) => ({ ...q, technologyId: techId[ts], topicId: topic._id, createdAt: now, updatedAt: now }));
    if (docs.length) { await questions.insertMany(docs); addedQuestions += docs.length; }
  }
  await questions.createIndex({ topicId: 1, order: 1 });
  console.log(`Added ${addedTopics} topics and ${addedQuestions} questions. Skipped ${skipped} topics that already had questions.`);
} finally {
  await client.close();
}