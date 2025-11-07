import base64
import requests

# Path to any image of a person (full or half body works best)
image_path = "test_image.png"

# Read and convert the image to base64
with open(image_path, "rb") as f:
    img_base64 = base64.b64encode(f.read()).decode("utf-8")
img_data_url = f"data:image/jpeg;base64,{img_base64}"

# Send request to Flask backend
url = "http://127.0.0.1:5003/analyze_outfit"
payload = {"imageBase64": img_data_url}

print("🧠 Sending image to Fashion Analyzer...")
response = requests.post(url, json=payload)

# Show the result
print("📡 Status:", response.status_code)
print("🧾 Response:", response.json())
