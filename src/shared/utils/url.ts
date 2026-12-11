import { UnsafeExternalUrlError } from "@shared/errors/domain-errors";
export function validateHttpsUrl(value: string): string {
  if (
    !/^https:\/\//i.test(value) ||
    value !== value.trim() ||
    /[\u0000-\u0020\u007f]/.test(value)
  )
    throw new UnsafeExternalUrlError("URL deve usar HTTPS.");
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !url.hostname ||
      url.username ||
      url.password
    )
      throw new UnsafeExternalUrlError("URL inválida.");
    return url.href;
  } catch {
    throw new UnsafeExternalUrlError("URL deve usar HTTPS.");
  }
}
