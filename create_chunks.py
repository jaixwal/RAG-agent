#transcribe vids to audio
import whisper
import json
import os

os.makedirs("json", exist_ok=True)
os.makedirs("audios", exist_ok=True)
model = whisper.load_model("base")

audios = os.listdir("audios")

for audio in audios:
    if("_" in audio):
        number = audio.split("_")[0]
        title = audio.split("_")[1][:-4]
        print(number, title)
        result = model.transcribe(audio = f"audios/{audio}",
                              language="hi",
                              task="translate",
                              word_timestamps=False )

        chunks = []
        for segment in result["segments"]:
            chunks.append({"number": number, "title":title, "start": segment["start"], "end": segment["end"], "text": segment["text"]})

        chunks_with_metadata = {"chunks": chunks, "text": result["text"]}

        with open(f"json/{os.path.splitext(audio)[0]}.json", "w") as f:
            json.dump(chunks_with_metadata, f, indent=2, ensure_ascii=False)
