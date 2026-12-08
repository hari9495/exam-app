// FillPage (rule: a page fits 1278 x 635 with no page scroll). The header stays put; a screen designed taller than
// the laptop puts the rest in FillBody, which scrolls in the designed order. A dashboard
// taller than the screen puts its columns in FillColumns, and each FillPane scrolls on its own. A list puts its
// DataTable straight in the FillPage, and only the rows scroll. View at 1278 x 635 to see it.
import type { Meta, StoryObj } from '@storybook/react-vite';
import '../screens/time/time-kit.css';
import { Button } from '../components/button';
import { Badge } from '../components/display';
import { Card, FillBody, FillColumns, FillPage, FillPane, PageHeader } from '../components/shell';
import { DataTable, type TableColumn } from '../components/table';
import { DesktopFrame } from '../screens/_kit/frames';

const meta: Meta = { title: 'Shell/Fill page', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

const PANEL = [{ items: [{ label: 'My leave', active: true }, { label: 'My attendance' }, { label: 'Leave calendar' }] }];
const REQUESTS = Array.from({ length: 14 }, (_, i) => ({ id: `r${i}`, what: `Casual leave · ${i + 2} Oct 2026`, status: i % 3 === 0 ? 'Pending' : 'Approved' }));
const HOLIDAYS = ['Diwali · Mon 9 Nov', 'Guru Nanak Jayanti · Mon 30 Nov', 'Christmas · Fri 25 Dec', 'New Year · Fri 1 Jan', 'Pongal · Thu 14 Jan', 'Republic Day · Tue 26 Jan', 'Holi · Thu 4 Mar', 'Good Friday · Fri 2 Apr'];

export const Dashboard: S = {
  name: 'Fill page · dashboard, two scrolling columns',
  render: () => (
    <DesktopFrame area="time" panelTitle="Time" panel={PANEL}>
      <FillPage>
        <PageHeader title="My leave" description="Leave year 1 Jan 2026 – 31 Dec 2026" actions={<Button variant="primary">Apply leave</Button>} />
        <FillColumns>
          <FillPane label="My requests" span={7}>
            <Card title="My requests">
              <ul className="yx-tim-list">
                {REQUESTS.map((r) => (
                  <li key={r.id}>
                    {r.what} <Badge tone={r.status === 'Pending' ? 'warning' : 'success'}>{r.status}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          </FillPane>
          <FillPane label="Holidays" span={5}>
            <Card title="Upcoming holidays">
              <ul className="yx-tim-list">
                {HOLIDAYS.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </Card>
          </FillPane>
        </FillColumns>
      </FillPage>
    </DesktopFrame>
  ),
};

export const TallScreen: S = {
  name: 'Fill page · tall screen, the body scrolls under the header',
  render: () => (
    <DesktopFrame area="time" panelTitle="Time" panel={PANEL}>
      <FillPage>
        <PageHeader title="My leave" description="Leave year 1 Jan 2026 – 31 Dec 2026" actions={<Button variant="primary">Apply leave</Button>} />
        <FillBody label="My leave">
          <Card title="My requests">
            <ul className="yx-tim-list">
              {REQUESTS.map((r) => (
                <li key={r.id}>
                  {r.what} <Badge tone={r.status === 'Pending' ? 'warning' : 'success'}>{r.status}</Badge>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Upcoming holidays">
            <ul className="yx-tim-list">
              {HOLIDAYS.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </Card>
        </FillBody>
      </FillPage>
    </DesktopFrame>
  ),
};

type Row = { id: string; name: string; dept: string };
const ROWS: Row[] = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, name: `Person ${i + 1}`, dept: ['Sales', 'Plant', 'Finance'][i % 3] }));
const COLS: TableColumn<Row>[] = [
  { key: 'name', header: 'Name', value: (r) => r.name },
  { key: 'dept', header: 'Department', value: (r) => r.dept },
];

export const List: S = {
  name: 'Fill page · list, only the rows scroll',
  render: () => (
    <DesktopFrame area="people" panelTitle="People" panel={[{ items: [{ label: 'Directory', active: true }] }]}>
      <FillPage>
        <PageHeader title="Directory" description="40 people" />
        <DataTable label="People" columns={COLS} rows={ROWS} getRowId={(r) => r.id} />
      </FillPage>
    </DesktopFrame>
  ),
};
