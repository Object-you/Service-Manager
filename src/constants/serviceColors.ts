import { ServiceColorEnum } from "../types/service";

export const SERVICE_COLOR_STYLE_MAP: Record<ServiceColorEnum, string> = {
  [ServiceColorEnum.None]: "transparent",
  [ServiceColorEnum.Slate]: "#64748b",
  [ServiceColorEnum.Blue]: "#3b82f6",
  [ServiceColorEnum.Emerald]: "#10b981",
  [ServiceColorEnum.Violet]: "#8b5cf6",
  [ServiceColorEnum.Amber]: "#f59e0b",
  [ServiceColorEnum.Rose]: "#f43f5e",
  [ServiceColorEnum.Cyan]: "#06b6d4",
  [ServiceColorEnum.Orange]: "#f97316"
};

export const SERVICE_COLOR_OPTIONS = [
  ServiceColorEnum.None,
  ServiceColorEnum.Slate,
  ServiceColorEnum.Blue,
  ServiceColorEnum.Emerald,
  ServiceColorEnum.Violet,
  ServiceColorEnum.Amber,
  ServiceColorEnum.Rose,
  ServiceColorEnum.Cyan,
  ServiceColorEnum.Orange
];
