import mongoose from 'mongoose';

// Global connection cache across hot reloads in Next.js development
let cached = global.mongoose;
if (!cached)
{
  cached = global.mongoose = { conn: null, promise: null };
}

// Sanitizes MongoDB connection errors to prevent leaking credentials
export function sanitizeDbError(err)
{
  if (!err)
  {
    return new Error('Unknown database error');
  }

  const msg = (err.message || 'Database connection error').replace(
    /mongodb(\+srv)?:\/\/[^@\s]+@/gi,
    'mongodb$1://***:***@'
  );

  const clean = new Error(msg);
  clean.name = err.name || 'DatabaseError';
  clean.code = err.code || 'DB_ERROR';
  clean.status = 500;
  return clean;
}

// Connect to MongoDB Atlas with connection pooling and local fallback
export async function connectDB()
{
  const uri = process.env.DATABASE_URL;
  if (!uri)
  {
    const error = new Error('Missing DATABASE_URL environment variable.');
    error.status = 500;
    error.code = 'CONFIG_MISSING_DATABASE_URL';
    throw error;
  }

  if (cached.conn && mongoose.connection.readyState === 1)
  {
    return cached.conn;
  }

  if (!cached.promise)
  {
    const opts = {
      bufferCommands: false,
      maxPoolSize: 10,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      family: 4,
    };

    cached.promise = mongoose.connect(uri, opts).catch(async (err) =>
    {
      cached.promise = null;
      const isDevOrTest = process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';
      if (isDevOrTest && !uri.includes('127.0.0.1') && !uri.includes('localhost'))
      {
        try
        {
          console.warn('Atlas connection failed, falling back to local MongoDB (127.0.0.1:27017)...');
          return await mongoose.connect('mongodb://127.0.0.1:27017/justiq_dev', opts);
        }
        catch {}
      }
      throw sanitizeDbError(err);
    });
  }

  try
  {
    cached.conn = await cached.promise;
    return cached.conn;
  }
  catch (err)
  {
    cached.promise = null;
    throw sanitizeDbError(err);
  }
}

// Check if database connection is currently active
export function isConnected()
{
  return mongoose.connection.readyState === 1;
}

const db = { connectDB, isConnected, sanitizeDbError };
export default db;
