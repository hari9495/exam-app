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

## Second pass: test draft (15 Dec 2026, founder OK'd draft-and-delete)
Uploaded a made-up one-line text file as "YX-test-letter-delete-me", added the account owner as the only recipient, opened every step up to the field screen, never pressed Send, then moved the draft to Trash and deleted it permanently (only that row ticked each time; afterwards it is in neither list). The friend's other drafts and trash were not opened.
- **Send form**: documents (PDF, Word, images, spreadsheets, text), document name, recipients with **send in order** (numbered), "add me", **bulk recipients** (one copy per person from a list).
- **Recipient roles**: needs to sign, **in-person signer**, **signs with witness**, manages recipients, **approver**, receives a copy. Delivery by email (or SMS / WhatsApp when set up). Per recipient: private note, authentication type, language, signature providers (Zoho Sign, eMudhra, Aadhaar eSign, and foreign ones).
- **Advanced settings**: brand, **days to complete** (default 5 here), **agreement valid until** (an end date for the signed document; a report lists agreements about to expire), document type, folder, description, note to all recipients.
- **Field screen**: "prefill by you" (sender fills fields first) and per-recipient fields: signature, initials, **company stamp**, image, company, full name, email, sign date, date, text, split text, job title, checkbox, dropdown, radio, checkbox group, payment, attachment, formula; custom fields.

## Code check, second pass
| Zoho item | YukthiX | Evidence |
|---|---|---|
| One letter to many people | Yes | bulk letters / offers (offers/offer-batch.service.ts) |
| Sender fills fields before sending | Yes | letter fields filled from the record (documents/letters/fields.ts) |
| Contract end reminders | Yes | lifecycle exit-extras contract-end reminders |
| In-person signing, witness, approver roles | No; approver exists as letter approval by the entity's signatory (P03) | letters.service issue flow |
| Payment and formula fields | Not needed for HR letters | |
