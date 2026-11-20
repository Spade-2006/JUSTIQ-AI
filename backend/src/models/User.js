import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
        'Please provide a valid email address',
      ],
      index: true,
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false, // Prevents password hash from leaking in queries by default
    },
    role: {
      type: String,
      enum: {
        values: ['Lawyer', 'Court Official', 'Admin'],
        message: '{VALUE} is not a valid role. Allowed: Lawyer, Court Official, Admin',
      },
      default: 'Lawyer',
      index: true,
    },
    accountStatus: {
      type: String,
      enum: {
        values: ['Active', 'Pending', 'Suspended'],
        message: '{VALUE} is not a valid account status. Allowed: Active, Pending, Suspended',
      },
      default: 'Active',
      index: true,
    },
  },
  {
    timestamps: true, // Automatically manages createdAt and updatedAt
  }
);

// Compound / helper indexes if needed
UserSchema.index({ email: 1, accountStatus: 1 });

const User = mongoose.models.User || mongoose.model('User', UserSchema);

export default User;
