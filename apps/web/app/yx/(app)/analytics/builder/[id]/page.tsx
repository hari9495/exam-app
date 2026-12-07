'use client';

import { useParams } from 'next/navigation';
import { ReportBuilderPage } from '../../../../../../lib/yx-report-builder';

// Analytics › a saved report (ANL-05, report builder part 2): its owner edits it; anyone it is shared with runs it with
// their own scope.
export default function YxSavedReportPage() {
  const { id } = useParams<{ id: string }>();
  return <ReportBuilderPage key={id} id={id} />;
}
