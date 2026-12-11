# Install Mordecai in your Microsoft 365

This guide puts your own copy of Mordecai into your organization's Microsoft 365, so you and the
other managers you share it with can open it. It takes about 30 minutes the first time. You type a
handful of commands; each step says exactly what to type.

Mordecai runs on Microsoft's **Copilot Managed Runtime** (in preview, and formerly called Managed
Apps). Microsoft hosts the app; Mordecai has no server or database of its own. Each manager's data
stays in their own OneDrive.

## Before you start

**Ask your IT admin to confirm these three things, and the optional fourth.** You can't change them
yourself. (Gestalt, the optional companion agent, needs a fifth thing, and only if your organization
has its own; see [Optional extras](#optional-extras).)

1. **Copilot Managed Runtime is available to your organization.** In an eligible commercial tenant it
   is on already, and IT has nothing to turn on; a tenant that isn't eligible asks IT whether it is
   available. What IT checks: if you leave the environment ID empty (item 3), that environment routing
   gives you a developer environment of your own (an Everyone rule, or a group that includes you), or
   that IT gives you an environment ID; for a shared environment IT supplies, that "Allow app creation
   with the Copilot Managed Runtime command line interface (CLI)" is on for it (Copilot > Settings >
   Managed apps), or that you are an admin of it.
2. **Your data policy allows these six Microsoft connectors** for Copilot Managed Runtime apps:
   OneDrive for Business, Excel Online (Business), Microsoft Forms, Office 365 Outlook, SharePoint
   and Office 365 Users. All six are on Microsoft's default allowed list. If one is blocked, Mordecai
   shows a one-line "blocked by your organization's policy" banner that names it. A data policy
   can also block single actions of a connector it allows, such as sending email from Office 365
   Outlook; setup then finishes and names each one in the black window (the Terminal window on a Mac) and in its last message.
   Setup's own "Skipped N of M actions due to your organization's connector policy" line in the
   black or Terminal window is normal when the skipped actions are ones Mordecai doesn't use.
3. **Which environment to use.** Leave this out to use your own developer environment; that needs
   environment routing to match you, and IT may give you an environment ID instead. You need the
   environment's ID only if IT wants the app somewhere else.
4. **Optional: Mordecai may check GitHub for a new version.** Ask IT to add `https://api.github.com`
   to the allowed `connect-src` addresses in the content security policy for Copilot Managed Runtime
   apps in your environment (Microsoft 365 admin center: **Apps** > **Settings** > **Environment
   groups**, then the group's **Content security policy** rule). Mordecai then looks for a newer
   release at most once a day and, when there is one, shows a line at the top of the app that says so.
   Without it Mordecai works the same, but can't show that "new version" line; the weekly check on
   your computer still tells you (see [Updating](#updating-to-a-newer-version)). By default the policy
   lets an app reach only its own address: see Microsoft's
   [Configure Content Security Policy for Microsoft Copilot Managed Runtime apps](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/content-security-policy).

**Where the Mordecai folder lives.** It must be on the computer's own disk, not a network share, and
its path must have no `&`, `^` or `;`.

**For your IT admin: setup signs in twice.** Once for Microsoft's setup tool, and once more when Git
uploads the app's code to Microsoft, through Git Credential Manager. That second sign-in is to the
Microsoft application **Power Platform CLI - pac**, and Conditional Access applies to it too: a policy
that blocks it stops setup at the upload with an `AADSTS` code (such as `AADSTS53003`), which the
sign-in logs show under that application. A Conditional Access policy that needs a compliant or joined
device covers the first sign-in too, which happens in the computer's default browser: Microsoft Edge
signed in to the work profile passes it, and so does Chrome with the Microsoft Single Sign On
extension. A browser that doesn't pass it shows a Microsoft page such as "You can't get there from
here"; when a sign-in hasn't come back to setup after 10 minutes, setup ends it and says what to do.

**For your IT admin: networks that check secure connections.** npm and Microsoft's setup tool run on
Node.js, which by default trusts only its own list of certificates, not the computer's. If an npm
download, or a sign-in, registering or other call of Microsoft's setup tool, fails because Node.js
doesn't trust the certificate the network showed (a company network that checks secure connections
signs each one with its own certificate), setup says so in one line and tries once more with
Node.js's `--use-system-ca` option in `NODE_OPTIONS`, so Node.js trusts the certificates the
computer already trusts, as the browser does. It keeps that option for the rest of that run only,
and only after such a failure. Nothing on the computer changes: no setting, no
certificate store, no `npm config`. Setup never turns certificate checking off. If the second try
fails too, give Node.js your company's root certificate with the `NODE_EXTRA_CA_CERTS` setting.
On Windows, the one-file installer (Get-Mordecai.cmd, which the **Update Mordecai** icon also runs)
and setup's own Node.js download use Windows' own curl, which refuses a certificate whose list of
withdrawn certificates it can't reach. When a download fails on the certificate (curl's exit code 35
or 60), setup says so in one line and tries that download once more with curl's
`--ssl-revoke-best-effort` option, which accepts such a certificate, as the browser does, and still
refuses a withdrawn one. Only that one second try uses it, and never `--ssl-no-revoke` or `-k`.

**For your IT admin: networks that need a proxy.** Setup connects the way it always has first. Only
after a connection fails does it read the per-user proxy in Windows' internet settings (on a Mac, the
network settings) and try once more through it. For the rest of that run it uses that proxy through
curl's `-x` option and the `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY` and `NODE_USE_ENV_PROXY`
variables, with loopback (`localhost`, `127.0.0.1`, `::1`) and the computer's own list of addresses
to leave out of the proxy going direct. Nothing is saved and no setting changes: not the internet
settings, the WinHTTP proxy, `npm config`, Git's settings, or any variable outside that run. Setup
can't read a proxy script or automatic detection, can't sign in to a proxy, and doesn't read a proxy
that policy sets for the whole computer or the WinHTTP proxy. In those cases, set `HTTPS_PROXY` for
the Manager's account and let the proxy pass setup's addresses without a sign-in. Put only the
proxy's address in HTTPS_PROXY, never a user name or password.

**You need:**

- A Microsoft 365 **work or school** account. A personal Microsoft account won't work.
- A 64-bit Windows computer, or a Mac.
- On a Mac: Git Credential Manager, the program Git signs in to Microsoft with. If your Mac doesn't
  have it, setup offers to download it into the setup folder (this needs macOS 14 or newer), or you
  can install it yourself.

## The quickest way

**Windows:** download [Get-Mordecai.cmd](https://github.com/parthalon025/mordecai/releases/download/installer/Get-Mordecai.cmd)
and double-click it. If your browser asks whether to keep the file, choose **Keep**. If Windows says
"Windows protected your PC", click **More info**, then **Run anyway**. If Windows instead says
"Smart App Control blocked a file that may be unsafe" and shows no **Run anyway** button, right-click
the file, choose **Properties**, tick **Unblock**, click **OK**, and double-click it again. Leave
Smart App Control as it is. (No **Unblock** box? See [If something goes wrong](#if-something-goes-wrong).)

**Mac:** open **Terminal** (press Command-Space, type *Terminal*, press Return), paste this line and
press Return. If the line can't download Mordecai, it stops with "Setup stopped: couldn't download
Mordecai's setup program" and the Terminal asks nothing more (see
[If something goes wrong](#if-something-goes-wrong)):

```bash
for u in https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.sh https://github.com/parthalon025/mordecai/releases/download/installer/get-mordecai.sh; do s="$(curl -fsSL "$u")" || s=""; case "$s" in '#!'*) break;; esac; done; case "$s" in '#!'*) /bin/bash -c "$s";; *) echo "Setup stopped: couldn't download Mordecai's setup program. Check that this Mac is online and try again. If it is, your company network may be blocking GitHub, or this Mac may need a proxy: ask your IT admin (the curl line above, if there is one, names the address). Or download Mordecai.zip in your browser from https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip and do what INSTALL.md says for this message (under If something goes wrong)."; (exit 1);; esac
```

Either one downloads the newest Mordecai release into a **Mordecai** folder in your user folder,
then starts the installer, which asks its questions in pop-up windows (see the table below). When
setup pauses or stops with a problem you can fix, the Terminal window and the pop-up window say how to
start again in the way you started: paste the line again, or double-click Update Mordecai. At the
end, it can also set up an **Update Mordecai** icon and a weekly check for new versions (see
[Updating](#updating-to-a-newer-version)), and it puts an **Uninstall Mordecai** icon next to
Update Mordecai (see [Uninstalling](#uninstalling-mordecai)).

On Windows, when setup stops and the window or pop-up says to run it again, it names the way you started. After
Get-Mordecai it says to double-click Get-Mordecai again (and Update Mordecai too, once Mordecai is installed),
or Install-Mordecai in your Mordecai folder, with the folder's path. Any of the files it names continues where
setup stopped.

## The easy way: double-click the installer

1. Download [Mordecai.zip](https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip).
   The link always gets the newest release.
2. Unzip it into your user folder: on Windows `C:\Users\<you>` (your own user name in place of
   `<you>`), on a Mac the folder with your name under Users. That makes a folder named for the
   version, such as `Mordecai-1.13.0`. Keep it: it is your app folder, and you update from it.
   Installing from a second unzipped folder makes a second app, with a new link, so setup asks
   first and says how to update the app you already published.

   Not Documents: on a work computer it is usually kept inside a "OneDrive - your organization"
   folder, and the same goes for Desktop. Three things go wrong in a folder like that. OneDrive (or
   iCloud on a Mac) syncs the tens of thousands of files a build makes, which is slow and can lock
   them. A network share can't run setup. And an `&`, `^` or `;` anywhere in the folder's path, which
   a OneDrive folder's name often has, stops the build. [The quickest way](#the-quickest-way)
   already puts Mordecai in your user folder.
3. In that folder, double-click the installer for your computer:
   - **Windows:** `Install-Mordecai.cmd`. If Windows says "Windows protected your PC", click
     **More info**, then **Run anyway**. If Windows instead says "Smart App Control blocked a file
     that may be unsafe" and shows no **Run anyway** button: delete the unzipped folder, right-click
     **Mordecai.zip**, choose **Properties**, tick **Unblock**, click **OK**, then **Extract All**
     again and double-click Install-Mordecai.cmd in the new folder. Unblocking only
     Install-Mordecai.cmd isn't enough: every other file in the folder carries the same mark.
   - **Mac:** `Install-Mordecai.command`. If your Mac says it can't verify the file, open
     **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. Or open
     **Terminal**, type `bash ` (with a space), drag the file into the window and press Return.
4. Answer the questions in the windows that pop up:

   | It asks | What to answer |
   |---|---|
   | Install Git or Node.js? (only if they're missing) | Click **Install** (Windows), then start the installer again. On Windows, if a box then asks for an administrator's name and password and you don't have them, click **No**: setup then offers another way. On a Mac, Git comes with Apple's command line tools: a Mac without Git needs them, and setup asks Apple to install them (click **Install** in Apple's window, then start the installer again). Node.js on a Mac is the next row |
   | Mordecai needs Node.js, version 24 or newer. (Mac, only when the Mac has no Node.js 24 or newer) | Choose **Download Node.js for Mordecai only** (the first choice). Setup downloads Node.js from nodejs.org into its setup folder, checks it against the checksum nodejs.org published, and uses it for Mordecai only. It needs no administrator and changes nothing else on the Mac. Or choose **Open the download page**, download the LTS version for Mac and install it, then start the installer again: that installer asks for an administrator's name and password. **Cancel** ends setup and changes nothing |
   | Download Node.js now? (Windows, only when Windows couldn't install it) | Click **Download** (in the black window, press **Y**). Setup downloads Node.js from nodejs.org into its own setup folder, checks it against the checksum nodejs.org published, and uses it for Mordecai only. It needs no administrator and changes nothing else on the computer. **Cancel** (**N**) cancels |
   | Download Git Credential Manager? (Mac, only when the Mac doesn't have it) | Click **Download**. Setup downloads Git Credential Manager from its makers' release page on GitHub into its setup folder, checks it against the checksum GitHub lists for it, which Mordecai keeps in its downloads list, and uses it for Mordecai setup only. It needs no administrator password and changes none of your Git settings. **Cancel** stops setup and says how to install it yourself |
   | Sign in | Your work or school account, in the browser that opens |
   | What should the app be called? | Keep **Mordecai**, or type another name |
   | Did IT give you an environment ID? | Paste it if they did; otherwise leave it empty |
   | Which connection to use, for each of the 6 services (in the black or Terminal window) | Choose a new connection with the arrow keys and Enter, and sign in if a browser opens |
   | Sign in once more, in a small window named **Git Credential Manager** (when setup uploads your copy) | Choose **Sign in with your browser** and sign in with the same account as at the start. Leave the small window open until the browser says the sign-in worked |
   | Who else should be able to open it? | Just you, specific people by email, or anyone in your organization with the link |
   | Check for new versions each week? | **Check weekly** to be asked when there's a new version (see [Updating](#updating-to-a-newer-version)) |

5. At the end, the installer copies Mordecai's link for you and offers to open it. Then go to
   [Step 7](#step-7-first-time-in-the-app-the-company-file) for the company file.

If something stops it, the window says what went wrong, and when Microsoft's setup tool refused
something it adds what the tool said (see [If something goes wrong](#if-something-goes-wrong)). Fix
that and double-click the installer again: it skips the steps that are already done. Running it
again later is also how you publish a newer version (see [Updating](#updating-to-a-newer-version)).

**If your organization blocks PowerShell, or lets it run only signed scripts.** Some work computers
don't let PowerShell run at all. Others let it run only signed scripts, or only signed ones among the
files you download, and Mordecai's scripts aren't signed. The Windows installers notice either and
set Mordecai up without PowerShell: they download with Windows' own tools, and the setup runs on
Node.js in the black window. Where PowerShell runs but won't run Mordecai's setup script, the window
first says so in one line. The questions are the same, but you type the answers there instead of in
pop-up windows. The **Update Mordecai** icon works the same way. Only the weekly check isn't set up,
because it needs PowerShell scripts: update with the icon instead.

**For your IT admin.** On Windows, setup runs on Node.js wherever PowerShell won't run Mordecai's
scripts, for example where Group Policy lets it run only signed ones. To find out, it asks PowerShell
to run a small script that sits beside the setup script, the same way it would run the setup script,
and takes the Node.js route when PowerShell refuses it. Setup never removes the downloaded mark from a
file and never hands a script's text to PowerShell as a command, so it doesn't work around your policy.

**For your IT admin: the Node.js download.** On either Windows route, when Windows can't install
Node.js (the computer has no winget, or the Manager has no administrator to approve it), setup
offers to download Node.js itself. It downloads the official ZIP from `https://nodejs.org/dist/`
with Windows' own curl, at the version and SHA-256 checksum the release pins in `downloads.txt`,
checks it against that SHA-256 checksum (with Windows' certutil, or PowerShell's Get-FileHash)
before it unpacks anything, and unpacks it into its setup folder,
`%OSDRIVE%\Users\*\AppData\Local\MordecaiSetup\*`. That copy is first on PATH for that one run:
nothing is installed for the computer, no saved setting changes, and the Uninstall icon removes it.
To allow it, let `https://nodejs.org/dist/` through your proxy and let programs run from the setup
folder (an AppLocker or App Control rule for that path), or install Node.js 24 or newer yourself.
Git must already be installed ([Step 1](#step-1-install-the-tools)): setup downloads only Node.js.

On a Mac with no Node.js 24 or newer, setup asks, then downloads the official `.tar.gz` for the Mac's chip
from `https://nodejs.org/dist/` with the Mac's own curl (no redirect is followed, and the call reads no curl
settings file and no certificate setting), at the version and SHA-256 checksum the release pins in
`downloads.txt`. It checks the download before it unpacks anything, unpacks it into its setup folder
(`~/.mordecai-setup/node`), and runs it from there: that copy is first on PATH for each setup run, nothing is
installed for the Mac, no saved setting or profile file changes, and the Uninstall icon removes it. To allow
it, let `https://nodejs.org/dist/` through your proxy and let programs run from that folder, or install
Node.js 24 or newer yourself (an LTS version). Node.js 24 needs a recent macOS (see Node.js's own list of
supported platforms); on an older Mac, setup stops and asks you to install Node.js 24 or newer. A company
network that checks secure connections can make the download stop: see "Couldn't download Node.js from
nodejs.org" in [If something goes wrong](#if-something-goes-wrong). A Mac with no Git also needs Apple's
command line tools; Apple's own window installs them.

On a Mac without Git Credential Manager, setup asks, then downloads Git Credential Manager's `.tar.gz`
from its GitHub release (`https://github.com/git-ecosystem/git-credential-manager/releases/`, which
redirects once to `release-assets.githubusercontent.com`) with the Mac's own curl, at the version and
SHA-256 checksum the release pins in `downloads.txt`. It checks the download before it unpacks
anything, unpacks it into its setup folder (`~/.mordecai-setup/gcm`), and runs it from there for
setup's own Git calls only: it changes no Git setting and installs nothing for the Mac, and the
Uninstall icon removes it. To allow it, let both addresses through your proxy, or install Git
Credential Manager yourself (it needs macOS 14 or newer).

**For your IT admin: where AppLocker blocks scripts and programs.** With AppLocker script rules
enforced, a Manager's double-click (as a standard user, not an administrator) on a downloaded or unzipped
`.cmd` file stops before any Mordecai line runs: the black window flashes and closes, or says "This program is blocked by group policy".
Mordecai's files are not signed, so a publisher rule cannot match them and path rules fit. The places
below are writable by the user, so a path rule on one lets anything placed there run: allow only what
you accept. AppLocker reads its own path variables, not environment variables such as
`%USERPROFILE%`, so each place is written the way AppLocker takes it. If your organization keeps user
folders somewhere other than `%OSDRIVE%\Users`, use their real location. Git must already be
installed ([Step 1](#step-1-install-the-tools)). Node.js too, unless place 3 is allowed: setup can
then put its own copy there. Only AppLocker's script rules block `.cmd` files; App Control for
Business does not control what `cmd.exe` runs, so it is not named as a cause. This paragraph is the
one place this list is kept. The places, each with its rule collections:
1. One-file way, Script rule only: `%OSDRIVE%\Users\*\Downloads\Get-Mordecai*.cmd` (the folder the file
   was saved to). The getter starts no program from there, so it needs no Executable rule.
2. The app folder, Script and Executable rules: `%OSDRIVE%\Users\*\Mordecai\*` for the one-file way;
   for the ZIP way, the folder Mordecai was unzipped into. It holds the installer scripts and the
   programs npm installs there and the build runs.
3. The setup folder, Script and Executable rules: `%OSDRIVE%\Users\*\AppData\Local\MordecaiSetup\*`.
   It holds Microsoft's setup tool and its programs, setup's own Node.js when winget can't install
   it, the **Update Mordecai** and **Uninstall Mordecai** files and the weekly check.
4. Script rule only: `%OSDRIVE%\Users\*\AppData\Local\Temp\mordecai-*.cmd`, the copies of the getter and
   the uninstaller that the getters and the icons run.
5. Script rule only, for the route without PowerShell, which a PC with AppLocker script rules always
   takes: the two icon files `Update Mordecai.cmd` and `Uninstall Mordecai.cmd`, written to the Desktop
   (wherever Windows keeps it, often in OneDrive) and to the Start menu's Programs folder:
   `%OSDRIVE%\Users\*\Desktop\* Mordecai.cmd`, `%OSDRIVE%\Users\*\OneDrive*\Desktop\* Mordecai.cmd` and
   `%OSDRIVE%\Users\*\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\* Mordecai.cmd`.
6. The per-user Git folder, Executable rule only:
   `%OSDRIVE%\Users\*\AppData\Local\Programs\Git\cmd\*` (`%LOCALAPPDATA%\Programs\Git\cmd`). Setup
   starts Git from here when Git was installed for one user without administrator rights.

The installer does exactly the steps below. Follow them by hand instead if you'd rather type the
commands yourself.

## Step 1: Install the tools

Install these two programs with their normal installers:

- **Node.js**, version 24 or newer: [nodejs.org](https://nodejs.org) (choose the LTS download).
- **Git**: [git-scm.com](https://git-scm.com). On Windows, keep the default "Git Credential Manager"
  option; it lets Git sign in for you. On a Mac, Git Credential Manager comes on its own: download
  the .pkg file for your Mac from its
  [release page](https://github.com/git-ecosystem/git-credential-manager/releases/latest) and open
  it. Installing it asks for an administrator's name and password.

Then open a terminal (**Terminal** on a Mac, **PowerShell** on Windows) and install Microsoft's
command-line tool, called `ms`:

```bash
npm install -g @microsoft/cmr-cli@1.1.0
ms --version
```

If `ms --version` prints a version number, you're set. If it says `ms` isn't found, close the
terminal, open a new one and try again.

The installer doesn't use `npm install -g`: it installs the tool into its setup folder from the list
in `scripts/install/cli` (`package.json` and `package-lock.json`), which fixes every part the tool
uses at a version at least a week old, with `npm ci`. A work computer that gets packages from its
organization's own package source has all of those parts. `npm install -g` takes the newest parts
of the day instead; if it stops with `E404` on a work computer, try again in a few days.

## Step 2: Sign in

```bash
ms auth login
```

A browser window opens. Sign in with your work or school account, and leave the browser tab open
until it says "You can close this window now". The setup tool remembers this
sign-in on this computer. Git asks for a sign-in of its own the first time you upload (Step 6), and
again whenever the sign-in it saved has expired.

## Step 3: Get a copy of Mordecai

1. Download [Mordecai.zip](https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip),
   the newest release.
2. Unzip it into your user folder (`C:\Users\<you>` on Windows, the folder with your name under
   Users on a Mac), not Documents, Desktop or OneDrive: see step 2 of
   [the easy way](#the-easy-way-double-click-the-installer) for why.
3. In the terminal, go into the unzipped folder. Its name ends in the version number. For example:

   ```bash
   cd ~/Mordecai-1.13.0
   ```

   In Windows PowerShell, the same folder is `cd $HOME\Mordecai-1.13.0`.

Download the ZIP rather than cloning or forking. Microsoft keeps its own copy of your app's code, and it
can't link to a personal GitHub repository.

## Step 4: Make the app yours

The copy you downloaded still points at the original author's app. Delete that one file, so Microsoft
can register the app under your account:

| Mac | Windows (PowerShell) |
|---|---|
| `rm ms.config.json` | `Remove-Item ms.config.json` |

Then register it:

```bash
ms app init --display-name "Mordecai" --repo native
```

This creates your app and a new `ms.config.json` for it. `--repo native` means Microsoft keeps the
code for you. To use an environment IT gave you, add `--environment-id <the ID>`.

## Step 5: Connect it to Microsoft 365

Mordecai reads and writes through six Microsoft connectors. Add each one. Copy and run these one
at a time:

```bash
ms app add data-source --connector shared_onedriveforbusiness --as action
ms app add data-source --connector shared_excelonlinebusiness --as action
ms app add data-source --connector shared_microsoftforms --as action
ms app add data-source --connector shared_office365 --as action
ms app add data-source --connector shared_sharepointonline --as action
ms app add data-source --connector shared_office365users --as action
```

Each one asks you to pick a connection. Choose **create a new one** the first time and sign in when
asked.

| Connector | What Mordecai uses it for |
|---|---|
| OneDrive for Business | Saves your files in the *Team Strengths Tracker* folder |
| Excel Online (Business) | Reads a Boss Room form's Excel workbook, if you use one |
| Microsoft Forms | Reads Boss Room votes |
| Office 365 Outlook | Finds upcoming Duels (1:1s) on your calendar; sends emails you choose to send |
| SharePoint | Reads your company file; optional Boss Room and Bestiary lists |
| Office 365 Users | Names, emails and your org chart |

Then check that the app still builds:

```bash
npm install
npm run build
```

If `npm run build` ends with an error, stop here and [open an issue](../../issues/new/choose) with
the error text.

## Step 6: Publish

Save your copy and publish it:

```bash
git add -A
git commit -m "My copy of Mordecai"
git push -u origin HEAD
ms app deploy
```

`git push -u origin HEAD` uploads your copy to `origin`, the place `ms app init` linked it to, and
remembers that place, so later a plain `git push` works too. (A plain `git push` fails on a new
copy: it doesn't know where to upload yet.) Git may ask you to sign in once more, in a small window
named **Git Credential Manager**: choose **Sign in with your browser**, sign in with the same work or
school account as in Step 2, and leave the small window open until the browser says the sign-in
worked. If the upload stops, see "Couldn't upload your copy to Microsoft" in
[If something goes wrong](#if-something-goes-wrong).

`ms app deploy` builds the app on Microsoft's side, publishes it and prints the app's link. To open
it at any time:

```bash
ms app play
```

If deploy asks **"Deploy anyway?"**, you have changes that aren't saved yet. Answer no, run the
`git add`, `git commit` and `git push` lines again, then deploy again.

## Step 7: First time in the app: the company file

Mordecai fits itself to your company's leadership model, which comes from one **company file** your
organization keeps in SharePoint. Until it finds one, Mordecai shows only a setup screen.

- **Your company already has one:** ask your Company admin for the file's SharePoint site link and
  file path, and enter them on the setup screen. Microsoft managers: Microsoft keeps its own file,
  so ask your Company admin for its location.
- **Your company doesn't have one yet:** someone acts as the Company admin, once for the whole
  company:
  1. In a SharePoint site they own, pick a document library for the file. Give the other managers
     **Read** access only.
  2. In Mordecai, open the **company file** screen, linked from the setup screen and the footer.
  3. Write the leadership model there, or use **Draft with Copilot**: it copies a prompt with your
     company's leadership documents for you to paste into Microsoft 365 Copilot, then checks what
     comes back. The screen lists any problems and saves the file only when there are none.
  4. Share the site link and file path with the managers.

The file's format is described in [docs/specs/schemas/README.md](docs/specs/schemas/README.md).

After that, follow **Getting started** in the [README](README.md): add your Crawlers, look at your
Party, plan your week.

## Step 8: Share it with other managers

The two commands below are for this by-hand guide only, where you installed the setup tool yourself
(Step 1) and run them in the app folder. If you set Mordecai up the quickest way or the easy way,
the tool isn't on your PATH, so they won't run: setup asks who else can open it, and
[Share it later](#share-it-later) says what to do after that.

```bash
ms app share manager1@yourcompany.com,manager2@yourcompany.com
```

This lets them open the app, not change it. Each manager gets their own private Mordecai: their
data goes in their own OneDrive, and nobody sees anyone else's. To let anyone in your organization
open it with a link:

```bash
ms app share link create
```

Give `--access edit` only to someone who will help you publish updates.

## Share it later

If you chose **Just me for now**, or sharing didn't work when you set Mordecai up, you can share
whenever you like. Write `yes` into the `share-later` setting in the installer's setup folder, then
use **Update Mordecai**. Setup asks who else should be able to open it, the same question as the
first time, and once you've answered it stops asking.

- **Windows:** in Command Prompt: `echo yes> "%LOCALAPPDATA%\MordecaiSetup\share-later"`.
- **Mac:** in Terminal: `echo yes > ~/.mordecai-setup/share-later`.

## Optional extras

- **Boss Rooms (scenario voting)** need a Microsoft Form you own. Mordecai walks you through it the
  first time you open Encounters.
- **Gestalt** is an optional companion agent in Microsoft 365 Copilot, built in Copilot Studio.
  Mordecai works fully without it, and a default install doesn't touch it: it adds no Copilot Studio
  connector, so nobody is asked to consent to one, and **Ask Gestalt** is replaced by **About
  Gestalt**, which says Gestalt isn't set up in your organization. Gestalt doesn't come with your
  copy; it only exists where an organization has built its own agent in Copilot Studio. If yours has:
  1. Allow the **Microsoft Copilot Studio** connector in your data policy. It isn't on Microsoft's
     default allowed list, so IT has to add it. The connector chats with a Gestalt built on the
     standard harness. For a Gestalt built on the Microsoft Copilot harness, or kept in another
     environment the connector can't reach, these steps give you a link to Gestalt in Microsoft 365
     Copilot (the `copilotUrl` below) rather than a chat. Every question spends Copilot Credits in
     the environment where Gestalt runs, so that environment needs Copilot Credits or a billing plan.
  2. Tell the installer your organization has its own Gestalt. It then adds the connector as its
     last connector, and if Microsoft refuses it, setup carries on and ends by saying **Ask Gestalt is
     off**.
     - **Windows:** open **Command Prompt** and run these two lines, one after the other (not
       joined with `&&`, which adds a stray space to the answer):
       ```
       set MORDECAI_GESTALT=1
       "%USERPROFILE%\Downloads\Get-Mordecai.cmd"
       ```
     - **Mac:** in Terminal (if the download fails, it stops with the same "Setup stopped: couldn't
       download Mordecai's setup program" words):
       ```bash
       for u in https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.sh https://github.com/parthalon025/mordecai/releases/download/installer/get-mordecai.sh; do s="$(curl -fsSL "$u")" || s=""; case "$s" in '#!'*) break;; esac; done; case "$s" in '#!'*) MORDECAI_GESTALT=1 /bin/bash -c "$s";; *) echo "Setup stopped: couldn't download Mordecai's setup program. Check that this Mac is online and try again. If it is, your company network may be blocking GitHub, or this Mac may need a proxy: ask your IT admin (the curl line above, if there is one, names the address). Or download Mordecai.zip in your browser from https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip and do what INSTALL.md says for this message (under If something goes wrong)."; (exit 1);; esac
       ```
     - **Already set up?** Write the answer into the installer's setup folder, then use **Update
       Mordecai**. Windows, in Command Prompt: `echo yes> "%LOCALAPPDATA%\MordecaiSetup\gestalt"`.
       Mac, in Terminal: `echo yes > ~/.mordecai-setup/gestalt`.

     The installer remembers the answer in that folder, so later updates don't need it. To add the
     connector by hand instead:
     ```bash
     ms app add data-source --connector shared_microsoftcopilotstudio --as action
     ```
  3. Put your agent in `gestalt.config.json` in the app folder: `schema` (the agent's schema
     name), `environmentId` and `copilotUrl` (the https link people open in Microsoft 365 Copilot).
     All three are empty by default, and updates leave this file as you made it. Mordecai reads
     the file when the app is built, so **then double-click Update Mordecai** (or run the one-file
     installer again) to publish it. Until you do, the app keeps saying Gestalt isn't set up. When
     setup ends, it tells you if the connector or this file is still missing. If you pointed Ask
     Gestalt at your agent before 1.13.3 by changing `AGENT_SCHEMA` and `AGENT_COPILOT_URL` in
     `src/lib/agent.ts`, an update replaces that file: put the same values here, then update again.

  Updates never remove a Copilot Studio connection a copy already has.

## How your copy works with Microsoft 365

- **Each person's own account.** Whoever opens Mordecai uses it with their own Microsoft 365
  account: their own OneDrive, calendar and directory, the same way the original app works.
- **The data lives in OneDrive, not in the app.** Mordecai keeps everything in the
  *Team Strengths Tracker* folder in each person's OneDrive. Someone in your organization who
  already used Mordecai sees the same Party in your copy, because both read the same folder.
- **Nothing is shared with the original app or its author.** Your copy and its data stay inside
  your organization.
- **New versions don't arrive by themselves.** Run the installer again to publish one (see
  [Updating](#updating-to-a-newer-version)).

## Updating to a newer version

Only the person who published Mordecai updates it. Everyone else gets the new version the next time
they open the app.

**Where new versions come from.** Each new version of Mordecai is a
[release on GitHub](https://github.com/parthalon025/mordecai/releases), named by its version
number, such as 1.8.0. A release is made only once the version passed Mordecai's automatic checks.
Installing and updating always take the newest release. If GitHub doesn't answer about releases,
they take the latest code instead, so an update still works.

**Click to update.** The installer puts an **Update Mordecai** icon on your desktop (and in the Start
menu on Windows). Double-click it, click **Update**, and it downloads the newest Mordecai release and
publishes it. It keeps what makes the app yours and doesn't ask the setup questions again.
If setup couldn't write the icons to the Desktop (on a Mac, when Terminal isn't allowed to use the Desktop folder), it opens the folder that holds them and says so; the troubleshooting table below says how to allow it.

**If you moved your app folder.** The **Update Mordecai** icon and the one-file installer update the
folder setup last published from. If you moved, renamed or deleted that folder, they stop before
downloading anything and say it isn't there any more, so they never make a second app with a new
link. Double-click Install-Mordecai in the folder you moved it to: it updates the app you already
published and remembers the new place, so **Update Mordecai** works again. If you moved it into a
Mordecai folder in your user folder (your home folder on a Mac), they update it there, as before.

**The weekly check.** At the end of the first install, the installer asks whether to check for new
versions each week. If you say yes, then on Monday mornings your computer checks GitHub for a
release newer than the version you have. When there is one, a window says which version is out and
asks whether to update now; say no and it asks again next week. Nothing updates without your click,
and it never offers an older version. If your computer is off on Monday, Windows checks the next
time it's on. A Mac checks when it next wakes, but not after it was shut down.

On a Mac, the first time the check is set up, macOS may show a "Background Items Added" notice. That
is the weekly check.

To stop the weekly check:

| Windows | Mac |
|---|---|
| Open **Task Scheduler**, find **Mordecai update check**, and choose **Disable** or **Delete**. | In Terminal: `launchctl bootout gui/$(id -u)/com.mordecai.update-check` then `rm ~/Library/LaunchAgents/com.mordecai.update-check.plist` |

Uninstalling Mordecai removes the weekly check too (see [Uninstalling](#uninstalling-mordecai)).

**In the app.** If IT allowed the optional fourth item in [Before you start](#before-you-start), the
app itself checks GitHub at most once a day. When a newer release is out, a line at the top of every
page names it, links to its release notes and says that whoever set up Mordecai can update it with the
**Update Mordecai** icon. Everyone who opens the app sees it, because the app can't tell who published
it. Anyone can dismiss it; it comes back for the next version. It stays hidden in Presenting mode.

**Without the icon.** The one-file installer does the same thing: run it again and it updates the
copy it installed before. If you installed from the ZIP and have no icon, download the newest
[Mordecai.zip](https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip), unzip it,
copy everything into your app folder **except** `ms.config.json`, the `generated` folder and, if your
organization filled it in, `gestalt.config.json`, and double-click the installer in your app folder again.
If `ms.config.json` was copied over yours by mistake, setup offers to put yours back from the folder's
history and update the app you already published: choose **Put back the file and update**.

## Moving to a new computer

On Windows, you can keep updating the Mordecai you already published from a new computer, with the
same link:

1. On the new computer, run setup the usual way ([The quickest way](#the-quickest-way) or
   [the installer](#the-easy-way-double-click-the-installer)), and sign in with the same work account.
2. If your IT admin gave you an environment ID, paste the same one when setup asks for it.
3. Setup lists the apps your account can update. Choose your Mordecai. Setup downloads it from
   Microsoft (Git may ask you to sign in once more, in a small window named Git Credential Manager),
   puts this version over it and publishes it as an update: its link stays the same, and everyone who
   uses it gets this version.

Choose **Make a new app, with a new link** instead to publish a separate copy. If setup can't list
your apps, it says so and publishes a new copy.

On a Mac, setup doesn't offer this yet: installing on a new Mac publishes a new copy with a new link.

## Uninstalling Mordecai

This removes Mordecai from your computer: the weekly check, the **Update Mordecai** and
**Uninstall Mordecai** icons, your Mordecai app folder and the installer's setup folder
(`%LOCALAPPDATA%\MordecaiSetup` on Windows, `~/.mordecai-setup` on a Mac). It asks once first,
listing what it will remove, and removes nothing if you say no.

- **Windows:** double-click **Uninstall Mordecai** on your desktop or in the Start menu. No icon?
  Download [Uninstall-Mordecai.cmd](https://github.com/parthalon025/mordecai/releases/download/installer/Uninstall-Mordecai.cmd)
  and double-click it. If Windows says "Smart App Control blocked a file that may be unsafe",
  unblock the file first: right-click it, choose **Properties**, tick **Unblock**, click **OK**.
  Where your organization blocks PowerShell, it asks in the black window
  instead of a pop-up.
- **Mac:** double-click **Uninstall Mordecai** on your desktop. No icon? Paste this line into
  Terminal and press Return. If the line can't download the uninstaller, it stops with "Uninstall
  stopped: couldn't download Mordecai's uninstaller" and removes nothing:

  ```bash
  for u in https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/uninstall-mac.sh https://github.com/parthalon025/mordecai/releases/download/installer/uninstall-mac.sh; do s="$(curl -fsSL "$u")" || s=""; case "$s" in '#!'*) break;; esac; done; case "$s" in '#!'*) /bin/bash -c "$s";; *) echo "Uninstall stopped: couldn't download Mordecai's uninstaller, so nothing was removed. Check that this Mac is online and try again. If it is, your company network may be blocking GitHub, or this Mac may need a proxy: ask your IT admin (the curl line above, if there is one, names the address)."; (exit 1);; esac
  ```

What stays:

- **Your data.** The *Team Strengths Tracker* folder in your OneDrive isn't touched.
- **The published app.** Mordecai stays published in Microsoft 365, and the people you shared it
  with can still open it. On Windows, if you install Mordecai again later, setup offers to update
  it (see [Moving to a new computer](#moving-to-a-new-computer)), or publishes a new copy instead.
  On a Mac, installing Mordecai again later publishes a new copy of the app instead of updating
  this one.
- **The setup tool's own sign-in.** Microsoft's setup tool keeps its sign-in on this computer, outside
  the folders this removes. Installing Mordecai again shows that account and offers "Use a different
  account", so you can sign in with another one.
- **Anything that isn't Mordecai's.** It removes only folders it can tell are Mordecai's, and never
  your user folder, Desktop, Documents or OneDrive. If the setup folder also holds files Mordecai
  didn't put there, it keeps those files and says so.

## If something goes wrong

| What you see | What to do |
|---|---|
| `ms` isn't found | Open a new terminal. If it still isn't found, run the `npm install -g` line again. |
| "... more than one account is signed in to Microsoft's setup tool on this computer, and none is chosen" | Yours. Microsoft's setup tool holds more than one signed-in account on this computer and none is the chosen one, so registering can't tell which to use. It is your move: run setup again. It offers to sign those accounts out, and then you sign in with your Microsoft 365 work or school account. Your IT admin has no setting to change for this. |
| "... Microsoft refused the request" | Your IT admin's. Microsoft refused the registration and gave an `AADSTS` code, which is not a Copilot Managed Runtime setting. This is for your IT admin: give them the line after "Microsoft said:", because its `AADSTS` code is what they look up in the sign-in logs. Then run setup again: it picks up where it stopped. |
| "... it took too long to set up your developer environment" | Yours first, then your IT admin's. Microsoft was still setting up your developer environment. It is your move: wait a few minutes, then run setup again; it picks up where it stopped. If it stops here again, this is for your IT admin: ask them for an environment ID for Mordecai, then run setup again and paste it when it asks. |
| "... it couldn't give you a developer environment" | Your IT admin's. Microsoft couldn't give you a developer environment of your own; the line after "Microsoft said:" is its reason, with the status code. This is for your IT admin: ask them for an environment ID for Mordecai, then run setup again and paste it when it asks. If your organization uses environment routing, they can also add you to a group that a routing rule covers (or add an Everyone rule), so that you get an environment of your own. |
| "... that environment doesn't let people create apps with the setup tool" | Your IT admin's. The environment ID you pasted belongs to an environment where creating apps with the command line is off. This is for your IT admin: ask them to turn on "Allow app creation with the Copilot Managed Runtime command line interface (CLI)" for that environment (in the admin center, under Copilot > Settings > Managed apps), or to make you an admin of that environment. Then run setup again: it picks up where it stopped. |
| "... Check the environment ID first. If it is right, this is for your IT admin: ..." | Yours first, then your IT admin's. Microsoft refused the registration for a reason setup can't place, and you gave an environment ID. Check the ID first. If it is right, this is for your IT admin: ask them to check that "Allow app creation with the Copilot Managed Runtime command line interface (CLI)" is on for that environment (in the admin center, under Copilot > Settings > Managed apps), and that Copilot Managed Runtime is available to your organization. Show them the whole message. |
| "... Ask your IT admin whether Copilot Managed Runtime is turned on for you. If it is, ..." | Yours first, then your IT admin's. Microsoft refused the registration for a reason setup can't place, and you left the environment ID empty. In an eligible commercial tenant Copilot Managed Runtime is on already; a tenant that isn't eligible needs it, so ask your IT admin. If it is, ask them for an environment ID for Mordecai, then run setup again and paste it when it asks. This is for your IT admin: show them this message. |
| "Microsoft didn't register the app ... Setup used ... If that isn't your Microsoft 365 work or school account" | Yours. The stop names the account setup registered with: the one Microsoft's setup tool on this computer is signed in to. If that isn't your Microsoft 365 work or school account, it is your move: run setup again and choose "Use a different account" when it asks. Setup signs Microsoft's setup tool out of every account it holds, then a browser opens for you to sign in with your work or school account. If it is your account, the stop's first sentence says what to do. |
| "Sign-in didn't finish: the browser didn't come back to setup within ..." | Yours first, then your IT admin's. Setup waited 10 minutes for the browser to come back to it after the sign-in, then ended the sign-in. If you closed the browser tab, it is your move: run setup again and leave the tab open until it says "You can close this window now". If the browser showed a Microsoft page such as "You can't get there from here", your organization lets you sign in only from a browser or computer it trusts: make Microsoft Edge, signed in to your work account, your default browser, then run setup again. If that page comes back, this is for your IT admin: show them the page. If no browser opened at all, this is for your IT admin: show them the message. |
| "Sign-in didn't finish: Microsoft refused it" | Yours first, then your IT admin's. Microsoft refused the sign-in and gave an `AADSTS` code. Check that you signed in with your Microsoft 365 work or school account, then run setup again. If you did, this is for your IT admin: give them the line after "Microsoft said:", because its `AADSTS` code is what they look up in the sign-in logs. |
| "Sign-in didn't finish. If your account was refused, ..." | Your IT admin's. Setup can't place why Microsoft refused the sign-in; the line after "Microsoft said:", when there is one, is the setup tool's own reason. If your account was refused, ask your IT admin whether Copilot Managed Runtime is turned on for you. |
| "Couldn't connect ... Setup used ... the app was registered with that account" | Yours. A connector didn't connect, and the stop names the account the app was registered with. If that isn't your Microsoft 365 work or school account, tell whoever supports Mordecai before you run setup again: the app was registered with that account, and running setup again won't change that. If it is your account, the stop's first sentence says what to do. |
| "Blocked by your organization's policy" banner in the app | A connector is blocked. Click **See more** for its name and ask IT to allow it. |
| "Your organization's data policy blocks ..." (in the black or Terminal window and the last message of setup, or in the app) | Your IT admin's. The line names the action, the connector and what won't work until it is allowed. Setup finished anyway, so everything else works. Show IT the line, and once they have allowed the action, update Mordecai: the update connects that connector again and checks. |
| `ms app init` says the folder is already an app | You skipped deleting `ms.config.json` in Step 4. |
| "Setup stopped: Mordecai isn't in ... any more", from the **Update Mordecai** icon or the one-file installer | Yours. The folder setup published from was moved, renamed or deleted, so setup stopped before downloading anything and made no second app. If you moved it, double-click Install-Mordecai in the folder you moved it to: it updates the app you already published, and the icon works again. If you deleted it, double-click **Uninstall Mordecai**, then install Mordecai the way you did the first time. If setup then lists an app you published before, choose it to keep its link; otherwise it makes a new app, with a new link. |
| "This computer already published Mordecai ...", a question before setup gets Microsoft's setup tool | Yours. Setup ran from a folder that has no app of its own yet, though this computer published Mordecai before, so going on makes a second app, with a new link, and the people who use the first one won't get this version. Choose **Stop here** (the default; Cancel does the same) and update the app you already published as the question says: with the **Update Mordecai** icon, or by copying everything in this folder into the folder you published from, except `ms.config.json`, the `generated` folder and `gestalt.config.json`, then double-clicking Install-Mordecai there. Choose **Make a second app, with a new link** only if you want a second app, such as a test copy. When this folder's own `ms.config.json` was replaced and setup finds it in the folder's history, the first answer (the default there) is **Put back the file and update**: it puts that file back and updates the app you already published. |
| "Setup stopped: couldn't start the update from ...", from the **Update Mordecai** icon | Yours. Your app folder is there, but the icon couldn't copy its Get-Mordecai.cmd (deleted, or held back by your antivirus). Download the newest [Get-Mordecai.cmd](https://github.com/parthalon025/mordecai/releases/download/installer/Get-Mordecai.cmd) and double-click it: it updates the same app. |
| "Your organization's package source (...) didn't have a part this version needs" | Work computers often get packages from the organization's own package source, which holds new versions back for about a week. Download the newest [Get-Mordecai.cmd](https://github.com/parthalon025/mordecai/releases/download/installer/Get-Mordecai.cmd) and double-click it (on a Mac, install the newest Mordecai the same way as before); if it stops at the same place, try again in a few days, or show your IT admin the lines starting with `npm error`. |
| "Couldn't download ... Check your internet connection, or ask your IT admin whether a proxy is in the way" | The download itself failed. The line after "npm said:" is npm's own reason, with addresses and folders left out; the lines starting with `npm error` in the window say more. If they mention a proxy or a certificate, your IT admin can tell you the settings npm and Node.js need. |
| "npm stopped. Setup is running it once more to read what it says." (in the black or Terminal window, before a stop) | Not a stop. npm failed, and setup ran the same step once more to read what npm says, so the stop that follows can name the reason. A step that fails only once finishes without any stop. |
| "... This computer couldn't reach your organization's package source (...)" | Your computer couldn't connect to your organization's package source. Check your internet connection or VPN, then run setup again: it picks up where it stopped. If it stops at the same place, show your IT admin the line after "npm said:". |
| "... Your organization's package source (...) refused this computer's sign-in, so waiting won't help" | Your IT admin's. The package source wants a sign-in this computer doesn't have or that has expired. Show them the stop and its line after "npm said:"; they can refresh your npm sign-in for that source. |
| "... Your organization's package source (...) refused a part this version needs" | Your IT admin's. The package source answered 403: its rules hold a version back or block it, or it doesn't accept this computer's sign-in. Show them the line after "npm said:". |
| "... npm's package source (registry.npmjs.org) refused this computer's request" | Your IT admin's. A filter or proxy on your network may be blocking npm's package source. Show them the stop and its line after "npm said:", and ask whether this computer may reach registry.npmjs.org. |
| "... a program on this computer is holding a file npm needs to change" | Antivirus or other security software is usually holding the file open for a moment. Wait a minute, close any program that has files in the folder the stop names open, then run setup again. If it stops again, ask your IT admin to let your antivirus skip that folder. |
| "... this Mac wouldn't let npm change a file it needs" (on a Mac) | A folder your account doesn't own, or security software, is the usual cause. Close any program that has files in the folder the stop names open, then run setup again. If it stops again, show your IT admin the line after "npm said:" and the lines starting with `npm error`. |
| "... npm's cache folder on this Mac belongs to another account, so npm can't change it" (on a Mac) | Your IT admin's. An earlier `sudo npm` left files in npm's cache folder that belong to another account. The lines starting with `npm error` name the folder and the command that fixes it; show them to your IT admin, then run setup again. |
| "... Your organization's app control, or its security software, stopped a program the build needs from starting" | Your IT admin's. A rule such as AppLocker or Windows Defender Application Control blocked a program the build runs (the stop names it, for example `esbuild.exe`). Ask them to allow programs to run from the folder the stop names, then run setup again. |
| "... this computer's disk is full" | Free some space (empty the Recycle Bin or Trash, clear Downloads), then run setup again. |
| "... answered with an error, which is usually temporary" | The package source had a problem of its own (a 429 or a 5xx answer). Wait a few minutes and run setup again. If it stops again, show your IT admin the line after "npm said:". |
| "... a file arrived changed, so npm refused it" | Security software or a proxy that rewrites downloads, or a damaged copy in npm's cache, changed a file on its way. Run setup again; if it stops at the same place, show your IT admin the line after "npm said:". |
| "... npm reported an error that setup can't explain on its own" | Show your IT admin the stop and the lines starting with `npm error`; the line after "npm said:" is npm's own reason. |
| "Couldn't download ... Node.js doesn't trust the certificate the network showed, even with the certificates this computer trusts", or a stop that goes on "Microsoft's setup tool doesn't trust the certificate the network showed, even with the certificates this computer trusts" | Setup already tried once more, trusting the certificates this computer trusts, as your browser does, and Node.js (which npm and Microsoft's setup tool run on) still refused the certificate the network showed. On a company network that checks secure connections, this is your IT admin's: show them the stop and its line after "npm said:" or "Microsoft said:". They can give Node.js your company's root certificate with the `NODE_EXTRA_CA_CERTS` setting, then you run setup again. On any other network (at home, a hotel, a coffee shop), stop: don't set up Mordecai over that network. |
| "... This computer is set to use a proxy, and the connection through it failed" | Your IT admin's. The connection went through the proxy this computer is set to use, as your browser does (setup tries it once more when the direct connection fails), and the proxy refused it: it may ask for a sign-in, which setup can't give, or block the address setup needs. Show your IT admin the whole message and the lines it names. They can let the proxy pass setup's addresses without a sign-in (see "For your IT admin: networks that need a proxy" in [Before you start](#before-you-start)). Then run setup again: it picks up where it stopped. When the message is about Microsoft's setup service (signing in, registering, connecting or publishing), the line after "Microsoft said:" is the setup tool's, with any proxy address, user name or password left out. Setup also tells the setup tool to use the proxy in your `HTTPS_PROXY` setting, once, unless that setting holds a user name or password: setup never sends one. |
| "... This computer finds its proxy through a proxy script, which setup can't read" | Your IT admin's. The direct connection failed, and this computer finds its proxy through a proxy script or automatic detection, which setup can't read. Ask your IT admin to put the proxy's address in the `HTTPS_PROXY` setting for your account (only the address, never a user name or password), and show them the lines the message names (for Microsoft's setup service, the line after "Microsoft said:"). Then run setup again: it picks up where it stopped. |
| On a Mac: the Terminal line stops with "Setup stopped: couldn't download Mordecai's setup program", or only with a `curl:` line (an older copy of the line), though websites open in your browser | Yours first: check that this Mac is online and paste the line again. If it is, your company network may be blocking GitHub, or this Mac may need a proxy: ask your IT admin (the curl line above the stop, if there is one, names the address). The line asks `raw.githubusercontent.com` first and, only when that gives no script, a release download on `github.com`; this Mac needs `github.com`, `release-assets.githubusercontent.com` and `codeload.github.com` for the downloads, and `raw.githubusercontent.com` for the first address only. Your browser may reach the internet through a proxy your company set up, which the Terminal line can't use. Get Mordecai with your browser instead. For a first install, download [Mordecai.zip](https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip), unzip it and double-click `Install-Mordecai.command` in the new folder: when a download fails there, setup tries once more through the proxy this Mac is set to use. For an update, follow **Without the icon** in [Updating to a newer version](#updating-to-a-newer-version): a freshly unzipped folder run on its own becomes a second copy of Mordecai. A Mac that installed through the second address updates by pasting the Terminal line again, until the **Update Mordecai** icon tries the second address too. |
| A stop that goes on "This computer couldn't reach Microsoft's setup service" | Microsoft's setup tool couldn't connect to Microsoft at all (the line after "Microsoft said:" starts "Network request failed"), and this computer isn't set to use a proxy setup can read (when it is, setup already tried once more through it, and the stop names the proxy instead). Yours first: check your internet connection and run setup again; it picks up where it stopped. If it stops here again, it is your IT admin's: a firewall or proxy on your company network may block the tool, so show them the whole message. |
| "This folder was set up by a different version of Microsoft's setup tool" | The connector code in the folder imports a Microsoft package this version of Mordecai doesn't use, and that code stays when you update. (Code written under the earlier names of Microsoft's packages isn't this case: the installer converts it and says so.) Delete both folders the message names (your Mordecai app folder and the setup folder), then download [Get-Mordecai.cmd](https://github.com/parthalon025/mordecai/releases/download/installer/Get-Mordecai.cmd) again and double-click it (on a Mac, install Mordecai again the way you did the first time). It sets Mordecai up fresh and publishes it as a new app. |
| "Smart App Control blocked a file that may be unsafe", with no **Run anyway** button | Yours. Windows 11's Smart App Control blocks a downloaded .cmd file (Get-Mordecai.cmd, Install-Mordecai.cmd or Uninstall-Mordecai.cmd) because Windows marked it as downloaded, and it gives no button to run it. Right-click the file, choose **Properties**, tick **Unblock**, click **OK**, and double-click it again. For the ZIP way, unblock **Mordecai.zip** before you unzip it, so no file in the folder carries the mark; if you already unzipped, delete that folder and unzip again. Only unblock a file you downloaded from a link in this guide. If **Properties** has no **Unblock** box, the mark isn't the cause: ask your IT admin, and [open an issue](../../issues/new/choose) that names the dialog's title. |
| The black window flashes and closes the moment you double-click, or says "This program is blocked by group policy" | Your IT admin's. Your organization's rules (AppLocker) don't let scripts or programs run from your user folders, so setup can't start. Give your IT admin the list under "For your IT admin: where AppLocker blocks scripts and programs" in [The easy way](#the-easy-way-double-click-the-installer). Run the installer again once they have allowed them: it picks up where it stopped. |
| "This copy of Mordecai can't install Microsoft's setup tool: the list of the tool's parts in scripts/install/cli is missing or was changed" | A file of the release is missing or was edited (the black window or Terminal says which). Download [Get-Mordecai.cmd](https://github.com/parthalon025/mordecai/releases/download/installer/Get-Mordecai.cmd) again and double-click it (on a Mac, install the newest Mordecai the same way as before). |
| "Couldn't prepare this folder with Git. Mordecai needs Git 2.28 or newer, and this computer has Git ..." | The Git on this computer is too old to start your copy's history (Mordecai needs Git 2.28, from 2020, or newer), so setup stopped before it registered, connected or published anything. Yours, or your IT admin's if you can't install programs: update Git ([git-scm.com](https://git-scm.com) has the newest), then run setup again. The same stop without the second sentence means Git couldn't prepare the folder for another reason: the black window or Terminal shows Git's own words above it. |
| "Couldn't save your copy. Close any other program that has the Mordecai folder open." and a line after "Git said:" | Git couldn't write to the Mordecai folder, so setup stopped there and published nothing. Setup saves your copy twice: a stop at the first save comes before anything was registered or connected, a stop at the second (after the build) comes after both, but before the upload and the publish. Git's own line names the cause. A file named `index.lock` is a leftover lock: close every program that has the Mordecai folder open (a code editor, a terminal, File Explorer, OneDrive's sync), and if none is running, delete the file Git names. "Filename too long" means the folder sits too deep for Git: ask IT whether `git config --global core.longpaths true` can be turned on. "Permission denied" or "unable to access" means a program holds a file, often antivirus or OneDrive: wait for it, or ask IT. Then double-click Install-Mordecai (or Get-Mordecai) again: it picks up where it stopped. |
| "Couldn't upload your copy to Microsoft." and a line after "Git said:" | Setup saved your copy but couldn't upload it, so it published nothing. The sentence after the first one says why and whose move it is (the rows below); the line after "Git said:" is the one Git gave as the reason, with addresses, ids, email addresses, user folders and organization names replaced, so a screenshot of the message is safe to send. Run the installer again when the cause is fixed: it picks up where it stopped, asks nothing it already asked, builds the app again, then uploads. To upload by hand instead, run `git push -u origin HEAD` in the Mordecai folder (see [Step 6](#step-6-publish)). |
| "... The Git Credential Manager sign-in window was closed before the sign-in finished." | Yours. Run the installer again. When the small window asks, choose **Sign in with your browser**, sign in, and leave the small window open until the browser says the sign-in worked. |
| "... Your organization blocked this sign-in." | Your IT admin's. Give them the line after "Git said:": its `AADSTS` code is what they look up in the sign-in logs, under the Microsoft application **Power Platform CLI - pac**, which Conditional Access applies to (see [Before you start](#before-you-start)). |
| "... The browser sign-in didn't finish: the browser page shows the reason." | Read the browser page the sign-in opened. Run the installer again and sign in once more. |
| "... You signed in, but the sign-in was refused" | Yours: Git may be signed in as a different account than the one setup used, which the message names. Run the installer again and sign in as that account. If the browser picks an account by itself, sign out of the other account in the browser first. When the line after "Git said:" has an `AADSTS` code here, it is one that means the account belongs to another organization or the sign-in had expired, not a block by your organization. |
| "... Microsoft's checks rejected the upload" | Microsoft's. Nothing on your computer is wrong: send the line after "Git said:" to whoever supports Mordecai. When it says a check timed out (setup already tried once more), run the installer again in a few minutes. |
| "... Microsoft's copy of this app already has changes this computer doesn't have" | Setup never replaces Microsoft's copy, and you shouldn't force the upload either: that would delete those changes. Ask whoever supports Mordecai to bring them into your copy first. |
| "... The upload started but couldn't finish sending" or "... This computer couldn't reach Microsoft to upload." | The network's. When this computer is set to use a proxy, setup already tried the upload once more through it, as your browser does; when the proxy then refused, the stop says so instead (the "This computer is set to use a proxy" row above). Try again on another network if you can; if it happens again, give your IT admin the line after "Git said:" (a proxy or firewall may stop Git from uploading to Microsoft). |
| A stop that ends with "Microsoft said: ..." | The sentence above it is Mordecai's. The line after "Microsoft said:" is what Microsoft's setup tool reported when its call failed: the several lines of its reason joined in order and cut at a fixed length, with no colour codes, spinner frames, build-log lines, stack frames or session IDs, and with private details hidden (email addresses, web addresses, ids, your user folder, and, when the error has a Microsoft error code, the names of your organization and apps), so a screenshot of the stop is safe to send. It tells a blocked connector (a data policy block: the stop names the connector, so ask IT to allow it) from a sign-in refusal (an error code such as `AADSTS...`), a registration the environment refused (a wrong environment ID, a missing licence, or app creation with the command line switched off for that environment; the rows above say whose move each is) and a publish that didn't finish (with the server's details when Microsoft gave them). Show your IT admin the whole message. The black window (Terminal on a Mac) keeps everything the tool printed, session IDs included, for whoever supports you. A stop with no "Microsoft said:" line means the tool failed without saying why: the sentence alone is all there is. |
| "Microsoft's setup tool needs Git Credential Manager, the program Git signs in to Microsoft with, and ..." | Git Credential Manager is missing, isn't set up for Git, or wouldn't start. Setup checks for it before you sign in, the way Microsoft's setup tool does; when the tool itself refused to register the app for it, the line after "Microsoft said:" is the tool's own reason. When the message says Git doesn't use it, this Mac doesn't have it, or Git on this Mac isn't set to use it, it is yours, or your IT admin's if you can't install programs: do what the message says (on Windows, install Git for Windows from [git-scm.com](https://git-scm.com) and keep its default choices; on a Mac, install Git Credential Manager from its release page, or run `git-credential-manager configure` in Terminal), then run setup again. When it says the computer wouldn't start the one it has, it is your IT admin's: ask whether security software blocks it (on a Mac, also whether it was built for another kind of Mac). |
| On a Mac: "Couldn't download Git Credential Manager from GitHub." | Yours first: check your internet connection and run setup again. If it stops here again, it is your IT admin's: ask whether downloads from GitHub (`github.com` and `release-assets.githubusercontent.com`) are blocked. Or install Git Credential Manager yourself, as the message says: its `.pkg` asks for an administrator's name and password, so ask your IT admin if you don't have them. |
| On a Mac: "The Git Credential Manager download didn't match the checksum GitHub lists for it, so setup deleted it without running it." | Run setup again: it downloads it once more. If it stops here again, it is your IT admin's: something on your network changes downloads, so ask them to install Git Credential Manager on this Mac. Setup ran nothing it downloaded. |
| On a Mac: "Setup couldn't check the Git Credential Manager download against the checksum GitHub lists for it, so it kept nothing and ran nothing." | Yours, or your IT admin's if you don't have an administrator's name and password: install Git Credential Manager yourself, as the message says, then run setup again. If it stops here every time, open an issue on Mordecai's GitHub page with the text in the Terminal window. |
| On a Mac: "Couldn't unpack Git Credential Manager into the setup folder." | Yours: close any other window that uses Mordecai setup and run setup again. If it stops here again, install Git Credential Manager yourself, as the message says, or ask your IT admin to. |
| On a Mac: "Git Credential Manager was downloaded, but this Mac wouldn't run it from the setup folder." | Yours, or your IT admin's: install Git Credential Manager yourself, as the message says (its `.pkg` asks for an administrator's name and password), or ask your IT admin to. Security software on a company Mac may not let programs run from your home folder. |
| On a Mac: "... the one setup can download needs macOS 14 or newer. This Mac has macOS ..." | Yours, or your IT admin's: update macOS (System Settings, General, Software Update), or ask your IT admin to install Git Credential Manager. Setup downloaded nothing. |
| "Setup couldn't finish getting ready to sign in." | Mordecai's. Setup found a problem with Git Credential Manager but couldn't say which: open an issue on Mordecai's GitHub page with the text in the window. |
| On a Mac: "... setup couldn't put the Update Mordecai and Uninstall Mordecai icons on your desktop", and no icons on the Desktop | macOS asked "Terminal would like to access files in your Desktop folder" and the answer was Don't Allow, or a company profile denies it. Setup opened the folder that holds both icons (it is hidden, `.mordecai-setup` in your home folder, so setup opens it for you): double-click **Update Mordecai** there. To get the Desktop icons, open System Settings, Privacy & Security, Files & Folders, allow Terminal to use the Desktop Folder, and run setup again. If a company profile blocks it, ask your IT admin to allow it. |
| No **Update Mordecai** icon on the desktop (Windows), and "... setup couldn't put the Update Mordecai and Uninstall Mordecai icons ..." | Windows refused to let setup change that folder, or the folder isn't there. Each place is set up on its own, so an icon that couldn't be put in one place doesn't take the other icons or the weekly question with it: the message names where the icons are (the desktop, the Start menu, or the setup folder, whose path it gives, where **Update Mordecai** always is). When Windows refused, a company setting such as Controlled folder access is blocking the folder: ask your IT admin to allow `powershell.exe` (or `node.exe`, when PowerShell is blocked on your computer) to change your desktop and Start menu folders, then run setup again. If your desktop is kept on a network drive that isn't connected, connect it and run setup again. |
| On a Mac, double-clicking **Uninstall Mordecai** says "Apple could not verify ... is free of malware" | An older setup left Apple's download mark on that icon. Open **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. Or open **Terminal**, type `bash ` (with a space), drag the icon into the window and press Return. The next update of Mordecai removes the mark, so the icon opens by itself after that. |
| "Couldn't change the connector code in ..." | A program has a file in your Mordecai folder open (often a code editor, a terminal or File Explorer), so the installer couldn't rewrite it. Close that program and double-click Install-Mordecai (or Get-Mordecai) again: it finishes from where it stopped. |
| "Mordecai isn't unzipped yet" on Windows | You double-clicked `Install-Mordecai.cmd` inside Mordecai.zip, so Windows ran it alone, without the rest of Mordecai. Right-click Mordecai.zip, choose **Extract All**, then double-click `Install-Mordecai.cmd` in the new folder. |
| Setup stopped while building or saving, and your Mordecai folder is inside OneDrive | OneDrive syncs a build's tens of thousands of files, which is slow and can lock them. Move the whole Mordecai folder to your user folder (`C:\Users\<you>` on Windows, the folder with your name under Users on a Mac), then double-click `Install-Mordecai` there: it finishes from where it stopped. |
| "Mordecai can't be set up in this folder: its path has an &, a ^ or a ; in it (...)" on Windows | Yours. The path of the Mordecai folder holds one of those characters (often an organization's name in a OneDrive folder, such as `OneDrive - Smith & Jones`), and the app can't be built from a path like that. Setup stopped before it installed anything for the app. Move the whole Mordecai folder to the place the stop names (usually your user folder, `C:\Users\<you>`; where that folder can't be used, the stop names `C:\Mordecai`), renaming it first if its own name has one of them, then double-click `Install-Mordecai` in the moved folder. |
| "Mordecai can't be set up in this folder: it is on a network share (...)" on Windows | Yours. Windows can't run setup's programs from a network share (a path that starts with two backslashes). Setup stopped before it installed anything for the app. Move the whole Mordecai folder to your own computer, to the place the stop names, then double-click `Install-Mordecai` in the moved folder. |
| "Mordecai can't be set up on this computer yet: the setup folder (...) has an &, a ^ or a ; in its path ..." on Windows | Your IT admin's. The Windows user folder's name holds one of those characters, so the setup folder under it does too, and the tool can't start from it. Ask your IT admin to set up Mordecai from a Windows account whose user folder name has none of them. |
| "Mordecai can't be set up on this computer: it runs 32-bit Windows ..." on Windows | Yours. Node.js, which Mordecai needs, comes only for 64-bit Windows, so setup stopped before it installed anything. Set Mordecai up on a 64-bit Windows computer or a Mac. (To see which Windows you have: **Settings** > **System** > **About**, **System type**.) |
| "Windows couldn't install Git (winget ended with code 0x...)" on Windows | Windows' installer (winget) said Git didn't go in, for example because your organization turned winget off (code 0x8A15003A). Yours or your IT admin's: install Git for Windows yourself from [git-scm.com](https://git-scm.com/download/win) (it needs no administrator), or ask your IT admin to install it, then double-click Install-Mordecai again. Give IT the code. |
| On a Mac: "Git won't run because Xcode's licence on this computer hasn't been accepted ..." and a line after "Git said:" | Yours if you are an administrator of this Mac, otherwise your IT admin's. Xcode is installed but its licence was never accepted, so Git refuses to run, and Apple's window for the command line tools can't fix that. Accepting the licence needs an administrator: open Xcode once and click Agree, or ask your IT admin to accept it. Then double-click Install-Mordecai again. Give IT the line after "Git said:". |
| On a Mac: "Git doesn't run on this computer, and Apple's tool for installing its command line tools said it couldn't ..." and a line after "Apple said:" | Your IT admin's. Git comes with Apple's command line tools. Git won't run here, and Apple's tool for installing them refused (for example because it reports them as already installed, or because a policy blocks it), so no window opened. Ask them to install or repair Apple's command line tools, then double-click Install-Mordecai again. Give IT the line after "Apple said:". |
| On a Mac: "Your Mac needs Apple's command line tools ... A window to install them should be open now", and Apple's window says it can't install them | Your IT admin's. Setup asked Apple to install the command line tools (they include Git) and can't see what Apple's window then does. When the window says it can't install them (a network or a policy blocks Apple's update service), close it and ask your IT admin to install them, then double-click Install-Mordecai again. When the window does install them, click Install there and double-click Install-Mordecai again once it finishes. |
| "Setup stopped: couldn't download Mordecai." then "Windows didn't accept the certificate this network showed for the download" on Windows | Get-Mordecai.cmd (or the **Update Mordecai** icon) already tried once more the way your browser does, and Windows still refused the certificate the network showed. On a company network that checks secure connections, this is your IT admin's: show them the line starting with `curl:` above the stop. Until IT has fixed it, get Mordecai with your browser instead: download [Mordecai.zip](https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip). For a first install, unblock and extract it and double-click `Install-Mordecai.cmd` in the new folder, as [the easy way](#the-easy-way-double-click-the-installer) says. For an update, follow **Without the icon** in [Updating to a newer version](#updating-to-a-newer-version). If your browser warns that the connection isn't private, stop there: never go past a browser warning to get Mordecai. On any other network (at home, a hotel, a coffee shop), don't download Mordecai over that network. |
| "Setup stopped: couldn't download Mordecai." then "This computer is set to use a proxy, and the connection through it failed" on Windows | Your IT admin's. Get-Mordecai.cmd (or the **Update Mordecai** icon) couldn't connect to GitHub directly, so it tried once more through the proxy this computer is set to use, as your browser does, and the proxy refused it: it may ask for a sign-in, which setup can't give, or block GitHub. Show your IT admin the line starting with `curl:` above the stop (or the code the stop names). They can let the proxy pass GitHub without a sign-in (see "For your IT admin: networks that need a proxy" in [Before you start](#before-you-start)). Then double-click Get-Mordecai.cmd again. |
| "Setup stopped: couldn't download Mordecai." then "This computer finds its proxy through a proxy script, which setup can't read" on Windows | Your IT admin's. Get-Mordecai.cmd (or the **Update Mordecai** icon) couldn't connect to GitHub directly, and this computer finds its proxy through a proxy script or automatic detection, which setup can't read. Ask your IT admin to put the proxy's address in the `HTTPS_PROXY` setting for your Windows account (only the address, never a user name or password), and give them the code the stop names. Then double-click Get-Mordecai.cmd again. |
| "Setup stopped: couldn't download Mordecai." then "Check your internet connection and try again" on Windows | Yours first: Get-Mordecai.cmd (or the **Update Mordecai** icon) couldn't connect to GitHub, and this computer isn't set to use a proxy setup can read. Check your internet connection and double-click it again. If websites open in your browser but it still stops here, it's your IT admin's: a company proxy or filter may be in the way, so give them the code the stop names. |
| On a Mac: "Couldn't download the Mordecai updater." then "This Mac is set to use a proxy, and the connection through it failed" | Your IT admin's. The **Update Mordecai** icon couldn't connect to GitHub directly, so it tried once more through the proxy this Mac is set to use, as your browser does, and the proxy refused it: it may ask for a sign-in, which setup can't give, or block GitHub. Show your IT admin the line starting with `curl:` above the stop. They can let the proxy pass GitHub without a sign-in (see "For your IT admin: networks that need a proxy" in [Before you start](#before-you-start)). Then double-click **Update Mordecai** again. |
| On a Mac: "Couldn't download the Mordecai updater." then "This Mac finds its proxy through a proxy script, which setup can't read" | Your IT admin's. The **Update Mordecai** icon couldn't connect to GitHub directly, and this Mac finds its proxy through a proxy script or automatic detection, which setup can't read. Ask your IT admin to put the proxy's address in the `HTTPS_PROXY` setting for your account (only the address, never a user name or password), and show them the line starting with `curl:` above the stop. Then double-click **Update Mordecai** again. |
| "Couldn't download Node.js from nodejs.org. Windows didn't accept the certificate this network showed for the download" on Windows | Setup already tried the Node.js download once more the way your browser does, and Windows still refused the certificate the network showed. On a company network that checks secure connections, this is your IT admin's: show them the line starting with `curl:` in the black window. They can make this computer trust the network's certificate, or install Node.js 24 or newer for you. On any other network, don't download Node.js over that network. |
| "Couldn't download Node.js from nodejs.org" on Windows or a Mac | Yours first: check your internet connection and double-click Install-Mordecai again. If it stops here again, it's your IT admin's: nodejs.org may be blocked (see [For your IT admin](#the-easy-way-double-click-the-installer)), or they can install Node.js 24 or newer for you. On a Mac, a company network that checks secure connections can also stop the download, because setup uses only the certificates curl trusts by default, never a setting file of yours: that is your IT admin's too: show them the line starting with `curl:` in the Terminal window, and ask them to let `https://nodejs.org/dist/` through or to install Node.js 24 or newer (an LTS version) for you. |
| "The Node.js download didn't match the checksum nodejs.org published" on Windows or a Mac | Setup deleted the download without running it. Yours first: double-click Install-Mordecai again to download it once more. If it stops here again, something on your network changes downloads: that's your IT admin's, so ask them to install Node.js 24 or newer for you. |
| "Setup couldn't check the Node.js download against the checksum nodejs.org published" on Windows or a Mac | Setup kept nothing and ran nothing, because the release's list of downloads (`downloads.txt`) or the computer's checksum tool (Windows' certutil, the Mac's shasum) gave no usable checksum. Your IT admin's: ask them to install Node.js 24 or newer, then double-click Install-Mordecai again. If you can, [open an issue](../../issues/new/choose) too. |
| "Couldn't unpack Node.js into the setup folder" on Windows or a Mac | Yours: another window is probably using the setup folder (another Install-Mordecai or Update Mordecai). Close it and double-click Install-Mordecai again. If it stops here again, ask your IT admin to install Node.js 24 or newer. |
| "This version of Windows has no built-in curl and tar" on Windows | Windows 10 before version 1803 has neither, and setup downloads Node.js with them. Your IT admin's: ask them to install Node.js 24 or newer, then double-click Install-Mordecai again. |
| "Node.js was downloaded, but Windows wouldn't run it from your user folder" on Windows | Your organization lets programs run only from approved folders (AppLocker or App Control), so the copy setup downloaded can't run. Your IT admin's: they can allow the setup folder (see [For your IT admin](#the-easy-way-double-click-the-installer)) or install Node.js 24 or newer for everyone on the computer. Then double-click Install-Mordecai again. |
| "Node.js was downloaded, but this Mac wouldn't run it from your home folder" on a Mac | Your IT admin's. The copy setup downloaded can't run here: an older macOS that Node.js 24 doesn't support, or security software or a profile that stops programs from running out of the setup folder. Ask them to install Node.js 24 or newer (an LTS version) for everyone on the Mac, which needs an administrator, then double-click Install-Mordecai again. |
| "Access is denied" on Windows, then "Press any key to continue" | This is an older copy of Get-Mordecai.cmd or of the **Update Mordecai** icon: Microsoft Defender blocks the way they started PowerShell. Download [Get-Mordecai.cmd](https://github.com/parthalon025/mordecai/releases/download/installer/Get-Mordecai.cmd) again and double-click it. It also replaces the **Update Mordecai** icon with one that works. If your organization blocks PowerShell, it installs without it; if Git or Node.js can't be installed either, ask IT to install them. |
| "File ...install-windows.ps1 cannot be loaded ... is not digitally signed" on Windows, then "Press any key to continue" | Your organization lets PowerShell run only signed scripts, and this copy of Mordecai is from before setup checked for that. Download the newest [Mordecai.zip](https://github.com/parthalon025/mordecai/releases/latest/download/Mordecai.zip) and extract it (right-click it, then Extract All), then double-click `Install-Mordecai.cmd` in the new folder, or download [Get-Mordecai.cmd](https://github.com/parthalon025/mordecai/releases/download/installer/Get-Mordecai.cmd) again and double-click it: setup then runs on Node.js in the black window (see [If your organization blocks PowerShell](#the-easy-way-double-click-the-installer)). If the **Update Mordecai** icon stops this way, double-click it once more: the run that stopped already brought in the newest copy. |
| The app shows only the setup screen | It can't read the company file. Check the site link and path, and that you have Read access to it. |
| Uninstall says something couldn't be removed | A program is still using it, often a terminal or File Explorer window open in that folder. Close it, then delete what it listed yourself. |
| Anything else | [Open an issue](../../issues/new/choose). Describe the problem without pasting anyone's real report, name or "why" text. |

**About the tool's name:** Mordecai uses Microsoft's current packages: the SDK `@microsoft/cmr-apps`
and the tool made for it, `@microsoft/cmr-cli` at a fixed version (1.1.0), which also works as `ms`.
Microsoft renamed both in November 2026; their earlier names were `@microsoft/managed-apps` and
`@microsoft/managed-apps-cli`. Use the tool in Step 1. If the setup folder
(`%LOCALAPPDATA%\MordecaiSetup` on Windows, `~/.mordecai-setup` on a Mac) holds a different tool,
such as the one under its earlier name, or the right tool with other versions of the parts it uses
than `scripts/install/cli/package-lock.json` lists, the installer replaces it and keeps its own files
there; a tool that matches the list stays as it is when you update. For the IT admin who reviews what
the installer does: that folder's `package-lock.json` names every package it downloads, each from
the public npm registry with a checksum, and `scripts/install/cli/contract.json` in the repository
(not in the download) records each command the installers call and the options it takes, made from
this exact version of the tool and checked against it on every change. A
copy set up with the earlier names keeps its connector code when you update; the installer converts
that code to the new name and says so in the black window (the Terminal window on a Mac).

Microsoft's own guides: [Copilot Managed Runtime quickstart](https://learn.microsoft.com/en-us/copilot/managed-runtime/developer/apps/quickstart-managed-apps-cli)
and [command reference](https://learn.microsoft.com/en-us/microsoft-365/managed-apps/developer/ms-cli-command-reference?view=o365-worldwide).
