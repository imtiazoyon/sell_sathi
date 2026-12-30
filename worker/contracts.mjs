export function record(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
}
export const safeInt = (value, min, max) => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
export const isUuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
