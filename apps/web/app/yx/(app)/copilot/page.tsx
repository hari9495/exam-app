'use client';

import { CopilotActionWeb } from '@yukthix/ui/desk';
import { useCopilotPage } from '../../../../lib/yx-copilot';

// PLT-47 web: the copilot as its own page (the same chat, cards and API as the Help drawer's Copilot tab).
export default function YxCopilotPage() {
  return <CopilotActionWeb live={useCopilotPage()} />;
}
