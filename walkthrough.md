# Security Summary

**Reviewed Files**: 9 (`server.ts`, `firestore.rules`, `src/App.tsx`, `src/lib/vaultApi.ts`, `src/lib/firebase.ts`, `src/types/vault.ts`, `src/components/ShiftSchedulePanel.tsx`, `src/components/EmployeeAbsencePanel.tsx`, `package.json`)
**Issues Resolved**: 3

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Privileged Sync Authorization | `server.ts` | 5386 | Any active staff account could invoke the full-collection disk sync/restore route, which accepts client-supplied records across admin-managed collections. | High | Fixed | Restricted the sync/restore route strictly to authenticated `admin` accounts and updated the client loader so standard `staff` accounts only read the vault overview without invoking sync/restore. |
| File & Image Path Confinement | `server.ts` | 4820 | File download and trolley/temperature image endpoints joined filenames against storage directories without enforcing an explicit resolved-prefix boundary check and `nosniff` header on every response. | Medium | Fixed | Added canonical `path.resolve` prefix boundary checks before reading or streaming files/images and enforced `X-Content-Type-Options: nosniff` alongside global security headers. |
| Image Upload Type Filtering | `server.ts` | 290 | Multer image upload filters accepted files when either extension OR MIME type matched image patterns (`\|\|`), allowing non-bitmap or `image/svg+xml` payloads containing embedded scripts. | Medium | Fixed | Tightened both image upload filters to require BOTH a raster image MIME type and a raster extension (`&&`) while explicitly blocking `image/svg+xml`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Identity & Session Verification | `server.ts` | Every protected API route verifies a Firebase ID token via `verifyFirebaseToken`, checks `email_verified`, confirms active employee membership on the allowlist, and binds actor identity from the verified token rather than client headers. |
| Database Access & Schema Rules | `firestore.rules` | Firestore rules enforce authenticated, verified, active-employee checks, strict role checks (`admin` vs `staff`), field-level type/length/enum validation (`hasOnly`), and owner/admin guards on mutations. |
| Cross-Site Scripting (XSS) | `src/App.tsx` | User-supplied employee names, folder names, reports, and shift codes are rendered through React JSX text bindings with zero raw HTML sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval`). |
| Secrets Management | `server.ts`, `src/lib/firebase.ts` | No private secrets, service account keys, or admin passwords are hardcoded in client code; public Firebase web config is scoped for browser use and `X-Powered-By` is disabled. |
| Formula / Spreadsheet Export | `server.ts` | Excel exports assign explicit cell values and format templates using `exceljs` with strict server-validated date, shift-code, and unit enums. |
| Dependency Security Audit | `package.json`, `bun.lock` | `bun audit` found 0 vulnerabilities in direct application routes and 5 low/moderate transitive advisories confined to build/lint/archive tooling and Firebase SDK gRPC transport (`@grpc/grpc-js`, `glob`, `minimatch`, `uuid`). |

## PoC Verification

### Privileged Sync/Restore Endpoint Restricted to Admins

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Role Guard on Administrative Sync Endpoint |
| Impact | High |
| Affected File | `server.ts:5386` |
| Test Scenario | `POST /api/vault/sync-restore` invoked without authentication or by a signed-in non-admin (`role: "staff"`) employee |

#### How It Was Fixed
Added an explicit `emp.role !== 'admin'` check inside `POST /api/vault/sync-restore` so only verified administrators can merge or recover vault collections, and updated `src/App.tsx` so non-admin users skip calling `syncRestoreVault`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request arrives at `POST /api/vault/sync-restore` (`server.ts:5386`) | Enters `requireAuthenticatedEmployee` |
| 2 | Missing or invalid Bearer token is rejected at `requireAuthenticatedEmployee` | Returns HTTP `401` immediately |
| 3 | Valid `staff` token passes authentication, then hits `if (emp.role !== 'admin')` (`server.ts:5386-5390`) | Returns HTTP `403` and aborts before reading request body or modifying `storage/vault-index.json` |

#### Conclusion
**Fix Verified** - Only verified administrator accounts can invoke disk vault sync/restore operations; unauthenticated and standard staff requests are rejected before any state mutation.

---

### Path Confinement on File Downloads and Report Images

#### Summary
| Field | Value |
|---|---|
| Issue Type | Path Traversal Guard & MIME Sniffing Prevention |
| Impact | Medium |
| Affected File | `server.ts:4820` |
| Test Scenario | `GET /api/vault/emergency-trolley/images/../../storage/vault-index.json` or traversal filename on image/file download routes |

#### How It Was Fixed
Resolved each target disk path with `path.resolve(...)` and enforced `resolvedPath.startsWith(baseDir + path.sep)` together with `path.basename` / filename regex validation and `X-Content-Type-Options: nosniff`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Traversal path arrives at image/file download handler | Enters filename/parameter handling |
| 2 | `path.basename` / regex (`^[a-zA-Z0-9._-]+$`) strips or rejects path separators | Rejects traversal segments (`400` / `404`) |
| 3 | Canonical `path.resolve` prefix check (`!diskPath.startsWith(baseDir + path.sep)`) evaluates before file I/O | Blocks any out-of-directory access with `403`/`404` and sets `nosniff` |

#### Conclusion
**Fix Verified** - Download and image endpoints are strictly confined to their designated storage directories and cannot serve files outside those folders.

---

### Raster-Only Image Upload Filter (Blocking Embedded Script Payloads)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Permissive Image Upload Validation |
| Impact | Medium |
| Affected File | `server.ts:290` |
| Test Scenario | Uploading `payload.svg` with `Content-Type: image/svg+xml` or spoofed extension/MIME combination |

#### How It Was Fixed
Changed both Multer image upload filters (`trolleyImageUpload` and `temperatureImageUpload`) to enforce `mime !== 'image/svg+xml' && mime.startsWith('image/') && ALLOWED_IMAGE_EXTS.has(ext)` (logical AND instead of OR).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Multipart upload with `image/svg+xml` or mismatched extension arrives at `fileFilter` | Enters upload filter check |
| 2 | Check tests `mime !== 'image/svg+xml'` and requires both valid MIME and allowed raster extension (`.jpg`, `.jpeg`, `.png`, `.webp`) | Rejects SVG and mismatched files with a `400` validation error before writing to disk |

#### Conclusion
**Fix Verified** - Only validated raster images are accepted by trolley and temperature monitoring upload endpoints, preventing SVG-based script execution risks.
