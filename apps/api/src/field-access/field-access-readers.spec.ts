import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, sep } from 'path';

// Item 106 guard, per method (security review 5): every method that reads or writes-and-returns a governed field of
// the employee record (personal details, identifiers, bank accounts, change requests, the person's main email and
// phone, a joiner's details) is either gated by the ONE field access step, or is listed here with why it never shows a
// value to a viewer. A new method fails this test until it is gated or listed.
const SRC = join(__dirname, '..');
const OP = '(find\\w*|aggregate|groupBy|upsert|update\\w*|create\\w*)';
const READS = new RegExp(
  `(employeePersonalDetails|employeeIdentifiers|employeeBankAccount|employeeIntlBankAccount|employeeProfileRequest|preboarding)\\.${OP}\\b` +
    '|\\b(employee_personal_details|employee_identifiers|employee_bank_accounts|employee_intl_bank_accounts|employee_profile_requests|preboardings)\\b' +
    '|\\bprimary_(email|phone)\\b|\\.primary(Email|Phone)\\b' +
    // Helpers that return governed values: a method calling them is a reader too (review 5, indirection).
    '|\\b(identityView|currentDisplay|letterData|personalView)\\(|\\bprimary(Email|Phone): true' +
    // The company's own employee fields (answer 3061); the same table holds candidate and job fields.
    `|\\bcustomFieldValue\\.${OP}\\b|\\bcustom_field_values\\b` +
    // Documents (answer 3067): a PAN card, an Aadhaar copy, bank proof, a passport or address proof proves a field.
    '|\\b(document|documentVersion)\\.find\\w*\\(|\\bdocument_versions\\b' +
    // Custom object records (item 103): read only through the repository; every caller gates the values.
    '|\\b(listRecords|getRecord|recordsByIds|linkingRecords|searchTitles|exportRecords)\\(',
);
// A method or function declaration (class methods are indented two spaces).
const DECL = /^ {2}(?:(?:private|public|protected|static|readonly)\s+)*(?:async\s+)?([A-Za-z_]\w*)\s*(?:<[^>]*>)?\s*\(|^(?:export\s+)?(?:async\s+)?function\s+(\w+)|^(?:export\s+)?const\s+(\w+)\s*=/;
const NOT_DECL = /^ {2}(if|for|while|switch|return|catch|await|const|let)\b/;
const GATE = /(fieldAccess|fieldGate)\.(gates?|recordGates)\(/;
// A whole person row (no select) carries the main email and phone too (verification review, 5).
const WHOLE_PERSON = /\bperson\.find\w*\(/;
const isReader = (line: string) => READS.test(line) || (WHOLE_PERSON.test(line) && !/\bselect\s*:/.test(line));

/**
 * Methods that show values to a viewer: the method itself, or the named method it is gated through, calls the gate;
 * a pattern instead names the other safe form the method must use (the Service Desk shows a colleague's work email).
 */
const GATED: Record<string, string | RegExp> = {
  'service-desk/tickets.service.ts#searchPeople': /deskEmailSql\('p'\)\} AS primary_email/,
  'service-desk/tickets.service.ts#personNames': /deskEmails\(/,
  'service-desk/desk-org.service.ts#hrFacts': /emp \? \(emp\.workEmail/,
  'people/profile.service.ts#profile': 'people/profile.service.ts#fieldLevels',
  'people/profile.service.ts#identityView': 'people/profile.service.ts#fieldLevels', // only profile() shows it, through gateIdentity
  'people/profile.service.ts#reveal': '',
  'people/profile.service.ts#updatePersonal': '',
  'people/profile.service.ts#requestChange': '',
  'people/profile.service.ts#listRequests': '',
  'people/people.service.ts#person': '',
  'people/workforce.service.ts#employeeRows': '', // the people list and its CSV export
  'people/same-person.service.ts#side': '',
  'people/work-auth.service.ts#list': '',
  'documents/letters/fields.ts#letterData': 'documents/letters/letters.service.ts#mustSeeMerged', // preview and issue check the issuer first
  'documents/letters/letters.service.ts#prepare': 'documents/letters/letters.service.ts#mustSeeMerged', // through mayIssue
  'people/profile.service.ts#myChangeForm': '',
  'people/profile.service.ts#fieldsView': 'people/profile.service.ts#customLevels', // the company's own fields (3061)
  // Documents that prove a field (answer 3067): the list, the verification queue, the file and verifying.
  'documents/documents.service.ts#forPerson': 'documents/documents.service.ts#docLevels',
  'documents/documents.service.ts#queue': 'documents/documents.service.ts#docLevels',
  'documents/documents.service.ts#file': 'documents/documents.service.ts#docLevels',
  'documents/documents.service.ts#verify': 'documents/documents.service.ts#docLevels',
  'people/profile.service.ts#activity': '', // "uploaded the PAN card" is not mentioned where the field is hidden
  // Custom object records (item 103): the list and the record read values through recordGates and redactRecord.
  'custom-objects/custom-objects.service.ts#records': '',
  'custom-objects/custom-objects.service.ts#record': '',
  'custom-objects/custom-objects.service.ts#updateRecord': '',
  // Analytics (item 105): governed values are read only after every person behind the figures or rows passed the gate.
  'metrics/metrics.service.ts#governedValues': 'metrics/metrics.service.ts#mayUse',
  'metrics/reports.service.ts#governedValues': 'metrics/reports.service.ts#execute',
  // Part 2 review: link titles, related lists and search show titles only, through titlesOf (recordGates) or levels.
  // target's lines hold decorate's too (its generic signature is not read as a declaration here).
  'custom-objects/custom-objects.service.ts#target': 'custom-objects/custom-objects.service.ts#titlesOf',
  'custom-objects/custom-objects.service.ts#related': '',
  'custom-objects/custom-objects.service.ts#openFile': '',
  'custom-objects/custom-objects.service.ts#exportCsv': '',
  'custom-objects/custom-objects.service.ts#search': 'custom-objects/custom-objects.service.ts#titlesOf',
  'custom-objects/custom-objects.service.ts#pickOptions': 'custom-objects/custom-objects.service.ts#titlesOf',
};

const JOINER = "a joiner before day one: not an employee record (field access governs employee records); the joining flow's own keys apply";
const DESK = "a Service Desk requester's or customer's own contact (sending, matching, their own data); colleagues are shown by work email (review 4)";
const PROCESS = 'payroll and statutory processing under the payroll keys; not a view of the record (question 3065)';
const NONE = 'returns no value (a check, a count or a match)';
const HIRING = "candidate and job custom fields (hiring), not the employee record's";
const NAME = 'reads the whole person row for a name (or an address to send to); the row is never returned';

/** Methods that never show a person's governed value to a viewer, and why. */
const NOT_A_VIEW: Record<string, string> = {
  'documents/letters/letters.service.ts#acceptedOfferLetterIds': JOINER,
  'documents/letters/letters.service.ts#letterEmployment': NONE,
  'documents/person-access.ts#reachesPerson': NONE,
  'employee-history/employee-history.service.ts#spells': 'rehire options of a joining (not a governed field)',
  'engage/celebrations.service.ts#today': 'birthdays as day and month only, unless the person hides it (question 3069)',
  'workspace/workspace.service.ts#celebrations': 'birthdays as day and month only, unless the person hides it (question 3069)',
  'workspace/workspace.service.ts#counts': NONE,
  'expenses/payments.service.ts#createBatch': 'the bank file that pays expense claims (payment processing)',
  'lifecycle/alumni.service.ts#byEmail': NONE,
  'lifecycle/bgv-gate.ts#openConfirmationChecks': NONE,
  'lifecycle/contract-conversion.service.ts#prefill': JOINER,
  'lifecycle/contract-conversion.service.ts#start': JOINER,
  'lifecycle/exit-extras.service.ts#policySweepIn': 'retirement age from the date of birth; ' + NONE,
  'lifecycle/exit-extras.service.ts#upcoming': 'retirement date from the date of birth (the age, never the date); ' + NONE,
  'lifecycle/exits.service.ts#recordResignation': 'checks the resignation letter HR attached is this person\'s (its id only, never a field-proving document); ' + NONE,
  'lifecycle/exits.service.ts#myVrs': "the person's own VRS eligibility from their own date of birth; " + NONE,
  'lifecycle/joiners.service.ts#addIn': JOINER,
  'lifecycle/joiners.service.ts#board': JOINER,
  'lifecycle/joiners.service.ts#fromOffer': JOINER,
  'lifecycle/joiners.service.ts#get': JOINER,
  'lifecycle/joiners.service.ts#joining': JOINER,
  'lifecycle/joiners.service.ts#joiningSoon': JOINER,
  'lifecycle/joiners.service.ts#moveIn': JOINER,
  'lifecycle/joiners.service.ts#postpone': JOINER,
  'lifecycle/joiners.service.ts#rowView': JOINER,
  'lifecycle/joining.service.ts#askBgvConsent': JOINER,
  'lifecycle/joining.service.ts#bgvTracker': JOINER,
  'lifecycle/joining.service.ts#closeIn': JOINER,
  'lifecycle/joining.service.ts#declineByJoiner': JOINER,
  'lifecycle/joining.service.ts#joiner': JOINER,
  'lifecycle/joining.service.ts#markJoined': 'copies the joiner\'s details onto the new record on day one; returns the record id',
  'lifecycle/joining.service.ts#readyToOnboard': JOINER,
  'lifecycle/joining.service.ts#updatePlan': JOINER,
  'lifecycle/journeys.service.ts#access': NONE,
  'lifecycle/journeys.service.ts#journey': "a joiner's status and joining day (not a governed field)",
  'lifecycle/life-events.service.ts#firstThirtyDays': "a joiner's buddy (not a governed field)",
  'lifecycle/onboarding-extras.service.ts#addMembers': JOINER,
  'lifecycle/onboarding-extras.service.ts#batches': JOINER,
  'lifecycle/onboarding-extras.service.ts#joiner': JOINER,
  'lifecycle/onboarding-extras.service.ts#saveBatchIn': JOINER,
  'lifecycle/onboarding-extras.service.ts#sendLoi': JOINER,
  'lifecycle/onboarding-extras.service.ts#setBuddy': JOINER,
  'lifecycle/onboarding-extras.service.ts#setRehire': JOINER,
  'lifecycle/people-registers.service.ts#buddies': "joiners' buddies and joining days (not a governed field)",
  'lifecycle/portal.service.ts#bgvConsent': "the joiner's own portal",
  'lifecycle/portal.service.ts#dateMoved': "the joiner's own portal",
  'lifecycle/portal.service.ts#inPortal': "the joiner's own portal",
  'lifecycle/portal.service.ts#invite': "the joiner's own portal",
  'lifecycle/portal.service.ts#joinerByEmail': "the joiner's own portal",
  'lifecycle/portal.service.ts#me': "the joiner's own portal",
  'lifecycle/portal.service.ts#refresh': "the joiner's own portal",
  'lifecycle/portal.service.ts#remind': "the joiner's own portal",
  'lifecycle/portal.service.ts#saveSection': "the joiner's own portal",
  'lifecycle/portal.service.ts#signCode': "the joiner's own portal",
  'lifecycle/portal.service.ts#stepUpCode': "the joiner's own portal",
  'offers/offer-builder.service.ts#joiningDaySweep': JOINER,
  'offers/offer-builder.service.ts#record': JOINER,
  'payroll/actuarial.service.ts#census': 'gratuity valuation (statutory processing)',
  'payroll/bonus.service.ts#formC': PROCESS,
  'payroll/documents.service.ts#formerEmployee': PROCESS,
  'payroll/fnf.service.ts#lines': PROCESS,
  'payroll/golive.service.ts#readiness': NONE,
  'payroll/payout.service.ts#expedite': 'salary bank files (payment processing)',
  'payroll/payout.service.ts#waitingForIfsc': 'salary bank files (payment processing)',
  'payroll/payout.service.ts#writeBank': 'salary bank files (payment processing)',
  'payroll/payslips.service.ts#render': 'payslips (statutory documents, payroll keys and the person)',
  'payroll/payslips.service.ts#splitOf': 'payslips (statutory documents, payroll keys and the person)',
  'payroll/reports.service.ts#bank': 'the bank advice report (payment processing, payroll keys)',
  'payroll/runs.service.ts#notReadyPeople': NONE,
  'payroll/runs.service.ts#snapshot': PROCESS,
  'payroll/runs.service.ts#validate': NONE,
  'payroll/statutory-filings.service.ts#importedRows': PROCESS,
  'payroll/statutory-filings.service.ts#missingIds': NONE,
  'payroll/statutory-filings.service.ts#registerRows': PROCESS,
  'payroll/statutory-filings.service.ts#rowsFor': PROCESS,
  'payroll/statutory-filings.service.ts#tdsRows': PROCESS,
  'payroll/statutory-registers.service.ts#importPartA': PROCESS,
  'payroll/structures.service.ts#facts': NONE,
  'payroll/tax.service.ts#buildTaxInputs': PROCESS,
  'payroll/tax.service.ts#issueCertificate': PROCESS,
  'people/employee-import.service.ts#process': 'duplicate check on import by hash; ' + NONE,
  'people/erasure.service.ts#due': NONE,
  'people/erasure.service.ts#erase': 'erasure clears the values; returns none',
  'people/identity-checks.service.ts#view': 'when identity was attested and by whom (not the values)',
  'people/profile.service.ts#approve': 'returns the request id and status',
  'people/profile.service.ts#reject': 'returns the request id and status',
  'people/profile.service.ts#cancel': 'returns the request id and status',
  'people/profile.service.ts#pendingRequest': 'loads a request to decide it; returns none to the viewer',
  'people/profile.service.ts#birthday': 'the birthday as day and month only, unless the person hides it',
  'people/profile.service.ts#contactsOnFile': 'who is told of an identity or bank change (emails sent, never returned)',
  'candidates/candidates.service.ts#create': HIRING,
  'candidates/candidates.service.ts#list': HIRING,
  'candidates/candidates.service.ts#update': HIRING,
  'custom-fields/custom-field-values.ts#upsertCustomFieldValues': 'writes the values a caller already checked (setCustomFields gates which fields); returns none',
  'pipeline/pipeline.service.ts#createJob': HIRING,
  'pipeline/pipeline.service.ts#getBoard': HIRING,
  'pipeline/pipeline.service.ts#getJob': HIRING,
  'pipeline/pipeline.service.ts#updateJob': HIRING,
  'public-applications/public-applications.service.ts#quickApply': HIRING,
  'talent/merge.service.ts#merge': "moves a duplicate candidate's fields to the kept candidate; returns none",
  'documents/documents.service.ts#personName': NAME,
  'custom-objects/records.repository.ts#listRecords': 'the repository: adds the scope predicate; its callers gate the values',
  'custom-objects/records.repository.ts#getRecord': 'the repository: adds the scope predicate; its callers gate the values',
  'custom-objects/records.repository.ts#recordsByIds': 'the repository: adds the scope predicate; its callers gate the values',
  'custom-objects/records.repository.ts#linkingRecords': 'the repository: adds the scope predicate; its callers gate the values',
  'custom-objects/records.repository.ts#searchTitles': 'the repository: adds the scope predicate; its callers gate the values',
  'custom-objects/records.repository.ts#exportRecords': "the repository: the whole-company export's rows; exportRows redacts them",
  'custom-objects/custom-objects.service.ts#removeRecord': 'checks the record is in the delete scope; ' + NONE,
  'custom-objects/custom-objects.service.ts#apiRecords': "the public API (design §5): values through redactRecord with the Internal ceiling and the key's own caps (apiLevels); Personal and above, statutory and files never go out",
  'custom-objects/custom-objects.service.ts#apiRecord': "the public API (design §5): values through redactRecord with the Internal ceiling and the key's own caps (apiLevels); Personal and above, statutory and files never go out",
  'custom-objects/custom-objects.service.ts#apiUpdate': 'the public API: reads the stored record to merge a change (only fields the key may edit change); returns the id',
  'custom-objects/custom-objects.service.ts#apiCheckLinks': 'checks a link the key may make; ' + NONE,
  'custom-objects/custom-objects.service.ts#checkLinks': 'checks a link or file the writer may attach; ' + NONE,
  'custom-objects/custom-objects.service.ts#exportRows': "the whole-company export: every value through redactRecord with the System Admin audience's caps (adminGate); Confidential and Special never leave",
  'documents/documents.service.ts#expirySweep': 'expiry reminders to the person and HR (the type and the day, never the file)',
  'documents/documents.service.ts#fileOf': 'loads the file row for forPerson, queue and verify, which check field access first',
  'documents/documents.service.ts#request': 'asks people to upload a document; returns who was asked',
  'documents/documents.service.ts#statusesFor': 'statuses for joining and payroll checks; ' + NONE,
  'documents/documents.service.ts#storeVersion': 'stores an upload; returns the document id',
  'documents/documents.service.ts#uploaderName': NAME,
  'documents/reverification.service.ts#dueRows': 'which documents are due for re-verification (the type and the day, never the file); due() and ask() leave out a type whose field the viewer has Hidden, through documents.service.ts#provesLevels (answer 3082)',
  'custom-fields/custom-fields.service.ts#update': 'seals the values a field already has when it becomes Special (question 3080); returns the definition, never a value',
  'documents/reverification.service.ts#remindSweep': 'reminders to re-verify; ' + NONE,
  'lifecycle/exit-extras.service.ts#death': 'a death certificate on an exit (not a governed field)',
  'lifecycle/exit-extras.service.ts#setPayees': 'a succession certificate on an exit (not a governed field)',
  'lifecycle/joining.service.ts#updateCheck': 'a background check report (not a governed field)',
  'lifecycle/journeys.service.ts#closeDocumentTasksIn': 'closes journey tasks for uploaded documents; ' + NONE,
  'lifecycle/journeys.service.ts#startIn': 'closes journey tasks for uploaded documents; ' + NONE,
  'people/disability.service.ts#certificate': 'the disability certificate (its own module and key)',
  'people/disability.service.ts#declare': 'the disability certificate (its own module and key)',
  'people/preclearance.service.ts#report': 'a contract note of a reported trade (not a governed field)',
  'people/profile.service.ts#accessLog': "the person's own documents in their access log",
  'people/profile.service.ts#checkProof': 'checks a proof document is the person\'s; ' + NONE,
  'people/profile.service.ts#myData': "the person's own data export",
  'request-types/request-effects.service.ts#askDocument': 'asks for a document when a request is approved; ' + NONE,
  'documents/letters/letters.service.ts#draftIn': NAME,
  'documents/letters/letters.service.ts#issueAs': NAME,
  'documents/letters/letters.service.ts#register': NAME,
  'documents/letters/letters.service.ts#sign': "the signer's own name and address for their one-time code",
  'expenses/claims.service.ts#names': NAME,
  'expenses/reports.service.ts#names': NAME,
  'expenses/trips.service.ts#names': NAME,
  'lifecycle/alumni.service.ts#me': "the alumnus's own record",
  'lifecycle/journeys.service.ts#myTasks': NAME,
  'lifecycle/journeys.service.ts#raiseDeskRequests': 'raises Service Desk requests for a journey (the requester by id); returns none',
  'lifecycle/life-events.service.ts#list': NAME,
  'lifecycle/portal.service.ts#sign': "the joiner's own portal",
  'people/persons.ts#personForEmployee': 'finds or makes the person behind a new record; returns the id',
  'people/same-person.service.ts#merged': 'which person a merged one went into (ids and names)',
  'performance/feedback.service.ts#names': NAME,
  'performance/goals.service.ts#names': NAME,
  'service-desk/directory.service.ts#savePerson': 'saves a light people-list entry; returns its id',
  'people/profile.service.ts#personalView': 'shapes the details for profile() and updatePersonal(), which both pass it through gatePersonal',
  'service-desk/desk-email.ts#deskEmailSql': "the Service Desk's work-email form of a person's address (review 4)",
  'service-desk/desk-email.ts#deskEmails': "the Service Desk's work-email form of a person's address (review 4)",
  'people/profile.service.ts#currentDisplay': 'stored on the request; shown only through listRequests and myChangeForm, both gated',
  'people/profile.service.ts#duplicates': 'names the other record with the same PAN or account, never the value',
  'people/profile.service.ts#raiseIn': "a joiner's details become change requests on day one; returns the request id",
  'people/profile.service.ts#sameAsOnFile': NONE,
  'people/profile.service.ts#splitAccounts': 'which accounts a pay split may use (purpose, last four already masked) for the person or payroll',
  'people/restructure.service.ts#moveOne': 'UAN on file (a hash) for a transfer check; ' + NONE,
  'people/same-person.service.ts#JOINER_TABLES': 'a list of table names',
  'people/same-person.service.ts#merge': 'moves records between two person rows; returns the merged ids',
  'people/same-person.service.ts#moveJoiner': 'moves records between two person rows; returns the merged ids',
  'people/same-person.service.ts#samePersonPairs': 'matches by hash and email (SQL); the values are shown through side(), gated',
  'people/same-person.service.ts#unmerge': 'puts two person rows back; returns their ids',
  'people/workforce.service.ts#counts': NONE,
  'performance/comp.service.ts#payEquity': 'pay equity grouped by gender (perf.comp keys; groups, not the record; question 3069)',
  'referrals/referrals.service.ts#buildRows': "a referral's joining day (not a governed field)",
  'service-desk/customers.service.ts#account': DESK,
  'service-desk/kb.service.ts#namesOf': DESK,
  'service-desk/mail-out.service.ts#compose': DESK,
  'service-desk/mailbox-sync.service.ts#participants': DESK,
  'service-desk/me.service.ts#duplicates': DESK,
  'service-desk/me.service.ts#linkDuplicate': DESK,
  'service-desk/portal.service.ts#me': "the requester's own portal",
  'service-desk/privacy.service.ts#deskExportOf': "a requester's own data export (DPDP); also the help desk part of a data request answer",
  // Data requests (DPDP, DSAR parts 1-2): the person's own answer, under the privacy.dsar keys.
  'people/data-requests.service.ts#principal': JOINER + '; finds the legal entity and status only',
  'people/data-requests.service.ts#subject': JOINER + '; finds the person id only',
  'people/data-requests.service.ts#names': JOINER + '; names only, for the request list',
  'people/data-requests.service.ts#people': JOINER + '; names only, to pick whom a request is about',
  'people/data-requests.service.ts#contactOf': "answer 3208: the email or phone on record, used only to send the person's own one-time code; the handler sees it masked",
  // desk() is the last declaration before the module readers (READERS has a type, so it is not read as one here).
  'people/data-request-modules.ts#desk': "the data principal's answer to their own data request (DPDP): downloaded by the person, or by the privacy officer to hand over when they cannot sign in",
  'service-desk/privacy.service.ts#list': DESK,
  'service-desk/reports.service.ts#monthlyCustomerReports': DESK,
  'service-desk/surveys.service.ts#askRatings': DESK,
  'service-desk/surveys.service.ts#runSurveys': DESK,
  'service-desk/tickets.service.ts#searchContacts': DESK,
  'time/attendance-ops.service.ts#nightRegister': 'night work rules for women (a gender check); ' + NONE,
  'time/leave.service.ts#eligibility': 'leave eligibility by gender (maternity); ' + NONE,
  'time/night-work.service.ts#me': 'night work consent (a gender check); ' + NONE,
  'time/schedule.ts#nightProtected': 'shift rules by gender; ' + NONE,
};

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') && !p.endsWith('.spec.ts') ? [p] : [];
  });

/** Every method in src as `file#method` with its text, and the methods that touch a governed source. */
const methods = new Map<string, string>();
const readers = new Set<string>();
for (const f of files(SRC)) {
  const rel = relative(SRC, f).split(sep).join('/');
  if (rel.startsWith('field-access/')) continue;
  let cur = '(top)';
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    const m = line.match(DECL);
    if (m && !NOT_DECL.test(line)) cur = m[1] || m[2] || m[3];
    const key = `${rel}#${cur}`;
    methods.set(key, (methods.get(key) ?? '') + line + '\n');
    if (isReader(line)) readers.add(key);
  }
}

describe('item 106: every method that reads a governed employee field is gated or explained', () => {
  it('self-test: what counts as a reader', () => {
    expect(isReader('const p = await tx.person.findFirst({ where: { id } });')).toBe(true); // the whole row
    expect(isReader('const p = await tx.person.findFirst({ where: { id }, select: { givenName: true } });')).toBe(false);
    expect(isReader('const p = await tx.person.findMany({ where: { id }, select: { primaryEmail: true } });')).toBe(true);
    expect(isReader('const d = await tx.employeePersonalDetails.findFirst({ where: { employeeId } });')).toBe(true);
    expect(isReader('const v = this.personalView(row);')).toBe(true);
    expect(isReader('const e = await tx.employee.findFirst({ where: { id } });')).toBe(false);
  });

  it('no new reader: each method is gated or listed with its reason', () => {
    expect([...readers].filter((k) => !(k in GATED) && !(k in NOT_A_VIEW)).sort()).toEqual([]);
  });

  it('the gated methods really call the gate (themselves or through the named method)', () => {
    for (const [k, via] of Object.entries(GATED)) expect([k, (via instanceof RegExp ? methods.get(k)?.match(via) : methods.get(via || k)?.match(GATE))?.[0] ?? null]).toEqual([k, expect.any(String)]);
  });

  it('the lists are not stale', () => {
    expect([...Object.keys(GATED), ...Object.keys(NOT_A_VIEW)].filter((k) => !readers.has(k)).sort()).toEqual([]);
  });
});
