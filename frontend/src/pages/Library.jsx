import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';

function formatSize(bytes) {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

export default function Library() {
  const { logout } = useAuth();
  const fileInput = useRef(null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function loadBooks() {
    try {
      const data = await api('/books');
      setBooks(data.books);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    api('/books')
      .then((data) => { if (!cancelled) setBooks(data.books); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function handleUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    setError('');
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file); // field name must match upload.single('file') on the backend
      await api('/books', { method: 'POST', form });
      await loadBooks();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      fileInput.current.value = ''; // allow picking the same file again
    }
  }

  async function handleDelete(book) {
    if (!window.confirm(`Delete "${book.title}"? This cannot be undone.`)) return;
    try {
      await api(`/books/${book._id}`, { method: 'DELETE' });
      setBooks((prev) => prev.filter((b) => b._id !== book._id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="card">
      <header className="row">
        <h1>My library</h1>
        <button className="link" onClick={logout}>Log out</button>
      </header>

      <input ref={fileInput} type="file" accept="application/pdf" onChange={handleUpload} hidden />
      <button onClick={() => fileInput.current.click()} disabled={uploading}>
        {uploading ? 'Uploading...' : 'Upload a PDF'}
      </button>

      {error && <p className="error">{error}</p>}
      {loading && <p>Loading...</p>}
      {!loading && books.length === 0 && <p>No books yet. Upload your first PDF.</p>}

      <ul className="books">
        {books.map((b) => (
          <li key={b._id} className="row">
            <div>
              <Link to={`/read/${b._id}`}><strong>{b.title}</strong></Link>
              <div className="muted">
                {formatSize(b.fileSize)}
                {b.pageCount ? ` · page ${b.lastPage} of ${b.pageCount}` : ' · not opened yet'}
              </div>
            </div>
            <button className="link danger" onClick={() => handleDelete(b)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
