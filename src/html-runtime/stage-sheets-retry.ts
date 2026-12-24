type RetrySheetsOptions = {
  isCurrent: () => boolean;
  send: () => Promise<string>;
  wait: (delay: number) => Promise<void>;
};

export async function retrySheetsDelivery({ isCurrent, send, wait }: RetrySheetsOptions) {
  for (const delay of [1500, 5000]) {
    if (!isCurrent()) return;
    await wait(delay);
    if (!isCurrent()) return;

    const status = await send().catch(() => 'retry_required');
    if (!isCurrent()) return;
    if (status !== 'retry_required') return status;
  }
}
