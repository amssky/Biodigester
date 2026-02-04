import paho.mqtt.client as mqtt
import json
from datetime import datetime

# Configuration MQTT (sama dengan momonyo.py)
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
        # Subscribe ke topic setelah connect berhasil
        client.subscribe(MQTT_TOPIC, qos=1)
        print(f"✓ Subscribed to topic: {MQTT_TOPIC}")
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


def on_message(client, userdata, msg):
    """
    Callback saat menerima message dari MQTT broker
    """
    try:
        # Decode payload
        payload = json.loads(msg.payload.decode())
        
        # Display data yang diterima
        print(f"\n[{datetime.now().strftime('%H:%M:%S')}] ✓ Data Received:")
        print(f"  Device ID: {payload.get('device_id')}")
        print(f"  Timestamp: {payload.get('timestamp')}")
        print(f"  Temperature: {payload.get('temperature')}°C")
        print(f"  pH: {payload.get('ph')}")
        print(f"  Gas PPM: {payload.get('gas_ppm')} ppm")
        print(f"  Pressure: {payload.get('pressure')} bar")
        
    except json.JSONDecodeError:
        print(f"✗ Failed to decode JSON: {msg.payload}")
    except Exception as e:
        print(f"✗ Error processing message: {e}")


def main():
    """
    Main loop - Subscribe dan listen untuk incoming data dari MQTT
    """
    print("Starting MQTT Data Subscriber...")
    print(f"Connecting to broker: {MQTT_BROKER}:{MQTT_PORT}")
    print(f"Topic: {MQTT_TOPIC}")
    print("Press Ctrl+C to stop\n")
    
    # Set callback functions
    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_message = on_message
    
    # Connect ke broker
    try:
        client.connect(MQTT_BROKER, MQTT_PORT, keepalive=60)
    except Exception as e:
        print(f"✗ Cannot connect to broker: {e}")
        return
    
    # Start network loop (blocking)
    try:
        client.loop_forever()
    except KeyboardInterrupt:
        print("\n\nStopping...")
        client.disconnect()
        print("Goodbye!")


if __name__ == "__main__":
    main()
