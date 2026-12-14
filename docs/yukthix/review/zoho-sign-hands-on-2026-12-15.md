# Zoho Sign hands-on (15 Dec 2026)

Account: friend's StromBay Zoho One. Read only: settings pages. Documents, templates and contacts (their real contracts and people) NOT opened. Nothing created, changed or sent.

## What Zoho Sign offers (settings)
- **Sending defaults**: days to complete (expiry), recipient comments, **automatic reminders every N days**, **send in order** (signing order), visible signature block (signed by, name, email, reason, time, provider; predefined reasons), digital signature providers per recipient (Zoho Sign, **eMudhra**, **Aadhaar eSign**), document visibility per recipient in an envelope.
- **Recipient checks**: enforce authentication by OTP over SMS, email, offline or WhatsApp; link delivery by email, email + SMS or email + WhatsApp; document ID on every page; signed copy and **certificate of completion** to all recipients.
- **Recipient experience**: type / draw / upload signature (allowed fonts and ink colours), lock the recipient's name, image fields by upload or camera, time zone shown, signer actions (assign to someone else, skip, download, email), **delegate signing**, field hints and automatic field navigation, who sees signer attachments.
- **Admin**: signer groups, folders, document types, custom fields, custom SMTP and domain, WhatsApp templates, trusted senders, cloud backup, **blockchain time-stamping**, **PAdES long-term archival time stamps** (paid credits), **document retention** (auto-delete completed / declined / expired after set periods), organisation notification matrix (viewed, signed, declined, expired, access failed, by email and mobile).

## Code check (YukthiX letters)
| Zoho item | YukthiX | Evidence |
|---|---|---|
| Company signs with a digital signature certificate; signed-PDF check | Yes | documents/signing.ts, signed-pdf |
| Person accepts with "I accept" + one-time code; sealed acceptance copy with a certificate page | Yes | documents/letters/letters.service.ts:31, 1177-1183 |
| Public page to verify a letter | Yes | letters reference number and verify code |
| Accept or decline | Yes | letters.service sign(accept: boolean) |
| Offer expiry, bulk offers, offer reminders | Yes | hiring.offer.expiry_days, offers/offer-batch.service.ts, offer_reminder email |
| Aadhaar eSign | Seam only, provider not chosen (founder D5/D6) | documents/addon-adapters.ts |
| **Reminders and an accept-by date for letters other than offers** | **No** | no letter reminder in letters.service |
| **One-time code by SMS as well as email** | **No** | OTP delivered by email only (letters.service:1179) |
| **More than one person signing in order** (e.g. employee, then a witness or the manager) | **No** | one acceptor per letter |
| Blockchain / long-term archival time stamps | Not needed | DSC-signed PDF and verify page already prove the letter |
