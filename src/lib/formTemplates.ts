// ForgeSync Form Template Library — 991 fillable templates generated from a
// care-sector taxonomy (mirroring the original Base44 library size).
// Every template is a real form: domain fields, validation, draft/submit,
// duplicate, print, export, assignment and a status workflow.

export type FormAudience = 'participant' | 'worker' | 'organisation' | 'admin'
export type FieldType = 'text' | 'textarea' | 'select' | 'date' | 'number' | 'checkbox' | 'rating' | 'yesno'

export interface FormField {
  key: string
  label: string
  type: FieldType
  required?: boolean
  options?: string[]
  help?: string
}

export interface FormTemplate {
  id: string
  code: string
  name: string
  category: string
  sector: string
  audience: FormAudience
  description: string
  version: number
  estimatedMinutes: number
  fields: FormField[]
  adminOnly: boolean
}

interface CategoryDef {
  category: string
  sector: string
  audience: FormAudience
  adminOnly?: boolean
  topics: string[]
  types: string[]
  fields: FormField[]
}

const f = (key: string, label: string, type: FieldType, required = false, options?: string[], help?: string): FormField =>
  ({ key, label, type, required, options, help })

const COMMON: FormField[] = [
  f('date', 'Date completed', 'date', true),
  f('completedBy', 'Completed by', 'text', true),
  f('summary', 'Summary / key points', 'textarea', true),
  f('actions', 'Actions & follow-ups (owner + due date)', 'textarea'),
  f('reviewDate', 'Next review date', 'date'),
]

const CATEGORIES: CategoryDef[] = [
  { category: 'NDIS Plans & Funding', sector: 'NDIS', audience: 'participant',
    topics: ['Plan Review Preparation', 'Goal Progress', 'Funding Utilisation', 'Plan Variation Request', 'Support Coordination Report', 'Capacity Building Outcome', 'Core Supports Usage', 'Capital Supports Request', 'Transport Funding', 'Assistive Technology Justification', 'Home Modifications Request', 'SDA Eligibility Evidence', 'SIL Roster of Care', 'Plan Reassessment Evidence'],
    types: ['Report', 'Checklist', 'Request'],
    fields: [f('ndisNumber', 'NDIS number', 'text'), f('planDates', 'Plan start – end', 'text', true), f('budgetCategory', 'Budget category', 'select', true, ['Core', 'Capacity Building', 'Capital', 'Stated supports']), f('amount', 'Amount claimed / requested ($)', 'number'), f('evidence', 'Evidence attached / referenced', 'textarea')] },
  { category: 'Participant Intake & Onboarding', sector: 'All sectors', audience: 'participant',
    topics: ['Referral Intake', 'Service Agreement', 'Consent to Share Information', 'Photo & Media Consent', 'Emergency Contact Update', 'Communication Profile', 'Cultural & Language Needs', 'Allergy & Medical Alert', 'Dietary Requirements', 'Mobility & Transfer Needs', 'Personal Care Preferences', 'Behavioural Triggers Profile', 'Key Worker Allocation', 'Welcome Pack Acknowledgement'],
    types: ['Form', 'Checklist', 'Assessment'],
    fields: [f('referrer', 'Referrer / source', 'text'), f('consentGiven', 'Consent given by participant/representative', 'yesno', true), f('risks', 'Known risks at intake', 'textarea'), f('startDate', 'Service start date', 'date')] },
  { category: 'Care Plans & Reviews', sector: 'All sectors', audience: 'participant',
    topics: ['Person-Centred Care Plan', 'Support Plan', 'Goal Plan', 'Health Action Plan', 'Hospital Passport', 'Mealtime Management Plan', 'Continence Plan', 'Skin Integrity Plan', 'Falls Prevention Plan', 'Seizure Management Plan', 'Diabetes Management Plan', 'Asthma Action Plan', 'Anaphylaxis Plan', 'End of Life Wishes'],
    types: ['Plan', 'Review', 'Checklist'],
    fields: [f('goals', 'Goals this plan supports', 'textarea', true), f('strategies', 'Strategies / how support is delivered', 'textarea', true), f('responsible', 'Responsible person', 'text'), f('participantInput', 'Participant / family input', 'textarea')] },
  { category: 'Risk Assessments', sector: 'Safety', audience: 'participant',
    topics: ['Falls Risk', 'Manual Handling Risk', 'Choking Risk', 'Absconding Risk', 'Self-Harm Risk', 'Aggression Risk', 'Home Environment Risk', 'Community Access Risk', 'Transport Risk', 'Water Safety Risk', 'Fire Safety Risk', 'Medication Risk', 'Infection Risk', 'Lone Worker Risk'],
    types: ['Assessment', 'Review', 'Control Plan'],
    fields: [f('hazard', 'Hazard identified', 'textarea', true), f('likelihood', 'Likelihood (1–5)', 'rating', true), f('consequence', 'Consequence (1–5)', 'rating', true), f('controls', 'Controls in place', 'textarea', true), f('residual', 'Residual risk rating', 'select', true, ['Low', 'Medium', 'High', 'Extreme'])] },
  { category: 'Incidents & Safety', sector: 'Safety', audience: 'organisation',
    topics: ['Incident Report', 'Near Miss Report', 'Injury Report', 'Property Damage Report', 'Missing Person Report', 'Medication Error Report', 'Behaviour Incident', 'Restrictive Practice Use', 'Reportable Incident Notification', 'Witness Statement', 'Debrief Record', 'Corrective Action Plan', 'Hazard Report', 'Vehicle Incident'],
    types: ['Report', 'Investigation', 'Follow-up'],
    fields: [f('incidentAt', 'Date & time of incident', 'text', true), f('location', 'Location', 'text', true), f('severity', 'Severity', 'select', true, ['Low', 'Medium', 'High', 'Critical']), f('immediateAction', 'Immediate action taken', 'textarea', true), f('notified', 'Who was notified', 'text')] },
  { category: 'Medication', sector: 'Health', audience: 'participant',
    topics: ['Medication Administration Record', 'PRN Administration', 'Medication Refusal', 'Missed Dose', 'Medication Stock Count', 'Medication Storage Check', 'Medication Competency', 'Pharmacy Order', 'Medication Change Notification', 'Self-Administration Assessment', 'Medication Incident Review', 'Controlled Drug Register', 'Medication Handover', 'Expiry Date Audit'],
    types: ['Record', 'Checklist', 'Review'],
    fields: [f('medication', 'Medication & strength', 'text', true), f('dose', 'Dose given', 'text'), f('route', 'Route', 'select', false, ['Oral', 'Topical', 'Inhaled', 'Injection', 'Other']), f('fiveRights', 'Five rights checked', 'checkbox', true), f('effect', 'Effect / outcome', 'textarea')] },
  { category: 'Behaviour Support', sector: 'NDIS', audience: 'participant',
    topics: ['Functional Behaviour Assessment', 'Behaviour Support Plan', 'Positive Behaviour Strategies', 'ABC Observation', 'Restrictive Practice Authorisation', 'Restrictive Practice Reduction Plan', 'De-escalation Plan', 'Sensory Profile', 'Trigger & Early Signs Log', 'Post-Incident Debrief', 'Behaviour Data Summary', 'Specialist Consultation Note', 'Family Behaviour Input', 'School Behaviour Liaison'],
    types: ['Plan', 'Assessment', 'Log'],
    fields: [f('behaviour', 'Behaviour of concern', 'textarea', true), f('function', 'Likely function', 'select', false, ['Escape/avoid', 'Attention', 'Tangible', 'Sensory', 'Unknown']), f('strategies', 'Strategies that work', 'textarea', true), f('rpUsed', 'Restrictive practice used?', 'yesno')] },
  { category: 'Health & Clinical', sector: 'Health', audience: 'participant',
    topics: ['Health Assessment', 'GP Visit Summary', 'Allied Health Referral', 'Physiotherapy Report', 'Occupational Therapy Report', 'Speech Pathology Report', 'Psychology Session Note', 'Dietitian Review', 'Wound Care Record', 'Blood Pressure Log', 'Blood Glucose Log', 'Weight Chart', 'Bowel Chart', 'Pain Assessment'],
    types: ['Record', 'Referral', 'Review'],
    fields: [f('clinician', 'Clinician / service', 'text'), f('findings', 'Findings', 'textarea', true), f('recommendations', 'Recommendations', 'textarea'), f('followUp', 'Follow-up appointment', 'date')] },
  { category: 'Aged Care', sector: 'Aged Care', audience: 'participant',
    topics: ['Home Care Package Review', 'ACAT Assessment Summary', 'Frailty Assessment', 'Cognitive Screening', 'Depression Screening', 'Nutrition Screening', 'Pressure Injury Risk', 'Advance Care Directive', 'Respite Booking', 'Domestic Assistance Plan', 'Social Support Plan', 'Carer Support Plan', 'Dementia Care Plan', 'Palliative Care Plan'],
    types: ['Assessment', 'Plan', 'Review'],
    fields: [f('packageLevel', 'Package / funding level', 'select', false, ['CHSP', 'HCP Level 1', 'HCP Level 2', 'HCP Level 3', 'HCP Level 4', 'Residential']), f('adl', 'ADL support needs', 'textarea'), f('carer', 'Carer details / needs', 'textarea')] },
  { category: 'Mental Health', sector: 'Mental Health', audience: 'participant',
    topics: ['Mental Health Assessment', 'Safety Plan', 'Crisis Plan', 'Recovery Plan', 'Wellness Plan', 'Risk of Harm Screening', 'Substance Use Screening', 'Trauma-Informed Care Plan', 'Psychosocial Support Plan', 'Peer Support Session', 'Relapse Prevention Plan', 'Hospital Discharge Plan', 'Carer Education Record', 'Outcome Measure (K10)'],
    types: ['Plan', 'Assessment', 'Session Note'],
    fields: [f('presentation', 'Current presentation', 'textarea', true), f('protective', 'Protective factors', 'textarea'), f('coping', 'Coping strategies agreed', 'textarea'), f('escalation', 'Escalation contacts', 'textarea')] },
  { category: 'Youth & Family', sector: 'Youth & Family', audience: 'participant',
    topics: ['Youth Intake Assessment', 'Family Support Plan', 'Child Safety Concern', 'School Liaison Record', 'Mentoring Session', 'Case Management Plan', 'Family Group Conference', 'Parenting Support Session', 'Youth Risk Screening', 'Outreach Contact Log', 'Housing Support Plan', 'Education Engagement Plan', 'Cultural Support Plan', 'Transition to Independence Plan'],
    types: ['Plan', 'Assessment', 'Session Note'],
    fields: [f('youngPerson', 'Young person / family', 'text', true), f('strengths', 'Strengths & protective factors', 'textarea'), f('concerns', 'Concerns', 'textarea'), f('consent', 'Consent / confidentiality discussed', 'checkbox', true)] },
  { category: 'Home & Community', sector: 'Home Care', audience: 'participant',
    topics: ['Home Safety Check', 'Domestic Cleaning Checklist', 'Meal Preparation Record', 'Shopping Assistance', 'Community Access Plan', 'Social Activity Record', 'Transport Log', 'Garden Maintenance Request', 'Home Maintenance Request', 'Pet Care Record', 'Laundry Service Record', 'Respite at Home Record', 'Overnight Support Record', 'Sleepover Handover'],
    types: ['Checklist', 'Record', 'Request'],
    fields: [f('address', 'Service address', 'text'), f('tasksDone', 'Tasks completed', 'textarea', true), f('issues', 'Issues found', 'textarea'), f('nextVisit', 'Next visit', 'date')] },
  { category: 'Supported Living (SIL/SDA)', sector: 'NDIS', audience: 'organisation',
    topics: ['House Routine', 'Shared Living Agreement', 'House Meeting Minutes', 'Vacancy Referral', 'Compatibility Assessment', 'Fire Drill Record', 'Emergency Evacuation Plan', 'House Inspection', 'Kitchen Safety Audit', 'Bathroom Safety Audit', 'Visitor Log', 'Key Register', 'Appliance Safety Check', 'Tenancy Support Plan'],
    types: ['Record', 'Checklist', 'Audit'],
    fields: [f('house', 'House / property', 'text', true), f('residents', 'Residents involved', 'text'), f('findings', 'Findings', 'textarea'), f('compliant', 'Compliant?', 'yesno')] },
  { category: 'Rostering & Shifts', sector: 'Operations', audience: 'worker',
    topics: ['Shift Handover', 'Shift Note', 'Progress Note', 'Shift Swap Request', 'Availability Update', 'Leave Request', 'Overtime Approval', 'Sleepover Record', 'Active Night Record', 'Travel Claim', 'Kilometre Log', 'Timesheet Correction', 'Buddy Shift Report', 'Unfilled Shift Escalation'],
    types: ['Form', 'Request', 'Log'],
    fields: [f('shiftDate', 'Shift date', 'date', true), f('hours', 'Hours', 'number'), f('handover', 'Handover points', 'textarea'), f('approvedBy', 'Approved by', 'text')] },
  { category: 'HR & Recruitment', sector: 'Workforce', audience: 'admin', adminOnly: true,
    topics: ['Position Description', 'Interview Scorecard', 'Reference Check', 'Offer of Employment', 'Employment Contract Variation', 'Probation Review', 'Performance Review', 'Performance Improvement Plan', 'Disciplinary Meeting Record', 'Grievance Record', 'Exit Interview', 'Resignation Acceptance', 'Return to Work Plan', 'Workplace Investigation'],
    types: ['Form', 'Record', 'Checklist'],
    fields: [f('employee', 'Employee / candidate', 'text', true), f('role', 'Role', 'text'), f('outcome', 'Outcome / decision', 'textarea', true), f('confidential', 'Confidential — HR only', 'checkbox')] },
  { category: 'Worker Onboarding & Compliance', sector: 'Workforce', audience: 'worker',
    topics: ['Worker Induction', 'NDIS Worker Screening Check', 'Working With Vulnerable People Check', 'Police Check Record', 'First Aid Certificate Record', 'CPR Certificate Record', 'Manual Handling Training', 'Medication Competency Sign-off', 'Code of Conduct Acknowledgement', 'Confidentiality Agreement', 'Vehicle & Licence Check', 'Immunisation Record', 'Buddy Shift Sign-off', 'Probation Checklist'],
    types: ['Checklist', 'Record', 'Acknowledgement'],
    fields: [f('worker', 'Worker name', 'text', true), f('expiry', 'Expiry date', 'date'), f('verified', 'Verified against original', 'checkbox', true), f('documentRef', 'Document reference', 'text')] },
  { category: 'Training & Development', sector: 'Workforce', audience: 'worker',
    topics: ['Training Needs Analysis', 'Course Enrolment', 'Training Attendance', 'Competency Assessment', 'Supervision Session', 'Reflective Practice', 'Mentoring Session', 'Professional Development Plan', 'Toolbox Talk', 'In-Service Evaluation', 'E-Learning Completion', 'Clinical Supervision', 'Leadership Development Plan', 'Study Leave Request'],
    types: ['Record', 'Plan', 'Evaluation'],
    fields: [f('course', 'Course / topic', 'text', true), f('provider', 'Provider', 'text'), f('competent', 'Competency demonstrated', 'yesno'), f('reflection', 'Reflection / learning', 'textarea')] },
  { category: 'Quality & Compliance', sector: 'Quality', audience: 'organisation',
    topics: ['Internal Audit', 'NDIS Practice Standards Evidence', 'Policy Review', 'Procedure Review', 'Continuous Improvement Register', 'Complaint Record', 'Feedback Record', 'Compliment Record', 'Corrective Action Register', 'Document Control Record', 'Privacy Breach Record', 'Record Retention Review', 'Service Self-Assessment', 'External Audit Preparation'],
    types: ['Audit', 'Register', 'Review'],
    fields: [f('standard', 'Standard / requirement', 'text'), f('evidence', 'Evidence sighted', 'textarea', true), f('rating', 'Rating', 'select', true, ['Met', 'Partially met', 'Not met', 'N/A']), f('improvement', 'Improvement action', 'textarea')] },
  { category: 'Finance & Billing', sector: 'Finance', audience: 'admin', adminOnly: true,
    topics: ['Invoice Request', 'NDIS Claim Batch', 'Plan-Managed Invoice', 'Quote for Services', 'Service Agreement Pricing', 'Petty Cash Record', 'Expense Claim', 'Purchase Order', 'Supplier Invoice Approval', 'Participant Money Handling', 'Trust Account Record', 'Fee Waiver Request', 'Debt Follow-up', 'Budget Forecast'],
    types: ['Form', 'Record', 'Approval'],
    fields: [f('amount', 'Amount ($)', 'number', true), f('costCentre', 'Cost centre / program', 'text'), f('approved', 'Approved by', 'text'), f('receipt', 'Receipt / reference', 'text')] },
  { category: 'Security Operations', sector: 'Security', audience: 'worker',
    topics: ['Patrol Report', 'Static Guard Handover', 'Access Control Log', 'Visitor Sign-in Audit', 'Alarm Response Report', 'CCTV Review Log', 'Key Handover', 'Incident Escalation', 'Welfare Check', 'Crowd Control Plan', 'Event Security Brief', 'Vehicle Patrol Log', 'Checkpoint Scan Audit', 'Duress Alarm Test'],
    types: ['Report', 'Log', 'Checklist'],
    fields: [f('site', 'Site', 'text', true), f('patrolTime', 'Patrol / event time', 'text', true), f('observations', 'Observations', 'textarea', true), f('escalated', 'Escalated to control room?', 'yesno')] },
  { category: 'Assessments & Screening', sector: 'Clinical', audience: 'participant',
    topics: ['Functional Capacity Assessment', 'Adaptive Behaviour Assessment', 'Communication Assessment', 'Sensory Assessment', 'Mobility Assessment', 'Cognition Screening', 'Capacity & Decision-Making Assessment', 'Financial Capacity Assessment', 'Driving Assessment Referral', 'Vocational Assessment', 'Literacy & Numeracy Screening', 'Digital Literacy Assessment', 'Social Skills Assessment', 'Independent Living Skills Assessment'],
    types: ['Assessment', 'Screening', 'Report'],
    fields: [f('tool', 'Tool / method used', 'text'), f('score', 'Score / result', 'text'), f('interpretation', 'Interpretation', 'textarea', true), f('recommendations', 'Recommendations', 'textarea')] },
  { category: 'Goals, Outcomes & Employment', sector: 'NDIS', audience: 'participant',
    topics: ['Goal Setting', 'Goal Review', 'Employment Readiness', 'Job Search Plan', 'Work Experience Placement', 'Employer Engagement Record', 'Customised Employment Profile', 'Discovery Activity Record', 'Micro-Enterprise Plan', 'Volunteering Placement', 'Education Enrolment Support', 'Community Participation Plan', 'Skill Development Plan', 'Outcome Measurement'],
    types: ['Plan', 'Review', 'Record'],
    fields: [f('goal', 'Goal', 'textarea', true), f('baseline', 'Baseline', 'textarea'), f('progress', 'Progress since last review', 'textarea'), f('nextSteps', 'Next steps', 'textarea')] },
  { category: 'Communication & Family', sector: 'All sectors', audience: 'participant',
    topics: ['Family Meeting Minutes', 'Case Conference Minutes', 'Stakeholder Update', 'Advocate Contact Record', 'Guardian / Nominee Record', 'Interpreter Booking', 'Easy Read Summary', 'Complaint Response Letter', 'Service Change Notification', 'Holiday Closure Notice', 'Emergency Contact Drill', 'Feedback Survey', 'Satisfaction Survey', 'Newsletter Contribution'],
    types: ['Record', 'Letter', 'Survey'],
    fields: [f('attendees', 'Attendees / recipients', 'text'), f('decisions', 'Decisions / message', 'textarea', true), f('sentVia', 'Sent via', 'select', false, ['Email', 'Phone', 'In person', 'Post', 'Portal'])] },
  { category: 'Property, Fleet & Assets', sector: 'Operations', audience: 'organisation',
    topics: ['Property Inspection', 'Maintenance Request', 'Vehicle Pre-Start Check', 'Vehicle Service Record', 'Fuel Log', 'Asset Register Update', 'Equipment Loan', 'Assistive Equipment Maintenance', 'Hoist Service Record', 'Wheelchair Service Record', 'IT Equipment Issue', 'Phone Allocation', 'Uniform Issue', 'Damage Report'],
    types: ['Checklist', 'Request', 'Record'],
    fields: [f('asset', 'Asset / property / vehicle', 'text', true), f('condition', 'Condition', 'select', true, ['Good', 'Fair', 'Poor', 'Unsafe — removed from service']), f('workRequired', 'Work required', 'textarea'), f('cost', 'Estimated cost ($)', 'number')] },
  { category: 'Governance & Management', sector: 'Governance', audience: 'admin', adminOnly: true,
    topics: ['Board Meeting Minutes', 'Executive Report', 'Strategic Plan Review', 'Risk Register Entry', 'Business Continuity Plan', 'Emergency Management Plan', 'Delegation of Authority', 'Conflict of Interest Declaration', 'Gift Register', 'Tender Submission Checklist', 'Grant Application', 'Grant Acquittal', 'Insurance Claim', 'Legal Matter Record'],
    types: ['Record', 'Plan', 'Declaration'],
    fields: [f('matter', 'Matter', 'text', true), f('decision', 'Decision / position', 'textarea', true), f('riskRating', 'Risk rating', 'select', false, ['Low', 'Medium', 'High', 'Extreme'])] },
  { category: 'Digital, Privacy & Records', sector: 'Governance', audience: 'organisation',
    topics: ['Privacy Impact Assessment', 'Data Breach Response', 'Access Request (Participant)', 'Record Correction Request', 'Consent Withdrawal', 'Photo Release Register', 'Social Media Consent', 'IT Access Request', 'IT Access Removal', 'Password Reset Log', 'Device Return', 'Archive Box Register', 'File Audit', 'Information Sharing Agreement'],
    types: ['Form', 'Register', 'Assessment'],
    fields: [f('requester', 'Requester', 'text', true), f('records', 'Records involved', 'textarea', true), f('legalBasis', 'Authority / legal basis', 'text'), f('completed', 'Completed & verified', 'checkbox')] },
]

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function buildTemplates(): FormTemplate[] {
  const out: FormTemplate[] = []
  for (const cat of CATEGORIES) {
    for (const topic of cat.topics) {
      for (const type of cat.types) {
        const name = topic.toLowerCase().endsWith(type.toLowerCase()) ? topic : `${topic} ${type}`
        out.push({
          id: `${slug(cat.category)}--${slug(name)}`,
          code: `FS-${String(out.length + 1).padStart(4, '0')}`,
          name,
          category: cat.category,
          sector: cat.sector,
          audience: cat.audience,
          description: `${name} — ${cat.category} template for ${cat.sector}. Fill in, save a draft, submit for review, print or export.`,
          version: 1,
          estimatedMinutes: 5 + (name.length % 20),
          fields: [
            f('subject', cat.audience === 'participant' ? 'Participant name' : cat.audience === 'worker' ? 'Worker name' : 'Subject / reference', 'text', true),
            ...cat.fields,
            ...COMMON,
            f('declaration', 'I confirm this information is true and complete', 'checkbox', true),
          ],
          adminOnly: !!cat.adminOnly,
        })
      }
    }
  }
  // 26 categories × 14 topics × 3 form types = 1,092 templates,
  // covering (and exceeding) the original 991-template library.
  return out
}

export const FORM_TEMPLATES: FormTemplate[] = buildTemplates()
export const FORM_CATEGORIES: string[] = [...new Set(FORM_TEMPLATES.map((t) => t.category))]
export const FORM_SECTORS: string[] = [...new Set(FORM_TEMPLATES.map((t) => t.sector))]

export type SubmissionStatus = 'draft' | 'submitted' | 'in-review' | 'approved' | 'returned' | 'archived'

export interface FormSubmission {
  id: string
  templateId: string
  templateName: string
  category: string
  status: SubmissionStatus
  assignedTo: string
  values: Record<string, string>
  createdAt: string
  updatedAt: string
  submittedAt?: string
  liveId?: string
  history: { at: string; event: string }[]
}
