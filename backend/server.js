// backend/server.js
import express from "express";
import axios from "axios";
import dotenv from "dotenv";
import cors from "cors";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5050;

app.use(cors());
app.use(express.json({ limit: "5mb" }));

const log = (...args) => console.log("🪞", ...args);

// ======================= GPT ROUTE =======================
app.post("/api/gpt", async (req, res) => {
  const { prompt } = req.body;
  console.log("📩 Received prompt:", prompt);

  if (!prompt) {
    return res.status(400).json({ error: "❌ Missing prompt" });
  }

 const lower = prompt.toLowerCase().trim();
log("🧠 User prompt:", lower);

// -------- LOCAL SMART COMMANDS --------
const localCommands = [
  { regex: /\b(take|click|capture)\b.*\b(photo|picture)\b/, action: "take_photo", response: "📸 Taking your photo now..." },
  { regex: /\b(increase|raise)\b.*\b(brightness)\b/, action: "increase_brightness", response: "☀️ Increasing brightness." },
  { regex: /\b(play|start)\b.*\b(music|song)\b/, action: "play_music", response: "🎶 Playing your favorite song." },
  // Camera ON
{ 
  regex: /\b(turn\s*(on)?\s*camera|camera\s*on|enable\s*camera|start\s*camera)\b/, 
  action: "camera_on", 
  response: "🎥 Turning on the camera." 
},

// Camera OFF
{ 
  regex: /\b(turn\s*(off)?\s*camera|camera\s*off|disable\s*camera|stop\s*camera)\b/, 
  action: "camera_off", 
  response: "🚫 Turning off the camera." 
},


  { regex: /\b(show|switch\s*to)\b.*\b(weather)\b/, action: "weather_mode", response: "🌤 Switching to weather mode." },
  { regex: /\b(show|switch\s*to)\b.*\b(outfit|style)\b/, action: "outfit_mode", response: "🧥 Switching to outfit mode." },
  { regex: /\b(exit|back|home)\b.*\b(mode|screen)?\b/, action: "home_mode", response: "🏠 Returning to home screen." },
];

// ✅ Log and return if matched
for (const cmd of localCommands) {
  if (cmd.regex.test(lower)) {
    log(`✅ Local Command Triggered: ${cmd.action}`);
    return res.json({ response: cmd.response, action: cmd.action });
  }
}


  // -------- GPT FALLBACK (CLEANED RESPONSE) --------
  try {
    const gptRes = await axios.get(
      `https://text.pollinations.ai/${encodeURIComponent(prompt)}`,
      { timeout: 8000 }
    );

    let text = String(gptRes.data || "🤖 Okay.");

    // Filter out bad / useless responses
    const forbidden = [
      "I don’t have a camera",
      "I cannot control devices",
      "device or app",
      "I can't physically",
      "guide you",
      "platform are you referring to",
    ];
    for (const phrase of forbidden) {
      if (text.includes(phrase)) {
        text = "✅ Command noted.";
        break;
      }
    }

    return res.json({ response: text, action: null });
  } catch (err) {
    log("⚠️ GPT API failed:", err.message);
    return res.json({
      response: "🤖 Okay.",
      action: null,
    });
  }
});

// ======================= WEATHER ROUTE =======================
app.get("/api/weather", async (req, res) => {
  let { lat, lon } = req.query;
  if (!lat || !lon) {
    lat = 19.0728;
    lon = 72.8826;
  }

  if (!process.env.OPENWEATHER_KEY) {
    return res.status(500).json({ error: "Missing OpenWeather API key" });
  }

  try {
    const weatherRes = await axios.get("https://api.openweathermap.org/data/2.5/weather", {
      params: { lat, lon, units: "metric", appid: process.env.OPENWEATHER_KEY },
      timeout: 5000,
    });

    const data = weatherRes.data;
    return res.json({
      temp: Math.round(data.main.temp),
      feels_like: Math.round(data.main.feels_like),
      condition: data.weather[0].main,
      humidity: data.main.humidity,
      wind_speed: data.wind.speed,
      location: data.name,
    });
  } catch (err) {
    log("🌧 Weather fetch error:", err.response?.data || err.message);
    return res.status(500).json({ error: "Failed to fetch weather" });
  }
});

// ======================= TEST ROUTE =======================
app.get("/test", (req, res) => {
  res.json({ message: "✅ Backend is alive!" });
});

// ======================= START SERVER =======================
app.listen(PORT, () => {
  log(`✅ Server running on http://localhost:${PORT}`);
});
