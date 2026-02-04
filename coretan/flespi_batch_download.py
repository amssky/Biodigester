import requests
import time
import json
from datetime import datetime, timezone

# ================== CONFIG ==================
TOKEN = "y0RFHf5B661oS8vqPJaUG2khDHR0rpeSunZgxdl5kfvx6xEuMEjJGNAl8HyDCXqD"
DEVICE_ID = "7617178"
OUTPUT_FILE = "flespi_24jam_terakhir.json"
# ============================================

# Hitung waktu sekarang & 24 jam lalu (epoch UTC)
now = int(time.time())
from_time = now - 86400  # 24 jam

url = f"https://flespi.io/gw/devices/{DEVICE_ID}/messages"

headers = {
    "Authorization": f"FlespiToken {TOKEN}"
}

params = {
    "data": f"""{{
        "reverse": false,
        "count": 100000,
        "filter": "$server.timestamp >= {from_time} && $server.timestamp <= {now}"
    }}"""
}

print("⏳ Mengambil data dari Flespi...")
response = requests.get(url, headers=headers, params=params)

if response.status_code != 200:
    print("❌ Gagal ambil data:", response.text)
    exit()

result = response.json().get("result", [])

print(f"✅ Berhasil ambil {len(result)} data")

# Simpan ke file JSON
with open(OUTPUT_FILE, "w") as f:
    json.dump(result, f, indent=2)

print(f"💾 Data disimpan ke file: {OUTPUT_FILE}")
print("🕒 Rentang waktu:")
print("   Dari :", datetime.fromtimestamp(from_time, tz=timezone.utc))
print("   Sampai:", datetime.fromtimestamp(now, tz=timezone.utc))
print("✅ Selesai!")