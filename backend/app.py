from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import os
import requests

# -------------------------
# ✅ Import Blueprints
# -------------------------
from camera_routes import camera_bp
# from voice_handler import voice_bp

# -------------------------
# ✅ Load environment
# -------------------------
load_dotenv()
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")
print("🔑 GOOGLE_API_KEY Loaded:", bool(GOOGLE_API_KEY))

# -------------------------
# ✅ Flask app setup
# -------------------------
app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})  # Allow all for now, or use http://localhost:8080

# -------------------------
# ✅ Register blueprints
# -------------------------
app.register_blueprint(camera_bp)
# app.register_blueprint(voice_bp)

# -------------------------
# ✅ Home route
# -------------------------
@app.route('/')
def home():
    return "✅ Flask backend running on port 5002"

# -------------------------
# 🎵 YouTube Song Search Route
# -------------------------
@app.route("/api/search_song")
def search_song():
    query = request.args.get("query")
    if not query:
        return jsonify({"error": "No query provided"}), 400

    try:
        url = (
            f"https://www.googleapis.com/youtube/v3/search"
            f"?part=snippet&q={query}&type=video&videoCategoryId=10"
            f"&key={GOOGLE_API_KEY}&maxResults=1"
        )

        res = requests.get(url, timeout=10)
        data = res.json()

        if "error" in data:
            print("⚠️ YouTube API Error:", data["error"])
            return jsonify({"error": "YouTube API error"}), 500

        if not data.get("items"):
            return jsonify({"error": "No video results"}), 404

        item = data["items"][0]
        video_id = item["id"]["videoId"]
        title = item["snippet"]["title"]
        thumbnail = item["snippet"]["thumbnails"]["high"]["url"]

        return jsonify({
            "title": title,
            "thumbnail": thumbnail,
            "videoId": video_id
        })

    except Exception as e:
        print("⚠️ Error fetching song:", e)
        return jsonify({"error": "Failed to fetch song info"}), 500


# -------------------------
# ✅ Start server
# -------------------------
if __name__ == "__main__":
    app.run(port=5002, debug=True)
