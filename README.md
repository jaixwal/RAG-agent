# Sigma AI

Sigma AI turns videos into searchable English transcripts. Ask a question, open a matching timestamp and save the moment in your browser. The Flask app runs locally with Whisper, BGE-M3 and Llama 3.2.

## Setup

Use Python 3.11 or 3.12. Install [FFmpeg](https://ffmpeg.org/download.html) including ffprobe and [Ollama](https://ollama.com/download). On macOS with Homebrew you can use `brew install ffmpeg ollama`. On Ubuntu use `sudo apt install ffmpeg` and the Ollama Linux installer.

Start the Ollama app or run `ollama serve` in a separate terminal. Then run these commands from the repository root.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-web.txt
ffmpeg -version
ffprobe -version
ollama pull bge-m3
ollama pull llama3.2:1b
python app.py
```

On Windows use `.venv\Scripts\activate` to activate the environment and make sure ffmpeg and ffprobe are on PATH. The Python requirements include OpenAI Whisper. Its base model downloads on the first upload. Allow disk space for model downloads and video processing.

Open [Sigma AI](http://127.0.0.1:5055) and choose **Upload video**. A fresh clone starts empty. No original videos, transcripts, model weights or generated indexes are included. Use your own media. Stop Flask with Ctrl+C.

## Optional course examples

The home page shows available examples when the original numbered WebM files are present in `samplevids/` and matching transcript JSON files are in `json/`. For the original Sigma course naming convention (`Title ｜ Sigma Web Development Course - Tutorial #2 [id].webm`), run `python process_videos.py`, `python create_chunks.py` and `python read_chunks.py` in order from the repository root, then restart Flask. This legacy workflow assumes Hindi narration. The web uploader detects language automatically.

On the home page, choose Lectures, Tutorials or Walkthroughs. Select a timestamped excerpt to hear the original recording, or select the title to open the full video. The preview uses English excerpts edited for clarity. The download button saves the original automatically translated transcript with timestamps as a text file.

## Upload a video

Choose **Upload** beside the question box or **Upload video** in the library. Pick a video with speech, optionally give it a title, and choose **Upload and index**. The limit is 1 GB per file. MP4, WebM, MOV, M4V and MKV are supported.

The web server needs FFmpeg and ffprobe on its PATH. Run Ollama locally with `bge-m3` installed for indexing and `llama3.2:1b` for generated answers. If a model is missing, install it with `ollama pull bge-m3` or `ollama pull llama3.2:1b`. Whisper downloads the base model on first use if it isn't cached.

The library shows each stage. You can keep using the site after the transfer completes. A single background worker prepares playback, detects the spoken language, translates speech to timestamped English text and generates BGE-M3 embeddings in batches. Jobs resume after a server restart. If indexing fails, use **Retry** in the library to reuse the saved transcript.

When ready, select the video in **All videos** or choose **Ask about video** from the player. Each upload lives in its own numbered folder under `uploads/` with video, thumbnail, transcript, embeddings and job status. These files stay on this computer and persist across restarts. Back up that folder along with the project.

## How it works

- The original scripts extract audio with FFmpeg, translate it with Whisper and index subtitle chunks with BGE-M3. The recordings, transcripts and index already exist. The website reads them directly and leaves the command-line scripts and sample outputs intact.
- When Ollama is running locally with `bge-m3` and `llama3.2:1b`, the assistant retrieves course passages and generates a short answer. Without Ollama, it uses keyword search and the chapter notes in `chapters.py`. Those notes also correct some translation errors.
- Playback links come from transcript times. Select a timestamp to play the local WebM file, search the translated transcript or save a moment. If your browser cannot play AV1 WebM, use the YouTube link in the player.
- Bookmarks and the last 60 chats are stored in this browser. Text questions stay local. Optional voice input uses the browser’s speech recognition service, which may process audio remotely.
- The original three tutorials use the supplied joblib index. Uploaded videos use separate NumPy arrays. Only load a trusted local joblib index.

Run `python3 -m unittest -v` to check the API, playback ranges, upload validation, retries, persistence and offline search without contacting Ollama.
