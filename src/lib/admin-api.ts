/**
 * Typed client of the SIDN admin API.
 *
 * Every request carries the session cookie with `credentials: "include"` and
 * asks for JSON. The panel never stores a credential: the session lives only
 * in the HttpOnly cookie that the API sets, and nothing is written to
 * `localStorage`, `sessionStorage` or any other client side store.
 *
 * The client runs in the browser, to mutate and to paginate without a full
 * page reload. The server components of the panel never use it: they resolve
 * the session directly against the local session service.
 */

export const ADMIN_API_PREFIX = "/api/v1/admin";

export const ADMIN_ROLE_NAMES = ["super_admin", "admin", "auditor"] as const;

export type AdminRoleName = (typeof ADMIN_ROLE_NAMES)[number];

export type TeacherStatus = "active" | "suspended";
export type LicenseStatus = "active" | "suspended" | "revoked" | "expired";
export type ActivationCodeStatus = "available" | "redeemed" | "revoked" | "expired";
export type ActivationStatus = "active" | "revoked" | "released" | "expired";
export type AdministratorStatus = "active" | "suspended";
export type AuditActorType = "admin" | "system" | "teacher" | "activation";

export interface Teacher {
  id: string;
  externalId: string;
  email: string | null;
  displayName: string;
  status: TeacherStatus;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface License {
  id: string;
  teacherId: string;
  status: LicenseStatus;
  version: number;
  startsAt: string | null;
  endsAt: string | null;
  maxDevices: number;
  offlineGraceHours: number;
  revokedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface LicenseDetail extends License {
  teacher: { id: string; displayName: string; email: string | null } | null;
}

export interface ActivationCode {
  id: string;
  licenseId: string;
  status: ActivationCodeStatus;
  expiresAt: string | null;
  redeemedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface Activation {
  id: string;
  licenseId: string;
  activationCodeId: string | null;
  teacherId: string;
  status: ActivationStatus;
  activatedAt: string | null;
  lastVerifiedAt: string | null;
  appVersion: string | null;
  deviceName: string | null;
  revokedAt: string | null;
  releasedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AuditLog {
  id: string;
  actorType: AuditActorType;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: string | null;
}

export interface Administrator {
  id: string;
  email: string;
  name: string;
  role: AdminRoleName;
  status: AdministratorStatus;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface DashboardSummary {
  teachers: { total: number };
  licenses: {
    total: number;
    active: number;
    suspended: number;
    revoked: number;
    expired: number;
  };
  codes: {
    total: number;
    available: number;
    redeemed: number;
    revoked: number;
    expired: number;
  };
  activations: {
    total: number;
    active: number;
    revoked: number;
    released: number;
    expired: number;
  };
  audit: { events: number };
  generatedAt: string;
}

export interface SessionResult {
  administrator: Administrator;
  permissions: string[];
  session: { id: string; expiresAt: string };
}

export interface LoginResult {
  administrator: Administrator;
  session: { id: string; expiresAt: string };
}

export interface PageInfo {
  limit: number;
  offset: number;
  count: number;
  hasMore: boolean;
}

export interface ListResult<T> {
  items: T[];
  page: PageInfo;
}

export interface ListParams {
  limit?: number;
  offset?: number;
}

export interface AdminApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

/**
 * Explicit confirmation of a destructive transition.
 *
 * The API rejects a suspension without it, so the type carries the literal
 * `true`: a caller cannot compile a suspension without the confirmation.
 */
export interface ConfirmedTransition {
  confirm: true;
}

/** Error raised by the API client with a stable machine code. */
export class AdminApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    status: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AdminApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }

  /**
   * True when the session is missing, expired or revoked. A rejected login
   * is not an unauthenticated session.
   */
  get isUnauthenticated(): boolean {
    return this.status === 401 && this.code !== "INVALID_CREDENTIALS";
  }
}

export interface AdminApiClientOptions {
  /** Absolute origin used by the calls. Empty in the browser. */
  baseUrl?: string;
  /** Injectable fetch, used by the tests. */
  fetchImpl?: typeof fetch;
  /** Credentials mode. The panel always includes the session cookie. */
  credentials?: RequestCredentials;
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  query?: object;
}

const JSON_ACCEPT = { accept: "application/json" } as const;

/**
 * Builds a query string. Empty, null and undefined values are skipped so the
 * API never receives a filter it would reject.
 */
export function buildQuery(
  query: object | undefined,
): string {
  if (!query) return "";

  const params = new URLSearchParams();
  for (const [name, raw] of Object.entries(query)) {
    if (raw === undefined || raw === null || raw === "") continue;
    if (typeof raw !== "string" && typeof raw !== "number" && typeof raw !== "boolean") {
      continue;
    }
    params.set(name, String(raw));
  }

  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

function isErrorEnvelope(value: unknown): value is AdminApiErrorEnvelope {
  if (!value || typeof value !== "object") return false;
  const error = (value as { error?: unknown }).error;
  if (!error || typeof error !== "object") return false;
  return typeof (error as { code?: unknown }).code === "string";
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export interface AdminApiClient {
  login(input: { email: string; password: string }): Promise<LoginResult>;
  logout(): Promise<void>;
  me(): Promise<SessionResult>;
  dashboard(): Promise<DashboardSummary>;
  listTeachers(
    params?: ListParams & { status?: TeacherStatus },
  ): Promise<ListResult<Teacher>>;
  createTeacher(input: {
    externalId: string;
    displayName: string;
    email?: string | null;
  }): Promise<Teacher>;
  updateTeacher(
    id: string,
    input: {
      displayName?: string;
      email?: string | null;
      status?: TeacherStatus;
      /**
       * Explicit confirmation of a status transition. It is optional because
       * an ordinary edit never needs it, and a suspension always does.
       */
      confirm?: true;
    },
  ): Promise<Teacher>;
  listLicenses(
    params?: ListParams & { status?: LicenseStatus; teacherId?: string },
  ): Promise<ListResult<License>>;
  getLicense(id: string): Promise<LicenseDetail>;
  createLicense(input: {
    teacherId: string;
    startsAt?: string;
    endsAt?: string;
    maxDevices?: number;
    offlineGraceHours?: number;
  }): Promise<License>;
  updateLicensePolicy(
    id: string,
    input: { maxDevices?: number; offlineGraceHours?: number },
  ): Promise<License>;
  suspendLicense(id: string, confirmation: ConfirmedTransition): Promise<License>;
  reactivateLicense(id: string): Promise<License>;
  revokeLicense(id: string): Promise<License>;
  extendLicense(id: string, endsAt: string): Promise<License>;
  listCodes(
    params?: ListParams & { status?: ActivationCodeStatus; licenseId?: string },
  ): Promise<ListResult<ActivationCode>>;
  createCode(input: {
    licenseId: string;
    expiresAt?: string;
  }): Promise<{ item: ActivationCode; code: string }>;
  revokeCode(id: string): Promise<ActivationCode>;
  listActivations(
    params?: ListParams & {
      status?: ActivationStatus;
      licenseId?: string;
      teacherId?: string;
    },
  ): Promise<ListResult<Activation>>;
  revokeActivation(id: string): Promise<Activation>;
  releaseActivation(id: string): Promise<Activation>;
  listAuditLogs(
    params?: ListParams & {
      actorType?: AuditActorType;
      action?: string;
      entityType?: string;
      entityId?: string;
    },
  ): Promise<ListResult<AuditLog>>;
  listAdministrators(params?: ListParams): Promise<ListResult<Administrator>>;
  createAdministrator(input: {
    email: string;
    name: string;
    role?: AdminRoleName;
    password: string;
  }): Promise<Administrator>;
  updateAdministrator(
    id: string,
    input: {
      name?: string;
      role?: AdminRoleName;
      status?: AdministratorStatus;
      password?: string;
    },
  ): Promise<Administrator>;
  suspendAdministrator(
    id: string,
    confirmation: ConfirmedTransition,
  ): Promise<Administrator>;
  revokeAdministratorSessions(
    id: string,
  ): Promise<{ ok: boolean; revokedSessions: number }>;
}

export function createAdminApiClient(
  options: AdminApiClientOptions = {},
): AdminApiClient {
  const baseUrl = (options.baseUrl ?? "").replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const credentials = options.credentials ?? "include";

  async function request<T>(
    path: string,
    init: RequestOptions = {},
  ): Promise<T> {
    const url = `${baseUrl}${ADMIN_API_PREFIX}${path}${buildQuery(init.query)}`;
    const headers = new Headers(JSON_ACCEPT);
    if (init.body !== undefined) headers.set("content-type", "application/json");

    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: init.method ?? (init.body === undefined ? "GET" : "POST"),
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        credentials,
        cache: "no-store",
      });
    } catch {
      throw new AdminApiError(
        "NETWORK_ERROR",
        "No se pudo conectar con el servidor de administración.",
        0,
      );
    }

    const payload = await readJson(response);
    if (!response.ok) {
      const envelope = isErrorEnvelope(payload) ? payload.error : undefined;
      throw new AdminApiError(
        envelope?.code ?? "UNKNOWN_ERROR",
        envelope?.message ?? "Ocurrió un error inesperado.",
        response.status,
        envelope?.details,
      );
    }

    return payload as T;
  }

  async function list<T>(
    path: string,
    query?: object,
  ): Promise<ListResult<T>> {
    return request<ListResult<T>>(path, { query });
  }

  async function item<T>(
    path: string,
    method: string,
    body?: unknown,
  ): Promise<T> {
    const payload = await request<{ item: T }>(path, { method, body });
    return payload.item;
  }

  return {
    login: (input) => request<LoginResult>("/auth/login", { body: input }),
    logout: async () => {
      await request<{ ok: boolean }>("/auth/logout", { method: "POST", body: {} });
    },
    me: () => request<SessionResult>("/auth/me"),

    dashboard: () => request<DashboardSummary>("/dashboard"),

    listTeachers: (params) => list<Teacher>("/teachers", params),
    createTeacher: (input) =>
      item<Teacher>("/teachers", "POST", input),
    updateTeacher: (id, input) =>
      item<Teacher>(`/teachers/${encodeURIComponent(id)}`, "PATCH", {
        ...(input.displayName !== undefined
          ? { displayName: input.displayName }
          : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.confirm !== undefined ? { confirm: input.confirm } : {}),
        // A suspension is destructive: the body always carries the explicit
        // confirmation that the API requires.
        ...(input.status === "suspended" ? { confirm: true as const } : {}),
      }),

    listLicenses: (params) => list<License>("/licenses", params),
    getLicense: (id) =>
      request<{ item: LicenseDetail }>(
        `/licenses/${encodeURIComponent(id)}`,
      ).then((payload) => payload.item),
    createLicense: (input) => item<License>("/licenses", "POST", input),
    updateLicensePolicy: (id, input) =>
      item<License>(`/licenses/${encodeURIComponent(id)}`, "PATCH", input),
    suspendLicense: (id, confirmation) =>
      item<License>(
        `/licenses/${encodeURIComponent(id)}/suspend`,
        "POST",
        confirmation,
      ),
    reactivateLicense: (id) =>
      item<License>(
        `/licenses/${encodeURIComponent(id)}/reactivate`,
        "POST",
        {},
      ),
    revokeLicense: (id) =>
      item<License>(
        `/licenses/${encodeURIComponent(id)}/revoke`,
        "POST",
        { confirm: true },
      ),
    extendLicense: (id, endsAt) =>
      item<License>(
        `/licenses/${encodeURIComponent(id)}/extend`,
        "POST",
        { endsAt },
      ),

    listCodes: (params) => list<ActivationCode>("/codes", params),
    createCode: (input) =>
      request<{ item: ActivationCode; code: string }>("/codes", {
        method: "POST",
        body: input,
      }),
    revokeCode: (id) =>
      item<ActivationCode>(
        `/codes/${encodeURIComponent(id)}/revoke`,
        "POST",
        { confirm: true },
      ),

    listActivations: (params) => list<Activation>("/activations", params),
    revokeActivation: (id) =>
      item<Activation>(
        `/activations/${encodeURIComponent(id)}/revoke`,
        "POST",
        { confirm: true },
      ),
    releaseActivation: (id) =>
      item<Activation>(
        `/activations/${encodeURIComponent(id)}/release`,
        "POST",
        { confirm: true },
      ),

    listAuditLogs: (params) => list<AuditLog>("/audit-logs", params),
    listAdministrators: (params) => list<Administrator>("/administrators", params),
    createAdministrator: (input) =>
      item<Administrator>("/administrators", "POST", input),
    updateAdministrator: (id, input) =>
      item<Administrator>(
        `/administrators/${encodeURIComponent(id)}`,
        "PATCH",
        input,
      ),
    suspendAdministrator: (id, confirmation) =>
      item<Administrator>(
        `/administrators/${encodeURIComponent(id)}/suspend`,
        "POST",
        confirmation,
      ),
    revokeAdministratorSessions: (id) =>
      request<{ ok: boolean; revokedSessions: number }>(
        `/administrators/${encodeURIComponent(id)}/revoke`,
        { method: "POST", body: { confirm: true } },
      ),
  };
}
