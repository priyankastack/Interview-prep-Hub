import { MongoClient, Db } from 'mongodb';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const dbName = process.env.DB_NAME || 'interview_prep';

const g = globalThis as unknown as { _mongo?: Promise<MongoClient> };
const clientPromise = g._mongo ?? (g._mongo = new MongoClient(uri).connect());

export async function getDb(): Promise<Db> {
  return (await clientPromise).db(dbName);
}
