import path from "node:path";

/**
 * Media storage backends, in order:
 *   1. S3_BUCKET          — AWS S3 / compatible (direct)
 *   2. MEDIA_SERVER_URL   — dedicated Homyz media service (local disk today, S3 later)
 *
 * The Next.js application never writes uploaded files to its own filesystem.
 * Uploads must reach one of the configured remote media backends or fail.
 *
 * Public kinds return a browser URL (`/uploads/{kind}/{file}` unless S3 is on).
 * Private documents stay behind their authenticated document APIs.
 */

export type PublicMediaKind =
  | "branding"
  | "homepage"
  | "listing-photos"
  | "guidebook-photos"
  | "cms-media"
  | "stamp-icons"
  | "avatars"
  | "reviews"
  | "travel-covers"
  | "travel-photos";

export type PrivateMediaKind =
  | "host-documents"
  | "message-attachments"
  | "dispute-evidence"
  | "moderation-evidence"
  | "support-case-evidence";

export type MediaKind = PublicMediaKind | PrivateMediaKind;

export const PUBLIC_KINDS = new Set<string>([
  "branding",
  "homepage",
  "listing-photos",
  "guidebook-photos",
  "cms-media",
  "stamp-icons",
  "avatars",
  "reviews",
  "travel-covers",
  "travel-photos",
]);
export const PRIVATE_KINDS = new Set<string>([
  "host-documents",
  "message-attachments",
  "dispute-evidence",
  "moderation-evidence",
  "support-case-evidence",
]);
export const ALL_KINDS = new Set<string>([...PUBLIC_KINDS, ...PRIVATE_KINDS]);

const SAFE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

let s3ClientPromise: Promise<import("@aws-sdk/client-s3").S3Client | null> | null =
  null;

export function isS3Enabled(): boolean {
  return Boolean(process.env.S3_BUCKET?.trim());
}

export function isMediaServerEnabled(): boolean {
  return Boolean(process.env.MEDIA_SERVER_URL?.trim());
}

function bucket(): string {
  const name = process.env.S3_BUCKET?.trim();
  if (!name) throw new Error("S3_BUCKET is not set");
  return name;
}

function region(): string {
  return (
    process.env.S3_REGION?.trim() ||
    process.env.AWS_REGION?.trim() ||
    "us-east-1"
  );
}

const YEAR = /^\d{4}$/;
const MONTH = /^(0[1-9]|1[0-2])$/;

function datePrefix(date = new Date()): string {
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${date.getUTCFullYear()}/${month}`;
}

/** New objects: `{kind}/2026/08/{file}`. */
function objectKey(kind: MediaKind, fileName: string): string {
  const safe = path.basename(fileName);
  return `${kind}/${datePrefix()}/${safe}`;
}

/**
 * Locate an existing object. `fileName` may be a bare name (older files)
 * or `YYYY/MM/{file}` from a dated upload.
 */
function resolveStoredKey(kind: MediaKind, fileName: string): string {
  const parts = fileName.replace(/^\/+/, "").replace(/\\/g, "/").split("/").filter(Boolean);
  if (parts.some((part) => part === "." || part === "..")) {
    throw new Error("Invalid media path.");
  }
  if (parts.length === 1 && SAFE_FILE.test(parts[0])) {
    return `${kind}/${parts[0]}`;
  }
  if (
    parts.length === 3 &&
    YEAR.test(parts[0]) &&
    MONTH.test(parts[1]) &&
    SAFE_FILE.test(parts[2])
  ) {
    return `${kind}/${parts[0]}/${parts[1]}/${parts[2]}`;
  }
  throw new Error("Invalid media path.");
}

function publicBaseUrl(): string {
  const explicit = process.env.S3_PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  return `https://${bucket()}.s3.${region()}.amazonaws.com`;
}

function mediaServerBase(): string {
  const base = process.env.MEDIA_SERVER_URL?.trim().replace(/\/$/, "");
  if (!base) throw new Error("MEDIA_SERVER_URL is not set");
  return base;
}

function mediaServerSecret(): string {
  const secret = process.env.MEDIA_SERVER_SECRET?.trim();
  if (!secret) throw new Error("MEDIA_SERVER_SECRET is not set");
  return secret;
}

/** Browser-facing origin, e.g. https://media.homyz.co — not the Docker-internal URL. */
function mediaPublicBaseUrl(): string {
  return process.env.MEDIA_PUBLIC_BASE_URL?.trim().replace(/\/$/, "") || "";
}

/**
 * Convert legacy media-server loopback URLs to the configured browser-facing
 * origin without changing the stored database value. Older staging records
 * were created with the media service's Docker/localhost URL.
 */
export function resolvePublicMediaUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const base = mediaPublicBaseUrl();
  if (!base) return url;
  try {
    const parsed = new URL(url, "http://localhost");
    const isLoopback = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
    if (isLoopback && parsed.pathname.startsWith("/uploads/")) return `${base}${parsed.pathname}`;
    if (url.startsWith("/uploads/")) return `${base}${url}`;
  } catch {
    return url;
  }
  return url;
}

/**
 * Maps logical media kinds to remote storage kinds when a legacy or remote
 * media service has not yet rolled out newly added kinds.
 */
function storageWireKind(kind: MediaKind): MediaKind {
  if (kind === "support-case-evidence") {
    return "dispute-evidence";
  }
  return kind;
}

function publicMediaUrl(key: string, fallback?: string | null): string {
  const base = mediaPublicBaseUrl();
  // If fallback is an internal Docker URL, replace with public base URL
  let url = fallback || `/uploads/${key}`;
  if (base && url.startsWith("http://127.0.0.1:4001")) {
    url = `${base}/uploads/${key}`;
  }
  if (base) return `${base}/uploads/${key}`;
  return url;
}

async function getS3(): Promise<import("@aws-sdk/client-s3").S3Client> {
  s3ClientPromise ??= (async () => {
    const { S3Client } = await import("@aws-sdk/client-s3");
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim();
    return new S3Client({
      region: region(),
      ...(accessKeyId && secretAccessKey
        ? { credentials: { accessKeyId, secretAccessKey } }
        : {}),
    });
  })();
  const client = await s3ClientPromise;
  if (!client) throw new Error("Failed to initialize S3 client");
  return client;
}

async function putS3(params: {
  key: string;
  body: Buffer;
  contentType: string;
  cacheControl?: string;
}): Promise<void> {
  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  const client = await getS3();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
      CacheControl: params.cacheControl ?? "public, max-age=31536000, immutable",
    }),
  );
}

async function getS3Object(key: string): Promise<Buffer> {
  const { GetObjectCommand } = await import("@aws-sdk/client-s3");
  const client = await getS3();
  const res = await client.send(
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
  );
  if (!res.Body) throw new Error("Empty S3 object body");
  return Buffer.from(await res.Body.transformToByteArray());
}

async function deleteS3Object(key: string): Promise<void> {
  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  const client = await getS3();
  await client.send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

async function mediaServerFetch(
  objectPath: string,
  init: RequestInit,
): Promise<Response> {
  return fetch(`${mediaServerBase()}${objectPath}`, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${mediaServerSecret()}`,
    },
  });
}

async function putMediaServer(params: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<{ publicUrl: string | null }> {
  const res = await mediaServerFetch(`/v1/objects/${params.key}`, {
    method: "PUT",
    headers: { "Content-Type": params.contentType },
    body: new Uint8Array(params.body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Media server upload failed (${res.status}): ${text || res.statusText}`);
  }
  const json = (await res.json().catch(() => null)) as { publicUrl?: string | null } | null;
  return { publicUrl: json?.publicUrl ?? null };
}

async function getMediaServer(key: string): Promise<Buffer> {
  const res = await mediaServerFetch(`/v1/objects/${key}`, { method: "GET" });
  if (res.status === 404) {
    throw Object.assign(new Error("Requested document file not found."), {
      code: "NOT_FOUND",
    });
  }
  if (!res.ok) {
    throw new Error(`Media server read failed (${res.status})`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function deleteMediaServer(key: string): Promise<void> {
  const res = await mediaServerFetch(`/v1/objects/${key}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Media server delete failed (${res.status})`);
  }
}

export type ParsedManagedMedia = {
  kind: MediaKind;
  fileName: string;
  visibility: "public" | "private";
};

function asKind(value: string): MediaKind | null {
  return ALL_KINDS.has(value) ? (value as MediaKind) : null;
}

/**
 * Parse a stored media URL (relative `/uploads/...`, S3/CDN, or private document API).
 * Returns null for Unsplash/OAuth avatars and any other unmanaged URL.
 */
export function parseManagedMediaUrl(url: string | null | undefined): ParsedManagedMedia | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const privateDoc = trimmed.match(
    /\/api\/v1\/host\/application\/documents\/file\/(?:(\d{4})\/(0[1-9]|1[0-2])\/)?([A-Za-z0-9][A-Za-z0-9._-]*)$/,
  );
  if (privateDoc) {
    const fileName = privateDoc[1] && privateDoc[2]
      ? `${privateDoc[1]}/${privateDoc[2]}/${privateDoc[3]}`
      : privateDoc[3];
    return { kind: "host-documents", fileName, visibility: "private" };
  }

  let pathname = trimmed;
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      pathname = new URL(trimmed).pathname;
    }
  } catch {
    return null;
  }

  const datedUploads = pathname.match(
    /^\/uploads\/([a-z0-9-]+)\/(\d{4})\/(0[1-9]|1[0-2])\/([A-Za-z0-9][A-Za-z0-9._-]*)$/,
  );
  if (datedUploads) {
    const kind = asKind(datedUploads[1]);
    if (!kind || !SAFE_FILE.test(datedUploads[4])) return null;
    return {
      kind,
      fileName: `${datedUploads[2]}/${datedUploads[3]}/${datedUploads[4]}`,
      visibility: PUBLIC_KINDS.has(kind) ? "public" : "private",
    };
  }

  const uploads = pathname.match(
    /^\/uploads\/([a-z0-9-]+)\/([A-Za-z0-9][A-Za-z0-9._-]*)$/,
  );
  if (uploads) {
    const kind = asKind(uploads[1]);
    if (!kind || !SAFE_FILE.test(uploads[2])) return null;
    return {
      kind,
      fileName: uploads[2],
      visibility: PUBLIC_KINDS.has(kind) ? "public" : "private",
    };
  }

  const datedObject = pathname.match(
    /^\/([a-z0-9-]+)\/(\d{4})\/(0[1-9]|1[0-2])\/([A-Za-z0-9][A-Za-z0-9._-]*)$/,
  );
  if (datedObject) {
    const kind = asKind(datedObject[1]);
    if (!kind || !SAFE_FILE.test(datedObject[4])) return null;
    return {
      kind,
      fileName: `${datedObject[2]}/${datedObject[3]}/${datedObject[4]}`,
      visibility: PUBLIC_KINDS.has(kind) ? "public" : "private",
    };
  }

  const objectPath = pathname.match(
    /^\/([a-z0-9-]+)\/([A-Za-z0-9][A-Za-z0-9._-]*)$/,
  );
  if (objectPath) {
    const kind = asKind(objectPath[1]);
    if (!kind || !SAFE_FILE.test(objectPath[2])) return null;
    return {
      kind,
      fileName: objectPath[2],
      visibility: PUBLIC_KINDS.has(kind) ? "public" : "private",
    };
  }

  return null;
}

async function writeObject(options: {
  kind: MediaKind;
  fileName: string;
  body: Buffer;
  contentType: string;
  cacheControl?: string;
}): Promise<{ url: string; fileName: string; key: string }> {
  const fileName = path.basename(options.fileName);
  const wireKind = storageWireKind(options.kind);
  const key = objectKey(wireKind, fileName);

  if (isS3Enabled()) {
    await putS3({
      key,
      body: options.body,
      contentType: options.contentType,
      cacheControl: options.cacheControl,
    });
    return { url: `${publicBaseUrl()}/${key}`, fileName, key };
  }

  if (isMediaServerEnabled()) {
    try {
      const saved = await putMediaServer({
        key,
        body: options.body,
        contentType: options.contentType,
      });
      return {
        url: publicMediaUrl(key, saved.publicUrl),
        fileName,
        key,
      };
    } catch (err) {
      // Older deployed media services may not yet recognise the newer
      // branding/homepage namespaces. Keep uploads functional during a rolling
      // deployment by falling back to the long-established CMS public bucket.
      if (
        (options.kind === "branding" || options.kind === "homepage") &&
        err instanceof Error &&
        err.message.includes("(404)")
      ) {
        const compatibilityKey = objectKey("cms-media", fileName);
        const saved = await putMediaServer({
          key: compatibilityKey,
          body: options.body,
          contentType: options.contentType,
        });
        return {
          url: publicMediaUrl(compatibilityKey, saved.publicUrl),
          fileName,
          key: compatibilityKey,
        };
      }
      if (wireKind !== options.kind) {
        const originalKey = objectKey(options.kind, fileName);
        const saved = await putMediaServer({
          key: originalKey,
          body: options.body,
          contentType: options.contentType,
        });
        return {
          url: publicMediaUrl(originalKey, saved.publicUrl),
          fileName,
          key: originalKey,
        };
      }
      throw err;
    }
  }

  throw new Error(
    "No media storage backend is configured. Set MEDIA_SERVER_URL and MEDIA_SERVER_SECRET.",
  );
}

async function removeObject(kind: MediaKind, fileName: string): Promise<void> {
  const wireKind = storageWireKind(kind);
  const key = resolveStoredKey(wireKind, fileName);

  if (isS3Enabled()) {
    await deleteS3Object(key);
    return;
  }
  if (isMediaServerEnabled()) {
    await deleteMediaServer(key);
    return;
  }

  throw new Error(
    "No media storage backend is configured. Set MEDIA_SERVER_URL and MEDIA_SERVER_SECRET.",
  );
}

/**
 * Store a publicly viewable image. Returns the URL to persist on the listing.
 */
export async function savePublicMedia(options: {
  kind: PublicMediaKind;
  fileName: string;
  body: Buffer;
  contentType: string;
}): Promise<{ url: string; fileName: string }> {
  return writeObject(options);
}

/**
 * Store a private document. Callers must serve it through an authenticated
 * route instead of exposing its storage key under `/uploads`.
 */
export async function savePrivateMedia(options: {
  kind: PrivateMediaKind;
  fileName: string;
  body: Buffer;
  contentType: string;
}): Promise<{ fileName: string; storagePath: string }> {
  const saved = await writeObject({
    ...options,
    cacheControl: "private, max-age=0, no-store",
  });
  const slashIdx = saved.key.indexOf("/");
  const storagePath = slashIdx !== -1 ? saved.key.slice(slashIdx + 1) : saved.key;
  return { fileName: saved.fileName, storagePath };
}

export async function readPrivateMedia(
  kind: PrivateMediaKind,
  fileName: string,
): Promise<Buffer> {
  const wireKind = storageWireKind(kind);
  const key = resolveStoredKey(wireKind, fileName);

  if (isS3Enabled()) {
    try {
      return await getS3Object(key);
    } catch {
      if (wireKind !== kind) {
        try {
          return await getS3Object(resolveStoredKey(kind, fileName));
        } catch {
          // fall through
        }
      }
      throw Object.assign(new Error("Requested document file not found."), {
        code: "NOT_FOUND",
      });
    }
  }

  if (isMediaServerEnabled()) {
    try {
      return await getMediaServer(key);
    } catch (err) {
      if (wireKind !== kind) {
        try {
          return await getMediaServer(resolveStoredKey(kind, fileName));
        } catch {
          throw err;
        }
      }
      throw err;
    }
  }

  throw new Error(
    "No media storage backend is configured. Set MEDIA_SERVER_URL and MEDIA_SERVER_SECRET.",
  );
}

export async function deletePublicMedia(options: {
  kind: PublicMediaKind;
  fileName: string;
}): Promise<void> {
  await removeObject(options.kind, options.fileName);
}

export async function deletePrivateMedia(options: {
  kind: PrivateMediaKind;
  fileName: string;
}): Promise<void> {
  const wireKind = storageWireKind(options.kind);
  await removeObject(wireKind, options.fileName).catch(() => undefined);
  if (wireKind !== options.kind) {
    await removeObject(options.kind, options.fileName).catch(() => undefined);
  }
}

/** Best-effort delete for a stored URL. Unmanaged URLs are ignored. */
export async function deleteManagedMediaUrl(url: string | null | undefined): Promise<void> {
  const parsed = parseManagedMediaUrl(url);
  if (!parsed) return;
  try {
    await removeObject(parsed.kind, parsed.fileName);
  } catch (err) {
    console.warn("[storage] failed to delete media", url, err);
  }
}

export async function deleteManagedMediaUrls(urls: Array<string | null | undefined>): Promise<void> {
  const unique = [...new Set(urls.filter((url): url is string => Boolean(url)))];
  await Promise.all(unique.map((url) => deleteManagedMediaUrl(url)));
}

export async function readPublicMediaFile(
  kind: PublicMediaKind,
  fileName: string,
): Promise<{ body: Buffer; contentType: string } | null> {
  let key: string;
  try {
    key = resolveStoredKey(kind, fileName);
  } catch {
    return null;
  }
  if (!PUBLIC_KINDS.has(kind)) return null;
  const safe = path.basename(fileName);

  try {
    if (isS3Enabled()) {
      const body = await getS3Object(key);
      return { body, contentType: contentTypeFromName(safe) };
    }
    if (isMediaServerEnabled()) {
      const res = await fetch(`${mediaServerBase()}/uploads/${key}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Media server public read failed (${res.status})`);
      return {
        body: Buffer.from(await res.arrayBuffer()),
        contentType: res.headers.get("content-type") || contentTypeFromName(safe),
      };
    }
    throw new Error(
      "No media storage backend is configured. Set MEDIA_SERVER_URL and MEDIA_SERVER_SECRET.",
    );
  } catch (err) {
    const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
    if (code === "ENOENT" || code === "NOT_FOUND") return null;
    throw err;
  }
}

function contentTypeFromName(fileName: string): string {
  switch (path.extname(fileName).toLowerCase()) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".avif":
      return "image/avif";
    case ".svg":
      return "image/svg+xml";
    default:
      return "application/octet-stream";
  }
}
