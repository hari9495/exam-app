'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { AccessStatePhone, AccessStateScreen, SwitchOnScreen } from '@yukthix/ui/frame';
import { apiFetch } from '../../../lib/api-client';
import { useAuth } from '../../../lib/auth-context';
import type { CompanyModule } from '../../../lib/yx-modules';
import { useYxPermissions } from '../../../lib/yx-org';
import { usePhone } from '../../../lib/yx-phone';

// T2-G 41 (answer 2746): a page of a module the company switched off. Whoever can switch modules on (Company rules,
// in their own session) gets the drawn PLT-40 Switch on card; everyone else the drawn PLT-18 "not turned on" state.
// The API refuses the module's calls while it is off and audits the switch, as Settings › Modules does.
export function ModuleOff({ module, modules }: { module: string; modules: CompanyModule[] }) {
  const router = useRouter();
  const qc = useQueryClient();
  const perms = useYxPermissions();
  const phone = usePhone();
  const { accessToken, impersonating, actingSuperAdmin } = useAuth();
  const m = modules.find((x) => x.id === module);
  const name = m?.label ?? 'This module';
  const home = () => router.push('/yx/home');
  if (perms.has('org.settings.manage') && !impersonating && !actingSuperAdmin)
    return (
      <SwitchOnScreen
        live={{
          module: name,
          onNotNow: home,
          onSwitchOn: async () => {
            const next = { off: modules.filter((x) => !x.on && x.id !== module).map((x) => x.id), order: modules.map((x) => x.id) };
            const saved = (await apiFetch('/org/modules', { method: 'PUT', body: JSON.stringify(next) }, accessToken ?? undefined)) as { modules: CompanyModule[] };
            qc.setQueryData(['yx', 'org', '/modules'], saved);
          },
        }}
      />
    );
  const live = { kind: 'not-enabled' as const, module: name, owner: m?.owner?.name ?? null, onHome: home };
  return phone ? <AccessStatePhone kind="not-enabled" live={live} /> : <AccessStateScreen kind="not-enabled" live={live} />;
}
