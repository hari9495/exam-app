# Zoho Bookings and Zoho Workerly, quick look (15 Dec 2026)

Account: founder's own YukthiX demo Zoho login. Read only: nothing was created, booked or changed. Workerly showed "14 days trial (Basic plan) remaining" when opened, so opening it may have started its trial. That trial ends by itself.

## Zoho Bookings (relevant to interview self-booking)
- **Setup**: appointments (upcoming, past and custom date), sales calls (meeting types), availability, booking pages, routing forms, integrations, salespersons.
- **Availability**:
  - Default working hours per person, custom schedules and date overrides, plus a time zone.
  - Hours set on a meeting type can override a person's own hours.
- **A meeting type**: duration, price (free or paid), meeting mode (Zoho Meeting), public or private, and active or not.
- **Scheduling rules** (per meeting type):
  - **Pre-buffer and post-buffer**, i.e. free time before and after each meeting.
  - **Minimum booking notice** and **maximum booking notice** (how far ahead someone can book).
  - **Slot interval** (15 minutes, adjusted around other events).
  - A **cancel and reschedule window** (no change allowed within N hours of the meeting).
- **Appointment limits**: a cap per day or period. This is listed, but I didn't open its form.
- **Notifications**:
  - Email, SMS, calendar invite and WhatsApp.
  - Messages for booked, rescheduled, cancelled, completed and **no-show**.
  - **Reminders N minutes before**, to the customer and to the salesperson.
- **Booking form**: name, email (verification can be turned on), phone, invite guests, terms and conditions, CAPTCHA, and the wording of the confirm button.

### YukthiX check (apps/api/src/interviews)
- **Already there**:
  - Candidate self-booking from slots (booking-slots.ts), which follows business hours and holidays and skips times when panelists are busy, including on their own calendars.
  - Calendar invites (.ics) with cancel retraction.
  - Candidate confirm, decline and reschedule request, and email templates.
  - Interview-day reminders (interviewing/interview-days.service.ts).
- **Missing**:
  1. **Buffer** before and after an interview: none; slots can be back to back.
  2. **Minimum notice** is fixed at 60 minutes in code (DEFAULT_LEAD_TIME_MINUTES), and there's no company setting. There's also no setting for how far ahead a candidate can book.
  3. **Cut-off for a candidate to reschedule or cancel** (for example not within 4 hours): none.
  4. **Interviews per interviewer per day** limit: none.
  5. **Marking a no-show** on an interview, with a message to the candidate: not found in the interviews service.

## Zoho Workerly (temporary staffing agency tool)
- It's built for a staffing agency: clients, contacts, jobs, temps, shifts, timesheets and invoices.
- **Setup**: time clock, kiosk, reminders, rate card, rate rules, task list, temp login, client portal, web forms, workflow rules, SMS gateway.
- **Rate card**: for each job title, the base pay per hour, benefit cost %, margin cost % and the client's charge per hour.
- **Rate rules**: overtime rates and special rates (weekday, weekend, holiday). Both are off.
- **YukthiX check**: YukthiX is for the employer, not an agency. Its contract-labour module (contractor portal, worker kiosk, invoice checks, CLRA registers and licence rules) already covers the employer's side of contract workers. Pricing and margins for agency clients aren't in YukthiX's scope. **Nothing to add.**

## Second pass (founder OK'd create and delete)
### Bookings: test appointment
- **Booked**: Sales, 30 minutes, on 16 Dec 3:00-3:30 pm, for the founder's own existing customer record (nobody else). The slot list moved in **15-minute steps**.
- The booking got a **Zoho Meeting join link** at once. The summary shows the time, the IP address it was booked from, the source ("In App"), and tabs for appointment, customer and audit info. The audit log is a premium feature.
- **Status menu** for a future appointment: only Reschedule or Cancel. Completed and no-show apply only after the time has passed.
- **Rescheduled** to 4:00-4:30 pm, then **cancelled**.
- **No delete**: Bookings has no way to delete an appointment, so it stays in the history marked Cancelled.
- **Appointment limits** (per meeting type):
  - **Slots per day** for this meeting type.
  - **Slots per customer**, i.e. stop someone booking again until their earlier appointment is completed, cancelled or marked no-show.
  - **Custom date limits** for a chosen date range.
  - All three are set to "no limit".
- **Routing forms**: a premium feature (questions first, then the person is sent to the right booking page). Locked.
- **Admin centre**: organisation, modules, integrations, product customisations, data administration (privacy and security, export, audit log, email blocklist).

### Workerly: screens (read only, nothing created)
- **Home**: who is working today (with no-shows and due timesheets), revenue against jobs, revenue per agent, jobs against timesheets, jobs against assigned temps.
- **Job** (sample record): dates, hours, workdays, job rate (charge per hour, benefit %, margin %), a **client approver** for timesheets, and the number of temps needed. Related: shifts, rates history, notes, attachments, invoices, to-dos.
- **Timesheets**: empty list.
- **Temp portal**: each temp gets a login on the company's portal address to see offered, current, upcoming and completed jobs. Temps can **claim open shifts** that match their availability.
- **Kiosk**: temps can check in on a shared kiosk app (off).
- **Time clock**:
  - **GPS location** (mobile only), real-time check-in with a timer, and **shift reminders**.
  - **Early timesheet submission**.
  - An **"On the way"** status that the agent sees.

### Result
- **Bookings**: answer 3322 covers the gaps. Slots per customer matches YukthiX already, since one interview is booked once.
- **Workerly**: no new gaps:
  - Shift reminders are in 3320.
  - Open-shift claiming already exists (time/open-shifts.service.ts).
  - Kiosk and GPS already exist in YukthiX attendance and contract labour.
  - The "On the way" status is small and field-staff only, so I've only noted it, not added it.
