// Item 103 part 6 (PLT-25 live): packages of object definitions. A bundle exported here is added in another company
// (or this one) as a package; its diff against the objects is shown; one System Admin asks for promotion and another
// promotes it. Promotion writes the objects' drafts; each object is then published in the object builder.
import { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, NoAccessState } from '../../components/feedback';
import { Drawer } from '../../components/drawer';
import { ConfirmDialog, Dialog } from '../../components/overlay';
import { FormField, FieldRow } from '../../components/field';
import { TextField } from '../../components/inputs';
import { Checkbox } from '../../components/choice';
import { FileUpload } from '../../components/upload';
import { useToast } from '../../components/notify';
import { formatDate } from '../../lib/format';
import { DiffTable, ListPage, toneFor } from './platform-kit';
import type { PackageRow } from './custom';

export interface PackageObjectDiff {
  key: string;
  label: string;
  change: 'new' | 'changed' | 'same' | 'retired';
  rows: { field: string; before: string | null; after: string | null }[];
  secondPerson: string[];
  refused: string[];
}
export interface LivePackage extends PackageRow {
  name: string;
  uploadedBy: string | null;
  requestedBy: string | null;
  diff: PackageObjectDiff[];
  /** Part 6 review C: a stored package a newer check refuses (its diff cannot be worked out). */
  invalid?: string | null;
  result?: { created: string[]; updated: string[]; skipped: { key: string; reason: string }[] } | null;
}
export interface LivePackages {
  state: 'loading' | 'ready' | 'error' | 'no-access';
  onRetry: () => void;
  rows: (PackageRow & { name: string })[];
  /** Who is signed in (the asker or the one who added a package cannot promote it). */
  me: string | null;
  open: LivePackage | null;
  onOpen: (id: string | null) => void;
  /** The company's objects that can go in a package. */
  objects: { key: string; label: string }[];
  onExport: (input: { keys: string[]; name: string; version: string }) => Promise<unknown>;
  onAdd: (file: File) => Promise<unknown>;
  onRequest: (id: string) => Promise<unknown>;
  onPromote: (id: string) => Promise<unknown>;
  onDecline: (id: string) => Promise<unknown>;
}

const CHANGE: Record<PackageObjectDiff['change'], { label: string; tone: 'info' | 'success' | 'neutral' | 'warning' }> = {
  new: { label: 'New', tone: 'success' },
  changed: { label: 'Changed', tone: 'info' },
  same: { label: 'No change', tone: 'neutral' },
  retired: { label: 'Retired here', tone: 'warning' },
};

export function LivePackagesBody({ live }: { live: LivePackages }) {
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="packages" />;
  if (live.state === 'error') return <ErrorState title="Packages did not load" description="Try again in a moment." onRetry={live.onRetry} />;
  const run = async (what: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setFailed(null);
    try {
      await what();
      toast({ tone: 'success', title: done });
      return true;
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That did not go through.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const p = live.open;
  const mine = Boolean(p && live.me && (p.requestedBy === live.me || p.uploadedBy === live.me));
  const refused = p?.diff.flatMap((d) => d.refused.map((r) => `${d.label}: ${r}`)) ?? [];
  const second = p?.diff.flatMap((d) => d.secondPerson.map((r) => `${d.label}: ${r}`)) ?? [];
  return (
    <ListPage
      title="Packages & promotion"
      description="Objects built in one company (the sandbox) move to another only through a package a second System Admin promotes. Never records."
      facts={`${live.rows.length} ${live.rows.length === 1 ? 'package' : 'packages'}`}
      actions={
        <>
          <Button icon={Download} disabled={!live.objects.length} onClick={() => setExporting(true)}>
            Export objects
          </Button>
          <Button variant="primary" icon={Upload} onClick={() => setAdding(true)}>
            Add package
          </Button>
        </>
      }
      label="Packages"
      columns={[
        { key: 'name', header: 'Package', value: (r) => r.name },
        { key: 'version', header: 'Version', type: 'id', value: (r) => r.version },
        { key: 'created', header: 'Added', type: 'date', value: (r) => r.created },
        { key: 'author', header: 'Added by', type: 'person', value: (r) => r.author, person: (r) => ({ name: r.author }) },
        { key: 'changes', header: 'Objects changed', type: 'number', value: (r) => r.changes },
        { key: 'status', header: 'Status', type: 'status', value: (r) => r.status, statusTone: (v) => toneFor(v) },
        { key: 'approver', header: 'Decided by', value: (r) => r.approver ?? '' },
      ]}
      rows={live.rows}
      getRowId={(r) => r.id}
      state={live.state}
      empty={<EmptyState title="No packages yet." description="Export objects from the sandbox company, then add the file here to promote them." />}
      onRowClick={(r) => (setFailed(null), live.onOpen(r.id))}
      activeRowId={p?.id ?? null}
      rowButtons={(r) => (r.status === 'Draft' ? <Button size="sm" onClick={() => (setFailed(null), setAsking(r.id))}>Request promotion</Button> : null)}
    >
      {p && (
        <Drawer
          open
          onOpenChange={(o) => !o && live.onOpen(null)}
          title={`${p.name} · version ${p.version}`}
          subtitle={`${p.changes} ${p.changes === 1 ? 'object changes' : 'objects change'} · added by ${p.author} on ${formatDate(p.created)}`}
          size="lg"
          footer={
            p.status === 'Awaiting approval' ? (
              <>
                <Button loading={busy} onClick={() => void run(() => live.onDecline(p.id), mine ? 'Promotion withdrawn' : 'Package rejected')}>
                  {mine ? 'Withdraw' : 'Reject'}
                </Button>
                <Button variant="approve" loading={busy} disabled={mine} onClick={() => void run(() => live.onPromote(p.id), 'Promoted: the objects have new drafts to publish')}>
                  Promote
                </Button>
              </>
            ) : p.status === 'Draft' ? (
              <>
                <Button loading={busy} onClick={() => void run(() => live.onDecline(p.id), 'Package rejected')}>Reject</Button>
                <Button variant="primary" onClick={() => (setFailed(null), setAsking(p.id))}>Request promotion</Button>
              </>
            ) : undefined
          }
        >
          <div className="yx-plt-stack">
            {failed && <InlineAlert tone="danger" title="That did not go through">{failed}</InlineAlert>}
            {p.invalid && <InlineAlert tone="danger" title="This package can't be promoted">{p.invalid}</InlineAlert>}
            {p.status === 'Awaiting approval' && mine && <InlineAlert tone="info" title="You can't approve your own promotion: another System Admin promotes it." />}
            {refused.length > 0 && (
              <InlineAlert tone="warning" title="Fix these before promoting or publishing">
                {refused.join('. ')}.
              </InlineAlert>
            )}
            {second.length > 0 && (
              <InlineAlert tone="info" title="Publishing these needs another System Admin">
                {second.join('. ')}.
              </InlineAlert>
            )}
            {p.status === 'Promoted' && p.result && (
              <InlineAlert tone="success" title={`Promoted: ${p.result.created.length} new, ${p.result.updated.length} changed, ${p.result.skipped.length} left as they were`}>
                Open each object in Custom objects and publish its draft.
              </InlineAlert>
            )}
            {p.diff.map((d) => (
              <div key={d.key} className="yx-plt-stack">
                <div className="yx-plt-row">
                  <strong>{d.label}</strong>
                  <Badge tone={CHANGE[d.change].tone}>{CHANGE[d.change].label}</Badge>
                </div>
                {d.rows.length > 0 && <DiffTable caption={`Changes to ${d.label}`} rows={d.rows} />}
              </div>
            ))}
          </div>
        </Drawer>
      )}
      {asking && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAsking(null)}
          title={`Request promotion of ${live.rows.find((r) => r.id === asking)?.version ?? 'this package'}?`}
          consequence="Another System Admin reviews the diff and promotes it; you can't approve your own promotion. Records are kept; each object gets a new draft to publish."
          confirmLabel="Send for approval"
          onConfirm={async () => {
            await live.onRequest(asking); // a refusal shows in the dialog
            toast({ tone: 'success', title: 'Sent for approval' });
            setAsking(null);
          }}
        />
      )}
      {exporting && <ExportDialog objects={live.objects} onExport={live.onExport} onClose={() => setExporting(false)} />}
      {adding && (
        <Dialog open size="md" onOpenChange={(o) => !o && setAdding(false)} title="Add package" description="A package file exported from another company. Nothing changes until it is promoted." notice={failed ? <InlineAlert tone="danger" title="That did not go through">{failed}</InlineAlert> : undefined} footer={<Button onClick={() => setAdding(false)}>Close</Button>}>
          <FileUpload
            multiple={false}
            accept={['.json']}
            maxSize={5 * 1024 * 1024}
            upload={async (f) => {
              if (await run(() => live.onAdd(f), 'Package added: check its diff')) setAdding(false);
            }}
          />
        </Dialog>
      )}
    </ListPage>
  );
}

function ExportDialog({ objects, onExport, onClose }: { objects: LivePackages['objects']; onExport: LivePackages['onExport']; onClose: () => void }) {
  const { toast } = useToast();
  const [keys, setKeys] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [version, setVersion] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const ok = keys.length > 0 && name.trim().length >= 2 && /^[0-9A-Za-z][0-9A-Za-z._-]{0,29}$/.test(version.trim());
  const go = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await onExport({ keys, name: name.trim(), version: version.trim() });
      toast({ tone: 'success', title: 'Package file saved' });
      onClose();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That did not go through.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      size="md"
      onOpenChange={(o) => !o && onClose()}
      title="Export objects"
      description="A file with the chosen objects' definitions (their published version), never their records."
      notice={failed ? <InlineAlert tone="danger" title="That did not go through">{failed}</InlineAlert> : undefined}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!ok} onClick={() => void go()}>
            Export
          </Button>
        </>
      }
    >
      <div className="yx-plt-stack">
        <FieldRow>
          <FormField label="Package name">
            <TextField value={name} onChange={setName} maxLength={80} />
          </FormField>
          <FormField label="Version" helper="For example 2026.12.1">
            <TextField value={version} onChange={setVersion} maxLength={30} />
          </FormField>
        </FieldRow>
        <FormField label="Objects">
          <div className="yx-plt-stack">
            {objects.map((o) => (
              <Checkbox key={o.key} label={o.label} checked={keys.includes(o.key)} onChange={(v) => setKeys((k) => (v ? [...k, o.key] : k.filter((x) => x !== o.key)))} />
            ))}
          </div>
        </FormField>
      </div>
    </Dialog>
  );
}
