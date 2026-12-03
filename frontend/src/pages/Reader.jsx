import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { api } from '../api';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const SAVE_DELAY_MS = 1000;

export default function Reader() {
  const { id } = useParams();

  const [book, setBook] = useState(null);
  const [fileUrl, setFileUrl] = useState(null);
  const [numPages, setNumPages] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  // AI states
  const [selection, setSelection] = useState(null);
  const [explanation, setExplanation] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const pendingSave = useRef(null);
  const numPagesRef = useRef(null);
  const requestId = useRef(0); // lets us ignore AI answers that arrive after the panel was closed

  useEffect(() => {
    numPagesRef.current = numPages;
  }, [numPages]);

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

  // Save reading progress
  const saveProgress = useCallback(
    (p) =>
      api(`/books/${id}/progress`, {
        method: 'PATCH',
        body: {
          lastPage: p,
          pageCount: numPagesRef.current,
        },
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
      if (pendingSave.current) {
        saveProgress(pendingSave.current);
      }
    };
  }, [saveProgress]);

  function onDocumentLoadSuccess({ numPages }) {
    setNumPages(numPages);
    setPage((p) => Math.min(Math.max(p, 1), numPages));
  }

  const goTo = useCallback(
    (p) =>
      setPage((cur) =>
        numPagesRef.current
          ? Math.min(Math.max(p ?? cur, 1), numPagesRef.current)
          : cur
      ),
    []
  );

  // Detect selected PDF text
  useEffect(() => {
    function handleSelection() {
      setTimeout(() => {
        const selected = window.getSelection();

        if (!selected || selected.isCollapsed) {
          setSelection(null);
          return;
        }

        const passage = selected.toString().trim();

        if (passage.length < 3 || passage.length > 3000) {
          setSelection(null);
          return;
        }

        const range = selected.getRangeAt(0);

        const node = range.commonAncestorContainer;

        const element =
          node.nodeType === Node.ELEMENT_NODE
            ? node
            : node.parentElement;

        const pdfPage = element?.closest('.react-pdf__Page');

        if (!pdfPage) {
          setSelection(null);
          return;
        }

        const textLayer = pdfPage.querySelector('.textLayer');

        const pageText = textLayer?.innerText || '';

        const rect = range.getBoundingClientRect();

        setSelection({
          passage,
          pageText,
          position: {
            top: Math.min(rect.bottom + 8, window.innerHeight - 60),
            left: Math.max(
              10,
              Math.min(rect.left, window.innerWidth - 150)
            ),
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

  // Request AI explanation
  async function explainSelectedText() {
    if (!selection || aiLoading) return;

    const thisRequest = ++requestId.current;
    setAiLoading(true);
    setAiError('');
    setExplanation('');

    try {
      const data = await api(`/books/${id}/explain`, {
        method: 'POST',
        body: {
          passage: selection.passage,
          pageText: selection.pageText,
        },
      });

      if (thisRequest !== requestId.current) return; // panel was closed meanwhile
      setExplanation(data.explanation);

    } catch (err) {
      if (thisRequest !== requestId.current) return;
      setAiError(err.message || 'Could not generate explanation.');

    } finally {
      if (thisRequest === requestId.current) setAiLoading(false);
    }
  }

  // Keyboard navigation
  useEffect(() => {
    function onKey(e) {
      if (e.target.tagName === 'INPUT') return;

      if (e.key === 'ArrowRight') {
        setPage((p) => Math.min(p + 1, numPagesRef.current || p));
      }

      if (e.key === 'ArrowLeft') {
        setPage((p) => Math.max(p - 1, 1));
      }
    }

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (error) {
    return (
      <div className="card narrow">
        <p className="error">{error}</p>
        <Link to="/">Back to library</Link>
      </div>
    );
  }

  if (!book || !fileUrl) {
    return <div className="card narrow"><p>Loading...</p></div>;
  }

  return (
    <div className="reader">

      <header className="row toolbar">
        <Link to="/">&larr; Library</Link>

        <strong>{book.title}</strong>

        <span className="row gap">
          <button onClick={() => goTo(page - 1)} disabled={page <= 1}>
            Prev
          </button>

          <input
            className="page-input"
            type="number"
            min={1}
            max={numPages || undefined}
            value={page}
            onChange={(e) =>
              e.target.value && goTo(Number(e.target.value))
            }
          />

          <span>/ {numPages ?? '...'}</span>

          <button
            onClick={() => goTo(page + 1)}
            disabled={!numPages || page >= numPages}
          >
            Next
          </button>
        </span>
      </header>

      <Document
        file={fileUrl}
        onLoadSuccess={onDocumentLoadSuccess}
        onLoadError={(e) =>
          setError(`Could not display the PDF: ${e.message}`)
        }
        loading={<p>Rendering...</p>}
      >
        <Page
          pageNumber={page}
          width={Math.min(900, window.innerWidth - 32)}
        />
      </Document>

      {/* Floating Explain Button */}

      {selection && (
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={explainSelectedText}
          disabled={aiLoading}
          style={{
            position: 'fixed',
            top: selection.position.top,
            left: selection.position.left,
            zIndex: 1000,
            background: '#4f46e5',
            color: 'white',
            border: 'none',
            borderRadius: '9px',
            padding: '10px 16px',
            cursor: 'pointer',
            fontWeight: '600',
            boxShadow: '0 4px 14px rgba(0,0,0,0.2)',
          }}
        >
          {aiLoading ? 'Thinking...' : '✨ Explain'}
        </button>
      )}

      {/* AI Explanation Panel */}

      {(explanation || aiLoading || aiError) && (
        <div
          style={{
            position: 'fixed',
            right: '24px',
            bottom: '24px',
            width: 'min(380px, calc(100vw - 48px))',
            maxHeight: '60vh',
            overflowY: 'auto',
            background: '#ffffff',
            color: '#222',
            padding: '20px',
            borderRadius: '14px',
            boxShadow: '0 8px 35px rgba(0,0,0,0.2)',
            zIndex: 1100,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
            }}
          >
            <strong>✨ Dogear AI Assistant</strong>

            <button
              onClick={() => {
                requestId.current++; // ignore any answer still on its way
                setAiLoading(false);
                setExplanation('');
                setAiError('');
                setSelection(null);
              }}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontSize: '20px',
              }}
            >
              ×
            </button>
          </div>

          {aiLoading && <p>Thinking...</p>}

          {aiError && (
            <p style={{ color: '#dc2626' }}>{aiError}</p>
          )}

          {explanation && (
            <>
              <p style={{ lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
                {explanation}
              </p>

              <button
                onClick={() =>
                  navigator.clipboard.writeText(explanation)
                }
              >
                Copy explanation
              </button>
            </>
          )}
        </div>
      )}

    </div>
  );
}