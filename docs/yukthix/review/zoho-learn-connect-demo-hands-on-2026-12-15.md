# Zoho Learn (People LMS) and Zoho Connect: demo hands-on, 15 Dec 2026

Done in the founder's demo Zoho login, create-and-delete as agreed. Nobody else was invited or emailed.
Screens and settings only; no personal data or company content copied.

## Learn (Zoho People's built-in LMS)

Zoho Learn itself asks to create a new public hub, so the People LMS was used instead (the HR-side learning tool).

Created and then deleted: course "YX test course - delete me" (draft, self-paced) with one module and one online test.
After delete the course list is empty.

What we saw:
- Course types: self-paced, blended, e-material, learning plan. Categories, grading (none, points, pass/fail, letter).
- Module locks: unlocked, locked until a date, or unlocked after other modules are done.
- Item types: file, link, assignment, offline test, online test, content page, SCORM, HTML5.
- Online test: max attempts, reattempt until course done, mandatory flag, "complete when score is at least N %".
- Course settings: learning objectives tied to Performance skill sets; who it applies to (anyone or by learning plan, with rules);
  enrol directly or on approval; managers can enrol reportees; who can unenrol; completion rules; reminders; certificates;
  pre-learning and post-learning tests (can be mandatory); manager evaluation after the course (score or rubric); course cost.
- Feedback (on trainer, course, learner) and discussions per course.

Checked in YukthiX code (apps/api/src/learning):
| Zoho feature | YukthiX today |
|---|---|
| Enrol on approval | Yes: asking for a course is an approval request (learning.service.ts) |
| Assignment rules, due dates, reminders 7 and 2 days before, manager told when missed | Yes (learning-assign.service.ts, LRN-07) |
| SCORM, video, PDF, link, assessment-only courses | Yes |
| Certificates with public verify page | Yes |
| Feedback, skills, budgets/cost, reports | Yes (feedback, skills, budgets export, reports services) |
| Attempt limit, must pass to complete | Already decided in 3310 (17) and (20) |
| Manager enrols own reportees | No: assigning needs learning.manage, tenant-wide |
| Pre- and post-course test | No |
| Manager evaluation after the course | No |

## Connect

Connect needs its own network first. Created "YX test network - delete me" (only the founder in it), then:
- an announcement on the Company Wall, pinned till the next day, then deleted;
- a personal event (no invitees, email notifications unticked), then deleted;
- then the whole network deleted. My Networks now shows none.

What we saw:
- Post types: conversation, question, idea, announcement, social-advocacy post, poll, task, event, forum post, broadcast, video meeting, survey.
- Announcement: title, "pin on top till" a date, disable comments, schedule, share to wall or group.
- Post menu: mark as mandatory read, move, convert, view audit log, bookmark, read later.
- Event: title, online or in person, start and end, all day, time zones, repeat, location,
  invitees (everyone, a group, personal, picked people), assistants, RSVP on or off, attachments, email notifications.
- Admin settings: network name and URL, delete network (restorable 90 days), members, roles, audiences, apps and features,
  policies, notifications, wish bot, gamification (points, levels, badges), analytics, branding, import/export, audit logs,
  SSO, webhooks, workflows, Zia writing assistant.

Checked in YukthiX code (apps/api/src/engage): announcements already have audience, pin, schedule, email, must-acknowledge
with a due date and reminders; feed, polls, kudos, celebrations and surveys exist. Answer 3319 already covers events, ideas,
leadership Q&A and interest groups. New gap: a pin has no end date.

## Decision

Answer 3324 in compare-summary.md: all four gaps added.

## Left behind

Nothing from this test. (Earlier items still in the demo: the People offboarding setup and trial, cancelled Bookings
appointment YU-00003, Shifts test org, Workerly trial.)
