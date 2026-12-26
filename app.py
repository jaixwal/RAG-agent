from flask import Flask, abort, jsonify, render_template, request, send_file
from course import CHUNKS, LESSONS, VIDEOS, answer
from uploads import MAX_BYTES, UploadError, UploadStore

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_BYTES + 1024**2
uploads = UploadStore()


@app.get("/")
def home():
    return render_template("index.html", lessons=LESSONS.copy())


@app.get("/media/<number>")
def media(number):
    if number not in VIDEOS:
        abort(404)
    return send_file(VIDEOS[number], conditional=True)


@app.get("/poster/<number>")
def poster(number):
    if number not in LESSONS:
        abort(404)
    if LESSONS[number].get("uploaded"):
        return send_file(VIDEOS[number].parent / "poster.jpg")
    return app.send_static_file(f"lesson-{number}.jpg")


@app.get("/api/uploads")
def upload_status():
    return jsonify(jobs=uploads.statuses(), lessons=LESSONS.copy())


@app.before_request
def check_upload_request():
    if request.method == "POST" and request.path.startswith("/api/uploads"):
        if request.headers.get("X-Sigma-Upload") != "1":
            abort(403)


@app.post("/api/uploads")
def upload():
    file = request.files.get("video")
    if file is None:
        return jsonify(error="Choose a video to upload."), 400
    try:
        n = uploads.accept(file, request.form.get("title", ""))
    except UploadError as exc:
        return jsonify(error=str(exc)), 400
    return jsonify(number=n), 202


@app.post("/api/uploads/<number>/retry")
def retry(number):
    if not uploads.retry(number):
        abort(409)
    return jsonify(number=number), 202


@app.get("/api/transcript/<number>")
def transcript(number):
    if number not in CHUNKS:
        abort(404)
    return jsonify([dict(start=c["start"], text=c["text"].strip()) for c in CHUNKS[number]])


@app.post("/api/ask")
def ask():
    if request.content_length is None or request.content_length > 16384:
        abort(413)
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not isinstance(data.get("question"), str):
        abort(400)
    question = data["question"].strip()
    number = data.get("number", "")
    previous = data.get("previous", "")
    if not isinstance(previous, str) or len(previous) > 1000:
        abort(400)
    if not 1 <= len(question) <= 1000 or not isinstance(number, str) or (number and number not in LESSONS):
        abort(400)
    return jsonify(answer(question, number, previous))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5055, threaded=True)
