from flask import Blueprint, request, jsonify
import os
from dotenv import load_dotenv
import google.generativeai as genai
from backend.voice_alarm import handle_alarm_command  # Custom alarm handler

# Load environment variables
load_dotenv()

# Configure Gemini API
api_key = os.getenv("GOOGLE_API_KEY")
if not api_key:
    raise ValueError("❌ GOOGLE_API_KEY not found! Check your .env file.")

genai.configure(api_key=api_key)
MODEL_ID = os.getenv("MODEL_ID", "gemini-2.5-flash-lite-preview-09-2025")

voice_bp = Blueprint("voice_bp", __name__)


def your_gpt_function(user_text: str) -> str:
    """Fallback to Gemini for general chat."""
    try:
        model = genai.GenerativeModel(MODEL_ID)
        response = model.generate_content(user_text)
        return response.text
    except Exception as e:
        print("⚠️ Gemini error:", e)
        return "Sorry, I couldn’t process that right now."


@voice_bp.route("/process", methods=["POST"])
def process_voice():
    """Main route to process user voice commands."""
    data = request.get_json()
    user_text = data.get("text", "").strip().lower()

    # ✅ 1️⃣ Try handling alarm locally first
    alarm_response = handle_alarm_command(user_text)
    if alarm_response:
        print("⏰ Alarm detected:", alarm_response)
        return jsonify({"response": alarm_response})

    # ✅ 2️⃣ Handle camera commands
    if any(word in user_text for word in ["take photo", "capture", "click picture"]):
        print("📸 Camera command detected.")
        return jsonify({"action": "take_photo", "response": "📸 Capturing your photo..."})

    # ✅ 3️⃣ Fallback — send to Gemini AI for general chat
    reply = your_gpt_function(user_text)
    print("🤖 Gemini replied:", reply)
    return jsonify({"response": reply})
