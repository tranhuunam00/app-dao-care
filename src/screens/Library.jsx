import React, { useEffect, useState } from 'react';
import { Activity, Bookmark, BookOpen, Search } from 'lucide-react';
import { useApp } from '../AppContext';
import { Sheet, Tag, TopBar } from '../components/ui';
import { LIBRARY_TOPICS, LIBRARY_TYPES } from '../data/library';
import { TOOLS } from '../data/screeningTools';
import { readLocal, writeLocal } from '../lib/localStore';
import { apiService } from '../services/api';

const BOOKMARK_KEY = 'library-bookmarks';
const KIND_TO_TYPE = { ARTICLE: 'article', SEASON: 'guide', INFOGRAPHIC: 'infographic' };
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();

function fromCms(c) {
  const reviewer = c.reviewer?.fullName ? `${c.reviewer.fullName} thẩm định` : 'Đội ngũ y khoa D-CARE';
  const blocks = [...(c.body || [])];
  if (!blocks.length && c.summary) blocks.push(c.summary);
  if (c.bullets?.length) blocks.push({ list: c.bullets });
  if (c.steps?.length) blocks.push({ list: c.steps.map((s) => (s.text ? `${s.title}: ${s.text}` : s.title)) });
  return {
    id: c.slug || c.id,
    type: KIND_TO_TYPE[c.kind] || 'article',
    topic: c.filterTopic || c.topic || 'Bệnh mạn tính',
    minutes: c.readingMinutes || 5,
    featured: Boolean(c.isFeatured),
    title: c.title,
    author: c.months ? `Cẩm nang · ${c.months}` : reviewer,
    body: blocks,
  };
}

function ArticleBody({ article }) {
  return (
    <div className="article-body">
      {(article.body || []).map((block, i) => {
        if (typeof block === 'string') return <p key={i}>{block}</p>;
        if (block.heading) return <h3 key={i} style={{ margin: '10px 0 4px', fontSize: 16 }}>{block.heading}</h3>;
        if (block.list?.length) {
          return (
            <ol key={i}>
              {block.list.map((li) => (
                <li key={li}>{li}</li>
              ))}
            </ol>
          );
        }
        return null;
      })}
      <p className="hint">Nội dung tham khảo, không thay thế tư vấn của bác sĩ.</p>
    </div>
  );
}

export default function Library({ params = {} }) {
  const { go } = useApp();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [type, setType] = useState('article');
  const [topic, setTopic] = useState('Tất cả');
  const [q, setQ] = useState('');
  const [marks, setMarks] = useState(() => readLocal(BOOKMARK_KEY, []));
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    apiService
      .getWebsiteContents()
      .then((list) => {
        if (cancelled) return;
        const mapped = Array.isArray(list) ? list.filter((c) => KIND_TO_TYPE[c.kind]).map(fromCms) : [];
        setItems(mapped);
        if (params.article) {
          const match = mapped.find((a) => a.id === params.article);
          if (match) setOpen(match);
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err?.message || 'Không tải được nội dung thư viện.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [params.article]);

  const toggleMark = (id) => {
    const next = marks.includes(id) ? marks.filter((m) => m !== id) : [...marks, id];
    setMarks(next);
    writeLocal(BOOKMARK_KEY, next);
  };

  const query = norm(q);
  const list = items.filter(
    (a) => a.type === type && (topic === 'Tất cả' || a.topic === topic) && (!query || norm(`${a.title} ${a.topic}`).includes(query)),
  );
  const tools = TOOLS.filter((t) => !query || norm(`${t.title} ${t.group}`).includes(query));
  const featured = list.find((a) => a.featured) || (list.length ? list[0] : null);
  const rest = list.filter((a) => a !== featured);

  const Mark = ({ id, dark }) => (
    <span
      role="button"
      tabIndex={0}
      className={`bookmark-btn${marks.includes(id) ? ' is-on' : ''}`}
      style={dark && !marks.includes(id) ? { background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,.3)' } : undefined}
      aria-label={marks.includes(id) ? 'Bỏ lưu' : 'Lưu bài'}
      onClick={(e) => {
        e.stopPropagation();
        toggleMark(id);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.stopPropagation(), toggleMark(id))}
    >
      <Bookmark size={17} fill={marks.includes(id) ? 'currentColor' : 'none'} />
    </span>
  );

  return (
    <div className="screen">
      <TopBar back title="Thư viện sức khỏe" sub="Cùng nội dung với website D-CARE" />

      <label className="search">
        <Search size={19} />
        <input className="input" placeholder="Tìm bài viết, cẩm nang, công cụ..." value={q} onChange={(e) => setQ(e.target.value)} />
      </label>

      <div className="segmented" role="tablist">
        {LIBRARY_TYPES.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={type === t.key} className={type === t.key ? 'is-active' : ''} onClick={() => setType(t.key)} style={{ fontSize: 14 }}>
            {t.label}
          </button>
        ))}
      </div>

      {type !== 'screening' && (
        <div className="chips">
          {LIBRARY_TOPICS.map((t) => (
            <button key={t} type="button" className={`member-chip${topic === t ? ' is-active' : ''}`} style={{ paddingLeft: 16 }} onClick={() => setTopic(t)}>
              {t}
            </button>
          ))}
        </div>
      )}

      {type === 'screening' ? (
        tools.map((t) => (
          <button key={t.id} type="button" className="article-row" onClick={() => go('screening', { tool: t.id })}>
            <span className="article-row__thumb">
              <Activity size={22} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="article-row__cat">
                {t.group} · {t.duration}
              </span>
              <span className="article-row__title" style={{ display: 'block' }}>
                {t.title}
              </span>
            </span>
          </button>
        ))
      ) : (
        <>
          {featured && (
            <button type="button" className="feature-article" onClick={() => setOpen(featured)}>
              <span className="feature-article__media">
                <Tag tone="mint">{featured.topic}</Tag>
              </span>
              <span className="feature-article__title">{featured.title}</span>
              <span className="feature-article__meta">
                {featured.author} · {featured.minutes} phút đọc
                <Mark id={featured.id} dark />
              </span>
            </button>
          )}
          {rest.map((a) => (
            <button key={a.id} type="button" className="article-row" onClick={() => setOpen(a)}>
              <span className="article-row__thumb">
                <BookOpen size={22} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="article-row__cat">
                  {a.topic} · {a.minutes} phút
                </span>
                <span className="article-row__title" style={{ display: 'block' }}>
                  {a.title}
                </span>
              </span>
              <Mark id={a.id} />
            </button>
          ))}
          {loading && <div className="empty">Đang tải thư viện sức khỏe...</div>}
          {!loading && loadError && <div className="alert alert--error">{loadError}</div>}
          {!loading && !loadError && !list.length && <div className="empty">Không có nội dung phù hợp.</div>}
        </>
      )}

      {open && (
        <Sheet title={open.title} onClose={() => setOpen(null)}>
          <span className="article-row__cat">
            {open.topic} · {open.author} · {open.minutes} phút đọc
          </span>
          <ArticleBody article={open} />
        </Sheet>
      )}
    </div>
  );
}
