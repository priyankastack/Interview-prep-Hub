'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
  const openQuestions = useRef(new Set<string>());
  const translating = useRef(new Set<string>());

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

  async function showHindi(q: Question, manual = false) {
    if (manual) setHiOn(h => ({ ...h, [q._id]: true }));
    if (q.answerHi || translating.current.has(q._id)) return;
    translating.current.add(q._id);
    setBusy(b => ({ ...b, [q._id]: true }));
    setErr('');
    try {
      for (let attempt = 0; attempt < 16; attempt++) {
        const r = await fetch('/api/translate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: q._id }) });
        const d = await r.json();
        if (r.status === 409 && r.headers.get('Retry-After') && attempt < 15) {
          await new Promise(resolve => setTimeout(resolve, 2000));
          continue;
        }
        if (!r.ok) throw new Error(d.error || 'Translation failed');
        setQs(list => list.map(x => (x._id === q._id ? { ...x, ...d } : x)));
        return;
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Translation failed');
    } finally {
      translating.current.delete(q._id);
      setBusy(b => ({ ...b, [q._id]: false }));
    }
  }

  function toggleLanguage() {
    const next = lang === 'en' ? 'hi' : 'en';
    setLang(next);
    setHiOn({});
    setErr('');
    if (next === 'hi') {
      qs.filter(q => openQuestions.current.has(q._id)).forEach(q => { void showHindi(q); });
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
        <details onToggle={e => {
          if (e.target !== e.currentTarget) return;
          if (e.currentTarget.open) {
            openQuestions.current.add(q._id);
            if (lang === 'hi' && hiOn[q._id] !== false) void showHindi(q);
          } else {
            openQuestions.current.delete(q._id);
          }
        }}>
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
              <button className="hi" onClick={() => showHindi(q, true)}>हिंदी में समझें</button>
            )}
          </div>
        </details>
      </div>
    );
  };

  const activeTech = techs.find(t => t._id === techId);
  const [completed, total] = techCounts(techId);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Interview Prep Hub home">
          <span className="brand-mark">ip.</span>
          <span>interview<span className="brand-light">prep</span><small>YOUR STUDY SPACE</small></span>
        </a>
        <div className="sidebar-heading"><span>YOUR ROADMAP</span><span>{techTopics.length} topics</span></div>
        <div className="sidebar-intro">Make progress, one topic at a time.</div>
        <nav className="topic-nav" aria-label="Topics">
          {techTopics.map((t, index) => (
            <button key={t._id} className={t._id === topicId ? 'topic-button on' : 'topic-button'} onClick={() => setTopicId(t._id)} aria-current={t._id === topicId ? 'page' : undefined}>
              <span className="topic-number">{String(t.dayNumber || index + 1).padStart(2, '0')}</span>
              <span className="topic-name">{t.name}<small>{topicDone(t._id)} / {t.questionCount} completed</small></span>
              <span className="topic-arrow" aria-hidden="true">›</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-note"><span className="note-icon">✦</span><div><strong>Keep showing up.</strong><p>Every question is a step closer to your next opportunity.</p></div></div>
      </aside>

      <main className="main-content">
        <header className="topbar"><div><span className="eyebrow">YOUR LEARNING SPACE</span><p>Interview preparation, made simpler.</p></div><span className="topbar-badge"><span /> Your practice hub</span></header>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy"><span className="hero-label"><span /> YOUR NEXT CHAPTER STARTS HERE</span><h1 id="hero-title">A little practice.<br /><em>A lot more confidence.</em></h1><p>Build your skills, one question at a time. You&apos;ve got this.</p></div>
          <div className="hero-progress"><span>YOUR PROGRESS</span><strong>{completed}<small> / {total}</small></strong><p>questions completed</p><div className="hero-progress-track"><i style={{ width: `${total ? Math.min(100, (completed / total) * 100) : 0}%` }} /></div><small>Keep up the good work</small></div>
        </section>

        <section className="study-section" aria-label="Study material">
          <div className="section-heading"><div><span className="eyebrow">PICK UP WHERE YOU LEFT OFF</span><h2>Your practice space</h2><p>Choose a technology and dive into a topic.</p></div><span className="section-count">{techs.length} {techs.length === 1 ? 'technology' : 'technologies'}</span></div>
          <nav className="tech-nav" aria-label="Technologies">
            {techs.map(t => {
              const [c, n] = techCounts(t._id);
              return <button key={t._id} className={t._id === techId ? 'on' : ''} onClick={() => setTechId(t._id)} aria-pressed={t._id === techId}>{t.name}<span>{c}/{n}</span></button>;
            })}
          </nav>
          <div className="workspace">
            <div className="workspace-heading"><div><span className="eyebrow">{activeTech?.name} / {topic?.dayNumber ? `DAY ${topic.dayNumber}` : 'TOPIC'}</span><h2>{topic?.name || 'Choose a topic'}</h2><p>{topic?.description || 'Explore the questions below and learn at your own pace.'}</p></div><div className="topic-progress"><strong>{topic ? topicDone(topic._id) : 0}<span> / {topic?.questionCount || 0}</span></strong><small>completed</small><div className="prog"><i style={{ width: `${Math.min(100, pct)}%` }} /></div></div></div>
            <div className="bar">
              <input aria-label="Search questions" type="search" placeholder="Search questions, topics, or keywords..." value={search} onChange={e => setSearch(e.target.value)} />
              <select aria-label="Filter by difficulty" value={diff} onChange={e => setDiff(e.target.value)}><option value="">All levels</option><option>beginner</option><option>intermediate</option><option>advanced</option></select>
              <select aria-label="Filter by question type" value={cat} onChange={e => setCat(e.target.value)}><option value="">All types</option><option>conceptual</option><option>coding</option><option>output-based</option><option>scenario-based</option></select>
            </div>
            <div className="filter-bottom"><label><input type="checkbox" checked={pending} onChange={e => setPending(e.target.checked)} /> Show pending only</label><button className="lang" onClick={toggleLanguage}>Language: <strong>{lang === 'en' ? 'English' : 'हिंदी'}</strong> <span aria-hidden="true">⌄</span></button></div>
            {lang === 'hi' && <p className="msg">Hindi translations load when you open a question.</p>}
            {err && <p className="msg err" role="alert">{err}</p>}
            {loading && <p className="msg">Loading questions…</p>}
            {!loading && !list.length && <p className="msg">No questions found. Try changing your filters.</p>}
            {!loading && list.some(q => q.category !== 'coding') && <div className="list-heading"><h3>Questions</h3><span>{list.filter(q => q.category !== 'coding').length} to explore</span></div>}
            {!loading && list.filter(q => q.category !== 'coding').map(renderItem)}
            {!loading && list.some(q => q.category === 'coding') && <div className="list-heading"><h3>Practice tasks</h3><span>Put your knowledge to work</span></div>}
            {!loading && list.filter(q => q.category === 'coding').map(renderItem)}
          </div>
        </section>
        <footer>Made for your next big opportunity. <span>Keep learning, keep growing.</span></footer>
      </main>
    </div>
  );
}
