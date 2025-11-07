import os, base64
from flask import Blueprint, request, jsonify
from datetime import datetime

camera_bp = Blueprint("camera_bp", __name__)

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

@camera_bp.route("/camera/capture", methods=["POST"])
def capture_image():
    data = request.get_json()
    image_b64 = data.get("imageBase64", "")

    if not image_b64.startswith("data:image"):
        return jsonify({"error": "Invalid image data"}), 400

    img_data = image_b64.split(",")[1]
    filename = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}.jpg"
    filepath = os.path.join(UPLOAD_DIR, filename)

    with open(filepath, "wb") as f:
        f.write(base64.b64decode(img_data))

    print(f"📸 Saved: {filepath}")
    return jsonify({"message": "saved", "file": filename})
