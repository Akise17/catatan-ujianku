# Google production website and verification
The static website lives in `docs/`. EN is the default; ID pages are in `docs/id/`. No server or build step is required. This change does not modify the Drive scope or OAuth configuration.

## Deploy
1. Review and merge the PR.
2. GitHub repository Settings → Pages → Deploy from a branch → main → /docs → Save. Enable HTTPS.
3. Check every public URL in a signed-out browser. Verify ownership of an eligible domain in Google Search Console. The proposed GitHub Pages URL is not proof of ownership or approval; if verification/acceptance fails, use an owned custom domain and update the extension policy link.
4. Owner must select a reliable private support/privacy contact (e.g. dedicated email), update both language versions and configure it in Google Auth Platform. GitHub Issues are public, not a private intake channel.

| Google Auth Platform → Branding | Proposed value after deployment |
| --- | --- |
| App name | Catatan Ujianku |
| Home page | https://akise17.github.io/catatan-ujianku/ |
| Privacy policy | https://akise17.github.io/catatan-ujianku/privacy.html |
| Terms of service | https://akise17.github.io/catatan-ujianku/terms.html |
| Authorized domain (subject to verification) | akise17.github.io |
| User support email / developer contact | Owner to confirm |

Other URLs: https://akise17.github.io/catatan-ujianku/support.html and https://akise17.github.io/catatan-ujianku/data-deletion.html.

## Scope justification (draft for owner review)
`https://www.googleapis.com/auth/drive` is a restricted scope. Catatan Ujianku documents authorized exam sessions, with optional local-only use. For Drive export, the user supplies an existing writable folder link. The extension checks folder metadata and write capability, finds/creates a participant subfolder, reserves file IDs, uploads finished JSON/CSV/WebM and verifies/resumes transfers. It does not require unrelated Drive content or a Google profile scope. API requests go directly to Google; no developer backend receives records. Tokens are temporary and not exported.

Google recommends the narrower non-sensitive `drive.file` scope with explicit user-authorized file/folder selection (e.g. Picker). Current arbitrary-folder URL flow uses the restricted scope. Google may reject the justification or request restricted-scope verification/security assessment. No exemption is established merely by having no backend. Migration requires separate implementation and testing, not just changing the console scope.

## Release gates
- [ ] Live HTTPS website accessible without login; all legal links work.
- [ ] Owner reviews policies, legal identity, private support contact and educational privacy requirements.
- [ ] Verify ownership in Search Console and configure branding/authorized domain.
- [ ] Configure production OAuth client and exact callback for actual distributed extension; enable Drive API and declare only requested scope.
- [ ] Record unedited reviewer demo with dummy identity: show consent, local-only option, Google OAuth scope, writable folder, start/finish, completed upload, token disconnect and deletion/revocation instructions. No real exam data or tokens.
- [ ] Test real OAuth/upload with an authorized test account and target build; see TESTING.md and DRIVE-RECORDING.md.
- [ ] Submit brand and scope verification. No Google Console changes/approval are performed by this PR.
- [ ] If publishing on Chrome Web Store, use the same policy URL, prominently disclose browsing activity, identity, optional video and sharing, and justify actual permissions.

Official sources:
- https://support.google.com/cloud/answer/15549049
- https://support.google.com/cloud/answer/13464321
- https://support.google.com/cloud/answer/13806988
- https://developers.google.com/terms/api-services-user-data-policy
- https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- https://developer.chrome.com/docs/webstore/program-policies/policies
