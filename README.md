<div align="center">
<img width="1200" height="475" alt="CMT Online Record" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# CMT Online Recorder - Web Application

Screen and webcam recording web app built with React, TypeScript, and Vite.

## Features

- Screen recording in browser
- Webcam overlay with layout controls
- Audio controls and enhancement toggles
- Drawing and annotation tools
- Recording profiles and settings persistence
- Optional AI features (Gemini API key)

## Prerequisites

- Node.js 22.12.0 or higher
- npm
- Chrome or Edge (recommended)

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional: create `.env.local` for AI features:
   ```bash
   cp .env.example .env.local
   ```
3. Start development server:
   ```bash
   npm run dev
   ```
4. Open the local URL shown in terminal and grant camera/microphone/screen permissions.

## Build

```bash
npm run build
npm run preview
```

## Environment Variables

```env
GEMINI_API_KEY=your_api_key_here
```

The app works without this key. It is only needed for AI-powered features.

## Render Deployment

This repo includes `render.yaml` for static site deployment.

- Build command: `npm install && npm run build`
- Publish directory: `dist`
- Node version: `22.12.0`

## Project Structure

- `components/` - UI components
- `hooks/` - recording logic
- `services/` - media and utility services

## Support

For issues or feature requests, use the repository issue tracker.
