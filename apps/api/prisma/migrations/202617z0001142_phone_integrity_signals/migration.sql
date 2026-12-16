-- Answer 3347 (founder's acceptance bar, MASVS-RESILIENCE): the store app reports what it sees about the phone (rooted or
-- jailbroken, an emulator, a debugger, a hooking tool). The signals are signed with the punch; the company decides
-- whether they only flag the punch for HR (default) or refuse it (setting attendance.device_integrity). The signals seen
-- when the key was bound are kept on the phone's row.
SELECT set_config('app.is_super_admin', 'on', true);

ALTER TABLE "time_devices" ADD COLUMN "integrity_signals" VARCHAR(12)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(12)[];

ALTER TABLE "device_punch_flags" DROP CONSTRAINT "device_punch_flags_reason_check";
ALTER TABLE "device_punch_flags" ADD CONSTRAINT "device_punch_flags_reason_check" CHECK ("reason" IN ('lost_device', 'bad_signature', 'broken_chain', 'clock_moved', 'time_unchecked', 'mock_location', 'integrity'));
