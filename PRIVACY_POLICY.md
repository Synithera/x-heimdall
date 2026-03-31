# Privacy Policy — X Heimdall

**Last updated:** March 31, 2026

## What X Heimdall Does

X Heimdall is a browser extension that helps you identify which accounts you follow on X (formerly Twitter) that do not follow you back. It can also unfollow those accounts on your behalf.

## Data Collection

X Heimdall collects the following data **only when you initiate a scan**:

- **Your following list**: usernames, display names, avatar URLs, follower/following counts, and verification status of accounts you follow
- **Relationship status**: whether each account follows you back

## Data Storage

- All data is stored **locally on your device** using Chrome's built-in extension storage (`chrome.storage.local`)
- **No data is sent to any external server**, third-party service, or analytics platform
- Data persists between browser sessions until you run a new scan (which replaces old data)

## Data Sharing

X Heimdall does **not** share, sell, or transmit your data to any third party. The extension communicates exclusively with X's own API endpoints (`x.com`) using your existing browser session.

## API Access

The extension uses X's internal web API — the same endpoints your browser uses when you visit x.com. It authenticates using your existing X session cookies. No separate API keys or OAuth tokens are required from you.

## Permissions

- **storage**: Save scan results locally on your device
- **tabs**: Check if an x.com tab is open before scanning
- **scripting**: Inject the scanning script into x.com pages
- **host_permissions (x.com)**: Make API requests to X on your behalf

## Data Deletion

To delete all stored data:
1. Right-click the X Heimdall extension icon
2. Select "Remove from Chrome"

Alternatively, clearing your browser's extension data will remove all stored scan results.

## Changes to This Policy

Any changes to this privacy policy will be included in extension updates.

## Contact

For questions or concerns, open an issue on the project's GitHub repository.
