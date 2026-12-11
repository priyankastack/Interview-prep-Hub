import { getTechnologies, getTopics } from '@/lib/data';
import Hub from '@/components/Hub';

export const dynamic = 'force-dynamic';

export default async function Page() {
  try {
    const [techs, topics] = await Promise.all([getTechnologies(), getTopics()]);
    if (!techs.length) return <main className="wrap"><p className="msg">Database is empty. Run <code>npm run seed</code>.</p></main>;
    return <Hub techs={techs} topics={topics} />;
  } catch {
    return <main className="wrap"><p className="msg">Could not connect to MongoDB. Check MONGODB_URI in .env.local.</p></main>;
  }
}
