# 📖 Dogear — AI-Powered PDF Reader

Dogear is an intelligent PDF reading application that combines a modern PDF reader with AI-powered explanations. It allows users to read documents, select confusing passages, and get contextual explanations using AI without leaving the reading experience.

Built with React, Node.js, Express, MongoDB, and Groq.

## ✨ Features

- **PDF Reading:** Load and read PDF documents directly in the browser.
- **Page Navigation:** Navigate between pages with an integrated page counter.
- **Text Selection:** Select any passage within a PDF.
- **AI-Powered Explanations:** Get contextual explanations of selected text using Groq AI.
- **Context-Aware AI:** Explanations consider the selected passage and surrounding page content.
- **Reading Progress:** Automatically saves reading progress with debounced updates.
- **Interactive UI:** Floating Explain button and explanation popup.
- **Error Handling:** Loading states, error messages, and copy-to-clipboard functionality.
- **Authentication:** Protected backend functionality for authenticated users.

## 🛠️ Tech Stack

### Frontend
- React.js
- JavaScript
- React-PDF
- CSS

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose
- JWT Authentication

### AI Integration
- Groq API
- OpenAI-compatible Chat Completions API
- Model: `openai/gpt-oss-120b`

## 🏗️ Project Structure

```text
Dogear/
│
├── backend/
│   ├── services/
│   │   └── ai.js
│   ├── routes/
│   ├── models/
│   ├── middleware/
│   ├── server.js
│   └── package.json
│
├── frontend/
│   ├── src/
│   ├── public/
│   └── package.json
│
└── README.md
```

## ⚙️ Getting Started

Follow these instructions to run Dogear locally.

### 1. Clone the Repository

```bash
git clone https://github.com/kishan4906/Dogear.git
```

```bash
cd Dogear
```

### 2. Setup Backend

```bash
cd backend
npm install
```

Create a `.env` file inside the backend directory:

```env
PORT=5000

MONGO_URI=your_mongodb_connection_string

JWT_SECRET=your_jwt_secret

CLIENT_ORIGIN=http://localhost:5173

TURNSTILE_SECRET=your_turnstile_secret

AI_PROVIDER=groq
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
```

Start the backend:

```bash
npm run dev
```

### 3. Setup Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend will run at:

```text
http://localhost:5173
```

The backend runs at:

```text
http://localhost:5000
```

## 🤖 How AI Explanations Work

Dogear integrates Groq to provide contextual explanations of selected PDF text.

The workflow:

1. The user opens a PDF document.
2. The user selects a passage they want to understand.
3. A floating Explain button appears.
4. The selected passage and surrounding page context are sent to the backend.
5. The backend validates the request and invokes the AI service.
6. Groq generates a contextual explanation.
7. The explanation is displayed in an interactive popup.

### AI API Endpoint

```http
POST /books/:id/explain
```

Request body:

```json
{
  "passage": "Selected text from the PDF",
  "pageText": "Surrounding page content"
}
```

Response:

```json
{
  "explanation": "AI-generated explanation of the selected passage."
}
```

The explanation endpoint includes authentication, input validation, and rate limiting.

## 🔐 Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Backend server port |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | JWT authentication secret |
| `CLIENT_ORIGIN` | Frontend origin |
| `TURNSTILE_SECRET` | Cloudflare Turnstile secret |
| `AI_PROVIDER` | AI provider selection |
| `GROQ_API_KEY` | Groq API key |
| `GROQ_MODEL` | Groq model identifier |

**Important:** Never commit your `.env` file or expose API keys publicly.

## 🚀 Future Improvements

- AI-generated document summaries.
- Chat with entire PDF documents.
- Bookmarking important passages.
- Personal notes and annotations.
- Improved document organization.
- More advanced AI-powered reading assistance.

## 👨‍💻 Author

**Kishan Kushwaha**

- GitHub: [@kishan4906](https://github.com/kishan4906)

---

*Dogear — Making complex reading simpler with AI.*
