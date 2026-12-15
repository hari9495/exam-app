'use client';

import { useMemo, useRef } from 'react';
import type { PersonOption, RichTextSupport } from '@yukthix/ui';
import { API_BASE, apiFetch } from './api-client';
import { useAuth } from './auth-context';

// Answer 3328: what a screen hands its rich text boxes. A picture or file goes up as the writer's own upload
// (POST /text-files, virus-checked) and is saved as the record's link /api/v1<recordPath>/files/<id>; the record's route
// opens it only for people who may see the record. The API takes the sign-in as a header, so a saved file is fetched with
// it into a blob: link for the page.

const PREFIX = '/api/v1';

type Directory = { people: { id: string; name: string; workEmail: string | null; designation: string | null; department: string | null }[] };

type People = RichTextSupport['people'];

/**
 * Colleagues who may be @mentioned: the company directory searched on the server as the person types (the viewer's
 * scope applies there), so anyone in it can be mentioned. A mention carries the employee id, as the API expects.
 */
export function useColleagues(enabled = true): People {
  const { accessToken } = useAuth();
  const token = useRef(accessToken);
  token.current = accessToken;
  return useMemo(
    () =>
      enabled
        ? async (q: string): Promise<PersonOption[]> => {
            const dir = (await apiFetch(`/people/directory?limit=8${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`, {}, token.current ?? undefined)) as Directory;
            return dir.people.map((p) => ({ id: p.id, name: p.name, role: p.designation ?? undefined, department: p.department ?? undefined, email: p.workEmail ?? undefined }));
          }
        : undefined,
    [enabled],
  );
}

export function useRichText(recordPath: string | null, people?: People): RichTextSupport {
  const forRecord = useRichTextFor(people);
  return useMemo(() => forRecord(recordPath), [forRecord, recordPath]);
}

/** The same for a screen with several records (a goal list: each goal's own link), one record path per call. */
export function useRichTextFor(people?: People): (recordPath: string | null) => RichTextSupport {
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
