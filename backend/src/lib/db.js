import mongoose from 'mongoose';

/**
 * Global cache across hot reloads in Next.js development.
 * Prevents multiple connections from opening during HMR.
 */
let cached = global.mongoose;

if (!cached) {
  cached = global.mongoose = { conn: null, promise: null };
}

/**
 * Sanitizes MongoDB connection error messages to prevent exposing database
 * credentials, usernames, or cluster replica hostnames in client responses or logs.
 *
 * @param {Error} err
 * @returns {Error}
 */
export function sanitizeDbError(err) {
  if (!err) return new Error('Unknown database error');

  // Strip mongodb URIs containing passwords or userinfo
  const sanitizedMessage = (err.message || 'Database connection error').replace(
    /mongodb(\+srv)?:\/\/[^@\s]+@/gi,
    'mongodb$1://***:***@'
  );

  const cleanError = new Error(sanitizedMessage);
  cleanError.name = err.name || 'DatabaseError';
  cleanError.code = err.code || 'DB_ERROR';
  cleanError.status = 500;
  return cleanError;
}

/**
 * Connect to MongoDB Atlas or local MongoDB instance with connection pooling
 * and graceful error handling.
 * 
 * @returns {Promise<typeof mongoose>}
 */
export async function connectDB() {
  const MONGODB_URI = process.env.DATABASE_URL;

  if (!MONGODB_URI) {
    const error = new Error(
      'Missing DATABASE_URL environment variable. Please configure it in your backend environment.'
    );
    error.status = 500;
    error.code = 'CONFIG_MISSING_DATABASE_URL';
    throw error;
  }

  // If already connected, return cached connection
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      maxPoolSize: 10,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      family: 4, // Force IPv4 to prevent Windows/Node localhost IPv6 timeout lag
    };

    cached.promise = mongoose
      .connect(MONGODB_URI, opts)
      .then((mongooseInstance) => {
        return mongooseInstance;
      })
      .catch(async (err) => {
        cached.promise = null;
        // In development or test, if Atlas is unreachable due to dynamic IP whitelisting,
        // attempt automatic local MongoDB fallback (127.0.0.1:27017)
        if (
          (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') &&
          !MONGODB_URI.includes('127.0.0.1') &&
          !MONGODB_URI.includes('localhost')
        ) {
          try {
            console.warn('MongoDB Atlas connection failed. Attempting local MongoDB (127.0.0.1:27017) fallback...');
            const localInstance = await mongoose.connect('mongodb://127.0.0.1:27017/justiq_dev', opts);
            return localInstance;
          } catch {
            // Both failed, proceed to throw sanitized error
          }
        }
        throw sanitizeDbError(err);
      });
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    throw sanitizeDbError(err);
  }

  return cached.conn;
}

/**
 * Check if the database connection is currently active.
 * readyState: 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
 * @returns {boolean}
 */
export function isConnected() {
  return mongoose.connection.readyState === 1;
}

const db = {
  connectDB,
  isConnected,
  sanitizeDbError,
};

export default db;
