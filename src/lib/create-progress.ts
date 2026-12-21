export type CreateProgressUpdate = {
  percent: number;
  step: string;
};

export type CreateProgressHandler = (
  update: CreateProgressUpdate,
) => void | Promise<void>;

export const GOOGLE_CREATE_STEPS = [
  "Creating the attendance sheet",
  "Copying the CCA 4 form to Google Drive",
  "Writing activity details to the sheet",
  "Filling the CCA 4 form",
  "Sharing the form with the instructor",
  "Adding the student roster",
] as const;

export const LOCAL_CREATE_STEPS = [
  "Creating the form",
  "Creating the attendance sheet",
  "Adding the student roster",
] as const;

export function createProgress(
  completed: number,
  total: number,
  step: string,
): CreateProgressUpdate {
  return {
    percent: Math.round((completed / total) * 100),
    step,
  };
}

export async function reportCreateProgress(
  onProgress: CreateProgressHandler | undefined,
  completed: number,
  total: number,
  step: string,
) {
  await onProgress?.(createProgress(completed, total, step));
}
