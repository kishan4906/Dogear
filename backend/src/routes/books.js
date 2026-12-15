const fs = require('fs');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const Book = require('../models/Book');
const requireAuth = require('../middleware/requireAuth');
const { uploadPdf, assertRealPdf, UPLOAD_DIR } = require('../middleware/upload');
const { aiLimiter } = require('../middleware/rateLimit');
const { explainPassage, TASKS } = require('../services/ai');

const router = express.Router();

// Every route below requires a logged-in user.
router.use(requireAuth);

// Finds a book only if it belongs to the current user.
// Returns null for "not found" AND "not yours", so we never reveal that
// someone else's book exists.
async function findOwnedBook(req) {
  if (!mongoose.isValidObjectId(req.params.id)) return null;
  return Book.findOne({ _id: req.params.id, owner: req.userId });
}

function removeFile(storedName) {
  return fs.promises.unlink(path.join(UPLOAD_DIR, storedName)).catch((err) => {
    if (err.code !== 'ENOENT') console.error('File delete error:', err.message);
  });
}

// Upload a PDF
router.post('/', uploadPdf, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded (field name must be "file")' });

  try {
    if (!(await assertRealPdf(req.file.path))) {
      await removeFile(req.file.filename);
      return res.status(400).json({ error: 'File is not a valid PDF' });
    }

    const defaultTitle = req.file.originalname.replace(/\.pdf$/i, '');
    const title = (req.body.title || '').trim() || defaultTitle;

    const book = await Book.create({
      owner: req.userId,
      title,
      originalName: req.file.originalname,
      storedName: req.file.filename,
      fileSize: req.file.size,
    });

    res.status(201).json({ book });
  } catch (err) {
    console.error('Create book error:', err.message);
    await removeFile(req.file.filename);
    res.status(500).json({ error: 'Something went wrong' });
  }
});

// List the current user's books
router.get('/', async (req, res) => {
  const books = await Book.find({ owner: req.userId })
    .select('title fileSize pageCount lastPage createdAt updatedAt')
    .sort({ updatedAt: -1 });
  res.json({ books });
});

// Get one book's details (the reader needs lastPage to resume)
router.get('/:id', async (req, res) => {
  const book = await findOwnedBook(req);
  if (!book) return res.status(404).json({ error: 'Book not found' });
  res.json({ book });
});

// Download the PDF itself (only for its owner)
router.get('/:id/file', async (req, res) => {
  const book = await findOwnedBook(req);
  if (!book) return res.status(404).json({ error: 'Book not found' });

  res.type('application/pdf');
  res.sendFile(path.join(UPLOAD_DIR, book.storedName), (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'File missing on server' });
  });
});

// Save reading position (and page count, once the frontend knows it)
router.patch('/:id/progress', async (req, res) => {
  const book = await findOwnedBook(req);
  if (!book) return res.status(404).json({ error: 'Book not found' });

  const { lastPage, pageCount } = req.body;

  if (!Number.isInteger(lastPage) || lastPage < 1) {
    return res.status(400).json({ error: 'lastPage must be an integer >= 1' });
  }
  if (pageCount !== undefined && (!Number.isInteger(pageCount) || pageCount < 1)) {
    return res.status(400).json({ error: 'pageCount must be an integer >= 1' });
  }

  const knownPageCount = pageCount ?? book.pageCount;
  if (knownPageCount && lastPage > knownPageCount) {
    return res.status(400).json({ error: 'lastPage is beyond the last page of the book' });
  }

  book.lastPage = lastPage;
  if (pageCount !== undefined) book.pageCount = pageCount;
  await book.save();

  res.json({ book: { id: book.id, lastPage: book.lastPage, pageCount: book.pageCount } });
});

// AI help for the page being read. task: explain (default) | summarize | keypoints | ask
router.post('/:id/explain', aiLimiter, async (req, res) => {
  const book = await findOwnedBook(req);
  if (!book) return res.status(404).json({ error: 'Book not found' });

  const task = req.body.task === undefined ? 'explain' : req.body.task;
  if (!TASKS.includes(task)) return res.status(400).json({ error: 'Unknown task' });

  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const passage = text(req.body.passage);
  const question = text(req.body.question);
  const pageText = text(req.body.pageText).slice(0, 6000);

  if (task === 'explain' && (passage.length < 3 || passage.length > 3000)) {
    return res.status(400).json({ error: 'Select between 3 and 3000 characters' });
  }
  if (task === 'ask' && (question.length < 3 || question.length > 500)) {
    return res.status(400).json({ error: 'Ask a question between 3 and 500 characters' });
  }
  if (task !== 'explain' && pageText.length < 20) {
    return res.status(400).json({ error: 'This page has no readable text (it may be a scanned image)' });
  }

  try {
    const explanation = await explainPassage({
      title: book.title,
      task,
      passage: task === 'explain' ? passage : '',
      question: task === 'ask' ? question : '',
      pageText,
    });
    if (!explanation) return res.status(502).json({ error: 'The AI returned an empty answer, try again' });
    res.json({ explanation });
  } catch (err) {
    console.error('AI error:', err.status || '', err.message);
    if (err.code === 'AI_NOT_CONFIGURED') {
      return res.status(503).json({ error: 'The AI assistant is not configured on the server' });
    }
    if (err.status === 429) {
      return res.status(503).json({ error: 'The AI service is busy, try again shortly' });
    }
    res.status(502).json({ error: 'Could not get an answer, try again' });
  }
});

// Delete a book and its file
router.delete('/:id', async (req, res) => {
  const book = await findOwnedBook(req);
  if (!book) return res.status(404).json({ error: 'Book not found' });

  await removeFile(book.storedName);
  await book.deleteOne();
  res.status(204).end();
});

module.exports = router;
