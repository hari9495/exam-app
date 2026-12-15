import type { Meta, StoryObj } from '@storybook/react-vite';
import { PracticeScreen } from '../candidate';
import { CandidateLegalContext } from '../proctoring-shared';

// PRC-22 practice (answer 3215): reached from Ready to start ("Try the practice test"); nothing is sent to the server.
function Practice({ start = 0 }: { start?: 0 | 1 }) {
  return (
    // The live page carries the legal links under the content; they are here so the height is the real one.
    <CandidateLegalContext.Provider value={{ privacyNotice: null, company: 'Kaveri Foods', termsHref: '#terms', privacyCentreHref: '#privacy' }}>
      <PracticeScreen start={start} live={{ companyName: 'Kaveri Foods', candidateName: 'Ravi Shankar', onDone: () => undefined }} />
    </CandidateLegalContext.Provider>
  );
}

const meta: Meta<typeof Practice> = {
  title: 'Screens/Proctoring/PRC-22 · Practice',
  component: Practice,
  parameters: { layout: 'fullscreen' },
};
export default meta;
type S = StoryObj<typeof Practice>;

export const ChoiceQuestion: S = { name: 'Practice · question 1 (choice)' };
export const CodeQuestion: S = { name: 'Practice · question 2 (code)', args: { start: 1 } };
