# Reporting a vulnerability in Vessel

Please report suspected vulnerabilities privately. Keep technical details out of public issues, discussions and pull requests.

Open [Vessel’s Security tab](https://github.com/handotdev/vessel.js/security) and choose **Report a vulnerability**. If that option is unavailable, contact a maintainer privately. If you need a private contact, [ask for one](https://github.com/handotdev/vessel.js/issues/new?title=Request%20for%20a%20private%20security%20contact). Include only the contact request in that issue.

## What to include in the private report

- What you expected, what happened and who could be affected.
- The affected package and version. In a Vessel app, run `npx vessel --version` from the project directory.
- A minimal reproduction using synthetic data and steps to run it.
- Your operating system, CPU architecture and Node.js version, when relevant.
- Whether you used the dev server, a regular production build, a static export or a standalone executable. For server issues, include the HTTP listener (Blood or Node.js) and any reverse proxy involved.

Remove credentials, cookies, authorization headers and personal data from examples, logs and screenshots.

Vessel is in alpha. The [changelog](https://vesseljs.com/changelog) lists current and previous releases. If you observed the issue on an older version, please include that version even if you cannot test the latest release.

For bugs without security implications, use [GitHub Issues](https://github.com/handotdev/vessel.js/issues/new).
