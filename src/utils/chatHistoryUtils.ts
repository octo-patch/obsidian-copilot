import { sanitizeVaultPathSegment } from "@/projects/projectPaths";
import { getCachedProjectRecords } from "@/projects/state";
import { formatDateTime } from "@/utils";
import { TFile } from "obsidian";

/**
 * Check if a chat file's basename matches a known project ID prefix.
 * Used to exclude legacy project chat files (which lack projectId frontmatter)
 * from the non-project chat history view.
 *
 * @param basename - File basename to check
 * @returns true if the basename starts with a known project prefix
 */
export function hasKnownProjectPrefix(basename: string): boolean {
  const records = getCachedProjectRecords();
  return records.some((r) => {
    const sanitizedPrefix = `${sanitizeVaultPathSegment(r.project.id)}__`;
    const rawPrefix = `${r.project.id}__`;
    return basename.startsWith(sanitizedPrefix) || basename.startsWith(rawPrefix);
  });
}

/**
 * Extract chat title from a file.
 * First checks frontmatter.topic, then extracts from filename by removing
 * project ID prefix, date/time patterns, and normalizing separators.
 */
export function extractChatTitle(file: TFile): string {
  // Read the file's front matter
  const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;

  // First check if there's a custom topic in frontmatter
  if (frontmatter?.topic && typeof frontmatter.topic === "string" && frontmatter.topic.trim()) {
    return frontmatter.topic.trim();
  }

  // Fallback to extracting from filename
  // Reason: use the exact frontmatter projectId to strip the prefix precisely,
  // rather than guessing which characters the sanitized prefix may contain.
  // Coerce numeric IDs (YAML parses unquoted digits as numbers).
  let basename = file.basename;
  const rawProjectId = frontmatter?.projectId;
  const projectId =
    typeof rawProjectId === "string"
      ? rawProjectId.trim()
      : typeof rawProjectId === "number"
        ? String(rawProjectId)
        : "";

  if (projectId) {
    const sanitizedPrefix = `${sanitizeVaultPathSegment(projectId)}__`;
    const rawPrefix = `${projectId}__`;
    if (basename.startsWith(sanitizedPrefix)) {
      basename = basename.slice(sanitizedPrefix.length);
    } else if (basename.startsWith(rawPrefix)) {
      basename = basename.slice(rawPrefix.length);
    }
  } else {
    // Reason: hidden-directory files have no metadataCache entry, so projectId
    // is unavailable. Fall back to heuristic regex to strip common prefixes.
    basename = basename.replace(/^[a-zA-Z0-9_-]+__/, "");
  }

  // Remove {$date} and {$time} parts from the filename
  return basename
    .replace(/\{\$date\}|\d{8}/g, "") // Remove {$date} or date in format YYYYMMDD
    .replace(/\{\$time\}|\d{6}/g, "") // Remove {$time} or time in format HHMMSS
    .replace(/[@_]/g, " ") // Replace @ and _ with spaces
    .replace(/\s+/g, " ") // Replace multiple spaces with single space
    .trim();
}

/**
 * Extract chat creation date from a file.
 * Uses frontmatter.epoch if available, falls back to file creation time.
 */
export function extractChatDate(file: TFile): Date {
  const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;

  if (frontmatter && frontmatter.epoch) {
    // Use the epoch from front matter if available
    return new Date(frontmatter.epoch);
  } else {
    // Fallback to file creation time if epoch is not in front matter
    return new Date(file.stat.ctime);
  }
}

/**
 * Extract chat last accessed time (epoch ms) from a file.
 * Uses frontmatter.lastAccessedAt if available, returns null otherwise.
 */
export function extractChatLastAccessedAtMs(file: TFile): number | null {
  const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
  const rawValue = frontmatter?.lastAccessedAt;

  if (typeof rawValue === "number" && Number.isFinite(rawValue) && rawValue > 0) {
    return rawValue;
  }

  if (typeof rawValue === "string") {
    const numeric = Number(rawValue);
    if (Number.isFinite(numeric) && numeric > 0) {
      return numeric;
    }

    const parsedDate = Date.parse(rawValue);
    if (Number.isFinite(parsedDate)) {
      return parsedDate;
    }
  }

  return null;
}

/**
 * Extract chat last accessed date from a file.
 * Uses extractChatLastAccessedAtMs and returns a Date when available, null otherwise.
 */
export function extractChatLastAccessedAt(file: TFile): Date | null {
  const lastAccessedAtMs = extractChatLastAccessedAtMs(file);
  return lastAccessedAtMs ? new Date(lastAccessedAtMs) : null;
}

/**
 * Get formatted display text for a chat file (title + formatted date).
 * Used in chat history modals and similar UI components.
 */
export function getChatDisplayText(file: TFile): string {
  const title = extractChatTitle(file);
  const date = extractChatDate(file);
  const formattedDateTime = formatDateTime(date);
  return `${title} - ${formattedDateTime.display}`;
}
