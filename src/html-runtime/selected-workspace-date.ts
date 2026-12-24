// Header selection is a shared date context, not a mutation of saved records.
let selected: string | null = null;
export const workspaceDate = () => selected;
export function selectWorkspaceDate(value: string) { if (/^\d{4}-\d{2}-\d{2}$/.test(value)) selected=value; }
