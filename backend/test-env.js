
const API_URL = "http://localhost:5003/analyze-outfit";

async function captureAndAnalyze() {
  // capture webcam frame to base64
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  const base64Image = canvas.toDataURL("image/jpeg").split(",")[1];

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: base64Image }),
    });
    const data = await res.json();
    console.log("🧠", data.analysis);
  } catch (e) {
    console.error("API error:", e);
  }
}
