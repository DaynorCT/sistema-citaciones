export const MOBILE_ERROR_CODES = [
  "INVALID_CODE",
  "CODE_ALREADY_USED",
  "CODE_EXPIRED",
  "LICENSE_NOT_ACTIVE",
  "LICENSE_EXPIRED",
  "DEVICE_LIMIT_REACHED",
  "ACTIVATION_NOT_FOUND",
  "RATE_LIMITED",
] as const;

export type MobileErrorCode = (typeof MOBILE_ERROR_CODES)[number];

export const MOBILE_ERROR_HTTP_STATUS: Readonly<Record<MobileErrorCode, number>> = {
  INVALID_CODE: 400,
  CODE_ALREADY_USED: 409,
  CODE_EXPIRED: 410,
  LICENSE_NOT_ACTIVE: 403,
  LICENSE_EXPIRED: 410,
  DEVICE_LIMIT_REACHED: 409,
  ACTIVATION_NOT_FOUND: 404,
  RATE_LIMITED: 429,
};

export class LicensingError extends Error {
  readonly code: MobileErrorCode;
  readonly httpStatus: number;

  constructor(code: MobileErrorCode, message?: string) {
    super(message ?? code);
    this.name = "LicensingError";
    this.code = code;
    this.httpStatus = MOBILE_ERROR_HTTP_STATUS[code];
  }
}

export class DomainError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}

export function isLicensingError(error: unknown): error is LicensingError {
  return error instanceof LicensingError;
}
