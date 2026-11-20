import mongoose from 'mongoose';

const HearingSchema = new mongoose.Schema(
  {
    caseReference: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Case',
      required: [true, 'Case reference is required'],
      index: true,
    },
    hearingDate: {
      type: Date,
      required: [true, 'Hearing date is required'],
      index: true,
    },
    hearingTime: {
      type: String,
      required: [true, 'Hearing time is required'],
      trim: true,
      default: '10:30 AM',
    },
    courtroom: {
      type: String,
      required: [true, 'Courtroom or hall number is required'],
      trim: true,
      default: 'Court Hall 4',
    },
    presidingJudge: {
      type: String,
      trim: true,
      default: 'Presiding District Judge',
    },
    hearingType: {
      type: String,
      enum: {
        values: [
          'First Appearance / Admission',
          'Notice & Service of Summons',
          'Written Statement / Pleadings',
          'Framing of Issues',
          'Plaintiff Evidence',
          'Defendant Evidence',
          'Final Arguments',
          'Judgment Pronouncement',
          'Interlocutory Application',
          'Miscellaneous',
        ],
        message: '{VALUE} is not a valid district court hearing type',
      },
      default: 'Final Arguments',
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: ['Upcoming', 'Completed', 'Adjourned', 'Cancelled'],
        message: '{VALUE} is not a valid hearing status. Allowed: Upcoming, Completed, Adjourned, Cancelled',
      },
      default: 'Upcoming',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for court cause list and case scheduling
HearingSchema.index({ hearingDate: 1, status: 1 });
HearingSchema.index({ caseReference: 1, hearingDate: -1 });

const Hearing = mongoose.models.Hearing || mongoose.model('Hearing', HearingSchema);

export default Hearing;
