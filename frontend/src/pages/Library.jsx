import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import AppShell from '../components/AppShell';
import Cover from '../components/Cover';
import { More, Plus, Search, Trash } from '../components/icons';
import { formatSize, prettyTitle } from '../lib/format';
import './Library.css';

const SORTS = {
  recent: (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt),
  added: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  title: (a, b) => prettyTitle(a.title).localeCompare(prettyTitle(b.title)),
};

export default function Library() {
  const fileInput = useRef(null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('recent');
  const [menuId, setMenuId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api('/books')
      .then((data) => { if (!cancelled) setBooks(data.books); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  // Close the book menu on outside click or Escape.
  useEffect(() => {
    if (!menuId) return;
    const onDown = (e) => { if (!e.target.closest('.dg-menu, .dg-kebab')) setMenuId(null); };
    const onKey = (e) => { if (e.key === 'Escape') setMenuId(null); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuId]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books
      .filter((b) => !q || prettyTitle(b.title).toLowerCase().includes(q))
      .sort(SORTS[sort]);
  }, [books, query, sort]);

  async function handleUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    setError('');
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file); // field name must match upload.single('file') on the backend
      await api('/books', { method: 'POST', form });
      const data = await api('/books');
      setBooks(data.books);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      fileInput.current.value = ''; // allow picking the same file again
    }
  }

  async function handleDelete(book) {
    setMenuId(null);
    if (!window.confirm(`Delete "${prettyTitle(book.title)}"? This cannot be undone.`)) return;
    try {
      await api(`/books/${book._id}`, { method: 'DELETE' });
      setBooks((prev) => prev.filter((b) => b._id !== book._id));
    } catch (err) {
      setError(err.message);
    }
  }

  const topbar = (
    <>
      <label className="dg-search">
        <Search size={16} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your library"
          aria-label="Search your library"
        />
      </label>
      <select className="dg-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort books">
        <option value="recent">Recently read</option>
        <option value="added">Recently added</option>
        <option value="title">Title A to Z</option>
      </select>
    </>
  );

  return (
    <AppShell topbar={topbar}>
      <div className="dg-pagehead">
        <h1>Library</h1>
        {!loading && <span>({books.length})</span>}
      </div>

      {error && (
        <div className="dg-error" role="alert">
          <span>{error}</span>
          <button className="icon-btn" onClick={() => setError('')} aria-label="Dismiss">&times;</button>
        </div>
      )}

      <input ref={fileInput} type="file" accept="application/pdf" onChange={handleUpload} hidden />

      {loading ? (
        <div className="dg-grid" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="dg-skel"><div className="dg-skel-tile" /><div className="dg-skel-line" /><div className="dg-skel-line short" /></div>
          ))}
        </div>
      ) : (
        <>
          <div className="dg-grid">
            {visible.map((book) => (
              <article key={book._id} className="dg-book">
                <div className="dg-tile">
                  <Link className="dg-cover-link" to={`/read/${book._id}`} aria-label={`Open ${prettyTitle(book.title)}`}>
                    <Cover title={book.title} />
                  </Link>
                  <Link className="dg-read" to={`/read/${book._id}`} tabIndex={-1}>
                    {book.pageCount ? 'Continue reading' : 'Read book'}
                  </Link>
                  <button
                    className={`dg-kebab icon-btn${menuId === book._id ? ' open' : ''}`}
                    onClick={() => setMenuId(menuId === book._id ? null : book._id)}
                    aria-label="Book options"
                    aria-haspopup="menu"
                    aria-expanded={menuId === book._id}
                  >
                    <More size={16} />
                  </button>
                  {menuId === book._id && (
                    <div className="dg-menu" role="menu">
                      <button role="menuitem" onClick={() => handleDelete(book)}><Trash size={15} /> Delete</button>
                    </div>
                  )}
                </div>

                <h3 title={prettyTitle(book.title)}>{prettyTitle(book.title)}</h3>
                <p className="dg-meta">
                  {book.pageCount ? `Page ${book.lastPage} of ${book.pageCount}` : 'Not opened yet'} &middot; {formatSize(book.fileSize)}
                </p>
                {book.pageCount > 0 && (
                  <div className="dg-bar" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, Math.round((book.lastPage / book.pageCount) * 100))}%` }} />
                  </div>
                )}
              </article>
            ))}

            {!query.trim() && (
              <button className="dg-add" onClick={() => fileInput.current.click()} disabled={uploading}>
                <span className="dg-add-plus"><Plus size={22} /></span>
                {uploading ? 'Uploading...' : 'Add New Book'}
              </button>
            )}
          </div>

          {query.trim() && visible.length === 0 && (
            <p className="dg-hint">No books match &ldquo;{query.trim()}&rdquo;.</p>
          )}
          {!query.trim() && books.length === 0 && (
            <p className="dg-hint">Upload a PDF to get started. Dogear remembers the page you stopped on.</p>
          )}
        </>
      )}
    </AppShell>
  );
}
