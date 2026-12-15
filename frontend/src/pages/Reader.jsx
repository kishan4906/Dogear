import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { api } from '../api';
import Cover from '../components/Cover';
import {
  ArrowLeft, Check, ChevronLeft, ChevronRight, Copy, PanelLeft, Send, Sparkle, Trash, ZoomIn, ZoomOut,
} from '../components/icons';
import { prettyTitle } from '../lib/format';
import '../styles/theme.css';
import './Reader.css';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const SAVE_DELAY_MS = 1000;
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;
const MAX_PASSAGE = 3000;
const atLeast = (px) => typeof window !== 'undefined' && window.innerWidth >= px;

// Table of contents built from the PDF's own outline (bookmarks), if it has one.
function Toc({ items, onPick, depth = 0 }) {
  return (
    <ul className="dgr-toc">
      {items.slice(0, 200).map((item, i) => (
        <li key={`${depth}-${i}`}>
          <button style={{ paddingLeft: 8 + depth * 14 }} onClick={() => onPick(item.dest)}>
            {item.title}
          </button>
          {depth < 2 && item.items?.length > 0 && <Toc items={item.items} onPick={onPick} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  );
}

function Message({ m, onJump }) {
  const [copied, setCopied] = useState(false);

  if (m.role === 'user') {
    return (
      <div className="msg user">
        <div>{m.text}</div>
        {m.quote && <blockquote>{m.quote.length > 220 ? `${m.quote.slice(0, 220)}...` : m.quote}</blockquote>}
      </div>
    );
  }

  function copy() {
    navigator.clipboard?.writeText(m.text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div className="msg ai">
      {m.status === 'loading' && <span className="typing" aria-label="Thinking"><i /><i /><i /></span>}
      {m.status === 'error' && <div className="msg-err">{m.text}</div>}
      {m.status === 'done' && (
        <>
          <div className="msg-text">{m.text}</div>
          <div className="msg-foot">
            <button className="msg-tag" onClick={() => onJump(m.page)} title="Go to this page">Page {m.page}</button>
            <button className="icon-btn" onClick={copy} aria-label="Copy answer">
              {copied ? <Check size={15} /> : <Copy size={15} />}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function Reader() {
  const { id } = useParams();

  const [book, setBook] = useState(null);
  const [fileUrl, setFileUrl] = useState(null);
  const [numPages, setNumPages] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  const [zoom, setZoom] = useState(1);
  const [centerW, setCenterW] = useState(800);
  const [leftOpen, setLeftOpen] = useState(() => atLeast(1400));
  const [rightOpen, setRightOpen] = useState(() => atLeast(1100));
  const [outline, setOutline] = useState(null); // null = not loaded yet, [] = PDF has none

  const [selection, setSelection] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const pendingSave = useRef(null);
  const numPagesRef = useRef(null);
  const pageRef = useRef(1);
  const pdfRef = useRef(null);
  const centerRef = useRef(null);
  const msgsRef = useRef(null);
  const inputRef = useRef(null);
  const busyRef = useRef(false);
  const nextId = useRef(0);

  useEffect(() => {
    numPagesRef.current = numPages;
  }, [numPages]);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  // Load book and PDF
  useEffect(() => {
    let objectUrl;
    let cancelled = false;

    async function load() {
      try {
        const [{ book }, res] = await Promise.all([
          api(`/books/${id}`),
          api(`/books/${id}/file`, { raw: true }),
        ]);
        if (!res.ok) throw new Error('Could not load the PDF');
        const blob = await res.blob();
        if (cancelled) return;

        objectUrl = URL.createObjectURL(blob);
        setBook(book);
        setPage(book.lastPage);
        setFileUrl(objectUrl);
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    }
    load();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  // Save reading progress (debounced, and flushed when leaving)
  const saveProgress = useCallback(
    (p) =>
      api(`/books/${id}/progress`, {
        method: 'PATCH',
        body: { lastPage: p, pageCount: numPagesRef.current },
      }).catch(() => {}),
    [id]
  );

  useEffect(() => {
    if (!numPages) return;
    pendingSave.current = page;
    const timer = setTimeout(() => {
      saveProgress(page);
      pendingSave.current = null;
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [page, numPages, saveProgress]);

  useEffect(() => {
    return () => {
      if (pendingSave.current) saveProgress(pendingSave.current);
    };
  }, [saveProgress]);

  function onDocumentLoadSuccess(pdf) {
    pdfRef.current = pdf;
    setNumPages(pdf.numPages);
    setPage((p) => Math.min(Math.max(p, 1), pdf.numPages));
    pdf.getOutline().then((o) => setOutline(o || [])).catch(() => setOutline([]));
  }

  const goTo = useCallback(
    (p) =>
      setPage((cur) =>
        numPagesRef.current ? Math.min(Math.max(p ?? cur, 1), numPagesRef.current) : cur
      ),
    []
  );

  // A bookmark's destination can be a name or an explicit target; resolve it to a page number.
  async function goToDest(dest) {
    const pdf = pdfRef.current;
    if (!pdf || !dest) return;
    try {
      const explicit = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
      if (!explicit) return;
      const target = explicit[0];
      const index = typeof target === 'object' ? await pdf.getPageIndex(target) : target;
      goTo(index + 1);
    } catch {
      /* ignore broken bookmarks */
    }
  }

  // Keep the page sized to the middle column
  useEffect(() => {
    const el = centerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setCenterW(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, [book, fileUrl]);

  // Detect selected PDF text
  useEffect(() => {
    function handleSelection() {
      setTimeout(() => {
        const selected = window.getSelection();
        if (!selected || selected.isCollapsed || selected.rangeCount === 0) {
          setSelection(null);
          return;
        }

        const passage = selected.toString().trim();
        if (passage.length < 3 || passage.length > MAX_PASSAGE) {
          setSelection(null);
          return;
        }

        const range = selected.getRangeAt(0);
        const node = range.commonAncestorContainer;
        const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        const pdfPage = element?.closest('.react-pdf__Page');
        if (!pdfPage) {
          setSelection(null);
          return;
        }

        const rect = range.getBoundingClientRect();
        setSelection({
          passage,
          page: Number(pdfPage.dataset.pageNumber),
          position: {
            top: Math.min(rect.bottom + 8, window.innerHeight - 60),
            left: Math.max(10, Math.min(rect.left, window.innerWidth - 150)),
          },
        });
      }, 0);
    }

    document.addEventListener('mouseup', handleSelection);
    document.addEventListener('keyup', handleSelection);
    return () => {
      document.removeEventListener('mouseup', handleSelection);
      document.removeEventListener('keyup', handleSelection);
    };
  }, []);

  // Keyboard navigation
  useEffect(() => {
    function onKey(e) {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowRight') setPage((p) => Math.min(p + 1, numPagesRef.current || p));
      if (e.key === 'ArrowLeft') setPage((p) => Math.max(p - 1, 1));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Keep the newest chat message in view
  useEffect(() => {
    msgsRef.current?.scrollTo?.({ top: msgsRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  // The text of the page currently on screen (read from the rendered text layer)
  function getPageText() {
    const layer = centerRef.current?.querySelector(
      `.react-pdf__Page[data-page-number="${pageRef.current}"] .textLayer`
    );
    return layer?.innerText?.trim() || '';
  }

  // One AI request: explain a selection, summarize / key points for the page, or answer a question.
  async function runTask({ task, passage = '', question = '', userText, quote = '' }) {
    if (busyRef.current) return;

    const pageText = getPageText();
    const forPage = pageRef.current;
    const userId = ++nextId.current;
    const aiId = ++nextId.current;

    setRightOpen(true);
    setMessages((m) => [
      ...m,
      { id: userId, role: 'user', text: userText, quote },
      { id: aiId, role: 'ai', status: 'loading', text: '', page: forPage },
    ]);

    const finish = (patch) => setMessages((m) => m.map((x) => (x.id === aiId ? { ...x, ...patch } : x)));

    if (task !== 'explain' && pageText.length < 20) {
      finish({ status: 'error', text: 'This page has no readable text yet. If it is a scanned image, it cannot be read.' });
      return;
    }

    busyRef.current = true;
    setAiBusy(true);
    try {
      const data = await api(`/books/${id}/explain`, {
        method: 'POST',
        body: { task, passage, question, pageText },
      });
      finish({ status: 'done', text: data.explanation });
    } catch (err) {
      finish({ status: 'error', text: err.message || 'Could not get an answer.' });
    } finally {
      busyRef.current = false;
      setAiBusy(false);
    }
  }

  function explainSelection() {
    if (!selection) return;
    runTask({ task: 'explain', passage: selection.passage, userText: 'Explain this passage', quote: selection.passage });
    setSelection(null);
    window.getSelection()?.removeAllRanges();
  }

  function submitQuestion(e) {
    e?.preventDefault();
    const question = draft.trim();
    if (question.length < 3 || aiBusy) return;
    setDraft('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    runTask({ task: 'ask', question, userText: question });
  }

  function onDraftChange(e) {
    setDraft(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
  }

  if (error) {
    return (
      <div className="dg dgr-center-card">
        <p className="dgr-error">{error}</p>
        <Link to="/">Back to library</Link>
      </div>
    );
  }

  if (!book || !fileUrl) {
    return <div className="dg dgr-center-card"><p>Loading...</p></div>;
  }

  const title = prettyTitle(book.title);
  const pageWidth = Math.round(Math.max(280, Math.min(centerW, 960)) * zoom);
  const percent = numPages ? Math.round((page / numPages) * 100) : 0;
  const busyNow = aiBusy;

  return (
    <div className="dg dg-reader">
      <header className="dgr-top">
        <div className="dgr-top-left">
          <button className="icon-btn" onClick={() => setLeftOpen((o) => !o)} aria-label="Toggle contents" aria-pressed={leftOpen}>
            <PanelLeft />
          </button>
          <Link to="/" className="dgr-back"><ArrowLeft size={16} /> <span>Library</span></Link>
          <strong className="dgr-title" title={title}>{title}</strong>
        </div>

        <div className="dgr-top-center">
          <div className="dgr-pill">
            <button className="icon-btn" onClick={() => goTo(page - 1)} disabled={page <= 1} aria-label="Previous page"><ChevronLeft /></button>
            <input
              className="dgr-pageinput"
              type="number"
              min={1}
              max={numPages || undefined}
              value={page}
              aria-label="Page number"
              onChange={(e) => e.target.value && goTo(Number(e.target.value))}
            />
            <span className="dgr-pagecount">/ {numPages ?? '...'}</span>
            <button className="icon-btn" onClick={() => goTo(page + 1)} disabled={!numPages || page >= numPages} aria-label="Next page"><ChevronRight /></button>
          </div>
          <div className="dgr-pill dgr-zoom">
            <button className="icon-btn" onClick={() => setZoom((z) => Math.max(ZOOM_MIN, +(z - ZOOM_STEP).toFixed(2)))} disabled={zoom <= ZOOM_MIN} aria-label="Zoom out"><ZoomOut /></button>
            <span className="dgr-zoomlabel">{Math.round(zoom * 100)}%</span>
            <button className="icon-btn" onClick={() => setZoom((z) => Math.min(ZOOM_MAX, +(z + ZOOM_STEP).toFixed(2)))} disabled={zoom >= ZOOM_MAX} aria-label="Zoom in"><ZoomIn /></button>
          </div>
        </div>

        <div className="dgr-top-right">
          <button className={`dgr-aibtn${rightOpen ? ' on' : ''}`} onClick={() => setRightOpen((o) => !o)} aria-pressed={rightOpen}>
            <Sparkle size={16} /> Ask AI
          </button>
        </div>
      </header>

      <div className={`dgr-body${leftOpen ? '' : ' no-left'}${rightOpen ? '' : ' no-right'}`}>
        <aside className="dgr-left" aria-label="Contents">
          <div className="dgr-book">
            <div className="dgr-minicover"><Cover title={book.title} compact /></div>
            <div className="dgr-bookinfo">
              <strong title={title}>{title}</strong>
              <span>Page {page} of {numPages ?? '...'}</span>
            </div>
          </div>
          <div className="dgr-progress" aria-label={`${percent}% read`}><span style={{ width: `${percent}%` }} /></div>

          <h2 className="dgr-h2">Contents</h2>
          {outline === null && <p className="dgr-muted">Loading...</p>}
          {outline && outline.length === 0 && <p className="dgr-muted">This PDF has no table of contents.</p>}
          {outline && outline.length > 0 && <Toc items={outline} onPick={goToDest} />}
        </aside>

        <section className="dgr-center" ref={centerRef}>
          <div className="dgr-pagewrap">
            <Document
              file={fileUrl}
              onLoadSuccess={onDocumentLoadSuccess}
              onLoadError={(e) => setError(`Could not display the PDF: ${e.message}`)}
              loading={<p className="dgr-muted">Rendering...</p>}
            >
              <Page pageNumber={page} width={pageWidth} />
            </Document>
          </div>
        </section>

        <aside className="dgr-right" aria-label="Ask AI">
          <header className="dgr-ai-head">
            <span className="dgr-ai-title"><Sparkle size={17} /> Ask AI</span>
            {messages.length > 0 && (
              <button className="icon-btn" onClick={() => setMessages([])} aria-label="Clear conversation" title="Clear conversation"><Trash size={16} /></button>
            )}
          </header>

          <div className="dgr-msgs" ref={msgsRef} aria-live="polite">
            {messages.length === 0 ? (
              <div className="dgr-empty">
                <Sparkle size={26} />
                <p>Select any text in the book and click <strong>Explain</strong>, or ask a question about the page you are on.</p>
              </div>
            ) : (
              messages.map((m) => <Message key={m.id} m={m} onJump={goTo} />)
            )}
          </div>

          <div className="dgr-chips">
            <button className="dgr-chip" disabled={busyNow} onClick={() => runTask({ task: 'summarize', userText: 'Summarize this page' })}>Summarize this page</button>
            <button className="dgr-chip" disabled={busyNow} onClick={() => runTask({ task: 'keypoints', userText: 'Key points on this page' })}>Key points</button>
          </div>

          <form className="dgr-input" onSubmit={submitQuestion}>
            <textarea
              ref={inputRef}
              rows={1}
              value={draft}
              maxLength={500}
              placeholder="Ask anything about this page..."
              aria-label="Ask a question about this page"
              onChange={onDraftChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) submitQuestion(e);
              }}
            />
            <button className="dgr-send" type="submit" disabled={busyNow || draft.trim().length < 3} aria-label="Send"><Send size={16} /></button>
          </form>
        </aside>
      </div>

      {selection && selection.page === page && (
        <button
          className="dgr-explain"
          style={{ top: selection.position.top, left: selection.position.left }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={explainSelection}
          disabled={busyNow}
        >
          <Sparkle size={15} /> Explain
        </button>
      )}
    </div>
  );
}
