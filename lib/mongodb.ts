import "server-only";
import { attachDatabasePool } from "@vercel/functions"; // anunya vercel
import { MongoClient, type Collection, type Db } from "mongodb"; 
import type { SensorReading } from "@/lib/sensor-reading";
// Library untuk menghubungkan ke MongoDB dan mengakses database.

// Untuk menghindari koneksi ulang ke database setiap kali fungsi dijalankan, kita menggunakan pola singleton untuk menyimpan instance MongoClient.
const globalForMongo = globalThis as typeof globalThis & {
  mongoClientPromise?: Promise<MongoClient>;
};

async function getMongoClient() {
  if (!globalForMongo.mongoClientPromise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error("MONGODB_URI is not configured");
    }

    const client = new MongoClient(uri);
    attachDatabasePool(client);
    globalForMongo.mongoClientPromise = client.connect();
  }

  return globalForMongo.mongoClientPromise;
}

export async function getDatabase(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(process.env.MONGODB_DB || "biodigester");
}

export async function getSensorReadings(): Promise<Collection<SensorReading>> {
  return (await getDatabase()).collection<SensorReading>("sensor_readings");
}
