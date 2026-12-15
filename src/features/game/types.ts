import type { Action } from "../../core/types";

export type Panel = "manage" | "trade" | "loan" | "shares" | null;

export type Dispatch = (action: Action) => void;
