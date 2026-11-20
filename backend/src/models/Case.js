import mongoose from 'mongoose';

const CaseSchema = new mongoose.Schema(
  {
    caseNumber: {
      type: String,
      required: [true, 'Case number is required'],
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    caseTitle: {
      type: String,
      required: [true, 'Case title is required'],
      trim: true,
      index: true,
    },
    caseType: {
      type: String,
      enum: {
        values: [
          'Civil Suit',
          'Commercial Suit',
          'Criminal Matter',
          'Execution Petition',
          'Probate / Succession',
          'Family Matter',
          'Summary Suit (Order 37)',
          'Other',
        ],
        message: '{VALUE} is not a valid case type',
      },
      default: 'Commercial Suit',
      index: true,
    },
    court: {
      type: String,
      required: [true, 'District Court jurisdiction is required'],
      trim: true,
      index: true,
    },
    plaintiff: {
      type: String,
      required: [true, 'Plaintiff / Complainant name is required'],
      trim: true,
    },
    defendant: {
      type: String,
      required: [true, 'Defendant / Accused name is required'],
      trim: true,
    },
    assignedLawyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    relatedJudgments: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Judgment',
      },
    ],
    caseStatus: {
      type: String,
      enum: {
        values: ['Active', 'Pending', 'Adjourned', 'Disposed', 'Closed'],
        message: '{VALUE} is not a valid case status. Allowed: Active, Pending, Adjourned, Disposed, Closed',
      },
      default: 'Active',
      index: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for searching, filtering and court-wise listing
CaseSchema.index({ caseTitle: 'text', description: 'text', plaintiff: 'text', defendant: 'text' });
CaseSchema.index({ court: 1, caseStatus: 1 });
CaseSchema.index({ assignedLawyer: 1, caseStatus: 1 });

const Case = mongoose.models.Case || mongoose.model('Case', CaseSchema);

export default Case;
