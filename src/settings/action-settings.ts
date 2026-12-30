export interface ActionSettings {
    [key: string]: string | boolean;
    position: string;
    live: boolean;
}
export const DEFAULT_ACTION: ActionSettings = {
    position: "",
    live: true
};
export function normalizeAction(value: unknown): ActionSettings {
    const v = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
    return {
        position: typeof v.position === "string" ? v.position : "",
        // Existing buttons predate this setting, so they remain live by default.
        live: typeof v.live === "boolean" ? v.live : true
    };
}
