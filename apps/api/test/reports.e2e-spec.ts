import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
import * as argon2 from "argon2";
import cookieParser from "cookie-parser";
import { randomUUID } from "crypto";
import {
  PrismaService,
  TenantContext,
  TenantPrismaService,
} from "@exam-platform/shared";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";
import { markSteppedUp } from "./fixtures/step-up";
import { giveStaffRoles } from "./fixtures/staff-roles";
import { ReportSchedulesService } from "../src/library/report-schedules.service";

// Report builder part 2 (ANL-05; report-builder-design.md §3-§5, §9; answers 3074-3077) against the real database
// (forced RLS, the app role). Security first: (1) every figure and row is built only from rows in the viewer's scope for
// the source's key, and a shared report runs with each viewer's own scope; (2) a filter, group or sort on a governed
// field needs View on it for every person in scope, else it is refused with the reason, and detail rows go through the
// ONE redaction step (hidden "Not shown", masked masked; a cap applies on the next run); Special data is never used;
// (3) no inference: the whole result and every group under the minimum show no number, with secondary suppression;
// (4) never while acting for someone or in a support session; (5) keys, versions, sharing and the audit (filters as a
// hash, never values). Fixed months (January to March 2026): nothing depends on today's date.

jest.setTimeout(400_000);

describe("Report builder part 2: built reports", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = "Corr3ct-Horse-Battery";
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  let staffId: string;
  const org = { A: { id: "", slug: "" }, B: { id: "", slug: "" } };
  type Who =
    "admin" | "hirer" | "analyst" | "viewer" | "opsAnalyst" | "emp" | "adminB";
  const token: Record<string, string> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const people: Record<string, string[]> = { ops: [], qa: [], sales: [] };
  const P = { from: "2026-01", to: "2026-03" };
  const api = (
    who: string,
    method: "get" | "post" | "put" | "delete",
    path: string,
  ) =>
    request(server())
      [method](`/api/v1${path}`)
      .set("Authorization", `Bearer ${token[who] ?? who}`);
  const asA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  type Plan = Record<string, unknown>;
  const plan = (p: Plan): Plan => ({
    v: 1,
    kind: "grouped",
    period: P,
    chart: "table",
    ...p,
  });
  // The part 2 checks are about one result at a time, so the differencing history (part 3) is cleared before each of
  // their runs; the part 3 checks (their own fresh admins) keep it.
  const PART3 = /^(diff|exp|sch)\d/;
  const forget = (who: string) =>
    PART3.test(who) || !users[who as Who]
      ? Promise.resolve()
      : tenantPrisma.forTenant(asA(), (tx) => tx.analyticsShownSet.deleteMany({ where: { organizationId: org.A.id, userId: users[who as Who]! } }));
  const runPlan = async (who: string, p: Plan, expect = 200) =>
    (await forget(who), api(who, "post", "/analytics/reports/run"))
      .send({ plan: plan(p) })
      .expect(expect);
  type Grouped = {
    kind: "grouped";
    total: {
      hidden: boolean;
      size?: number;
      values?: Record<string, number | null>;
    };
    groups: {
      names: string[];
      hidden: boolean;
      size?: number;
      values?: Record<string, number | null>;
    }[];
    minGroup: number;
    someHidden?: boolean;
    scope: { people: number | null; companyWide: boolean };
  };
  type Detail = {
    kind: "detail";
    rows: {
      values: Record<string, string | number | null>;
      hidden: string[];
    }[];
    total: number;
    scope: { people: number };
  };
  const shown = (s: Grouped, m: string) =>
    Object.fromEntries(
      s.groups
        .filter((g) => !g.hidden)
        .map((g) => [g.names.join(" · "), g.values![m]]),
    );
  // Review SHOULD 4: hidden groups are left out entirely (no names); only that some were is said.
  const leftOut = (s: Grouped, names: string[]) => {
    expect(s.someHidden).toBe(true);
    expect(s.groups.every((g) => !g.hidden)).toBe(true);
    const seen = s.groups.map((g) => g.names.join(" · "));
    for (const n of names) expect(seen).not.toContain(n);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async () => ({ success: true })) })
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (
      await prisma.plan.create({
        data: {
          name: `rb2-plan-${run}`,
          candidateLimit: 1,
          aiCreditLimit: 1,
          proctoringMinutesLimit: 1,
        },
      })
    ).id;
    for (const k of ["A", "B"] as const) {
      const o = await prisma.organization.create({
        data: {
          name: `RB2 ${k} ${run}`,
          slug: `rb2-${k.toLowerCase()}-${run}`,
          planId,
        },
      });
      org[k] = { id: o.id, slug: o.slug };
    }
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (
        await tx.legalEntity.create({
          data: {
            ...o,
            name: "Kaveri Foods",
            shortName: "KFPL",
            isDefault: true,
          },
        })
      ).id;
      ids.blr = (
        await tx.location.create({
          data: {
            ...o,
            legalEntityId: ids.kf,
            name: "Bengaluru",
            code: "BLR",
            address: {},
            country: "IN",
            state: "IN-KA",
            timezone: "Asia/Kolkata",
          },
        })
      ).id;
      for (const [k, name] of [
        ["ops", "Operations"],
        ["qa", "Quality"],
        ["sales", "Sales"],
      ] as const) {
        const id = randomUUID();
        await tx.department.create({
          data: {
            ...o,
            id,
            name,
            code: k.toUpperCase(),
            path: `/${id}/`,
            parentId: null,
          },
        });
        ids[k] = id;
      }
      ids.analystDesig = (
        await tx.designation.create({
          data: { ...o, name: "Associate", code: "AS" },
        })
      ).id;
      ids.perm = (
        await tx.employmentType.create({
          data: {
            ...o,
            name: "Permanent",
            code: "PERM",
            category: "permanent",
          },
        })
      ).id;
    });
    const profile = async (name: string, keys: string[]) =>
      (
        await tenantPrisma.forTenant(asA(), (tx) =>
          tx.permissionProfile.create({
            data: {
              organizationId: org.A.id,
              name,
              permissionsJson: JSON.stringify(keys),
            },
          }),
        )
      ).id;
    ids.hirerRole = await profile(`Hirer ${run}`, [
      "employee.profile.view",
      "employee.change.manage",
      "employee.change.retro",
      "employee.change.retro_override",
      "employee.salary.view",
      "employee.salary.manage",
      "employee.personal.view",
      "employee.profile.edit",
      "employee.identity.view",
      "org.structure.view",
    ]);
    // Builds and saves (answer 3075: build is a key a company gives), never shares; reads personal details company-wide.
    ids.analystRole = await profile(`Analyst ${run}`, [
      "people.analytics.view",
      "employee.profile.view",
      "employee.personal.view",
      "analytics.reports.build",
    ]);
    // Runs what is shared with them; builds nothing.
    ids.viewerRole = await profile(`Viewer ${run}`, ["people.analytics.view"]);
    // The people analytics key is company-wide or per legal entity only; attendance is scoped like people's records.
    ids.opsRole = await profile(`Ops attendance ${run}`, ["attendance.view"]);
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, "A" | "B", string, string | null][] = [
      ["admin", "A", "org_admin", null],
      ["hirer", "A", "panel", ids.hirerRole],
      ["analyst", "A", "panel", ids.analystRole],
      ["viewer", "A", "panel", ids.viewerRole],
      ["opsAnalyst", "A", "panel", null],
      ["emp", "A", "panel", null],
      ["adminB", "B", "org_admin", null],
    ];
    for (const [who, k, role, permissionProfileId] of roster) {
      users[who] = (
        await tenantPrisma.forTenant(
          { organizationId: org[k].id, isSuperAdmin: false },
          (tx) =>
            tx.user.create({
              data: {
                organizationId: org[k].id,
                email: `${who}-${run}@rb2.test`,
                name: `${who} ${run}`,
                passwordHash,
                role,
                permissionProfileId,
              },
            }),
        )
      ).id;
    }
    // The attendance key for Operations only (a department-scoped grant).
    await tenantPrisma.forTenant(asA(), (tx) =>
      tx.roleGrant.create({
        data: {
          organizationId: org.A.id,
          userId: users.opsAnalyst!,
          permissionProfileId: ids.opsRole,
          scopeType: "department_subtree",
          departmentId: ids.ops,
          validFrom: new Date("2025-01-01T00:00:00Z"),
          status: "active",
          reason: "Operations analyst",
        },
      }),
    );
    for (const [who, k] of roster.map(([w, kk]) => [w, kk] as const))
      token[who] = (
        await request(server())
          .post("/api/v1/auth/staff/login")
          .send({
            organizationSlug: org[k].slug,
            email: `${who}-${run}@rb2.test`,
            password: PASSWORD,
          })
          .expect(200)
      ).body.accessToken;
    // 12 in Operations, 3 in Quality, 6 in Sales, all joined in June 2025 (before the months asked about).
    const hire = async (dept: "ops" | "qa" | "sales", i: number) => {
      await markSteppedUp(tenantPrisma, token.hirer!);
      const res = await api("hirer", "post", "/people/employees").send({
        legalEntityId: ids.kf,
        status: "confirmed",
        reason: "Joined",
        overrideReason: "Migrated from the old system",
        joinedOn: "2025-06-01",
        givenName: `${dept}${i}`,
        familyName: run,
        workEmail: `${dept}${i}-${run}@rb2.test`,
        assignment: {
          locationId: ids.blr,
          departmentId: ids[dept],
          designationId: ids.analystDesig,
          employmentTypeId: ids.perm,
          managerEmployeeId: null,
        },
        compensation: { currency: "INR", annualCtc: "500000" },
      });
      if (res.status !== 201)
        throw new Error(
          `hire ${dept}${i}: ${res.status} ${JSON.stringify(res.body)}`,
        );
      people[dept]!.push(res.body.id as string);
    };
    for (const [dept, n] of [
      ["ops", 12],
      ["qa", 3],
      ["sales", 6],
    ] as const)
      for (let i = 0; i < n; i++) await hire(dept, i);
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const o = { organizationId: org.A.id };
      // Gender: Operations 8 female and 4 male; Quality and Sales all female. A company field "Shift" (Personal) and
      // a Confidential "Band" (read only with the identity key).
      const all = [...people.ops!, ...people.qa!, ...people.sales!];
      for (const [i, e] of all.entries()) {
        const gender = people.ops!.indexOf(e) >= 8 ? "male" : "female";
        await tx.employeePersonalDetails.upsert({
          where: {
            organizationId_employeeId: {
              organizationId: org.A.id,
              employeeId: e,
            },
          },
          update: { gender },
          create: { ...o, employeeId: e, gender },
        });
        void i;
      }
      ids.shift = (
        await tx.customFieldDefinition.create({
          data: {
            ...o,
            entityType: "employee",
            key: `shift_${run}`,
            label: "Shift",
            fieldType: "select",
            optionsJson: JSON.stringify(["Day", "Night"]),
            dataClass: "personal",
          },
        })
      ).id;
      ids.band = (
        await tx.customFieldDefinition.create({
          data: {
            ...o,
            entityType: "employee",
            key: `band_${run}`,
            label: "Band",
            fieldType: "select",
            optionsJson: JSON.stringify(["A", "B"]),
            dataClass: "confidential",
          },
        })
      ).id;
      ids.health = (
        await tx.customFieldDefinition.create({
          data: {
            ...o,
            entityType: "employee",
            key: `health_${run}`,
            label: "Health",
            fieldType: "select",
            optionsJson: JSON.stringify(["Fit", "Unfit"]),
            dataClass: "special",
          },
        })
      ).id;
      for (const [i, e] of all.entries()) {
        await tx.customFieldValue.create({
          data: {
            ...o,
            definitionId: ids.shift,
            entityType: "employee",
            entityId: e,
            valueText: i % 2 ? "Night" : "Day",
          },
        });
        await tx.customFieldValue.create({
          data: {
            ...o,
            definitionId: ids.band,
            entityType: "employee",
            entityId: e,
            valueText: "A",
          },
        });
      }
      // Two exits in Operations in February (one resigned, one with no exit case) and one in Quality.
      for (const e of [people.ops![0]!, people.ops![1]!, people.qa![0]!])
        await tx.employment.updateMany({
          where: { organizationId: org.A.id, employeeId: e },
          data: { exitedOn: new Date("2026-02-15T00:00:00Z") },
        });
      // Absent days: 5 in Operations (January), 2 in Quality.
      for (const [e, day] of [
        [people.ops![2]!, "2026-01-05"],
        [people.ops![3]!, "2026-01-06"],
        [people.ops![4]!, "2026-01-07"],
        [people.ops![5]!, "2026-01-08"],
        [people.ops![6]!, "2026-01-09"],
        [people.qa![1]!, "2026-01-05"],
        [people.qa![2]!, "2026-01-06"],
      ] as const)
        await tx.attendanceDay.create({
          data: {
            ...o,
            employeeId: e,
            workOn: new Date(`${day}T00:00:00Z`),
            mode: "punch",
            status: "absent",
          },
        });
    });
  }, 400_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const u = [
          ...(Object.values(users) as string[]),
          ...(staffId ? [staffId] : []),
        ];
        await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
        await tx.session.deleteMany({ where: { userId: { in: u } } });
        await tx.organization.deleteMany({
          where: { id: { in: [org.A.id, org.B.id] } },
        });
        await tx.user.deleteMany({ where: { id: { in: u } } });
      })
      .catch((e) => console.warn("cleanup", e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  const ABSENT = {
    source: "time.attendance",
    measures: ["time.absent_days"],
    groupBy: ["department"],
  };
  const HEADS = {
    source: "people.employees",
    measures: ["workforce.headcount"],
    groupBy: ["department"],
  };

  it("keys and the one parser: no source key no builder; no build key no unsaved run; unknown parts, limits and Special data refused", async () => {
    await api("emp", "get", "/analytics/reports/builder").expect(403);
    const viewer = (
      await api("viewer", "get", "/analytics/reports/builder").expect(200)
    ).body;
    expect(viewer.can).toEqual({ build: false, share: false });
    await runPlan("viewer", HEADS, 403);
    const analyst = (
      await api("analyst", "get", "/analytics/reports/builder").expect(200)
    ).body;
    expect(analyst.can).toEqual({ build: true, share: false });
    expect((analyst.sources as { key: string }[]).map((s) => s.key)).toEqual([
      "people.employees",
      "people.exits",
    ]);
    expect(analyst.roles).toEqual([]);
    // Filter and group choices: a governed field hidden to the viewer is not offered (it may still be a column, shown
    // "Not shown"); Special data never is. The run refuses them with a 400 all the same.
    type Cat = {
      values: Record<string, unknown>;
      sources: { columns: { key: string; dim: boolean }[] }[];
    };
    const dimsOf = (cat: Cat) =>
      cat.sources[0]!.columns.filter((col) => col.dim).map((col) => col.key);
    expect(dimsOf(analyst as Cat)).toEqual(
      expect.arrayContaining([
        "department",
        "gender",
        "age_band",
        `custom:${ids.shift}`,
      ]),
    );
    expect(dimsOf(analyst as Cat)).not.toContain(`custom:${ids.band}`);
    expect(Object.keys((analyst as Cat).values)).toEqual(
      expect.arrayContaining(["gender", `custom:${ids.shift}`]),
    );
    expect(Object.keys((analyst as Cat).values)).not.toContain(
      `custom:${ids.band}`,
    );
    expect(dimsOf(viewer as Cat)).toContain("department");
    for (const k of [
      "gender",
      "age_band",
      `custom:${ids.shift}`,
      `custom:${ids.band}`,
    ]) {
      expect(dimsOf(viewer as Cat)).not.toContain(k);
      expect(Object.keys((viewer as Cat).values)).not.toContain(k);
    }
    expect(JSON.stringify(analyst)).not.toMatch(/aadhaar/i);
    await runPlan(
      "analyst",
      { ...HEADS, groupBy: [`custom:${ids.band}`] },
      400,
    );
    // A Special company field (3080): not offered even to the System admin, refused as a group, filter and column.
    const adminCat = (
      await api("admin", "get", "/analytics/reports/builder").expect(200)
    ).body as Cat;
    expect(JSON.stringify(adminCat)).not.toContain(ids.health);
    const sp = `custom:${ids.health}`;
    expect(
      (await runPlan("admin", { ...HEADS, groupBy: [sp] }, 400)).body.message,
    ).toMatch(/Special data/);
    expect(
      (
        await runPlan(
          "admin",
          {
            ...HEADS,
            filters: { all: [{ field: sp, op: "is", value: "Fit" }] },
          },
          400,
        )
      ).body.message,
    ).toMatch(/Special data/);
    expect(
      (
        await runPlan(
          "admin",
          {
            ...HEADS,
            kind: "detail",
            measures: [],
            groupBy: [],
            columns: ["employee", sp],
          },
          400,
        )
      ).body.message,
    ).toMatch(/Special data/);
    const refused = async (p: Plan, msg: RegExp) =>
      expect((await runPlan("admin", p, 400)).body.message).toMatch(msg);
    await refused(
      { ...HEADS, source: "pay.lines" },
      /what the report starts from/,
    );
    await refused(
      { ...HEADS, groupBy: ["aadhaar"] },
      /Special data is never used/,
    );
    await refused(
      {
        ...HEADS,
        filters: { all: [{ field: "aadhaar", op: "is", value: "x" }] },
      },
      /Special data is never used/,
    );
    await refused(
      { ...HEADS, groupBy: ["department", "location", "grade", "gender"] },
      /at most 3/,
    );
    await refused(
      { ...HEADS, period: { from: "2024-01", to: "2026-03" } },
      /at most 24 months/,
    );
    await refused(
      { ...HEADS, sql: "DROP TABLE employees" },
      /part we don't know: sql/,
    );
    await refused(
      { ...HEADS, measures: ["time.absent_days"] },
      /no figure time.absent_days/,
    );
    await refused({ ...HEADS, groupBy: ["salary"] }, /can't group by salary/);
    await refused(
      {
        ...HEADS,
        filters: { all: [{ field: "department", op: "like", value: "%" }] },
      },
      /is not, is one of/,
    );
    await refused(
      {
        ...HEADS,
        filters: {
          all: Array.from({ length: 21 }, () => ({
            field: "department",
            op: "is",
            value: ids.ops,
          })),
        },
      },
      /at most 20 filter conditions/,
    );
    await refused(
      {
        ...HEADS,
        filters: {
          all: [
            {
              any: [
                {
                  all: [
                    {
                      any: [{ field: "department", op: "is", value: ids.ops }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
      /nest at most 3 deep/,
    );
    await refused(
      {
        source: "people.employees",
        kind: "detail",
        columns: ["employee"],
        measures: ["workforce.headcount"],
      },
      /columns only/,
    );
    await refused({ ...HEADS, chart: "line" }, /remove the groups/);
  });

  it("rows open records: the analytics key alone gives figures only; rows need the record key, in its scope (review MUST 1)", async () => {
    await markSteppedUp(tenantPrisma, token.admin!);
    const share = async (name: string, p: Plan) =>
      (
        await api("admin", "post", "/analytics/reports")
          .send({ name, plan: plan(p), sharedRoleIds: [ids.viewerRole] })
          .expect(201)
      ).body as { id: string };
    const DETAIL = { kind: "detail", measures: [], groupBy: [] };
    const people = await share(`People rows ${run}`, {
      ...HEADS,
      ...DETAIL,
      columns: ["employee", "department"],
    });
    const exits = await share(`Exit rows ${run}`, {
      ...HEADS,
      ...DETAIL,
      source: "people.exits",
      columns: ["employee", "day", "kind"],
    });
    // Negative: the viewer holds people analytics only. Figures yes; rows of people or exits no, and Rows is not offered.
    for (const r of [people, exits])
      expect(
        (
          await api("viewer", "post", `/analytics/reports/${r.id}/run`).expect(
            403,
          )
        ).body.message,
      ).toMatch(/need a key that opens their records/);
    const cat = (
      await api("viewer", "get", "/analytics/reports/builder").expect(200)
    ).body as {
      sources: { key: string; rows: boolean }[];
    };
    expect(cat.sources.map((x) => [x.key, x.rows])).toEqual([
      ["people.employees", false],
      ["people.exits", false],
    ]);
    // Positive: with employee records for Operations only, the same report shows Operations people only.
    const profile = await tenantPrisma.forTenant(asA(), (tx) =>
      tx.permissionProfile.create({
        data: {
          organizationId: org.A.id,
          name: `Ops records ${run}`,
          permissionsJson: JSON.stringify(["employee.profile.view"]),
        },
      }),
    );
    await tenantPrisma.forTenant(asA(), (tx) =>
      tx.roleGrant.create({
        data: {
          organizationId: org.A.id,
          userId: users.viewer!,
          permissionProfileId: profile.id,
          scopeType: "department_subtree",
          departmentId: ids.ops,
          validFrom: new Date("2025-01-01T00:00:00Z"),
          status: "active",
          reason: "Operations records",
        },
      }),
    );
    const rows = (
      await api("viewer", "post", `/analytics/reports/${people.id}/run`).expect(
        200,
      )
    ).body as Detail;
    expect(rows.rows.length).toBeGreaterThan(0);
    expect(new Set(rows.rows.map((r) => r.values.department))).toEqual(
      new Set(["Operations"]),
    );
    // Exits still need the exit key: refused.
    await api("viewer", "post", `/analytics/reports/${exits.id}/run`).expect(
      403,
    );
    // The admin (every key, whole company) sees every department's people.
    const all = (
      await api("admin", "post", `/analytics/reports/${people.id}/run`).expect(
        200,
      )
    ).body as Detail;
    expect(
      new Set(all.rows.map((r) => r.values.department)).size,
    ).toBeGreaterThan(1);
    for (const r of [people, exits])
      await api("admin", "delete", `/analytics/reports/${r.id}`).expect(200);
  });

  it("scope first: a shared report runs with each viewer’s own scope; company B sees nothing of A", async () => {
    const all = (await runPlan("admin", ABSENT)).body as Grouped;
    expect(all.total).toMatchObject({
      hidden: false,
      values: { "time.absent_days": 7 },
    });
    expect(shown(all, "time.absent_days")).toEqual({ Operations: 5 });
    leftOut(all, ["Quality", "Sales"]);
    await markSteppedUp(tenantPrisma, token.admin!);
    const saved = (
      await api("admin", "post", "/analytics/reports")
        .send({
          name: "Absences by department",
          plan: plan(ABSENT),
          sharedRoleIds: [ids.opsRole],
        })
        .expect(201)
    ).body;
    ids.absences = saved.id;
    // The Operations analyst holds the shared role: the same report counts only Operations for them.
    expect(
      (
        (await api("opsAnalyst", "get", "/analytics/reports").expect(200))
          .body as { id: string }[]
      ).map((r) => r.id),
    ).toEqual([saved.id]);
    const ops = (
      await api(
        "opsAnalyst",
        "post",
        `/analytics/reports/${saved.id}/run`,
      ).expect(200)
    ).body as Grouped;
    expect(ops.total).toMatchObject({
      hidden: false,
      values: { "time.absent_days": 5 },
    });
    expect(ops.scope.companyWide).toBe(false);
    expect(ops.groups.map((g) => g.names.join())).toEqual(["Operations"]);
    // Someone without the attendance key cannot open it, shared or not; another company cannot see it at all.
    expect(
      (
        (await api("viewer", "get", "/analytics/reports").expect(200))
          .body as unknown[]
      ).length,
    ).toBe(0);
    await api("viewer", "get", `/analytics/reports/${saved.id}`).expect(404);
    await api("adminB", "get", `/analytics/reports/${saved.id}`).expect(404);
    await api("adminB", "post", `/analytics/reports/${saved.id}/run`).expect(
      404,
    );
    expect(
      (await api("adminB", "get", "/analytics/reports").expect(200)).body,
    ).toEqual([]);
    const b = (await runPlan("adminB", ABSENT)).body as Grouped;
    expect(b.total).toEqual({ hidden: true });
  });

  it("the one redaction step: rows show what field access gives; filters, groups and sorts need View for everyone; a cap applies on the next run", async () => {
    const cols = [
      "employee",
      "department",
      "gender",
      `custom:${ids.band}`,
      `custom:${ids.shift}`,
    ];
    const rows = (
      await runPlan("analyst", {
        source: "people.employees",
        kind: "detail",
        columns: cols,
        measures: [],
        groupBy: [],
      })
    ).body as Detail;
    // Everyone employed on 31 March: 18 people.
    expect(rows.total).toBe(18);
    expect(new Set(rows.rows.map((r) => r.values.gender))).toEqual(
      new Set(["Female", "Male"]),
    );
    // Band is Confidential (the identity key): Not shown on every row, and its value never sent.
    expect(
      rows.rows.every(
        (r) =>
          r.hidden.includes(`custom:${ids.band}`) &&
          r.values[`custom:${ids.band}`] === null,
      ),
    ).toBe(true);
    expect(
      new Set(rows.rows.map((r) => r.values[`custom:${ids.shift}`])),
    ).toEqual(new Set(["Day", "Night"]));
    expect(
      (
        await runPlan(
          "analyst",
          { ...HEADS, groupBy: [`custom:${ids.band}`] },
          400,
        )
      ).body.message,
    ).toMatch(/can't group by Band: it is hidden or masked/);
    expect(
      (
        await runPlan(
          "analyst",
          {
            source: "people.employees",
            kind: "detail",
            columns: cols,
            measures: [],
            groupBy: [],
            sort: { field: `custom:${ids.band}`, dir: "asc" },
          },
          400,
        )
      ).body.message,
    ).toMatch(/can't sort by Band/);
    expect(
      (
        await runPlan(
          "analyst",
          {
            ...HEADS,
            filters: {
              all: [{ field: `custom:${ids.band}`, op: "is", value: "A" }],
            },
          },
          400,
        )
      ).body.message,
    ).toMatch(/can't filter by Band/);
    // Gender capped Masked for the analyst's role: masked in rows, refused as a group, filter or sort.
    await markSteppedUp(tenantPrisma, token.admin!);
    await api("admin", "post", "/access/field-access/changes")
      .send({
        field: "gender",
        audience: `role:${ids.analystRole}`,
        level: "masked",
        reach: "company",
        reason: "Analysts do not need gender.",
      })
      .expect(201);
    const masked = (
      await runPlan("analyst", {
        source: "people.employees",
        kind: "detail",
        columns: cols,
        measures: [],
        groupBy: [],
      })
    ).body as Detail;
    expect(
      masked.rows.every(
        (r) => r.values.gender === "••••" && !r.hidden.includes("gender"),
      ),
    ).toBe(true);
    expect(
      (await runPlan("analyst", { ...HEADS, groupBy: ["gender"] }, 400)).body
        .message,
    ).toMatch(/can't group by Gender: it is hidden or masked/);
    expect(
      (
        await runPlan(
          "analyst",
          {
            ...HEADS,
            filters: { all: [{ field: "gender", op: "is", value: "Male" }] },
          },
          400,
        )
      ).body.message,
    ).toMatch(/can't filter by Gender/);
    expect(
      (
        await runPlan(
          "analyst",
          {
            source: "people.employees",
            kind: "detail",
            columns: cols,
            measures: [],
            groupBy: [],
            sort: { field: "gender", dir: "asc" },
          },
          400,
        )
      ).body.message,
    ).toMatch(/can't sort by Gender/);
    // A company field capped Hidden: Not shown from the next run.
    await api("admin", "post", "/access/field-access/changes")
      .send({
        field: `custom:${ids.shift}`,
        audience: `role:${ids.analystRole}`,
        level: "hidden",
        reach: "company",
        reason: "Not for analysts.",
      })
      .expect(201);
    const hiddenShift = (
      await runPlan("analyst", {
        source: "people.employees",
        kind: "detail",
        columns: cols,
        measures: [],
        groupBy: [],
      })
    ).body as Detail;
    expect(
      hiddenShift.rows.every(
        (r) =>
          r.hidden.includes(`custom:${ids.shift}`) &&
          r.values[`custom:${ids.shift}`] === null,
      ),
    ).toBe(true);
    // The admin (no cap) still groups by gender; place columns never touch the gate. (Another period, so the
    // differencing flag of review SHOULD 2 is not raised here.)
    await runPlan(
      "admin",
      {
        ...HEADS,
        groupBy: ["gender"],
        period: { from: "2026-02", to: "2026-03" },
      },
      200,
    );
    await runPlan("analyst", HEADS, 200);
  });

  it("no inference: a filter leaving fewer than 5 people, small groups and a raised minimum show no number; rows are not figures", async () => {
    const heads = "workforce.headcount";
    expect(
      (
        (
          await runPlan("admin", {
            ...HEADS,
            filters: {
              all: [{ field: "department", op: "in", value: [ids.qa] }],
            },
          })
        ).body as Grouped
      ).total,
    ).toEqual({ hidden: true });
    expect(
      (
        (
          await runPlan("admin", {
            ...HEADS,
            filters: { all: [{ field: "gender", op: "is", value: "Male" }] },
          })
        ).body as Grouped
      ).total,
    ).toEqual({ hidden: true });
    // Two levels: Operations women (8, then 6) and Sales women (6) shown; Operations men (4) and Quality women hidden.
    const two = (
      await runPlan("admin", { ...HEADS, groupBy: ["department", "gender"] })
    ).body as Grouped;
    expect(shown(two, heads)).toEqual({
      "Operations · Female": 6.7,
      "Sales · Female": 6,
    });
    leftOut(two, ["Operations · Male", "Quality · Female"]);
    // Exactly one group under 5: the smallest shown one is hidden too (secondary suppression).
    const one = (
      await runPlan("admin", {
        ...HEADS,
        filters: {
          any: [
            { field: "department", op: "is", value: ids.ops },
            { field: "department", op: "is", value: ids.qa },
          ],
        },
      })
    ).body as Grouped;
    expect(one.groups).toEqual([]);
    expect(one.someHidden).toBe(true);
    expect(one.total).toMatchObject({ hidden: false, size: 13 });
    // Rows are not figures: Quality's two people on 31 March are listed (the field gate applies, not the minimum).
    const qaRows = (
      await runPlan("admin", {
        source: "people.employees",
        kind: "detail",
        columns: ["employee", "department"],
        measures: [],
        groupBy: [],
        filters: { all: [{ field: "department", op: "is", value: ids.qa }] },
      })
    ).body as Detail;
    expect(qaRows.rows.map((r) => r.values.department)).toEqual([
      "Quality",
      "Quality",
    ]);
    await markSteppedUp(tenantPrisma, token.admin!);
    await api("admin", "put", "/org/settings")
      .send({ key: "analytics.min_group", scopeType: "tenant", value: "10" })
      .expect(200);
    const raised = (await runPlan("admin", HEADS)).body as Grouped;
    expect(raised.minGroup).toBe(10);
    expect(shown(raised, heads)).toEqual({ Operations: 10.7 });
    await api("admin", "put", "/org/settings")
      .send({ key: "analytics.min_group", scopeType: "tenant", value: "5" })
      .expect(200);
  });

  it("saving, versions, sharing and the library: build key to save, share key to share, the owner to change; versions frozen", async () => {
    await api("viewer", "post", "/analytics/reports")
      .send({ name: "Mine", plan: plan(HEADS) })
      .expect(403);
    await api("analyst", "post", "/analytics/reports")
      .send({
        name: "Shared",
        plan: plan(HEADS),
        sharedRoleIds: [ids.viewerRole],
      })
      .expect(403);
    const own = (
      await api("analyst", "post", "/analytics/reports")
        .send({ name: "Ops heads", plan: plan(HEADS) })
        .expect(201)
    ).body;
    expect(own).toMatchObject({
      mine: true,
      reportVersion: 1,
      sensitivity: "Internal",
    });
    await api("analyst", "post", "/analytics/reports")
      .send({ name: "ops HEADS", plan: plan(HEADS) })
      .expect(409);
    await api("analyst", "post", "/analytics/reports")
      .send({ name: "Bad", plan: plan({ ...HEADS, groupBy: ["aadhaar"] }) })
      .expect(400);
    // Private: nobody else sees it.
    await api("viewer", "get", `/analytics/reports/${own.id}`).expect(404);
    await api("admin", "get", `/analytics/reports/${own.id}`).expect(404);
    // A Confidential company field as a column makes the report Confidential.
    await markSteppedUp(tenantPrisma, token.admin!);
    const conf = (
      await api("admin", "post", "/analytics/reports")
        .send({
          name: "Bands",
          plan: plan({
            source: "people.employees",
            kind: "detail",
            columns: ["employee", `custom:${ids.band}`],
            measures: [],
            groupBy: [],
          }),
        })
        .expect(201)
    ).body;
    expect(conf.sensitivity).toBe("Confidential");
    const shared = (
      await api("admin", "post", "/analytics/reports")
        .send({
          name: "Company headcount",
          plan: plan(HEADS),
          sharedRoleIds: [ids.viewerRole],
        })
        .expect(201)
    ).body;
    const list = (await api("viewer", "get", "/analytics/reports").expect(200))
      .body as { id: string; mine: boolean }[];
    expect(list).toEqual([
      expect.objectContaining({ id: shared.id, mine: false }),
    ]);
    const got = (
      await api("viewer", "get", `/analytics/reports/${shared.id}`).expect(200)
    ).body;
    expect(got.sharedRoleIds).toEqual([]); // who it is shared with is the owner's to see
    expect(
      (
        (
          await api(
            "viewer",
            "post",
            `/analytics/reports/${shared.id}/run`,
          ).expect(200)
        ).body as Grouped
      ).total,
    ).toMatchObject({ hidden: false, size: 19 });
    await api("viewer", "put", `/analytics/reports/${shared.id}`)
      .send({ name: "Mine now", plan: plan(HEADS), version: 1 })
      .expect(403);
    await api("viewer", "put", `/analytics/reports/${shared.id}/sharing`)
      .send({ roleIds: [] })
      .expect(403);
    await api("admin", "put", `/analytics/reports/${shared.id}/sharing`)
      .send({ roleIds: [randomUUID()] })
      .expect(400);
    // A change is a new version; a stale one is refused; a saved version never changes.
    const v2 = (
      await api("analyst", "put", `/analytics/reports/${own.id}`)
        .send({
          name: "Ops heads",
          plan: plan({ ...HEADS, groupBy: ["location"] }),
          version: own.version,
        })
        .expect(200)
    ).body;
    expect(v2.reportVersion).toBe(2);
    await api("analyst", "put", `/analytics/reports/${own.id}`)
      .send({ name: "Ops heads", plan: plan(HEADS), version: own.version })
      .expect(409);
    await expect(
      tenantPrisma.forTenant(
        asA(),
        (tx) =>
          tx.$executeRaw`UPDATE report_versions SET plan = '{}'::jsonb WHERE report_id = ${own.id}::uuid`,
      ),
    ).rejects.toThrow(/cannot change/);
    // The library lists built reports beside the area reports; favourites work on them.
    const lib = (await api("viewer", "get", "/library/reports").expect(200))
      .body as { id: string; href: string; sensitivity: string }[];
    expect(lib).toContainEqual(
      expect.objectContaining({
        id: `built.${shared.id}`,
        href: `/yx/analytics/builder/${shared.id}`,
        sensitivity: "Internal",
      }),
    );
    expect(lib.some((r) => r.id === `built.${own.id}`)).toBe(false);
    await api("viewer", "post", `/library/reports/built.${shared.id}/favourite`)
      .send({ on: true })
      .expect(200);
    // Only the owner removes it (a person it is shared with is told so); removing it takes it out of every list.
    expect(
      (
        await api("viewer", "delete", `/analytics/reports/${shared.id}`).expect(
          403,
        )
      ).body.message,
    ).toMatch(/Only the person who made this report/);
    await api("admin", "delete", `/analytics/reports/${shared.id}`).expect(200);
    expect(
      (await api("viewer", "get", "/analytics/reports").expect(200)).body,
    ).toEqual([]);
  });

  it("acting for someone and support sessions: no builder, no runs, no lists", async () => {
    await markSteppedUp(tenantPrisma, token.admin!);
    const acting = (
      await api(
        "admin",
        "post",
        `/auth/impersonate/${users.opsAnalyst}`,
      ).expect(200)
    ).body.accessToken as string;
    await api(acting, "get", "/analytics/reports/builder").expect(403);
    await api(acting, "get", "/analytics/reports").expect(403);
    const r = await api(
      acting,
      "post",
      `/analytics/reports/${ids.absences}/run`,
    );
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).not.toMatch(/"time.absent_days":\d/);
    // The library still opens while acting (built reports are left out).
    await api(acting, "get", "/library/reports").expect(200);
    const staffHash = await argon2.hash("SuperPassw0rd!");
    staffId = (
      await tenantPrisma.forTenant(SUPER, (tx) =>
        tx.user.create({
          data: {
            email: `rb2-staff-${run}@platform.test`,
            passwordHash: staffHash,
            role: "super_admin",
            organizationId: null,
          },
        }),
      )
    ).id;
    await giveStaffRoles(staffId, ["support_agent"]);
    const now = Date.now();
    await tenantPrisma.forTenant(asA(), (tx) =>
      tx.supportSession.create({
        data: {
          organizationId: org.A.id,
          requestedBy: staffId,
          requestedByName: "CI staff",
          requestedByEmail: `rb2-staff-${run}@platform.test`,
          reason: "Report checks",
          hours: 2,
          status: "approved",
          decidedBy: users.admin!,
          decidedByName: "CI admin",
          decidedAt: new Date(now),
          startsAt: new Date(now),
          endsAt: new Date(now + 2 * 3_600_000),
        },
      }),
    );
    const staff = (
      await request(server())
        .post("/api/v1/auth/platform/login")
        .send({
          email: `rb2-staff-${run}@platform.test`,
          password: "SuperPassw0rd!",
        })
        .expect(200)
    ).body.accessToken as string;
    await markSteppedUp(tenantPrisma, staff);
    const inside = (
      await request(server())
        .post(`/api/v1/auth/super-admin/switch-into/${org.A.id}`)
        .set("Authorization", `Bearer ${staff}`)
        .expect(200)
    ).body.accessToken as string;
    for (const [m, path] of [
      ["get", "/analytics/reports"],
      ["post", `/analytics/reports/${ids.absences}/run`],
    ] as const) {
      const s = await api(inside, m, path);
      expect(s.status).toBe(403);
      expect(JSON.stringify(s.body)).not.toContain("Absences");
    }
  });

  it("the audit and the run cap: keys and per-company filter hashes, never values; differencing flagged; refused runs count; 60 an hour", async () => {
    await runPlan("analyst", {
      ...HEADS,
      filters: { all: [{ field: "department", op: "is", value: ids.ops }] },
    });
    const row = await tenantPrisma.forTenant(asA(), (tx) =>
      tx.auditLog.findFirst({
        where: {
          organizationId: org.A.id,
          action: "analytics.report.run",
          actorUserId: users.analyst,
        },
        orderBy: { createdAt: "desc" },
      }),
    );
    expect(JSON.parse(row!.metadataJson ?? "{}")).toMatchObject({
      source: "people.employees",
      kind: "grouped",
      report: null,
      // Review SHOULD 3: what was grouped, filtered and read, as keys; the conditions as keyed hashes.
      groupBy: ["department"],
      columns: [],
      filterFields: ["department"],
      governed: [],
      shape: {
        source: "people.employees",
        groupBy: ["department"],
        conds: [expect.stringMatching(/^[0-9a-f]{24}$/)],
      },
    });
    expect(row!.metadataJson).not.toContain(ids.ops);
    // Review SHOULD 2: one grouping more than a grouped run of the same period is flagged for the admins, not refused.
    const X = { from: "2026-01", to: "2026-02" };
    const lastRun = () =>
      tenantPrisma.forTenant(asA(), (tx) =>
        tx.auditLog.findFirst({
          where: {
            organizationId: org.A.id,
            action: "analytics.report.run",
            actorUserId: users.admin,
          },
          orderBy: { createdAt: "desc" },
        }),
      );
    await runPlan("admin", { ...HEADS, period: X }, 200);
    const first = await lastRun();
    await runPlan(
      "admin",
      { ...HEADS, period: X, groupBy: ["department", "gender"] },
      200,
    );
    const second = await lastRun();
    expect(JSON.parse(second!.metadataJson ?? "{}").differencing).toBe(
      first!.id,
    );
    const flag = await tenantPrisma.forTenant(asA(), (tx) =>
      tx.auditLog.findFirst({
        where: {
          organizationId: org.A.id,
          action: "analytics.report.differencing",
          actorUserId: users.admin,
        },
        orderBy: { createdAt: "desc" },
      }),
    );
    expect(JSON.parse(flag!.metadataJson ?? "{}")).toMatchObject({
      source: "people.employees",
      earlierRun: first!.id,
    });
    // Two changes at once (another grouping and a filter) are not flagged.
    await runPlan(
      "admin",
      {
        ...HEADS,
        period: X,
        groupBy: ["department", "location"],
        filters: {
          // Part 3: "all but Quality" (3 people) would now be refused (fewer than 5 apart); Operations alone is not.
          all: [{ field: "department", op: "is", value: ids.ops }],
        },
      },
      200,
    );
    expect(
      JSON.parse((await lastRun())!.metadataJson ?? "{}").differencing,
    ).toBeNull();
    // Review SHOULD 4: a refused run (400) is audited and counts toward the hourly cap.
    const refusedBefore = await tenantPrisma.forTenant(asA(), (tx) =>
      tx.auditLog.count({
        where: {
          organizationId: org.A.id,
          action: "analytics.report.refused",
          actorUserId: users.analyst,
        },
      }),
    );
    await runPlan("analyst", { ...HEADS, groupBy: ["aadhaar"] }, 400);
    expect(
      await tenantPrisma.forTenant(asA(), (tx) =>
        tx.auditLog.count({
          where: {
            organizationId: org.A.id,
            action: "analytics.report.refused",
            actorUserId: users.analyst,
          },
        }),
      ),
    ).toBe(refusedBefore + 1);
    const done = await tenantPrisma.forTenant(asA(), (tx) =>
      tx.auditLog.count({
        where: {
          organizationId: org.A.id,
          action: {
            in: [
              "analytics.report.run",
              "analytics.metric.run",
              "analytics.report.refused",
            ],
          },
          actorUserId: users.analyst,
          createdAt: { gte: new Date(Date.now() - 3_600_000) },
        },
      }),
    );
    await tenantPrisma.forTenant(asA(), (tx) =>
      tx.auditLog.createMany({
        data: Array.from({ length: Math.max(0, 60 - done) }, () => ({
          organizationId: org.A.id,
          actorUserId: users.analyst!,
          action: "analytics.metric.run",
          entityType: "organization",
          entityId: org.A.id,
          metadataJson: "{}",
        })),
      }),
    );
    expect((await runPlan("analyst", HEADS, 429)).body.message).toMatch(
      /60 reports in the last hour/,
    );
    await runPlan("admin", HEADS, 200);
  });
  // ------------------------------------------------------------------ part 3: differencing, exports and schedules

  // A fresh System admin per check (their own history of what they were shown, their own run cap).
  const freshAdmin = async (who: string) => {
    const id = (
      await tenantPrisma.forTenant(asA(), (tx) =>
        tx.user.create({ data: { organizationId: org.A.id, email: `${who}-${run}@rb2.test`, name: `${who} ${run}`, passwordHash: "x", role: "org_admin" } }),
      )
    ).id;
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const person = await tx.person.create({ data: { organizationId: org.A.id, givenName: `${who}${run}` } });
      await tx.employee.create({ data: { organizationId: org.A.id, personId: person.id, givenName: who, userId: id, workEmail: `${who}-work-${run}@rb2.test` } });
    });
    await tenantPrisma.forTenant(asA(), (tx) => tx.user.update({ where: { id }, data: { passwordHash: PASSWORD_HASH } }));
    token[who] = (
      await request(server()).post("/api/v1/auth/staff/login").send({ organizationSlug: org.A.slug, email: `${who}-${run}@rb2.test`, password: PASSWORD }).expect(200)
    ).body.accessToken;
    return id;
  };
  let PASSWORD_HASH = "";

  it("part 3 differencing: two results whose people differ by fewer than the minimum are never both shown (all minus one refused; a normal second filter works)", async () => {
    PASSWORD_HASH = await argon2.hash(PASSWORD);
    await freshAdmin("diff1");
    // One person (in Sales) works Night; everyone else Day. "Shift is Day" is the whole company minus that one person.
    await tenantPrisma.forTenant(asA(), async (tx) => {
      await tx.customFieldValue.updateMany({ where: { organizationId: org.A.id, definitionId: ids.shift }, data: { valueText: "Day" } });
      await tx.customFieldValue.updateMany({ where: { organizationId: org.A.id, definitionId: ids.shift, entityId: people.sales![0]! }, data: { valueText: "Night" } });
    });
    const all = (await runPlan("diff1", HEADS)).body as Grouped;
    expect(all.total.hidden).toBe(false);
    // The same report again (nothing changed) is not compared with itself.
    await runPlan("diff1", HEADS, 200);
    // A no-op condition changes nothing: the same people, so it is shown (the people are compared, not the plans).
    await runPlan("diff1", { ...HEADS, filters: { all: [{ field: "department", op: "is_not", value: ids.blr }] } }, 200);
    // The trick: everyone but the Night worker. Refused, with the reason, and audited as refused.
    const minus1 = await runPlan("diff1", { ...HEADS, filters: { all: [{ field: `custom:${ids.shift}`, op: "is", value: "Day" }] } }, 400);
    expect(minus1.body.message).toMatch(/fewer than 5 people apart/);
    expect(JSON.stringify(minus1.body)).not.toMatch(/"workforce.headcount":\d/);
    // Also through the metric explorer (the same history): the whole company minus one is refused there too.
    const ex = await api("diff1", "get", `/metrics/series?metric=workforce.headcount&from=${P.from}&to=${P.to}&by=department&where=${encodeURIComponent(`custom:${ids.shift}:Day`)}`);
    expect(ex.status).toBe(400);
    // A normal second filter (Operations alone: 9 people fewer) still works.
    const ops = (await runPlan("diff1", { ...HEADS, filters: { all: [{ field: "department", op: "is", value: ids.ops }] } }, 200)).body as Grouped;
    expect(ops.total.hidden).toBe(false);
    // Someone else's history is their own: another admin may see "Shift is Day" (they never saw the whole company).
    await freshAdmin("diff2");
    await runPlan("diff2", { ...HEADS, filters: { all: [{ field: `custom:${ids.shift}`, op: "is", value: "Day" }] } }, 200);
    await runPlan("diff2", HEADS, 400);
    // Nothing kept is an id or a value: sizes, keyed sketches and plan hashes only.
    const kept = await tenantPrisma.forTenant(asA(), (tx) => tx.analyticsShownSet.findMany({ where: { organizationId: org.A.id, userId: users.admin } }));
    for (const k of kept) expect(Buffer.from(k.sketch).toString("latin1")).not.toContain(people.ops![0]!);
  });

  it("part 3 review MUST 1 and 2: two runs sent at once cannot both pass; every month of a chart is a figure too", async () => {
    await tenantPrisma.forTenant(asA(), async (tx) => {
      await tx.customFieldValue.updateMany({ where: { organizationId: org.A.id, definitionId: ids.shift }, data: { valueText: "Day" } });
      await tx.customFieldValue.updateMany({ where: { organizationId: org.A.id, definitionId: ids.shift, entityId: people.sales![0]! }, data: { valueText: "Night" } });
    });
    const minusOne = { filters: { all: [{ field: `custom:${ids.shift}`, op: "is", value: "Day" }] } };
    // MUST 1: the whole company and "all minus one" sent together: the guard takes them one at a time, so one is refused.
    await freshAdmin("diff3");
    const both = await Promise.all([
      api("diff3", "post", "/analytics/reports/run").send({ plan: plan(HEADS) }),
      api("diff3", "post", "/analytics/reports/run").send({ plan: plan({ ...HEADS, ...minusOne }) }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 400]);
    // MUST 2: a line chart Jan-Mar shows March on its own; "March minus one person" afterwards is refused.
    await freshAdmin("diff4");
    const line = (await runPlan("diff4", { ...HEADS, groupBy: [], chart: "line" })).body as Grouped & { months: { month: string; hidden: boolean }[] };
    expect(line.months.find((m) => m.month === "2026-03")?.hidden).toBe(false);
    const march = { from: "2026-03", to: "2026-03" };
    const refused = await api("diff4", "post", "/analytics/reports/run").send({ plan: { ...plan({ ...HEADS, groupBy: [], ...minusOne }), period: march } });
    expect(refused.status).toBe(400);
    expect(refused.body.message).toMatch(/fewer than 5 people apart/);
    // The same chart under another plan (a no-op filter): the same people month by month, so it is shown; a month is
    // compared only with the same month, never with the next one (joiners and leavers are not differencing).
    await runPlan("diff4", { ...HEADS, groupBy: [], chart: "line", filters: { all: [{ field: "department", op: "is_not", value: ids.blr }] } }, 200);
    // The explorer's months too (and last year's, which go through the same sets).
    await freshAdmin("diff5");
    await api("diff5", "get", `/metrics/series?metric=workforce.headcount&from=${P.from}&to=${P.to}&by=department&compare=last_year`).expect(200);
    const ex = await api("diff5", "get", `/metrics/series?metric=workforce.headcount&from=2026-03&to=2026-03&by=department&where=${encodeURIComponent(`custom:${ids.shift}:Day`)}`);
    expect(ex.status).toBe(400);
  });

  it("part 3 exports: CSV and XLSX built again on the server, formula-safe, audited in the export log; never while acting", async () => {
    await freshAdmin("exp1");
    await tenantPrisma.forTenant(asA(), (tx) => tx.employee.update({ where: { id: people.ops![11]! }, data: { preferredName: '=HYPERLINK("http://evil")' } }));
    const rowsId = (await api("exp1", "post", "/analytics/reports").send({ name: `Ops rows ${run}`, plan: plan({ source: "people.employees", kind: "detail", columns: ["employee", "department"], measures: [], groupBy: [], filters: { all: [{ field: "department", op: "is", value: ids.ops }] } }) }).expect(201)).body.id as string;
    const csv = await api("exp1", "get", `/analytics/reports/${rowsId}/export?format=csv`).expect(200);
    expect(csv.headers["content-type"]).toMatch(/text\/csv/);
    expect(csv.headers["content-disposition"]).toContain(`Ops rows ${run}.csv`);
    expect(csv.text.split("\r\n")[0]).toBe("Employee,Department");
    expect(csv.text).toContain(`"'=HYPERLINK(""http://evil"")`);
    const groupedId = (await api("exp1", "post", "/analytics/reports").send({ name: `Heads ${run}`, plan: plan(HEADS) }).expect(201)).body.id as string;
    const x = await api("exp1", "get", `/analytics/reports/${groupedId}/export?format=xlsx`).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(x.headers["content-type"]).toContain("spreadsheetml");
    expect((x.body as Buffer).subarray(0, 2).toString()).toBe("PK");
    const g = await api("exp1", "get", `/analytics/reports/${groupedId}/export?format=csv`).expect(200);
    // Small groups stay out of the file as on screen (Quality: 3 people), and the file says so.
    expect(g.text).not.toContain("Quality");
    expect(g.text).toContain("Groups under 5 people are not shown");
    await api("exp1", "get", `/analytics/reports/${groupedId}/export?format=pdf`).expect(400);
    await api("emp", "get", `/analytics/reports/${groupedId}/export?format=csv`).expect(403);
    const audit = await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.findFirst({ where: { organizationId: org.A.id, action: "analytics.report.exported", entityId: rowsId }, orderBy: { createdAt: "desc" } }));
    expect(JSON.parse(audit!.metadataJson ?? "{}")).toMatchObject({ report: rowsId, version: 1, format: "csv", rows: expect.any(Number), fields: ["employee", "department"], filterHash: expect.stringMatching(/^[0-9a-f]{24}$/) });
    expect(audit!.metadataJson).not.toContain(ids.ops);
    const log = (await api("exp1", "get", "/library/exports").expect(200)).body as { what: string; detail: string | null }[];
    expect(log.find((l) => l.what === "Built report" && l.detail === `Ops rows ${run}`)).toBeTruthy();
    // Acting for someone: no export.
    await markSteppedUp(tenantPrisma, token.exp1!);
    const acting = (await api("exp1", "post", `/auth/impersonate/${users.viewer}`).expect(200)).body.accessToken as string;
    await api(acting, "get", `/analytics/reports/${groupedId}/export?format=csv`).expect(403);
    ids.part3Report = groupedId;
  });

  it("part 3 schedules: each recipient's own copy at send time, the preview says who gets what, Confidential is a link, the owner losing access pauses", async () => {
    const owner = await freshAdmin("sch1");
    const sent = app.get(EmailService).send as unknown as jest.Mock;
    const id = (await api("sch1", "post", "/analytics/reports").send({ name: `Weekly heads ${run}`, plan: plan(HEADS), sharedRoleIds: [ids.viewerRole] }).expect(201)).body.id as string;
    const conf = (await api("sch1", "post", "/analytics/reports").send({ name: `Bands ${run}`, plan: plan({ source: "people.employees", kind: "detail", columns: ["employee", `custom:${ids.band}`], measures: [], groupBy: [] }) }).expect(201)).body.id as string;
    // The viewer gets a work email; the employee (who cannot open the report) and the plain admin are other cases.
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const person = await tx.person.create({ data: { organizationId: org.A.id, givenName: `viewer${run}` } });
      await tx.employee.create({ data: { organizationId: org.A.id, personId: person.id, givenName: "viewer", userId: users.viewer!, workEmail: `viewer-work-${run}@rb2.test` } });
    });
    const pv = (await api("sch1", "post", "/library/schedules/preview").send({ reportId: `built:${id}`, recipientIds: [owner, users.viewer, users.emp, users.admin] }).expect(200)).body.recipients as { id: string; gets: string; why: string }[];
    expect(Object.fromEntries(pv.map((r) => [r.id, r.gets]))).toEqual({ [owner]: "attachment", [users.viewer!]: "attachment", [users.emp!]: "nothing", [users.admin!]: "nothing" });
    expect(pv.find((r) => r.id === users.emp)!.why).toMatch(/Does not open/);
    expect(pv.find((r) => r.id === users.admin)!.why).toMatch(/No work email|Does not open/);
    const pc = (await api("sch1", "post", "/library/schedules/preview").send({ reportId: `built:${conf}`, recipientIds: [owner] }).expect(200)).body.recipients;
    expect(pc[0]).toMatchObject({ gets: "link", why: expect.stringMatching(/Confidential/) });
    // A recipient who cannot open it is refused when saving; the list offers built reports.
    await api("sch1", "post", "/library/schedules").send({ reportId: `built:${id}`, frequency: "weekly", recipientIds: [users.emp] }).expect(400);
    await api("emp", "post", "/library/schedules/preview").send({ reportId: `built:${id}`, recipientIds: [owner] }).expect(404);
    const listed = (await api("sch1", "get", "/library/schedules").expect(200)).body;
    expect(listed.reports.map((r: { id: string }) => r.id)).toEqual(expect.arrayContaining([`built:${id}`, `built:${conf}`]));
    const s1 = (await api("sch1", "post", "/library/schedules").send({ reportId: `built:${id}`, frequency: "weekly", recipientIds: [owner, users.viewer] }).expect(201)).body.id as string;
    const s2 = (await api("sch1", "post", "/library/schedules").send({ reportId: `built:${conf}`, frequency: "weekly", recipientIds: [owner] }).expect(201)).body.id as string;
    const due = () => tenantPrisma.forTenant(asA(), (tx) => tx.reportSchedule.updateMany({ where: { id: { in: [s1, s2] } }, data: { nextRunAt: new Date(Date.now() - 1000) } }));
    await due();
    sent.mockClear();
    await app.get(ReportSchedulesService).sendDue();
    const mails = sent.mock.calls.map((c) => c[0] as { to: string; subject: string; text: string; attachments?: { content: Buffer }[] });
    const heads = mails.filter((m) => m.subject.includes(`Weekly heads ${run}`));
    expect(heads.map((m) => m.to).sort()).toEqual([`sch1-work-${run}@rb2.test`, `viewer-work-${run}@rb2.test`].sort());
    // Each copy is built for its recipient: the viewer's own copy, suppressed as on screen.
    for (const m of heads) expect(m.attachments?.[0]?.content.toString()).toContain("People (average)");
    const bands = mails.filter((m) => m.subject.includes(`Bands ${run}`));
    expect(bands).toHaveLength(1);
    expect(bands[0]!.attachments).toBeUndefined();
    expect(bands[0]!.text).toContain(`/yx/analytics/builder/${conf}`);
    // The owner no longer opens the report (removed from the company's admins and the report unshared): it pauses.
    await tenantPrisma.forTenant(asA(), (tx) => tx.user.update({ where: { id: owner }, data: { role: "panel" } }));
    await due();
    sent.mockClear();
    await app.get(ReportSchedulesService).sendDue();
    expect(sent.mock.calls.filter((c) => (c[0] as { subject: string }).subject.includes(run))).toHaveLength(0);
    const after = await tenantPrisma.forTenant(asA(), (tx) => tx.reportSchedule.findUniqueOrThrow({ where: { id: s1 } }));
    expect(after.lastResult).toMatch(/Paused/);
    expect(after.active).toBe(true);
  });
});
