import paho.mqtt.client as mqtt
import time
from datetime import datetime
import json
import random
# Configuration MQTT
MQTT_BROKER = "mqtt.flespi.io"
MQTT_PORT = 1883
MQTT_TOPIC = "biodigester/lenovoku"
FLESPI_TOKEN = "y0RFHf5B661oS8vqPJaUG2khDHR0rpeSunZgxdl5kfvx6xEuMEjJGNAl8HyDCXqD"

client = mqtt.Client()
client.username_pw_set(FLESPI_TOKEN)

def on_connect(client, userdata, flags, rc, properties=None):
    """
    Callback saat connected ke MQTT broker
    """
    if rc == 0:
        print("✓ Connected to MQTT broker successfully")
    else:
        print(f"✗ Connection failed with code {rc}")

def on_disconnect(client, userdata, flags, rc, properties=None):
    """
    Callback saat disconnect dari MQTT broker
    """
    if rc != 0:
        print(f"✗ Unexpected disconnection: {rc}")
    else:
        print("Disconnected from MQTT broker")

def on_publish(client, userdata, mid, properties=None):
    """
    Callback saat publish berhasil
    """
    print(f"✓ Data published successfully (Message ID: {mid})")


def generate_dummy_data():
    """
    Generate dummy GPS data untuk Flespi
    """    
    return {
        "device_id": "lenovoku",
        "timestamp": datetime.now().strftime('%Y-%m-%dT%H:%M:%S'),
        "temperature": round(random.uniform(30, 40), 2),
        "ph": round(random.uniform(6.5, 7.5), 2),
        "gas_ppm": random.randint(800, 2000),
        "pressure": round(random.uniform(0.8, 1.5), 2)
    }


def publish_to_mqtt(data):
    """
    Publish data ke MQTT broker
    """
    try:
        payload = json.dumps(data)
        result = client.publish(MQTT_TOPIC, payload, qos=1)
        
        if result.rc == mqtt.MQTT_ERR_SUCCESS:
            print(f"✓ Data published at {datetime.now().strftime('%H:%M:%S')}")
            return True
        else:
            print(f"✗ Publish failed: {mqtt.error_string(result.rc)}")
            return False
            
    except Exception as e:
        print(f"✗ Error publishing: {e}")
        return False

def main():
    """
    Main loop - send dummy data setiap 10 detik via MQTT
    """
    print("Starting MQTT Dummy Data Sender...")
    print(f"Connecting to broker: {MQTT_BROKER}:{MQTT_PORT}")
    print(f"Topic: {MQTT_TOPIC}")
    print("Press Ctrl+C to stop\n")
    
    # Set callback functions
    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_publish = on_publish
    
    # Connect ke broker
    try:
        client.connect(MQTT_BROKER, MQTT_PORT, keepalive=60)
    except Exception as e:
        print(f"✗ Cannot connect to broker: {e}")
        return
    
    # Start network loop
    client.loop_start()
    
    interval = 10  # 10 detik
    counter = 0
    
    try:
        while True:
            counter += 1
            print(f"\n[{counter}] Sending data...")
            
            # Generate dan publish dummy data
            dummy_data = generate_dummy_data()
            publish_to_mqtt(dummy_data)
            
            # Wait 10 detik sebelum kirim lagi
            print(f"Waiting {interval} seconds until next send...")
            time.sleep(interval)
            
    except KeyboardInterrupt:
        print("\n\nStopping...")
        client.loop_stop()
        client.disconnect()
        print("Goodbye!")

if __name__ == "__main__":
    main()
