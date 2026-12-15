'use client';

import { useMemo, useRef } from 'react';
import type { PersonOption, RichTextSupport } from '@yukthix/ui';
import { API_BASE, apiFetch } from './api-client';
import { useAuth } from './auth-context';
import { usePeople } from './yx-people';

// Answer 3328: what a screen hands its rich text boxes. A picture or file goes up as the writer's own upload
// (POST /text-files, virus-checked) and is saved as the record's link /api/v1<recordPath>/files/<id>; the record's route
// opens it only for people who may see the record. The API takes the sign-in as a header, so a saved file is fetched with
// it into a blob: link for the page.

const PREFIX = '/api/v1';

type Directory = { people: { id: string; name: string; workEmail: string | null; designation: string | null; department: string | null }[] };

/** Colleagues who may be @mentioned (the company directory; a mention carries the employee id, as the API expects). */
export function useColleagues(enabled = true): PersonOption[] | undefined {
  // shortcut: the first 200 people of the directory; past that, search the directory as the person types.
  const dir = usePeople<Directory>(enabled ? '/directory?limit=200' : null);
  return useMemo(() => dir.data?.people.map((p) => ({ id: p.id, name: p.name, role: p.designation ?? undefined, department: p.department ?? undefined, email: p.workEmail ?? undefined })), [dir.data]);
}

export function useRichText(recordPath: string | null, people?: PersonOption[]): RichTextSupport {
  const forRecord = useRichTextFor(people);
  return useMemo(() => forRecord(recordPath), [forRecord, recordPath]);
}

/** The same for a screen with several records (a goal list: each goal's own link), one record path per call. */
export function useRichTextFor(people?: PersonOption[]): (recordPath: string | null) => RichTextSupport {
  const { accessToken } = useAuth();
  const token = useRef(accessToken);
  token.current = accessToken;
  // shortcut: blob links live until the page unloads (a few pictures per record); revoke them if pages ever hold many.
  const cache = useRef(new Map<string, Promise<string>>());
  return useMemo(() => {
    const fileUrl = (path: string) => {
      if (!path.startsWith(`${PREFIX}/`)) return path;
      let url = cache.current.get(path);
      if (!url) {
        url = fetch(`${API_BASE}${path.slice(PREFIX.length)}`, { headers: token.current ? { Authorization: `Bearer ${token.current}` } : {}, credentials: 'include' }).then(async (res) => {
          if (!res.ok) throw new Error(`File not available (${res.status})`);
          return URL.createObjectURL(await res.blob());
        });
        url.catch(() => cache.current.delete(path));
        cache.current.set(path, url);
      }
      return url;
    };
    return (recordPath: string | null): RichTextSupport => ({
      people,
      upload: recordPath
        ? async (file: File) => {
            const form = new FormData();
            form.append('file', file);
            const r = (await apiFetch('/text-files', { method: 'POST', body: form }, token.current ?? undefined)) as { id: string };
            return { id: r.id, url: `${PREFIX}${recordPath}/files/${r.id}` };
          }
        : undefined,
      fileUrl,
    });
  }, [people]);
}
