# Security Specification — ArsipPegawai

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unmapped path under `/databases/{database}/documents` is unconditionally denied (`allow read, write: if false`).
2. **Verified Email Requirement**: No read or write is permitted unless `request.auth != null && request.auth.token.email_verified == true`.
3. **Employee Allowlist Enforcement**: Company documents (`folders`, `files`, `downloadLogs`) are accessible ONLY to users whose normalized email exists in `/employees/{emailKey}` with `status == 'active'`, or who are verified admins (`isAdmin()`).
4. **No Self-Assigned Roles**: Regular users cannot create/modify `/employees/{employeeId}` or `/admins/{userId}` to elevate their own `role` or `status`.
5. **PII Isolation**: User private profiles live under `/users/{userId}/private/profile` and can only be read by the matching `request.auth.uid` or an admin.
6. **Parent Reference Integrity**: Creating a file in `/files/{fileId}` requires the parent `/folders/{folderId}` to exist. Creating a `/downloadLogs/{logId}` requires the referenced `/files/{fileId}` to exist.
7. **Temporal & Ownership Immutability**: `createdAt`, `uploadedByUid`, `createdByUid`, `addedByUid`, and `userId` cannot be spoofed at creation (`request.time` / `request.auth.uid`) and cannot be mutated during updates.
8. **Terminal State Locking**: Archived files (`status == 'archived'`) cannot be modified by non-admins.
9. **Query Enforcer (No `get()`/`exists()` in `allow list`)**: `allow list` rules evaluate strictly against `request.auth.token` or `resource.data`, preventing cost-explosion attacks and unauthorized scraping.
10. **Registration Queue Isolation (`/accessRequests`)**: Verified Google users may create and update only their own `pending` request keyed by `emailKey()`; only admins can transition status to `approved` or `rejected` or list all incoming requests.
11. **Temperature Monitoring Reports (`/temperatureMonitoringReports`)**: Active employees may submit reports referencing an existing folder; only admins may edit or delete entries.
12. **Admin-Only Employee Absence Reports (`/employeeAbsenceReports`)**: Only verified admins (`isAdmin()`) may create, update, or delete employee absence entries; non-admin active employees are strictly read-only.
13. **Master Employee Name Directory (`/masterEmployees`)**: Only verified admins (`isAdmin()`) may create, update (`name`, `order`, `workSchedule`), or delete master employee entries; active employees may read individual records.
14. **ATK / Supply Request Reports (`/atkRequests`)**: Active employees may submit request forms referencing an existing folder with strictly validated item slots (3.1–3.9) and allowed units (`PAK`, `PCS`, `ROLL`, `RIM`); only admins may edit or delete entries.
15. **Master ATK Item Catalog (`/masterAtkItems`)**: Only verified admins (`isAdmin()`) may create, edit (`name`, `defaultUnit`, `note`, `stockQty`), or delete master ATK catalog items; active employees (`isActiveEmployee()`) may read individual records (`get()`) and only decrement non-negative integer `stockQty` during supply requests with immutable `createdByUid`/`createdAt`.
16. **Employee Completeness File Linking (`/files/{fileId}.masterEmployeeId`)**: Optional `masterEmployeeId` may be set during upload by an active employee and updated/cleared only by verified admins (`isAdmin()`).
17. **Admin File Attachment Replacement (`/files/{fileId}`)**: Verified admins (`isAdmin()`) may replace a file's physical attachment metadata (`originalName`, `mimeType`, `sizeBytes`, `storageName`) while `uploadedByUid` and `createdAt` remain strictly immutable; non-admin active employees can only increment `downloadCount` on `active` files.
18. **Folder Activity Audit Logs (`/auditLogs/{logId}`)**: Active employees (`isActiveEmployee()`) may append immutable activity logs (`create`, `download`, `update`, `delete`) bound strictly to `userId == request.auth.uid` and `createdAt == request.time`; updates and deletes are unconditionally denied (`allow update, delete: if false`), and reads/lists are restricted to admins or the log author.
19. **Monthly Shift Schedules (`/shiftSchedules/{scheduleId}`)**: Only verified admins (`isAdmin()`) may create, update, or delete monthly shift schedule rows (`monthYm`, `depoUnit`, `employeeName`, `order`, bounded `days` array of 28–31 allowed codes `['', 'P', 'S', 'M', 'OF', 'L', 'C', 'SK', 'MID', 'CB']`); active employees may read individual documents via `get()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Spoof**: `{ email_verified: false, email: "farmasibayuasih@gmail.com" }` attempting to read `/employees` -> `PERMISSION_DENIED`.
2. **Self-Promotion to Employee**: Non-employee user writing `{ email: "outsider@gmail.com", role: "staff", status: "active" }` to `/employees/outsider_gmail_com` -> `PERMISSION_DENIED`.
3. **Self-Promotion to Admin**: Staff employee writing `{ uid: "<staffUid>", email: "staff@company.com" }` to `/admins/<staffUid>` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on File Create**: Active employee creating `/files/file_1` with extra ghost key `isVerified: true` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on File Create**: Active employee creating `/files/file_1` with `uploadedByUid: "<otherUid>"` -> `PERMISSION_DENIED`.
6. **Client Timestamp Forgery**: Active employee creating `/folders/f_1` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
7. **Orphan File Creation**: Active employee creating `/files/file_1` referencing nonexistent `folderId: "missing_folder"` -> `PERMISSION_DENIED`.
8. **ID Poisoning Attack**: Writing document at `/files/../../etc/passwd` or 1.5KB junk ID -> `PERMISSION_DENIED`.
9. **PII Blanket Read**: Authenticated staff employee trying `get()` on `/users/<otherUid>/private/profile` -> `PERMISSION_DENIED`.
10. **Archived File Tampering**: Non-admin attempting to update `name` or `downloadCount` on `/files/file_1` when `status == 'archived'` -> `PERMISSION_DENIED`.
11. **Download Log Forgery**: Staff employee creating `/downloadLogs/log_1` with `userId: "<otherUid>"` or deleting an existing log -> `PERMISSION_DENIED`.
12. **Blanket List Scraping**: Unapproved authenticated user attempting `list` on `/files` or `/employees` -> `PERMISSION_DENIED`.
