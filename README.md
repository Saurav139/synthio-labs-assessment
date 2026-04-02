# SynthIO Labs Assessment - AI Presentation Narrator

An AI-powered presentation platform that uses OpenAI's Realtime API to provide interactive, voice-controlled slide narration.

## Features

- **Interactive Narration**: AI that explains each slide with high-quality voices.
- **Voice Control**: Navigate through slides using natural voice commands like "next slide" or "go back".
- **Real-time Interaction**: Ask questions about the current slide and get instant, voice-enabled answers.
- **PowerPoint Support**: Upload `.pptx` files directly for processing.
- **Configurable Settings**: Choose your preferred voice agent and set slide limits.

## Tech Stack

- **Frontend**: Next.js 14, TailwindCSS, Lucide React
- **Backend**: FastAPI (Python), OpenAI Realtime API, `python-pptx`
- **Real-time Communication**: WebSockets with OpenAI Realtime protocol

## Getting Started

### 1. Prerequisites

- Node.js 18+
- Python 3.10+
- OpenAI API Key (with Realtime API access)

### 2. Setup Environment

Create a `.env.local` file in the `sample/` directory:
```env
OPENAI_API_KEY=your_key_here
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000
```

### 3. Run the Application

#### Start the Backend (Python)
```bash
cd synthio-labs/backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

#### Start the Frontend (Next.js)
```bash
cd sample
npm install
npm run dev
```

The application will be available at `http://localhost:3000`.

## Architecture

- **Stateless Narration**: Slide content is extracted on the client and passed to the AI to ensure reliability.
- **Realtime Session**: Ephemeral tokens are generated on the server for secure browser connection.
- **Dynamic Context**: The AI is aware of the current slide index and the total deck size.
