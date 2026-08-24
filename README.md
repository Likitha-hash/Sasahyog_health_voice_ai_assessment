# Sasahyog Health Voice AI — Technical Assessment

A JavaScript/TypeScript-only-stack implementation: React + Vite frontend and Node.js + Express + WebSocket backend.

## Architecture

Browser microphone → WebSocket → Node.js → OpenAI STT → OpenAI LLM → OpenAI TTS → WebSocket → browser audio.

The app uses turn-based voice interaction (push-to-talk), which is explicitly acceptable in the assessment. Conversation messages are stored in the WebSocket session and passed to the LLM on every turn, so the agent can adapt and avoid losing context. Ending the call generates a structured report from the collected conversation.

## APIs used

- OpenAI `gpt-4o-mini` for conversation and report generation
- OpenAI `gpt-4o-mini-transcribe` for speech-to-text
- OpenAI `gpt-4o-mini-tts` for text-to-speech
- WebSocket (`ws`) for real-time-oriented turn transport

## Requirements

- Node.js 20+ recommended
- An OpenAI API key
- A modern browser with microphone permission

## Setup

### Backend

```powershell
cd backend
npm install
copy .env.example .env
```

Open `backend/.env` and set:

```text
OPENAI_API_KEY=your_real_key
PORT=5000
```

Start:

```powershell
npm start
```

Expected:

```text
Backend running at http://localhost:5000
```

### Frontend

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL, normally `http://localhost:5173`.

## How to test

1. Start backend first.
2. Start frontend.
3. Enter a name and click **Start Call**.
4. Allow microphone permission.
5. The AI greets you and asks the first screening question.
6. Click **Start Speaking**, answer, then click **Stop & Send**.
7. Wait for transcription → AI response → generated audio.
8. Continue several turns.
9. Click **End Call** and review the structured report.

## Failure handling

- Missing API key stops backend startup with a clear message.
- WebSocket connection errors are displayed in the UI.
- Empty/unclear STT results ask the user to try again.
- Temporary audio files are deleted after processing.
- API/processing errors are sent as user-visible WebSocket errors.
- Incomplete calls still produce a report and mark missing fields as `Not provided`.

## Scope / limitations

This is an intentionally scoped take-home implementation. It uses turn-based push-to-talk rather than full-duplex WebRTC. With more time, I would add streaming STT/TTS, interruption/barge-in, stronger audio format validation, authentication/rate limiting, persistent sessions, automated tests, observability, and production deployment.

## Security

Never commit `.env` or API keys. The repository should contain only `.env.example`.

## Medical safety

This application is a basic screening assistant and does not provide medical diagnosis. The UI and prompts instruct users to seek professional/emergency care when appropriate.
