# Interview Prep Hub (Next.js + MongoDB)

Topic-wise interview questions with simple English answers, code examples, solutions,
filters, a done checklist (saved in your browser) and Hindi translations (powered by Claude through Vercel AI Gateway).

## Setup
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in:
   - `MONGODB_URI` and `DB_NAME`
   - Vercel AI Gateway authentication for Hindi translation (automatically provided in Vercel previews and deployments)
3. `npm run seed`   (imports `data/seed-data.json` into MongoDB; clears these 3 collections first)
4. `npm run dev`    (open http://localhost:3000)

## Structure
- `src/lib/mongodb.ts`  MongoDB connection (cached)
- `src/lib/data.ts`     queries for technologies, topics, questions
- `src/app/page.tsx`    server page, loads technologies and topics
- `src/components/Hub.tsx`  the interactive UI
- `src/app/api/questions`   GET questions of a topic
- `src/app/api/translate`   POST: translate one question to Hindi and save it in MongoDB; shared limit of 30 new translations per hour
- `scripts/seed.mjs`    seed script

## Adding more questions
Edit `data/seed-data.json` and run `npm run seed` again, or insert documents directly in
the `questions` collection (fields: technologyId, topicId, question, answer, explanation,
difficulty, category, codeExample, expectedOutput, solution, tags, dayNumber, order, isActive).
Note: re-seeding clears saved Hindi translations. Remove the `deleteMany` line in `scripts/seed.mjs` if you only want to add.

## Deploy
Works on Vercel. Add the same environment variables in the project settings. Use MongoDB Atlas for the database.
