from flask import Flask, request, jsonify
from flask_cors import CORS
import base64, io, logging, traceback
from PIL import Image
import torch
from ultralytics import YOLO
from fashion_clip.fashion_clip import FashionCLIP
import numpy as np
import concurrent.futures
import time

# 🪞 Initialize Flask App
app = Flask(__name__)
CORS(app)

# 🔧 Configure Logging
logging.basicConfig(level=logging.INFO, format="[%(levelname)s] %(asctime)s - %(message)s")

# 🧠 Detect Device (GPU if available)
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
logging.info(f"⚙️ Using device: {DEVICE.upper()}")

# 🧠 Load Models Once
logging.info("🧠 Loading YOLOv8 pose model and FashionCLIP...")
try:
    yolo_model = YOLO("yolov8n-pose.pt")
    fclip = FashionCLIP("fashion-clip")
    logging.info("✅ Models loaded successfully!")
except Exception:
    logging.exception("❌ Model loading failed")
    raise SystemExit("Critical: Model loading failed")

# Outfit categories
OUTFIT_PROMPTS = [
    "formal outfit", "casual outfit", "gym wear", "summer outfit",
    "winter jacket", "party dress", "street style", "traditional wear"
]

OUTFIT_SUGGESTIONS = {
    "casual outfit": "You seem casual — try pairing a denim jacket with white sneakers.",
    "formal outfit": "You’re looking formal — a tie and leather shoes would complete the look.",
    "gym wear": "Looks like workout gear — maybe add a sweatband or track jacket.",
    "summer outfit": "Light and breezy! Sunglasses would go well with this.",
    "winter jacket": "Stay cozy — consider a scarf or beanie.",
    "party dress": "Party vibes! Add some sparkle or bold accessories.",
    "street style": "Nice streetwear — maybe throw in some layered chains.",
    "traditional wear": "Classic! A watch or ethnic footwear would look great."
}

# Thread executor to limit concurrent processing
executor = concurrent.futures.ThreadPoolExecutor(max_workers=1)

# Simple in-memory cache to skip repeated processing
_last_hash = None
_last_result = None


def compute_hash(image: Image.Image):
    """Quick hash to detect duplicate frames (fast fingerprint)."""
    return hash(image.tobytes()[:5000])  # use first ~5KB of image bytes


def safe_analyze(image: Image.Image):
    """Runs YOLO + FashionCLIP analysis in background thread with caching."""
    global _last_hash, _last_result

    img_hash = compute_hash(image)
    if img_hash == _last_hash and _last_result:
        logging.info("♻️ Using cached outfit result")
        return _last_result

    img_np = np.array(image)
    results = yolo_model.predict(img_np, verbose=False)
    detections = results[0]
    person_boxes = [box for box in detections.boxes if int(box.cls[0]) == 0]

    if not person_boxes:
        return {"error": "No person detected"}

    # FashionCLIP inference
    img_embedding = fclip.encode_images([image], batch_size=1)
    text_embedding = fclip.encode_text(OUTFIT_PROMPTS, batch_size=8)
    similarities = (img_embedding @ text_embedding.T).squeeze()

    best_idx = int(similarities.argmax())
    best_match = OUTFIT_PROMPTS[best_idx]
    suggestion = OUTFIT_SUGGESTIONS.get(best_match, "Nice outfit!")

    result = {
        "detected_style": best_match,
        "suggestion": suggestion,
        "scores": similarities.tolist()
    }

    # Update cache
    _last_hash = img_hash
    _last_result = result
    return result


@app.route("/analyze_outfit", methods=["POST"])
def analyze_outfit():
    """Analyzes an image, detects a person, and classifies outfit style."""
    try:
        data = request.get_json()
        if not data or "imageBase64" not in data:
            return jsonify({"error": "No image data received"}), 400

        image_base64 = data["imageBase64"]

        try:
            image_data = base64.b64decode(image_base64.split(",")[1])
            image = Image.open(io.BytesIO(image_data)).convert("RGB")
        except Exception:
            logging.warning("⚠️ Invalid base64 image received")
            return jsonify({"error": "Invalid image format"}), 400

        # Avoid queue buildup — skip if previous job still running
        if executor._work_queue.qsize() > 0:
            logging.warning("⏳ Skipping request — another inference in progress")
            return jsonify({"error": "busy"}), 429

        start_time = time.time()
        future = executor.submit(safe_analyze, image)

        try:
            # Increase timeout for CPU users (8 → 15 seconds)
            result = future.result(timeout=15)
            elapsed = round(time.time() - start_time, 2)
            logging.info(f"✅ Outfit analyzed in {elapsed}s")
        except concurrent.futures.TimeoutError:
            future.cancel()
            logging.warning("⚠️ Model inference timed out (skipped)")
            return jsonify({"error": "Processing timeout"}), 504

        if "error" in result:
            return jsonify(result), 400

        logging.info(f"👕 Detected: {result['detected_style']}")
        return jsonify(result)

    except Exception:
        logging.exception("❌ Error during outfit analysis")
        return jsonify({"error": traceback.format_exc()}), 500


@app.route("/debug_yolo", methods=["POST"])
def debug_yolo():
    """Returns image with YOLO person boxes drawn (for debugging)."""
    try:
        data = request.get_json()
        if not data or "imageBase64" not in data:
            return jsonify({"error": "No image data received"}), 400

        image_data = base64.b64decode(data["imageBase64"].split(",")[1])
        image = Image.open(io.BytesIO(image_data)).convert("RGB")
        img_np = np.array(image)

        results = yolo_model.predict(img_np, verbose=False)
        detections = results[0]

        for box in detections.boxes:
            if int(box.cls[0]) == 0:  # person
                x1, y1, x2, y2 = box.xyxy[0].cpu().numpy().astype(int)
                img_np[y1:y1 + 4, x1:x2] = [255, 0, 0]
                img_np[y2 - 4:y2, x1:x2] = [255, 0, 0]
                img_np[y1:y2, x1:x1 + 4] = [255, 0, 0]
                img_np[y1:y2, x2 - 4:x2] = [255, 0, 0]

        buffered = io.BytesIO()
        Image.fromarray(img_np).save(buffered, format="JPEG")
        encoded = base64.b64encode(buffered.getvalue()).decode("utf-8")

        return jsonify({"debug_image": f"data:image/jpeg;base64,{encoded}"})
    except Exception:
        logging.exception("❌ YOLO debug error")
        return jsonify({"error": traceback.format_exc()}), 500


@app.route("/test_models", methods=["GET"])
def test_models():
    """Verifies both YOLO and FashionCLIP are ready."""
    try:
        _ = yolo_model.names
        _ = fclip.model
        return jsonify({"status": "✅ YOLO + FashionCLIP ready", "device": DEVICE})
    except Exception:
        logging.exception("Model test failed")
        return jsonify({"error": "Model unavailable"}), 500


if __name__ == "__main__":
    logging.info("🚀 Fashion Analyzer running at http://127.0.0.1:5003")
    app.run(host="127.0.0.1", port=5003, debug=False, threaded=True)
