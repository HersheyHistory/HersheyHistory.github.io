# Setting up the site editor

The site editor lets Historical Society volunteers change the game's sites and
photos in a web page, preview them, and publish them to players. It runs on
Netlify, because saving needs a little server code that GitHub Pages can't run.
Players keep using https://hersheyhistory.github.io/.

This is a one-time job of about 20 minutes. You need:

- a Netlify account (the free plan is enough)
- the sign-in for the **HersheyHistory** GitHub account, which owns the
  repository. It's a personal account, not an organization, so only someone
  signed in as HersheyHistory can let Netlify in (step 1) and make the key
  (step 2). Being a collaborator on the repository isn't enough for either.

## 1. Connect the repository to Netlify

1. In Netlify, choose **Add new site → Import an existing project → GitHub**.
2. Pick **HersheyHistory/HersheyHistory.github.io**. If it isn't listed, use
   **Configure the Netlify app on GitHub**. GitHub then asks where to install
   Netlify: choose the **HersheyHistory** account (you must be signed in to
   GitHub as HersheyHistory to see it), then *Only select repositories* →
   `HersheyHistory.github.io`. This is needed only once.
3. Leave the build settings as Netlify fills them in. They come from
   `netlify.toml`: build command `npm run build`, publish directory `dist`.
4. Deploy. The editor will say it isn't set up yet until steps 2 to 4 are done.
5. Optional: under **Site configuration → Change site name**, pick a name such
   as `hershey-history-editor`, so the editor lives at
   `https://hershey-history-editor.netlify.app/editor/`.

## 2. Make a GitHub key for the editor

The editor saves changes to GitHub with this key. It never reaches anyone's
browser.

1. Signed in to GitHub **as HersheyHistory**, go to
   https://github.com/settings/personal-access-tokens/new (a *fine-grained*
   token). A token made from a collaborator's own account can't be limited to
   this repository.
2. **Token name:** `Hershey History Hunt editor`.
3. **Resource owner:** `HersheyHistory`.
4. **Expiration:** the longest allowed. Put a reminder in your calendar to
   renew it; when it expires, saving stops working until it is replaced.
5. **Repository access:** *Only select repositories* →
   `HersheyHistory.github.io`.
6. **Permissions → Repository permissions → Contents:** *Read and write*.
   Nothing else.
7. Generate it and copy it. GitHub shows it only once.

## 3. Make a password for each volunteer

On your laptop, in this project folder, for each person:

```
node tools/editor-password.mjs "Art"
```

Type their password when asked (at least 10 characters; it isn't shown). It
prints a line like

```
"Art": "scrypt$...$..."
```

Put all the lines together inside `{ }`, separated by commas:

```
{"Gary": "scrypt$...", "Art": "scrypt$..."}
```

The password itself is never stored, so give it to the volunteer yourself.
To change someone's password or remove someone, edit this list and redeploy.

## 4. Give Netlify the settings

In Netlify: **Site configuration → Environment variables → Add a variable**.
Add these three. Tick **Contains secret values** for the first two.

| Key | Value |
|---|---|
| `GITHUB_TOKEN` | the key from step 2 |
| `SESSION_SECRET` | any long random text. Make one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `EDITOR_ACCOUNTS` | the `{ ... }` list from step 3 |

Then **Deploys → Trigger deploy → Deploy site**. Changing these settings
always needs a new deploy to take effect.

## 5. Try it

Open `https://<your-netlify-name>.netlify.app/editor/` and sign in. Change a
word in a hint, wait for **All changes saved**, and check that a commit named
`Editor: change ...` appears on GitHub. Then use **Preview the game**.

## How it behaves

- **Every change is a commit** to `master`, under the volunteer's name, so the
  GitHub history shows who changed what and when. Nothing is ever lost.
- **Saving the draft or adding a photo doesn't rebuild the website.** Players
  can't see the draft, and the editor and the preview read it straight from
  GitHub.
- **Publishing rebuilds both sites.** Players get the new set of sites about
  two minutes later.
- **Unfinished sites stay out.** A site without a title, a location or an old
  photo is left out of what's published, and stays in the draft.
- **Two people at once:** if someone else saves while you're working, the
  editor says so and asks you to load the latest version before carrying on.
- **Photos are never replaced or deleted.** Every upload gets a new file name,
  so earlier sets of sites keep their photos.

## Trying the editor on a laptop

`npm run dev`, then open http://localhost:5173/editor/ and sign in as
**Volunteer** with the password **history**. In this mode the editor saves to
the files in this folder instead of GitHub, so commit only what you mean to
keep (or `git checkout -- public` to undo it all).
