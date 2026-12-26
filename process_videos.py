#process audios to chunks
import os
import subprocess
os.makedirs("audios", exist_ok=True)
os.makedirs("samplevids", exist_ok=True)
files = [name for name in os.listdir("samplevids") if " #" in name and name.endswith(".webm")]

for file in files:
    tutorial_number=file.split(" [")[0].split(" #")[1]
    file_name=file.split(" ｜ ")[0]
    print(file_name,tutorial_number)
    subprocess.run(["ffmpeg","-i",f"samplevids/{file}",f"audios/{tutorial_number}_{file_name}.mp3"])
