import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../../components/button';
import { Heading } from '../../../components/foundations';
import { QuestionCard } from '../../../components/exam';
import { CodeAnswer } from '../proctoring-kit';
import { CandidateFrame, CandidateLegalContext } from '../proctoring-shared';

// W-020 follow-up: a draft of the practice step on /welcome (no design exists). Built only from the parts the real test
// uses (the runner's question card and code answer), so practice looks like the test. Story-only until the founder
// approves it; then it moves into a screen file and /welcome is wired.
const STARTER = "function sum(a, b) {\n  // try it out: this isn't scored\n  return a + b;\n}";

function PracticeDraft({ start = 0 }: { start?: 0 | 1 }) {
  const [q, setQ] = useState<0 | 1>(start);
  const [answer, setAnswer] = useState<string[]>([]);
  const [marked, setMarked] = useState(false);
  const [code, setCode] = useState(STARTER);
  return (
    // The live page carries the legal links under the content; they are in the draft so its height is the real one.
    <CandidateLegalContext.Provider value={{ privacyNotice: null, company: 'Kaveri Foods', termsHref: '#terms', privacyCentreHref: '#privacy' }}>
    <CandidateFrame company="Kaveri Foods" user="Ravi Shankar">
      <div className="yx-prc-facets">
        <aside className="yx-prc-stack">
          <Heading level={1}>Practice before your test</Heading>
          <p className="yx-prc-p">Two questions to try the screen: choose an answer, mark a question for review, move between questions, and type code.</p>
          <p className="yx-prc-muted">Nothing here is scored or saved, and the timer has not started.</p>
          <Button>Skip practice</Button>
        </aside>
        {q === 0 ? (
          <QuestionCard
            number={1}
            total={2}
            marks="practice"
            question="7 + 5 = 12. True or false?"
            kind="single"
            options={['True', 'False'].map((o) => ({ id: o, label: o }))}
            value={answer}
            onChange={setAnswer}
            markedForReview={marked}
            onMarkedForReviewChange={setMarked}
            onNext={() => setQ(1)}
          />
        ) : (
          // Laid out as the live runner lays out a code question: the line above, the question, the editor, the buttons.
          <article className="yx-prc-stack" aria-label="Question 2">
            <p className="yx-prc-muted yx-prc-small">Question 2 of 2 · practice · Code</p>
            <p className="yx-prc-p">Write a one-line fix for this function (optional). The real test has a Run button to try your code.</p>
            <CodeAnswer language="JavaScript" value={code} onChange={setCode} />
            <div className="yx-prc-row" data-between>
              <Button onClick={() => setQ(0)}>Previous</Button>
              <Button variant="primary">Continue to the test</Button>
            </div>
          </article>
        )}
      </div>
    </CandidateFrame>
    </CandidateLegalContext.Provider>
  );
}

const meta: Meta<typeof PracticeDraft> = {
  title: 'Screens/Proctoring/W-020 · Practice step (DRAFT - founder approval pending)',
  component: PracticeDraft,
  parameters: { layout: 'fullscreen' },
};
export default meta;
type S = StoryObj<typeof PracticeDraft>;

export const ChoiceQuestion: S = { name: 'Practice · question 1 (choice)' };
export const CodeQuestion: S = { name: 'Practice · question 2 (code)', args: { start: 1 } };
