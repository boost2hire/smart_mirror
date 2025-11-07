import os
import asyncio
import aiohttp
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from googleapiclient.discovery import build
from dotenv import load_dotenv
from functools import lru_cache

# === Load environment variables ===
load_dotenv()
YOUTUBE_API_KEY = os.getenv("GOOGLE_API_KEY")
WEATHER_API_KEY = os.getenv("WEATHER_API_KEY", "37ca8f0a03b727070178ab3685649127")

# === FastAPI setup ===
app = FastAPI(title="Echo Reflection Backend (Async Mode)")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# === Async Weather Fetch ===
@lru_cache(maxsize=10)
async def get_weather(city: str = "Chandigarh"):
    """Fetch current weather using OpenWeather API (cached for 2 mins)."""
    url = f"https://api.openweathermap.org/data/2.5/weather?q={city}&appid={WEATHER_API_KEY}&units=metric"
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=6)) as session:
            async with session.get(url) as res:
                if res.status != 200:
                    return None, f"Unable to fetch weather (HTTP {res.status})"
                data = await res.json()
                temp = data["main"]["temp"]
                desc = data["weather"][0]["description"].capitalize()
                return temp, desc
    except asyncio.TimeoutError:
        return None, "Weather request timed out"
    except Exception as e:
        print(f"⚠️ Weather fetch error: {e}")
        return None, "Unable to fetch weather"


# === YouTube Song Search ===
@app.get("/api/search_song")
async def search_song(query: str = Query(..., description="Song name to search on YouTube")):
    """Search a song on YouTube (music category)."""
    if not YOUTUBE_API_KEY:
        return {"error": "Missing GOOGLE_API_KEY in .env"}

    try:
        youtube = build("youtube", "v3", developerKey=YOUTUBE_API_KEY)
        request = youtube.search().list(
            q=query,
            part="snippet",
            maxResults=1,
            type="video",
            videoCategoryId="10"
        )
        response = request.execute()

        if not response.get("items"):
            return {"error": f"No results found for '{query}'"}

        video = response["items"][0]
        return {
            "title": video["snippet"]["title"],
            "channel": video["snippet"]["channelTitle"],
            "thumbnail": video["snippet"]["thumbnails"]["high"]["url"],
            "videoId": video["id"]["videoId"],
            "url": f"https://www.youtube.com/watch?v={video['id']['videoId']}"
        }

    except Exception as e:
        print(f"⚠️ YouTube API error: {e}")
        return {"error": "YouTube API error — check your API key or quota."}


# === Root / Health Route ===
@app.get("/")
async def root():
    """Root endpoint with system status + weather info."""
    temp, desc = await get_weather("Chandigarh")
    status = {
        "status": "✅ Echo Reflection Backend is running (Async mode)",
        "weather": f"{temp}°C, {desc}" if temp else desc,
    }
    return status


# === Fallback Route (for debugging) ===
@app.get("/api/ping")
async def ping():
    """Ping endpoint for testing latency."""
    return {"message": "🏓 Pong!", "status": "alive"}


# === Run Server ===
if __name__ == "__main__":
    import uvicorn
    print("🪞 ✅ FastAPI backend running on http://127.0.0.1:8000 (Async mode)")
    uvicorn.run(app, host="127.0.0.1", port=8000, reload=False)
