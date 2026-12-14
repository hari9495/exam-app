// Walk-throughs that type today's date assume one India day from start to end: one started in the last `minutes`
// before IST midnight waits it out (cloud run 48372899347: the shard began 23:58:34 IST, lifecycle-6d typed today's
// date just before midnight and the joiner never showed as added: a joining day before the API's today is refused).
export async function clearOfIstMidnight(minutes = 10): Promise<void> {
  const left = 86_400_000 - ((Date.now() + 330 * 60_000) % 86_400_000);
  if (left < minutes * 60_000) await new Promise((r) => setTimeout(r, left + 5_000));
}
