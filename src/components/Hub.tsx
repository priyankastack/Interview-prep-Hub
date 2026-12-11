'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Technology, Topic, Question } from '@/lib/types';

const LS_DONE = 'iq-done';
const LS_STATE = 'iq-state';

function Code({ text }: { text: string }) {
  return <pre><code>{text}</code></pre>;
}

function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split('```').map((part, i) =>
        i % 2 ? (
          <Code key={i} text={part.replace(/^\n|\n$/g, '')} />
        ) : (
          part.split('\n').filter(l => l.trim()).map((line, j) => (
            <p key={`${i}-${j}`}>
              {line.split(/(`[^`]+`)/).map((seg, k) =>
                /^`[^`]+`$/.test(seg) ? <code key={k}>{seg.slice(1, -1)}</code> : seg
              )}
            </p>
          ))
        )
      )}
    </>
  );
}

export default function Hub({ techs, topics }: { techs: Technology[]; topics: Topic[] }) {
  const [techId, setTechId] = useState(techs[0]._id);
  const [topicId, setTopicId] = useState<string>('');
  const [qs, setQs] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<Record<string, 1>>({});
  const [search, setSearch] = useState('');
  const [diff, setDiff] = useState('');
  const [cat, setCat] = useState('');
  const [pending, setPending] = useState(false);
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [hiOn, setHiOn] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState('');

  // Restore saved progress and last position
  useEffect(() => {
    try {
      setDone(JSON.parse(localStorage.getItem(LS_DONE) || '{}'));
      const s = JSON.parse(localStorage.getItem(LS_STATE) || '{}');
      if (s.techId && techs.some(t => t._id === s.techId)) setTechId(s.techId);
      if (s.topicId) setTopicId(s.topicId);
      if (s.lang) setLang(s.lang);
    } catch { /* ignore */ }
  }, [techs]);

  const techTopics = useMemo(() => topics.filter(t => t.technologyId === techId), [topics, techId]);

  useEffect(() => {
    if (!techTopics.some(t => t._id === topicId)) setTopicId(techTopics[0]?._id ?? '');
  }, [techTopics, topicId]);

  useEffect(() => {
    try { localStorage.setItem(LS_STATE, JSON.stringify({ techId, topicId, lang })); } catch { /* ignore */ }
  }, [techId, topicId, lang]);

  useEffect(() => {
    if (!topicId) return;
    let cancelled = false;
    setLoading(true);
    setErr('');
    fetch(`/api/questions?topicId=${topicId}`)
      .then(r => r.json())
      .then(d => { if (!cancelled) setQs(Array.isArray(d) ? d : []); })
      .catch(() => { if (!cancelled) setErr('Could not load questions'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [topicId]);

  const doneKey = (q: Question) => `${q.topicId}:${q.order}`;
  const topicDone = (id: string) => Object.keys(done).filter(k => k.startsWith(id + ':')).length;
  const techCounts = (id: string) => {
    const list = topics.filter(t => t.technologyId === id);
    return [list.reduce((a, t) => a + topicDone(t._id), 0), list.reduce((a, t) => a + t.questionCount, 0)];
  };

  function toggle(q: Question) {
    const next = { ...done };
    if (next[doneKey(q)]) delete next[doneKey(q)]; else next[doneKey(q)] = 1;
    setDone(next);
    try { localStorage.setItem(LS_DONE, JSON.stringify(next)); } catch { /* ignore */ }
  }

  async function showHindi(q: Question) {
    setHiOn(h => ({ ...h, [q._id]: true }));
    if (q.answerHi) return;
    setBusy(b => ({ ...b, [q._id]: true }));
    setErr('');
    try {
      const r = await fetch('/api/translate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: q._id }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Translation failed');
      setQs(list => list.map(x => (x._id === q._id ? { ...x, ...d } : x)));
    } catch (e) {
      setHiOn(h => ({ ...h, [q._id]: false }));
      setErr(e instanceof Error ? e.message : 'Translation failed');
    } finally {
      setBusy(b => ({ ...b, [q._id]: false }));
    }
  }

  const topic = techTopics.find(t => t._id === topicId);
  const k = search.trim().toLowerCase();
  const list = qs.filter(q =>
    (!diff || q.difficulty === diff) && (!cat || q.category === cat) && (!pending || !done[doneKey(q)]) &&
    (!k || `${q.question} ${q.answer} ${q.tags.join(' ')}`.toLowerCase().includes(k))
  );
  const pct = topic && topic.questionCount ? (topicDone(topic._id) / topic.questionCount) * 100 : 0;

  const renderItem = (q: Question) => {
    const wantHi = q.answerHi && (hiOn[q._id] ?? lang === 'hi');
    return (
      <div key={q._id} className={'row' + (done[doneKey(q)] ? ' done' : '')}>
        <input type="checkbox" aria-label="Mark done" checked={!!done[doneKey(q)]} onChange={() => toggle(q)} />
        <details>
          <summary>
            {wantHi ? q.questionHi : q.question}
            <span className="tag">{q.difficulty}</span>
          </summary>
          <div className="ans">
            <Rich text={wantHi ? q.answerHi : q.answer} />
            {q.explanation && <><div className="lab">Explanation</div><Rich text={wantHi && q.explanationHi ? q.explanationHi : q.explanation} /></>}
            {q.codeExample && <><div className="lab">Code</div><Code text={q.codeExample} /></>}
            {q.expectedOutput && <><div className="lab">Output</div><Code text={q.expectedOutput} /></>}
            {q.solution && (
              <details>
                <summary>Show solution</summary>
                <div className="in"><Code text={q.solution} /></div>
              </details>
            )}
            {busy[q._id] ? (
              <button className="hi" disabled>Translating…</button>
            ) : wantHi ? (
              <button className="hi" onClick={() => setHiOn(h => ({ ...h, [q._id]: false }))}>Show English</button>
            ) : (
              <button className="hi" onClick={() => showHindi(q)}>हिंदी में समझें</button>
            )}
          </div>
        </details>
      </div>
    );
  };

  return (
    <main className="wrap">
      <h1>Interview Prep Hub</h1>
      <p className="sub">Simple English answers. Tap the Hindi button on any answer if you need it in Hindi.</p>

      <nav>
        {techs.map(t => {
          const [c, n] = techCounts(t._id);
          return <button key={t._id} className={t._id === techId ? 'on' : ''} onClick={() => setTechId(t._id)}>{t.name} {c}/{n}</button>;
        })}
      </nav>
      <nav className="small">
        {techTopics.map(t => (
          <button key={t._id} className={t._id === topicId ? 'on' : ''} onClick={() => setTopicId(t._id)}>
            {t.dayNumber ? `Day ${t.dayNumber}: ` : ''}{t.name} {topicDone(t._id)}/{t.questionCount}
          </button>
        ))}
      </nav>

      <div className="bar">
        <input type="search" placeholder="Search" value={search} onChange={e => setSearch(e.target.value)} />
        <select value={diff} onChange={e => setDiff(e.target.value)}>
          <option value="">Any level</option><option>beginner</option><option>intermediate</option><option>advanced</option>
        </select>
        <select value={cat} onChange={e => setCat(e.target.value)}>
          <option value="">Any type</option><option>conceptual</option><option>coding</option><option>output-based</option><option>scenario-based</option>
        </select>
        <label><input type="checkbox" checked={pending} onChange={e => setPending(e.target.checked)} /> Pending only</label>
        <button className="lang" onClick={() => setLang(l => (l === 'en' ? 'hi' : 'en'))}>
          All answers: {lang === 'en' ? 'English' : 'हिंदी'}
        </button>
      </div>

      {topic && <p className="sub">{topic.name}: {topicDone(topic._id)} of {topic.questionCount} done{topic.description ? ` · ${topic.description}` : ''}</p>}
      <div className="prog"><i style={{ width: pct + '%' }} /></div>
      {err && <p className="msg err">{err}</p>}
      {loading && <p className="msg">Loading…</p>}
      {!loading && !list.length && <p className="msg">Nothing found.</p>}

      {list.some(q => q.category !== 'coding') && <h2>Questions</h2>}
      {list.filter(q => q.category !== 'coding').map(renderItem)}
      {list.some(q => q.category === 'coding') && <h2>Practice tasks</h2>}
      {list.filter(q => q.category === 'coding').map(renderItem)}
    </main>
  );
}
