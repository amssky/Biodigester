"""
Script untuk scheduling batch download harian dari Flespi
Bisa dijalankan dengan APScheduler atau Windows Task Scheduler
"""

import schedule
import time
import json
from datetime import datetime, timedelta
import requests
from pathlib import Path

# Configuration
FLESPI_TOKEN = "y0RFHf5B661oS8vqPJaUG2khDHR0rpeSunZgxdl5kfvx6xEuMEjJGNAl8HyDCXqD"
FLESPI_API_URL = "https://api.flespi.io"
DEVICE_IDENT = "lenovoku"
DEVICE_ID = None

OUTPUT_DIR = "data/flespi_messages"
LOG_FILE = "flespi_batch.log"

headers = {
    "Authorization": f"FlespiToken {FLESPI_TOKEN}",
    "Content-Type": "application/json"
}


def log_message(message, level="INFO"):
    """
    Catat log ke file dan console
    """
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    log_line = f"[{timestamp}] [{level}] {message}"
    
    print(log_line)
    
    try:
        with open(LOG_FILE, "a") as f:
            f.write(log_line + "\n")
    except Exception as e:
        print(f"Warning: Could not write to log file: {e}")


def find_device_by_ident():
    """
    Cari device ID dari ident
    """
    global DEVICE_ID
    
    try:
        url = f"{FLESPI_API_URL}/gw/devices"
        response = requests.get(url, headers=headers, timeout=10)
        response.raise_for_status()
        
        devices = response.json().get("result", [])
        
        for device in devices:
            if device.get("configuration", {}).get("ident") == DEVICE_IDENT:
                DEVICE_ID = device["id"]
                return True
        
        log_message(f"Device with ident '{DEVICE_IDENT}' not found", "ERROR")
        return False
        
    except Exception as e:
        log_message(f"Error finding device: {e}", "ERROR")
        return False


def get_messages_for_date(target_date=None):
    """
    Ambil messages untuk tanggal tertentu (default: kemarin)
    """
    if not DEVICE_ID:
        log_message("Device ID not set", "ERROR")
        return None
    
    if not target_date:
        target_date = datetime.now() - timedelta(days=1)
    elif isinstance(target_date, str):
        target_date = datetime.strptime(target_date, "%Y-%m-%d")
    
    try:
        from_timestamp = int(target_date.replace(hour=0, minute=0, second=0, microsecond=0).timestamp())
        to_timestamp = int((target_date + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0).timestamp())
        
        data_param = {
            "from": from_timestamp,
            "to": to_timestamp,
            "count": 100000
        }
        
        url = f"{FLESPI_API_URL}/gw/devices/{DEVICE_ID}/messages"
        params = {"data": json.dumps(data_param)}
        
        response = requests.get(url, headers=headers, params=params, timeout=30)
        response.raise_for_status()
        
        messages = response.json().get("result", [])
        
        date_str = target_date.strftime("%Y-%m-%d")
        log_message(f"Retrieved {len(messages)} messages for {date_str}")
        
        return messages
        
    except Exception as e:
        log_message(f"Error fetching messages: {e}", "ERROR")
        return None


def save_messages(messages, target_date=None):
    """
    Simpan messages ke file JSON
    """
    if not messages:
        log_message("No messages to save", "WARNING")
        return False
    
    try:
        # Create output directory
        Path(OUTPUT_DIR).mkdir(parents=True, exist_ok=True)
        
        if not target_date:
            target_date = datetime.now() - timedelta(days=1)
        elif isinstance(target_date, str):
            target_date = datetime.strptime(target_date, "%Y-%m-%d")
        
        date_str = target_date.strftime("%Y%m%d")
        filename = f"{OUTPUT_DIR}/messages_{date_str}.json"
        
        with open(filename, 'w') as f:
            json.dump(messages, f, indent=2)
        
        log_message(f"Saved {len(messages)} messages to {filename}")
        return True
        
    except Exception as e:
        log_message(f"Error saving messages: {e}", "ERROR")
        return False


def batch_job():
    """
    Job yang dijalankan setiap hari untuk download messages kemarin
    """
    log_message("=" * 60)
    log_message("Starting daily batch download job")
    log_message("=" * 60)
    
    # Find device (in case ID changes)
    if not find_device_by_ident():
        log_message("Cannot proceed without valid device ID", "ERROR")
        return
    
    # Get messages for yesterday
    target_date = datetime.now() - timedelta(days=1)
    messages = get_messages_for_date(target_date)
    
    if messages is not None:
        save_messages(messages, target_date)
    
    log_message("Batch download job completed")
    log_message("=" * 60)


def batch_job_with_mongodb():
    """
    Job untuk download + simpan ke MongoDB
    """
    log_message("=" * 60)
    log_message("Starting daily batch download job (with MongoDB)")
    log_message("=" * 60)
    
    # Find device
    if not find_device_by_ident():
        log_message("Cannot proceed without valid device ID", "ERROR")
        return
    
    # Get messages
    target_date = datetime.now() - timedelta(days=1)
    messages = get_messages_for_date(target_date)
    
    if messages:
        # Save to JSON
        save_messages(messages, target_date)
        
        # Save to MongoDB
        try:
            from pymongo import MongoClient
            
            client = MongoClient("mongodb://localhost:27017")
            db = client["biodigester"]
            collection = db["messages"]
            
            if messages:
                collection.insert_many(messages, ordered=False)
            
            log_message(f"Inserted {len(messages)} messages to MongoDB")
            client.close()
            
        except ImportError:
            log_message("pymongo not installed. Skipping MongoDB", "WARNING")
        except Exception as e:
            log_message(f"MongoDB error: {e}", "ERROR")
    
    log_message("Batch download job completed")
    log_message("=" * 60)


def start_scheduler():
    """
    Start scheduler untuk daily job
    """
    log_message("Scheduler started")
    
    # Schedule job setiap hari jam 01:00 (1 AM)
    schedule.every().day.at("01:00").do(batch_job)
    
    log_message("Scheduled: Daily batch download at 01:00")
    
    # Keep running
    while True:
        schedule.run_pending()
        time.sleep(60)  # Check every minute


def start_scheduler_with_mongodb():
    """
    Start scheduler dengan MongoDB
    """
    log_message("Scheduler started (MongoDB enabled)")
    
    # Schedule job setiap hari jam 01:00
    schedule.every().day.at("01:00").do(batch_job_with_mongodb)
    
    log_message("Scheduled: Daily batch download (with MongoDB) at 01:00")
    
    # Keep running
    while True:
        schedule.run_pending()
        time.sleep(60)


def run_once(date_str=None):
    """
    Run batch download once (untuk manual testing)
    """
    log_message("Running manual batch download")
    
    if not find_device_by_ident():
        return
    
    if date_str:
        target_date = datetime.strptime(date_str, "%Y-%m-%d")
    else:
        target_date = datetime.now() - timedelta(days=1)
    
    messages = get_messages_for_date(target_date)
    
    if messages:
        save_messages(messages, target_date)
        
        # Show sample
        if messages:
            print("\nSample messages:")
            for msg in messages[:3]:
                print(f"  ID: {msg.get('id')}, Timestamp: {msg.get('timestamp')}")


if __name__ == "__main__":
    import sys
    
    log_message("Flespi Batch Scheduler - Started")
    
    if len(sys.argv) > 1:
        if sys.argv[1] == "scheduler":
            # Run scheduler
            start_scheduler()
        elif sys.argv[1] == "scheduler-mongodb":
            # Run scheduler dengan MongoDB
            start_scheduler_with_mongodb()
        elif sys.argv[1] == "run-once":
            # Manual run
            date = sys.argv[2] if len(sys.argv) > 2 else None
            run_once(date)
        else:
            print("Usage:")
            print("  python flespi_batch_scheduler.py scheduler           # Run scheduler")
            print("  python flespi_batch_scheduler.py scheduler-mongodb   # Run scheduler + MongoDB")
            print("  python flespi_batch_scheduler.py run-once [DATE]     # Run once (DATE: YYYY-MM-DD)")
    else:
        # Default: run once for yesterday
        run_once()
