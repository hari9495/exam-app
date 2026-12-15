import { useState } from 'react';
import { Button } from '../../components/button';
import { InlineAlert } from '../../components/feedback';
import { Text } from '../../components/foundations';
import { useToast } from '../../components/notify';
import { Dialog } from '../../components/overlay';
import { PlainTable } from '../../components/plain-table';
import { FileUpload } from '../../components/upload';

/** POST /time/hr/opening-balances?commit= (answer 3234): the rows the file adds, and each refused row with its reasons. */
export interface OpeningImportResult {
  committed: boolean;
  rows: { line: number; employeeCode: string; name: string; type: string; days: number; asOf: string }[];
  problems: { line: number; employeeCode: string; problems: string[] }[];
}

/**
 * Answer 3234: HR imports opening balances from a CSV or Excel file. The file is checked first and the preview lists
 * every balance to add and every refused row with what to fix; Import adds them all or none, each audited.
 */
export function OpeningBalanceImportDialog({ open, onOpenChange, onCheck }: { open: boolean; onOpenChange: (o: boolean) => void; onCheck: (file: File, commit: boolean) => Promise<OpeningImportResult> }) {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<OpeningImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => (setFile(null), setPreview(null), setError(null), onOpenChange(false));
  const doImport = async () => {
    // House rule: the button is never disabled; it says what is missing instead.
    if (!file || !preview) return setError('Choose the file first.');
    if (preview.problems.length) return setError('Fix the rows with problems in your file and choose it again.');
    if (!preview.rows.length) return setError('The file has no balances to add.');
    setBusy(true);
    setError(null);
    try {
      const out = await onCheck(file, true);
      if (out.problems.length) {
        setPreview(out);
        setError('Nothing was imported: some rows changed since the check.');
        return;
      }
      toast({ tone: 'success', title: `${out.rows.length === 1 ? '1 opening balance' : `${out.rows.length} opening balances`} added` });
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      size="md"
      title="Import opening balances"
      description="Balances carried over from your earlier system. The file is checked first: nothing is added unless every row is right."
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void doImport()}>
            {preview && preview.rows.length && !preview.problems.length ? `Import ${preview.rows.length === 1 ? '1 balance' : `${preview.rows.length} balances`}` : 'Import'}
          </Button>
        </>
      }
    >
      <div className="yx-tim-stack">
        <Text size="sm" tone="secondary">
          Columns: employee_code, leave_type (its code, such as EL), days, as_of (YYYY-MM-DD, optional: today), reason (optional). One row per person and leave type.
        </Text>
        {error && (
          <InlineAlert tone="danger" title="Not imported">
            {error}
          </InlineAlert>
        )}
        <FileUpload
          accept={['.csv', '.xlsx']}
          maxSize={1024 * 1024}
          multiple={false}
          upload={async (f) => {
            setPreview(null);
            setError(null);
            setFile(f);
            setPreview(await onCheck(f, false));
          }}
        />
        {preview && preview.problems.length > 0 && (
          <PlainTable
            label="Rows with problems"
            caption={`Rows with problems (${preview.problems.length}). Fix them in your file and choose it again.`}
            columns={[
              { key: 'line', header: 'Row', num: true, cell: (p) => p.line },
              { key: 'code', header: 'Employee code', rowHeader: true, cell: (p) => p.employeeCode || 'None' },
              { key: 'problems', header: 'What to fix', cell: (p) => p.problems.join(' ') },
            ]}
            rows={preview.problems}
            getRowId={(p) => String(p.line)}
          />
        )}
        {preview && preview.rows.length > 0 && (
          <PlainTable
            label="Balances to add"
            caption={`Balances to add (${preview.rows.length})`}
            columns={[
              { key: 'line', header: 'Row', num: true, cell: (r) => r.line },
              { key: 'who', header: 'Person', rowHeader: true, cell: (r) => `${r.name} (${r.employeeCode})` },
              { key: 'type', header: 'Leave type', cell: (r) => r.type },
              { key: 'days', header: 'Days', num: true, cell: (r) => r.days },
              { key: 'asOf', header: 'As of', cell: (r) => r.asOf },
            ]}
            rows={preview.rows}
            getRowId={(r) => String(r.line)}
          />
        )}
      </div>
    </Dialog>
  );
}
