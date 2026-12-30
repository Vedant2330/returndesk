export const statuses = [
  "open",
  "in_review",
  "approved",
  "rejected",
  "completed",
] as const;
export type Status = (typeof statuses)[number];
export const statusLabels: Record<Status, string> = {
  open: "Open",
  in_review: "In Review",
  approved: "Approved",
  rejected: "Rejected",
  completed: "Completed",
};
export const reasons = [
  "damaged",
  "wrong_item",
  "size_issue",
  "not_as_described",
  "changed_mind",
] as const;
export const reasonLabels: Record<(typeof reasons)[number], string> = {
  damaged: "Damaged",
  wrong_item: "Wrong Item",
  size_issue: "Size Issue",
  not_as_described: "Not As Described",
  changed_mind: "Changed Mind",
};
export const resolutions = ["refund", "replacement", "store_credit"] as const;
export const resolutionLabels = {
  refund: "Refund",
  replacement: "Replacement",
  store_credit: "Store Credit",
};

export const policy: Record<
  Status,
  { targets: readonly Status[]; edit: boolean; remove: boolean }
> = {
  open: { targets: ["in_review"], edit: true, remove: true },
  in_review: { targets: ["approved", "rejected"], edit: true, remove: false },
  approved: { targets: ["completed"], edit: false, remove: false },
  rejected: { targets: [], edit: false, remove: true },
  completed: { targets: [], edit: false, remove: false },
};
