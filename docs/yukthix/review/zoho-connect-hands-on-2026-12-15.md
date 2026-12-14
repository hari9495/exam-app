# Zoho Connect hands-on (15 Dec 2026)

Account: friend's StromBay Zoho One. The network is empty (no posts, groups, events or surveys). I read only screens and admin settings and created nothing. No chats were opened.

## What Zoho Connect offers
- **Feeds**: My Feed, Company Wall, private posts, @mentions, group mentions, scheduled posts, drafts, bookmarks, read later, posts I follow. **Mandatory reads** (people must read and acknowledge). A **moderation** queue (pending and rejected).
- **Groups**: people create groups. **Dynamic membership** rules add people to groups from their profile fields.
- **Apps**:
  - Channels (team chat)
  - Events: company, private and group events, with a month/week/day calendar and Zoho Calendar events
  - Forums with categories
  - **Ideas**: share, upvote, a status per idea, popular ideas and top contributors
  - Manuals (a knowledge base for company and group manuals)
  - Surveys: drag-and-drop builder and templates
  - Tasks and boards
  - **Town Hall**: question-and-answer sessions, upcoming, ongoing and done, with bookmarked questions
  - Custom apps and a dashboard of widgets
- **Gamification** (off here): points per action, for example post 5, comment 2, like received 1, profile photo 50; levels and badges.
- **Admin**:
  - Roles and permissions, audiences, external users
  - Policies on who sees emails, who creates town halls and manuals and surveys, file upload and download, chat, groups
  - A wish bot (birthday and anniversary wishes), email templates, analytics per module, import and export, audit logs
  - Single sign-on (SSO): SAML and Active Directory; BYOK (bring your own encryption key)
  - Webhooks, schedulers, workflows, Zia writing assistant

## Code check (YukthiX Engage)
| Zoho item | YukthiX | Evidence |
|---|---|---|
| Company announcements with audience, pin, schedule, email; must-read with acknowledge and reminders | Yes | engage/announcements.service.ts (answer 2602 reminders day 2 and 5) |
| Feed with company / location / department spaces, approval, blocked words, reports, moderation queue | Yes | engage/feed.service.ts, engage-rules.ts blockedWord |
| Kudos with badges | Yes | engage/kudos.service.ts |
| Birthday and work-anniversary wishes | Yes | engage/celebrations.service.ts |
| Polls (2-5 options, closing day) | Yes | engage/dto.ts:156-187 |
| Surveys: eNPS, pulse, engagement, onboarding, exit; anonymous with smallest group | Yes | engage/surveys.service.ts, engage-rules.ts |
| Policies people acknowledge per version | Yes | policies/policies.service.ts |
| Help articles / knowledge base | Yes | help module |
| Leaderboard / points | Off by choice | answer 2667 (badges only) |
| **Interest groups people create** (with approval) | **No** | open item 2662 |
| **Events with date, place and RSVP** | **No** | open item 2663 |
| **Repeating surveys and automatic onboarding / exit surveys** | **No** | open item 2664 |
| **Ideas box** (share, upvote, status) | **No** | no ideas module |
| **Ask-leadership Q&A (town hall)** | **No** | no town hall module |
| Forums, team chat, tasks, custom apps | Not needed | chat is the company's own tool; tasks are in projects |
