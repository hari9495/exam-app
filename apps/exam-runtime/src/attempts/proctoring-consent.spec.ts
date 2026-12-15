import { aiReviewerOf, consentAgreement, consentRows, consentText, type AiReviewer } from './proctoring-consent';
import type { ExamProctoringConfig } from './proctoring-config';

const base: ExamProctoringConfig = {
  enableAntiCheating: true,
  webcamEnabled: true,
  webcamAiAnalysisEnabled: false,
  webcamRecordOnly: false,
  enforcement: 'block',
  strikeLimit: 3,
  disabledSignals: [],
  screenCaptureEnabled: false,
  lockdownRequired: false,
  faceVerificationEnabled: false,
  faceEnrolmentPolicy: 'retry_then_allow',
};
const anthropic = aiReviewerOf({ aiProvider: 'anthropic', aiBaseUrl: null });
const row = (c: ExamProctoringConfig, what: string, face = false) => consentRows(c, anthropic, face).find((r) => r.what === what);

describe('proctoring consent rows (answer 3193)', () => {
  it('adds the AI review row when webcam AI is on, naming the provider, its country and the human review', () => {
    expect(row({ ...base, webcamAiAnalysisEnabled: true }, 'AI review')?.how).toBe(
      'Your webcam pictures and your activity during the test (the browser and code editor activity below) are checked by an AI model from Anthropic (United States). A person reviews every flag before anything is decided.',
    );
  });

  it('adds the AI review row when screen capture is on, and says screenshots are taken about every minute', () => {
    const c = { ...base, screenCaptureEnabled: true };
    expect(row(c, 'AI review')?.how).toContain('Your screenshots and your activity during the test (the browser and code editor activity below) are checked by an AI model');
    expect(row(c, 'Screen')?.how).toBe('Screenshots of your whole screen about every minute, and when a rule is broken');
  });

  it('names both when both are on', () => {
    expect(row({ ...base, webcamAiAnalysisEnabled: true, screenCaptureEnabled: true }, 'AI review')?.how).toContain('Your webcam pictures and screenshots and your activity during the test');
  });

  // Security review (8 Dec 2026): the activity timeline goes to the AI model on every monitored test.
  it('says only the activity timeline (no pictures) goes to the AI model when webcam AI and screen capture are off', () => {
    expect(row(base, 'AI review')?.how).toBe(
      'Your activity during the test (the browser and code editor activity below, no pictures) is checked by an AI model from Anthropic (United States). A person reviews every flag before anything is decided.',
    );
    expect(row(base, 'Screen')?.how).toBe('Not recorded');
  });

  it('has no AI review row when the company has no AI set up, or the test is not monitored', () => {
    expect(consentRows({ ...base, webcamAiAnalysisEnabled: true }, null, false).find((r) => r.what === 'AI review')).toBeUndefined();
    expect(row({ ...base, enableAntiCheating: false }, 'AI review')).toBeUndefined();
  });

  it("names a company's own OpenAI-compatible service by its host and says the country is not stated", () => {
    const ai = aiReviewerOf({ aiProvider: 'openai-compatible', aiBaseUrl: 'https://llm.example.org/v1' });
    expect(ai).toEqual({ name: 'llm.example.org', country: null });
    const how = consentRows({ ...base, screenCaptureEnabled: true }, ai, false).find((r) => r.what === 'AI review')?.how;
    expect(how).toContain('llm.example.org (country not stated by your company)');
  });

  it('never throws on a malformed company AI address', () => {
    expect(aiReviewerOf({ aiProvider: 'openai-compatible', aiBaseUrl: 'not a url' }).name).toBe('the AI service your company chose');
  });

  it('says a person compares the photo while automatic matching cannot run, and the check when it can', () => {
    const c = { ...base, faceVerificationEnabled: true };
    expect(row(c, 'Photo check', false)?.how).toBe('A photo at the start; a person compares it with you if your identity needs checking');
    expect(row(c, 'Photo check', true)?.how).toBe('A photo at the start, to check it is still you during the test');
    expect(row(base, 'Photo check')?.how).toBe('Not used for this test');
  });

  it('stores every row and the consent box sentence as the candidate read them', () => {
    expect(consentText([{ what: 'Camera', how: 'Snapshots', on: true }, { what: 'Screen', how: 'Not recorded', on: false }])).toBe(
      'Camera: Snapshots\nScreen: Not recorded\nAgreement: I agree to camera and activity recording for this test',
    );
  });
});

// W-020 follow-up: the consent box names only what the test turns on, and its sentence is part of the hashed text.
describe('the consent box sentence', () => {
  const say = (c: ExamProctoringConfig, ai: AiReviewer | null = anthropic) => consentAgreement(consentRows(c, ai, false));
  it.each([
    ['camera only', { webcamEnabled: true, screenCaptureEnabled: false }, 'I agree to camera and activity recording for this test, and to the AI review described above'],
    ['screen only', { webcamEnabled: false, screenCaptureEnabled: true }, 'I agree to screen and activity recording for this test, and to the AI review described above'],
    ['both', { webcamEnabled: true, screenCaptureEnabled: true }, 'I agree to camera, screen and activity recording for this test, and to the AI review described above'],
    ['neither', { webcamEnabled: false, screenCaptureEnabled: false }, 'I agree to activity recording for this test, and to the AI review described above'],
  ])('%s: says exactly what is on', (_name, on, sentence) => {
    expect(say({ ...base, ...on })).toBe(sentence);
  });

  it.each([
    ['camera only', { webcamEnabled: true, screenCaptureEnabled: false }, /screen/],
    ['screen only', { webcamEnabled: false, screenCaptureEnabled: true }, /camera/],
    ['neither', { webcamEnabled: false, screenCaptureEnabled: false }, /camera|screen/],
  ])('negative, %s: never names what is off', (_name, on, absent) => {
    expect(say({ ...base, ...on })).not.toMatch(absent);
  });

  it('negative: without AI set up, it does not mention AI review', () => {
    expect(say(base, null)).toBe('I agree to camera and activity recording for this test');
  });

  it('the stored text ends with the sentence shown, so a changed sentence changes the hash', () => {
    const rows = consentRows({ ...base, webcamEnabled: false }, anthropic, false);
    expect(consentText(rows).split('\n').pop()).toBe(`Agreement: ${consentAgreement(rows)}`);
    expect(consentText(rows)).not.toBe(consentText(consentRows(base, anthropic, false)));
  });
});
