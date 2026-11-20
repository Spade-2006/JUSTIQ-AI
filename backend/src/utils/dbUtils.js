import mongoose from 'mongoose';

/**
 * Checks if a given string or value is a valid MongoDB ObjectId.
 * @param {string|mongoose.Types.ObjectId} id
 * @returns {boolean}
 */
export function isValidObjectId(id) {
  if (!id) return false;
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === String(id);
}

/**
 * Converts a string to mongoose.Types.ObjectId safely.
 * @param {string} id
 * @returns {mongoose.Types.ObjectId|null}
 */
export function toObjectId(id) {
  if (!isValidObjectId(id)) return null;
  return new mongoose.Types.ObjectId(id);
}

/**
 * Transforms MongoDB documents for clean client API responses:
 * - Renames `_id` to `id`
 * - Removes internal `__v`
 * - Removes sensitive fields like `passwordHash` if present
 * 
 * @param {Object} doc - Mongoose document or plain object
 * @returns {Object}
 */
export function sanitizeDocument(doc) {
  if (!doc) return null;

  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };

  if (plain._id) {
    plain.id = plain._id.toString();
    delete plain._id;
  }

  delete plain.__v;
  delete plain.passwordHash;

  // Recursively sanitize populated objects or arrays of documents
  for (const [key, value] of Object.entries(plain)) {
    if (value && typeof value === 'object') {
      if (Array.isArray(value)) {
        plain[key] = value.map((item) => (item && typeof item === 'object' && item._id ? sanitizeDocument(item) : item));
      } else if (value._id) {
        plain[key] = sanitizeDocument(value);
      }
    }
  }

  return plain;
}

/**
 * Helper to build standard paginated query results.
 * 
 * @param {mongoose.Model} model - Mongoose Model
 * @param {Object} [filter={}] - MongoDB query filter
 * @param {Object} [options={}] - Query options (page, limit, sort, populate, select)
 * @returns {Promise<{data: Array, pagination: Object}>}
 */
export async function paginateQuery(model, filter = {}, options = {}) {
  const page = Math.max(1, parseInt(options.page, 10) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(options.limit, 10) || 20));
  const skip = (page - 1) * limit;
  const sort = options.sort || { createdAt: -1 };

  let query = model.find(filter).sort(sort).skip(skip).limit(limit);

  if (options.select) {
    query = query.select(options.select);
  }

  if (options.populate) {
    query = query.populate(options.populate);
  }

  const [items, total] = await Promise.all([
    query.exec(),
    model.countDocuments(filter),
  ]);

  return {
    data: items.map(sanitizeDocument),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNext: page * limit < total,
      hasPrev: page > 1,
    },
  };
}

const dbUtils = {
  isValidObjectId,
  toObjectId,
  sanitizeDocument,
  paginateQuery,
};

export default dbUtils;
