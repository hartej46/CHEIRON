export const NICKNAME_MIN_LENGTH = 3;
export const NICKNAME_MAX_LENGTH = 16;
export const NICKNAME_PATTERN = /^[a-zA-Z0-9_-]+$/;

/**
 * Mirrors the backend nickname schema so the UI never accepts a value that
 * the session endpoint will reject.
 */
export function getNicknameError(value: string): string | null {
    const trimmed = value.trim();

    if (!trimmed) {
        return "Please enter a nickname.";
    }

    if (trimmed.length < NICKNAME_MIN_LENGTH) {
        return "Nickname must be at least 3 characters.";
    }

    if (trimmed.length > NICKNAME_MAX_LENGTH) {
        return "Nickname cannot exceed 16 characters.";
    }

    if (!NICKNAME_PATTERN.test(trimmed)) {
        return "Use only letters, numbers, underscores (_), and hyphens (-).";
    }

    return null;
}
